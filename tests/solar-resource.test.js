import { describe, it, expect, vi, afterEach } from 'vitest';
import handler, { parsePower } from '../api/solar-resource.js';
import geocode from '../api/geocode.js';

const res = () => { const r = { code: 0, body: null, headers: {} }; r.setHeader = (k, v) => { r.headers[k] = v; }; r.status = c => { r.code = c; return r; }; r.json = b => { r.body = b; return r; }; return r; };
const POWER = {
    properties: { parameter: {
        ALLSKY_SFC_SW_DWN: { JAN: 6.1, FEB: 6.5, MAR: 6.6, APR: 6.2, MAY: 5.9, JUN: 5.2, JUL: 4.3, AUG: 4.5, SEP: 5.3, OCT: 5.9, NOV: 6.0, DEC: 5.9, ANN: 5.7 },
        T2M_MAX: { JAN: 23, FEB: 24, MAR: 25, APR: 24, MAY: 24, JUN: 22, JUL: 20, AUG: 20, SEP: 21, OCT: 22, NOV: 22, DEC: 22, ANN: 22.4 }
    } },
    parameters: { ALLSKY_SFC_SW_DWN: { units: 'kW-hr/m^2/day' } }
};
afterEach(() => vi.unstubAllGlobals());

describe('/api/solar-resource', () => {
    it('parses NASA POWER climatology', () => {
        const d = parsePower(POWER);
        expect(d.annualPsh).toBe(5.7);
        expect(d.worstPsh).toBe(4.3);
        expect(d.worstMonth).toBe(6);
        expect(d.tMax).toBe(22.4);
    });
    it('converts MJ/m2/day to kWh/m2/day', () => {
        const mj = JSON.parse(JSON.stringify(POWER));
        Object.keys(mj.properties.parameter.ALLSKY_SFC_SW_DWN).forEach(k => { mj.properties.parameter.ALLSKY_SFC_SW_DWN[k] *= 3.6; });
        mj.parameters.ALLSKY_SFC_SW_DWN.units = 'MJ/m^2/day';
        expect(parsePower(mj).annualPsh).toBe(5.7);
    });
    it('rejects bad coordinates and missing data', async () => {
        const r = res(); await handler({ query: { lat: '200', lon: '0' } }, r); expect(r.code).toBe(400);
        const bad = JSON.parse(JSON.stringify(POWER)); bad.properties.parameter.ALLSKY_SFC_SW_DWN.JUL = -999;
        expect(() => parsePower(bad)).toThrow();
    });
    it('returns site data from the API', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => POWER })));
        const r = res(); await handler({ query: { lat: '9.03', lon: '38.74' } }, r);
        expect(r.code).toBe(200);
        expect(r.body.monthlyPsh).toHaveLength(12);
    });
});

describe('/api/geocode', () => {
    it('labels search results', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ([{ lat: '11.59', lon: '37.39', name: 'Bahir Dar', address: { city: 'Bahir Dar', state: 'Amhara', country: 'Ethiopia', country_code: 'et' } }]) })));
        const r = res(); await geocode({ query: { q: 'Bahir Dar' } }, r);
        expect(r.body.results[0]).toEqual({ name: 'Bahir Dar, Amhara, Ethiopia', lat: 11.59, lon: 37.39, countryCode: 'et' });
    });
    it('reverse-geocodes a point', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ lat: '9.03', lon: '38.74', address: { city: 'Addis Ababa', country: 'Ethiopia' } }) })));
        const r = res(); await geocode({ query: { lat: '9.03', lon: '38.74' } }, r);
        expect(r.body.results[0].name).toBe('Addis Ababa, Ethiopia');
    });
});
