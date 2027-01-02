import React from 'react';
import PdfWatermark from './PdfWatermark';
import { ComposedChart, Area, Line, XAxis, YAxis, CartesianGrid, Legend } from 'recharts';
import { phaseFootnote } from '../utils/logic';
import { getReportType } from '../utils/reportTypes';

// Client report on A4 pages (1000 x 1414 px each, captured by utils/pdfExport.js).
// scope 'full':      system, price, savings on the bill and against a diesel generator, design, how it runs a day (2 pages)
// scope 'technical': the same without prices, savings or price validity (2 pages)
// scope 'financial': system size, price and the same savings (1 page)
// The rates behind the savings (diesel, grid, exchange rate, bill workings) are left out on purpose.

const C = {
    ink: '#14212B', ink2: '#3E4F55', muted: '#5B6B70', line: '#DCE3E1', paper: '#F4F6F5', tint: '#EEF2F1',
    sun: '#F2B33D', sunInk: '#8A5A00', green: '#1D7A4E', red: '#C8202A', nightText: '#B9C6C3', nightLine: '#2C404D'
};
const FONT = '"Archivo Variable", "Archivo", "Noto Sans Ethiopic", "Segoe UI", sans-serif';
// html2canvas mis-spaces words in the variable font's wide cut, so the PDF uses the normal width with tighter tracking
const WIDE = { letterSpacing: '-0.01em' };

const Num = ({ n, dark }) => (
    <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 26, height: 26, borderRadius: 13, marginRight: 10, fontSize: 14, fontWeight: 700, background: dark ? C.sun : C.ink, color: dark ? C.ink : '#fff', flex: 'none' }}>{n}</span>
);
const Step = ({ n, dark, children }) => (
    <div style={{ display: 'flex', alignItems: 'center', fontSize: 16, fontWeight: 640, color: dark ? C.nightText : C.ink, marginBottom: 12 }}>{n ? <Num n={n} dark={dark} /> : null}{children}</div>
);
const Row = ({ k, v, vColor }) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, padding: '9px 0', borderTop: `1px solid ${C.line}`, fontSize: 14 }}>
        <span style={{ color: C.ink2 }}>{k}</span><strong style={{ color: vColor || C.ink, textAlign: 'right' }}>{v}</strong>
    </div>
);

const PDFReportTemplate = ({ reportId, systemSize, financials, hourlyData, clientName = "Valued Client", userType, outageHours, quote, config, currency, scope = 'full' }) => {
    const { id: type, pages } = getReportType(scope);
    const includeFinance = type !== 'technical';
    const includeDesign = type !== 'financial';

    // Safety check
    if (!systemSize || !financials) return <div id={reportId}>Invalid Configuration</div>;

    const { batteryKwh, inverterKw, pvKw } = systemSize.recommended;
    const phaseNote = phaseFootnote(systemSize, quote?.settings, { withPrice: includeFinance });
    const { capexSolar, analysis } = financials;
    const bill = financials.billSaving || null;
    const isBatteryOnly = systemSize.systemType === 'battery_only';

    const formatCurrency = (val) => new Intl.NumberFormat((currency || quote?.currency) === 'USD' ? 'en-US' : 'en-ET', {
        style: 'currency', currency: currency || quote?.currency || 'ETB', maximumFractionDigits: 0
    }).format(val);

    const formatNumber = (val) => new Intl.NumberFormat('en-US').format(Number(val));
    const fmtDate = (d) => new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    const todayDate = fmtDate(new Date());

    // Computed values (same as before)
    const numPanels = systemSize.recommended.units?.panels || Math.ceil((pvKw * 1000) / 500);
    const estArea = numPanels * 2.5;
    const dailySolarYield = ((Array.isArray(hourlyData) ? hourlyData.reduce((a, c) => a + (c.solar || 0), 0) : 0) / 1000).toFixed(1);
    const usableApprox = (batteryKwh * 0.9).toFixed(0);
    const building = userType === 'sme' ? 'business' : 'home';
    const keptOn = (Array.isArray(systemSize.loads) ? systemSize.loads : []).filter(l => l.backup && l.quantity > 0)
        .map(l => (l.quantity > 1 ? `${l.name} (${l.quantity})` : l.name)).join(', ');

    const pageStyle = { width: '1000px', minHeight: '1414px', padding: '48px 56px', background: '#ffffff', color: C.ink, fontFamily: FONT, fontVariantNumeric: 'tabular-nums', boxSizing: 'border-box', position: 'relative', lineHeight: 1.5 };
    const h2 = { fontSize: 20, fontWeight: 720, margin: '0 0 14px', color: C.ink, ...WIDE };
    const fine = { fontSize: 12.5, color: C.muted, lineHeight: 1.55 };
    const step = (n) => (type === 'full' ? n : null); // only the full report numbers its sections

    // What the design rests on, then the disclaimer. Prices and rates are not listed here.
    const notes = (
        <div style={{ ...fine, background: C.paper, padding: '16px 18px', borderRadius: 10, marginBottom: 14 }}>
            <strong style={{ color: C.ink }}>Design basis:</strong>{' '}
            {isBatteryOnly ? 'Battery-only system charged from the grid' : `Solar + battery; ${systemSize.site?.name || 'Ethiopian average'} at ${systemSize.site?.designPsh ?? systemSize.site?.annualPsh ?? 5.5} sun h/day (NASA POWER)`}
            {systemSize.offGrid ? '; off grid' : `; ${outageHours} h outages${config?.outageDaysPerWeek ? `, ${config.outageDaysPerWeek} days/week` : ''}`}
            {systemSize.pvEfficiency && !isBatteryOnly ? `; PV system efficiency ${Math.round(systemSize.pvEfficiency * 100)}%` : ''}
            {quote?.settings ? `; battery sized at ${Math.round((quote.settings.BATTERY_EOL_CAPACITY ?? 0.8) * 100)}% end-of-life capacity, DoD ${Math.round((quote.settings.DEPTH_OF_DISCHARGE ?? 0.9) * 100)}%` : ''}.
            <br /><br />
            <strong style={{ color: C.ink }}>Disclaimer:</strong> System performance projections are based on modeled load assumptions,
            irradiation estimates, inverter efficiency factors, and simulated operating conditions. Actual field performance may vary depending
            on weather patterns, real-time load behavior, equipment configuration, installation quality, and operational practices.
            This document constitutes an engineering feasibility snapshot and does not represent a binding performance guarantee.
        </div>
    );

    return (
        <div id={reportId}>
            {/* ─── PAGE 1 ─── */}
            <div className="pdf-page" style={pageStyle}>
                <PdfWatermark />
                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', paddingBottom: 22, marginBottom: 26, borderBottom: `2px solid ${C.ink}` }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
                        <img src="/images/crs-logo-report.png" alt="CRS" style={{ height: 40, width: 110 }} />
                        <div>
                            <div style={{ fontSize: 14, color: C.muted, fontWeight: 600 }}>Climate Resilience Solutions (CRS)</div>
                            <h1 style={{ margin: '2px 0 0', fontSize: 28, fontWeight: 780, lineHeight: 1.1, color: C.ink, ...WIDE }}>
                                {{ full: 'Backup power proposal', technical: 'Backup power technical design', financial: 'Backup power financial proposal' }[type]}
                            </h1>
                        </div>
                    </div>
                    <div style={{ textAlign: 'right', fontSize: 13, color: C.muted, lineHeight: 1.6 }}>
                        <div>Prepared for</div>
                        <div style={{ fontSize: 18, fontWeight: 700, color: C.ink }}>{clientName}</div>
                        <div>{quote?.issuedAt ? fmtDate(quote.issuedAt) : todayDate}</div>
                        {quote?.number && <div>Quote {quote.number}</div>}
                        {includeFinance && quote?.validUntil && <div>Valid until {fmtDate(quote.validUntil)}</div>}
                    </div>
                </div>

                {/* 1. Power stays on */}
                <div style={{ background: C.ink, color: '#E6ECEA', borderRadius: 18, padding: '28px 32px 26px', marginBottom: 26, position: 'relative', overflow: 'hidden' }}>
                    <svg viewBox="0 0 120 100" width="110" style={{ position: 'absolute', right: 24, top: 16 }} aria-hidden="true">
                        <circle cx="60" cy="64" r="46" fill={C.sun} fillOpacity="0.16" />
                        <path d="M14 50 60 14l46 36v44H14z" fill="#24343F" />
                        <path d="M8 52 60 10l52 42" fill="none" stroke="#3B4E5B" strokeWidth="5" strokeLinejoin="round" />
                        <rect x="34" y="52" width="22" height="20" rx="1.5" fill={C.sun} />
                        <rect x="64" y="52" width="22" height="20" rx="1.5" fill={C.sun} />
                        <path d="M45 52v20M75 52v20" stroke="#24343F" strokeWidth="2.5" />
                    </svg>
                    <Step n={step(1)} dark>{systemSize.offGrid ? 'Day and night, no grid needed' : 'When the grid goes off'}</Step>
                    <div style={{ fontSize: 34, fontWeight: 790, lineHeight: 1.08, color: '#fff', maxWidth: 680, marginBottom: 14, ...WIDE }}>
                        {systemSize.offGrid
                            ? `Runs your ${building} on its own power, day and night.`
                            : `Keeps your ${building} running through ${outageHours}-hour outages.`}
                    </div>
                    {includeDesign && keptOn && <div style={{ fontSize: 14, color: C.nightText, maxWidth: 760 }}><strong style={{ color: '#fff' }}>Kept on:</strong> {keptOn}</div>}
                    <div style={{ display: 'grid', gridTemplateColumns: isBatteryOnly ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)', gap: 24, marginTop: 22, paddingTop: 18, borderTop: `1px solid ${C.nightLine}` }}>
                        <div>
                            <div style={{ fontSize: 13, color: '#93A3A8' }}>Battery: nominal storage capacity</div>
                            <div style={{ fontSize: 32, fontWeight: 760, color: '#fff', lineHeight: 1.2 }}>{batteryKwh} <span style={{ fontSize: 15, color: C.nightText }}>kWh</span></div>
                            <div style={{ fontSize: 12.5, color: '#93A3A8' }}>Usable ≈ {usableApprox} kWh (90% DoD)</div>
                        </div>
                        <div>
                            <div style={{ fontSize: 13, color: '#93A3A8' }}>Hybrid inverter (continuous)</div>
                            <div style={{ fontSize: 32, fontWeight: 760, color: '#fff', lineHeight: 1.2 }}>{inverterKw} <span style={{ fontSize: 15, color: C.nightText }}>kW</span></div>
                            <div style={{ fontSize: 12.5, color: '#93A3A8' }}>{systemSize.recommended.is3Phase ? '3-Phase Configuration' : 'Single-Phase Configuration'}</div>
                        </div>
                        {!isBatteryOnly && (
                            <div>
                                <div style={{ fontSize: 13, color: '#93A3A8' }}>Solar: PV array peak capacity</div>
                                <div style={{ fontSize: 32, fontWeight: 760, color: C.sun, lineHeight: 1.2 }}>{pvKw} <span style={{ fontSize: 15, color: C.nightText }}>kWp</span></div>
                                <div style={{ fontSize: 12.5, color: '#93A3A8' }}>{numPanels}× 500W Panels (Est. Roof Area: {estArea} m²)</div>
                            </div>
                        )}
                    </div>
                </div>

                {includeFinance ? (
                    <>
                        {/* Price */}
                        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 24, padding: '4px 0 22px', borderBottom: `1px solid ${C.line}`, marginBottom: 22 }}>
                            <div>
                                <div style={{ fontSize: 14, color: C.muted }}>Installed price: estimated total system cost</div>
                                {phaseNote && <div style={{ ...fine, marginTop: 4, maxWidth: 560 }}>* {phaseNote}</div>}
                            </div>
                            <div style={{ fontSize: 40, fontWeight: 790, lineHeight: 1.1, whiteSpace: 'nowrap', ...WIDE }}>{formatCurrency(capexSolar)}{phaseNote ? '*' : ''}</div>
                        </div>

                        {/* 2. Electricity bill */}
                        {bill && (
                            <div style={{ paddingBottom: 22, borderBottom: `1px solid ${C.line}`, marginBottom: 22 }}>
                                <Step n={step(2)}>{bill.offGrid ? 'Your electricity bill (off grid: no bill)' : 'Your electricity bill'}</Step>
                                <div style={{ fontSize: 34, fontWeight: 790, color: C.green, lineHeight: 1.1, ...WIDE }}>Save {formatCurrency(bill.year1)} a year</div>
                                <div style={{ fontSize: 15, color: C.ink2, marginTop: 6 }}>
                                    About {formatCurrency(bill.monthly1)} a month. {formatCurrency(bill.total10)} over 10 years, with electricity prices rising {bill.priceRisePercent}% a year.
                                </div>
                            </div>
                        )}

                        {/* 3. Against a diesel generator */}
                        <div style={{ paddingBottom: 22, borderBottom: `1px solid ${C.line}`, marginBottom: 22 }}>
                            <Step n={step(bill ? 3 : 2)}>Against a diesel generator</Step>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
                                <div>
                                    <div style={{ fontSize: 28, fontWeight: 760, color: C.green, lineHeight: 1.15, ...WIDE }}>{formatCurrency(analysis.tco5YearDiesel - analysis.tco5YearSolar)}</div>
                                    <div style={{ fontSize: 14, color: C.muted }}>5-year saving against a diesel generator</div>
                                </div>
                                <div>
                                    {financials.roiYears === 0
                                        ? <div style={{ fontSize: 20, fontWeight: 720, lineHeight: 1.25 }}>Lower upfront cost than a generator</div>
                                        : <div style={{ fontSize: 28, fontWeight: 760, lineHeight: 1.15, ...WIDE }}>{financials.roiYears} {financials.roiYears === 1 ? 'year' : 'years'}</div>}
                                    <div style={{ fontSize: 14, color: C.muted }}>Payback against a generator</div>
                                </div>
                            </div>
                        </div>
                    </>
                ) : null}

                {/* Financial report only: the totals behind the saving */}
                {type === 'financial' && Number.isFinite(financials.capexDiesel) && (
                    <div>
                        <h2 style={h2}>Cost over 5 years</h2>
                        <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr', fontSize: 14 }}>
                            {[
                                ['', 'CRS system', 'Diesel generator'],
                                ['Upfront cost', formatCurrency(capexSolar), formatCurrency(financials.capexDiesel)],
                                ['Total after 5 years, with running costs', formatCurrency(analysis.tco5YearSolar), formatCurrency(analysis.tco5YearDiesel)]
                            ].flatMap((row, r) => row.map((cell, c) => (
                                <div key={`${r}-${c}`} style={{ padding: '11px 0', borderTop: r ? `1px solid ${C.line}` : 'none', textAlign: c ? 'right' : 'left', color: r && c ? C.ink : C.ink2, fontWeight: !r || c ? 700 : 400 }}>{cell}</div>
                            )))}
                        </div>
                    </div>
                )}

                {/* Design parameters and autonomy basis */}
                {includeDesign && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32 }}>
                    <div>
                        <h2 style={h2}>Modelled operating parameters</h2>
                        <Row k="Battery-only backup autonomy" v={`~${outageHours}h (modeled peak load)`} />
                        <Row k="Peak simultaneous load (modelled)" v={`${formatNumber(systemSize.peakPowerW)} W`} />
                        <Row k="Estimated daily demand" v={`${(systemSize.totalDailyEnergyWh / 1000).toFixed(1)} kWh/day`} />
                        <Row k="Projected solar-assisted load coverage" v={`${financials.analysis.solarFraction}%`} vColor={C.green} />
                    </div>
                    <div>
                        <h2 style={h2}>Battery autonomy assumptions</h2>
                        <div style={{ fontSize: 13, color: C.ink2, lineHeight: 1.65 }}>
                            The stated ~{outageHours}-hour autonomy reflects the estimated battery-supported runtime after the battery bank reaches full charge,
                            assuming modeled simultaneous load conditions and minimal or no solar contribution during discharge. Calculations are based on:
                        </div>
                        <ul style={{ fontSize: 13, color: C.ink2, lineHeight: 1.7, margin: '6px 0 0', paddingLeft: 18 }}>
                            <li>Usable battery capacity ({usableApprox} kWh at 90% depth of discharge)</li>
                            <li>Modeled simultaneous peak load ({formatNumber(systemSize.peakPowerW)} W)</li>
                            <li>Inverter conversion efficiency (~95%)</li>
                            <li>Battery state of charge at start of discharge (assumed 100%)</li>
                        </ul>
                    </div>
                </div>
                )}

                {!includeFinance && (
                    <div style={{ ...fine, marginTop: 28, padding: '14px 16px', borderLeft: `4px solid ${C.red}`, background: C.paper, borderRadius: 6 }}>
                        <strong style={{ color: C.ink }}>This is an estimate.</strong> The system above is sized from the appliances and hours provided, not from measurements at the site.
                        For a realistic design and a priced quote, contact CRS to arrange a site visit and physical load measurement: info@crs-worldwide.com, crs-worldwide.com.
                        {phaseNote && <><br /><strong style={{ color: C.ink }}>Grid connection:</strong> {phaseNote}</>}
                    </div>
                )}

                <div style={{ position: 'absolute', bottom: 40, left: 56, right: 56 }}>
                    {pages === 1 && notes}
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: C.muted, borderTop: `1px solid ${C.line}`, paddingTop: 12 }}>
                        <div>info@crs-worldwide.com, crs-worldwide.com</div>
                        <div>Page 1 of {pages}</div>
                    </div>
                </div>
            </div> {/* END PAGE 1 */}

            {/* ─── PAGE 2 ─── */}
            {includeDesign && <div className="pdf-page" style={pageStyle}>
                <PdfWatermark />
                <h2 style={{ ...h2, fontSize: 24 }}>How the system runs a day</h2>
                <p style={{ fontSize: 14, color: C.ink2, lineHeight: 1.7, margin: '0 0 10px', maxWidth: 820 }}>
                    During daylight hours, the PV array simultaneously powers active facility loads and charges the battery storage system.
                    Excess solar production is prioritized toward battery charging after serving real-time load demand.
                </p>
                <p style={{ fontSize: 14, color: C.ink2, lineHeight: 1.7, margin: '0 0 20px', maxWidth: 820 }}>
                    Actual daytime operational runtime may extend significantly beyond the stated battery-only autonomy window
                    due to continuous PV-assisted load support. The modeled autonomy figure represents a worst-case scenario
                    under assumed operating conditions (e.g., extended cloud cover or nighttime discharge).
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 32 }}>
                    {[
                        { t: 'Sun first: daytime, solar active', bar: C.sun, lines: ['PV powers the facility load first', 'Surplus PV charges the battery'], note: 'Grid/diesel remains standby only' },
                        { t: 'Battery next: night or grid outage', bar: C.ink, lines: ['Battery powers the critical load'], note: 'Runtime limited by battery SoC and load magnitude' },
                        { t: 'Grid last: low battery, recovery', bar: '#8A989C', lines: ['Grid or generator powers the load and recharges the battery'], note: 'Inverter manages charge priority and load balancing' }
                    ].map((s) => (
                        <div key={s.t} style={{ border: `1px solid ${C.line}`, borderTop: `4px solid ${s.bar}`, borderRadius: 10, padding: '14px 16px', background: '#fff' }}>
                            <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>{s.t}</div>
                            {s.lines.map(l => <div key={l} style={{ fontSize: 13, color: C.ink2, marginBottom: 4 }}>{l}</div>)}
                            <div style={{ fontSize: 12, color: C.muted, marginTop: 6 }}>{s.note}</div>
                        </div>
                    ))}
                </div>

                <h2 style={h2}>Simulated daily energy dispatch</h2>
                <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 24, marginBottom: 28, alignItems: 'start' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                        <div>
                            <div style={{ fontSize: 13, color: C.muted }}>Projected solar offset</div>
                            <div style={{ fontSize: 30, fontWeight: 760, color: C.green, lineHeight: 1.15 }}>{financials.analysis.solarFraction}%</div>
                        </div>
                        <div>
                            <div style={{ fontSize: 13, color: C.muted }}>Simulated daily PV yield</div>
                            <div style={{ fontSize: 22, fontWeight: 700, color: C.sunInk }}>{dailySolarYield} kWh</div>
                        </div>
                        <div>
                            <div style={{ fontSize: 13, color: C.muted }}>Battery-only backup</div>
                            <div style={{ fontSize: 22, fontWeight: 700 }}>~{outageHours}h</div>
                            <div style={{ fontSize: 12, color: C.muted }}>After full charge, no PV assist</div>
                        </div>
                        <div style={{ ...fine, fontSize: 12 }}>Simulation assumes 95% inverter efficiency and standard irradiation constants for the modeled location.</div>
                    </div>
                    <div style={{ height: 270 }}>
                        <ComposedChart width={620} height={270} data={hourlyData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                            <CartesianGrid stroke={C.line} vertical={false} />
                            <XAxis dataKey="hour" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: C.muted }} interval={3} />
                            <YAxis yAxisId="left" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: C.muted }} />
                            <Area isAnimationActive={false} type="monotone" yAxisId="left" dataKey="solar" name="PV Generation (Wh)" stroke="#E9A21A" strokeWidth={2} fill={C.sun} fillOpacity={0.35} />
                            <Line isAnimationActive={false} type="step" yAxisId="left" dataKey="load" name="Facility Load (Wh)" stroke={C.ink} strokeWidth={2} dot={false} />
                            <Legend wrapperStyle={{ fontSize: '12px' }} />
                        </ComposedChart>
                    </div>
                </div>

                <div style={{ position: 'absolute', bottom: 40, left: 56, right: 56 }}>
                    {notes}
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: C.muted, borderTop: `1px solid ${C.line}`, paddingTop: 12 }}>
                        <div>info@crs-worldwide.com, crs-worldwide.com</div>
                        <div>Engineering feasibility report, {todayDate}. Page 2 of 2</div>
                    </div>
                </div>
            </div>} {/* END PAGE 2 */}
        </div>
    );
};

export default PDFReportTemplate;
