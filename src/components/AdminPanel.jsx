import React, { useState, useEffect } from 'react';
import { X, Info, Database, Settings, ChevronDown, ChevronRight, User, Phone, MapPin, Calendar, DollarSign, FileText, RefreshCw, Save, Truck, Activity } from 'lucide-react';
import { supabase } from '../utils/supabaseClient';
import { runCostEngine, fetchExchangeRate } from '../utils/costEngine';
import { calculateSystemSize, calculateFinancials, calculateHourlyEnergy, localizeConstants } from '../utils/logic';
import { checkQuotePrices } from '../utils/quotePrices';
import PDFReportTemplate from './PDFReportTemplate';
import { generatePDFReport } from '../utils/pdfExport';
import { REPORT_TYPES, getReportType } from '../utils/reportTypes';
import FieldAuditModule from './FieldAuditModule';
import SolarmanDashboard from './SolarmanDashboard';
import StaffManager from './StaffManager';

const DESCRIPTIONS = {
    SYSTEM_EFFICIENCY: "Single PV efficiency factor, used only when itemised losses are off.",
    DEPTH_OF_DISCHARGE: "Usable battery capacity (0.9 = 90% for Li-ion).",
    PEAK_SUN_HOURS: "Average daily peak sun hours for the region.",
    INVERTER_OVERSIZE_FACTOR: "Ratio of Inverter Size to Peak Load (Safety margin).",

    SPEC_PV_WATTAGE: "Wattage of a single PV Panel (e.g., 500W).",
    SPEC_BATTERY_KWH: "Capacity of a single Battery Unit (e.g., 5kWh).",
    SPEC_INVERTER_KW: "Capacity of a single Inverter Unit (e.g., 5kW).",

    COST_UNIT_PV_PANEL: "Cost of ONE PV Panel Unit (ETB) - Auto-calculated.",
    COST_UNIT_BATTERY: "Cost of ONE Battery Unit (ETB) - Auto-calculated.",
    COST_UNIT_INVERTER: "Cost of ONE 1-Phase Inverter (5kW) - Auto-calculated.",
    COST_UNIT_INVERTER_3PH: "Cost of ONE 3-Phase Inverter (10 kW unit) - Auto-calculated.",

    COST_INSTALLATION_FLAT: "Flat fee for installation labor and logistics (ETB).",
    MAINTENANCE_ANNUAL_SOLAR: "Annual maintenance cost for cleaning and checkups (ETB).",

    GRID_PRICE_PER_KWH: "Current Grid Tariff per kWh (ETB).",
    GRID_INFLATION_RATE: "Annual expected increase in grid electricity prices (decimal).",

    // Generator Constants
    GEN_CAPEX: "Base generator cost (ETB). Minimum for every customer.",
    GEN_FUEL_CONSUMPTION_LPH: "Base generator diesel use (L/hour). Minimum for every customer.",
    GEN_MAINTENANCE_COST_PER_HOUR: "Generator maintenance/hour (ETB).",
    FUEL_PRICE_PER_LITER: "Diesel fuel price (ETB).",
    INFLATION_RATE: "Fuel inflation rate (decimal).",
    GEN_AUTO_SIZE: "1 = scale the comparison generator up for larger loads; 0 = always use the base generator.",
    GEN_BASE_KVA: "Size of the base generator (kVA). Its cost and fuel use are the minimum; larger generators scale up from it.",
    GEN_POWER_FACTOR: "Generator power factor (kW = kVA x PF).",
    GEN_MAX_LOADING: "Maximum planned generator loading (0.8 = 80%).",
    GEN_IDLE_LPH_PER_KVA: "From the genset datasheet: no-load fuel (L/h) divided by rated kVA.",
    GEN_FUEL_L_PER_KWH: "From the genset datasheet: extra fuel per kWh delivered (slope of the fuel curve).",
    DISCOUNT_RATE: "Discount rate for net present value of savings (decimal).",
    INVERTER_EFFICIENCY: "Inverter efficiency when running from battery (0-1).",
    INVERTER_SURGE_RATING: "How many times its rating the inverter can deliver for a few seconds (motor starts).",
    BATTERY_RESERVE_PERCENT: "Optional extra battery margin on top of ageing (%). Usually 0.",
    SETTINGS_VERSION: "Internal: version of these settings. Do not change.",
    BATTERY_MAX_C_RATE: "Maximum battery discharge rate (kW per kWh).",
    MIN_PV_PANELS: "Smallest number of panels installed.",
    MOTOR_SURGE_FACTOR: "Start-up multiplier for other motors: washing machines, blenders, grinders, fans (2-3x).",
    COMPRESSOR_SURGE_FACTOR: "Start-up multiplier for compressors and pumps: fridges, freezers, AC, borehole pumps (4-6x).",
    DEFAULT_SITE_TMAX: "Average daytime high (C) used when no site is chosen.",
    PV_SIZE_TO_WORST_MONTH: "1 = size solar for the cloudiest month of the chosen site; 0 = annual average.",
    PV_USE_ITEMISED_LOSSES: "1 = itemised PV losses + heat derating below; 0 = single System Efficiency.",
    PV_LOSS_SOILING: "Dust on panels (share lost, e.g. 0.02).",
    PV_LOSS_WIRING: "DC/AC cable losses (share).",
    PV_LOSS_CONNECTIONS: "Connector losses (share).",
    PV_LOSS_MISMATCH: "Panel-to-panel mismatch (share).",
    PV_LOSS_LID: "Light-induced degradation in the first months (share).",
    PV_TEMP_COEFF: "Panel power change per C above 25 C (from datasheet, e.g. -0.0035).",
    PV_CELL_TEMP_RISE: "How much hotter panels run than the daytime high in full sun (C).",
    PV_INVERTER_EFFICIENCY: "Solar inverter / MPPT efficiency.",
    PV_DEGRADATION_RATE: "Panel output lost per year (0.005 = 0.5%).",
    BATTERY_EOL_CAPACITY: "Capacity left at end of warranty; battery is sized to still cover the outage then (0.8 = 80%).",
    BATTERY_LIFE_YEARS: "Year in which the battery is replaced in the lifetime cost comparison.",
    BATTERY_REPLACEMENT_COST_FACTOR: "Replacement battery cost as a share of today's price (1 = same price).",
    GRID_CHARGE_EFFICIENCY: "Round-trip efficiency when the battery is charged from the grid.",
    GRID_CHARGER_C_RATE: "Grid charging power per kWh of battery (0.5 = half the battery per hour).",
    COST_INSTALLATION_BATTERY_ONLY: "Installation cost for battery-only systems (no roof work, ETB).",
    MAINTENANCE_ANNUAL_BATTERY_ONLY: "Annual maintenance for battery-only systems (ETB).",
    GEN_BASE_KVA: "Size of the base comparison generator (kVA); its cost and fuel are the minimum.",
    ANALYSIS_YEARS: "Years in the lifetime cost comparison (e.g. 15).",
    ETB_PER_USD: "Fallback ETB per USD when the live CBE rate can't be fetched (USD quotes outside Ethiopia).",
    INTL_FUEL_PRICE_USD_PER_LITER: "Outside Ethiopia: typical diesel price (USD/L) pre-filled for the customer.",
    INTL_GRID_PRICE_USD_PER_KWH: "Outside Ethiopia: typical electricity tariff (USD/kWh) pre-filled for the customer.",
    INTL_GRID_INFLATION_RATE: "Outside Ethiopia: yearly electricity price increase (decimal).",
    INTL_FUEL_INFLATION_RATE: "Outside Ethiopia: yearly diesel price increase (decimal).",
    QUOTE_VALID_DAYS: "Days a quote stays valid (prices follow the exchange rate).",
    SPEC_INVERTER_KW_3PH: "Capacity of a single 3-Phase Inverter Unit (kW).",
    MIN_BATTERIES_3PH: "Fewest battery packs in a 3-phase system (e.g. 3)."
};

// Names shown in the Costs tab. The database keys stay as they are; the
// three-phase key says 15kw for historical reasons but prices the 10 kW unit.
const EQUIPMENT_LABELS = {
    pv_panel: 'Solar panel (one 500 W panel)',
    battery_unit: 'Battery pack (one 5 kWh pack)',
    inverter_1ph_5kw: 'Single-phase inverter (one 5 kW unit)',
    inverter_3ph_15kw: 'Three-phase inverter (one 10 kW unit)'
};

const AdminPanel = ({ constants, onUpdate, isOpen, onClose, applianceCatalog, fetchApplianceCatalog, userRole, currentUser, onSignOut, onPushToCalculator }) => {
    const [activeTab, setActiveTab] = useState(userRole === 'field' ? 'field_audits' : 'leads'); // 'params' | 'leads' | 'banks' | 'costs' | 'appliances' | 'field_audits'
    const [localConstants, setLocalConstants] = useState(constants);
    // Follow the shared settings when they finish loading or are saved, so this screen never edits stale defaults
    useEffect(() => { setLocalConstants(constants); }, [constants]);
    const [leads, setLeads] = useState([]);
    const [banks, setBanks] = useState([]);
    const [loading, setLoading] = useState(false);
    const [expandedLead, setExpandedLead] = useState(null);

    // Update default tab if role changes
    useEffect(() => {
        if (isOpen) {
            setActiveTab(userRole === 'field' ? 'field_audits' : 'leads');
        }
    }, [userRole, isOpen]);

    // Cost Module State
    const [costSettings, setCostSettings] = useState([]);
    const [exchangeRate, setExchangeRate] = useState(null);
    const [isFetchingRate, setIsFetchingRate] = useState(false);

    const handleFetchRate = async () => {
        setIsFetchingRate(true);
        try {
            const info = await fetchExchangeRate();
            setExchangeRate({ rate_sell: info.rate, rate_buy: info.rateBuy, source: info.source, source_url: info.sourceUrl, rate_date: info.rateDate, fetched_at: info.fetchedAt, live: info.live });
            if (!info.live) alert('The bank website could not be reached. Showing the last saved rate.\n\n' + (info.error || ''));
        } catch (err) {
            alert(err.message);
        } finally {
            setIsFetchingRate(false);
        }
    };
    const [calculating, setCalculating] = useState(false);

    // Bank Form State
    const [newBank, setNewBank] = useState({ name: '', interest_rate: '' });
    
    // Appliance Form State
    const [newAppliance, setNewAppliance] = useState({ name: '', watts: '', hours: '', duty_cycle: 1, surge_factor: '', user_type: 'residential', category_id: 'essential', category_label: 'Essential Loads' });
    const [editingAppliance, setEditingAppliance] = useState(null);
    const [editValues, setEditValues] = useState({ watts: '', duty_cycle: '' });

    // PDF Email Workflow State
    const [renderingReportForLead, setRenderingReportForLead] = useState(null);
    const [previewReportLead, setPreviewReportLead] = useState(null);

    // Lead Editing State
    const [editingLead, setEditingLead] = useState(null);
    const [editLeadData, setEditLeadData] = useState({});

    // Proposal Editing State
    const [editingProposal, setEditingProposal] = useState(null);
    const [editAppliances, setEditAppliances] = useState([]);
    const [editOutageHours, setEditOutageHours] = useState(4);
    const [editPhase, setEditPhase] = useState('single');

    // Report type per lead (see utils/reportTypes). Defaults to what the customer chose.
    const [reportScopes, setReportScopes] = useState({});
    const [renderingScope, setRenderingScope] = useState('full');
    const scopeFor = (lead) => reportScopes[lead.id] || lead.proposals?.[0]?.analysis_json?.reportScope || 'full';
    const ReportScopeSelect = ({ lead }) => (
        <select
            className="input-field"
            value={scopeFor(lead)}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => setReportScopes(prev => ({ ...prev, [lead.id]: e.target.value }))}
            aria-label="Report contents"
            style={{ width: 'auto', padding: '0.6rem 0.8rem', cursor: 'pointer' }}
        >
            {REPORT_TYPES.map(({ id, label }) => <option key={id} value={id} style={{ background: '#FFFFFF' }}>{label}</option>)}
        </select>
    );

    const handleSendReport = async (lead) => {
        const proposal = lead.proposals?.[0];
        const scope = scopeFor(lead);
        setRenderingScope(scope);
        console.log('[PDF] Lead:', lead);
        console.log('[PDF] Proposal:', proposal);
        console.log('[PDF] analysis_json:', proposal?.analysis_json);
        
        if (!proposal) {
            return alert("No proposal found for this lead.");
        }
        if (!proposal.analysis_json) {
            return alert("Proposal exists but has no analysis_json stored. The lead was submitted before the new save-to-DB code was active. Please submit a NEW test lead and try again.");
        }

        const json = proposal.analysis_json;
        console.log('[PDF] systemSize:', json?.systemSize);
        console.log('[PDF] financials:', json?.financials);

        if (!json.systemSize || !json.financials) {
            return alert("analysis_json is missing systemSize or financials. Check console for details.");
        }

        setRenderingReportForLead(lead);

        // Wait for React to mount the hidden PDFReportTemplate
        setTimeout(async () => {
            const targetId = 'admin-pdf-capture-' + lead.id;
            console.log('[PDF] Looking for element:', targetId, document.getElementById(targetId));
            try {
                // Step 1: Generate and download the PDF
                await generatePDFReport(targetId, `CRS_${getReportType(scope).file}_${lead.name.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`);

                // Step 2: Wait a moment to let the download start before navigating
                await new Promise(resolve => setTimeout(resolve, 2000));

                // Step 3: Fire mail client (open in same tab using location, or new tab)
                const subject = encodeURIComponent(`Your Power Architecture Report - ${lead.name}`);
                const body = encodeURIComponent(
`Hi ${lead.name.split(' ')[0]},

Thank you for requesting a power architecture report from Climate Resilience Solutions (CRS).

After analyzing your electrical parameters, we have engineered a custom solution designed to secure your energy independence and reduce reliance on grid and diesel power.
${{
    technical: 'Please find your technical design report attached to this email as a PDF. It covers the system design and sizing; we can send a priced quote whenever you need one.',
    financial: 'Please find your financial proposal attached to this email as a PDF. It covers the price, savings and payback; we can send the technical design whenever you need it.'
}[scope] || 'Please find your personalized Technical Proposal, including pricing and savings, attached to this email as a PDF.'}

Let us know when you would like to schedule a consultation to discuss installation timelines${scope === 'technical' ? '' : ' and financing pathways'}!

Best regards,

Climate Resilience Solutions (CRS)
info@crs-worldwide.com
https://crs-worldwide.com
`
                );

                window.open(`mailto:${lead.email}?subject=${subject}&body=${body}`, '_self');

                // Step 4: Update lead status
                await supabase.from('leads').update({ status: 'emailed' }).eq('id', lead.id);
                fetchLeads();

            } catch (err) {
                console.error("Error generating report:", err);
                alert("Failed to generate report: " + err.message);
            } finally {
                setRenderingReportForLead(null);
            }
        }, 1500);
    };

    useEffect(() => {
        if (isOpen) {
            if (activeTab === 'leads') fetchLeads();
            if (activeTab === 'banks') fetchBanks();
            if (activeTab === 'costs') fetchCostSettings();
        }
    }, [isOpen, activeTab]);

    const fetchLeads = async () => {
        setLoading(true);
        try {
            const { data: leadsData, error: leadsError } = await supabase
                .from('leads')
                .select(`
                    *,
                    proposals(*),
                    site_visits(*),
                    loan_applications(*)
                `)
                .order('created_at', { ascending: false });

            if (leadsError) throw leadsError;
            setLeads(leadsData || []);
        } catch (err) {
            console.error("Error fetching admin data:", err);
        } finally {
            setLoading(false);
        }
    };

    const startEditLead = (lead) => {
        setEditingLead(lead.id);
        setEditLeadData({
            name: lead.name || '',
            email: lead.email || '',
            phone: lead.phone || '',
            company: lead.company || '',
            location: lead.location || '',
            status: lead.status || 'new'
        });
    };

    const saveLeadEdit = async (leadId) => {
        try {
            const { error } = await supabase.from('leads').update(editLeadData).eq('id', leadId);
            if (error) throw error;
            setEditingLead(null);
            fetchLeads();
            alert('Lead updated successfully.');
        } catch (err) {
            console.error('Error updating lead:', err);
            alert('Failed to update lead.');
        }
    };

    const startEditProposal = (proposal) => {
        setEditingProposal(proposal.id);
        const json = proposal.analysis_json || {};
        const cfg = json.config || {};
        
        // If appliances are stored, use them. Otherwise reconstruct from system data.
        if (cfg.appliances && cfg.appliances.length > 0) {
            setEditAppliances(cfg.appliances);
        } else {
            // Reconstruct an equivalent single-item load from the stored system sizing
            const peakW = json.systemSize?.peakPowerW || (proposal.system_size_inverter_kw * 1000 / 1.2) || 1000;
            const dailyWh = json.systemSize?.totalDailyEnergyWh || (peakW * 8);
            const avgHours = dailyWh / peakW || 8;
            setEditAppliances([{
                name: 'Existing Load (reconstructed)',
                watts: Math.round(peakW),
                hours: Math.round(avgHours * 10) / 10,
                quantity: 1,
                dutyCycle: 1
            }]);
        }
        setEditOutageHours(cfg.outageHours || 4);
        // Older admin recalculations stored 'single' for both unknown and single phase
        setEditPhase(cfg.phase === 'single' || !cfg.phase ? 'unknown' : cfg.phase);
    };

    const addEditAppliance = () => {
        setEditAppliances([...editAppliances, { name: '', watts: 0, hours: 0, quantity: 1, dutyCycle: 1 }]);
    };

    const removeEditAppliance = (index) => {
        setEditAppliances(editAppliances.filter((_, i) => i !== index));
    };

    const updateEditAppliance = (index, field, value) => {
        const updated = [...editAppliances];
        updated[index] = { ...updated[index], [field]: field === 'name' ? value : parseFloat(value) || 0 };
        setEditAppliances(updated);
    };

    // Reprices a saved quote with today's settings. Everything else comes from the original quote:
    // currency and site, the field audit's measured peak, off-grid choice, outage days, customer type,
    // the bill entered outside Ethiopia. Only the equipment list, backup hours and phase can be edited here.
    const recalculateAndSaveProposal = async (proposal) => {
        try {
            const validAppliances = editAppliances.filter(a => a.watts > 0);
            if (validAppliances.length === 0) return alert('Add at least one appliance with wattage > 0.');
            const aj = proposal?.analysis_json || {};
            const prevSize = aj.systemSize || {};
            const cfg = aj.config || {};
            const currency = aj.currency || aj.quote?.currency || 'ETB';
            const hours = editOutageHours;
            const phase = editPhase;
            const systemType = prevSize.systemType || cfg.systemType || 'solar';
            const offGrid = systemType === 'solar' && !!(prevSize.offGrid || cfg.offGrid);
            const site = systemType === 'solar' ? (cfg.site || prevSize.site || null) : null;
            const measuredPeakW = cfg.measuredPeakW || prevSize.measuredPeakW || null;
            const days = cfg.outageDaysPerWeek ?? 7;
            const userType = cfg.userType || (proposal?.analysis_json?.config?.userType) || 'residential';
            const localPrices = cfg.localPrices || {};
            const priced = localizeConstants(constants, {
                currency, etbPerUsd: Number(exchangeRate?.rate_sell) || constants.ETB_PER_USD,
                fuelPriceUsd: Number(localPrices.fuelUsd) || null, gridPriceUsd: Number(localPrices.gridUsd) || null,
                countryCode: site?.countryCode
            });
            const size = calculateSystemSize(validAppliances, hours, phase, priced, { systemType, site, measuredPeakW, offGrid });
            const monthlyBill = currency === 'USD' ? Number(localPrices.billUsd) || 0 : 0;
            const money = calculateFinancials(size, { outageHoursPerDay: hours, outageDaysPerWeek: days, userType, monthlyBill }, priced);
            const hourlyResult = calculateHourlyEnergy(size, size.totalDailyEnergyWh, userType, validAppliances, priced,
                cfg.outagePatternKnown ? { outageStartHour: cfg.outageStartHour, outageHours: hours } : {});

            // Same quote number with a revision suffix, new date and validity, today's prices
            const issuedAt = new Date();
            const base = String(aj.quote?.number || `CRS-${issuedAt.toISOString().slice(2, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`);
            const m = base.match(/^(.*)-R(\d+)$/);
            const number = m ? `${m[1]}-R${Number(m[2]) + 1}` : `${base}-R1`;
            const updatedJson = {
                ...aj,
                systemSize: size,
                financials: money,
                comparisonData: money.comparisonData,
                hourlyData: hourlyResult?.data || [],
                hourlyNote: hourlyResult?.note || '',
                hourlySummary: hourlyResult?.summary,
                currency,
                pricedConstants: priced,
                config: { ...cfg, appliances: validAppliances, outageHours: hours, phase, systemType, offGrid, userType, measuredPeakW },
                quote: {
                    number,
                    issuedAt: issuedAt.toISOString(),
                    validUntil: new Date(issuedAt.getTime() + (constants.QUOTE_VALID_DAYS || 14) * 86400000).toISOString(),
                    currency,
                    etbPerUsd: priced.CONVERSION_RATE_ETB_PER_USD || null,
                    repricedFrom: aj.quote?.number || null,
                    settings: priced
                }
            };

            const { error } = await supabase.from('proposals').update({
                system_size_pv_kw: size.recommended.pvKw,
                system_size_battery_kwh: size.recommended.batteryKwh,
                system_size_inverter_kw: size.recommended.inverterKw,
                total_capex: money.capexSolar,
                analysis_json: updatedJson
            }).eq('id', proposal.id);
            if (error) throw error;
            setEditingProposal(null);
            fetchLeads();
            alert(`Proposal recalculated with today's prices and saved as quote ${number}.`);
        } catch (err) {
            console.error('Error recalculating proposal:', err);
            alert('Failed to recalculate: ' + err.message);
        }
    };

    const fetchBanks = async () => {
        setLoading(true);
        try {
            const { data, error } = await supabase.from('banks').select('*').order('name');
            if (error) throw error;
            setBanks(data || []);
        } catch (err) {
            console.error("Error fetching banks:", err);
        } finally {
            setLoading(false);
        }
    };

    const fetchCostSettings = async () => {
        setLoading(true);
        try {
            // Fetch Equipment Settings
            const { data: settings, error } = await supabase.from('equipment_import_costs').select('*').order('equipment_type');
            if (error) throw error;
            setCostSettings(settings || []);

            // Fetch Latest Exchange Rate
            const { data: rate, error: rateError } = await supabase.from('exchange_rates').select('*').order('fetched_at', { ascending: false }).limit(1).single();
            if (rate) setExchangeRate(rate);
        } catch (err) {
            console.error("Error fetching cost settings:", err);
        } finally {
            setLoading(false);
        }
    };

    const handleCostSettingChange = (id, field, value) => {
        setCostSettings(prev => prev.map(item =>
            item.id === id ? { ...item, [field]: parseFloat(value) || 0 } : item
        ));
    };

    const saveCostSettings = async () => {
        setLoading(true);
        try {
            const updates = costSettings.map(item => ({
                id: item.id,
                equipment_type: item.equipment_type,
                import_usd: item.import_usd,
                shipping_usd: item.shipping_usd,
                customs_duty_percent: item.customs_duty_percent,
                inland_transport_etb: item.inland_transport_etb,
                margin_percent: item.margin_percent
            }));

            const { error } = await supabase.from('equipment_import_costs').upsert(updates);
            if (error) throw error;
            alert("Cost settings saved successfully.");
        } catch (err) {
            console.error("Error saving cost settings:", err);
            alert("Failed to save settings.");
        } finally {
            setLoading(false);
        }
    };

    const handleRecalculateCosts = async () => {
        setCalculating(true);
        try {
            // 1. Save current settings first to ensure logic uses latest
            await saveCostSettings();

            // 2. Run Engine (with Hedge)
            const hedge = localConstants.EXCHANGE_RATE_HEDGE_PERCENT || 0;
            const result = await runCostEngine(hedge); // Returns { exchangeRate, effectiveRate, costs: { COST_UNIT_PV... } }

            // 3. Update Local Constants
            const newConstants = { ...localConstants, ...result.costs };
            setLocalConstants(newConstants);

            // 4. Save for everyone (App.jsx -> Supabase app_settings)
            await onUpdate(newConstants);

            // 5. Refresh UI
            const info = result.rateInfo || {};
            setExchangeRate({ rate_sell: result.exchangeRate, rate_buy: info.rateBuy, source: info.source, source_url: info.sourceUrl, rate_date: info.rateDate, fetched_at: info.fetchedAt || new Date().toISOString(), live: info.live });

            // Format nice message
            const details = Object.entries(result.costs)
                .map(([k, v]) => `${k.replace('COST_UNIT_', '')}: ${new Intl.NumberFormat('en-ET', { style: 'currency', currency: 'ETB' }).format(v)}`)
                .join('\n');

            alert(`Costs recalculated successfully!\n\nBase Rate: ${result.exchangeRate.toFixed(2)} ETB/USD (${result.rateInfo?.source || 'bank'})\nHedge Buffer: ${hedge}%\nEffective Rate: ${(result.effectiveRate || result.exchangeRate).toFixed(2)} ETB/USD\n\nNew Unit Costs:\n${details}`);

        } catch (err) {
            console.error("Cost Calculation Logic Failed:", err);
            alert(`Calculation failed: ${err.message}`);
        } finally {
            setCalculating(false);
        }
    };

    const handleAddBank = async (e) => {
        e.preventDefault();
        if (!newBank.name || !newBank.interest_rate) return;

        try {
            const { error } = await supabase.from('banks').insert([{
                name: newBank.name,
                interest_rate: parseFloat(newBank.interest_rate),
                active: true
            }]);

            if (error) throw error;

            setNewBank({ name: '', interest_rate: '' });
            fetchBanks();
        } catch (err) {
            console.error("Error adding bank:", err);
            alert("Failed to add bank.");
        }
    };

    const deleteBank = async (id) => {
        if (!confirm("Are you sure you want to delete this bank?")) return;
        try {
            const { error } = await supabase.from('banks').delete().eq('id', id);
            if (error) throw error;
            fetchBanks();
        } catch (err) {
            console.error("Error deleting bank:", err);
        }
    };

    const handleAddAppliance = async (e) => {
        e.preventDefault();
        try {
            const { surge_factor, ...rest } = newAppliance;
            const row = {
                ...rest,
                watts: parseFloat(newAppliance.watts),
                hours: parseFloat(newAppliance.hours),
                duty_cycle: parseFloat(newAppliance.duty_cycle)
            };
            // Blank = worked out from the name (pumps/fridges 5x, other motors 3x, everything else 1x)
            if (surge_factor !== '' && Number(surge_factor) > 0) row.surge_factor = parseFloat(surge_factor);
            const { error } = await supabase.from('appliances_catalog').insert([row]);
            if (error) throw error;
            if(fetchApplianceCatalog) fetchApplianceCatalog();
            setNewAppliance({ ...newAppliance, name: '', watts: '', hours: '' });
        } catch (err) {
            console.error("Error adding appliance:", err);
            alert("Failed to add appliance.");
        }
    };

    const deleteAppliance = async (id) => {
        if (!confirm("Are you sure you want to delete this appliance?")) return;
        try {
            const { error } = await supabase.from('appliances_catalog').delete().eq('id', id);
            if (error) throw error;
            if(fetchApplianceCatalog) fetchApplianceCatalog();
        } catch (err) {
            console.error("Error deleting appliance:", err);
        }
    };

    const startEditAppliance = (app) => {
        setEditingAppliance(app.id);
        setEditValues({ watts: app.watts, duty_cycle: app.duty_cycle });
    };

    const saveEditAppliance = async (id) => {
        try {
            const { error } = await supabase.from('appliances_catalog')
                .update({
                    watts: parseFloat(editValues.watts),
                    duty_cycle: parseFloat(editValues.duty_cycle)
                })
                .eq('id', id);
            if(error) throw error;
            setEditingAppliance(null);
            if(fetchApplianceCatalog) fetchApplianceCatalog();
        } catch(err) {
            console.error("Error updating appliance", err);
            alert("Failed to update appliance.");
        }
    };

    const handleChange = (key, value) => {
        setLocalConstants(prev => ({
            ...prev,
            [key]: parseFloat(value) || 0
        }));
    };

    const handleSave = async () => {
        const ok = await onUpdate(localConstants);
        if (ok !== false) onClose();
    };

    // Sentence case, keeping units and acronyms: PEAK_SUN_HOURS -> "Peak sun hours", PV_LOSS_SOILING -> "PV loss soiling"
    const KEEP = { pv: 'PV', kwh: 'kWh', kw: 'kW', kwp: 'kWp', usd: 'USD', etb: 'ETB', eol: 'EOL', dod: 'DoD', irr: 'IRR', psh: 'PSH', soc: 'SoC', tmax: 'Tmax', ac: 'AC', dc: 'DC', vat: 'VAT', cbe: 'CBE', intl: 'international', '3ph': '3-phase', '1ph': '1-phase' };
    const formatLabel = (key) => {
        const words = key.replace(/_/g, ' ').toLowerCase().split(' ').map(w => KEEP[w] || w);
        const text = words.join(' ');
        return text.charAt(0).toUpperCase() + text.slice(1);
    };

    const formatCurrency = (val, currency = 'ETB') => {
        if (!val && val !== 0) return 'ETB 0';
        return new Intl.NumberFormat(currency === 'USD' ? 'en-US' : 'en-ET', { style: 'currency', currency, maximumFractionDigits: 0 }).format(val);
    };

    const formatDate = (dateString) => {
        if (!dateString) return '-';
        return new Date(dateString).toLocaleDateString() + ' ' + new Date(dateString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    if (!isOpen) return null;

    return (
        <div className="adm" style={{
            position: 'fixed',  top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(15,26,34,0.62)', backdropFilter: 'blur(8px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999
        }}>
            <div className="card admin-card" style={{ width: '1000px', maxWidth: '100%', height: '90vh', display: 'flex', flexDirection: 'column', background: '#F4F6F5', border: '1px solid #DCE3E1', padding: 0 }}>

                {/* Header */}
                <div style={{ padding: '1.5rem', borderBottom: '1px solid #DCE3E1', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h2 style={{ fontSize: '1.25rem', fontWeight: 600, color: '#14212B', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <img src="/images/crs-mark.svg" alt="" width="26" height="26" /> Admin Dashboard
                    </h2>
                    <div className="admin-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                        {currentUser && (
                            <span className="hide-mobile" style={{ color: '#5B6B70', fontSize: '0.85rem' }}>{currentUser.name} ({userRole})</span>
                        )}
                        {onSignOut && (
                            <button onClick={onSignOut} className="btn-secondary" style={{ padding: '0.4rem 0.9rem', fontSize: '0.85rem' }}>
                                Sign out
                            </button>
                        )}
                        <button onClick={onClose} className="btn-icon-only" style={{ color: '#5B6B70' }}>
                            <X size={24} />
                        </button>
                    </div>
                </div>

                {/* Tabs */}
                <div className="admin-tabs" style={{ display: 'flex', borderBottom: '1px solid #DCE3E1', flexWrap: 'wrap' }}>
                    <button
                        onClick={() => setActiveTab('field_audits')}
                        style={{
                            padding: '1rem 1.5rem', background: 'transparent',
                            borderBottom: activeTab === 'field_audits' ? '2px solid var(--color-primary)' : '2px solid transparent',
                            color: activeTab === 'field_audits' ? '#14212B' : '#5B6B70',
                            fontWeight: activeTab === 'field_audits' ? 600 : 400,
                            cursor: 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem'
                        }}
                    >
                        <FileText size={16} /> Field Audits
                    </button>
                    {userRole === 'admin' && (
                        <>
                            <button
                                onClick={() => setActiveTab('leads')}
                                style={{
                                    flex: 1,
                                    padding: '1rem 1.5rem', background: 'transparent',
                                    borderBottom: activeTab === 'leads' ? '2px solid var(--color-primary)' : '2px solid transparent',
                                    color: activeTab === 'leads' ? '#14212B' : '#5B6B70',
                                    fontWeight: activeTab === 'leads' ? 600 : 400,
                                    cursor: 'pointer'
                                }}
                            >
                                Leads & Requests
                            </button>
                            <button
                                onClick={() => setActiveTab('costs')}
                                style={{
                                    flex: 1,
                                    padding: '1rem 1.5rem', background: 'transparent',
                                    borderBottom: activeTab === 'costs' ? '2px solid var(--color-primary)' : '2px solid transparent',
                                    color: activeTab === 'costs' ? '#14212B' : '#5B6B70',
                                    fontWeight: activeTab === 'costs' ? 600 : 400,
                                    cursor: 'pointer',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem'
                                }}
                            >
                                <DollarSign size={16} /> Cost Engine
                            </button>
                            <button
                                onClick={() => setActiveTab('banks')}
                                style={{
                                    padding: '1rem 1.5rem', background: 'transparent',
                                    borderBottom: activeTab === 'banks' ? '2px solid var(--color-primary)' : '2px solid transparent',
                                    color: activeTab === 'banks' ? '#14212B' : '#5B6B70',
                                    fontWeight: activeTab === 'banks' ? 600 : 400,
                                    cursor: 'pointer'
                                }}
                            >
                                Banks & Rates
                            </button>
                            <button
                                onClick={() => setActiveTab('appliances')}
                                style={{
                                    padding: '1rem 1.5rem', background: 'transparent',
                                    borderBottom: activeTab === 'appliances' ? '2px solid var(--color-primary)' : '2px solid transparent',
                                    color: activeTab === 'appliances' ? '#14212B' : '#5B6B70',
                                    fontWeight: activeTab === 'appliances' ? 600 : 400,
                                    cursor: 'pointer'
                                }}
                            >
                                Appliance Catalog
                            </button>
                            <button
                                onClick={() => setActiveTab('params')}
                                style={{
                                    padding: '1rem 1.5rem', background: 'transparent',
                                    borderBottom: activeTab === 'params' ? '2px solid var(--color-primary)' : '2px solid transparent',
                                    color: activeTab === 'params' ? '#14212B' : '#5B6B70',
                                    fontWeight: activeTab === 'params' ? 600 : 400,
                                    cursor: 'pointer'
                                }}
                            >
                                System Parameters
                            </button>
                            <button
                                onClick={() => setActiveTab('solarman')}
                                style={{
                                    padding: '1rem 1.5rem', background: 'transparent',
                                    borderBottom: activeTab === 'solarman' ? '2px solid var(--color-primary)' : '2px solid transparent',
                                    color: activeTab === 'solarman' ? '#14212B' : '#5B6B70',
                                    fontWeight: activeTab === 'solarman' ? 600 : 400,
                                    cursor: 'pointer'
                                }}
                            >
                                Solarman Data
                            </button>
                            <button
                                onClick={() => setActiveTab('staff')}
                                style={{
                                    padding: '1rem 1.5rem', background: 'transparent',
                                    borderBottom: activeTab === 'staff' ? '2px solid var(--color-primary)' : '2px solid transparent',
                                    color: activeTab === 'staff' ? '#14212B' : '#5B6B70',
                                    fontWeight: activeTab === 'staff' ? 600 : 400,
                                    cursor: 'pointer'
                                }}
                            >
                                Staff
                            </button>
                        </>
                    )}
                </div>

                {/* Content */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '1.5rem' }}>
                
                    {/* FIELD AUDITS TAB */}
                    {activeTab === 'field_audits' && (
                        <FieldAuditModule 
                            role={userRole} 
                            currentUser={currentUser} 
                            onPushToCalculator={onPushToCalculator} 
                        />
                    )}

                    {/* STAFF TAB (admin only) */}
                    {activeTab === 'staff' && userRole === 'admin' && <StaffManager currentUser={currentUser} />}

                    {/* SOLARMAN DATA TAB */}
                    {activeTab === 'solarman' && (
                        <div className="animate-fade-in">
                            <SolarmanDashboard />
                        </div>
                    )}

                    {/* LEADS TAB */}
                    {activeTab === 'leads' && (
                        <div className="animate-fade-in">
                            {loading ? (
                                <div style={{ textAlign: 'center', padding: '2rem', color: '#5B6B70' }}>Loading data...</div>
                            ) : leads.length === 0 ? (
                                <div style={{ textAlign: 'center', padding: '2rem', color: '#5B6B70', border: '1px dashed #DCE3E1', borderRadius: '0.5rem' }}>
                                    No leads found.
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                    {leads.map(lead => (
                                        <div key={lead.id} className="card" style={{ padding: '0', background: '#F8FAF9', borderRadius: '0.5rem', border: '1px solid #EEF2F1', overflow: 'hidden' }}>

                                            {/* Header */}
                                            <div
                                                onClick={() => setExpandedLead(expandedLead === lead.id ? null : lead.id)}
                                                style={{
                                                    padding: '1rem', cursor: 'pointer', display: 'grid', gridTemplateColumns: '2fr 2fr 1fr 1fr 1fr auto', alignItems: 'center', gap: '1rem',
                                                    background: expandedLead === lead.id ? '#EEF2F1' : 'transparent'
                                                }}
                                            >
                                                <div style={{ fontWeight: 600, color: '#14212B' }}>{lead.name}</div>
                                                <div style={{ color: '#3E4F55', fontSize: '0.9rem' }}>{lead.email || lead.phone}</div>
                                                <div style={{ color: '#5B6B70', fontSize: '0.85rem' }}>{new Date(lead.created_at).toLocaleDateString()}</div>

                                                {/* Indicators */}
                                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                                    {lead.status === 'emailed' && <span title="Report Emailed" style={{ padding: '2px 6px', borderRadius: '4px', background: 'rgba(16, 185, 129, 0.2)', color: '#1D7A4E', fontSize: '0.75rem', fontWeight: 600 }}>EMAILED</span>}
                                                    {lead.proposals?.length > 0 && <span title="Proposal Generated" style={{ padding: '2px 6px', borderRadius: '4px', background: 'rgba(59, 130, 246, 0.2)', color: '#14212B', fontSize: '0.75rem' }}>P</span>}
                                                    {lead.site_visits?.length > 0 && <span title="Site Visit Requested" style={{ padding: '2px 6px', borderRadius: '4px', background: 'rgba(34, 197, 94, 0.2)', color: '#1D7A4E', fontSize: '0.75rem' }}>SV</span>}
                                                    {lead.loan_applications?.length > 0 && <span title="Loan Applied" style={{ padding: '2px 6px', borderRadius: '4px', background: 'rgba(234, 179, 8, 0.2)', color: '#8A5A00', fontSize: '0.75rem' }}>$</span>}
                                                </div>

                                                <div style={{ color: '#5B6B70', fontSize: '0.85rem' }}>{lead.source}</div>

                                                <div style={{ transform: expandedLead === lead.id ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}>
                                                    <ChevronDown size={20} color="#64748b" />
                                                </div>
                                            </div>

                                            {/* Expanded Content */}
                                            {expandedLead === lead.id && (
                                                <div style={{ padding: '1rem', borderTop: '1px solid #DCE3E1', background: '#F8FAF9' }}>
                                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>

                                                        {/* Contact Info */}
                                                        <div>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                                                                <h4 style={{ color: '#3E4F55', fontSize: '0.9rem', textTransform: 'uppercase', margin: 0 }}>Contact Details</h4>
                                                                {editingLead === lead.id ? (
                                                                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                                                                        <button onClick={() => saveLeadEdit(lead.id)} style={{ padding: '4px 12px', background: 'rgba(16,185,129,0.2)', border: '1px solid rgba(16,185,129,0.3)', borderRadius: '4px', color: '#1D7A4E', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}>Save</button>
                                                                        <button onClick={() => setEditingLead(null)} style={{ padding: '4px 12px', background: '#EEF2F1', border: '1px solid #DCE3E1', borderRadius: '4px', color: '#5B6B70', fontSize: '0.75rem', cursor: 'pointer' }}>Cancel</button>
                                                                    </div>
                                                                ) : (
                                                                    <button onClick={() => startEditLead(lead)} style={{ padding: '4px 12px', background: 'rgba(245,158,11,0.15)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: '4px', color: '#8A5A00', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}>Edit Lead</button>
                                                                )}
                                                            </div>
                                                            {editingLead === lead.id ? (
                                                                <div style={{ display: 'grid', gap: '0.5rem' }}>
                                                                    <div>
                                                                        <label style={{ fontSize: '0.7rem', color: '#5B6B70', textTransform: 'uppercase' }}>Name</label>
                                                                        <input className="input-field" value={editLeadData.name} onChange={e => setEditLeadData({...editLeadData, name: e.target.value})} style={{ padding: '0.4rem 0.5rem', fontSize: '0.85rem' }} />
                                                                    </div>
                                                                    <div>
                                                                        <label style={{ fontSize: '0.7rem', color: '#5B6B70', textTransform: 'uppercase' }}>Email</label>
                                                                        <input className="input-field" value={editLeadData.email} onChange={e => setEditLeadData({...editLeadData, email: e.target.value})} style={{ padding: '0.4rem 0.5rem', fontSize: '0.85rem' }} />
                                                                    </div>
                                                                    <div>
                                                                        <label style={{ fontSize: '0.7rem', color: '#5B6B70', textTransform: 'uppercase' }}>Phone</label>
                                                                        <input className="input-field" value={editLeadData.phone} onChange={e => setEditLeadData({...editLeadData, phone: e.target.value})} style={{ padding: '0.4rem 0.5rem', fontSize: '0.85rem' }} />
                                                                    </div>
                                                                    <div>
                                                                        <label style={{ fontSize: '0.7rem', color: '#5B6B70', textTransform: 'uppercase' }}>Company</label>
                                                                        <input className="input-field" value={editLeadData.company} onChange={e => setEditLeadData({...editLeadData, company: e.target.value})} style={{ padding: '0.4rem 0.5rem', fontSize: '0.85rem' }} />
                                                                    </div>
                                                                    <div>
                                                                        <label style={{ fontSize: '0.7rem', color: '#5B6B70', textTransform: 'uppercase' }}>Location</label>
                                                                        <input className="input-field" value={editLeadData.location} onChange={e => setEditLeadData({...editLeadData, location: e.target.value})} style={{ padding: '0.4rem 0.5rem', fontSize: '0.85rem' }} />
                                                                    </div>
                                                                    <div>
                                                                        <label style={{ fontSize: '0.7rem', color: '#5B6B70', textTransform: 'uppercase' }}>Status</label>
                                                                        <select className="input-field" value={editLeadData.status} onChange={e => setEditLeadData({...editLeadData, status: e.target.value})} style={{ padding: '0.4rem 0.5rem', fontSize: '0.85rem' }}>
                                                                            <option value="new" style={{ background: '#FFFFFF', color: '#14212B' }}>New</option>
                                                                            <option value="contacted" style={{ background: '#FFFFFF', color: '#14212B' }}>Contacted</option>
                                                                            <option value="emailed" style={{ background: '#FFFFFF', color: '#14212B' }}>Emailed</option>
                                                                            <option value="converted" style={{ background: '#FFFFFF', color: '#14212B' }}>Converted</option>
                                                                            <option value="lost" style={{ background: '#FFFFFF', color: '#14212B' }}>Lost</option>
                                                                        </select>
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <>
                                                                    <p style={{ color: '#5B6B70', fontSize: '0.9rem', margin: '0.25rem 0' }}>Phone: <span style={{ color: '#14212B' }}>{lead.phone}</span></p>
                                                                    <p style={{ color: '#5B6B70', fontSize: '0.9rem', margin: '0.25rem 0' }}>Email: <span style={{ color: '#14212B' }}>{lead.email || '-'}</span></p>
                                                                    {lead.company && <p style={{ color: '#5B6B70', fontSize: '0.9rem', margin: '0.25rem 0' }}>Company: <span style={{ color: '#14212B' }}>{lead.company}</span></p>}
                                                                    {lead.location && <p style={{ color: '#5B6B70', fontSize: '0.9rem', margin: '0.25rem 0' }}>Location: <span style={{ color: '#14212B' }}>{lead.location}</span></p>}
                                                                    {lead.message && <p style={{ color: '#5B6B70', fontSize: '0.9rem', margin: '0.5rem 0 0.25rem', whiteSpace: 'pre-wrap' }}>Message: <span style={{ color: '#14212B' }}>{lead.message}</span></p>}
                                                                </>
                                                            )}
                                                        </div>

                                                        {/* Applications */}
                                                        <div>
                                                            <h4 style={{ color: '#3E4F55', marginBottom: '0.5rem', fontSize: '0.9rem', textTransform: 'uppercase' }}>Loan Applications</h4>
                                                            {lead.loan_applications?.length > 0 ? (
                                                                lead.loan_applications.map(loan => (
                                                                    <div key={loan.id} style={{ marginBottom: '0.5rem', fontSize: '0.9rem', color: '#5B6B70', borderBottom: '1px solid #EEF2F1', paddingBottom: '0.5rem' }}>
                                                                        <div>{formatCurrency(loan.loan_amount, lead.proposals?.[0]?.analysis_json?.currency)} • <span style={{ color: '#8A5A00' }}>{loan.status}</span></div>
                                                                        <div style={{ fontSize: '0.8rem' }}>{loan.term_years} Yrs • Down: {formatCurrency(loan.down_payment, lead.proposals?.[0]?.analysis_json?.currency)}</div>
                                                                    </div>
                                                                ))
                                                            ) : <div style={{ fontSize: '0.9rem', color: '#5B6B70' }}>None</div>}

                                                            <h4 style={{ color: '#3E4F55', marginTop: '1rem', marginBottom: '0.5rem', fontSize: '0.9rem', textTransform: 'uppercase' }}>Site Visits</h4>
                                                            {lead.site_visits?.length > 0 ? (
                                                                lead.site_visits.map(visit => (
                                                                    <div key={visit.id} style={{ marginBottom: '0.5rem', fontSize: '0.9rem', color: '#5B6B70' }}>
                                                                        <div style={{ color: '#14212B' }}>{visit.address}</div>
                                                                        <div>{visit.preferred_date || 'Flexible'} • <span style={{ color: '#1D7A4E' }}>{visit.status}</span></div>
                                                                        {visit.notes && <div style={{ fontSize: '0.8rem', fontStyle: 'italic', color: '#5B6B70' }}>"{visit.notes}"</div>}
                                                                    </div>
                                                                ))
                                                            ) : <div style={{ fontSize: '0.9rem', color: '#5B6B70' }}>None</div>}
                                                        </div>
                                                    </div>

                                                    {/* Technical Proposal Data */}
                                                    {lead.proposals?.length > 0 && (
                                                        <div style={{ marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid #EEF2F1' }}>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                                                                <h4 style={{ color: '#3E4F55', fontSize: '0.9rem', textTransform: 'uppercase', margin: 0 }}>System Design</h4>
                                                                {editingProposal === lead.proposals[0].id ? (
                                                                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                                                                        <button onClick={() => recalculateAndSaveProposal(lead.proposals[0])} style={{ padding: '4px 12px', background: 'rgba(16,185,129,0.2)', border: '1px solid rgba(16,185,129,0.3)', borderRadius: '4px', color: '#1D7A4E', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}>Recalculate & Save</button>
                                                                        <button onClick={() => setEditingProposal(null)} style={{ padding: '4px 12px', background: '#EEF2F1', border: '1px solid #DCE3E1', borderRadius: '4px', color: '#5B6B70', fontSize: '0.75rem', cursor: 'pointer' }}>Cancel</button>
                                                                    </div>
                                                                ) : (
                                                                    <button onClick={() => startEditProposal(lead.proposals[0])} style={{ padding: '4px 12px', background: 'rgba(59,130,246,0.15)', border: '1px solid rgba(59,130,246,0.3)', borderRadius: '4px', color: '#14212B', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}>Edit Equipment & Recalculate</button>
                                                                )}
                                                            </div>

                                                            {(() => {
                                                                const chk = checkQuotePrices(lead.proposals[0].analysis_json, constants);
                                                                if (chk.status !== 'defaults' && chk.status !== 'changed') return null;
                                                                const when = lead.proposals[0].analysis_json?.quote?.issuedAt ? new Date(lead.proposals[0].analysis_json.quote.issuedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'when it was made';
                                                                return (
                                                                    <div role="alert" style={{ background: chk.status === 'defaults' ? '#FBEAEA' : '#FDF5E4', color: chk.status === 'defaults' ? '#A9161F' : '#6B4600', border: `1px solid ${chk.status === 'defaults' ? '#F1C4C6' : '#F2DDA8'}`, borderRadius: 8, padding: '10px 12px', fontSize: 14, marginBottom: 12 }}>
                                                                        {chk.status === 'defaults'
                                                                            ? <><strong>Priced with the app&rsquo;s built-in default prices,</strong> not your Cost Engine prices. Press &ldquo;Edit Equipment &amp; Recalculate&rdquo;, then &ldquo;Recalculate &amp; Save&rdquo; before sending this report.</>
                                                                            : <><strong>Prices have changed since this quote ({when}).</strong> Press &ldquo;Edit Equipment &amp; Recalculate&rdquo;, then &ldquo;Recalculate &amp; Save&rdquo; to use today&rsquo;s prices.</>}
                                                                    </div>
                                                                );
                                                            })()}

                                                            {/* Current System Values - always shown */}
                                                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '1rem', marginBottom: editingProposal === lead.proposals[0].id ? '1.5rem' : 0 }}>
                                                                <div>
                                                                    <div style={{ fontSize: '0.75rem', color: '#5B6B70' }}>PV Array</div>
                                                                    <div style={{ fontSize: '1.1rem', fontWeight: 600, color: '#14212B' }}>{lead.proposals[0].system_size_pv_kw} kW</div>
                                                                </div>
                                                                <div>
                                                                    <div style={{ fontSize: '0.75rem', color: '#5B6B70' }}>Battery</div>
                                                                    <div style={{ fontSize: '1.1rem', fontWeight: 600, color: '#1D7A4E' }}>{lead.proposals[0].system_size_battery_kwh} kWh</div>
                                                                </div>
                                                                <div>
                                                                    <div style={{ fontSize: '0.75rem', color: '#5B6B70' }}>Inverter</div>
                                                                    <div style={{ fontSize: '1.1rem', fontWeight: 600, color: '#8A5A00' }}>{lead.proposals[0].system_size_inverter_kw} kW</div>
                                                                </div>
                                                                <div>
                                                                    <div style={{ fontSize: '0.75rem', color: '#5B6B70' }}>Backup</div>
                                                                    <div style={{ fontSize: '1.1rem', fontWeight: 600, color: '#14212B' }}>{lead.proposals[0].analysis_json?.config?.outageHours || 4}h</div>
                                                                </div>
                                                                <div>
                                                                    <div style={{ fontSize: '0.75rem', color: '#5B6B70' }}>CAPEX</div>
                                                                    <div style={{ fontSize: '1.1rem', fontWeight: 600, color: '#14212B' }}>{formatCurrency(lead.proposals[0].total_capex, lead.proposals[0].analysis_json?.currency)}</div>
                                                                </div>
                                                            </div>

                                                            {/* Equipment Editor */}
                                                            {editingProposal === lead.proposals[0].id && (
                                                                <div style={{ background: '#F8FAF9', borderRadius: '0.5rem', padding: '1rem', border: '1px solid #EEF2F1' }}>
                                                                    {/* Config row */}
                                                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
                                                                        <div>
                                                                            <label style={{ fontSize: '0.7rem', color: '#5B6B70', textTransform: 'uppercase' }}>Backup Hours</label>
                                                                            <input type="number" className="input-field" value={editOutageHours} onChange={e => setEditOutageHours(parseFloat(e.target.value) || 0)} style={{ padding: '0.4rem 0.5rem', fontSize: '0.85rem' }} />
                                                                        </div>
                                                                        <div>
                                                                            <label style={{ fontSize: '0.7rem', color: '#5B6B70', textTransform: 'uppercase' }}>Phase</label>
                                                                            <select className="input-field" value={editPhase} onChange={e => setEditPhase(e.target.value)} style={{ padding: '0.4rem 0.5rem', fontSize: '0.85rem' }}>
                                                                                <option value="unknown">Not known (priced as single phase)</option>
                                                                                <option value="1-phase">Single phase</option>
                                                                                <option value="3-phase">Three phase</option>
                                                                            </select>
                                                                        </div>
                                                                    </div>

                                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                                                                        <label style={{ fontSize: '0.75rem', color: '#5B6B70', textTransform: 'uppercase', fontWeight: 600 }}>Equipment List</label>
                                                                        <button onClick={addEditAppliance} style={{ padding: '2px 10px', background: 'rgba(59,130,246,0.15)', border: '1px solid rgba(59,130,246,0.3)', borderRadius: '4px', color: '#14212B', fontSize: '0.7rem', cursor: 'pointer' }}>+ Add Item</button>
                                                                    </div>

                                                                    {editAppliances.length === 0 && (
                                                                        <div style={{ textAlign: 'center', padding: '1rem', color: '#5B6B70', fontSize: '0.85rem' }}>No appliance data stored for this proposal. Add items to recalculate.</div>
                                                                    )}

                                                                    {editAppliances.map((app, idx) => (
                                                                        <div key={idx} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 0.7fr 0.7fr auto', gap: '0.5rem', marginBottom: '0.4rem', alignItems: 'end' }}>
                                                                            <div>
                                                                                {idx === 0 && <label style={{ fontSize: '0.65rem', color: '#5B6B70' }}>Name</label>}
                                                                                <input className="input-field" value={app.name} onChange={e => updateEditAppliance(idx, 'name', e.target.value)} style={{ padding: '0.35rem 0.5rem', fontSize: '0.8rem' }} />
                                                                            </div>
                                                                            <div>
                                                                                {idx === 0 && <label style={{ fontSize: '0.65rem', color: '#5B6B70' }}>Watts</label>}
                                                                                <input type="number" className="input-field" value={app.watts} onChange={e => updateEditAppliance(idx, 'watts', e.target.value)} style={{ padding: '0.35rem 0.5rem', fontSize: '0.8rem' }} />
                                                                            </div>
                                                                            <div>
                                                                                {idx === 0 && <label style={{ fontSize: '0.65rem', color: '#5B6B70' }}>Hours</label>}
                                                                                <input type="number" className="input-field" value={app.hours} onChange={e => updateEditAppliance(idx, 'hours', e.target.value)} style={{ padding: '0.35rem 0.5rem', fontSize: '0.8rem' }} />
                                                                            </div>
                                                                            <div>
                                                                                {idx === 0 && <label style={{ fontSize: '0.65rem', color: '#5B6B70' }}>Qty</label>}
                                                                                <input type="number" className="input-field" value={app.quantity} onChange={e => updateEditAppliance(idx, 'quantity', e.target.value)} style={{ padding: '0.35rem 0.5rem', fontSize: '0.8rem' }} />
                                                                            </div>
                                                                            <div>
                                                                                {idx === 0 && <label style={{ fontSize: '0.65rem', color: '#5B6B70' }}>Duty</label>}
                                                                                <input type="number" className="input-field" value={app.dutyCycle} step="0.1" onChange={e => updateEditAppliance(idx, 'dutyCycle', e.target.value)} style={{ padding: '0.35rem 0.5rem', fontSize: '0.8rem' }} />
                                                                            </div>
                                                                            <button onClick={() => removeEditAppliance(idx)} style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '4px', color: '#C8202A', fontSize: '0.7rem', padding: '0.35rem 0.5rem', cursor: 'pointer', marginBottom: '1px' }}>✕</button>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}

                                                    {/* Actions Panel */}
                                                    {lead.proposals?.length > 0 && (
                                                        <div style={{ marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid #EEF2F1', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                                            <ReportScopeSelect lead={lead} />
                                                            <button
                                                                onClick={(e) => { e.stopPropagation(); setPreviewReportLead(lead); }}
                                                                className="btn-primary"
                                                                style={{ padding: '0.75rem 1.5rem', background: 'transparent', color: 'var(--color-primary)', border: '1px solid var(--color-primary)' }}
                                                            >
                                                                Preview report
                                                            </button>
                                                            <button
                                                                onClick={(e) => { e.stopPropagation(); handleSendReport(lead); }}
                                                                className="btn-primary"
                                                                disabled={renderingReportForLead?.id === lead.id}
                                                                style={{ padding: '0.75rem 1.5rem', background: lead.status === 'emailed' ? 'rgba(16, 185, 129, 0.1)' : 'var(--color-primary)', color: lead.status === 'emailed' ? '#1D7A4E' : 'white', border: lead.status === 'emailed' ? '1px solid #10b981' : 'none' }}
                                                            >
                                                                {renderingReportForLead?.id === lead.id ? 'Generating Engine PDF...' : lead.status === 'emailed' ? 'Emailed ✓ Send again' : 'Review & Send Report'}
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* COST ENGINE TAB (NEW) */}
                    {activeTab === 'costs' && (
                        <div className="animate-fade-in">
                            {/* Exchange Rate Status & Settings */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem', marginBottom: '2rem' }}>
                                {/* Status Card */}
                                <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.1) 0%, #FFFFFF 100%)', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                                    <h3 style={{ fontSize: '1.25rem', color: '#14212B', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <Activity size={20} color="var(--color-accent-emerald)" /> Bank Exchange Rate
                                    </h3>
                                    <div style={{ fontSize: '0.8rem', color: '#5B6B70', marginTop: '-0.5rem', marginBottom: '1rem' }}>
                                        USD selling rate from the Commercial Bank of Ethiopia website
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '0.5rem' }}>
                                        <div>
                                            <div style={{ fontSize: '0.85rem', color: '#3E4F55' }}>Market Rate (USD/ETB)</div>
                                            <div style={{ fontSize: '1.75rem', fontWeight: 700, color: '#14212B' }}>
                                                {exchangeRate ? Number(exchangeRate.rate_sell).toFixed(2) : '---'}
                                            </div>
                                        </div>
                                        <div style={{ textAlign: 'right' }}>
                                            <div style={{ fontSize: '0.85rem', color: '#3E4F55' }}>Effective Rate (Hedged)</div>
                                            <div style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--color-accent-emerald)' }}>
                                                {exchangeRate ? (Number(exchangeRate.rate_sell) * (1 + (localConstants.EXCHANGE_RATE_HEDGE_PERCENT / 100))).toFixed(2) : '---'}
                                            </div>
                                        </div>
                                    </div>
                                    <div style={{ fontSize: '0.75rem', color: '#5B6B70', marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                                        <span>
                                            Source: {exchangeRate?.source_url
                                                ? <a href={exchangeRate.source_url} target="_blank" rel="noreferrer" style={{ color: 'var(--color-accent-emerald)' }}>{exchangeRate.source}</a>
                                                : (exchangeRate?.source || '—')}
                                            {exchangeRate?.live === false && <span style={{ color: '#8A5A00' }}> · not live</span>}
                                        </span>
                                        {exchangeRate?.rate_date && <span>Bank rate date: {new Date(exchangeRate.rate_date).toLocaleDateString()}</span>}
                                        <span>Fetched: {exchangeRate ? new Date(exchangeRate.fetched_at).toLocaleString() : 'Never'}</span>
                                    </div>
                                    <button onClick={handleFetchRate} disabled={isFetchingRate} className="btn-secondary" style={{ marginTop: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                                        <RefreshCw size={16} /> {isFetchingRate ? 'Fetching from bank…' : 'Fetch latest rate from bank'}
                                    </button>
                                </div>

                                {/* Risk Settings Card */}
                                <div className="card" style={{ background: '#F8FAF9', border: '1px solid #EEF2F1' }}>
                                    <h3 style={{ fontSize: '1.25rem', color: '#14212B', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <Settings size={20} /> Risk & Volatility
                                    </h3>
                                    <div>
                                        <label className="label">Exchange Rate Hedge (%)</label>
                                        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                                            <input
                                                type="number"
                                                className="input-field"
                                                value={localConstants.EXCHANGE_RATE_HEDGE_PERCENT}
                                                onChange={(e) => handleChange('EXCHANGE_RATE_HEDGE_PERCENT', e.target.value)}
                                            />
                                            <span style={{ color: '#5B6B70', fontSize: '0.9rem' }}>
                                                Buffer added to base rate to protect against currency devaluation during procurement. default 15%.
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Equipment Cost Tables */}
                            <div style={{ display: 'grid', gap: '2rem' }}>
                                {costSettings.map(item => (
                                    <div key={item.id} className="card" style={{ padding: '1.5rem', background: '#F8FAF9' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.5rem', borderBottom: '1px solid #EEF2F1', paddingBottom: '1rem' }}>
                                            <h3 style={{ fontSize: '1.1rem', color: '#14212B', textTransform: 'uppercase', letterSpacing: '1px' }}>
                                                {EQUIPMENT_LABELS[item.equipment_type] || item.equipment_type.replace(/_/g, ' ')}
                                            </h3>
                                            <div style={{ color: 'var(--color-accent-electric-blue)', fontSize: '0.9rem' }}>
                                                Landed Cost Config
                                            </div>
                                        </div>

                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1.5rem' }}>
                                            <div>
                                                <label className="label">Import Cost (USD)</label>
                                                <input type="number" className="input-field" value={item.import_usd} onChange={(e) => handleCostSettingChange(item.id, 'import_usd', e.target.value)} />
                                            </div>
                                            <div>
                                                <label className="label">Shipping (USD)</label>
                                                <input type="number" className="input-field" value={item.shipping_usd} onChange={(e) => handleCostSettingChange(item.id, 'shipping_usd', e.target.value)} />
                                            </div>
                                            <div>
                                                <label className="label">Customs Duty (%)</label>
                                                <input type="number" className="input-field" value={item.customs_duty_percent} onChange={(e) => handleCostSettingChange(item.id, 'customs_duty_percent', e.target.value)} />
                                            </div>
                                            <div>
                                                <label className="label">Inland Transport (ETB)</label>
                                                <input type="number" className="input-field" value={item.inland_transport_etb} onChange={(e) => handleCostSettingChange(item.id, 'inland_transport_etb', e.target.value)} />
                                            </div>
                                        </div>

                                        <div style={{ marginTop: '1.5rem', paddingTop: '1.5rem', borderTop: '1px solid #EEF2F1', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                                <label className="label" style={{ marginBottom: 0 }}>Margin / Markup (%)</label>
                                                <input type="number" className="input-field" style={{ width: '100px' }} value={item.margin_percent} onChange={(e) => handleCostSettingChange(item.id, 'margin_percent', e.target.value)} />
                                            </div>
                                            <div style={{ textAlign: 'right' }}>
                                                <div style={{ fontSize: '0.8rem', color: '#5B6B70', marginBottom: '0.25rem' }}>Live Projections</div>

                                                {(() => {
                                                    const baseRate = exchangeRate ? Number(exchangeRate.rate_sell) : 0;
                                                    const hedge = Number(localConstants.EXCHANGE_RATE_HEDGE_PERCENT) || 0;
                                                    const effectiveRate = baseRate * (1 + (hedge / 100));

                                                    const importUsd = Number(item.import_usd) || 0;
                                                    const shippingUsd = Number(item.shipping_usd) || 0;
                                                    const dutyPercent = Number(item.customs_duty_percent) || 0;
                                                    const inlandEtb = Number(item.inland_transport_etb) || 0;
                                                    const handlingEtb = Number(item.port_handling_etb) || 0;
                                                    const marginPercent = Number(item.margin_percent) || 0;

                                                    // Helper to calc final cost
                                                    const getCost = (rate) => {
                                                        const importEtb = importUsd * rate;
                                                        const shippingEtb = shippingUsd * rate;
                                                        const dutyEtb = importEtb * (dutyPercent / 100);
                                                        const baseLanded = importEtb + shippingEtb + dutyEtb + inlandEtb + handlingEtb;
                                                        return baseLanded * (1 + (marginPercent / 100));
                                                    };

                                                    const bankCost = getCost(baseRate);
                                                    const hedgedCost = getCost(effectiveRate);

                                                    return (
                                                        <>
                                                            <div title={`Based on ${baseRate.toFixed(2)} ETB/USD`} style={{ fontSize: '0.9rem', color: '#3E4F55', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                                                                <span>Bank Rate:</span>
                                                                <span style={{ fontFamily: 'monospace' }}>{formatCurrency(bankCost)}</span>
                                                            </div>
                                                            <div title={`Based on ${effectiveRate.toFixed(2)} ETB/USD (Hedge: ${hedge}%)`} style={{ fontSize: '1.25rem', color: 'var(--color-accent-emerald)', fontWeight: 600, margin: '0.25rem 0' }}>
                                                                Hedged: {formatCurrency(hedgedCost)}
                                                            </div>
                                                        </>
                                                    );
                                                })()}

                                                <div style={{ fontSize: '0.75rem', color: '#5B6B70' }}>
                                                    Stored: {formatCurrency(
                                                        (() => {
                                                            switch (item.equipment_type) {
                                                                case 'pv_panel': return localConstants.COST_UNIT_PV_PANEL;
                                                                case 'battery_unit': return localConstants.COST_UNIT_BATTERY;
                                                                case 'inverter_1ph_5kw': return localConstants.COST_UNIT_INVERTER;
                                                                case 'inverter_3ph_15kw': return localConstants.COST_UNIT_INVERTER_3PH;
                                                                default: return 0;
                                                            }
                                                        })()
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                {costSettings.length === 0 && !loading && (
                                    <div style={{ padding: '2rem', textAlign: 'center', color: '#C8202A', border: '1px dashed #ef4444', borderRadius: '0.5rem' }}>
                                        Error: Cost Settings tables not found. Please run the SQL setup script.
                                    </div>
                                )}
                            </div>

                            {/* Action Bar */}
                            <div style={{ marginTop: '2rem', display: 'flex', justifyContent: 'flex-end', gap: '1rem', borderTop: '1px solid #DCE3E1', paddingTop: '1.5rem' }}>
                                <button onClick={saveCostSettings} disabled={loading} className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <Save size={18} /> Save Settings Only
                                </button>
                                <button onClick={handleRecalculateCosts} disabled={calculating} className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: calculating ? '#5B6B70' : 'var(--color-primary)' }}>
                                    <RefreshCw size={18} className={calculating ? 'animate-spin' : ''} />
                                    {calculating ? 'Running Cost Engine...' : 'Recalculate Unit Costs'}
                                </button>
                            </div>
                        </div>
                    )}

                    {/* BANKS TAB */}
                    {activeTab === 'banks' && (
                        <div className="animate-fade-in">
                            <div className="card" style={{ marginBottom: '2rem' }}>
                                <h3 style={{ fontSize: '1.25rem', color: '#14212B', marginBottom: '1rem' }}>Add New Bank Partner</h3>
                                <form onSubmit={handleAddBank} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr auto', gap: '1rem', alignItems: 'end' }}>
                                    <div>
                                        <label className="label">Bank Name</label>
                                        <input
                                            type="text"
                                            className="input-field"
                                            placeholder="e.g. CBE"
                                            value={newBank.name}
                                            onChange={e => setNewBank({ ...newBank, name: e.target.value })}
                                            required
                                        />
                                    </div>
                                    <div>
                                        <label className="label">Interest Rate (%)</label>
                                        <input
                                            type="number"
                                            step="0.1"
                                            className="input-field"
                                            placeholder="16.5"
                                            value={newBank.interest_rate}
                                            onChange={e => setNewBank({ ...newBank, interest_rate: e.target.value })}
                                            required
                                        />
                                    </div>
                                    <button type="submit" className="btn-primary" style={{ padding: '0.8rem 1.5rem' }}>Add Bank</button>
                                </form>
                            </div>

                            <h3 style={{ fontSize: '1.25rem', color: '#14212B', marginBottom: '1rem' }}>Active Bank Partners</h3>
                            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                    <thead style={{ background: '#EEF2F1' }}>
                                        <tr>
                                            <th style={{ padding: '1rem', textAlign: 'left', color: '#3E4F55' }}>Bank Name</th>
                                            <th style={{ padding: '1rem', textAlign: 'left', color: '#3E4F55' }}>Interest Rate</th>
                                            <th style={{ padding: '1rem', textAlign: 'right', color: '#3E4F55' }}>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {banks.map(bank => (
                                            <tr key={bank.id} style={{ borderTop: '1px solid #EEF2F1' }}>
                                                <td style={{ padding: '1rem', color: '#14212B' }}>{bank.name}</td>
                                                <td style={{ padding: '1rem', color: 'var(--color-accent)' }}>{bank.interest_rate}%</td>
                                                <td style={{ padding: '1rem', textAlign: 'right' }}>
                                                    <button
                                                        onClick={() => deleteBank(bank.id)}
                                                        style={{ background: 'transparent', border: 'none', color: '#C8202A', cursor: 'pointer' }}
                                                    >
                                                        Delete
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                        {banks.length === 0 && (
                                            <tr>
                                                <td colSpan="3" style={{ padding: '2rem', textAlign: 'center', color: '#5B6B70' }}>No banks found. Add one above.</td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* APPLIANCES CATALOG TAB */}
                    {activeTab === 'appliances' && (
                        <div className="animate-fade-in">
                            <div className="card" style={{ marginBottom: '2rem' }}>
                                <h3 style={{ fontSize: '1.25rem', color: '#14212B', marginBottom: '1rem' }}>Add New Appliance</h3>
                                <form onSubmit={handleAddAppliance} style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem', alignItems: 'end' }}>
                                    <div>
                                        <label className="label">Name</label>
                                        <input type="text" className="input-field" value={newAppliance.name} onChange={e => setNewAppliance({...newAppliance, name: e.target.value})} required />
                                    </div>
                                    <div>
                                        <label className="label">Watts</label>
                                        <input type="number" className="input-field" value={newAppliance.watts} onChange={e => setNewAppliance({...newAppliance, watts: e.target.value})} required />
                                    </div>
                                    <div>
                                        <label className="label">Hours</label>
                                        <input type="number" step="0.1" className="input-field" value={newAppliance.hours} onChange={e => setNewAppliance({...newAppliance, hours: e.target.value})} required />
                                    </div>
                                    <div>
                                        <label className="label">Duty Cycle (1.0 = 100%)</label>
                                        <input type="number" step="0.1" min="0.1" max="1" className="input-field" value={newAppliance.duty_cycle} onChange={e => setNewAppliance({...newAppliance, duty_cycle: e.target.value})} required />
                                    </div>
                                    <div>
                                        <label className="label">Start-up surge (× running)</label>
                                        <input type="number" step="0.5" min="1" max="10" className="input-field" placeholder="Auto from name" value={newAppliance.surge_factor} onChange={e => setNewAppliance({...newAppliance, surge_factor: e.target.value})} />
                                    </div>
                                    <div>
                                        <label className="label">User Type</label>
                                        <select className="input-field" value={newAppliance.user_type} onChange={e => setNewAppliance({...newAppliance, user_type: e.target.value})}>
                                            <option value="residential">Residential</option>
                                            <option value="sme">SME</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="label">Category ID</label>
                                        <input type="text" className="input-field" value={newAppliance.category_id} onChange={e => setNewAppliance({...newAppliance, category_id: e.target.value})} required />
                                    </div>
                                    <div>
                                        <label className="label">Category Label</label>
                                        <input type="text" className="input-field" value={newAppliance.category_label} onChange={e => setNewAppliance({...newAppliance, category_label: e.target.value})} required />
                                    </div>
                                    <button type="submit" className="btn-primary" style={{ padding: '0.8rem 1.5rem' }}>Add Appliance</button>
                                </form>
                            </div>

                            <h3 style={{ fontSize: '1.25rem', color: '#14212B', marginBottom: '1rem' }}>Active Catalog</h3>
                            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                    <thead style={{ background: '#EEF2F1' }}>
                                        <tr>
                                            <th style={{ padding: '1rem', textAlign: 'left', color: '#3E4F55' }}>User Type</th>
                                            <th style={{ padding: '1rem', textAlign: 'left', color: '#3E4F55' }}>Category</th>
                                            <th style={{ padding: '1rem', textAlign: 'left', color: '#3E4F55' }}>Name</th>
                                            <th style={{ padding: '1rem', textAlign: 'left', color: '#3E4F55' }}>Watts</th>
                                            <th style={{ padding: '1rem', textAlign: 'left', color: '#3E4F55' }}>Duty Cycle</th>
                                            <th style={{ padding: '1rem', textAlign: 'right', color: '#3E4F55' }}>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {(applianceCatalog || []).map(app => (
                                            <tr key={app.id} style={{ borderTop: '1px solid #EEF2F1' }}>
                                                <td style={{ padding: '1rem', color: '#5B6B70' }}>{app.user_type}</td>
                                                <td style={{ padding: '1rem', color: '#5B6B70' }}>{app.category_label}</td>
                                                <td style={{ padding: '1rem', color: '#14212B' }}>{app.name}</td>
                                                <td style={{ padding: '1rem', color: 'var(--color-accent)' }}>
                                                    {editingAppliance === app.id ? (
                                                        <input type="number" className="input-field" style={{ width: '80px', padding: '0.4rem' }} value={editValues.watts} onChange={e => setEditValues({...editValues, watts: e.target.value})} />
                                                    ) : (
                                                        `${app.watts}W`
                                                    )}
                                                </td>
                                                <td style={{ padding: '1rem', color: '#14212B' }}>
                                                    {editingAppliance === app.id ? (
                                                        <input type="number" step="0.1" min="0.1" max="1" className="input-field" style={{ width: '80px', padding: '0.4rem' }} value={editValues.duty_cycle} onChange={e => setEditValues({...editValues, duty_cycle: e.target.value})} />
                                                    ) : (
                                                        `${Math.round(app.duty_cycle * 100)}%`
                                                    )}
                                                </td>
                                                <td style={{ padding: '1rem', textAlign: 'right' }}>
                                                    {editingAppliance === app.id ? (
                                                        <>
                                                            <button onClick={() => saveEditAppliance(app.id)} style={{ background: 'transparent', border: 'none', color: '#1D7A4E', cursor: 'pointer', marginRight: '0.75rem' }}>Save</button>
                                                            <button onClick={() => setEditingAppliance(null)} style={{ background: 'transparent', border: 'none', color: '#5B6B70', cursor: 'pointer' }}>Cancel</button>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <button onClick={() => startEditAppliance(app)} style={{ background: 'transparent', border: 'none', color: '#14212B', cursor: 'pointer', marginRight: '0.75rem' }}>Edit</button>
                                                            <button onClick={() => deleteAppliance(app.id)} style={{ background: 'transparent', border: 'none', color: '#C8202A', cursor: 'pointer' }}>Delete</button>
                                                        </>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                        {(!applianceCatalog || applianceCatalog.length === 0) && (
                                            <tr>
                                                <td colSpan="6" style={{ padding: '2rem', textAlign: 'center', color: '#5B6B70' }}>No appliances found. Add one above.</td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* PARAMS TAB */}
                    {activeTab === 'params' && (
                        <div>
                            <div style={{ marginBottom: '1.5rem', padding: '1rem', border: '1px dashed var(--color-accent)', borderRadius: '0.5rem', background: 'rgba(234, 179, 8, 0.1)', display: 'flex', gap: '1rem', alignItems: 'center' }}>
                                <Info size={20} color="var(--color-accent)" />
                                <div style={{ fontSize: '0.9rem', color: '#3E4F55' }}>
                                    <strong>Note:</strong> Some parameters below (Cost Units) are managed automatically by the Cost Engine. Manual edits here may be overwritten.
                                </div>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
                                {Object.entries(localConstants).map(([key, value]) => (
                                    <div key={key} style={{ background: '#F8FAF9', padding: '1rem', borderRadius: '0.5rem' }}>
                                        <label className="label" style={{ color: '#3E4F55' }}>{formatLabel(key)}</label>
                                        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}>
                                            <input
                                                type="number"
                                                step="0.01"
                                                className="input-field"
                                                style={{ background: '#FFFFFF', color: '#14212B', border: '1px solid #DCE3E1' }}
                                                value={value}
                                                onChange={(e) => handleChange(key, e.target.value)}
                                            />
                                        </div>
                                        <small style={{ color: '#5B6B70', fontSize: '0.8rem', display: 'block', lineHeight: 1.4 }}>
                                            {DESCRIPTIONS[key] || "System parameter."}
                                        </small>
                                    </div>
                                ))}
                            </div>
                            <div style={{ marginTop: '2rem', display: 'flex', gap: '1rem', justifyContent: 'flex-end', borderTop: '1px solid #DCE3E1', paddingTop: '1rem' }}>
                                <button onClick={handleSave} className="btn-primary">Save Changes</button>
                            </div>
                        </div>
                    )}

                </div>
            </div>

            {/* Preview Report Modal */}
            {previewReportLead && previewReportLead.proposals?.[0]?.analysis_json && (
                <div style={{ position: 'fixed',  top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(15,26,34,0.62)', backdropFilter: 'blur(10px)', zIndex: 10000, overflowY: 'auto' }}>
                    <div style={{ position: 'sticky',  padding: '1rem', background: '#F4F6F5', borderBottom: '1px solid var(--color-border-glass)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 10001 }}>
                        <div style={{ color: '#14212B', fontWeight: 600 }}>Preview: {previewReportLead.name}'s Report</div>
                        <div style={{ display: 'flex', gap: '1rem' }}>
                            <ReportScopeSelect lead={previewReportLead} />
                            <button onClick={() => { handleSendReport(previewReportLead); setPreviewReportLead(null); }} className="btn-primary">Send This Report</button>
                            <button onClick={() => setPreviewReportLead(null)} className="btn-icon-only"><X size={24} color="#14212B" /></button>
                        </div>
                    </div>
                    {/* The real report pages, exactly as they will be sent, scaled to the screen */}
                    {(() => {
                        const lead = previewReportLead;
                        const aj = lead.proposals[0].analysis_json;
                        const { pages } = getReportType(scopeFor(lead));
                        const scale = Math.min(1, (window.innerWidth - 32) / 1000);
                        return (
                            <div style={{ padding: '1.5rem 0 3rem' }}>
                                <div style={{ width: 1000 * scale, height: (pages * 1414 + (pages - 1) * 24) * scale, margin: '0 auto', overflow: 'hidden' }}>
                                    <div className="rpt-preview" style={{ width: 1000, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
                                        <PDFReportTemplate
                                            reportId={`admin-pdf-preview-${lead.id}`}
                                            systemSize={aj.systemSize}
                                            financials={aj.financials}
                                            hourlyData={aj.hourlyData}
                                            clientName={lead.name}
                                            userType={lead.source}
                                            outageHours={aj.config?.outageHours || 4}
                                            quote={aj.quote}
                                            currency={aj.currency}
                                            config={aj.config}
                                            scope={scopeFor(lead)}
                                        />
                                    </div>
                                </div>
                            </div>
                        );
                    })()}
                </div>
            )}

            {/* Hidden Engine Node for PDF Generation — uses visibility:hidden so html2canvas can find it */}
            {renderingReportForLead && renderingReportForLead.proposals?.[0]?.analysis_json && (
                <div style={{
                    position: 'fixed',
                    
                    top: 0, left: 0,
                     
                    pointerEvents: 'none',
                    zIndex: -1,
                    overflow: 'hidden'
                }}>
                    <PDFReportTemplate
                        reportId={`admin-pdf-capture-${renderingReportForLead.id}`}
                        systemSize={renderingReportForLead.proposals[0].analysis_json.systemSize}
                        financials={renderingReportForLead.proposals[0].analysis_json.financials}
                        hourlyData={renderingReportForLead.proposals[0].analysis_json.hourlyData}
                        clientName={renderingReportForLead.name}
                        userType={renderingReportForLead.source}
                        outageHours={renderingReportForLead.proposals[0].analysis_json.config?.outageHours || 4}
                        quote={renderingReportForLead.proposals[0].analysis_json.quote}
                        currency={renderingReportForLead.proposals[0].analysis_json.currency}
                        config={renderingReportForLead.proposals[0].analysis_json.config}
                        scope={renderingScope}
                    />
                </div>
            )}
        </div>
    );
};

export default AdminPanel;
