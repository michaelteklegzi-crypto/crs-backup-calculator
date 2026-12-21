import React, { useEffect, useRef, useState } from 'react';

// A street at 17:58. At 18:00 the grid fails: the neighbours go dark, the house
// with solar panels and a CRS battery stays lit. A small timer switches the scene
// between "on", a short "flicker" and "off"; CSS transitions (redesign.css) do the
// fades, which behave the same in Safari, Chrome and Firefox. With reduced motion
// the flicker is skipped and the fades are slow. The timer pauses off-screen.

const windows = (x0, y0, cols, rows, w, h, gx, gy, cls, stagger = true) => {
    const out = [];
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const style = stagger ? { transitionDelay: `${(((r * 7 + c * 3) % 5) * 0.04).toFixed(2)}s` } : undefined;
            out.push(<rect key={`${x0}-${r}-${c}`} className={cls} x={x0 + c * (w + gx)} y={y0 + r * (h + gy)} width={w} height={h} rx="1.5" style={style} />);
        }
    }
    return out;
};

const PANEL_ANGLE = (Math.atan2(60, 87) * 180) / Math.PI;

const PHASES = [['on', 3800], ['flicker', 160], ['on2', 120], ['off', 5200]];

const StreetScene = () => {
    const [phase, setPhase] = useState('on');
    const ref = useRef(null);

    useEffect(() => {
        const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const steps = calm ? [['on', 4000], ['off', 5000]] : PHASES;
        let i = 0, timer = null, visible = true;
        const tick = () => {
            i = (i + 1) % steps.length;
            setPhase(steps[i][0]);
            timer = setTimeout(tick, steps[i][1]);
        };
        const start = () => { if (!timer) timer = setTimeout(tick, steps[i][1]); };
        const stop = () => { clearTimeout(timer); timer = null; };
        start();
        const io = 'IntersectionObserver' in window ? new IntersectionObserver(([e]) => {
            visible = e.isIntersecting;
            if (visible && !document.hidden) start(); else stop();
        }) : null;
        if (io && ref.current) io.observe(ref.current);
        const onVis = () => (document.hidden || !visible ? stop() : start());
        document.addEventListener('visibilitychange', onVis);
        return () => { stop(); io?.disconnect(); document.removeEventListener('visibilitychange', onVis); };
    }, []);

    const cls = phase === 'off' ? ' is-off' : phase === 'flicker' ? ' is-flicker' : '';
    return (
    <figure ref={ref} className={`rd-scene${cls}`}>
        <svg viewBox="0 0 560 420" preserveAspectRatio="xMidYMax slice" role="img"
            aria-label="A street at six in the evening. The grid goes off and the neighbouring buildings go dark. The house with solar panels and a battery stays lit.">
            <defs>
                <linearGradient id="rdsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0F1A22" /><stop offset="1" stopColor="#1E3240" /></linearGradient>
                <radialGradient id="rdglow" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#F2B33D" stopOpacity=".45" /><stop offset="1" stopColor="#F2B33D" stopOpacity="0" /></radialGradient>
                <radialGradient id="rdlamp" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#FFE3A3" stopOpacity=".55" /><stop offset="1" stopColor="#FFE3A3" stopOpacity="0" /></radialGradient>
            </defs>
            <rect width="560" height="420" fill="url(#rdsky)" />
            <path d="M0 300 C90 262 160 282 240 266 S400 246 470 270 S540 280 560 268 V420 H0Z" fill="#1A2B37" />
            <rect x="28" y="150" width="120" height="226" fill="#253846" />
            {windows(44, 168, 4, 8, 16, 14, 10, 12, 'wn')}
            <rect x="152" y="292" width="64" height="84" fill="#22343F" /><rect x="152" y="286" width="64" height="8" fill="#2C404D" />
            {windows(162, 306, 2, 1, 18, 30, 8, 0, 'wn')}
            <ellipse cx="300" cy="300" rx="120" ry="90" fill="url(#rdglow)" className="hglow" />
            <rect x="230" y="248" width="150" height="128" fill="#2E4352" />
            <path d="M218 252 L305 192 L392 252 Z" fill="#3A5060" />
            {[0, 1, 2].map(i => (
                <g key={i} transform={`translate(${314 + i * 24} ${198 + i * 16.6}) rotate(${PANEL_ANGLE.toFixed(1)})`}>
                    <rect x="0" y="-9" width="22" height="9" rx="1" fill="#1B3A5C" stroke="#F2B33D" strokeWidth="1" />
                    <path d="M7.3 -9 V0 M14.6 -9 V0" stroke="#3D6D9A" strokeWidth=".8" />
                </g>
            ))}
            {windows(246, 268, 3, 2, 30, 26, 14, 16, 'wh', false)}
            <rect x="291" y="330" width="28" height="46" className="wh" />
            <rect x="388" y="322" width="26" height="54" rx="4" fill="#E8ECEB" /><rect x="392" y="328" width="18" height="3" rx="1.5" fill="#B9C6C3" />
            <circle cx="401" cy="342" r="3" className="led" />
            <circle cx="401" cy="342" r="9" className="ledring" fill="none" stroke="#3FBF7F" strokeWidth="1.5" />
            <rect x="430" y="176" width="104" height="200" fill="#253846" />
            {windows(444, 194, 3, 7, 18, 14, 12, 12, 'wn')}
            <rect x="214" y="200" width="3" height="176" fill="#3E4F55" /><rect x="204" y="206" width="23" height="3" fill="#3E4F55" />
            <path d="M0 214 Q110 236 206 207 M227 207 Q330 240 430 214 M430 214 Q490 200 560 212" strokeWidth="1.2" fill="none" className="wire" />
            <rect x="424" y="300" width="3" height="76" fill="#3E4F55" /><path d="M425 300 q0 -10 14 -10" stroke="#3E4F55" strokeWidth="3" fill="none" />
            <g className="lamp"><circle cx="440" cy="292" r="26" fill="url(#rdlamp)" /><circle cx="440" cy="292" r="3.5" fill="#FFE3A3" /></g>
            <rect x="0" y="376" width="560" height="44" fill="#121E26" /><rect x="0" y="376" width="560" height="2" fill="#2C404D" />
        </svg>
        <div aria-hidden="true">
            <div className="chip chipA"><i /><strong className="wide">17:58</strong> Grid on</div>
            <div className="chip b chipB"><i /><strong className="wide">18:00</strong> Grid off. <span className="long">The battery took over.</span><span className="short">Battery on.</span></div>
        </div>
    </figure>
    );
};

export default StreetScene;
