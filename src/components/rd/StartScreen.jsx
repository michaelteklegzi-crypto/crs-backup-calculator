import React, { useState } from 'react';
import { PRESETS } from '../../data/presets';
import StreetScene from './StreetScene';
import DayFlow from './DayFlow';

const DEFAULT_PRESET = { residential: '3-bedroom villa', sme: 'Small office' };
const OWN = '__own__';

const Chevron = () => (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#14212B" strokeWidth="2"><path d="m6 9 6 6 6-6" /></svg>
);

// First screen: what CRS does in one picture, then one question to get going.
const StartScreen = ({ userType, onStart, header }) => {
    const [kind, setKind] = useState(userType === 'sme' ? 'sme' : 'residential');
    const [choice, setChoice] = useState(DEFAULT_PRESET[userType === 'sme' ? 'sme' : 'residential']);

    const pickKind = (k) => { setKind(k); setChoice(DEFAULT_PRESET[k]); };
    const start = () => onStart(kind, choice === OWN ? null : PRESETS[kind].find(p => p.label === choice) || null);
    const scrollToStart = () => {
        document.getElementById('rd-start')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => document.getElementById('rd-ptype')?.focus({ preventScroll: true }), 400);
    };

    return (
        <>
            <div className="rd-hero">
                {header}
                <section className="rd-wrap rd-hero-grid">
                    <div>
                        <h1 className="wide">Keep the power on when the grid goes off.</h1>
                        <p className="sub">Size a solar and battery system for your home or business in about two minutes. See the price, and what you save against a diesel generator.</p>
                        <div className="ctas">
                            <button className="rd-btn primary" onClick={scrollToStart}>Size my system</button>
                            <button className="rd-btn ghost-dark" onClick={() => document.getElementById('rd-how')?.scrollIntoView({ behavior: 'smooth' })}>How it works</button>
                        </div>
                        <p className="fine">Free. No sign-up. Your answers stay on this device.</p>
                    </div>
                    <StreetScene />
                </section>
            </div>

            <section id="rd-start" className="rd-startbar" aria-labelledby="rd-start-title">
                <h2 id="rd-start-title" className="wide" style={{ fontSize: 24, fontWeight: 720, marginBottom: 18 }}>What are we powering?</h2>
                <div className="rd-startbar-grid">
                    <div>
                        <span className="rd-label" id="rd-kind-label">Building</span>
                        <div className="rd-seg" role="radiogroup" aria-labelledby="rd-kind-label">
                            {[['residential', 'A home'], ['sme', 'A business']].map(([k, label]) => (
                                <button key={k} role="radio" aria-checked={kind === k} onClick={() => pickKind(k)}>{label}</button>
                            ))}
                        </div>
                    </div>
                    <div>
                        <label className="rd-label" htmlFor="rd-ptype">{kind === 'sme' ? 'Type of business' : 'Type of home'}</label>
                        <div className="rd-select-wrap">
                            <select id="rd-ptype" className="rd-select" value={choice} onChange={e => setChoice(e.target.value)}>
                                {PRESETS[kind].map(p => <option key={p.label} value={p.label}>{p.label}</option>)}
                                <option value={OWN}>{kind === 'sme' ? 'Not listed: I\u2019ll add my appliances' : 'I\u2019ll add my appliances'}</option>
                            </select>
                            <Chevron />
                        </div>
                    </div>
                    <button className="rd-btn primary" onClick={start} style={{ whiteSpace: 'nowrap' }}>
                        Start with these appliances
                        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                    </button>
                </div>
                <p className="muted small" style={{ marginTop: 12 }}>
                    {choice === OWN ? 'You start with a short typical list and add what you have.' : 'Fills in typical appliances for that building. You can change everything next.'}
                </p>
            </section>

            <DayFlow buildingWord={kind === 'sme' ? 'business' : 'home'} />

            <section className="rd-why" aria-label="How it works">
                <div>
                    <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#B87800" strokeWidth="1.8"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
                    <h3 className="wide">Sized for your town&rsquo;s sun</h3>
                    <p>Solar is sized from NASA satellite data for your exact location, month by month.</p>
                </div>
                <div>
                    <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#1D7A4E" strokeWidth="1.8"><path d="M3 17l6-6 4 4 8-8" /><path d="M14 7h7v7" /></svg>
                    <h3 className="wide">Priced today</h3>
                    <p>Quotes follow the bank&rsquo;s exchange rate, with installation included.</p>
                </div>
                <div>
                    <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#14212B" strokeWidth="1.8"><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></svg>
                    <h3 className="wide">A proposal to share</h3>
                    <p>Download a PDF with the design, the price and the savings, or the technical part only.</p>
                </div>
            </section>
        </>
    );
};

export default StartScreen;
