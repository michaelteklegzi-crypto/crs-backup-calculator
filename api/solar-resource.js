/**
 * GET /api/solar-resource?lat=9.03&lon=38.74
 * Long-term monthly solar resource and temperature for any point on Earth,
 * from NASA POWER (Climatology API, Renewable Energy community). Free, no key.
 *
 * Response: { lat, lon, monthlyPsh[12], annualPsh, worstPsh, worstMonth, monthlyTmax[12], tMax, source }
 * Peak sun hours (PSH) = daily irradiation in kWh/m2/day on a horizontal surface.
 */
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const TIMEOUT_MS = 15000;

const toKwh = (value, units) => (/MJ/i.test(units || '') ? value / 3.6 : value);

export function parsePower(json) {
    const params = json?.properties?.parameter || {};
    const ghi = params.ALLSKY_SFC_SW_DWN;
    const tmax = params.T2M_MAX;
    if (!ghi) throw new Error('NASA POWER response has no irradiance data');
    const units = json?.parameters?.ALLSKY_SFC_SW_DWN?.units || json?.parameters?.ALLSKY_SFC_SW_DWN?.unit || 'kW-hr/m^2/day';
    const valid = (v) => typeof v === 'number' && v > -900; // POWER uses -999 for missing
    const monthlyPsh = MONTHS.map(m => (valid(ghi[m]) ? Number(toKwh(ghi[m], units).toFixed(2)) : null));
    if (monthlyPsh.some(v => v === null)) throw new Error('Irradiance data incomplete for this location');
    const annualPsh = valid(ghi.ANN) ? Number(toKwh(ghi.ANN, units).toFixed(2)) : Number((monthlyPsh.reduce((a, b) => a + b, 0) / 12).toFixed(2));
    const worstPsh = Math.min(...monthlyPsh);
    const monthlyTmax = tmax ? MONTHS.map(m => (valid(tmax[m]) ? Number(tmax[m].toFixed(1)) : null)) : null;
    const tMax = tmax && valid(tmax.ANN) ? Number(tmax.ANN.toFixed(1)) : null;
    return { monthlyPsh, annualPsh, worstPsh, worstMonth: monthlyPsh.indexOf(worstPsh), monthlyTmax, tMax };
}

export default async function handler(req, res) {
    const lat = Number(req.query?.lat);
    const lon = Number(req.query?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        return res.status(400).json({ error: 'Give lat (-90..90) and lon (-180..180)' });
    }
    const url = `https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=ALLSKY_SFC_SW_DWN,T2M_MAX&community=RE&latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&format=JSON`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
        const r = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
        if (!r.ok) throw new Error(`NASA POWER answered HTTP ${r.status}`);
        const data = parsePower(await r.json());
        // Climatology does not change: cache for a week at the edge
        res.setHeader('Cache-Control', 's-maxage=604800, stale-while-revalidate=2592000');
        return res.status(200).json({ lat, lon, ...data, source: 'NASA POWER climatology (CERES/MERRA-2)', source_url: 'https://power.larc.nasa.gov/' });
    } catch (e) {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(502).json({ error: 'Could not get solar data for this location', details: e.name === 'AbortError' ? 'NASA POWER timed out' : e.message });
    } finally {
        clearTimeout(timer);
    }
}
