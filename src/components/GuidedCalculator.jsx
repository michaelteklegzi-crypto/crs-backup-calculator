import { PRESETS } from '../data/presets';
import { typicalGridPrice } from '../data/gridTariffs';
import React, { useState, useEffect, useRef } from 'react';
import SiteLocationPicker from './SiteLocationPicker';
import { Zap, Home, Briefcase, Server, Plus, Trash2, X, Search } from 'lucide-react';

const LOAD_CATEGORIES = {
    residential: [
        {
            id: 'essential',
            label: 'Essential Loads',
            icon: Zap,
            description: 'Critical for daily living',
            items: [
                { name: 'LED Bulbs (Pack)', watts: 50, hours: 6, dutyCycle: 1 },
                { name: 'Refrigerator', watts: 150, hours: 24, dutyCycle: 0.3 },
                { name: 'WiFi Router', watts: 15, hours: 24, dutyCycle: 1 },
                { name: 'LCD TV', watts: 100, hours: 4, dutyCycle: 1 },
                { name: 'Phone Chargers', watts: 20, hours: 4, dutyCycle: 1 }
            ]
        },
        {
            id: 'comfort',
            label: 'Comfort & Kitchen',
            icon: Home,
            description: 'Lifestyle & Convenience',
            items: [
                { name: 'Electric Water Heater', watts: 2000, hours: 2, dutyCycle: 1 },
                { name: 'Electric Oven', watts: 3000, hours: 1, dutyCycle: 1 },
                { name: 'Washing Machine', watts: 500, hours: 1, dutyCycle: 1 },
                { name: 'Water Pump', watts: 750, hours: 0.5, dutyCycle: 1 },
                { name: 'Microwave', watts: 1200, hours: 0.3, dutyCycle: 1 },
                { name: 'Electric Kettle', watts: 2000, hours: 0.2, dutyCycle: 1 },
                { name: 'Iron', watts: 1500, hours: 0.3, dutyCycle: 1 },
                { name: 'Electric Cooker', watts: 3000, hours: 1, dutyCycle: 1 }
            ]
        }
    ],
    sme: [
        {
            id: 'core',
            label: 'Core Operations',
            icon: Briefcase,
            description: 'Basic office & shop functionality',
            items: [
                { name: 'Office Lighting', watts: 150, hours: 9, dutyCycle: 1 },
                { name: 'Shop Lighting', watts: 400, hours: 10, dutyCycle: 1 },
                { name: 'Desktop PC', watts: 250, hours: 9, dutyCycle: 1 },
                { name: 'Laptop', watts: 65, hours: 8, dutyCycle: 1 },
                { name: 'WiFi / Network', watts: 30, hours: 24, dutyCycle: 1 },
                { name: 'Printer / Copier', watts: 400, hours: 1, dutyCycle: 1 },
                { name: 'Sound System', watts: 100, hours: 10, dutyCycle: 1 },
                { name: 'Blender', watts: 1000, hours: 1, dutyCycle: 1 }
            ]
        },
        {
            id: 'critical',
            label: 'Critical Systems',
            icon: Server,
            description: 'High dependency infrastructure',
            items: [
                { name: 'Server Rack (Small)', watts: 800, hours: 24, dutyCycle: 1 },
                { name: 'Security Camera System', watts: 60, hours: 24, dutyCycle: 1 },
                { name: 'POS Terminal', watts: 50, hours: 10, dutyCycle: 1 },
                { name: 'Medical Fridge', watts: 200, hours: 24, dutyCycle: 0.3 },
                { name: 'Commercial Fridge', watts: 400, hours: 24, dutyCycle: 0.3 },
                { name: 'Espresso Machine', watts: 3000, hours: 4, dutyCycle: 1 },
                { name: 'Coffee Grinder', watts: 400, hours: 2, dutyCycle: 1 }
            ]
        }
    ]
};

const OUTAGE_CHOICES = [2, 4, 6, 8, 12];
const fmtKw = (w) => (w >= 1000 ? `${(w / 1000).toFixed(1)}` : `${(w / 1000).toFixed(2)}`);
const hint = (name) => {
    const n = name.toLowerCase();
    if (/fridge|refrigerator|freezer/.test(n)) return 'Compressor cycles on and off';
    if (/pump|compressor|air con|a\/c/.test(n)) return 'Starts with a surge';
    if (/router|wifi|network|camera|server/.test(n)) return 'Runs all day';
    if (/kettle|heater|oven|cooker|iron|espresso|dryer/.test(n)) return 'Short, heavy use';
    return '';
};

const Chevron = () => (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#14212B" strokeWidth="2"><path d="m6 9 6 6 6-6" /></svg>
);

// Quotes are priced only once CRS's current prices have loaded
const PricesNote = ({ status, onRetry }) => {
    if (status === 'ok') return null;
    return status === 'failed'
        ? <p className="rd-note warn" role="alert" style={{ marginTop: 10 }}>Couldn&rsquo;t load CRS&rsquo;s current prices, so no quote can be made yet. Check the internet connection, then <button type="button" className="link" onClick={onRetry}>try again</button>.</p>
        : <p className="muted small" role="status" style={{ marginTop: 8 }}>Loading CRS&rsquo;s current prices&hellip;</p>;
};

const GuidedCalculator = ({ userType, appliances, setAppliances, outageHours, setOutageHours, phase, setPhase, systemType = 'solar', setSystemType, site, setSite, defaultPsh, outageDaysPerWeek = 7, setOutageDaysPerWeek, outageStartHour = 18, setOutageStartHour, outagePatternKnown = false, setOutagePatternKnown, currency = 'ETB', localPrices = {}, setLocalPrices, intlDefaults = {}, applianceCatalog, isLoadingCatalog, onCalculate, pricesStatus = 'ok', onRetryPrices, onBack, renderHeader, startLabel, onPresetChange }) => {
    const [currentStep, setCurrentStep] = useState(1);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [pickerQuery, setPickerQuery] = useState('');
    const [otherHours, setOtherHours] = useState(!OUTAGE_CHOICES.includes(outageHours));
    const newRowRef = useRef(null);
    const [focusId, setFocusId] = useState(null);

    const goStep = (n) => { setCurrentStep(n); window.scrollTo(0, 0); };

    // Appliance catalogue: shared list from Supabase when it exists, else the built-in one
    const catalog = React.useMemo(() => {
        const base = LOAD_CATEGORIES[userType] || LOAD_CATEGORIES.residential;
        const fromDb = (applianceCatalog || []).filter(a => a.user_type === userType).map(app => ({
            name: app.name,
            watts: Number(app.watts),
            hours: Number(app.hours),
            dutyCycle: Number(app.duty_cycle || 1),
            ...(Number(app.surge_factor) > 0 ? { surgeFactor: Number(app.surge_factor) } : {})
        }));
        const list = fromDb.length ? fromDb : base.flatMap(c => c.items);
        const seen = new Set();
        return list.filter(i => (seen.has(i.name) ? false : seen.add(i.name)));
    }, [userType, applianceCatalog]);

    // Appliance `hours` are DAILY runtime (drives solar sizing and bill savings).
    // Backup duration only drives battery sizing: each load is counted for
    // min(its daily hours, backup duration) during an outage.
    const totalWatts = appliances.reduce((sum, a) => sum + (a.watts * a.quantity), 0);
    const dailyKwh = appliances.reduce((sum, a) => sum + (a.watts * a.quantity * a.hours * (a.dutyCycle ?? 1.0)), 0) / 1000;
    const keptOn = appliances.filter(a => a.backup !== false).length;

    // Which preset (if any) the list came from. Derived from the list itself,
    // so it survives going back from the results page.
    const [lastPreset, setLastPreset] = useState(() => (PRESETS[userType] || []).find(p => p.label === startLabel) || null);
    const sameLoads = (preset) => {
        const a = appliances.map(x => `${x.name}|${x.quantity}`).sort().join(',');
        const b = preset.loads.map(x => `${x.name}|${x.quantity ?? 1}`).sort().join(',');
        return a === b;
    };
    const activePreset = (PRESETS[userType] || []).find(sameLoads) || null;
    const basePreset = activePreset || (appliances.length > 0 ? lastPreset : null);
    const applyPreset = (label) => {
        const preset = (PRESETS[userType] || []).find(p => p.label === label);
        if (!preset) return;
        setLastPreset(preset);
        onPresetChange && onPresetChange(preset.label);
        setAppliances(preset.loads.map(l => ({ ...l, id: Math.random() })));
    };

    const update = (id, patch) => setAppliances(prev => prev.map(a => (a.id === id ? { ...a, ...patch } : a)));
    const removeLoad = (id) => setAppliances(prev => prev.filter(a => a.id !== id));
    const addItem = (item) => {
        const id = Date.now() + Math.random();
        setAppliances(prev => [...prev, { ...item, quantity: 1, id }]);
        setPickerOpen(false);
        setPickerQuery('');
    };
    const addOwn = () => {
        const id = Date.now() + Math.random();
        setAppliances(prev => [...prev, { name: pickerQuery.trim(), watts: 100, quantity: 1, hours: 4, dutyCycle: 1, id, isCustom: true }]);
        setPickerOpen(false);
        setPickerQuery('');
        setFocusId(id);
    };
    useEffect(() => { if (focusId && newRowRef.current) { newRowRef.current.focus(); setFocusId(null); } }, [focusId, appliances]);

    const matches = catalog.filter(i => i.name.toLowerCase().includes(pickerQuery.trim().toLowerCase()));
    const canContinue = appliances.length > 0 && appliances.every(a => a.watts > 0 && a.quantity > 0) && keptOn > 0;
    const placeName = site?.name ? site.name.split(',')[0] : 'Ethiopian average';
    const pickHours = (h) => { setOtherHours(false); setOutageHours(h); };

    const numberCell = (a, field, unit, { min = 0, max = 100000, step = 1 } = {}) => (
        <label className="rd-num">
            <span className="sr-only">{field === 'watts' ? `${a.name || 'Appliance'} power in watts` : `${a.name || 'Appliance'} hours a day`}</span>
            <input type="number" inputMode="decimal" min={min} max={max} step={step} value={a[field] ?? ''}
                onChange={e => update(a.id, { [field]: e.target.value === '' ? 0 : Math.min(max, Math.max(min, Number(e.target.value))) })} />
            <span>{unit}</span>
        </label>
    );

    const summary = currentStep === 1 ? (
        <>
            <div className="muted small" style={{ fontWeight: 600, marginBottom: 14 }}>So far</div>
            <div className="muted small">Most power at one moment</div>
            <div className="rd-big wide" style={{ marginBottom: 14 }}>{fmtKw(totalWatts)}<small>kW</small></div>
            <div className="muted small">Energy used per day</div>
            <div className="rd-big wide" style={{ marginBottom: 16 }}>{dailyKwh.toFixed(1)}<small>kWh</small></div>
            <div style={{ background: '#FDF5E4', borderRadius: 10, padding: '10px 14px', fontSize: 14, marginBottom: 20 }}>
                <div style={{ color: 'var(--sun-ink)' }}>Kept on during an outage</div>
                <strong>{keptOn} of {appliances.length} appliances</strong>
            </div>
            <button className="rd-btn primary block" onClick={() => goStep(2)} disabled={!canContinue}>Next: outages</button>
            <div style={{ textAlign: 'center', marginTop: 12 }}><button className="rd-textbtn" onClick={onBack}>Back</button></div>
        </>
    ) : (
        <>
            <div className="muted small" style={{ fontWeight: 600, marginBottom: 8 }}>Your answers</div>
            <dl style={{ margin: '0 0 18px' }}>
                <div className="rd-kv"><dt>Building</dt><dd>{basePreset?.label || (userType === 'sme' ? 'Business' : 'Home')}{basePreset && !activePreset ? ', changed' : ''}</dd></div>
                <div className="rd-kv"><dt>Appliances</dt><dd>{appliances.length}, {keptOn} kept on</dd></div>
                <div className="rd-kv"><dt>Outages</dt><dd>{outageHours} h{outagePatternKnown ? `, from ${String(outageStartHour).padStart(2, '0')}:00` : ''}</dd></div>
                <div className="rd-kv"><dt>Place</dt><dd>{placeName}</dd></div>
                <div className="rd-kv"><dt>Charging</dt><dd>{systemType === 'battery_only' ? 'Grid only' : 'Solar'}</dd></div>
            </dl>
            <button className="rd-btn primary block" onClick={onCalculate} disabled={!canContinue || !(outageHours > 0) || pricesStatus !== 'ok'}>{pricesStatus === 'loading' ? 'Loading prices…' : 'See my system'}</button>
            <PricesNote status={pricesStatus} onRetry={onRetryPrices} />
            <div style={{ textAlign: 'center', marginTop: 12 }}><button className="rd-textbtn" onClick={() => goStep(1)}>Back to appliances</button></div>
        </>
    );

    return (
        <>
            {renderHeader ? renderHeader(currentStep) : null}
            <div className="rd-wrap rd-flow">
                <div>
                    {currentStep === 1 && (
                        <section aria-labelledby="rd-apps-title">
                            <button className="rd-textbtn" onClick={onBack} style={{ marginBottom: 10, textDecoration: 'none' }}>&larr; Start</button>
                            <h1 id="rd-apps-title" className="wide" style={{ fontSize: 34, fontWeight: 760, marginBottom: 6 }}>What needs power?</h1>
                            <p className="muted" style={{ marginBottom: 18 }}>
                                {basePreset
                                    ? <>We filled in a typical <strong style={{ color: 'var(--ink)' }}>{basePreset.label.toLowerCase()}</strong>{activePreset ? '' : ', with your changes'}. Change the numbers, or switch off what can wait during an outage.</>
                                    : <>Add what you have. Switch off what can wait during an outage.</>}
                            </p>
                            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 18 }}>
                                <label className="small" htmlFor="rd-preset" style={{ fontWeight: 600 }}>Start from</label>
                                <div className="rd-select-wrap" style={{ minWidth: 240 }}>
                                    <select id="rd-preset" className="rd-select" style={{ minHeight: 44, padding: '9px 40px 9px 14px', fontSize: 15 }}
                                        value={activePreset?.label || ''} onChange={e => applyPreset(e.target.value)}>
                                        <option value="" disabled>{basePreset ? `${basePreset.label} (changed)` : 'Choose a typical building…'}</option>
                                        {(PRESETS[userType] || []).map(p => <option key={p.label} value={p.label}>{p.label}</option>)}
                                    </select>
                                    <Chevron />
                                </div>
                            </div>

                            <div className="rd-table" role="table" aria-label="Appliances">
                                <div className="rd-row head" role="row">
                                    <span role="columnheader">Appliance</span><span role="columnheader">Power</span><span role="columnheader">How many</span>
                                    <span role="columnheader">Hours a day</span><span role="columnheader">During an outage</span><span />
                                </div>
                                {appliances.length === 0 && (
                                    <div className="muted" style={{ padding: 24, textAlign: 'center' }}>No appliances yet. Add the first one below.</div>
                                )}
                                {appliances.map(a => (
                                    <div className="rd-row" role="row" key={a.id}>
                                        <div className="name" role="cell">
                                            {a.isCustom ? (
                                                <input ref={a.id === focusId ? newRowRef : null} className="rd-input" style={{ minHeight: 40, padding: '8px 10px', fontSize: 15 }}
                                                    placeholder="Name, e.g. Pool pump" aria-label="Appliance name" value={a.name}
                                                    onChange={e => update(a.id, { name: e.target.value })} />
                                            ) : a.name}
                                            {!a.isCustom && hint(a.name) && <small>{hint(a.name)}</small>}
                                        </div>
                                        <div className="watts" role="cell"><span className="rd-cell-k" aria-hidden="true">Watts</span>{numberCell(a, 'watts', 'W', { min: 0, max: 50000, step: 5 })}</div>
                                        <div className="qty" role="cell">
                                            <span className="rd-cell-k" aria-hidden="true">How many</span>
                                            <div className="rd-stepper">
                                                <button onClick={() => update(a.id, { quantity: Math.max(1, a.quantity - 1) })} disabled={a.quantity <= 1} aria-label={`One fewer ${a.name}`}>−</button>
                                                <output aria-live="polite">{a.quantity}</output>
                                                <button onClick={() => update(a.id, { quantity: a.quantity + 1 })} aria-label={`One more ${a.name}`}>+</button>
                                            </div>
                                        </div>
                                        <div className="hrs" role="cell"><span className="rd-cell-k" aria-hidden="true">Hours a day</span>{numberCell(a, 'hours', 'h', { min: 0, max: 24, step: 0.5 })}</div>
                                        <div className="keep" role="cell">
                                            <label className="rd-switch">
                                                <input type="checkbox" checked={a.backup !== false} onChange={e => update(a.id, { backup: e.target.checked })} />
                                                <span className="track" aria-hidden="true" />
                                                <span>{a.backup !== false ? 'Keep on' : 'Can wait'}</span>
                                            </label>
                                        </div>
                                        <div className="rm" role="cell">
                                            <button className="rd-remove" onClick={() => removeLoad(a.id)} aria-label={`Remove ${a.name || 'appliance'}`}><Trash2 size={17} /></button>
                                        </div>
                                    </div>
                                ))}
                                {!pickerOpen ? (
                                    <div className="rd-add">
                                        <button className="rd-btn ghost" style={{ fontSize: 15, padding: '9px 14px', minHeight: 42 }} onClick={() => setPickerOpen(true)}><Plus size={17} /> Add an appliance</button>
                                        <span className="muted small">Pick from the list, or type your own with the watts from its label.</span>
                                    </div>
                                ) : (
                                    <div className="rd-picker">
                                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                            <div style={{ position: 'relative', flex: 1 }}>
                                                <Search size={17} aria-hidden="true" style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
                                                <input autoFocus className="rd-input" style={{ paddingLeft: 40 }} placeholder="Search, e.g. freezer" aria-label="Search appliances"
                                                    value={pickerQuery} onChange={e => setPickerQuery(e.target.value)}
                                                    onKeyDown={e => { if (e.key === 'Escape') setPickerOpen(false); }} />
                                            </div>
                                            <button className="rd-remove" onClick={() => { setPickerOpen(false); setPickerQuery(''); }} aria-label="Close the appliance list"><X size={18} /></button>
                                        </div>
                                        <div className="rd-picker-grid">
                                            {isLoadingCatalog && !matches.length && <span className="muted small">Loading the list…</span>}
                                            {matches.map(item => (
                                                <button key={item.name} onClick={() => addItem(item)}>
                                                    {item.name}<small>{item.watts} W · {item.hours} h a day</small>
                                                </button>
                                            ))}
                                            <button onClick={addOwn} style={{ borderStyle: 'dashed' }}>
                                                {pickerQuery.trim() ? <>Add &ldquo;{pickerQuery.trim()}&rdquo;</> : 'Add your own appliance'}<small>Enter its watts from the label</small>
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                            {keptOn === 0 && appliances.length > 0 && (
                                <p className="rd-note warn" style={{ marginTop: 12 }}>Keep at least one appliance on during outages, so there is something for the battery to power.</p>
                            )}
                        </section>
                    )}

                    {currentStep === 2 && (
                        <>
                            <button className="rd-textbtn" onClick={() => goStep(1)} style={{ marginBottom: 10, textDecoration: 'none' }}>&larr; Appliances</button>
                            <section className="rd-card" aria-labelledby="rd-place-title">
                                <h2 id="rd-place-title" className="wide">Where is the building?</h2>
                                <p className="lede">{systemType === 'solar' ? 'We load that town\u2019s sunshine to size the solar panels.' : 'Sets the currency of the quote.'}</p>
                                <SiteLocationPicker value={site} onChange={setSite} defaultPsh={defaultPsh} showSun={systemType === 'solar'} />
                                {currency === 'USD' && (
                                    <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--line)' }}>
                                        <strong>Your electricity bill</strong>
                                        <p className="muted small" style={{ margin: '4px 0 12px' }}>This place is outside Ethiopia, so the quote is in US dollars. Your average monthly bill shows what solar will save you. It only covers the hours you had power, so we add the blackout hours, then a {Math.round((intlDefaults.gridRise ?? 0.15) * 100)}% price rise each year.</p>
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                                            <label className="small"><strong>Average monthly bill, USD</strong> (optional)
                                                <input type="number" min="0" step="1" inputMode="decimal" className="rd-input" placeholder="e.g. 80"
                                                    value={localPrices.billUsd ?? ''} onChange={e => setLocalPrices && setLocalPrices({ ...localPrices, billUsd: e.target.value })} />
                                            </label>
                                            <label className="small">Diesel, USD per litre
                                                <input type="number" min="0" step="0.05" className="rd-input" placeholder={String(intlDefaults.fuel)}
                                                    value={localPrices.fuelUsd ?? ''} onChange={e => setLocalPrices && setLocalPrices({ ...localPrices, fuelUsd: e.target.value })} />
                                            </label>
                                        </div>
                                        <p className="muted small" style={{ marginTop: 10 }}>
                                            {(() => { const t = typicalGridPrice(site?.countryCode); return <>Without a bill we use the {t.source}: <strong>${t.usd.toFixed(3)} per kWh</strong>. With a bill, we check it against this price.</>; })()}
                                        </p>
                                    </div>
                                )}
                            </section>

                            <section className="rd-card" aria-labelledby="rd-out-title">
                                <h2 id="rd-out-title" className="wide">How long do outages usually last?</h2>
                                <p className="lede">The battery is sized to carry your &ldquo;keep on&rdquo; appliances for this long.</p>
                                <div className="rd-chips" role="radiogroup" aria-label="Outage length">
                                    {OUTAGE_CHOICES.map(h => (
                                        <button key={h} role="radio" className="rd-chip" aria-checked={!otherHours && outageHours === h} onClick={() => pickHours(h)}>{h} hours</button>
                                    ))}
                                    <button role="radio" className="rd-chip" aria-checked={otherHours} onClick={() => setOtherHours(true)}>Other</button>
                                    {otherHours && (
                                        <label className="rd-num" style={{ marginLeft: 4 }}>
                                            <span className="sr-only">Outage length in hours</span>
                                            <input autoFocus type="number" min="1" max="24" step="1" value={outageHours}
                                                onChange={e => setOutageHours(Math.min(24, Math.max(1, Number(e.target.value) || 1)))} style={{ width: 80, minHeight: 46, fontSize: 16 }} />
                                            <span>hours</span>
                                        </label>
                                    )}
                                </div>
                                <div style={{ borderTop: '1px solid var(--line)', marginTop: 22, paddingTop: 18 }}>
                                    <label className="rd-switch">
                                        <input type="checkbox" checked={outagePatternKnown} onChange={e => setOutagePatternKnown && setOutagePatternKnown(e.target.checked)} />
                                        <span className="track" aria-hidden="true" />
                                        <span><strong>Outages follow a regular pattern</strong><br /><span className="muted small">Optional. Sharpens the savings and the daily chart.</span></span>
                                    </label>
                                    {outagePatternKnown && (
                                        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 14, marginLeft: 54 }}>
                                            <div>
                                                <label className="rd-label small" htmlFor="rd-days">Days a week</label>
                                                <div className="rd-select-wrap" style={{ width: 150 }}>
                                                    <select id="rd-days" className="rd-select" value={outageDaysPerWeek} onChange={e => setOutageDaysPerWeek && setOutageDaysPerWeek(Number(e.target.value))}>
                                                        {[1, 2, 3, 4, 5, 6, 7].map(d => <option key={d} value={d}>{d === 7 ? 'Every day' : `${d} day${d > 1 ? 's' : ''}`}</option>)}
                                                    </select>
                                                    <Chevron />
                                                </div>
                                            </div>
                                            <div>
                                                <label className="rd-label small" htmlFor="rd-start">Usually starts at</label>
                                                <div className="rd-select-wrap" style={{ width: 150 }}>
                                                    <select id="rd-start" className="rd-select" value={outageStartHour} onChange={e => setOutageStartHour && setOutageStartHour(Number(e.target.value))}>
                                                        {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
                                                    </select>
                                                    <Chevron />
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                    {!outagePatternKnown && <p className="muted small" style={{ marginTop: 8, marginLeft: 54 }}>Without a pattern, savings assume one outage of this length every day.</p>}
                                </div>
                            </section>

                            <section className="rd-card" aria-labelledby="rd-charge-title">
                                <h2 id="rd-charge-title" className="wide">Your system</h2>
                                <p className="lede" style={{ marginBottom: 0 }}>How the battery charges, and the building&rsquo;s grid connection.</p>
                                <div role="radiogroup" aria-label="How the battery charges" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, marginTop: 16 }}>
                                    {[
                                        { id: 'solar', label: 'Solar and battery (recommended)', desc: 'Panels charge the battery and cut your daily electricity bill.' },
                                        { id: 'battery_only', label: 'Battery only', desc: 'No panels. The grid charges the battery, and it takes over when the grid fails.' }
                                    ].map(o => (
                                        <button key={o.id} role="radio" className="rd-option" aria-checked={systemType === o.id} onClick={() => setSystemType && setSystemType(o.id)}>
                                            <strong>{o.label}</strong><span>{o.desc}</span>
                                        </button>
                                    ))}
                                </div>
                                <div style={{ borderTop: '1px solid var(--line)', marginTop: 22, paddingTop: 18 }}>
                                    <strong id="rd-phase-title">Grid connection</strong>
                                    <div role="radiogroup" aria-labelledby="rd-phase-title" className="rd-chips" style={{ marginTop: 10 }}>
                                        {[['unknown', 'I don\u2019t know'], ['1-phase', 'Single phase'], ['3-phase', 'Three phase']].map(([id, label]) => (
                                            <button key={id} role="radio" className="rd-chip" aria-checked={phase === id} onClick={() => setPhase(id)}>{label}</button>
                                        ))}
                                    </div>
                                    <p className="muted small" style={{ marginTop: 8 }}>Most homes are single phase. Large villas and workshops are often three phase. Not sure? Leave it: the price assumes single phase, and we confirm on the site visit. Three phase costs more: it needs a three-phase inverter and extra battery packs.</p>
                                </div>
                            </section>
                        </>
                    )}
                </div>

                <aside className="rd-aside rd-card" aria-label="Summary">{summary}</aside>
            </div>

            <div className="rd-mobilebar">
                {currentStep === 1 ? (
                    <>
                        <div className="stats"><span>Peak <strong>{fmtKw(totalWatts)} kW</strong></span><span>Per day <strong>{dailyKwh.toFixed(1)} kWh</strong></span><span>Kept on <strong>{keptOn} of {appliances.length}</strong></span></div>
                        <button className="rd-btn primary block" onClick={() => goStep(2)} disabled={!canContinue}>Next: outages</button>
                    </>
                ) : (
                    <>
                        <div className="stats"><span><strong>{outageHours} h</strong> outages</span><span>{placeName}</span><span>{systemType === 'battery_only' ? 'Battery only' : 'Solar + battery'}</span></div>
                        <button className="rd-btn primary block" onClick={onCalculate} disabled={!canContinue || pricesStatus !== 'ok'}>{pricesStatus === 'loading' ? 'Loading prices…' : 'See my system'}</button>
                        <PricesNote status={pricesStatus} onRetry={onRetryPrices} />
                    </>
                )}
            </div>
        </>
    );
};

export default GuidedCalculator;
