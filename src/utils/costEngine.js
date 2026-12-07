import { supabase } from './supabaseClient';

/**
 * Gets the USD -> ETB selling rate from the Commercial Bank of Ethiopia website
 * (through our server route /api/exchange-rate) and logs it in `exchange_rates`.
 * If the bank can't be reached, falls back to the last rate saved in the database
 * and marks it as not live.
 *
 * Returns { rate, rateBuy, source, sourceUrl, rateDate, fetchedAt, live }
 */
export async function fetchExchangeRate() {
    try {
        const response = await fetch('/api/exchange-rate', { headers: { Accept: 'application/json' } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.rate_sell) {
            throw new Error(data.error ? `${data.error} (${(data.details || []).join('; ')})` : `HTTP ${response.status}`);
        }
        const { error: logError } = await supabase.from('exchange_rates').insert([{
            rate_buy: data.rate_buy,
            rate_sell: data.rate_sell,
            source: data.source,
            fetched_at: data.fetched_at,
            status: 'success'
        }]);
        if (logError) console.warn('Could not log exchange rate:', logError.message);
        return {
            rate: Number(data.rate_sell),
            rateBuy: Number(data.rate_buy),
            source: data.source,
            sourceUrl: data.source_url,
            rateDate: data.rate_date,
            fetchedAt: data.fetched_at,
            live: true
        };
    } catch (error) {
        console.warn('Bank exchange rate fetch failed:', error);
        const { data } = await supabase
            .from('exchange_rates')
            .select('*')
            .eq('status', 'success')
            .order('fetched_at', { ascending: false })
            .limit(1)
            .maybeSingle();
        if (data) {
            return {
                rate: Number(data.rate_sell),
                rateBuy: Number(data.rate_buy),
                source: `${data.source || 'Saved rate'} (last saved, bank not reachable)`,
                sourceUrl: null,
                rateDate: null,
                fetchedAt: data.fetched_at,
                live: false,
                error: error.message
            };
        }
        throw new Error('Could not get the exchange rate from the bank, and no saved rate exists. ' + error.message);
    }
}

/**
 * Calculates landed cost for a specific equipment type.
 * 
 * Formula:
 * 1. Import Cost ETB = USD Cost * Exchange Rate
 * 2. Shipping ETB = USD Shipping * Exchange Rate
 * 3. Base Landed = Import ETB + Shipping ETB + Inland Transport + Port Handling + (Import ETB * Duty %)
 * 4. Final Cost = Base Landed * (1 + Margin %)
 */
export function calculateLandedCost(equipment, exchangeRate) {
    const importEtb = equipment.import_usd * exchangeRate;
    const shippingEtb = equipment.shipping_usd * exchangeRate;

    // Duty is percentage of Import Value
    const dutyEtb = importEtb * (equipment.customs_duty_percent / 100);

    const baseLandedCost = importEtb + shippingEtb + dutyEtb + equipment.inland_transport_etb + (equipment.port_handling_etb || 0);

    const finalCost = baseLandedCost * (1 + (equipment.margin_percent / 100));

    return Math.round(finalCost);
}

/**
 * Main Orchestrator:
 * 1. Fetches Exchange Rate
 * 2. Fetches Equipment Cost Settings
 * 3. Calculates New Unit Costs
 * 4. Updates System Parameters (in memory/DB)
 */
export async function runCostEngine(hedgePercent = 0) {
    // 1. Get Rate (directly from the bank)
    const rateInfo = await fetchExchangeRate();
    const baseRate = rateInfo.rate;

    // 2. Apply Hedge
    // Users can set a buffer (e.g. 15%) to account for volatility between quote and purchase
    const effectiveRate = baseRate * (1 + (hedgePercent / 100));

    // 3. Get Equipment Settings
    const { data: equipmentList, error } = await supabase
        .from('equipment_import_costs')
        .select('*');

    if (error || !equipmentList) throw new Error('Failed to fetch equipment costs');

    // 4. Calculate
    const results = {};
    const equipmentMap = {
        'pv_panel': 'COST_UNIT_PV_PANEL',
        'battery_unit': 'COST_UNIT_BATTERY',
        // Map 1PH 5kW to the standard 'COST_UNIT_INVERTER' for backward compatibility
        'inverter_1ph_5kw': 'COST_UNIT_INVERTER',
        // Also map it to a specific key if we want to be explicit later
        'inverter_3ph_15kw': 'COST_UNIT_INVERTER_3PH'
    };

    // Helper to calculate cost for a single item
    const calcCost = (item, rate) => {
        const importEtb = item.import_usd * rate;
        const shippingEtb = item.shipping_usd * rate;
        const dutyEtb = importEtb * (item.customs_duty_percent / 100);
        const baseLandedCost = importEtb + shippingEtb + dutyEtb + item.inland_transport_etb + (item.port_handling_etb || 0);
        return Math.round(baseLandedCost * (1 + (item.margin_percent / 100)));
    };

    for (const item of equipmentList) {
        const finalCost = calcCost(item, effectiveRate);
        const paramKey = equipmentMap[item.equipment_type];

        if (paramKey) {
            results[paramKey] = finalCost;
        }
    }

    // Log the run (optional context)
    // We don't save every run to DB to avoid spam, or we can update a 'last_run' table if needed.

    return {
        exchangeRate: baseRate,
        rateInfo,
        effectiveRate,
        costs: results
    };
}
