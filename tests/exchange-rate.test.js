import { describe, it, expect, vi, afterEach } from 'vitest';
import handler from '../api/exchange-rate.js';

const mockRes = () => {
    const res = { headers: {}, code: 0, body: null };
    res.setHeader = (k, v) => { res.headers[k] = v; };
    res.status = (c) => { res.code = c; return res; };
    res.json = (b) => { res.body = b; return res; };
    return res;
};

afterEach(() => { vi.unstubAllGlobals(); delete process.env.ALLRATESTODAY_API_KEY; });

describe('/api/exchange-rate', () => {
    it('reads the USD transactional selling rate from a CBE response', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => ({
            ok: true,
            json: async () => ([{
                Date: '2026-12-07',
                ExchangeRate: [
                    { currency: { CurrencyCode: 'EUR' }, cashBuying: 180, cashSelling: 184, transactionalBuying: 181, transactionalSelling: 185 },
                    { currency: { CurrencyCode: 'USD' }, cashBuying: 160.1, cashSelling: 163.3, transactionalBuying: 161.0, transactionalSelling: 164.22 }
                ]
            }])
        })));
        const res = mockRes();
        await handler({}, res);
        expect(res.code).toBe(200);
        expect(res.body.rate_sell).toBe(164.22);
        expect(res.body.rate_buy).toBe(161.0);
        expect(res.body.source).toBe('Commercial Bank of Ethiopia');
        expect(res.body.rate_date).toBe('2026-12-07');
    });

    it('returns 502 with details when the bank cannot be reached', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })));
        const res = mockRes();
        await handler({}, res);
        expect(res.code).toBe(502);
        expect(res.body.details.length).toBe(2);
    });

    it('uses the backup source when configured', async () => {
        process.env.ALLRATESTODAY_API_KEY = 'test';
        vi.stubGlobal('fetch', vi.fn(async (url) => url.includes('combanketh')
            ? { ok: false, status: 500, json: async () => ({}) }
            : { ok: true, json: async () => ({ bank: 'cbeth', buy: 161, sell: 164.5, bank_updated_at: '2026-12-07T06:00:00Z' }) }));
        const res = mockRes();
        await handler({}, res);
        expect(res.code).toBe(200);
        expect(res.body.rate_sell).toBe(164.5);
    });
});
