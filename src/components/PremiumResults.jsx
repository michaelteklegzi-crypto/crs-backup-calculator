import React, { useState } from 'react';
import { ComposedChart, Area, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceArea } from 'recharts';
import { Download } from 'lucide-react';
import { calculateSystemSize, calculateFinancials, DEFAULT_CONSTANTS, formatMoney, phaseFootnote } from '../utils/logic';

// Results, answer first: what to buy and what it costs, then one picture of a day
// with the system, the diesel comparison, other package sizes, and the engineering
// detail folded away for whoever wants it. Styles: src/redesign.css (.rd).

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

    return (
        <div id={reportId} className="rd-wrap rd-results">
            {/* Answer */}
            <section className="rd-card rd-answer" aria-labelledby="rd-answer-title">
                <div className="rd-eyebrow">Your recommended system</div>
                <h1 id="rd-answer-title" className="wide">
                    {systemSize.offGrid
                        ? `Runs your ${building} on its own power, day and night.`
                        : shortfallKwh > 0
                            ? `Covers most of your ${outageHours}-hour outages.`
                            : `Keeps your ${building} running through ${outageHours}-hour outages.`}
                </h1>
                <div className="rd-specs">
                    <div className="rd-spec">
                        <div className="k">Battery</div>
                        <div className="v wide">{batteryKwh}<small>kWh</small></div>
                        <div className="d">{units.batteries > 1 ? `${units.batteries} × ${+(batteryKwh / units.batteries).toFixed(1)} kWh packs` : 'Lithium (LiFePO4)'}{minBatteriesApplied ? `, the minimum for three phase` : ''}</div>
                    </div>
                    <div className="rd-spec">
                        <div className="k">Inverter</div>
                        <div className="v wide">{inverterKw}<small>kW</small></div>
                        <div className="d">{is3Phase ? 'Three phase' : phaseAssumed ? 'Single phase (assumed)' : 'Single phase, handles start-up surges'}</div>
                    </div>
                    {isBatteryOnly ? (
                        <div className="rd-spec">
                            <div className="k">Recharge from grid</div>
                            <div className="v wide">{rechargeHours.toFixed(1)}<small>h</small></div>
                            <div className="d">No solar panels</div>
                        </div>
                    ) : (
                        <div className="rd-spec sun">
                            <div className="k">Solar</div>
                            <div className="v wide">{pvKw}<small>kWp</small></div>
                            <div className="d">{units.panels} × {c.SPEC_PV_WATTAGE} W panels, about {Math.round(units.panels * 2.5)} m²</div>
                        </div>
                    )}
                </div>
                {shortfallKwh > 0 && (
                    <p className="rd-note bad" style={{ marginTop: 20 }}>About {shortfallKwh.toFixed(1)} kWh is not covered in the outage shown below. Choose a longer package, or switch more appliances to &ldquo;can wait&rdquo;.</p>
                )}
            </section>

            {/* Price and next steps */}
            <aside className="rd-price" aria-labelledby="rd-price-title">
                <div className="k" id="rd-price-title">Installed price</div>
                <div className="v">{money(capexSolar)}{phaseNote ? <sup style={{ fontSize: '0.5em' }}>*</sup> : null}</div>
                <div className="d">
                    Includes installation and commissioning.
                    {quote && <> Quote {quote.number}, valid until {new Date(quote.validUntil).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.</>}
                    {phaseNote && <span style={{ display: 'block', marginTop: 8 }}>* {phaseNote}</span>}
                </div>
                <button className="rd-btn primary block" onClick={() => onOpenAdvisory && onOpenAdvisory('report')}><Download size={18} /> Get the PDF proposal</button>
                <div className="row2">
                    <button className="rd-btn ghost-dark" onClick={onFinance}>Pay monthly</button>
                    <button className="rd-btn ghost-dark" onClick={() => onOpenAdvisory && onOpenAdvisory('consultation')}>Book a site visit</button>
                </div>
            </aside>

            {/* Electricity bill: the second reason to buy, after keeping the power on */}
            {bill && (
                <section className="rd-card full rd-bill" aria-labelledby="rd-bill-title" style={{ marginTop: 0 }}>
                    <div className="rd-bill-head">
                        <div>
                            <h2 id="rd-bill-title" className="wide">Your electricity bill</h2>
                            <div className="rd-bill-big wide">{bill.year1 > 0 ? <>Save {money(bill.year1)} a year</> : 'No saving on the bill'}</div>
                            <p className="muted" style={{ marginTop: 4 }}>
                                {bill.offGrid || bill.cutPercent >= 100
                                    ? <>About {money(bill.monthly1)} a month: <strong style={{ color: 'var(--ink)' }}>no electricity bill</strong>{bill.offGrid ? ', and no grid connection needed' : ' for what you use today'}.</>
                                    : <>About {money(bill.monthly1)} a month. The sun covers <strong style={{ color: 'var(--ink)' }}>{bill.cutPercent}%</strong> of the electricity you buy today.</>}
                            </p>
                        </div>
                        <dl className="rd-bill-totals">
                            <div><dt>First year</dt><dd>{money(bill.year1)}</dd></div>
                            <div><dt>Over 5 years</dt><dd>{money(bill.total5)}</dd></div>
                            <div><dt>Over 10 years</dt><dd>{money(bill.total10)}</dd></div>
                        </dl>
                    </div>
                    <div className="rd-bill-bars" aria-hidden="true">
                        <div><span>Your bill today</span><strong>{money(bill.billTodayYearly)} a year</strong></div>
                        <i style={{ width: '100%', background: '#5B6B70' }} />
                        <div><span>With this system</span><strong>{money(bill.billWithYearly)} a year</strong></div>
                        <i style={{ width: `${bill.billTodayYearly > 0 ? Math.max(1, (bill.billWithYearly / bill.billTodayYearly) * 100) : 1}%`, background: 'var(--green)' }} />
                    </div>
                    <p className="muted small" style={{ marginTop: 14 }}>
                        Totals include electricity prices rising {bill.priceRisePercent}% a year.{' '}
                        {bill.source === 'bill'
                            ? <>Based on your bill of {money(bill.monthlyBill)} a month, raised to {money(bill.adjustedMonthlyBill)} for about {bill.avgOutageHours} hours of blackout a day: {currency === 'USD' ? `$${bill.pricePerKwh.toFixed(3)}` : `${bill.pricePerKwh.toFixed(2)} birr`} per kWh.</>
                            : <>Price: {currency === 'USD' ? `$${bill.pricePerKwh.toFixed(3)}` : `${bill.pricePerKwh.toFixed(2)} birr`} per kWh{bill.priceSource ? `, ${bill.priceSource}` : ''}.</>}
                    </p>
                    {bill.source === 'bill' && bill.check !== 'ok' && (
                        <p className={`rd-note warn`} style={{ marginTop: 10 }}>
                            {bill.check === 'high'
                                ? <>That price is more than double the {bill.typicalSource}: ${Number(bill.typicalPrice).toFixed(3)}. Check that every appliance is listed; a fixed monthly charge can also raise it.</>
                                : <>That price is less than half the {bill.typicalSource}: ${Number(bill.typicalPrice).toFixed(3)}. Check the appliance hours, or that the bill is for one month.</>}
                        </p>
                    )}
                    {offGridPack && !offGridPack.current && (
                        <div className="rd-offgrid">
                            <div>
                                <strong>Want no electricity bill at all?</strong>
                                {offGridPack.fin.capexSolar <= capexSolar
                                    ? <p className="muted small">This system is already big enough to run off grid: every appliance, day and night, saving {money(offGridPack.fin.billSaving?.year1 || 0)} a year.</p>
                                    : <p className="muted small">Go off grid: {offGridPack.size.recommended.batteryKwh} kWh battery and {offGridPack.size.recommended.pvKw} kWp solar run every appliance, day and night. {money(offGridPack.fin.capexSolar)} ({money(offGridPack.fin.capexSolar - capexSolar)} more), saving {money(offGridPack.fin.billSaving?.year1 || 0)} a year.</p>}
                            </div>
                            <button className="rd-btn ghost" style={{ fontSize: 15, padding: '9px 14px', minHeight: 42, whiteSpace: 'nowrap' }} onClick={() => onSelectPackage && onSelectPackage(null, { offGrid: true })}>See the off-grid system</button>
                        </div>
                    )}
                </section>
            )}

            {/* Diesel comparison */}
            <section className="rd-card" aria-labelledby="rd-diesel-title" style={{ marginTop: 0 }}>
                <h2 id="rd-diesel-title" className="wide">Against a diesel generator</h2>
                <p className="lede">Same outages, same appliances, over 5 years.</p>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginBottom: 6 }}><span>Generator: purchase, fuel, servicing</span><strong>{money(analysis.tco5YearDiesel)}</strong></div>
                <div className="rd-bar" style={{ background: '#5B6B70', width: `${((analysis.tco5YearDiesel || 0) / dieselMax) * 100}%`, marginBottom: 14 }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginBottom: 6 }}><span>This system: price and upkeep</span><strong>{money(analysis.tco5YearSolar)}</strong></div>
                <div className="rd-bar" style={{ background: 'var(--green)', width: `${Math.max(2, ((analysis.tco5YearSolar || 0) / dieselMax) * 100)}%` }} />
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 20, marginTop: 24, paddingTop: 20, borderTop: '1px solid var(--line)' }}>
                    <div>
                        <div className="rd-saving wide">{money(monthly)}</div>
                        <div className="muted small">saved each month</div>
                    </div>
                    <div>
                        <div className="wide" style={{ fontSize: 19, fontWeight: 720, lineHeight: 1.25 }}>
                            {financials.roiYears === 0 ? 'Lower upfront cost than a generator' : `Pays back in ${financials.roiYears} ${financials.roiYears === 1 ? 'year' : 'years'}`}
                        </div>
                        <div className="muted small">{financials.roiYears === 0 ? 'so it saves from day one' : `then saves ${money(fiveYearSaving)} by year 5`}</div>
                    </div>
                </div>
            </section>

            {/* Packages */}
            {packages.length > 1 && (
                <section className="rd-card" aria-labelledby="rd-pack-title" style={{ marginTop: 0 }}>
                    <h2 id="rd-pack-title" className="wide">Need more or less backup?</h2>
                    <p className="lede">Switch package. Everything above updates.</p>
                    <div role="radiogroup" aria-labelledby="rd-pack-title" style={{ display: 'grid', gap: 10 }}>
                        {offGridPack && (
                            <button role="radio" aria-checked={offGridPack.current} className="rd-option"
                                onClick={() => !offGridPack.current && onSelectPackage && onSelectPackage(null, { offGrid: true })}
                                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, order: 9 }}>
                                <span style={{ margin: 0, color: 'inherit' }}>
                                    <strong>Off grid</strong>
                                    <span>Every appliance, day and night. No electricity bill. {offGridPack.size.recommended.batteryKwh} kWh battery, {offGridPack.size.recommended.pvKw} kWp solar</span>
                                </span>
                                <strong style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{money(offGridPack.fin.capexSolar)}</strong>
                            </button>
                        )}
                        {packages.map(p => (
                            <button key={p.hours} role="radio" aria-checked={p.current} className="rd-option"
                                onClick={() => !p.current && onSelectPackage && onSelectPackage(p.hours)}
                                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                                <span style={{ margin: 0, color: 'inherit' }}>
                                    <strong>{p.name}</strong>
                                    <span>{p.hours}-hour backup, {p.batteryKwh} kWh battery</span>
                                </span>
                                <strong style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{money(p.capex)}</strong>
                            </button>
                        ))}
                    </div>
                </section>
            )}

            {/* A day with this system */}
            {strip.length === 24 && (
                <section className="rd-card full" aria-labelledby="rd-day-title" style={{ marginTop: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
                        <h2 id="rd-day-title" className="wide" style={{ marginBottom: 0 }}>A day with this system</h2>
                        <div className="rd-legend">
                            {has('sun') && <span><i style={{ background: 'var(--sun)' }} />Sun powers the building</span>}
                            {has('batt') && <span><i style={{ background: '#5B6B70' }} />Battery</span>}
                            {has('grid') && <span><i style={{ background: '#DCE3E1' }} />Grid</span>}
                            {has('out') && <span><i style={{ background: 'var(--night)' }} />Outage: battery takes over</span>}
                            {has('gap') && <span><i style={{ background: 'var(--red)' }} />Outage: not covered</span>}
                        </div>
                    </div>
                    <div className="rd-strip" role="img" aria-label={`Hour by hour: ${strip.map(s => `${hh(s.h.hour)} ${label(s.kind)}`).join('; ')}`}>
                        {strip.map((s, i) => <div key={i} className={s.kind} style={{ height: `${s.pct}%`, ...(s.kind === 'batt' ? { background: '#5B6B70' } : {}) }} title={stripTitle(s)} />)}
                    </div>
                    <div className="rd-hours" aria-hidden="true">{strip.map((s, i) => <span key={i}>{i % 3 === 0 ? String(i).padStart(2, '0') : ''}</span>)}</div>
                    <p style={{ marginTop: 16, fontSize: 15, maxWidth: '70ch' }}>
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
            <section className="rd-card full rd-tech" style={{ marginTop: 0 }}>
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

            <div className="rd-mobilebar">
                <button className="rd-btn primary block" onClick={() => onOpenAdvisory && onOpenAdvisory('report')}><Download size={18} /> Get the PDF proposal</button>
            </div>
        </div>
    );
};

export default PremiumResults;
