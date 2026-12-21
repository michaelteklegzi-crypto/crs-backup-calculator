import React, { useState } from 'react';
import { MapPin, Search, Crosshair, Loader2, X } from 'lucide-react';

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
        <div>
            {value ? (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, border: '1.5px solid var(--line-strong)', borderRadius: 10, padding: '10px 10px 10px 16px', marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <MapPin size={18} aria-hidden="true" />
                        <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value.name}</div>
                            <div className="muted" style={{ fontSize: 13 }}>{value.lat}, {value.lon}</div>
                        </div>
                    </div>
                    <button onClick={() => onChange(null)} className="rd-remove" title="Choose another place" aria-label="Clear location"><X size={18} /></button>
                </div>
            ) : null}

            <form onSubmit={search} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                    className="rd-input"
                    style={{ flex: '1 1 200px', width: 'auto' }}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={value ? 'Change place, e.g. Adama' : 'Town or city, e.g. Bahir Dar'}
                    aria-label="Search for a town or city"
                />
                <button type="submit" className="rd-btn ghost" disabled={!!busy || query.trim().length < 2} style={{ fontSize: 15, padding: '10px 16px' }}>
                    <Search size={16} /> Search
                </button>
                <button type="button" onClick={useMyLocation} className="rd-btn ghost" disabled={!!busy} style={{ fontSize: 15, padding: '10px 16px' }}>
                    <Crosshair size={16} /> Use my location
                </button>
            </form>

            {busy && (
                <div className="muted" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, marginTop: 10 }}>
                    <Loader2 size={16} className="spin" /> {busy}
                </div>
            )}
            {error && <div className="rd-note bad" style={{ marginTop: 10 }}>{error}</div>}

            {results.length > 0 && (
                <div style={{ marginTop: 10, display: 'grid', gap: 6 }}>
                    {results.map((r, i) => (
                        <button key={`${r.lat},${r.lon},${i}`} onClick={() => loadSun(r)} className="rd-option" style={{ padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 8 }}>
                            <MapPin size={15} aria-hidden="true" /> {r.name}
                        </button>
                    ))}
                </div>
            )}

            {value && showSun && value.monthlyPsh && (
                <div style={{ display: 'grid', gridTemplateColumns: 'auto auto minmax(0, 1fr)', gap: 24, alignItems: 'end', marginTop: 18 }} className="rd-sunrow">
                    <div>
                        <div className="wide" style={{ fontSize: 26, fontWeight: 760, lineHeight: 1.1 }}>{value.annualPsh.toFixed(1)} h</div>
                        <div className="muted" style={{ fontSize: 13 }}>strong sun a day</div>
                    </div>
                    <div>
                        <div className="wide" style={{ fontSize: 26, fontWeight: 760, lineHeight: 1.1, color: 'var(--sun-ink)' }}>{value.worstPsh.toFixed(1)} h</div>
                        <div className="muted" style={{ fontSize: 13 }}>in {MONTH_NAMES[value.worstMonth] || 'the cloudiest month'}, the cloudiest</div>
                    </div>
                    <div role="img" aria-label={`Sun hours by month: ${value.monthlyPsh.map((v, i) => `${MONTH_NAMES[i]} ${v}`).join(', ')}`}>
                        <div className="rd-sunbars">
                            {value.monthlyPsh.map((v, i) => <div key={i} className={i === value.worstMonth ? 'worst' : ''} style={{ height: `${Math.max(8, (v / maxPsh) * 100)}%` }} title={`${MONTH_NAMES[i]}: ${v} sun hours a day`} />)}
                        </div>
                        <div className="rd-sunlabels">{MONTH_LABELS.map((m, i) => <span key={i}>{m}</span>)}</div>
                    </div>
                </div>
            )}
            <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>
                {!value && (showSun
                    ? `Until you pick a place, the Ethiopian average (${defaultPsh} sun hours a day) is used. `
                    : 'Pick the place so the quote is in the right currency (ETB in Ethiopia, USD elsewhere). ')}
                {value && showSun ? 'Sun data: NASA POWER long-term averages. ' : ''}Places: © OpenStreetMap contributors.
            </p>
        </div>
    );
};

export default SiteLocationPicker;
