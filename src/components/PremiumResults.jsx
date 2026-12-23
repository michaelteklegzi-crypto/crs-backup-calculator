import React, { useState } from 'react';
import { ComposedChart, Area, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceArea } from 'recharts';
import { Download } from 'lucide-react';
import { calculateSystemSize, calculateFinancials, DEFAULT_CONSTANTS, formatMoney, phaseFootnote } from '../utils/logic';

// Results in the client's order of importance: 1 the power stays on, 2 the electricity
// bill, 3 against a diesel generator; then other sizes, a day with the system and the
// engineering detail. Styles: src/redesign.css (.rx).

// Keep "3-bedroom" and "4-hour" together when the headline wraps
const keepHyphens = (t) => String(t).split(/(\S+-\S+)/).map((part, i) => (i % 2 ? <span key={i} className="nb">{part}</span> : part));

const hh = (s) => String(parseInt(s, 10)).padStart(2, '0') + ':00';

const PremiumResults = ({ systemSize, financials, hourlyData, hourlyNote, hourlySummary, quote, outageDaysPerWeek = 7, onSelectPackage, currency = 'ETB', onFinance, onOpenAdvisory, userType, outageHours, constants = DEFAULT_CONSTANTS, reportId = 'premium-results-report', buildingLabel }) => {
    const [showSoC, setShowSoC] = useState(false);
    const [future, setFuture] = useState(null);

    if (!systemSize || !financials) {
        return (
            <div className="rd-card" style={{ textAlign: 'center', padding: 48 }}>
                <h2 className="wide">Some answers are missing</h2>
                <p className="muted">Go back and add at least one appliance to keep on during outages.</p>
            </div>
        );
    }

    const { batteryKwh, inverterKw, pvKw, is3Phase, phaseAssumed, minBatteriesApplied, units = {} } = systemSize.recommended;
    const phaseArg = is3Phase ? '3-phase' : (phaseAssumed ? 'unknown' : '1-phase');
    const isBatteryOnly = systemSize.systemType === 'battery_only';
    const c = { ...DEFAULT_CONSTANTS, ...constants };
    const phaseNote = phaseFootnote(systemSize, c);
    const siteInfo = systemSize.site || {};
    const money = (v) => formatMoney(v, currency);
    const num = (v) => new Intl.NumberFormat('en-US').format(Number(v) || 0);
    const chargerKw = Math.max(0.1, Math.min(inverterKw, batteryKwh * c.GRID_CHARGER_C_RATE));
    const rechargeHours = ((systemSize.backupEnergyWh || 0) / 1000 / c.GRID_CHARGE_EFFICIENCY) / chargerKw;
    const { capexSolar, analysis = {} } = financials;
    const building = buildingLabel ? `${buildingLabel.toLowerCase().replace(/ \(.*\)$/, '')}` : (userType === 'sme' ? 'business' : 'home');
    const hours = Array.isArray(hourlyData) ? hourlyData : [];
    const shortfallKwh = (hourlySummary?.unservedWh || 0) / 1000;

    // Outage window(s) (may wrap past midnight)
    const outageRanges = [];
    {
        let start = null;
        hours.forEach((h, i) => {
            if (h.gridOff && start === null) start = i;
            if ((!h.gridOff || i === hours.length - 1) && start !== null) {
                const end = h.gridOff ? i : i - 1;
                outageRanges.push([hours[start].hour, hours[end].hour]);
                start = null;
            }
        });
    }

    // The 24-hour strip: who powers the building each hour
    const maxV = Math.max(1, ...hours.map(h => Math.max(h.solar || 0, h.load || 0)));
    const strip = hours.map(h => {
        let kind = 'grid';
        if (h.gridOff) kind = (h.unserved || 0) > 0.05 * Math.max(1, h.load) ? 'gap' : 'out';
        else if (!isBatteryOnly && (h.solar || 0) >= 0.6 * Math.max(1, h.load) && (h.solar || 0) > 0.08 * maxV) kind = 'sun';
        else if ((h.batteryFlow || 0) < 0 && -(h.batteryFlow) >= 0.5 * Math.max(1, h.load)) kind = 'batt';
        const v = kind === 'sun' ? h.solar : h.load;
        return { kind, pct: Math.max(14, Math.min(100, (v / maxV) * 100)), h };
    });
    const has = (k) => strip.some(s => s.kind === k);
    const solarDayKwh = hours.reduce((a, h) => a + (h.solar || 0), 0) / 1000;
    const loadDayKwh = hours.reduce((a, h) => a + (h.load || 0), 0) / 1000;
    const outageKwh = hours.filter(h => h.gridOff).reduce((a, h) => a + Math.max(0, -(h.batteryFlow || 0)), 0) / 1000;
    const lastOut = [...hours].reverse().find(h => h.gridOff);
    const label = (title) => ({ sun: 'Sun powers the building', out: 'Outage: the battery takes over', gap: 'Outage: not fully covered', batt: 'Battery (evening)', grid: 'Grid' }[title]);
    const stripTitle = (s) => `${hh(s.h.hour)}: ${label(s.kind)}. Uses ${(s.h.load / 1000).toFixed(2)} kWh${s.h.solar ? `, sun makes ${(s.h.solar / 1000).toFixed(2)} kWh` : ''}, battery ${s.h.batteryState}%`;

    // Packages: shorter, chosen and longer backup, same appliances and place
    const packages = (() => {
        if (!Array.isArray(systemSize.loads) || systemSize.loads.length === 0 || !outageHours) return [];
        const hrs = [Math.max(1, Math.round(outageHours / 2)), outageHours, Math.min(24, Math.round(outageHours * 1.5))]
            .filter((v, i, arr) => arr.indexOf(v) === i);
        const names = { [hrs[0]]: 'Essential', [outageHours]: 'Recommended' };
        return hrs.map(h => {
            const size = calculateSystemSize(systemSize.loads, h, phaseArg, constants, { systemType: systemSize.systemType, site: systemSize.site, measuredPeakW: systemSize.measuredPeakW });
            const fin = calculateFinancials(size, { outageHoursPerDay: h, outageDaysPerWeek, userType }, constants);
            return { hours: h, name: names[h] || 'Extended', batteryKwh: size.recommended.batteryKwh, capex: fin.capexSolar, monthly: fin.monthlySavingsYear1, current: !systemSize.offGrid && h === outageHours };
        });
    })();
    // Off grid: everything, day and night, no electricity bill (solar systems only)
    const offGridPack = (() => {
        if (isBatteryOnly || !Array.isArray(systemSize.loads) || systemSize.loads.length === 0) return null;
        const size = systemSize.offGrid ? systemSize : calculateSystemSize(systemSize.loads, outageHours, phaseArg, constants, { systemType: systemSize.systemType, site: systemSize.site, offGrid: true });
        const fin = systemSize.offGrid ? financials : calculateFinancials(size, { outageHoursPerDay: outageHours, outageDaysPerWeek, userType, monthlyBill: financials.billSaving?.monthlyBill }, constants);
        return { size, fin, current: !!systemSize.offGrid };
    })();
    const bill = financials.billSaving;

    const runFuture = () => {
        const grown = Array.isArray(systemSize.loads) && systemSize.loads.length
            ? systemSize.loads.map(l => ({ ...l, watts: l.watts * 1.2 }))
            : [{ name: 'Projected load', quantity: 1, watts: (systemSize.peakPowerW || 0) * 1.2, hours: systemSize.peakPowerW ? systemSize.totalDailyEnergyWh / systemSize.peakPowerW : 0 }];
        const size = calculateSystemSize(grown, outageHours, phaseArg, constants, { systemType: systemSize.systemType, site: systemSize.site });
        const fin = calculateFinancials(size, { outageHoursPerDay: outageHours, outageDaysPerWeek, userType }, constants);
        setFuture({ size, fin });
    };

    const dieselMax = Math.max(analysis.tco5YearDiesel || 0, analysis.tco5YearSolar || 0, 1);
    const monthly = financials.monthlySavingsYear1 ?? Math.round((analysis.annualBillSavings || 0) / 12);
    const fiveYearSaving = (analysis.tco5YearDiesel || 0) - (analysis.tco5YearSolar || 0);

    // Display-only helpers (no new maths: the same figures the technical table shows)
    const outageNeedKwh = (systemSize.backupEnergyWh || 0) / 1000;
    const usableKwh = batteryKwh * c.DEPTH_OF_DISCHARGE * c.INVERTER_EFFICIENCY;
    const gaugePct = usableKwh > 0 ? Math.max(3, Math.min(100, (outageNeedKwh / usableKwh) * 100)) : 0;
    const keptOn = (Array.isArray(systemSize.loads) ? systemSize.loads : []).filter(l => l.backup && l.quantity > 0);
    const keptOnText = keptOn.map(l => (l.quantity > 1 ? `${l.name} (${l.quantity})` : l.name)).join(', ');
    const validUntil = quote ? new Date(quote.validUntil).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : null;
    const perKwh = (v) => (currency === 'USD' ? `$${v.toFixed(3)}` : `${v.toFixed(2)} birr`);

    return (
        <div id={reportId} className="rd-wrap rx">
            {/* 1. Power stays on: the reason people buy */}
            <section className="rx-power" aria-labelledby="rd-answer-title">
                <svg className="rx-house" viewBox="0 0 120 100" aria-hidden="true">
                    <defs><radialGradient id="rx-glow"><stop offset="0" stopColor="#F2B33D" stopOpacity=".45" /><stop offset="1" stopColor="#F2B33D" stopOpacity="0" /></radialGradient></defs>
                    <circle cx="60" cy="64" r="46" fill="url(#rx-glow)" />
                    <path d="M14 50 60 14l46 36v44H14z" fill="#24343F" />
                    <path d="M8 52 60 10l52 42" fill="none" stroke="#3B4E5B" strokeWidth="5" strokeLinejoin="round" />
                    <rect x="34" y="52" width="22" height="20" rx="1.5" fill="#F2B33D" />
                    <rect x="64" y="52" width="22" height="20" rx="1.5" fill="#F2B33D" />
                    <path d="M45 52v20M75 52v20" stroke="#24343F" strokeWidth="2.5" />
                </svg>
                <div className="rx-power-in">
                    <p className="rx-step"><span className="rx-n" aria-hidden="true">1</span>{systemSize.offGrid ? 'Day and night, no grid needed' : 'When the grid goes off'}</p>
                    <h1 id="rd-answer-title" className="wide" data-fact="answer">
                        {keepHyphens(systemSize.offGrid
                            ? `Runs your ${building} on its own power, day and night.`
                            : shortfallKwh > 0
                                ? `Covers most of your ${outageHours}-hour outages.`
                                : `Keeps your ${building} running through ${outageHours}-hour outages.`)}
                    </h1>

                    <div className="rx-gauge" role="img" aria-label={`${systemSize.offGrid ? 'Used overnight' : `Used in one ${outageHours}-hour outage`}: ${outageNeedKwh.toFixed(1)} kWh. The battery can give ${usableKwh.toFixed(1)} kWh.`}>
                        <div className="rx-gauge-bar"><i style={{ width: `${gaugePct}%` }} /></div>
                        <div className="rx-gauge-labels">
                            <span><strong data-fact="need">{outageNeedKwh.toFixed(1)} kWh</strong> {systemSize.offGrid ? 'used overnight' : `used in one ${outageHours}-hour outage`}</span>
                            <span><strong data-fact="usable">{usableKwh.toFixed(1)} kWh</strong> the battery can give</span>
                        </div>
                    </div>
                    {keptOnText && <p className="rx-kept"><span>Kept on:</span> {keptOnText}</p>}

                    <dl className="rx-specs">
                        <div>
                            <dt>Battery</dt>
                            <dd className="wide" data-fact="spec.battery">{batteryKwh}<small>kWh</small></dd>
                            <dd className="d" data-fact="spec.battery.d">{units.batteries > 1 ? `${units.batteries} × ${+(batteryKwh / units.batteries).toFixed(1)} kWh packs` : 'Lithium (LiFePO4)'}{minBatteriesApplied ? `, the minimum for three phase` : ''}</dd>
                        </div>
                        <div>
                            <dt>Inverter</dt>
                            <dd className="wide" data-fact="spec.inverter">{inverterKw}<small>kW</small></dd>
                            <dd className="d" data-fact="spec.inverter.d">{is3Phase ? 'Three phase' : phaseAssumed ? 'Single phase (assumed)' : 'Single phase, handles start-up surges'}</dd>
                        </div>
                        {isBatteryOnly ? (
                            <div>
                                <dt>Recharge from grid</dt>
                                <dd className="wide" data-fact="spec.third">{rechargeHours.toFixed(1)}<small>h</small></dd>
                                <dd className="d" data-fact="spec.third.d">No solar panels</dd>
                            </div>
                        ) : (
                            <div className="sun">
                                <dt>Solar</dt>
                                <dd className="wide" data-fact="spec.third">{pvKw}<small>kWp</small></dd>
                                <dd className="d" data-fact="spec.third.d">{units.panels} × {c.SPEC_PV_WATTAGE} W panels, about {Math.round(units.panels * 2.5)} m²</dd>
                            </div>
                        )}
                    </dl>
                    {shortfallKwh > 0 && (
                        <p className="rx-short" data-fact="shortfall">About {shortfallKwh.toFixed(1)} kWh is not covered in the outage shown in the day chart. Choose a longer package, or switch more appliances to &ldquo;can wait&rdquo;.</p>
                    )}
                </div>
            </section>

            {/* Price and next steps: sticky rail on desktop, compact block on phone */}
            <aside className="rx-price" aria-labelledby="rd-price-title">
                <div className="k" id="rd-price-title">Installed price</div>
                <div className="v" data-fact="price">{money(capexSolar)}{phaseNote ? <sup>*</sup> : null}</div>
                <p className="d">
                    Includes installation and commissioning.
                    {quote && <> Quote <span data-fact="quoteNo">{quote.number}</span>, valid until <span data-fact="validUntil">{validUntil}</span>.</>}
                </p>
                <button className="rd-btn primary block" onClick={() => onOpenAdvisory && onOpenAdvisory('report')}><Download size={18} /> Get the PDF proposal</button>
                <div className="row2">
                    <button className="rd-btn ghost-dark" onClick={onFinance}>Pay monthly</button>
                    <button className="rd-btn ghost-dark" onClick={() => onOpenAdvisory && onOpenAdvisory('consultation')}>Book a site visit</button>
                </div>
                {phaseNote && <p className="foot" data-fact="phaseNote">* {phaseNote}</p>}
            </aside>

            {/* 2. Electricity bill */}
            {bill && (
                <section className="rx-sec rx-bill" aria-labelledby="rd-bill-title">
                    <h2 id="rd-bill-title" className="rx-step"><span className="rx-n" aria-hidden="true">2</span>Your electricity bill</h2>
                    <p className="rx-big wide" data-fact="bill.year1">{bill.year1 > 0 ? <>Save {money(bill.year1)} a year</> : 'No saving on the bill'}</p>
                    <p className="rx-lede" data-fact="bill.line">
                        {bill.offGrid || bill.cutPercent >= 100
                            ? <>About {money(bill.monthly1)} a month: <strong>no electricity bill</strong>{bill.offGrid ? ', and no grid connection needed' : ' for what you use today'}.</>
                            : <>About {money(bill.monthly1)} a month. The sun covers <strong>{bill.cutPercent}%</strong> of the electricity you buy today.</>}
                    </p>
                    <div className="rx-compare" aria-hidden="true">
                        <div className="row"><span>Your bill today</span><strong data-fact="bill.today">{money(bill.billTodayYearly)} a year</strong></div>
                        <i style={{ width: '100%' }} className="was" />
                        <div className="row"><span>With this system</span><strong data-fact="bill.with">{money(bill.billWithYearly)} a year</strong></div>
                        <i style={{ width: `${bill.billTodayYearly > 0 ? Math.max(1, (bill.billWithYearly / bill.billTodayYearly) * 100) : 1}%` }} className="now" />
                    </div>
                    <dl className="rx-totals">
                        <div><dt>Saved over 5 years</dt><dd data-fact="bill.total5">{money(bill.total5)}</dd></div>
                        <div><dt>Saved over 10 years</dt><dd data-fact="bill.total10">{money(bill.total10)}</dd></div>
                    </dl>
                    <p className="rx-fine" data-fact="bill.basis">
                        Totals include electricity prices rising {bill.priceRisePercent}% a year.{' '}
                        {bill.source === 'bill'
                            ? <>Based on your bill of {money(bill.monthlyBill)} a month, raised to {money(bill.adjustedMonthlyBill)} for about {bill.avgOutageHours} hours of blackout a day: {perKwh(bill.pricePerKwh)} per kWh.</>
                            : <>Price: {perKwh(bill.pricePerKwh)} per kWh{bill.priceSource ? `, ${bill.priceSource}` : ''}.</>}
                    </p>
                    {bill.source === 'bill' && bill.check !== 'ok' && (
                        <p className="rd-note warn" data-fact="bill.warn" style={{ marginTop: 12 }}>
                            {bill.check === 'high'
                                ? <>That price is more than double the {bill.typicalSource}: ${Number(bill.typicalPrice).toFixed(3)}. Check that every appliance is listed; a fixed monthly charge can also raise it.</>
                                : <>That price is less than half the {bill.typicalSource}: ${Number(bill.typicalPrice).toFixed(3)}. Check the appliance hours, or that the bill is for one month.</>}
                        </p>
                    )}
                    {offGridPack && !offGridPack.current && (
                        <div className="rx-offgrid">
                            <div>
                                <strong>Want no electricity bill at all?</strong>
                                {offGridPack.fin.capexSolar <= capexSolar
                                    ? <p data-fact="offgrid">This system is already big enough to run off grid: every appliance, day and night, saving {money(offGridPack.fin.billSaving?.year1 || 0)} a year.</p>
                                    : <p data-fact="offgrid">Go off grid: {offGridPack.size.recommended.batteryKwh} kWh battery and {offGridPack.size.recommended.pvKw} kWp solar run every appliance, day and night. {money(offGridPack.fin.capexSolar)} ({money(offGridPack.fin.capexSolar - capexSolar)} more), saving {money(offGridPack.fin.billSaving?.year1 || 0)} a year.</p>}
                            </div>
                            <button className="rd-btn ghost" onClick={() => onSelectPackage && onSelectPackage(null, { offGrid: true })}>See the off-grid system</button>
                        </div>
                    )}
                </section>
            )}

            {/* 3. Against a diesel generator */}
            <section className="rx-sec rx-diesel" aria-labelledby="rd-diesel-title">
                <h2 id="rd-diesel-title" className="rx-step"><span className="rx-n" aria-hidden="true">{bill ? 3 : 2}</span>Against a diesel generator</h2>
                <p className="rx-big rx-big-3 wide" data-fact="diesel.monthly">{money(monthly)} a month</p>
                <p className="rx-lede">less than running a generator through the same outages, for the same appliances.</p>
                <div className="rx-compare">
                    <div className="row"><span>Generator over 5 years: purchase, fuel, servicing</span><strong data-fact="diesel.gen">{money(analysis.tco5YearDiesel)}</strong></div>
                    <i className="was" style={{ width: `${((analysis.tco5YearDiesel || 0) / dieselMax) * 100}%` }} />
                    <div className="row"><span>This system over 5 years: price and upkeep</span><strong data-fact="diesel.sys">{money(analysis.tco5YearSolar)}</strong></div>
                    <i className="now" style={{ width: `${Math.max(2, ((analysis.tco5YearSolar || 0) / dieselMax) * 100)}%` }} />
                </div>
                <p className="rx-payback" data-fact="diesel.payback">
                    <strong>{financials.roiYears === 0 ? 'Lower upfront cost than a generator,' : `Pays back in ${financials.roiYears} ${financials.roiYears === 1 ? 'year' : 'years'},`}</strong>{' '}
                    {financials.roiYears === 0 ? 'so it saves from day one.' : `then saves ${money(fiveYearSaving)} by year 5.`}
                </p>
            </section>

            {/* Other sizes */}
            {packages.length > 1 && (
                <section className="rx-sec" aria-labelledby="rd-pack-title">
                    <h2 id="rd-pack-title" className="rx-h">Need more or less backup?</h2>
                    <p className="rx-lede">Pick another size. Everything above updates.</p>
                    <div role="radiogroup" aria-labelledby="rd-pack-title" className="rx-packs">
                        {packages.map(p => (
                            <button key={p.hours} role="radio" aria-checked={p.current} className="rx-pack" data-fact="package"
                                onClick={() => !p.current && onSelectPackage && onSelectPackage(p.hours)}>
                                <span className="t"><strong>{p.name}</strong><span>{p.hours}-hour backup, {p.batteryKwh} kWh battery</span></span>
                                <strong className="p">{money(p.capex)}</strong>
                            </button>
                        ))}
                        {offGridPack && (
                            <button role="radio" aria-checked={offGridPack.current} className="rx-pack" data-fact="package"
                                onClick={() => !offGridPack.current && onSelectPackage && onSelectPackage(null, { offGrid: true })}>
                                <span className="t"><strong>Off grid</strong><span>Every appliance, day and night. No electricity bill. {offGridPack.size.recommended.batteryKwh} kWh battery, {offGridPack.size.recommended.pvKw} kWp solar</span></span>
                                <strong className="p">{money(offGridPack.fin.capexSolar)}</strong>
                            </button>
                        )}
                    </div>
                    {packages.some(p => !p.current && p.capex === capexSolar) && (
                        <p className="rx-fine" style={{ marginTop: 10 }}>Where the price is the same, the same equipment already covers that size.</p>
                    )}
                </section>
            )}

            {/* A day with this system */}
            {strip.length === 24 && (
                <section className="rx-sec" aria-labelledby="rd-day-title">
                    <h2 id="rd-day-title" className="rx-h">A day with this system</h2>
                    <div className="rd-legend" style={{ margin: '8px 0 16px' }}>
                        {has('sun') && <span><i style={{ background: 'var(--sun)' }} />Sun powers the building</span>}
                        {has('batt') && <span><i style={{ background: '#5B6B70' }} />Battery</span>}
                        {has('grid') && <span><i style={{ background: '#DCE3E1' }} />Grid</span>}
                        {has('out') && <span><i style={{ background: 'var(--night)' }} />Outage: battery takes over</span>}
                        {has('gap') && <span><i style={{ background: 'var(--red)' }} />Outage: not covered</span>}
                    </div>
                    <div className="rd-strip" role="img" aria-label={`Hour by hour: ${strip.map(s => `${hh(s.h.hour)} ${label(s.kind)}`).join('; ')}`}>
                        {strip.map((s, i) => <div key={i} className={s.kind} style={{ height: `${s.pct}%`, ...(s.kind === 'batt' ? { background: '#5B6B70' } : {}) }} title={stripTitle(s)} />)}
                    </div>
                    <div className="rd-hours" aria-hidden="true">{strip.map((s, i) => <span key={i}>{i % 3 === 0 ? String(i).padStart(2, '0') : ''}</span>)}</div>
                    <p style={{ marginTop: 16, fontSize: 15, maxWidth: '70ch' }} data-fact="day">
                        {outageRanges.length > 0 && (
                            <>From <strong>{hh(outageRanges[0][0])} to {hh(String((parseInt(outageRanges[0][1], 10) + 1) % 24))}</strong> the battery supplies about <strong>{outageKwh.toFixed(1)} kWh</strong>
                                {lastOut ? <> and still has <strong>{lastOut.batteryState}%</strong> left</> : null}. </>
                        )}
                        {!isBatteryOnly && solarDayKwh > 0 && (
                            <>The panels make about <strong>{solarDayKwh.toFixed(0)} kWh</strong> on a typical day; the {building} uses {loadDayKwh.toFixed(0)} kWh.</>
                        )}
                        {isBatteryOnly && <>Between outages the grid recharges the battery in about {rechargeHours.toFixed(1)} hours.</>}
                    </p>
                    {hourlyNote && <p className="muted small" style={{ marginTop: 6 }}>{hourlyNote}</p>}
                </section>
            )}

            {/* Engineering detail */}
            <section className="rx-sec rd-tech">
                <details>
                    <summary>Technical details for engineers</summary>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 28, marginTop: 20 }}>
                        <div>
                            <h3 style={{ fontSize: 16, marginBottom: 8 }}>Design</h3>
                            <table><tbody>
                                <tr><td>Peak load (kept-on appliances)</td><td>{num(systemSize.peakPowerW)} W</td></tr>
                                <tr><td>Inverter headroom for start-up surges</td><td>{((inverterKw * 1000 - (systemSize.peakPowerW || 0)) / 1000).toFixed(1)} kW</td></tr>
                                <tr><td>Daily energy</td><td>{((systemSize.totalDailyEnergyWh || 0) / 1000).toFixed(1)} kWh</td></tr>
                                {systemSize.backupEnergyWh !== undefined && <tr><td>Energy used in one outage</td><td>{((systemSize.backupEnergyWh || 0) / 1000).toFixed(1)} kWh</td></tr>}
                                <tr><td>Usable battery energy</td><td>{(batteryKwh * c.DEPTH_OF_DISCHARGE * c.INVERTER_EFFICIENCY).toFixed(1)} kWh</td></tr>
                                <tr><td>Units</td><td>{units.batteries || '—'} batter{units.batteries === 1 ? 'y' : 'ies'}, {units.inverters || 1} inverter{(units.inverters || 1) > 1 ? 's' : ''}{isBatteryOnly ? '' : `, ${units.panels} panels`}</td></tr>
                                {!isBatteryOnly && <tr><td>Share of the day&rsquo;s use from solar</td><td>{analysis.solarFraction}%</td></tr>}
                                {!isBatteryOnly && <tr><td>Sun hours used for sizing</td><td>{siteInfo.designPsh ?? siteInfo.annualPsh ?? c.PEAK_SUN_HOURS} h{siteInfo.name ? `, ${siteInfo.name.split(',')[0]}` : ', Ethiopian average'}</td></tr>}
                            </tbody></table>
                            <p className="muted" style={{ fontSize: 13, marginTop: 10 }}>
                                Factors: inverter efficiency {Math.round(c.INVERTER_EFFICIENCY * 100)}%, depth of discharge {Math.round(c.DEPTH_OF_DISCHARGE * 100)}%, battery ageing to {Math.round(c.BATTERY_EOL_CAPACITY * 100)}%{!isBatteryOnly && systemSize.pvEfficiency ? `, PV losses ${Math.round((1 - systemSize.pvEfficiency) * 100)}%` : ''}.
                            </p>
                        </div>
                        <div>
                            <h3 style={{ fontSize: 16, marginBottom: 8 }}>Price breakdown</h3>
                            <table><tbody>
                                <tr><td>Battery bank</td><td>{money(financials.batteryCost)}</td></tr>
                                <tr><td>Hybrid inverter</td><td>{money(financials.inverterCost)}</td></tr>
                                <tr><td>Solar panels</td><td>{isBatteryOnly ? '—' : money(financials.panelCost)}</td></tr>
                                <tr><td>Installation and balance of system</td><td>{money(financials.installationCost)}</td></tr>
                                <tr><td><strong>Total</strong></td><td>{money(capexSolar)}</td></tr>
                                {financials.irr != null && <tr><td>Return on the extra cost</td><td>{Math.round(financials.irr * 100)}% a year</td></tr>}
                                {analysis.tcoLifetimeDiesel !== undefined && <tr><td>Saving over {financials.analysisYears} years, incl. one battery replacement</td><td style={{ color: 'var(--green)' }}>{money(analysis.tcoLifetimeDiesel - analysis.tcoLifetimeSolar)}</td></tr>}
                            </tbody></table>
                        </div>
                    </div>

                    {hours.length > 0 && (
                        <div style={{ marginTop: 28 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 8 }}>
                                <h3 style={{ fontSize: 16 }}>Hourly energy (Wh)</h3>
                                <label className="rd-switch small">
                                    <input type="checkbox" checked={showSoC} onChange={() => setShowSoC(!showSoC)} />
                                    <span className="track" aria-hidden="true" /><span>Show battery charge</span>
                                </label>
                            </div>
                            <div style={{ height: 280 }}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <ComposedChart data={hours} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                                        <CartesianGrid stroke="#E6ECEA" vertical={false} />
                                        <XAxis dataKey="hour" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#5B6B70' }} interval={2} />
                                        <YAxis yAxisId="left" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#5B6B70' }} />
                                        {showSoC && <YAxis yAxisId="right" orientation="right" domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#5B6B70' }} unit="%" />}
                                        <Tooltip contentStyle={{ background: '#fff', border: '1px solid #DCE3E1', borderRadius: 8, color: '#14212B' }} />
                                        {outageRanges.map(([x1, x2], i) => (
                                            <ReferenceArea key={i} yAxisId="left" x1={x1} x2={x2} fill="#14212B" fillOpacity={0.08}
                                                label={i === 0 ? { value: 'Grid off', position: 'insideTop', fill: '#14212B', fontSize: 11 } : undefined} />
                                        ))}
                                        {!isBatteryOnly && <Area type="monotone" yAxisId="left" dataKey="solar" name="Solar" stroke="#E9A21A" fill="#F2B33D" fillOpacity={0.35} />}
                                        <Line type="step" yAxisId="left" dataKey="load" name="Use" stroke="#14212B" strokeWidth={2} dot={false} />
                                        {showSoC && <Line type="monotone" yAxisId="right" dataKey="batteryState" name="Battery %" stroke="#1D7A4E" strokeWidth={2} dot={false} />}
                                        <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                                    </ComposedChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    )}

                    <div style={{ marginTop: 24, display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
                        <button className="rd-btn ghost" style={{ fontSize: 15, padding: '9px 14px', minHeight: 42 }} onClick={runFuture}>What if use grows 20%?</button>
                        {future && (
                            <span style={{ fontSize: 15 }}>
                                {future.size.recommended.batteryKwh} kWh battery, {future.size.recommended.inverterKw} kW inverter{isBatteryOnly ? '' : `, ${future.size.recommended.pvKw} kWp solar`}: <strong>{money(future.fin.capexSolar)}</strong> ({future.fin.capexSolar >= capexSolar ? '+' : ''}{money(future.fin.capexSolar - capexSolar)})
                            </span>
                        )}
                    </div>
                </details>
            </section>

            <div className="rd-mobilebar rx-bar">
                <div className="rx-bar-price"><span>Installed price</span><strong>{money(capexSolar)}{phaseNote ? '*' : ''}</strong></div>
                <button className="rd-btn primary" onClick={() => onOpenAdvisory && onOpenAdvisory('report')}><Download size={18} /> Get the PDF proposal</button>
            </div>
        </div>
    );
};

export default PremiumResults;
