import { typicalGridPrice } from '../data/gridTariffs.js';
/**
 * CRS Backup Power Calculator - sizing & finance engine
 *
 * Method follows common industry practice (Trojan/IEEE battery sizing, NREL PVWatts losses,
 * HOMER generator fuel curve). See calculation_methodology.md.
 */

// Every number the engine uses lives here so the Admin panel can override it.
export const DEFAULT_CONSTANTS = {
    // ---- Solar resource (used when no site location is chosen) ----
    PEAK_SUN_HOURS: 5.5, // Annual average for Ethiopia (kWh/m2/day)
    DEFAULT_SITE_TMAX: 23, // Average daily max air temperature (C) when no site is chosen (Addis Ababa)
    PV_SIZE_TO_WORST_MONTH: 0, // 1 = size the array for the cloudiest month, 0 = annual average

    // ---- PV losses (itemised, NREL PVWatts style) ----
    PV_USE_ITEMISED_LOSSES: 1, // 1 = losses below + heat derating, 0 = single SYSTEM_EFFICIENCY
    SYSTEM_EFFICIENCY: 0.85, // Only used when PV_USE_ITEMISED_LOSSES = 0
    PV_LOSS_SOILING: 0.02,
    PV_LOSS_WIRING: 0.02,
    PV_LOSS_CONNECTIONS: 0.005,
    PV_LOSS_MISMATCH: 0.02,
    PV_LOSS_LID: 0.015, // Light-induced degradation
    PV_TEMP_COEFF: -0.0035, // Power change per C above 25 C (from panel datasheet)
    PV_CELL_TEMP_RISE: 20, // Cell temperature above daily max air temperature in full sun (C)
    PV_INVERTER_EFFICIENCY: 0.96, // DC -> AC for solar
    PV_DEGRADATION_RATE: 0.005, // Panel output lost per year

    // ---- Battery ----
    DEPTH_OF_DISCHARGE: 0.90, // Lithium (LFP)
    INVERTER_EFFICIENCY: 0.93, // DC -> AC when running from battery
    BATTERY_EOL_CAPACITY: 0.80, // Capacity left at end of warranty; battery is sized so it still covers the outage then
    BATTERY_RESERVE_PERCENT: 0, // Optional extra margin (%)
    BATTERY_MAX_C_RATE: 1.0, // Max continuous discharge (kW per kWh of battery)
    BATTERY_LIFE_YEARS: 12, // Battery replaced in this year of the lifetime analysis
    BATTERY_REPLACEMENT_COST_FACTOR: 1.0, // Replacement cost as a share of today's battery cost
    GRID_CHARGE_EFFICIENCY: 0.90, // Round trip when the battery is charged from the grid
    GRID_CHARGER_C_RATE: 0.5, // Grid charging power per kWh of battery

    // ---- Inverter ----
    INVERTER_OVERSIZE_FACTOR: 1.25, // 25% continuous headroom
    INVERTER_SURGE_RATING: 2.0, // Inverter can deliver 2x its rating for a few seconds
    COMPRESSOR_SURGE_FACTOR: 5, // Fridges, freezers, AC, pumps (4-6x per industry guides)
    MOTOR_SURGE_FACTOR: 3, // Washing machines, blenders, grinders, fans, drills (2-3x)

    // ---- Units ----
    MIN_PV_PANELS: 6,
    SPEC_PV_WATTAGE: 500,
    SPEC_BATTERY_KWH: 5,
    SPEC_INVERTER_KW: 5, // 1-Phase unit
    SPEC_INVERTER_KW_3PH: 10, // 3-Phase unit
    MIN_BATTERIES_3PH: 3, // A 3-phase system needs at least this many battery packs

    // ---- Costs (ETB) ----
    COST_UNIT_PV_PANEL: 15000,
    COST_UNIT_BATTERY: 180000,
    COST_UNIT_INVERTER: 85000,
    COST_UNIT_INVERTER_3PH: 250000,
    COST_INSTALLATION_FLAT: 50000,
    COST_INSTALLATION_BATTERY_ONLY: 30000, // No roof work
    MAINTENANCE_ANNUAL_SOLAR: 5000,
    MAINTENANCE_ANNUAL_BATTERY_ONLY: 2000,

    // ---- Grid ----
    GRID_PRICE_PER_KWH: 5.1, // EEU top residential tier (birr/kWh); solar saves the most expensive kWh first
    GRID_INFLATION_RATE: 0.12,

    // ---- Financial risk & currency ----
    EXCHANGE_RATE_HEDGE_PERCENT: 15,
    ETB_PER_USD: 165, // Fallback when the live CBE rate can't be fetched
    // Outside Ethiopia quotes are in USD; local running costs are entered by the customer, pre-filled with these
    INTL_FUEL_PRICE_USD_PER_LITER: 1.2,
    INTL_GRID_PRICE_USD_PER_KWH: 0.15,
    INTL_GRID_INFLATION_RATE: 0.15, // Outside Ethiopia: electricity price rise per year
    OFFGRID_NIGHT_HOURS: 14, // Off grid: hours a day the battery carries the building (no sun)
    OFFGRID_PV_MARGIN: 1.1, // Off grid: extra solar on top of the cloudiest-month need
    INTL_FUEL_INFLATION_RATE: 0.05,

    // ---- Diesel generator comparison ----
    GEN_AUTO_SIZE: 1, // 1 = scale the generator UP for larger loads, 0 = always the base generator
    GEN_CAPEX: 650000, // Base generator cost (quality 10 kVA silent diesel) - also the MINIMUM
    GEN_FUEL_CONSUMPTION_LPH: 3.5, // Base generator fuel use - also the MINIMUM
    GEN_BASE_KVA: 10,
    GEN_POWER_FACTOR: 0.8,
    GEN_MAX_LOADING: 0.8,
    GEN_IDLE_LPH_PER_KVA: 0.08, // From genset datasheet: no-load fuel (L/h) / rated kVA
    GEN_FUEL_L_PER_KWH: 0.27, // From genset datasheet: extra fuel per kWh delivered
    GEN_MAINTENANCE_COST_PER_HOUR: 50,
    FUEL_PRICE_PER_LITER: 100,
    INFLATION_RATE: 0.15, // Fuel inflation

    // ---- Investment appraisal ----
    ANALYSIS_YEARS: 15,
    DISCOUNT_RATE: 0.15,
    QUOTE_VALID_DAYS: 14, // Prices depend on the exchange rate, so quotes expire

    SETTINGS_VERSION: 2 // Bump when a setting's meaning changes; see migrateSettings()
};

/**
 * Upgrades settings saved by an older version of the app.
 * v2: battery ageing (BATTERY_EOL_CAPACITY) replaced the 10% reserve, so an old saved reserve is reset
 * to 0 to avoid counting the margin twice; MOTOR_SURGE_FACTOR now covers non-compressor motors only.
 */
export function migrateSettings(saved) {
    if (!saved || typeof saved !== 'object') return {};
    const out = { ...saved };
    if (!(Number(out.SETTINGS_VERSION) >= 2)) {
        out.BATTERY_RESERVE_PERCENT = 0;
        out.MOTOR_SURGE_FACTOR = 3;
        if (Number(out.SYSTEM_EFFICIENCY) === 0.85) delete out.SYSTEM_EFFICIENCY;
        out.SETTINGS_VERSION = 2;
    }
    if (!(Number(out.SETTINGS_VERSION) >= 3)) {
        // Dec 2026: Ethiopian price to the current EEU top tier; 15%/year rise outside Ethiopia
        if (Number(out.GRID_PRICE_PER_KWH) === 3) out.GRID_PRICE_PER_KWH = 5.1;
        if (Number(out.INTL_GRID_INFLATION_RATE) === 0.05) out.INTL_GRID_INFLATION_RATE = 0.15;
        out.SETTINGS_VERSION = 3;
    }
    return out;
}

// Settings that are amounts of money (stored in ETB)
export const MONEY_KEYS = [
    'COST_UNIT_PV_PANEL', 'COST_UNIT_BATTERY', 'COST_UNIT_INVERTER', 'COST_UNIT_INVERTER_3PH',
    'COST_INSTALLATION_FLAT', 'COST_INSTALLATION_BATTERY_ONLY',
    'MAINTENANCE_ANNUAL_SOLAR', 'MAINTENANCE_ANNUAL_BATTERY_ONLY',
    'GEN_CAPEX', 'GEN_MAINTENANCE_COST_PER_HOUR', 'FUEL_PRICE_PER_LITER', 'GRID_PRICE_PER_KWH'
];

/** Ethiopian sites (or no site chosen) are quoted in ETB; everywhere else in USD. */
export function currencyForSite(site) {
    if (!site) return 'ETB';
    const cc = (site.countryCode || '').toLowerCase();
    if (cc) return cc === 'et' ? 'ETB' : 'USD';
    return /ethiopia/i.test(site.name || '') ? 'ETB' : 'USD';
}

/**
 * Returns settings in the quote currency. ETB: unchanged. USD: equipment, installation, maintenance and the
 * generator are converted at the hedged CBE rate (the same rate the ETB prices were built with), and the
 * customer's local diesel and electricity prices (USD) replace the Ethiopian ones, with international inflation.
 */
export function localizeConstants(constants, { currency = 'ETB', etbPerUsd, fuelPriceUsd, gridPriceUsd, countryCode } = {}) {
    const c = { ...DEFAULT_CONSTANTS, ...constants };
    if (currency !== 'USD') return { ...c, GRID_PRICE_SOURCE: 'the Ethiopian Electric Utility tariff' };
    const typical = typicalGridPrice(countryCode);
    const rate = (num(etbPerUsd, 0) > 0 ? num(etbPerUsd) : c.ETB_PER_USD) * (1 + num(c.EXCHANGE_RATE_HEDGE_PERCENT, 0) / 100);
    const out = { ...c };
    MONEY_KEYS.forEach(k => { out[k] = num(c[k]) / rate; });
    out.FUEL_PRICE_PER_LITER = num(fuelPriceUsd, 0) > 0 ? num(fuelPriceUsd) : c.INTL_FUEL_PRICE_USD_PER_LITER;
    out.GRID_PRICE_PER_KWH = num(gridPriceUsd, 0) > 0 ? num(gridPriceUsd) : typical.usd;
    out.GRID_PRICE_SOURCE = num(gridPriceUsd, 0) > 0 ? 'the price you entered' : `the ${typical.source}`;
    out.GRID_PRICE_TYPICAL = typical.usd;
    out.GRID_PRICE_TYPICAL_SOURCE = typical.source;
    out.GRID_INFLATION_RATE = c.INTL_GRID_INFLATION_RATE;
    out.INFLATION_RATE = c.INTL_FUEL_INFLATION_RATE;
    out.CURRENCY = 'USD';
    out.CONVERSION_RATE_ETB_PER_USD = Number(rate.toFixed(2));
    return out;
}

/** Money formatter for a currency: whole ETB, or USD with no cents. */
export function formatMoney(value, currency = 'ETB') {
    if (value === null || value === undefined || Number.isNaN(Number(value))) return '-';
    return new Intl.NumberFormat(currency === 'USD' ? 'en-US' : 'en-ET', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(value));
}

export const SYSTEM_TYPES = {
    SOLAR: 'solar', // PV + battery + inverter
    BATTERY_ONLY: 'battery_only' // Battery + inverter charged from the grid, used when the grid fails
};

const num = (v, fallback = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
};

// ---------------------------------------------------------------------------
// Site & PV yield
// ---------------------------------------------------------------------------

/**
 * Normalises a site object (from /api/solar-resource) or falls back to the defaults.
 * Returns { annualPsh, worstPsh, worstMonth, monthlyPsh[12], tMax, name, isDefault }.
 */
export function resolveSite(site, constants = DEFAULT_CONSTANTS) {
    const c = { ...DEFAULT_CONSTANTS, ...constants };
    const monthly = Array.isArray(site?.monthlyPsh) && site.monthlyPsh.length === 12 ? site.monthlyPsh.map(v => num(v)) : null;
    const annual = num(site?.annualPsh, 0) > 0 ? num(site.annualPsh) : (monthly ? monthly.reduce((a, b) => a + b, 0) / 12 : c.PEAK_SUN_HOURS);
    let worst = num(site?.worstPsh, 0) > 0 ? num(site.worstPsh) : null;
    let worstMonth = site?.worstMonth ?? null;
    if (!worst && monthly) {
        worst = Math.min(...monthly);
        worstMonth = monthly.indexOf(worst);
    }
    return {
        name: site?.name || null,
        annualPsh: annual,
        worstPsh: worst || annual,
        worstMonth,
        monthlyPsh: monthly,
        tMax: num(site?.tMax, c.DEFAULT_SITE_TMAX),
        isDefault: !site || !(num(site?.annualPsh, 0) > 0 || monthly)
    };
}

/** AC kWh produced per kWp per sun-hour: itemised losses x heat derating x inverter efficiency. */
export function pvSystemEfficiency(constants = DEFAULT_CONSTANTS, tMax) {
    const c = { ...DEFAULT_CONSTANTS, ...constants };
    if (!c.PV_USE_ITEMISED_LOSSES) return c.SYSTEM_EFFICIENCY;
    const losses = 1 - (c.PV_LOSS_SOILING + c.PV_LOSS_WIRING + c.PV_LOSS_CONNECTIONS + c.PV_LOSS_MISMATCH + c.PV_LOSS_LID);
    const cellTemp = num(tMax, c.DEFAULT_SITE_TMAX) + c.PV_CELL_TEMP_RISE;
    const heat = Math.min(1, 1 + c.PV_TEMP_COEFF * (cellTemp - 25));
    return losses * heat * c.PV_INVERTER_EFFICIENCY;
}

// ---------------------------------------------------------------------------
// Loads
// ---------------------------------------------------------------------------

const COMPRESSOR_KEYWORDS = ['fridge', 'refrigerator', 'freezer', 'compressor', 'air condition', 'a/c', 'ac unit', 'pump', 'chiller', 'cooler'];
const MOTOR_KEYWORDS = ['washing', 'grinder', 'blender', 'mixer', 'motor', 'drill', 'fan', 'vacuum', 'saw'];

/**
 * Start-up multiplier for a load. The item's own `surgeFactor` (from the appliance catalog or a
 * field measurement) wins; otherwise compressor/pump loads get COMPRESSOR_SURGE_FACTOR,
 * other motors MOTOR_SURGE_FACTOR, and everything else (lights, kettles, heaters, electronics) 1.
 */
export function getSurgeFactor(item, constants = DEFAULT_CONSTANTS) {
    const c = { ...DEFAULT_CONSTANTS, ...constants };
    const own = item?.surgeFactor ?? item?.surge_factor;
    if (own !== undefined && own !== null && Number(own) > 0) return Number(own);
    const name = (item?.name || '').toLowerCase();
    if (COMPRESSOR_KEYWORDS.some(k => name.includes(k))) return c.COMPRESSOR_SURGE_FACTOR;
    if (MOTOR_KEYWORDS.some(k => name.includes(k))) return c.MOTOR_SURGE_FACTOR;
    return 1;
}

/**
 * Share of connected load expected to run at the same moment.
 * Falls smoothly from 0.90 (1 unit) to a floor of 0.60 (16+ units).
 */
export function getCoincidenceFactor(applianceCount) {
    if (applianceCount <= 1) return 0.9;
    return Math.max(0.6, 0.9 - 0.02 * (applianceCount - 1));
}

// ---------------------------------------------------------------------------
// Sizing
// ---------------------------------------------------------------------------

/**
 * Sizes PV (unless battery-only), battery and inverter.
 *
 * Per load: watts, quantity, hours (DAILY runtime), dutyCycle, optional surgeFactor,
 * optional backup (false = not powered during outages), optional backupHours.
 *
 * options: { systemType: 'solar' | 'battery_only', site: {annualPsh, worstPsh, monthlyPsh, tMax, name} }
 */
export function calculateSystemSize(loadProfile, outageHours, phase = 'unknown', constants = DEFAULT_CONSTANTS, options = {}) {
    const c = { ...DEFAULT_CONSTANTS, ...constants };
    // Off grid: every appliance, every night, sized for the cloudiest month; solar only
    const offGrid = !!options.offGrid && options.systemType !== SYSTEM_TYPES.BATTERY_ONLY;
    const outage = offGrid ? Math.max(0, num(c.OFFGRID_NIGHT_HOURS, 14)) : Math.max(0, num(outageHours));
    const systemType = options.systemType === SYSTEM_TYPES.BATTERY_ONLY ? SYSTEM_TYPES.BATTERY_ONLY : SYSTEM_TYPES.SOLAR;
    const site = resolveSite(options.site, c);

    const loads = (loadProfile || []).map(item => ({
        name: item.name || 'Load',
        watts: Math.max(0, num(item.watts)),
        quantity: Math.max(0, num(item.quantity, 1)),
        hours: Math.min(24, Math.max(0, num(item.hours))),
        dutyCycle: item.dutyCycle !== undefined ? Math.min(1, Math.max(0, num(item.dutyCycle, 1))) : 1.0,
        backup: offGrid ? true : item.backup !== false,
        backupHours: offGrid ? undefined : item.backupHours,
        surgeFactor: getSurgeFactor(item, c)
    }));

    // 1. Daily energy, outage energy and connected load
    let totalDailyEnergyWh = 0;
    let backupEnergyWh = 0;
    let backupRawPeakW = 0;
    loads.forEach(item => {
        const runningW = item.watts * item.quantity;
        totalDailyEnergyWh += runningW * item.hours * item.dutyCycle;
        if (item.backup) {
            const hoursInOutage = item.backupHours !== undefined && item.backupHours !== null
                ? Math.min(outage, Math.max(0, num(item.backupHours)))
                : Math.min(outage, item.hours);
            backupEnergyWh += runningW * hoursInOutage * item.dutyCycle;
            backupRawPeakW += runningW;
        }
    });

    // 2. Coincident peak, never below the largest single appliance
    const applianceCount = loads.reduce((acc, item) => acc + item.quantity, 0);
    const coincidenceFactor = getCoincidenceFactor(applianceCount);
    const backupLoads = loads.filter(l => l.backup && l.quantity > 0);
    const maxSingleLoad = backupLoads.length > 0 ? Math.max(...backupLoads.map(i => i.watts)) : 0;
    // A field-measured peak (from a site audit) overrides the estimate when higher
    const measuredPeakW = Math.max(0, num(options.measuredPeakW));
    const peakPowerW = Math.max(backupRawPeakW * coincidenceFactor, maxSingleLoad, measuredPeakW);

    // 3. Motor start-up: biggest surge on top of everything else running
    let surgePowerW = peakPowerW;
    backupLoads.forEach(item => {
        if (item.surgeFactor > 1) {
            surgePowerW = Math.max(surgePowerW, peakPowerW - item.watts + item.watts * item.surgeFactor);
        }
    });

    // 4. PV: daily energy / (design sun hours x PV efficiency)
    const pvEfficiency = pvSystemEfficiency(c, site.tMax);
    const designPsh = (c.PV_SIZE_TO_WORST_MONTH || offGrid) ? site.worstPsh : site.annualPsh;
    let requiredPVKw = 0, numPanels = 0, displayedPvKw = 0;
    if (systemType === SYSTEM_TYPES.SOLAR) {
        requiredPVKw = (totalDailyEnergyWh / 1000) / (designPsh * pvEfficiency);
        if (offGrid && totalDailyEnergyWh > 0) {
            // The night share passes through the battery: add its losses, plus a margin
            const nightShare = Math.min(1, backupEnergyWh / totalDailyEnergyWh);
            requiredPVKw *= (1 + nightShare * (1 / (c.INVERTER_EFFICIENCY * c.GRID_CHARGE_EFFICIENCY) - 1)) * num(c.OFFGRID_PV_MARGIN, 1.1);
        }
        numPanels = Math.max(c.MIN_PV_PANELS, Math.ceil((requiredPVKw * 1000) / c.SPEC_PV_WATTAGE - 1e-9));
        displayedPvKw = (numPanels * c.SPEC_PV_WATTAGE) / 1000;
    }

    // 5. Battery: outage energy / (DoD x inverter eff. x end-of-life capacity) + reserve,
    //    and big enough to deliver the peak within its C-rate.
    const energyBasedKwh = ((backupEnergyWh / 1000) / (c.DEPTH_OF_DISCHARGE * c.INVERTER_EFFICIENCY * c.BATTERY_EOL_CAPACITY)) * (1 + c.BATTERY_RESERVE_PERCENT / 100);
    const powerBasedKwh = c.BATTERY_MAX_C_RATE > 0 ? (peakPowerW / 1000) / c.BATTERY_MAX_C_RATE : 0;
    const requiredBatteryKwh = outage > 0 ? Math.max(energyBasedKwh, powerBasedKwh) : 0;
    const is3Phase = phase === '3-phase';
    // Unknown phase is priced as single phase; the report says so (phaseAssumed)
    const phaseAssumed = !is3Phase && phase !== '1-phase';
    const minBatteries = is3Phase ? Math.max(1, Math.round(num(c.MIN_BATTERIES_3PH) || 1)) : 1;
    const neededBatteries = Math.max(1, Math.ceil(requiredBatteryKwh / c.SPEC_BATTERY_KWH - 1e-9));
    const numBatteries = Math.max(minBatteries, neededBatteries);
    const finalBatteryKwh = numBatteries * c.SPEC_BATTERY_KWH;

    // 6. Inverter: max(continuous x 1.25, surge / surge rating), rounded to unit size
    const continuousKw = (peakPowerW / 1000) * c.INVERTER_OVERSIZE_FACTOR;
    const surgeKw = (surgePowerW / 1000) / c.INVERTER_SURGE_RATING;
    const requiredInverterKw = Math.max(continuousKw, surgeKw);
    const unitSize = is3Phase ? c.SPEC_INVERTER_KW_3PH : c.SPEC_INVERTER_KW;
    const numInverters = Math.max(1, Math.ceil(requiredInverterKw / unitSize - 1e-9));
    const finalInverterKw = numInverters * unitSize;

    return {
        systemType,
        offGrid,
        totalDailyEnergyWh,
        backupEnergyWh,
        measuredPeakW: measuredPeakW || null,
        peakPowerW,
        surgePowerW,
        coincidenceFactor,
        loads,
        site: {
            name: site.name,
            annualPsh: Number(site.annualPsh.toFixed(2)),
            worstPsh: Number(site.worstPsh.toFixed(2)),
            worstMonth: site.worstMonth,
            monthlyPsh: site.monthlyPsh,
            tMax: site.tMax,
            isDefault: site.isDefault,
            designPsh: Number(designPsh.toFixed(2))
        },
        pvEfficiency: Number(pvEfficiency.toFixed(3)),
        requirements: {
            pvKw: Number(requiredPVKw.toFixed(2)),
            batteryKwh: Number(requiredBatteryKwh.toFixed(2)),
            inverterKw: Number(requiredInverterKw.toFixed(2))
        },
        recommended: {
            pvKw: Number(displayedPvKw.toFixed(2)),
            batteryKwh: finalBatteryKwh,
            inverterKw: finalInverterKw,
            is3Phase,
            phaseAssumed,
            minBatteriesApplied: numBatteries > neededBatteries,
            units: { panels: numPanels, batteries: numBatteries, inverters: numInverters }
        }
    };
}

// ---------------------------------------------------------------------------
// Diesel generator comparison
// ---------------------------------------------------------------------------

const STANDARD_GEN_KVA = [5, 7.5, 10, 12.5, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125, 150, 200, 250, 300, 400, 500];

/**
 * Diesel generator that would be needed for the same backed-up load.
 * The base generator (GEN_BASE_KVA, GEN_CAPEX, GEN_FUEL_CONSUMPTION_LPH) is the MINIMUM.
 * Larger loads: kVA = peak kW / (power factor x max loading), rounded up to a standard size,
 * cost and fuel scale up from the base in proportion to kVA
 * (fuel also never below idle burn + fuel per kWh x average outage load).
 */
export function sizeGenerator(systemSize, outageHoursPerDay, constants = DEFAULT_CONSTANTS) {
    const c = { ...DEFAULT_CONSTANTS, ...constants };
    if (!c.GEN_AUTO_SIZE) {
        return { kva: c.GEN_BASE_KVA, capex: c.GEN_CAPEX, fuelLph: c.GEN_FUEL_CONSUMPTION_LPH, avgLoadKw: null, autoSized: false };
    }
    const peakKw = (systemSize.peakPowerW || 0) / 1000;
    const neededKva = peakKw / (c.GEN_POWER_FACTOR * c.GEN_MAX_LOADING);
    const minKva = Math.max(c.GEN_BASE_KVA, neededKva);
    const kva = STANDARD_GEN_KVA.find(s => s >= minKva - 1e-9) ?? Math.ceil(minKva / 50) * 50;
    const scale = kva / c.GEN_BASE_KVA; // 1 for the base generator, >1 for larger loads

    const hours = Math.max(0, Number(outageHoursPerDay) || 0);
    const backupWh = systemSize.backupEnergyWh ?? ((systemSize.totalDailyEnergyWh || 0) * hours / 24);
    const avgLoadKw = hours > 0 ? (backupWh / 1000) / hours : 0;
    const loadBasedLph = c.GEN_IDLE_LPH_PER_KVA * kva + c.GEN_FUEL_L_PER_KWH * avgLoadKw;
    const fuelLph = Math.max(c.GEN_FUEL_CONSUMPTION_LPH * scale, loadBasedLph);

    return {
        kva,
        capex: Number(Math.max(c.GEN_CAPEX, c.GEN_CAPEX * scale).toFixed(2)),
        fuelLph: Number(fuelLph.toFixed(2)),
        avgLoadKw: Number(avgLoadKw.toFixed(2)),
        autoSized: true
    };
}


// ---------------------------------------------------------------------------
// Finance
// ---------------------------------------------------------------------------

/** IRR by bisection. Returns null when there is no up-front investment or no sign change. */
export function internalRateOfReturn(cashflows) {
    if (!cashflows.length || cashflows[0] >= 0) return null;
    const npv = (r) => cashflows.reduce((acc, cf, t) => acc + cf / Math.pow(1 + r, t), 0);
    let lo = -0.99, hi = 10;
    if (npv(lo) * npv(hi) > 0) return null;
    for (let i = 0; i < 200; i++) {
        const mid = (lo + hi) / 2;
        if (npv(lo) * npv(mid) <= 0) hi = mid; else lo = mid;
        if (hi - lo < 1e-7) break;
    }
    return Number(((lo + hi) / 2).toFixed(4));
}

/**
 * CRS system vs diesel generator over ANALYSIS_YEARS (default 15).
 * Includes panel degradation, battery replacement in BATTERY_LIFE_YEARS, grid & fuel inflation.
 * Battery-only systems pay for grid energy (with charging losses) to refill the battery.
 */
export function calculateFinancials(systemSize, userInputs, constantsIn = DEFAULT_CONSTANTS) {
    const c = { ...DEFAULT_CONSTANTS, ...constantsIn };
    const { units, pvKw, is3Phase } = systemSize.recommended;
    const { outageHoursPerDay } = userInputs;
    const offGrid = !!systemSize.offGrid;
    // Outages don't happen every day everywhere: scale running costs by days per week
    const outageDaysPerWeek = Math.min(7, Math.max(0, num(userInputs.outageDaysPerWeek, 7)));
    const outageShare = outageDaysPerWeek / 7;
    const batteryOnly = systemSize.systemType === SYSTEM_TYPES.BATTERY_ONLY;
    const years = Math.max(1, Math.round(num(c.ANALYSIS_YEARS, 15)));

    // 1. CAPEX
    const costPV = units.panels * c.COST_UNIT_PV_PANEL;
    const costBattery = units.batteries * c.COST_UNIT_BATTERY;
    const costInverter = units.inverters * (is3Phase ? c.COST_UNIT_INVERTER_3PH : c.COST_UNIT_INVERTER);
    const installation = batteryOnly ? c.COST_INSTALLATION_BATTERY_ONLY : c.COST_INSTALLATION_FLAT;
    const totalCapexSolar = costPV + costBattery + costInverter + installation;

    const generator = sizeGenerator(systemSize, outageHoursPerDay, c);
    const totalCapexDiesel = generator.capex;

    // 2. Energy
    const dailyLoadKwh = systemSize.totalDailyEnergyWh / 1000;
    const annualLoadKwh = dailyLoadKwh * 365;
    const dailyOutageKwh = systemSize.backupEnergyWh !== undefined && !offGrid
        ? systemSize.backupEnergyWh / 1000
        : (outageHoursPerDay / 24) * dailyLoadKwh;
    const annualOutageKwh = dailyOutageKwh * 365 * outageShare;
    const annualGridKwh_DieselScenario = Math.max(0, annualLoadKwh - annualOutageKwh);

    // Electricity price. Outside Ethiopia the customer may give their average monthly bill: it only
    // covers the hours the grid was on, so it is scaled up for the blackout hours, then divided by the
    // building's yearly use to give the price they really pay per kWh.
    const typicalPrice = num(c.GRID_PRICE_TYPICAL, 0) || null;
    const monthlyBill = Math.max(0, num(userInputs.monthlyBill, 0));
    let billBasis = { source: 'tariff', priceSource: c.GRID_PRICE_SOURCE || null };
    if (monthlyBill > 0 && annualLoadKwh > 0) {
        const avgOutageHours = Math.min(23, outageHoursPerDay * outageShare);
        const adjustedMonthlyBill = monthlyBill * 24 / (24 - avgOutageHours);
        c.GRID_PRICE_PER_KWH = (adjustedMonthlyBill * 12) / annualLoadKwh;
        const ratio = typicalPrice ? c.GRID_PRICE_PER_KWH / typicalPrice : 1;
        billBasis = {
            source: 'bill', monthlyBill, adjustedMonthlyBill: Math.round(adjustedMonthlyBill), avgOutageHours: Number(avgOutageHours.toFixed(1)),
            typicalPrice, typicalSource: c.GRID_PRICE_TYPICAL_SOURCE || null,
            check: ratio > 2 ? 'high' : ratio < 0.5 ? 'low' : 'ok'
        };
    }

    const dailyFuelLiters = generator.fuelLph * outageHoursPerDay;
    const annualFuelCostStart = dailyFuelLiters * 365 * outageShare * c.FUEL_PRICE_PER_LITER;
    const annualGenMaintenance = outageHoursPerDay * 365 * outageShare * c.GEN_MAINTENANCE_COST_PER_HOUR;

    const site = resolveSite(systemSize.site, c);
    const pvEff = systemSize.pvEfficiency ?? pvSystemEfficiency(c, site.tMax);
    const annualSolarGenerated = batteryOnly ? 0 : pvKw * site.annualPsh * pvEff * 365;
    // Only solar the home actually uses (directly or via the battery) saves money; the rest is spilled.
    // The share comes from the 24-hour simulation for this load profile.
    let selfConsumption = 1;
    if (annualSolarGenerated > 0) {
        const sim = calculateHourlyEnergy(systemSize, systemSize.totalDailyEnergyWh, userInputs.userType || 'residential', [], c);
        selfConsumption = sim.summary.selfConsumption;
    }
    const annualSolarYear1 = annualSolarGenerated * selfConsumption;
    // Battery-only: outage energy is bought from the grid, plus charging losses
    const chargingLossKwh = batteryOnly ? annualOutageKwh * (1 / c.GRID_CHARGE_EFFICIENCY - 1) : 0;
    const maintenance = batteryOnly ? c.MAINTENANCE_ANNUAL_BATTERY_ONLY : c.MAINTENANCE_ANNUAL_SOLAR;

    // Month by month: in cloudy months the panels make less, so some grid power is still bought
    // even when the yearly totals balance. Without monthly sun data, Addis Ababa's seasonal shape is used.
    const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    const ADDIS_SHAPE = [6.0, 6.3, 6.4, 6.1, 6.0, 5.2, 4.5, 4.6, 5.3, 5.8, 6.0, 5.9];
    const monthlyPsh = site.monthlyPsh || ADDIS_SHAPE;
    const sunWeight = monthlyPsh.map((p, m) => num(p) * DAYS[m]);
    const sunTotal = sunWeight.reduce((a, b) => a + b, 0) || 1;
    const gridKwhSolarPath = (year) => {
        if (offGrid) return 0; // no grid connection needed
        const solar = annualSolarYear1 * Math.pow(1 - c.PV_DEGRADATION_RATE, year - 1);
        if (solar <= 0) return annualLoadKwh + chargingLossKwh;
        let grid = 0;
        for (let m = 0; m < 12; m++) grid += Math.max(0, annualLoadKwh * DAYS[m] / 365 - solar * sunWeight[m] / sunTotal);
        return grid + chargingLossKwh;
    };

    let cumulativeSolar = totalCapexSolar;
    let cumulativeDiesel = totalCapexDiesel;
    const comparisonData = [{ year: 0, Solar: Math.round(cumulativeSolar), Diesel: Math.round(cumulativeDiesel), SolarYearly: 0, DieselYearly: 0 }];

    for (let year = 1; year <= years; year++) {
        const gridRate = Math.pow(1 + c.GRID_INFLATION_RATE, year - 1);
        const fuelRate = Math.pow(1 + c.INFLATION_RATE, year - 1);

        const yearlyDiesel = annualGridKwh_DieselScenario * c.GRID_PRICE_PER_KWH * gridRate
            + annualFuelCostStart * fuelRate + annualGenMaintenance;
        const batteryReplacement = year === Math.round(c.BATTERY_LIFE_YEARS) ? costBattery * c.BATTERY_REPLACEMENT_COST_FACTOR : 0;
        const yearlySolar = maintenance + gridKwhSolarPath(year) * c.GRID_PRICE_PER_KWH * gridRate + batteryReplacement;

        cumulativeDiesel += yearlyDiesel;
        cumulativeSolar += yearlySolar;
        comparisonData.push({
            year,
            Solar: Math.round(cumulativeSolar),
            Diesel: Math.round(cumulativeDiesel),
            SolarYearly: Math.round(yearlySolar),
            DieselYearly: Math.round(yearlyDiesel),
            batteryReplacement: Math.round(batteryReplacement)
        });
    }

    // Payback
    const roiEntry = comparisonData.find(y => y.Solar < y.Diesel);
    const roiYears = roiEntry ? roiEntry.year : `${years}+`;
    let paybackMonths = null;
    for (let i = 1; i < comparisonData.length; i++) {
        const prevGap = comparisonData[i - 1].Solar - comparisonData[i - 1].Diesel;
        const gap = comparisonData[i].Solar - comparisonData[i].Diesel;
        if (prevGap <= 0) { paybackMonths = 0; break; }
        if (gap <= 0) { paybackMonths = Math.round(((i - 1) + prevGap / (prevGap - gap)) * 12); break; }
    }

    const year1Savings = comparisonData[1].DieselYearly - comparisonData[1].SolarYearly;
    const monthlySavingsYear1 = Math.round(year1Savings / 12);
    const cashflows = comparisonData.map((d, y) => (y === 0 ? -(totalCapexSolar - totalCapexDiesel) : d.DieselYearly - d.SolarYearly));
    const npvSavings = cashflows.reduce((acc, cf, y) => acc + cf / Math.pow(1 + c.DISCOUNT_RATE, y), 0);
    const irr = internalRateOfReturn(cashflows);

    // Reporting metrics
    const at = (y) => comparisonData.find(d => d.year === Math.min(y, years));
    const gridRateY3 = Math.pow(1 + c.GRID_INFLATION_RATE, 2);
    const fuelRateY3 = Math.pow(1 + c.INFLATION_RATE, 2);
    const year3TotalDiesel = Math.round(annualGridKwh_DieselScenario * c.GRID_PRICE_PER_KWH * gridRateY3 + annualFuelCostStart * fuelRateY3 + annualGenMaintenance);
    const year3TotalSolar = Math.round(maintenance + gridKwhSolarPath(3) * c.GRID_PRICE_PER_KWH * gridRateY3);
    const annualBillSavings = Math.round((annualGridKwh_DieselScenario - gridKwhSolarPath(1)) * c.GRID_PRICE_PER_KWH);
    // Electricity bill: what the building pays the utility today vs with this system, with the yearly rise
    // Today's bill: the building's use while the grid is on (the same for every option)
    const annualGridKwhToday = annualLoadKwh * (1 - Math.min(23, outageHoursPerDay * outageShare) / 24);
    const billYear = (y) => Math.max(0, annualGridKwhToday - gridKwhSolarPath(y)) * c.GRID_PRICE_PER_KWH * Math.pow(1 + c.GRID_INFLATION_RATE, y - 1);
    const sumBill = (n) => { let t = 0; for (let y = 1; y <= n; y++) t += billYear(y); return Math.round(t); };
    const billToday = annualGridKwhToday * c.GRID_PRICE_PER_KWH;
    const billWith = gridKwhSolarPath(1) * c.GRID_PRICE_PER_KWH;
    const billSaving = batteryOnly ? null : {
        year1: Math.round(Math.max(0, billToday - billWith)),
        monthly1: Math.round(Math.max(0, billToday - billWith) / 12),
        total5: sumBill(5),
        total10: sumBill(10),
        billTodayYearly: Math.round(billToday),
        billWithYearly: Math.round(billWith),
        cutPercent: billToday > 0 ? Math.max(0, Math.min(100, Math.round((1 - billWith / billToday) * 100))) : 0,
        priceRisePercent: Math.round(c.GRID_INFLATION_RATE * 100),
        offGrid,
        ...billBasis,
        pricePerKwh: Number(c.GRID_PRICE_PER_KWH.toFixed(3))
    };
    const solarFraction = annualLoadKwh > 0 && !batteryOnly
        ? Math.min(100, Math.round((Math.min(annualSolarYear1, annualLoadKwh) / annualLoadKwh) * 100))
        : 0;

    return {
        systemType: systemSize.systemType || SYSTEM_TYPES.SOLAR,
        offGrid,
        billSaving,
        capexSolar: totalCapexSolar,
        capexDiesel: totalCapexDiesel,
        panelCost: costPV,
        batteryCost: costBattery,
        inverterCost: costInverter,
        installationCost: installation,
        roiYears,
        paybackMonths,
        monthlySavingsYear1,
        npvSavings: Math.round(npvSavings),
        irr, // null when the CRS system costs less up front (no investment to earn a return on)
        analysisYears: years,
        outageDaysPerWeek,
        generator,
        comparisonData,
        analysis: {
            year3TotalDiesel,
            year3TotalSolar,
            annualBillSavings,
            solarFraction,
            annualSolarKwh: Math.round(annualSolarGenerated),
            annualSolarUsedKwh: Math.round(annualSolarYear1),
            selfConsumption: Number(selfConsumption.toFixed(2)),
            tco5YearSolar: at(5).Solar,
            tco5YearDiesel: at(5).Diesel,
            tcoLifetimeSolar: at(years).Solar,
            tcoLifetimeDiesel: at(years).Diesel
        }
    };
}

// ---------------------------------------------------------------------------
// 24-hour simulation
// ---------------------------------------------------------------------------

/**
 * 24-hour simulation. simOptions: { outageStartHour (0-23), outageHours } - during that window the grid
 * is off and only solar + battery can serve the load. A warm-up day runs first so the battery's
 * state of charge is realistic. Battery-only systems recharge from the grid whenever it is on.
 */
export function calculateHourlyEnergy(systemSize, totalDailyLoadWh, userType = 'residential', appliances = [], constants = DEFAULT_CONSTANTS, simOptions = {}) {
    const { pvKw, batteryKwh } = systemSize.recommended;
    const c = { ...DEFAULT_CONSTANTS, ...constants };
    const site = resolveSite(systemSize.site, c);
    const pvEff = systemSize.pvEfficiency ?? pvSystemEfficiency(c, site.tMax);
    const hourlyData = [];

    const batteryCapacityWh = batteryKwh * 1000;
    const minSoCWh = batteryCapacityWh * (1 - c.DEPTH_OF_DISCHARGE);
    let batterySoC = Math.max(batteryCapacityWh * 0.5, minSoCWh);

    let distribution = [];
    let note = "";
    const isCoffeeShop = userType === 'sme' && appliances.some(a =>
        a.name.toLowerCase().includes('espresso') ||
        a.name.toLowerCase().includes('grinder') ||
        a.name.toLowerCase().includes('restaurant')
    );

    if (isCoffeeShop) {
        // COFFEE SHOP / RESTAURANT PROFILE
        // High traffic: Morning (8-10), Noon (12-14), Late (17-20)
        note = "Assumption: Coffee Shop / Restaurant Profile (Peaks at Breakfast, Lunch, Dinner)";
        distribution = [
            0.01, 0.01, 0.01, 0.01, 0.01, 0.02, // 0-5 (Closed)
            0.04, 0.06, 0.08, 0.08, 0.06, 0.05, // 6-11 (Morning Rush 8-10)
            0.07, 0.09, 0.09, 0.06, 0.05, 0.07, // 12-17 (Lunch Peak 12-14)
            0.09, 0.09, 0.07, 0.04, 0.02, 0.01  // 18-23 (Dinner/Evening Peak 18-20, then close)
        ];
    } else if (userType === 'sme') {
        // STANDARD OFFICE / RETAIL PROFILE
        // Flat curve during business hours (9-17)
        note = "Assumption: Commercial Office / Retail Profile (Steady Day Usage 9am-5pm)";
        distribution = [
            0.02, 0.02, 0.02, 0.02, 0.02, 0.03, // 0-5 (Base load)
            0.05, 0.08, 0.10, 0.10, 0.10, 0.10, // 6-11 (Open 8/9am -> High Flat)
            0.10, 0.10, 0.10, 0.10, 0.10, 0.05, // 12-17 (High Flat -> Close 5pm)
            0.03, 0.02, 0.02, 0.02, 0.02, 0.02  // 18-23 (Closed)
        ];
    } else {
        // RESIDENTIAL PROFILE (Default)
        // Morning rise, Day dip, Evening Peak
        note = "Assumption: Residential Profile (Morning & Evening Peaks)";
        distribution = [
            0.02, 0.02, 0.02, 0.02, 0.02, 0.04, // 0-5
            0.08, 0.10, 0.06, 0.04, 0.03, 0.03, // 6-11
            0.03, 0.03, 0.03, 0.04, 0.05, 0.08, // 12-17
            0.10, 0.10, 0.08, 0.06, 0.04, 0.03  // 18-23
        ];
    }

    // Normalize distribution to ensures sum is exactly 1.0 reduces drift
    const sumDist = distribution.reduce((a, b) => a + b, 0); const normalizedDist = distribution.map(v => v / sumDist);

    // Solar: bell curve centred on 13:00, scaled so the day's total = kWp x sun hours x PV efficiency
    const sigma = 2.5;
    const shape = Array.from({ length: 24 }, (_, i) => Math.exp(-0.5 * ((i - 13) / sigma) ** 2));
    const shapeSum = shape.reduce((a, b) => a + b, 0);
    const dailySolarWh = pvKw * 1000 * site.annualPsh * pvEff;

    const batteryOnly = systemSize.systemType === SYSTEM_TYPES.BATTERY_ONLY;
    const chargerWh = Math.max(0, Math.min(systemSize.recommended.inverterKw || 0, batteryKwh * c.GRID_CHARGER_C_RATE)) * 1000;
    const outageHours = Math.max(0, Math.min(24, Math.round(num(simOptions.outageHours, 0))));
    const outageStart = ((Math.round(num(simOptions.outageStartHour, 18)) % 24) + 24) % 24;
    const isGridOff = (h) => outageHours > 0 && ((h - outageStart + 24) % 24) < outageHours;

    // Backup reserve: outside outages the battery only cycles down to what the outage needs
    // (as hybrid inverters do with a "backup reserve" setting), and is topped up from the grid if solar falls short.
    const outageNeedWh = outageHours > 0 ? (systemSize.backupEnergyWh || 0) / c.INVERTER_EFFICIENCY : 0;
    const reserveWh = Math.min(batteryCapacityWh, minSoCWh + outageNeedWh);

    let solarTotal = 0, exportTotal = 0, unservedTotal = 0;
    for (let day = 0; day < 2; day++) { // day 0 = warm-up, day 1 = reported
        for (let i = 0; i < 24; i++) {
            const gridOff = isGridOff(i);
            const solarGenWh = dailySolarWh * (shape[i] / shapeSum);
            const loadWh = totalDailyLoadWh * normalizedDist[i];
            const netEnergy = solarGenWh - loadWh;
            let gridImport = 0, gridExport = 0, batteryFlow = 0, unserved = 0, gridCharge = 0;

            if (netEnergy > 0) {
                const chargeAmount = Math.min(netEnergy, batteryCapacityWh - batterySoC);
                batterySoC += chargeAmount;
                batteryFlow = chargeAmount;
                gridExport = netEnergy - chargeAmount; // exported or spilled
            } else {
                const deficit = -netEnergy;
                // With the grid on, a solar system serves the home from the grid and keeps the battery for outages
                // only after the battery has done its evening shift; battery-only systems keep the battery full.
                const floorWh = gridOff ? minSoCWh : reserveWh;
                const useBattery = gridOff || !batteryOnly;
                const dischargeAmount = useBattery ? Math.min(deficit, Math.max(0, batterySoC - floorWh)) : 0;
                batterySoC -= dischargeAmount;
                batteryFlow = -dischargeAmount;
                const rest = deficit - dischargeAmount;
                if (gridOff) unserved = rest; else gridImport = rest;
            }
            // Grid on: battery-only systems refill completely; solar systems refill up to the backup reserve
            const targetWh = batteryOnly ? batteryCapacityWh : reserveWh;
            if (!gridOff && batterySoC < targetWh && chargerWh > 0) {
                gridCharge = Math.min(chargerWh, targetWh - batterySoC);
                batterySoC += gridCharge;
                gridImport += gridCharge / c.GRID_CHARGE_EFFICIENCY;
                batteryFlow += gridCharge;
            }

            if (day === 1) {
                solarTotal += solarGenWh;
                exportTotal += gridExport;
                unservedTotal += unserved;
                hourlyData.push({
                    hour: `${i}:00`,
                    solar: Math.round(solarGenWh),
                    load: Math.round(loadWh),
                    batteryState: batteryCapacityWh > 0 ? Math.round((batterySoC / batteryCapacityWh) * 100) : 0,
                    batteryFlow: Math.round(batteryFlow),
                    gridImport: Math.round(gridImport),
                    gridExport: Math.round(gridExport),
                    gridOff,
                    unserved: Math.round(unserved)
                });
            }
        }
    }

    const summary = {
        selfConsumption: solarTotal > 0 ? Math.max(0, Math.min(1, (solarTotal - exportTotal) / solarTotal)) : 1,
        unservedWh: Math.round(unservedTotal),
        outageStartHour: outageHours > 0 ? outageStart : null,
        outageHours
    };

    if (systemSize.systemType === SYSTEM_TYPES.BATTERY_ONLY) {
        note = 'Battery-only system: the battery is charged from the grid and powers your loads when the grid fails. ' + note;
    }
    return { data: hourlyData, note, summary };
}

// ---------------------------------------------------------------------------
// Design checks
// ---------------------------------------------------------------------------

export function checkOptimality(systemSize, outageHours, constants = DEFAULT_CONSTANTS) {
    const c = { ...DEFAULT_CONSTANTS, ...constants };
    const { pvKw, batteryKwh, inverterKw } = systemSize.recommended;
    const batteryOnly = systemSize.systemType === SYSTEM_TYPES.BATTERY_ONLY;
    const site = resolveSite(systemSize.site, c);
    const pvEff = systemSize.pvEfficiency ?? pvSystemEfficiency(c, site.tMax);
    const warnings = [];

    const usableNowKwh = batteryKwh * c.DEPTH_OF_DISCHARGE * c.INVERTER_EFFICIENCY;
    const usableEolKwh = usableNowKwh * c.BATTERY_EOL_CAPACITY;
    const peakLoadKw = (systemSize.peakPowerW || 0) / 1000;
    const backupKwh = (systemSize.backupEnergyWh ?? (peakLoadKw * 1000 * outageHours)) / 1000;

    // 1. Battery covers the outage, today and at end of warranty
    if (backupKwh > usableNowKwh) {
        warnings.push({ type: 'warning', message: `Battery (${batteryKwh} kWh) is tight for ${outageHours} hours with the selected loads. Consider reducing load or adding a module.` });
    } else if (backupKwh > usableEolKwh) {
        warnings.push({ type: 'warning', message: `Battery covers ${outageHours} hours today, but not after ageing to ${Math.round(c.BATTERY_EOL_CAPACITY * 100)}% capacity. Consider one more module.` });
    } else {
        warnings.push({ type: 'success', message: `Battery covers ${outageHours} hours of outage, even after ageing to ${Math.round(c.BATTERY_EOL_CAPACITY * 100)}% capacity.` });
    }

    // 2. Recharge
    if (batteryOnly) {
        const chargerKw = Math.max(0.1, Math.min(inverterKw, batteryKwh * c.GRID_CHARGER_C_RATE));
        const rechargeH = (backupKwh / c.GRID_CHARGE_EFFICIENCY) / chargerKw;
        warnings.push({
            type: rechargeH > 8 ? 'warning' : 'success',
            message: `Recharges from the grid in about ${rechargeH.toFixed(1)} hours after a full outage${rechargeH > 8 ? '. Back-to-back outages may leave it partly charged.' : '.'}`
        });
    } else {
        const worstDayKwh = pvKw * site.worstPsh * pvEff;
        const dailyLoadKwh = systemSize.totalDailyEnergyWh / 1000;
        if (worstDayKwh < usableNowKwh) {
            warnings.push({ type: 'warning', message: `In the cloudiest month the ${pvKw} kWp array (about ${worstDayKwh.toFixed(1)} kWh/day) may not fully recharge the battery in one day.` });
        } else {
            warnings.push({ type: 'success', message: `Solar recharges the battery within a day, even in the cloudiest month.` });
        }
        if (worstDayKwh < dailyLoadKwh) {
            warnings.push({ type: 'info', message: `In the cloudiest month solar covers about ${Math.round((worstDayKwh / dailyLoadKwh) * 100)}% of daily use; the grid covers the rest.` });
        }
    }

    // 3. Inverter headroom and motor start
    if (peakLoadKw > 0 && (inverterKw - peakLoadKw) / peakLoadKw < 0.2) {
        warnings.push({ type: 'warning', message: `Inverter (${inverterKw} kW) is running close to capacity. Avoid adding more heavy appliances.` });
    }
    if (systemSize.surgePowerW > peakPowerSafe(systemSize)) {
        warnings.push({ type: 'info', message: `Largest motor start needs about ${(systemSize.surgePowerW / 1000).toFixed(1)} kW for a few seconds; the ${inverterKw} kW inverter is sized for it.` });
    }
    return warnings;
}

function peakPowerSafe(systemSize) {
    return (systemSize.peakPowerW || 0) * 1.5;
}

/**
 * Footnote for a quote whose grid phase the customer did not know: it is priced
 * as single phase, and a three-phase site costs more. Null when the phase is known.
 */
export function phaseFootnote(systemSize, constants = DEFAULT_CONSTANTS, { withPrice = true } = {}) {
    if (!systemSize?.recommended?.phaseAssumed) return null;
    const minPacks = Math.max(1, Math.round(Number(constants?.MIN_BATTERIES_3PH ?? DEFAULT_CONSTANTS.MIN_BATTERIES_3PH) || 1));
    return withPrice
        ? `The grid connection type was not known, so this estimate assumes a single-phase connection. If the site is three-phase, the cost will be revised upward: it needs a three-phase inverter and at least ${minPacks} battery packs.`
        : `The grid connection type was not known, so this design assumes a single-phase connection. A three-phase site needs a three-phase inverter and at least ${minPacks} battery packs.`;
}

