import { DEFAULT_CONSTANTS } from './logic';

// Equipment and installation prices a quote is built from (stored in ETB in the settings)
export const PRICE_KEYS = [
    'COST_UNIT_PV_PANEL', 'COST_UNIT_BATTERY', 'COST_UNIT_INVERTER', 'COST_UNIT_INVERTER_3PH',
    'COST_INSTALLATION_FLAT', 'COST_INSTALLATION_BATTERY_ONLY'
];

const close = (a, b) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.005);

/**
 * Which prices a saved quote was made with, compared with the current settings.
 * Each quote keeps the settings it was priced with (analysis_json.quote.settings, in the quote currency).
 *   'defaults' : priced with the app's built-in prices (shared settings had not loaded on that device)
 *   'changed'  : priced with older settings; `changed` lists the prices that differ now
 *   'current'  : same prices as now
 *   'unknown'  : quote made before prices were recorded with it
 */
export function checkQuotePrices(analysisJson, current) {
    const q = analysisJson?.quote;
    const s = q?.settings;
    if (!s || !current) return { status: 'unknown', changed: [] };
    const rate = q.currency === 'USD' ? Number(s.CONVERSION_RATE_ETB_PER_USD) || 0 : 1;
    if (!rate) return { status: 'unknown', changed: [] };
    const inEtb = (k) => Number(s[k]) * rate;
    const currentDiffersFromDefaults = PRICE_KEYS.some(k => !close(Number(current[k]), DEFAULT_CONSTANTS[k]));
    const quotedAtDefaults = ['COST_UNIT_PV_PANEL', 'COST_UNIT_BATTERY', 'COST_UNIT_INVERTER', 'COST_UNIT_INVERTER_3PH']
        .every(k => close(inEtb(k), DEFAULT_CONSTANTS[k]));
    if (quotedAtDefaults && currentDiffersFromDefaults) return { status: 'defaults', changed: PRICE_KEYS };
    const changed = PRICE_KEYS.filter(k => !close(inEtb(k), Number(current[k])));
    return { status: changed.length ? 'changed' : 'current', changed };
}
