import { describe, it, expect } from 'vitest';
import { checkQuotePrices } from './quotePrices';
import { DEFAULT_CONSTANTS as D, localizeConstants } from './logic';

const live = { ...D, COST_UNIT_BATTERY: 361090, COST_UNIT_INVERTER_3PH: 869976, COST_UNIT_PV_PANEL: 35365 };
const quoteWith = (settings, currency = 'ETB') => ({ quote: { currency, settings } });

describe('checkQuotePrices', () => {
    it('flags a quote priced with the built-in defaults', () => {
        expect(checkQuotePrices(quoteWith(D), live).status).toBe('defaults');
    });
    it('accepts a quote priced with the current settings', () => {
        expect(checkQuotePrices(quoteWith(live), live).status).toBe('current');
    });
    it('lists prices that changed since the quote', () => {
        const older = { ...live, COST_UNIT_BATTERY: 300000 };
        const r = checkQuotePrices(quoteWith(older), live);
        expect(r.status).toBe('changed');
        expect(r.changed).toEqual(['COST_UNIT_BATTERY']);
    });
    it('compares USD quotes in ETB through the quote exchange rate', () => {
        const usd = localizeConstants(live, { currency: 'USD', etbPerUsd: 180 });
        expect(checkQuotePrices(quoteWith(usd, 'USD'), live).status).toBe('current');
        const usdDefaults = localizeConstants(D, { currency: 'USD', etbPerUsd: 180 });
        expect(checkQuotePrices(quoteWith(usdDefaults, 'USD'), live).status).toBe('defaults');
    });
    it('does not flag when the live settings are the defaults too', () => {
        expect(checkQuotePrices(quoteWith(D), D).status).toBe('current');
    });
    it('returns unknown for quotes made before prices were stored with them', () => {
        expect(checkQuotePrices({}, live).status).toBe('unknown');
    });
});
