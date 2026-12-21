import React, { useEffect, useRef, useState } from 'react';

// "Sun first. Battery next. Grid last." A looping day with a CRS system:
//   day     the panels power the building directly and charge the battery
//   evening the sun sets, the battery takes over
//   night   the battery reaches its reserve, the grid fills in until sunrise
// The building never goes dark. Driven by requestAnimationFrame (pauses when
// off screen); with reduced motion it steps through the three stages calmly.

const ACTS = [
    { id: 'day', dur: 6.5, from: 6, to: 17, step: 'Sun first', title: 'Day: the sun powers your building', text: 'The panels run your appliances directly and charge the battery with what is left over. You buy nothing.' },
    { id: 'eve', dur: 5.5, from: 17, to: 23, step: 'Battery next', title: 'Evening: the battery takes over', text: 'When the sun sets, or the grid fails, the battery carries your appliances with no noise and no fuel.' },
    { id: 'night', dur: 5, from: 23, to: 30, step: 'Grid last', title: 'Night: the grid fills the gap', text: 'Only when the battery reaches its reserve does the grid take over, until tomorrow\u2019s sun refills it.' }
];
const TOTAL = ACTS.reduce((a, b) => a + b.dur, 0);

// Wires, as polylines from source to the inverter (or inverter to load)
const W = {
    solar: [[120, 138], [120, 185], [272, 185]],
    grid: [[520, 138], [520, 185], [368, 185]],
    battery: [[272, 238], [120, 238], [120, 282]], // inverter -> battery (charging)
    house: [[368, 238], [520, 238], [520, 282]]
};
const COLORS = { sun: '#F2B33D', battery: '#3FBF7F', grid: '#9FB0B5' };

const lengthOf = (pts) => pts.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
const pointAt = (pts, f) => {
    let d = f * lengthOf(pts);
    for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
        const seg = Math.hypot(x1 - x0, y1 - y0);
        if (d <= seg) return [x0 + (x1 - x0) * (d / seg), y0 + (y1 - y0) * (d / seg)];
        d -= seg;
    }
    return pts[pts.length - 1];
};
const smooth = (x) => x * x * (3 - 2 * x);
const clamp01 = (x) => Math.max(0, Math.min(1, x));

const Label = ({ x, y, children, dark }) => {
    const w = String(children).length * 10.2 + 26;
    return (
        <g>
            <rect x={x - w / 2} y={y - 16} width={w} height={32} rx="16" fill={dark ? '#0F1A22' : '#FFFFFF'} stroke={dark ? '#2C404D' : '#DCE3E1'} />
            <text x={x} y={y + 6} textAnchor="middle" fontSize="17" fontWeight="600" fill={dark ? '#FFFFFF' : '#14212B'}>{children}</text>
        </g>
    );
};

const Flow = ({ pts, color, time, reverse = false, n = 4 }) => {
    const out = [];
    for (let k = 0; k < n; k++) {
        let f = (time * 0.55 + k / n) % 1;
        if (reverse) f = 1 - f;
        const [x, y] = pointAt(pts, f);
        out.push(<circle key={k} cx={x} cy={y} r="6" fill={color} stroke="#fff" strokeWidth="1.5" />);
    }
    return <g>{out}</g>;
};

const DayFlow = ({ buildingWord = 'building', inModal = false }) => {
    const [t, setT] = useState(0); // seconds into the loop
    const [calm, setCalm] = useState(false);
    const ref = useRef(null);

    useEffect(() => {
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        setCalm(!!reduce);
        let raf = 0, timer = 0, last = null, acc = 0, visible = true, running = false;
        const frame = (now) => {
            if (last !== null) acc = (acc + Math.min(0.1, (now - last) / 1000)) % TOTAL;
            last = now;
            setT(acc);
            raf = requestAnimationFrame(frame);
        };
        // Reduced motion: jump to the end of each stage, one stage every 5 s
        const ends = ACTS.map((a, i) => ACTS.slice(0, i + 1).reduce((s, b) => s + b.dur, 0) - 0.01);
        let stage = 0;
        const step = () => { setT(ends[stage]); stage = (stage + 1) % ACTS.length; timer = setTimeout(step, 5000); };
        const start = () => {
            if (running || !visible || document.hidden) return;
            running = true; last = null;
            if (reduce) step(); else raf = requestAnimationFrame(frame);
        };
        const stop = () => { running = false; cancelAnimationFrame(raf); clearTimeout(timer); };
        const io = 'IntersectionObserver' in window ? new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop(); }, { threshold: 0.2 }) : null;
        if (io && ref.current) io.observe(ref.current); else start();
        const onVis = () => (document.hidden ? stop() : start());
        document.addEventListener('visibilitychange', onVis);
        return () => { stop(); io?.disconnect(); document.removeEventListener('visibilitychange', onVis); };
    }, []);

    // Where are we?
    let idx = 0, into = t;
    while (idx < ACTS.length - 1 && into >= ACTS[idx].dur) { into -= ACTS[idx].dur; idx++; }
    const act = ACTS[idx];
    const p = clamp01(into / act.dur);
    const hour = (act.from + (act.to - act.from) * p) % 24;
    const clock = `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 6) * 10).padStart(2, '0')}`;

    // Darkness 0 (day) .. 1 (night)
    const night = act.id === 'day' ? (p < 0.08 ? 1 - p / 0.08 : 0)
        : act.id === 'eve' ? smooth(clamp01(p / 0.2))
            : (p > 0.88 ? 1 - (p - 0.88) / 0.12 : 1);
    const dark = night > 0.5;
    const battery = act.id === 'day' ? 25 + 75 * smooth(clamp01((p - 0.05) / 0.85))
        : act.id === 'eve' ? 100 - 80 * smooth(p) : 20;
    const sunVisible = act.id === 'day' ? (p < 0.08 ? p / 0.08 : p > 0.9 ? (1 - p) / 0.1 : 1) : 0;
    const sunX = 210 + 180 * p, sunY = 78 - 40 * Math.sin(Math.PI * p);
    const time = calm ? 0.2 : t;

    const active = {
        solar: act.id === 'day',
        battery: act.id !== 'night',
        grid: act.id === 'night',
        house: true
    };
    const houseColor = act.id === 'day' ? COLORS.sun : act.id === 'eve' ? COLORS.battery : COLORS.grid;
    const wire = (on, color) => ({ stroke: on ? color : (dark ? '#2C404D' : '#C9D3D1'), strokeWidth: on ? 5 : 3, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' });

    return (
        <section ref={ref} className={`rd-dayflow${inModal ? ' in-modal' : ''}`} aria-labelledby="rd-dayflow-title">
            <div className="rd-dayflow-text">
                <h2 id="rd-dayflow-title" className="wide">Sun first. Battery next. Grid last.</h2>
                <p className="muted" style={{ marginBottom: 22 }}>How a CRS system powers your {buildingWord} through a day, and why the panels pay for themselves.</p>
                <ol className="rd-dayflow-steps">
                    {ACTS.map((a, i) => (
                        <li key={a.id} className={i === idx ? 'on' : ''} aria-current={i === idx ? 'step' : undefined}>
                            <span className="n" aria-hidden="true">{i + 1}</span>
                            <div>
                                <strong>{a.title}</strong>
                                <p>{a.text}</p>
                                {i === idx && !calm && <div className="bar" aria-hidden="true"><i style={{ width: `${p * 100}%` }} /></div>}
                            </div>
                        </li>
                    ))}
                </ol>
            </div>

            <figure className="rd-dayflow-fig">
                <svg viewBox="0 0 640 420" role="img" aria-label="Diagram: solar panels, the grid and a battery connect through the CRS inverter to the building. By day the panels power the building and charge the battery; in the evening the battery powers it; when the battery reaches its reserve, the grid does.">
                    <defs>
                        <linearGradient id="dfday" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#CFE6F2" /><stop offset="1" stopColor="#F4F6F5" /></linearGradient>
                        <linearGradient id="dfnight" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0F1A22" /><stop offset="1" stopColor="#1E3240" /></linearGradient>
                        <radialGradient id="dfglow" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#F2B33D" stopOpacity=".5" /><stop offset="1" stopColor="#F2B33D" stopOpacity="0" /></radialGradient>
                    </defs>
                    <rect width="640" height="420" fill="url(#dfday)" />
                    <rect width="640" height="420" fill="url(#dfnight)" opacity={night} />

                    {/* Sun and moon */}
                    <g opacity={sunVisible}>
                        <circle cx={sunX} cy={sunY} r="34" fill="#F2B33D" opacity=".25" />
                        <circle cx={sunX} cy={sunY} r="20" fill="#F2B33D" />
                    </g>
                    <g opacity={night}>
                        <circle cx="430" cy="58" r="14" fill="#E8ECEB" />
                        <circle cx="437" cy="53" r="12" fill="#14212B" opacity=".9" />
                    </g>

                    {/* Clock */}
                    <g>
                        <rect x="262" y="14" width="116" height="40" rx="20" fill={dark ? '#0F1A22' : '#FFFFFF'} stroke={dark ? '#2C404D' : '#DCE3E1'} />
                        <text x="320" y="42" textAnchor="middle" fontSize="22" fontWeight="760" fill={dark ? '#FFFFFF' : '#14212B'} style={{ fontVariantNumeric: 'tabular-nums' }}>{clock}</text>
                    </g>

                    {/* Wires */}
                    <polyline points={W.solar.join(' ')} {...wire(active.solar, COLORS.sun)} />
                    <polyline points={W.grid.join(' ')} {...wire(active.grid, COLORS.grid)} />
                    <polyline points={W.battery.join(' ')} {...wire(active.battery, act.id === 'day' ? COLORS.sun : COLORS.battery)} />
                    <polyline points={W.house.join(' ')} {...wire(true, houseColor)} />

                    {/* Moving energy */}
                    {active.solar && <Flow pts={W.solar} color={COLORS.sun} time={time} />}
                    {act.id === 'day' && <Flow pts={W.battery} color={COLORS.sun} time={time + 0.12} n={3} />}
                    {act.id === 'eve' && <Flow pts={W.battery} color={COLORS.battery} time={time} reverse />}
                    {active.grid && <Flow pts={W.grid} color={COLORS.grid} time={time} />}
                    <Flow pts={W.house} color={houseColor} time={time + 0.05} />

                    {/* Solar panels */}
                    <g transform="translate(62 82)" opacity={active.solar ? 1 : 0.55}>
                        <path d="M14 0 H110 L102 52 H6 Z" fill="#1B3A5C" stroke={active.solar ? '#F2B33D' : '#5B6B70'} strokeWidth="2.5" />
                        <path d="M46 0 L40 52 M78 0 L72 52 M10 26 H106" stroke="#3D6D9A" strokeWidth="1.5" />
                        <rect x="54" y="52" width="6" height="6" fill="#5B6B70" />
                    </g>
                    <Label x={120} y={162} dark={dark}>Solar panels</Label>

                    {/* Grid pylon */}
                    <g transform="translate(496 70)" stroke={active.grid ? (dark ? '#E8ECEB' : '#3E4F55') : (dark ? '#5B6B70' : '#93A3A8')} strokeWidth="2.5" fill="none" strokeLinecap="round">
                        <path d="M24 0 L8 66 M24 0 L40 66 M2 16 H46 M6 32 H42 M14 32 L34 50 M34 32 L14 50 M12 50 H36" />
                    </g>
                    <Label x={520} y={162} dark={dark}>Grid</Label>

                    {/* Inverter */}
                    <g>
                        <rect x="272" y="160" width="96" height="104" rx="12" fill="#FFFFFF" stroke="#B9C6C3" strokeWidth="2" />
                        <rect x="294" y="180" width="52" height="30" rx="5" fill="#14212B" />
                        <text x="320" y="201" textAnchor="middle" fontSize="15" fontWeight="700" fill={houseColor}>{Math.round(battery)}%</text>
                        <circle cx="320" cy="234" r="6" fill="#C8202A" />
                    </g>
                    <Label x={320} y={288} dark={dark}>CRS inverter</Label>

                    {/* Battery */}
                    <g>
                        <rect x="84" y="282" width="72" height="104" rx="10" fill="#FFFFFF" stroke="#B9C6C3" strokeWidth="2" />
                        <rect x="94" y="292" width="52" height="84" rx="5" fill="#E6ECEA" />
                        <rect x="94" y={292 + 84 * (1 - battery / 100)} width="52" height={84 * battery / 100} rx="5" fill={battery <= 22 ? '#E9A21A' : '#1D7A4E'} />
                        <text x="120" y="342" textAnchor="middle" fontSize="20" fontWeight="760" fill="#FFFFFF" stroke="#14212B" strokeWidth="3" paintOrder="stroke">{Math.round(battery)}%</text>
                    </g>
                    <Label x={120} y={404} dark={dark}>{battery <= 22 && act.id === 'night' ? 'Battery at reserve' : act.id === 'day' ? 'Battery charging' : 'Battery'}</Label>

                    {/* Building: always lit */}
                    <g>
                        <ellipse cx="520" cy="340" rx="110" ry="70" fill="url(#dfglow)" opacity={0.25 + 0.75 * night} />
                        <path d="M456 316 L520 272 L584 316 Z" fill={dark ? '#3A5060' : '#7C8D92'} />
                        <rect x="466" y="314" width="108" height="72" fill={dark ? '#2E4352' : '#E8ECEB'} stroke={dark ? 'none' : '#B9C6C3'} />
                        {[[478, 328], [506, 328], [534, 328], [478, 354], [534, 354]].map(([x, y], i) => <rect key={i} x={x} y={y} width="22" height="18" rx="2" fill="#F2B33D" />)}
                        <rect x="508" y="352" width="22" height="34" fill="#F2B33D" />
                    </g>
                    <Label x={520} y={404} dark={dark}>Lights stay on</Label>
                </svg>
                <figcaption className="rd-dayflow-cap" aria-live="polite">
                    <span className="pill" style={{ background: houseColor }} />
                    <span><strong>{act.step}.</strong> {act.id === 'day' ? 'Your appliances run on sunshine.' : act.id === 'eve' ? 'Your appliances run on the battery.' : 'Your appliances run on the grid until sunrise.'}</span>
                </figcaption>
            </figure>
        </section>
    );
};

export default DayFlow;
