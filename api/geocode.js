/**
 * GET /api/geocode?q=Bahir Dar          -> place search
 * GET /api/geocode?lat=9.03&lon=38.74   -> name of a point (for "use my location")
 * Uses OpenStreetMap Nominatim (data (c) OpenStreetMap contributors, ODbL).
 * Server side so we can send a proper User-Agent and cache, as Nominatim's usage policy asks.
 */
const BASE = 'https://nominatim.openstreetmap.org';
const UA = 'CRS-Backup-Calculator/1.0 (+https://crs-backup-calculator.vercel.app)';

function label(item) {
    const a = item.address || {};
    const place = a.city || a.town || a.village || a.hamlet || a.suburb || a.county || item.name;
    const region = a.state || a.region;
    return [place, region, a.country].filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i).join(', ') || item.display_name;
}

export default async function handler(req, res) {
    const q = (req.query?.q || '').toString().trim();
    const lat = Number(req.query?.lat);
    const lon = Number(req.query?.lon);
    let url;
    if (q) {
        if (q.length < 2 || q.length > 120) return res.status(400).json({ error: 'Search text must be 2-120 characters' });
        url = `${BASE}/search?format=jsonv2&addressdetails=1&limit=6&q=${encodeURIComponent(q)}`;
    } else if (Number.isFinite(lat) && Number.isFinite(lon)) {
        url = `${BASE}/reverse?format=jsonv2&addressdetails=1&zoom=10&lat=${lat}&lon=${lon}`;
    } else {
        return res.status(400).json({ error: 'Give q (place name) or lat and lon' });
    }
    try {
        const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json', 'Accept-Language': 'en' } });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = await r.json();
        const items = (Array.isArray(data) ? data : [data]).filter(d => d && d.lat && d.lon);
        res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
        return res.status(200).json({
            results: items.map(d => ({ name: label(d), lat: Number(d.lat), lon: Number(d.lon), countryCode: (d.address?.country_code || '').toLowerCase() || null })),
            attribution: 'Data (c) OpenStreetMap contributors'
        });
    } catch (e) {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(502).json({ error: 'Place search is unavailable right now', details: e.message });
    }
}
