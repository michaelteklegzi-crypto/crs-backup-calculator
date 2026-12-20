import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Settings, Zap, CheckCircle, AlertTriangle, Info, ArrowLeft, HelpCircle, Home, FileText, X } from 'lucide-react';
import Calculator from './components/Calculator';
import GuidedCalculator from './components/GuidedCalculator';
import Results from './components/Results'; // Keeping fallback just in case
import PremiumResults from './components/PremiumResults';
// Staff-only code (admin, field audits, PDF reports) loads only when a staff member opens it
const AdminPanel = React.lazy(() => import('./components/AdminPanel'));
import AdvisoryModal from './components/AdvisoryModal';
import SiteVisitForm from './components/SiteVisitForm';
import EnergyFlow from './components/EnergyFlow';
import LoanCalculator from './components/LoanCalculator';
import LanguageSwitcher from './components/LanguageSwitcher';
import { calculateSystemSize, calculateFinancials, calculateHourlyEnergy, checkOptimality, DEFAULT_CONSTANTS, migrateSettings, currencyForSite, localizeConstants } from './utils/logic';
import { supabase } from './utils/supabaseClient';

// Simple Error Boundary Component
class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error) {
        return { hasError: true, error };
    }

    componentDidCatch(error, errorInfo) {
        console.error("Uncaught error:", error, errorInfo);
    }

    render() {
        if (this.state.hasError) {
            return (
                <div style={{ padding: '2rem', textAlign: 'center', color: '#ef4444' }}>
                    <h2>Something went wrong.</h2>
                    <details style={{ whiteSpace: 'pre-wrap', marginTop: '1rem', color: '#94a3b8' }}>
                        {this.state.error && this.state.error.toString()}
                    </details>
                    <button
                        onClick={() => window.location.reload()}
                        style={{ marginTop: '1rem', padding: '0.5rem 1rem', background: '#334155', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
                    >
                        Reload Application
                    </button>
                </div>
            );
        }
        return this.props.children;
    }
}

// The customer's last design is kept in this browser so they can come back to it
const DESIGN_KEY = 'crs_last_design';
const loadSavedDesign = () => {
    try { return JSON.parse(localStorage.getItem(DESIGN_KEY) || 'null'); } catch (e) { return null; }
};
const STEP_HASH = { 0: '', 1: '#/design', 3: '#/results' };
const stepFromHash = () => (window.location.hash === '#/results' ? 3 : window.location.hash === '#/design' ? 1 : 0);

function App() {
    const savedDesign = React.useRef(loadSavedDesign()).current;
    const { t, i18n } = useTranslation();
    const [step, setStepState] = useState(0); // 0: Home, 1: Input, 3: Results
    const [userType, setUserType] = useState(savedDesign?.userType || 'residential'); // 'residential' | 'sme'
    // Pricing & engineering settings are shared by everyone and stored in Supabase
    // (table app_settings, row id 'constants'). Defaults fill any missing keys.
    const [constants, setConstants] = useState(DEFAULT_CONSTANTS);

    useEffect(() => {
        // Older versions kept admin edits only in that admin's browser (localStorage).
        // Use them here until shared settings exist, so the admin can save them for everyone.
        let legacy = null;
        try { legacy = JSON.parse(localStorage.getItem('crs_constants') || 'null'); } catch (e) { legacy = null; }

        const loadSettings = async () => {
            const { data, error } = await supabase.from('app_settings').select('value').eq('id', 'constants').maybeSingle();
            if (!error && data?.value) {
                setConstants({ ...DEFAULT_CONSTANTS, ...migrateSettings(data.value) });
                return;
            }
            if (error) console.warn('Could not load shared settings:', error.message);
            if (legacy) setConstants({ ...DEFAULT_CONSTANTS, ...migrateSettings(legacy) });
        };
        loadSettings();
    }, []);

    // Called by the Admin panel. Saves for everyone, then updates this session.
    const handleUpdateConstants = async (newConstants) => {
        const merged = { ...DEFAULT_CONSTANTS, ...newConstants };
        const { error } = await supabase.from('app_settings').upsert({
            id: 'constants',
            value: merged,
            updated_at: new Date().toISOString(),
            updated_by: currentUser?.contact || null
        });
        if (error) {
            alert('Settings were NOT saved for other users: ' + error.message);
            return false;
        }
        setConstants(merged);
        try { localStorage.removeItem('crs_constants'); } catch (e) { /* ignore */ }
        return true;
    };

    const [appliances, setAppliances] = useState(Array.isArray(savedDesign?.appliances) ? savedDesign.appliances : []);
    // Home or business type the customer chose or typed (e.g. "3-bedroom villa", "bakery"); shown to staff and on the report.
    const [propertyType, setPropertyType] = useState(savedDesign?.propertyType || '');
    const keepSavedAppliances = React.useRef(Array.isArray(savedDesign?.appliances) && savedDesign.appliances.length > 0);
    const [outageHours, setOutageHours] = useState(savedDesign?.outageHours ?? 4);
    const [phase, setPhase] = useState(savedDesign?.phase || 'unknown'); // '1-phase' | '3-phase' | 'unknown'
    const [systemType, setSystemType] = useState(savedDesign?.systemType || 'solar'); // 'solar' | 'battery_only'
    const [outageDaysPerWeek, setOutageDaysPerWeek] = useState(savedDesign?.outageDaysPerWeek ?? 7);
    const [outageStartHour, setOutageStartHour] = useState(savedDesign?.outageStartHour ?? 18);
    const [measuredPeakW, setMeasuredPeakW] = useState(null); // from a field audit
    // Outage days/start time are optional: many places have no regular pattern
    const [outagePatternKnown, setOutagePatternKnown] = useState(!!savedDesign?.outagePatternKnown);
    // Outside Ethiopia: local running costs in USD (blank = typical values from settings)
    const [localPrices, setLocalPrices] = useState(savedDesign?.localPrices || { fuelUsd: '', gridUsd: '' });
    const [etbPerUsd, setEtbPerUsd] = useState(null); // live CBE selling rate

    useEffect(() => {
        // Live Commercial Bank of Ethiopia rate for USD quotes; settings value is the fallback
        fetch('/api/exchange-rate').then(r => (r.ok ? r.json() : null)).then(d => {
            if (d && Number(d.rate_sell) > 0) setEtbPerUsd(Number(d.rate_sell));
        }).catch(() => { /* fallback to ETB_PER_USD */ });
    }, []);
    const [site, setSite] = useState(savedDesign?.site || null); // chosen installation site with its sun data
    const currency = currencyForSite(site); // ETB in Ethiopia (or no site), USD elsewhere
    const [results, setResults] = useState(null);
    const [warnings, setWarnings] = useState([]);

    // Auth & Data State
    const [currentLead, setCurrentLead] = useState(null);
    const [banks, setBanks] = useState([]);

    const [isAdminOpen, setIsAdminOpen] = useState(false);
    // const [showLeadCapture, setShowLeadCapture] = useState(false); // Removed legacy lead capture
    const [showSiteVisit, setShowSiteVisit] = useState(false);
    const [showLoanCalculator, setShowLoanCalculator] = useState(false);

    // New Modals
    const [showAdvisory, setShowAdvisory] = useState(false);
    const [advisoryMode, setAdvisoryMode] = useState('report'); // 'report' | 'consultation'
    const [showManual, setShowManual] = useState(false);
    const [showAbout, setShowAbout] = useState(false);

    // Initialize appliances based on type when type changes (but keep a restored design the first time)
    useEffect(() => {
        if (keepSavedAppliances.current) { keepSavedAppliances.current = false; return; }
        if (userType === 'residential') {
            setAppliances([
                { id: 1, name: 'LED Bulbs (Pack)', watts: 50, quantity: 1, hours: 4, dutyCycle: 1 },
                { id: 2, name: 'Refrigerator', watts: 150, quantity: 1, hours: 24, dutyCycle: 0.3 },
                { id: 3, name: 'WiFi Router', watts: 10, quantity: 1, hours: 24, dutyCycle: 1 },
                { id: 4, name: 'TV (LED)', watts: 80, quantity: 1, hours: 4, dutyCycle: 1 },
            ]);
        } else {
            setAppliances([
                { id: 1, name: 'Desktop Computer', watts: 200, quantity: 2, hours: 8, dutyCycle: 1 },
                { id: 2, name: 'Printer', watts: 300, quantity: 1, hours: 1, dutyCycle: 1 },
                { id: 3, name: 'WiFi Router', watts: 15, quantity: 1, hours: 24, dutyCycle: 1 },
                { id: 4, name: 'Office Lighting', watts: 100, quantity: 1, hours: 8, dutyCycle: 1 },
                { id: 5, name: 'Coffee Machine', watts: 1000, quantity: 1, hours: 0.5, dutyCycle: 1 },
            ]);
        }
    }, [userType]);

    // Remember the design in this browser
    useEffect(() => {
        try {
            localStorage.setItem(DESIGN_KEY, JSON.stringify({ userType, appliances, outageHours, outageDaysPerWeek, outageStartHour, outagePatternKnown, localPrices, phase, systemType, site, propertyType, savedAt: new Date().toISOString() }));
        } catch (e) { /* storage full or blocked: not critical */ }
    }, [userType, appliances, outageHours, outageDaysPerWeek, outageStartHour, outagePatternKnown, localPrices, phase, systemType, site, propertyType]);

    // Steps are mirrored in the address (#/design, #/results) so the browser Back button works
    const setStep = React.useCallback((next) => {
        setStepState(next);
        const hash = STEP_HASH[next] ?? '';
        if (window.location.hash !== hash) {
            window.history.pushState({ step: next }, '', hash || window.location.pathname + window.location.search);
        }
        window.scrollTo(0, 0);
    }, []);
    useEffect(() => {
        const onPop = () => setStepState(stepFromHash());
        window.addEventListener('popstate', onPop);
        // Opening a #/results link without results in memory: start at the design step
        if (window.location.hash) setStepState(stepFromHash() === 3 ? 1 : stepFromHash());
        return () => window.removeEventListener('popstate', onPop);
    }, []);

    // Fetch Banks & Appliances
    const [applianceCatalog, setApplianceCatalog] = useState([]);
    const [isLoadingCatalog, setIsLoadingCatalog] = useState(true);

    const fetchApplianceCatalog = async () => {
        setIsLoadingCatalog(true);
        const { data, error } = await supabase.from('appliances_catalog').select('*');
        if (data && !error) setApplianceCatalog(data);
        setIsLoadingCatalog(false);
    };

    useEffect(() => {
        const fetchBanks = async () => {
            const { data, error } = await supabase.from('banks').select('*').eq('active', true);
            if (data) setBanks(data);
        };
        fetchBanks();
        fetchApplianceCatalog();
    }, []);

    // Calculation Handler
    // Runs the engine. `override` lets the results page try another outage duration (packages).
    const handleCalculate = (override = {}) => {
        try {
            const hours = override.outageHours ?? outageHours;
            // Prices in the quote currency (ETB in Ethiopia, USD elsewhere)
            const priced = localizeConstants(constants, {
                currency, etbPerUsd: etbPerUsd || constants.ETB_PER_USD,
                fuelPriceUsd: Number(localPrices.fuelUsd) || null, gridPriceUsd: Number(localPrices.gridUsd) || null
            });
            const days = outagePatternKnown ? outageDaysPerWeek : 7;
            const options = { systemType, site: systemType === 'solar' ? site : null, measuredPeakW };
            const size = calculateSystemSize(appliances, hours, phase, priced, options);
            const money = calculateFinancials(size, { outageHoursPerDay: hours, outageDaysPerWeek: days, userType }, priced);
            const hourlyResult = calculateHourlyEnergy(size, size.totalDailyEnergyWh, userType, appliances, priced,
                outagePatternKnown ? { outageStartHour, outageHours: hours } : {});
            const optim = checkOptimality(size, hours, priced);
            if (hourlyResult.summary?.unservedWh > 0) {
                optim.unshift({ type: 'warning', message: `In the 24-hour check, about ${(hourlyResult.summary.unservedWh / 1000).toFixed(1)} kWh of load is not covered during the outage. Add a battery module or reduce outage loads.` });
            }
            if (override.outageHours !== undefined) setOutageHours(hours);

            const issuedAt = new Date();
            const validUntil = new Date(issuedAt.getTime() + (constants.QUOTE_VALID_DAYS || 14) * 86400000);
            setResults({
                systemSize: size,
                financials: money,
                comparisonData: money.comparisonData,
                hourlyData: hourlyResult.data,
                hourlyNote: hourlyResult.note,
                hourlySummary: hourlyResult.summary,
                currency,
                pricedConstants: priced,
                config: {
                    appliances: appliances.map(a => ({ name: a.name, watts: a.watts, hours: a.hours, quantity: a.quantity, dutyCycle: a.dutyCycle ?? 1, surgeFactor: a.surgeFactor, backup: a.backup })),
                    propertyType: propertyType || null,
                    outageHours: hours,
                    outageDaysPerWeek: days,
                    outageStartHour: outagePatternKnown ? outageStartHour : null,
                    outagePatternKnown,
                    localPrices: currency === 'USD' ? localPrices : null,
                    phase,
                    userType,
                    systemType,
                    site,
                    measuredPeakW
                },
                // Everything needed to reproduce this quote later, even if prices change
                quote: {
                    number: `CRS-${issuedAt.toISOString().slice(2, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
                    issuedAt: issuedAt.toISOString(),
                    validUntil: validUntil.toISOString(),
                    currency,
                    etbPerUsd: priced.CONVERSION_RATE_ETB_PER_USD || null,
                    settings: priced
                }
            });
            setWarnings(optim);
            setStep(3);
        } catch (err) {
            console.error("Calculation Error:", err);
            alert("An error occurred during calculation. Please check your appliance inputs and try again.");
        }
    };

    const handleOpenAdvisory = (mode) => {
        setAdvisoryMode(mode);
        setShowAdvisory(true);
    };

    const saveProposal = async (leadId, resultData) => {
        if (!leadId || !resultData) return;
        try {
            const { error } = await supabase
                .from('proposals')
                .insert([{
                    lead_id: leadId,
                    system_size_pv_kw: resultData.systemSize.recommended.pvKw,
                    system_size_battery_kwh: resultData.systemSize.recommended.batteryKwh,
                    system_size_inverter_kw: resultData.systemSize.recommended.inverterKw,
                    total_capex: resultData.financials.capexSolar,
                    analysis_json: resultData,
                    created_at: new Date().toISOString()
                }]);

            if (error) console.error("Error saving proposal:", error);
        } catch (err) {
            console.error("Proposal Save Exception:", err);
        }
    };

    const handleUnlock = (leadData) => {
        // Legacy handler kept for compatibility if needed, but primary flow is now AdvisoryModal
        console.log("Lead Captured (Legacy):", leadData);
        setCurrentLead(leadData);
        // setShowLeadCapture(false);
    };

    const handleGetProposal = () => {
        // Legacy handler
        setShowSiteVisit(true);
    };

    const handleSiteVisitSubmit = (formData) => {
        console.log("Site Visit Request:", formData);
        setShowSiteVisit(false);
        setTimeout(() => {
            // success action
        }, 100);
    };

    const [showAdminLogin, setShowAdminLogin] = useState(false);
    const [loginEmail, setLoginEmail] = useState('');
    const [loginPassword, setLoginPassword] = useState('');
    const [loginError, setLoginError] = useState('');
    const [isLoggingIn, setIsLoggingIn] = useState(false);
    // 'signin' | 'forgot' (request a reset email) | 'reset' (choose a new password from the email link)
    const [loginMode, setLoginMode] = useState('signin');
    const [loginNotice, setLoginNotice] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [resetCode, setResetCode] = useState('');
    const [requestName, setRequestName] = useState('');

    const staffApi = async (payload) => {
        const res = await fetch('/api/staff', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Something went wrong. Try again in a minute.');
        return body;
    };
    const goLoginMode = (mode) => {
        setLoginMode(mode); setLoginError(''); setLoginNotice('');
        setNewPassword(''); setConfirmPassword(''); setResetCode('');
    };
    const passwordProblem = () =>
        newPassword.length < 8 ? 'Use at least 8 characters.'
        : newPassword !== confirmPassword ? 'The two passwords don\u2019t match.'
        : '';

    const [userRole, setUserRole] = useState(null); // 'admin' | 'field'
    const [currentUser, setCurrentUser] = useState(null);

    // Staff access uses Supabase Auth. The role ('admin' | 'field') is set by an
    // admin in each user's app_metadata (see supabase/migrations/20261207_secure_rls.sql),
    // and the same role is enforced by the database's row-level security.
    const applySession = (session) => {
        const user = session?.user;
        const role = String(user?.app_metadata?.role ?? '').trim().toLowerCase();
        if (user && (role === 'admin' || role === 'field')) {
            setUserRole(role);
            setCurrentUser({
                name: user.user_metadata?.full_name || user.email,
                contact: user.email,
                id: user.id
            });
            return role;
        }
        setUserRole(null);
        setCurrentUser(null);
        return null;
    };

    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => applySession(data?.session));
        const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
            if (event === 'PASSWORD_RECOVERY') {
                // Opened from a password reset email: ask for the new password first.
                setLoginMode('reset');
                setLoginError('');
                setLoginNotice('');
                setShowAdminLogin(true);
                return;
            }
            if (!applySession(session)) setIsAdminOpen(false);
        });
        return () => listener?.subscription?.unsubscribe();
    }, []);

    const handleAdminClick = () => {
        if (userRole) {
            setIsAdminOpen(true);
            return;
        }
        setLoginError('');
        setLoginNotice('');
        setLoginMode('signin');
        setShowAdminLogin(true);
    };

    const handleResetRequest = async (e) => {
        e.preventDefault();
        setLoginError('');
        setIsLoggingIn(true);
        try {
            const r = await staffApi({ action: 'request-reset', email: loginEmail.trim(), redirectTo: window.location.origin + window.location.pathname });
            if (r.kind === 'link') {
                goLoginMode('signin');
                setLoginNotice('A password reset link has been sent to your email.');
            } else {
                goLoginMode('code');
            }
        } catch (err) {
            setLoginError(err.message);
        } finally {
            setIsLoggingIn(false);
        }
    };

    const handleCodeSubmit = async (e) => {
        e.preventDefault();
        setLoginError('');
        const problem = passwordProblem();
        if (problem) { setLoginError(problem); return; }
        setIsLoggingIn(true);
        try {
            await staffApi({ action: 'complete-reset', email: loginEmail.trim(), code: resetCode, password: newPassword });
            goLoginMode('signin');
            setLoginPassword('');
            setLoginNotice('Password changed. Sign in with your new password.');
        } catch (err) {
            setLoginError(err.message);
        } finally {
            setIsLoggingIn(false);
        }
    };

    const handleAccessRequest = async (e) => {
        e.preventDefault();
        setLoginError('');
        const problem = passwordProblem();
        if (problem) { setLoginError(problem); return; }
        setIsLoggingIn(true);
        try {
            await staffApi({ action: 'request-access', name: requestName, email: loginEmail.trim(), password: newPassword });
            goLoginMode('activate');
        } catch (err) {
            setLoginError(err.message);
        } finally {
            setIsLoggingIn(false);
        }
    };

    const handleActivate = async (e) => {
        e.preventDefault();
        setLoginError('');
        setIsLoggingIn(true);
        try {
            await staffApi({ action: 'activate', email: loginEmail.trim(), code: resetCode });
            goLoginMode('signin');
            setLoginNotice('Account activated. Sign in with your email and password.');
        } catch (err) {
            setLoginError(err.message);
        } finally {
            setIsLoggingIn(false);
        }
    };

    const handleResendActivation = async () => {
        setLoginError(''); setLoginNotice('');
        if (!loginEmail.trim()) { setLoginError('Enter your email first.'); return; }
        try {
            await staffApi({ action: 'resend-activation', email: loginEmail.trim() });
            setLoginNotice('A new code has been sent to the admin. Codes from before no longer work.');
        } catch (err) {
            setLoginError(err.message);
        }
    };

    const handleNewPasswordSubmit = async (e) => {
        e.preventDefault();
        setLoginError('');
        const problem = passwordProblem();
        if (problem) { setLoginError(problem); return; }
        setIsLoggingIn(true);
        try {
            const { data, error } = await supabase.auth.updateUser({ password: newPassword });
            if (error) {
                setLoginError(/expired|invalid|session/i.test(error.message)
                    ? 'This reset link has expired. Request a new one from Forgot password.'
                    : error.message);
                return;
            }
            setNewPassword('');
            setConfirmPassword('');
            const { data: sessionData } = await supabase.auth.getSession();
            const role = applySession(sessionData?.session ?? (data?.user ? { user: data.user } : null));
            if (window.location.hash.includes('type=recovery')) {
                window.history.replaceState(null, '', window.location.pathname + window.location.search);
            }
            if (!role) {
                await supabase.auth.signOut();
                setLoginMode('signin');
                setLoginNotice('Password changed. This account has no staff role yet, so ask an admin to assign one.');
                return;
            }
            setShowAdminLogin(false);
            setLoginMode('signin');
            setIsAdminOpen(true);
        } finally {
            setIsLoggingIn(false);
        }
    };

    const handleAdminLoginSubmit = async (e) => {
        e.preventDefault();
        setLoginError('');
        setIsLoggingIn(true);
        try {
            const { data, error } = await supabase.auth.signInWithPassword({
                email: loginEmail.trim(),
                password: loginPassword
            });
            if (error) {
                const msg = String(error.message || '').toLowerCase();
                setLoginError(
                    msg.includes('not confirmed') ? 'This email hasn\u2019t been confirmed yet. Open the confirmation email, or ask an admin to confirm the account in Supabase.'
                    : msg.includes('rate') || error.status === 429 ? 'Too many sign-in attempts. Wait a few minutes and try again.'
                    : msg.includes('banned') ? 'This account has been disabled. Ask an admin to re-enable it.'
                    : 'Incorrect email or password. Use Forgot password? to set a new one.'
                );
                return;
            }
            const role = applySession(data.session);
            if (!role) {
                await supabase.auth.signOut();
                setLoginError('This account isn\u2019t active yet. Ask the admin for your activation code, then use \u201cHave an activation code?\u201d below.');
                return;
            }
            setShowAdminLogin(false);
            setIsAdminOpen(true);
            setLoginPassword('');
        } finally {
            setIsLoggingIn(false);
        }
    };

    const handleSignOut = async () => {
        await supabase.auth.signOut();
        setIsAdminOpen(false);
        setUserRole(null);
        setCurrentUser(null);
    };
    
    // A field audit pre-fills the calculator: audited equipment becomes the load list,
    // the measured peak is enforced, and the audit's backup hours and phase are used.
    const handlePushToCalculator = (data) => {
        const equipment = (data.equipment || []).filter(eq => Number(eq.power_watts) > 0 && Number(eq.quantity) > 0);
        if (equipment.length > 0) {
            setAppliances(equipment.map((eq, i) => ({
                id: Date.now() + i,
                name: eq.equipment_type || eq.category || `Audited load ${i + 1}`,
                watts: Number(eq.power_watts),
                quantity: Number(eq.quantity),
                hours: Number(eq.operating_hours) || 8,
                dutyCycle: 1,
                isCustom: true
            })));
        }
        if (data.backupHours) setOutageHours(Number(data.backupHours));
        if (data.phaseType) setPhase(/three/i.test(data.phaseType) ? '3-phase' : '1-phase');
        setMeasuredPeakW(data.peakKw > 0 ? Math.round(data.peakKw * 1000) : null);
        setIsAdminOpen(false);
        setStep(1);
    };


    // Font fix for Amharic
    const isAmharic = i18n.language === 'am';
    const contentStyle = isAmharic ? { fontFamily: '"Noto Sans Ethiopic", sans-serif', lineHeight: 1.6 } : {};

    return (
        <div className="app-wrapper" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', ...contentStyle }}>
            <ErrorBoundary>
                {/* Header */}
                <header style={{
                    position: 'sticky', top: 0, zIndex: 100,
                    background: 'var(--color-surface-glass-heavy)',
                    backdropFilter: 'blur(16px)',
                    WebkitBackdropFilter: 'blur(16px)',
                    borderBottom: '1px solid var(--color-border-glass)'
                }}>
                    <div className="container header-bar" style={{ minHeight: '90px', padding: '1rem 2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                        <div
                            onClick={() => setStep(0)}
                            style={{ display: 'flex', alignItems: 'center', gap: '1rem', cursor: 'pointer' }}
                        >
                            <img
                                src="/images/crs_logo.png"
                                className="header-logo"
                                alt="CRS Logo"
                                style={{
                                    height: '80px',
                                    width: 'auto',
                                    objectFit: 'contain',
                                    filter: 'drop-shadow(0 0 10px rgba(255,255,255,0.1))'
                                }}
                            />
                            <span style={{ fontSize: '1.5rem', fontWeight: 800, color: 'white', letterSpacing: '1px' }}>CRS</span>
                        </div>

                        <div className="header-nav" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                            {/* Language Switcher */}
                            <LanguageSwitcher />

                            <button
                                onClick={() => setStep(0)}
                                className="btn-icon-only"
                                title={t('common.home')}
                                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 1rem', width: 'auto' }}
                            >
                                <Home size={20} /> <span className="hide-mobile">{t('common.home')}</span>
                            </button>
                            <button
                                onClick={() => setShowManual(true)}
                                className="btn-icon-only"
                                title={t('common.help')}
                                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 1rem', width: 'auto' }}
                            >
                                <HelpCircle size={20} /> <span className="hide-mobile">{t('common.help')}</span>
                            </button>
                            <button
                                onClick={() => setShowAbout(true)}
                                className="btn-icon-only"
                                title={t('common.about')}
                                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 1rem', width: 'auto' }}
                            >
                                <Info size={20} /> <span className="hide-mobile">{t('common.about')}</span>
                            </button>

                            <div style={{ width: '1px', height: '20px', background: 'rgba(255,255,255,0.2)', margin: '0 0.5rem' }}></div>

                            <button
                                onClick={handleAdminClick}
                                className="btn-icon-only"
                                title={t('common.admin')}
                            >
                                <Settings size={20} />
                            </button>
                        </div>
                    </div>
                </header>

                {/* Main Content Area */}
                <main className="container" style={{ flex: 1, paddingBottom: '4rem', paddingTop: '2rem', position: 'relative' }}>

                    {/* STEP 0: LANDING / SELECTION */}
                    {step === 0 && (
                        <div className="animate-fade-in" style={{ maxWidth: '1000px', margin: '0 auto', textAlign: 'center', paddingTop: '2rem' }}>
                            {/* Hero Section */}
                            <div style={{ marginBottom: '4rem' }}>
                                <img
                                    src="/images/crs_logo.png"
                                    alt="CRS Logo"
                                    style={{
                                        height: '120px',
                                        width: 'auto',
                                        marginBottom: '1rem',
                                        filter: 'drop-shadow(0 0 20px rgba(220, 38, 38, 0.2))'
                                    }}
                                />
                                <div style={{ fontSize: '1.5rem', fontWeight: 700, letterSpacing: '2px', color: '#94a3b8', marginBottom: '1.5rem' }}>{t('home.subtitle')}</div>
                                <h1 style={{
                                    fontSize: '3.5rem',
                                    fontWeight: 800,
                                    marginBottom: '1rem',
                                    background: 'linear-gradient(135deg, white 0%, #cbd5e1 100%)',
                                    WebkitBackgroundClip: 'text',
                                    WebkitTextFillColor: 'transparent',
                                    textShadow: '0 0 30px rgba(255,255,255,0.1)'
                                }}>
                                    {t('home.title')}
                                </h1>
                                <p style={{ fontSize: '1.25rem', color: '#94a3b8', maxWidth: '700px', margin: '0 auto', lineHeight: '1.6' }}>
                                    {t('home.description')}
                                </p>
                            </div>

                            {/* Infographic Grid */}
                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                                gap: '2rem',
                                marginBottom: '4rem'
                            }}>
                                {/* Card 1: The Problem */}
                                <div className="card" style={{
                                    background: 'linear-gradient(180deg, rgba(239, 68, 68, 0.05) 0%, rgba(15, 23, 42, 0.4) 100%)',
                                    border: '1px solid rgba(239, 68, 68, 0.2)',
                                    textAlign: 'left'
                                }}>
                                    <div style={{
                                        background: 'rgba(239, 68, 68, 0.1)',
                                        width: '50px', height: '50px',
                                        borderRadius: '12px',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        marginBottom: '1rem',
                                        color: '#ef4444'
                                    }}>
                                        <AlertTriangle size={24} />
                                    </div>
                                    <h3 style={{ fontSize: '1.25rem', color: 'white', marginBottom: '0.5rem' }}>{t('home.feature_1_title')}</h3>
                                    <p style={{ color: '#94a3b8', fontSize: '0.95rem', lineHeight: '1.5' }}>
                                        {t('home.feature_1_desc')}
                                    </p>
                                </div>

                                {/* Card 2: The Solution */}
                                <div className="card" style={{
                                    background: 'linear-gradient(180deg, rgba(34, 197, 94, 0.05) 0%, rgba(15, 23, 42, 0.4) 100%)',
                                    border: '1px solid rgba(34, 197, 94, 0.2)',
                                    textAlign: 'left'
                                }}>
                                    <div style={{
                                        background: 'rgba(34, 197, 94, 0.1)',
                                        width: '50px', height: '50px',
                                        borderRadius: '12px',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        marginBottom: '1rem',
                                        color: '#22c55e'
                                    }}>
                                        <Settings size={24} />
                                    </div>
                                    <h3 style={{ fontSize: '1.25rem', color: 'white', marginBottom: '0.5rem' }}>{t('home.feature_2_title')}</h3>
                                    <p style={{ color: '#94a3b8', fontSize: '0.95rem', lineHeight: '1.5' }}>
                                        {t('home.feature_2_desc')}
                                    </p>
                                </div>

                                {/* Card 3: The Benefit */}
                                <div className="card" style={{
                                    background: 'linear-gradient(180deg, rgba(59, 130, 246, 0.05) 0%, rgba(15, 23, 42, 0.4) 100%)',
                                    border: '1px solid rgba(59, 130, 246, 0.2)',
                                    textAlign: 'left'
                                }}>
                                    <div style={{
                                        background: 'rgba(59, 130, 246, 0.1)',
                                        width: '50px', height: '50px',
                                        borderRadius: '12px',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        marginBottom: '1rem',
                                        color: '#3b82f6'
                                    }}>
                                        <Zap size={24} />
                                    </div>
                                    <h3 style={{ fontSize: '1.25rem', color: 'white', marginBottom: '0.5rem' }}>{t('home.feature_3_title')}</h3>
                                    <p style={{ color: '#94a3b8', fontSize: '0.95rem', lineHeight: '1.5' }}>
                                        {t('home.feature_3_desc')}
                                    </p>
                                </div>
                            </div>

                            <p style={{ fontSize: '1.1rem', color: '#cbd5e1', marginBottom: '2rem', fontWeight: 500 }}>
                                {t('home.cta')}
                            </p>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem', maxWidth: '700px', margin: '0 auto' }}>
                                {/* Residential Card */}
                                <button
                                    onClick={() => { setUserType('residential'); setStep(1); }}
                                    className="card"
                                    style={{
                                        textAlign: 'left', cursor: 'pointer', transition: 'all 0.3s',
                                        border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.05)'
                                    }}
                                    onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-5px)'; e.currentTarget.style.borderColor = 'var(--color-primary)'; }}
                                    onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'; }}
                                >
                                    <div style={{ width: '50px', height: '50px', background: 'var(--color-primary)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem' }}>
                                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg>
                                    </div>
                                    <h3 style={{ fontSize: '1.25rem', marginBottom: '0.5rem', color: 'white' }}>{t('user_type.residential_title')}</h3>
                                    <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>
                                        {t('user_type.residential_desc')}
                                    </p>
                                </button>

                                {/* SME Card */}
                                <button
                                    onClick={() => { setUserType('sme'); setStep(1); }}
                                    className="card"
                                    style={{
                                        textAlign: 'left', cursor: 'pointer', transition: 'all 0.3s',
                                        border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.05)'
                                    }}
                                    onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-5px)'; e.currentTarget.style.borderColor = 'var(--color-secondary)'; }}
                                    onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'; }}
                                >
                                    <div style={{ width: '50px', height: '50px', background: 'var(--color-secondary)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem' }}>
                                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="16" height="20" x="4" y="2" rx="2" ry="2" /><path d="M9 22v-4h6v4" /><path d="M8 6h.01" /><path d="M16 6h.01" /><path d="M12 6h.01" /><path d="M12 10h.01" /><path d="M12 14h.01" /><path d="M16 10h.01" /><path d="M16 14h.01" /><path d="M8 10h.01" /><path d="M8 14h.01" /></svg>
                                    </div>
                                    <h3 style={{ fontSize: '1.25rem', marginBottom: '0.5rem', color: 'white' }}>{t('user_type.sme_title')}</h3>
                                    <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>
                                        {t('user_type.sme_desc')}
                                    </p>
                                </button>
                            </div>
                        </div>
                    )}

                    {/* STEP 1: CALCULATOR */}
                    {(step === 1 || (step === 3 && !results)) && (
                        <div style={{ width: '100%' }}>
                            <GuidedCalculator
                                userType={userType}
                                setPropertyType={setPropertyType}
                                appliances={appliances}
                                setAppliances={setAppliances}
                                outageHours={outageHours}
                                setOutageHours={setOutageHours}
                                phase={phase}
                                setPhase={setPhase}
                                systemType={systemType}
                                setSystemType={setSystemType}
                                outageDaysPerWeek={outageDaysPerWeek}
                                setOutageDaysPerWeek={setOutageDaysPerWeek}
                                outageStartHour={outageStartHour}
                                setOutageStartHour={setOutageStartHour}
                                outagePatternKnown={outagePatternKnown}
                                setOutagePatternKnown={setOutagePatternKnown}
                                currency={currency}
                                localPrices={localPrices}
                                setLocalPrices={setLocalPrices}
                                intlDefaults={{ fuel: constants.INTL_FUEL_PRICE_USD_PER_LITER, grid: constants.INTL_GRID_PRICE_USD_PER_KWH }}
                                site={site}
                                setSite={setSite}
                                defaultPsh={constants.PEAK_SUN_HOURS}
                                applianceCatalog={applianceCatalog}
                                isLoadingCatalog={isLoadingCatalog}
                                onCalculate={() => handleCalculate()}
                                onBack={() => setStep(0)}
                            />
                        </div>
                    )}

                    {/* STEP 3: RESULTS DASHBOARD */}
                    {step === 3 && results && (
                        <div className="animate-fade-in">
                            <div>
                                <button
                                    onClick={() => setStep(1)}
                                    style={{
                                        background: 'transparent', border: 'none', color: 'var(--color-text-muted)',
                                        display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', cursor: 'pointer'
                                    }}>
                                    <ArrowLeft size={16} /> Edit Profile
                                </button>

                                <PremiumResults
                                    systemSize={results.systemSize}
                                    financials={results.financials}
                                    comparisonData={results.comparisonData}
                                    hourlyData={results.hourlyData}
                                    hourlyNote={results.hourlyNote}
                                    hourlySummary={results.hourlySummary}
                                    quote={results.quote}
                                    outageDaysPerWeek={results.config.outageDaysPerWeek}
                                    currency={results.currency}
                                    onSelectPackage={(hours) => handleCalculate({ outageHours: hours })}
                                    onOpenAdvisory={handleOpenAdvisory}
                                    onFinance={() => setShowLoanCalculator(true)}
                                    userType={userType}
                                    outageHours={outageHours}
                                    constants={results.pricedConstants || constants}
                                />
                            </div>
                        </div>
                    )}

                    {/* MODALS */}

                    {/* NEW ADVISORY MODAL (Replaces LeadCapture) */}
                    <AdvisoryModal
                        isOpen={showAdvisory}
                        onClose={() => setShowAdvisory(false)}
                        mode={advisoryMode}
                        userType={userType}
                        results={results}
                        onLeadCreated={setCurrentLead}
                    />

                    {/* SITE VISIT FORM MODAL */}
                    {showSiteVisit && (
                        <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', zIndex: 2000 }}>
                            <SiteVisitForm
                                onSubmit={handleSiteVisitSubmit}
                                onCancel={() => setShowSiteVisit(false)}
                                systemSize={results ? results.systemSize : null}
                                currentLead={currentLead}
                                onLeadCreated={setCurrentLead}
                                userType={userType}
                            />
                        </div>
                    )}

                    {/* LOAN CALCULATOR MODAL */}
                    {showLoanCalculator && results && (
                        <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', zIndex: 2000 }}>
                            <LoanCalculator
                                totalCapex={results.financials.capexSolar}
                                onLeadCreated={setCurrentLead}
                                userType={userType}
                                monthlySavings={results.financials.monthlySavingsYear1}
                                onClose={() => setShowLoanCalculator(false)}
                                currentLead={currentLead}
                                banks={banks}
                                currency={results.currency}
                            />
                        </div>
                    )}

                    {/* MANUAL MODAL */}
                    {showManual && (
                        <div style={{
                            position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', zIndex: 3000,
                            background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)', display: 'flex', justifyContent: 'center', alignItems: 'center'
                        }}>
                            <div className="card animate-fade-in" style={{ width: '90%', maxWidth: '800px', maxHeight: '85vh', overflowY: 'auto', position: 'relative' }}>
                                <button onClick={() => setShowManual(false)} className="btn-icon-only" style={{ position: 'absolute', top: '1rem', right: '1rem' }}><X size={24} color="white" /></button>
                                <h2 style={{ color: 'white', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}><HelpCircle /> User Manual</h2>

                                <div className="prose" style={{ color: '#cbd5e1' }}>
                                    <h3>1. Getting Started</h3>
                                    <p>Select your profile type (Residential or SME) to load default appliance configurations.</p>

                                    <h3>2. Configuring Appliances</h3>
                                    <p>Add all electrical appliances you wish to power during an outage. Ensure you specify correct quantities and usage hours.</p>

                                    <h3>3. Understanding Results</h3>
                                    <p>The system will recommend specific inverter, battery, and panel sizes. Review the "System Assessment" for efficiency warnings.</p>

                                    <h3>4. Applying for Finance</h3>
                                    <p>Use the "Finance Options" button in the results page to simulate loan payments and submit an application directly to our partner banks.</p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ABOUT MODAL */}
                    {showAbout && (
                        <div style={{
                            position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', zIndex: 3000,
                            background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)', display: 'flex', justifyContent: 'center', alignItems: 'center'
                        }}>
                            <div className="card animate-fade-in" style={{ width: '90%', maxWidth: '800px', maxHeight: '85vh', overflowY: 'auto', position: 'relative' }}>
                                <button onClick={() => setShowAbout(false)} className="btn-icon-only" style={{ position: 'absolute', top: '1rem', right: '1rem' }}><X size={24} color="white" /></button>
                                <h2 style={{ color: 'white', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}><Info /> About CRS</h2>

                                <div className="prose" style={{ color: '#cbd5e1' }}>
                                    <p><strong>CRS - Climate Resilience Solutions</strong> is dedicated to providing reliable, sustainable energy for Ethiopia.</p>
                                    <p>We specialize in hybrid solar systems that ensure 24/7 power availability, reducing reliance on the unstable grid and expensive diesel generators.</p>
                                    <p>Our solutions are tailored for both residential homes and small-to-medium enterprises, offering seamless integration with existing electrical infrastructure.</p>
                                    <br />
                                    <div style={{ padding: '1rem', background: 'rgba(255,255,255,0.05)', borderRadius: '0.5rem' }}>
                                        <h4>Contact Us</h4>
                                        <p>Phone: +251 911 234 567</p>
                                        <p>Email: info@crs-worldwide.com</p>
                                        <p>Address: Bole Road, Addis Ababa</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                </main>

                {/* ADMIN / FIELD LOGIN MODAL */}
                {showAdminLogin && (
                    <div style={{
                        position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', zIndex: 3000,
                        background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)', display: 'flex', justifyContent: 'center', alignItems: 'center'
                    }}>
                        <div className="card animate-fade-in" style={{ width: '90%', maxWidth: '400px', display: 'flex', flexDirection: 'column' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                                <h3 style={{ fontSize: '1.25rem', color: 'white', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                    <Settings size={20} /> {loginMode === 'reset' || loginMode === 'code' ? 'Set a new password' : loginMode === 'forgot' ? 'Reset password' : loginMode === 'request' ? 'Request field access' : loginMode === 'activate' ? 'Activate your account' : 'System Access'}
                                </h3>
                                <button onClick={() => setShowAdminLogin(false)} className="btn-icon-only"><X size={20} color="#94a3b8" /></button>
                            </div>
                            
                            {loginMode === 'activate' ? (
                            <form onSubmit={handleActivate} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                <div style={{ fontSize: '0.9rem', color: '#cbd5e1' }}>
                                    A one-time code has been sent to the admin’s email. Ask the admin for it and enter it here to activate your account. The code expires in 1 hour.
                                </div>
                                <div>
                                    <label className="label">Email</label>
                                    <input type="email" className="input-field" autoComplete="username" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} required />
                                </div>
                                <div>
                                    <label className="label">Code from the admin</label>
                                    <input className="input-field" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={11}
                                        value={resetCode} onChange={(e) => setResetCode(e.target.value.replace(/[^0-9 ]/g, ''))} placeholder="123456" required
                                        style={{ letterSpacing: '0.3em', fontSize: '1.2rem' }} />
                                </div>
                                {loginNotice && <div style={{ color: '#4ade80', fontSize: '0.85rem' }}>{loginNotice}</div>}
                                {loginError && <div style={{ color: '#f87171', fontSize: '0.85rem' }}>{loginError}</div>}
                                <button type="button" onClick={handleResendActivation}
                                    style={{ alignSelf: 'flex-start', background: 'none', border: 'none', padding: 0, color: '#38bdf8', cursor: 'pointer', fontSize: '0.8rem', textDecoration: 'underline' }}>
                                    Send the admin a new code
                                </button>
                                <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
                                    <button type="button" onClick={() => goLoginMode('signin')} className="btn-secondary" style={{ flex: 1 }}>Back to sign in</button>
                                    <button type="submit" className="btn-primary" style={{ flex: 2 }} disabled={isLoggingIn}>
                                        {isLoggingIn ? 'Checking…' : 'Activate account'}
                                    </button>
                                </div>
                            </form>
                            ) : loginMode === 'code' ? (
                            <form onSubmit={handleCodeSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                <div style={{ fontSize: '0.9rem', color: '#cbd5e1' }}>
                                    A one-time code has been sent to the admin’s email. Ask the admin for it, then enter it here with your new password. The code expires in 1 hour.
                                </div>
                                <div>
                                    <label className="label">Code from the admin</label>
                                    <input className="input-field" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={11}
                                        value={resetCode} onChange={(e) => setResetCode(e.target.value.replace(/[^0-9 ]/g, ''))} placeholder="123456" required
                                        style={{ letterSpacing: '0.3em', fontSize: '1.2rem' }} />
                                </div>
                                <div>
                                    <label className="label">New password</label>
                                    <input type="password" className="input-field" autoComplete="new-password"
                                        value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="At least 8 characters" required />
                                </div>
                                <div>
                                    <label className="label">Confirm new password</label>
                                    <input type="password" className="input-field" autoComplete="new-password"
                                        value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
                                </div>
                                {loginError && <div style={{ color: '#f87171', fontSize: '0.85rem' }}>{loginError}</div>}
                                <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
                                    <button type="button" onClick={() => goLoginMode('signin')} className="btn-secondary" style={{ flex: 1 }}>Back to sign in</button>
                                    <button type="submit" className="btn-primary" style={{ flex: 2 }} disabled={isLoggingIn}>
                                        {isLoggingIn ? 'Saving…' : 'Set new password'}
                                    </button>
                                </div>
                            </form>
                            ) : loginMode === 'request' ? (
                            <form onSubmit={handleAccessRequest} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                <div style={{ fontSize: '0.9rem', color: '#cbd5e1' }}>
                                    For new field officers. After you send this, the admin receives a one-time code. Ask the admin for it to activate your account.
                                </div>
                                <div>
                                    <label className="label">Full name</label>
                                    <input className="input-field" autoFocus autoComplete="name" value={requestName} onChange={(e) => setRequestName(e.target.value)} required />
                                </div>
                                <div>
                                    <label className="label">Email</label>
                                    <input type="email" className="input-field" autoComplete="username" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} required />
                                </div>
                                <div>
                                    <label className="label">Password</label>
                                    <input type="password" className="input-field" autoComplete="new-password"
                                        value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="At least 8 characters" required />
                                </div>
                                <div>
                                    <label className="label">Confirm password</label>
                                    <input type="password" className="input-field" autoComplete="new-password"
                                        value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
                                </div>
                                {loginError && <div style={{ color: '#f87171', fontSize: '0.85rem' }}>{loginError}</div>}
                                <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
                                    <button type="button" onClick={() => goLoginMode('signin')} className="btn-secondary" style={{ flex: 1 }}>Back to sign in</button>
                                    <button type="submit" className="btn-primary" style={{ flex: 2 }} disabled={isLoggingIn}>
                                        {isLoggingIn ? 'Sending…' : 'Send request'}
                                    </button>
                                </div>
                            </form>
                            ) : loginMode === 'forgot' ? (
                            <form onSubmit={handleResetRequest} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                <div style={{ fontSize: '0.9rem', color: '#cbd5e1' }}>
                                    Enter your staff email. Field officers: a one-time code is sent to the admin, who gives it to you to set a new password.
                                </div>
                                <div>
                                    <label className="label">Email</label>
                                    <input type="email" className="input-field" autoFocus autoComplete="username"
                                        value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)}
                                        placeholder="name@crs-worldwide.com" required />
                                </div>
                                {loginError && <div style={{ color: '#f87171', fontSize: '0.85rem' }}>{loginError}</div>}
                                <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
                                    <button type="button" onClick={() => goLoginMode('signin')} className="btn-secondary" style={{ flex: 1 }}>Back to sign in</button>
                                    <button type="submit" className="btn-primary" style={{ flex: 2 }} disabled={isLoggingIn}>
                                        {isLoggingIn ? 'Sending…' : 'Request reset'}
                                    </button>
                                </div>
                            </form>
                            ) : loginMode === 'reset' ? (
                            <form onSubmit={handleNewPasswordSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                <div style={{ fontSize: '0.9rem', color: '#cbd5e1' }}>Choose a new password for your staff account.</div>
                                <div>
                                    <label className="label">New password</label>
                                    <input type="password" className="input-field" autoFocus autoComplete="new-password"
                                        value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
                                        placeholder="At least 8 characters" required />
                                </div>
                                <div>
                                    <label className="label">Confirm new password</label>
                                    <input type="password" className="input-field" autoComplete="new-password"
                                        value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
                                </div>
                                {loginError && <div style={{ color: '#f87171', fontSize: '0.85rem' }}>{loginError}</div>}
                                <button type="submit" className="btn-primary" disabled={isLoggingIn}>
                                    {isLoggingIn ? 'Saving…' : 'Save new password'}
                                </button>
                            </form>
                            ) : (
                            <form onSubmit={handleAdminLoginSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                <div>
                                    <label className="label">Email</label>
                                    <input
                                        type="email"
                                        className="input-field"
                                        autoFocus
                                        autoComplete="username"
                                        value={loginEmail}
                                        onChange={(e) => setLoginEmail(e.target.value)}
                                        placeholder="name@crs-worldwide.com"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="label">Password</label>
                                    <input
                                        type="password"
                                        className="input-field"
                                        autoComplete="current-password"
                                        value={loginPassword}
                                        onChange={(e) => setLoginPassword(e.target.value)}
                                        placeholder="••••••••"
                                        required
                                    />
                                </div>
                                {loginNotice && (
                                    <div style={{ color: '#4ade80', fontSize: '0.85rem' }}>{loginNotice}</div>
                                )}
                                {loginError && (
                                    <div style={{ color: '#f87171', fontSize: '0.85rem' }}>{loginError}</div>
                                )}
                                <div style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                                    <span>For CRS admins and field officers.</span>
                                    <span style={{ display: 'flex', gap: '0.5rem 1rem', flexWrap: 'wrap' }}>
                                        <button type="button" onClick={() => goLoginMode('forgot')}
                                            style={{ background: 'none', border: 'none', padding: 0, color: '#38bdf8', cursor: 'pointer', fontSize: '0.8rem', textDecoration: 'underline' }}>
                                            Forgot password?
                                        </button>
                                        <button type="button" onClick={() => goLoginMode('request')}
                                            style={{ background: 'none', border: 'none', padding: 0, color: '#38bdf8', cursor: 'pointer', fontSize: '0.8rem', textDecoration: 'underline' }}>
                                            Request field access
                                        </button>
                                        <button type="button" onClick={() => goLoginMode('activate')}
                                            style={{ background: 'none', border: 'none', padding: 0, color: '#38bdf8', cursor: 'pointer', fontSize: '0.8rem', textDecoration: 'underline' }}>
                                            Have an activation code?
                                        </button>
                                    </span>
                                </div>
                                <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
                                    <button type="button" onClick={() => setShowAdminLogin(false)} className="btn-secondary" style={{ flex: 1 }}>Cancel</button>
                                    <button type="submit" className="btn-primary" style={{ flex: 2 }} disabled={isLoggingIn}>
                                        {isLoggingIn ? 'Signing in…' : 'Sign in'}
                                    </button>
                                </div>
                            </form>
                            )}
                        </div>
                    </div>
                )}

                {isAdminOpen && (
                <React.Suspense fallback={<div style={{ position: 'fixed', inset: 0, zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.7)', color: '#94a3b8' }}>Loading dashboard…</div>}>
                <AdminPanel
                    isOpen={isAdminOpen}
                    onClose={() => setIsAdminOpen(false)}
                    constants={constants}
                    onUpdate={handleUpdateConstants}
                    applianceCatalog={applianceCatalog}
                    fetchApplianceCatalog={fetchApplianceCatalog}
                    userRole={userRole}
                    currentUser={currentUser}
                    onSignOut={handleSignOut}
                    onPushToCalculator={handlePushToCalculator}
                />
                </React.Suspense>
                )}
            </ErrorBoundary>
        </div>
    );
}

export default App;
