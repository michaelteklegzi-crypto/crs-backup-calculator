import React, { useState } from 'react';
import { MapPin, Search, Crosshair, Sun, Loader2, X } from 'lucide-react';

const MONTH_LABELS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * Lets the user pick the installation site anywhere in the world (search or GPS),
 * then loads that site's monthly sun hours and temperature from /api/solar-resource.
 *
 * value: { name, lat, lon, monthlyPsh[12], annualPsh, worstPsh, worstMonth, tMax } | null
 */
const SiteLocationPicker = ({ value, onChange, defaultPsh = 5.5, showSun = true }) => {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState([]);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');

    const loadSun = async (place) => {
        setBusy('Loading sun data…');
        setError('');
        try {
            const r = await fetch(`/api/solar-resource?lat=${place.lat}&lon=${place.lon}`);
            const data = await r.json();
            if (!r.ok) throw new Error(data.details || data.error || `HTTP ${r.status}`);
            onChange({ ...data, name: place.name, lat: place.lat, lon: place.lon, countryCode: place.countryCode || null });
            setResults([]);
            setQuery('');
        } catch (e) {
            setError(`Couldn't load sun data for ${place.name}: ${e.message}. The Ethiopian average is used meanwhile.`);
        } finally {
            setBusy('');
        }
    };

    const search = async (e) => {
        e?.preventDefault();
        if (query.trim().length < 2) return;
        setBusy('Searching…');
        setError('');
        try {
            const r = await fetch(`/api/geocode?q=${encodeURIComponent(query.trim())}`);
            const data = await r.json();
            if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
            setResults(data.results || []);
            if (!data.results?.length) setError('No places found. Try a nearby town or add the region, e.g. "Adama, Oromia".');
        } catch (err) {
            setError(`Search failed: ${err.message}`);
        } finally {
            setBusy('');
        }
    };

    const useMyLocation = () => {
        if (!navigator.geolocation) {
            setError('This browser cannot share its location. Search for the place instead.');
            return;
        }
        setBusy('Finding your location…');
        setError('');
        navigator.geolocation.getCurrentPosition(async (pos) => {
            const lat = Number(pos.coords.latitude.toFixed(4));
            const lon = Number(pos.coords.longitude.toFixed(4));
            let name = `${lat}, ${lon}`;
            let countryCode = null;
            try {
                const r = await fetch(`/api/geocode?lat=${lat}&lon=${lon}`);
                const data = await r.json();
                if (r.ok && data.results?.[0]?.name) { name = data.results[0].name; countryCode = data.results[0].countryCode || null; }
            } catch (e) { /* keep coordinates as the name */ }
            loadSun({ name, lat, lon, countryCode });
        }, (err) => {
            setBusy('');
            setError(err.code === 1 ? 'Location permission was refused. Search for the place instead.' : 'Could not get your location. Search for the place instead.');
        }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
    };

    const maxPsh = value?.monthlyPsh ? Math.max(...value.monthlyPsh, 1) : 1;

    return (
        <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--color-border-glass)', borderRadius: '1rem', padding: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <MapPin size={18} color="var(--color-accent-electric-blue)" />
                <h3 style={{ fontSize: '1.05rem', color: 'white', margin: 0 }}>Installation site</h3>
            </div>

            {value ? (
                <div style={{ marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                        <div>
                            <div style={{ color: 'white', fontWeight: 600 }}>{value.name}</div>
                            <div style={{ color: 'var(--color-text-muted)', fontSize: '0.8rem' }}>{value.lat}, {value.lon}</div>
                        </div>
                        <button onClick={() => onChange(null)} className="btn-icon-only" title="Clear location" aria-label="Clear location"><X size={16} /></button>
                    </div>
                    {showSun && (<>
                    <div className="keep-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', margin: '1rem 0' }}>
                        <div>
                            <div style={{ fontSize: '1.4rem', fontWeight: 700, color: 'white' }}>{value.annualPsh.toFixed(1)} h</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>Sun hours/day (year)</div>
                        </div>
                        <div>
                            <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#eab308' }}>{value.worstPsh.toFixed(1)} h</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>Cloudiest month ({MONTH_NAMES[value.worstMonth] || '—'})</div>
                        </div>
                        <div>
                            <div style={{ fontSize: '1.4rem', fontWeight: 700, color: 'white' }}>{value.tMax != null ? `${Math.round(value.tMax)}°C` : '—'}</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>Avg. daytime high</div>
                        </div>
                    </div>
                    {value.monthlyPsh && (
                        <svg viewBox="0 0 240 64" width="100%" height="64" role="img" aria-label="Sun hours by month">
                            {value.monthlyPsh.map((v, i) => {
                                const h = (v / maxPsh) * 46;
                                const worst = i === value.worstMonth;
                                return (
                                    <g key={i}>
                                        <rect x={i * 20 + 3} y={50 - h} width="14" height={h} rx="2" fill={worst ? '#eab308' : 'var(--color-accent-electric-blue)'} opacity={worst ? 1 : 0.7}>
                                            <title>{MONTH_NAMES[i]}: {v} sun hours/day</title>
                                        </rect>
                                        <text x={i * 20 + 10} y="62" textAnchor="middle" fontSize="8" fill="#94a3b8">{MONTH_LABELS[i]}</text>
                                    </g>
                                );
                            })}
                        </svg>
                    )}
                    </>)}
                    <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.25rem' }}>{showSun ? 'Sun data: NASA POWER long-term averages. ' : ''}Places: © OpenStreetMap contributors.</div>
                </div>
            ) : (
                <p style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem', marginBottom: '1rem' }}>
                    {showSun
                        ? <>Pick the site so solar is sized for its real sunshine and heat, and quoted in the right currency. Until then the Ethiopian average ({defaultPsh} sun hours/day) and ETB are used.</>
                        : <>Pick the site so the quote uses the right currency (ETB in Ethiopia, USD elsewhere).</>}
                </p>
            )}

            <form onSubmit={search} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <input
                    className="input-field"
                    style={{ flex: '1 1 180px' }}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={value ? 'Change place…' : 'Town or city, e.g. Bahir Dar'}
                    aria-label="Search for a place"
                />
                <button type="submit" className="btn-secondary" disabled={!!busy || query.trim().length < 2} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Search size={16} /> Search
                </button>
                <button type="button" onClick={useMyLocation} className="btn-secondary" disabled={!!busy} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Crosshair size={16} /> Use my location
                </button>
            </form>

            {busy && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--color-text-muted)', fontSize: '0.85rem', marginTop: '0.75rem' }}>
                    <Loader2 size={16} className="spin" /> {busy}
                </div>
            )}
            {error && <div style={{ color: '#f87171', fontSize: '0.85rem', marginTop: '0.75rem' }}>{error}</div>}

            {results.length > 0 && (
                <div style={{ marginTop: '0.75rem', display: 'grid', gap: '0.4rem' }}>
                    {results.map((r, i) => (
                        <button
                            key={`${r.lat},${r.lon},${i}`}
                            onClick={() => loadSun(r)}
                            style={{ textAlign: 'left', padding: '0.6rem 0.75rem', borderRadius: '0.6rem', background: 'rgba(255,255,255,0.04)', border: '1px solid var(--color-border-glass)', color: 'white', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                        >
                            <Sun size={14} color="#eab308" /> {r.name}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

export default SiteLocationPicker;
