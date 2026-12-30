import React from 'react';
import { useTranslation } from 'react-i18next';

// Header for the customer screens. `dark` sits on the start screen's hero;
// `step` (1 appliances, 2 outages, 3 results) shows where the customer is.
const STEP_NAMES = ['Appliances', 'Outages & place', 'Your system'];

const RdHeader = ({ dark = false, step = 0, onHome, onHelp, onAbout, onStaff, right }) => {
    const { i18n } = useTranslation();
    const am = (i18n.language || 'en').startsWith('am');
    return (
        <header className={`rd-header${dark ? ' dark' : ''}`}>
            <div className="rd-wrap rd-header-in">
                <button className="rd-brand" onClick={onHome} aria-label="CRS backup power calculator, start again">
                    <span className="rd-brand-logo"><img src={dark ? '/images/crs-logo-white.svg' : '/images/crs-logo.svg'} alt="" width="83" height="30" /></span>
                    <span className="name">Backup power calculator</span>
                </button>
                {step > 0 ? (
                    <nav className="rd-steps" aria-label="Progress">
                        {STEP_NAMES.map((n, i) => {
                            const s = i + 1;
                            return <span key={n} className={s === step ? 'on' : s < step ? 'done' : ''} aria-current={s === step ? 'step' : undefined}>{s < step ? '✓ ' : `${s} `}{n}</span>;
                        })}
                    </nav>
                ) : null}
                {step > 0 && <span className="rd-steps-sm" aria-hidden="true">Step {step} of 3<strong>{STEP_NAMES[step - 1]}</strong></span>}
                <nav className="rd-nav" aria-label="Main">
                    {right}
                    {step === 0 && <button className="link hide-sm" onClick={onAbout}>About CRS</button>}
                    <button className="link" onClick={onHelp} aria-label="Help"><span className="hide-sm">Help</span><span className="show-sm rd-help-q" aria-hidden="true">?</span></button>
                    <button className="rd-lang" onClick={() => i18n.changeLanguage(am ? 'en' : 'am')} aria-label={am ? 'Switch to English' : 'ወደ አማርኛ ቀይር'}>
                        {am ? 'EN' : 'አማ'}
                    </button>
                    {step === 0 && <button className="link staff" onClick={onStaff}><span className="hide-sm">Staff sign in</span><span className="show-sm">Staff</span></button>}
                </nav>
            </div>
        </header>
    );
};

export default RdHeader;
