/**
 * CRS Backup Power Calculator Logic
 * Version 1.0
 */

// Defaults based on standard engineering practices.
// Every number the sizing engine uses lives here so the Admin panel can override it.
export const DEFAULT_CONSTANTS = {
    // Solar Constants
    SYSTEM_EFFICIENCY: 0.85,
    DEPTH_OF_DISCHARGE: 0.90, // Lithium Ion assumed as "best tech"
    PEAK_SUN_HOURS: 5.5, // Average for Ethiopia
    INVERTER_OVERSIZE_FACTOR: 1.25, // 25% continuous headroom
    INVERTER_EFFICIENCY: 0.93, // DC -> AC conversion losses when running from battery
    INVERTER_SURGE_RATING: 2.0, // Inverter can deliver 2x its rating for a few seconds (motor starts)
    BATTERY_RESERVE_PERCENT: 10, // Extra margin for ageing / unexpected loads during an outage
    BATTERY_MAX_C_RATE: 1.0, // Max continuous discharge (kW per kWh of battery)
    MIN_PV_PANELS: 6, // Smallest array CRS installs
    MOTOR_SURGE_FACTOR: 3, // Default start-up multiplier for motor / compressor loads

    // Component Unit Specifications (for sizing)
    SPEC_PV_WATTAGE: 500, // 500W Panel
    SPEC_BATTERY_KWH: 5,   // 5kWh Battery Unit
    SPEC_INVERTER_KW: 5,   // 5kW Inverter Unit (1-Phase)
    SPEC_INVERTER_KW_3PH: 10, // 10kW Inverter Unit (3-Phase)

    // Component Unit Costs (ETB)
    COST_UNIT_PV_PANEL: 15000,
    COST_UNIT_BATTERY: 180000,
    COST_UNIT_INVERTER: 85000, // 5kW 1-Phase
    COST_UNIT_INVERTER_3PH: 250000, // 10kW 3-Phase Default

    // Other Costs
    COST_INSTALLATION_FLAT: 50000,
    MAINTENANCE_ANNUAL_SOLAR: 5000, // Fixed annual maintenance for cleaning etc

    // Grid / Comparison Logic
    GRID_PRICE_PER_KWH: 3, // Current Grid Tariff (Tier 1/2) - User can adjust
    GRID_INFLATION_RATE: 0.12, // Annual grid price increase

    // Financial Risk Management
    EXCHANGE_RATE_HEDGE_PERCENT: 15, // Buffer for exchange rate volatility (%)

    // Diesel Generator Comparison
    GEN_AUTO_SIZE: 1, // 1 = scale the generator UP for larger loads, 0 = always use the base generator below
    GEN_CAPEX: 650000, // Base generator cost (quality 10kVA silent diesel) - also the MINIMUM
    GEN_FUEL_CONSUMPTION_LPH: 3.5, // Base generator fuel use - also the MINIMUM
    GEN_BASE_KVA: 10, // Size of the base generator; larger loads scale cost and fuel from it
    GEN_POWER_FACTOR: 0.8, // kW = kVA x power factor
    GEN_MAX_LOADING: 0.8, // Don't plan to run a generator above 80% of rating
    GEN_IDLE_LPH_PER_KVA: 0.08, // Fuel burned per kVA just to keep running (no load)
    GEN_FUEL_L_PER_KWH: 0.27, // Extra fuel per kWh delivered
    GEN_MAINTENANCE_COST_PER_HOUR: 50,
    FUEL_PRICE_PER_LITER: 100, // Adjusted market rate
    INFLATION_RATE: 0.15, // Fuel inflation

    // Investment appraisal
    DISCOUNT_RATE: 0.15 // Used for net present value of savings
};

const STANDARD_GEN_KVA = [5, 7.5, 10, 12.5, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125, 150, 200, 250, 300, 400, 500];

/**
 * Diesel generator that would be needed for the same backed-up load.
 * The base generator (GEN_BASE_KVA, GEN_CAPEX, GEN_FUEL_CONSUMPTION_LPH) is the MINIMUM.
 * Larger loads: kVA = peak kW / (power factor x max loading), rounded up to a standard size,
 * cost and fuel scale up from the base in proportion to kVA
 * (fuel also never below idle burn + fuel per kWh x average outage load).
 */
export function sizeGenerator(systemSize, outageHoursPerDay, constants = DEFAULT_CONSTANTS) {
    const c = { ...DEFAULT_CONSTANTS, ...constants };
    if (!c.GEN_AUTO_SIZE) {
        return { kva: c.GEN_BASE_KVA, capex: c.GEN_CAPEX, fuelLph: c.GEN_FUEL_CONSUMPTION_LPH, avgLoadKw: null, autoSized: false };
    }
    const peakKw = (systemSize.peakPowerW || 0) / 1000;
    const neededKva = peakKw / (c.GEN_POWER_FACTOR * c.GEN_MAX_LOADING);
    const minKva = Math.max(c.GEN_BASE_KVA, neededKva);
    const kva = STANDARD_GEN_KVA.find(s => s >= minKva - 1e-9) ?? Math.ceil(minKva / 50) * 50;
    const scale = kva / c.GEN_BASE_KVA; // 1 for the base generator, >1 for larger loads

    const hours = Math.max(0, Number(outageHoursPerDay) || 0);
    const backupWh = systemSize.backupEnergyWh ?? ((systemSize.totalDailyEnergyWh || 0) * hours / 24);
    const avgLoadKw = hours > 0 ? (backupWh / 1000) / hours : 0;
    const loadBasedLph = c.GEN_IDLE_LPH_PER_KVA * kva + c.GEN_FUEL_L_PER_KWH * avgLoadKw;
    const fuelLph = Math.max(c.GEN_FUEL_CONSUMPTION_LPH * scale, loadBasedLph);

    return {
        kva,
        capex: Math.round(Math.max(c.GEN_CAPEX, c.GEN_CAPEX * scale)),
        fuelLph: Number(fuelLph.toFixed(2)),
        avgLoadKw: Number(avgLoadKw.toFixed(2)),
        autoSized: true
    };
}

// Appliances with motors or compressors draw several times their rated power when they start.
const MOTOR_KEYWORDS = ['pump', 'fridge', 'refrigerator', 'freezer', 'compressor', 'air condition', 'a/c', 'washing', 'grinder', 'blender', 'motor', 'drill', 'mixer', 'fan'];

/**
 * Start-up multiplier for a load. Uses the item's own `surgeFactor` if set,
 * otherwise guesses from the name (motor loads -> MOTOR_SURGE_FACTOR, everything else -> 1).
 */
export function getSurgeFactor(item, constants = DEFAULT_CONSTANTS) {
    if (item.surgeFactor !== undefined && item.surgeFactor !== null && Number(item.surgeFactor) > 0) {
        return Number(item.surgeFactor);
    }
    const name = (item.name || '').toLowerCase();
    return MOTOR_KEYWORDS.some(k => name.includes(k)) ? (constants.MOTOR_SURGE_FACTOR ?? 3) : 1;
}

/**
 * Share of connected load expected to run at the same moment.
 * Falls smoothly from 0.90 (1 unit) to a floor of 0.60 (16+ units)
 * instead of the old 0.85 -> 0.70 jump at the 4th appliance.
 */
export function getCoincidenceFactor(applianceCount) {
    if (applianceCount <= 1) return 0.9;
    return Math.max(0.6, 0.9 - 0.02 * (applianceCount - 1));
}

const num = (v, fallback = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
};

/**
 * Sizes PV, battery and inverter.
 *
 * Inputs per load: watts, quantity, hours (DAILY runtime), dutyCycle,
 * optional surgeFactor, optional backup (false = not powered during outages),
 * optional backupHours (hours it runs during an outage; defaults to min(hours, outageHours)).
 *
 * - PV is sized from real DAILY energy.
 * - Battery is sized from the energy the loads actually draw during the outage window.
 * - Inverter covers continuous peak + 25% AND the start-up surge of the largest motor.
 */
export function calculateSystemSize(loadProfile, outageHours, phase = 'unknown', constants = DEFAULT_CONSTANTS) {
    const c = { ...DEFAULT_CONSTANTS, ...constants };
    const outage = Math.max(0, num(outageHours));

    const loads = (loadProfile || []).map(item => ({
        name: item.name || 'Load',
        watts: Math.max(0, num(item.watts)),
        quantity: Math.max(0, num(item.quantity, 1)),
        hours: Math.min(24, Math.max(0, num(item.hours))),
        dutyCycle: item.dutyCycle !== undefined ? Math.min(1, Math.max(0, num(item.dutyCycle, 1))) : 1.0,
        backup: item.backup !== false,
        backupHours: item.backupHours,
        surgeFactor: getSurgeFactor(item, c)
    }));

    // 1. Daily energy (Wh), outage energy (Wh) and connected load (W)
    let totalDailyEnergyWh = 0;
    let backupEnergyWh = 0;
    let rawPeakPowerW = 0;
    let backupRawPeakW = 0;

    loads.forEach(item => {
        const runningW = item.watts * item.quantity;
        totalDailyEnergyWh += runningW * item.hours * item.dutyCycle;
        rawPeakPowerW += runningW;

        if (item.backup) {
            const hoursInOutage = item.backupHours !== undefined && item.backupHours !== null
                ? Math.min(outage, Math.max(0, num(item.backupHours)))
                : Math.min(outage, item.hours);
            backupEnergyWh += runningW * hoursInOutage * item.dutyCycle;
            backupRawPeakW += runningW;
        }
    });

    // 2. Coincident peak, never below the largest single appliance
    const applianceCount = loads.reduce((acc, item) => acc + item.quantity, 0);
    const coincidenceFactor = getCoincidenceFactor(applianceCount);
    const backupLoads = loads.filter(l => l.backup && l.quantity > 0);
    const maxSingleLoad = backupLoads.length > 0 ? Math.max(...backupLoads.map(i => i.watts)) : 0;
    const peakPowerW = Math.max(backupRawPeakW * coincidenceFactor, maxSingleLoad);

    // 3. Motor start-up: biggest surge on top of everything else that is running
    let surgePowerW = peakPowerW;
    backupLoads.forEach(item => {
        if (item.surgeFactor > 1) {
            const startW = item.watts * item.surgeFactor;
            surgePowerW = Math.max(surgePowerW, peakPowerW - item.watts + startW);
        }
    });

    // 4. PV: daily energy / (sun hours x efficiency)
    const requiredPVKw = (totalDailyEnergyWh / 1000) / (c.PEAK_SUN_HOURS * c.SYSTEM_EFFICIENCY);
    const numPanels = Math.max(c.MIN_PV_PANELS, Math.ceil((requiredPVKw * 1000) / c.SPEC_PV_WATTAGE));
    const displayedPvKw = (numPanels * c.SPEC_PV_WATTAGE) / 1000;

    // 5. Battery: outage energy / (DoD x inverter efficiency) + reserve,
    //    and big enough to deliver the peak without exceeding its C-rate.
    const energyBasedKwh = ((backupEnergyWh / 1000) / (c.DEPTH_OF_DISCHARGE * c.INVERTER_EFFICIENCY)) * (1 + c.BATTERY_RESERVE_PERCENT / 100);
    const powerBasedKwh = c.BATTERY_MAX_C_RATE > 0 ? (peakPowerW / 1000) / c.BATTERY_MAX_C_RATE : 0;
    const requiredBatteryKwh = outage > 0 ? Math.max(energyBasedKwh, powerBasedKwh) : 0;
    const moduleKwh = c.SPEC_BATTERY_KWH;
    const numBatteries = Math.max(1, Math.ceil(requiredBatteryKwh / moduleKwh - 1e-9));
    const finalBatteryKwh = numBatteries * moduleKwh;

    // 6. Inverter: max(continuous x 1.25, surge / surge rating), rounded to unit size
    const continuousKw = (peakPowerW / 1000) * c.INVERTER_OVERSIZE_FACTOR;
    const surgeKw = (surgePowerW / 1000) / c.INVERTER_SURGE_RATING;
    const requiredInverterKw = Math.max(continuousKw, surgeKw);

    const is3Phase = phase === '3-phase';
    const unitSize = is3Phase ? c.SPEC_INVERTER_KW_3PH : c.SPEC_INVERTER_KW;
    const numInverters = Math.max(1, Math.ceil(requiredInverterKw / unitSize - 1e-9));
    const finalInverterKw = numInverters * unitSize;

    return {
        totalDailyEnergyWh,
        backupEnergyWh,
        peakPowerW, // Coincident peak of loads kept on during outages
        surgePowerW,
        coincidenceFactor,
        loads,
        requirements: {
            pvKw: Number(requiredPVKw.toFixed(2)),
            batteryKwh: Number(requiredBatteryKwh.toFixed(2)),
            inverterKw: Number(requiredInverterKw.toFixed(2))
        },
        recommended: {
            pvKw: Number(displayedPvKw.toFixed(2)), // Actual PV installed
            batteryKwh: finalBatteryKwh,
            inverterKw: finalInverterKw,
            is3Phase: is3Phase,
            units: {
                panels: numPanels,
                batteries: numBatteries,
                inverters: numInverters
            }
        }
    };
}

export function calculateFinancials(systemSize, userInputs, constantsIn = DEFAULT_CONSTANTS) {
    const constants = { ...DEFAULT_CONSTANTS, ...constantsIn };
    const { units, pvKw, is3Phase } = systemSize.recommended;
    const { outageHoursPerDay } = userInputs;

    // 1. CAPEX: Solar System
    const costPV = units.panels * constants.COST_UNIT_PV_PANEL;
    const costBattery = units.batteries * constants.COST_UNIT_BATTERY;

    // Choose Inverter Cost based on Phase
    const costInverter = units.inverters * (is3Phase ? constants.COST_UNIT_INVERTER_3PH : constants.COST_UNIT_INVERTER);

    const totalCapexSolar = costPV + costBattery + costInverter + constants.COST_INSTALLATION_FLAT;

    // 2. CAPEX: Diesel Generator (sized to the same load)
    const generator = sizeGenerator(systemSize, outageHoursPerDay, constants);
    const totalCapexDiesel = generator.capex;

    // 3. Operational Costs (OPEX) Setup
    const dailyLoadKwh = systemSize.totalDailyEnergyWh / 1000;
    const annualLoadKwh = dailyLoadKwh * 365;

    // Diesel Scenario:
    // - Outage Consumption: Covered by Diesel
    // - Normal Consumption: Covered by Grid
    const dailyOutageKwh = systemSize.backupEnergyWh !== undefined
        ? systemSize.backupEnergyWh / 1000 // Energy actually used during outages
        : (outageHoursPerDay / 24) * dailyLoadKwh; // Approximation for old saved results
    const annualOutageKwh = dailyOutageKwh * 365;
    const annualGridKwh_DieselScenario = annualLoadKwh - annualOutageKwh;

    const dailyFuelLiters = generator.fuelLph * outageHoursPerDay;
    const annualFuelCostStart = dailyFuelLiters * 365 * constants.FUEL_PRICE_PER_LITER;
    const annualGenMaintenance = outageHoursPerDay * 365 * constants.GEN_MAINTENANCE_COST_PER_HOUR;

    // Solar Scenario:
    // - Generation: Covered by Solar
    // - Deficit: Covered by Grid (Residual)
    // - Outage: Covered by Battery (already paid for in Capex)
    const annualSolarGenKwh = pvKw * constants.PEAK_SUN_HOURS * constants.SYSTEM_EFFICIENCY * 365; // Simple Self-Consumption Model
    const annualGridKwh_SolarScenario = Math.max(0, annualLoadKwh - annualSolarGenKwh);

    let cumulativeSolar = totalCapexSolar;
    let cumulativeDiesel = totalCapexDiesel;

    const comparisonData = [];

    // YEAR 0
    comparisonData.push({
        year: 0,
        Solar: Math.round(cumulativeSolar),
        Diesel: Math.round(cumulativeDiesel),
        SolarYearly: 0,
        DieselYearly: 0
    });

    for (let year = 1; year <= 7; year++) {
        // Inflation factors
        const gridRate = Math.pow(1 + constants.GRID_INFLATION_RATE, year - 1);
        const fuelRate = Math.pow(1 + constants.INFLATION_RATE, year - 1);

        // --- Diesel Path Costs ---
        // 1. Grid Bill
        const gridCostDiesel = annualGridKwh_DieselScenario * constants.GRID_PRICE_PER_KWH * gridRate;
        // 2. Generator OpEx (Fuel + Maint)
        const genCost = (annualFuelCostStart * fuelRate) + annualGenMaintenance;
        const yearlyDiesel = gridCostDiesel + genCost;

        cumulativeDiesel += yearlyDiesel;

        // --- Solar Path Costs ---
        // 1. Residual Grid Bill
        const gridCostSolar = annualGridKwh_SolarScenario * constants.GRID_PRICE_PER_KWH * gridRate;
        // 2. Maintenance
        const yearlySolar = constants.MAINTENANCE_ANNUAL_SOLAR + gridCostSolar;

        cumulativeSolar += yearlySolar;

        comparisonData.push({
            year,
            Solar: Math.round(cumulativeSolar),
            Diesel: Math.round(cumulativeDiesel),
            SolarYearly: Math.round(yearlySolar),
            DieselYearly: Math.round(yearlyDiesel)
        });
    }

    // ROI
    const roiEntry = comparisonData.find(y => y.Solar < y.Diesel);
    const roiYears = roiEntry ? roiEntry.year : "7+";

    // Payback in months (straight-line within the crossover year)
    let paybackMonths = null;
    for (let i = 1; i < comparisonData.length; i++) {
        const prevGap = comparisonData[i - 1].Solar - comparisonData[i - 1].Diesel;
        const gap = comparisonData[i].Solar - comparisonData[i].Diesel;
        if (prevGap <= 0) { paybackMonths = 0; break; }
        if (gap <= 0) {
            paybackMonths = Math.round(((i - 1) + prevGap / (prevGap - gap)) * 12);
            break;
        }
    }

    // Savings: diesel path minus solar path
    const year1Savings = comparisonData[1].DieselYearly - comparisonData[1].SolarYearly;
    const monthlySavingsYear1 = Math.round(year1Savings / 12);
    let npvSavings = -(totalCapexSolar - totalCapexDiesel);
    for (let y = 1; y < comparisonData.length; y++) {
        npvSavings += (comparisonData[y].DieselYearly - comparisonData[y].SolarYearly) / Math.pow(1 + constants.DISCOUNT_RATE, y);
    }

    // --- REPORTING METRICS ---
    // 1. Operational Cost Snapshot (Year 3)
    // Year 3 is 2 years of inflation after Year 1 base
    const gridRateY3 = Math.pow(1 + constants.GRID_INFLATION_RATE, 2);
    const fuelRateY3 = Math.pow(1 + constants.INFLATION_RATE, 2);

    const year3GridCostDiesel = annualGridKwh_DieselScenario * constants.GRID_PRICE_PER_KWH * gridRateY3;
    const year3GenCost = (dailyFuelLiters * 365 * constants.FUEL_PRICE_PER_LITER * fuelRateY3) + annualGenMaintenance;
    const year3TotalDiesel = Math.round(year3GridCostDiesel + year3GenCost);

    const year3GridCostSolar = annualGridKwh_SolarScenario * constants.GRID_PRICE_PER_KWH * gridRateY3;
    const year3TotalSolar = Math.round(constants.MAINTENANCE_ANNUAL_SOLAR + year3GridCostSolar);

    // 2. Utility Bill Savings (Year 1 Estimate)
    const annualBillSavings = Math.round((annualGridKwh_DieselScenario - annualGridKwh_SolarScenario) * constants.GRID_PRICE_PER_KWH);

    // 3. Solar Fraction / Self-Sufficiency
    let solarFraction = 100;
    if (annualLoadKwh > 0) {
        solarFraction = Math.min(100, Math.round(((annualLoadKwh - annualGridKwh_SolarScenario) / annualLoadKwh) * 100));
    }

    // 4. TCO 5 Years
    // Force explicit summation to be sure and clear
    // Solar TCO = Capex + (Maintenance * 5) + (Residual Grid * 5 corrected for inflation)
    const tco5YearSolar = comparisonData.find(d => d.year === 5)?.Solar || (totalCapexSolar + (constants.MAINTENANCE_ANNUAL_SOLAR * 5));
    const tco5YearDiesel = comparisonData.find(d => d.year === 5)?.Diesel || 0;

    return {
        capexSolar: totalCapexSolar,
        capexDiesel: totalCapexDiesel,
        // Detailed Breakdown
        panelCost: costPV,
        batteryCost: costBattery,
        inverterCost: costInverter,
        installationCost: constants.COST_INSTALLATION_FLAT,
        roiYears,
        paybackMonths,
        monthlySavingsYear1,
        npvSavings: Math.round(npvSavings),
        generator,
        comparisonData,
        analysis: {
            year3TotalDiesel,
            year3TotalSolar,
            annualBillSavings,
            solarFraction,
            tco5YearSolar,
            tco5YearDiesel
        }
    };
}

export function calculateHourlyEnergy(systemSize, totalDailyLoadWh, userType = 'residential', appliances = [], constants = DEFAULT_CONSTANTS) {
    const { pvKw, batteryKwh } = systemSize.recommended;
    const c = { ...DEFAULT_CONSTANTS, ...constants };
    const hourlyData = [];

    // Simulation state
    const batteryCapacityWh = batteryKwh * 1000;
    const minSoCWh = batteryCapacityWh * (1 - c.DEPTH_OF_DISCHARGE); // Never discharge below the DoD limit
    let batterySoC = Math.max(batteryCapacityWh * 0.5, minSoCWh); // Start at 50% capacity (in Wh)

    // Detect Profile
    let distribution = [];
    let note = "";

    // Check for Coffee Shop indicators (SME + Espresso/Comm Fridge/Grinder)
    const isCoffeeShop = userType === 'sme' && appliances.some(a =>
        a.name.toLowerCase().includes('espresso') ||
        a.name.toLowerCase().includes('grinder') ||
        a.name.toLowerCase().includes('restaurant')
    );

    if (isCoffeeShop) {
        // COFFEE SHOP / RESTAURANT PROFILE
        // High traffic: Morning (8-10), Noon (12-14), Late (17-20)
        note = "Assumption: Coffee Shop / Restaurant Profile (Peaks at Breakfast, Lunch, Dinner)";
        distribution = [
            0.01, 0.01, 0.01, 0.01, 0.01, 0.02, // 0-5 (Closed)
            0.04, 0.06, 0.08, 0.08, 0.06, 0.05, // 6-11 (Morning Rush 8-10)
            0.07, 0.09, 0.09, 0.06, 0.05, 0.07, // 12-17 (Lunch Peak 12-14)
            0.09, 0.09, 0.07, 0.04, 0.02, 0.01  // 18-23 (Dinner/Evening Peak 18-20, then close)
        ];
    } else if (userType === 'sme') {
        // STANDARD OFFICE / RETAIL PROFILE
        // Flat curve during business hours (9-17)
        note = "Assumption: Commercial Office / Retail Profile (Steady Day Usage 9am-5pm)";
        distribution = [
            0.02, 0.02, 0.02, 0.02, 0.02, 0.03, // 0-5 (Base load)
            0.05, 0.08, 0.10, 0.10, 0.10, 0.10, // 6-11 (Open 8/9am -> High Flat)
            0.10, 0.10, 0.10, 0.10, 0.10, 0.05, // 12-17 (High Flat -> Close 5pm)
            0.03, 0.02, 0.02, 0.02, 0.02, 0.02  // 18-23 (Closed)
        ];
    } else {
        // RESIDENTIAL PROFILE (Default)
        // Morning rise, Day dip, Evening Peak
        note = "Assumption: Residential Profile (Morning & Evening Peaks)";
        distribution = [
            0.02, 0.02, 0.02, 0.02, 0.02, 0.04, // 0-5
            0.08, 0.10, 0.06, 0.04, 0.03, 0.03, // 6-11
            0.03, 0.03, 0.03, 0.04, 0.05, 0.08, // 12-17
            0.10, 0.10, 0.08, 0.06, 0.04, 0.03  // 18-23
        ];
    }

    // Normalize distribution to ensures sum is exactly 1.0 reduces drift
    const sumDist = distribution.reduce((a, b) => a + b, 0);
    const normalizedDist = distribution.map(v => v / sumDist);

    for (let i = 0; i < 24; i++) {
        // 1. Calculate Solar Generation for this hour (Simple Gaussian centered at 13:00)
        // Peak is roughly pvKw (derated slightly for realism 85%)
        const hourOffset = i - 13;
        const sigma = 2.5; // Spread of sunlight
        const solarIntensity = Math.exp(-0.5 * (hourOffset / sigma) ** 2);
        const solarGenWh = (pvKw * 1000 * c.SYSTEM_EFFICIENCY) * solarIntensity;

        // 2. Calculate Load for this hour
        const baseLoadWh = totalDailyLoadWh * normalizedDist[i];
        let loadWh = baseLoadWh;

        // 3. Battery Logic
        let netEnergy = solarGenWh - loadWh;
        let gridImport = 0;
        let gridExport = 0;
        let batteryFlow = 0; // +Charging, -Discharging

        if (netEnergy > 0) {
            // Surplus -> Charge Battery
            const spaceInBattery = batteryCapacityWh - batterySoC;
            const chargeAmount = Math.min(netEnergy, spaceInBattery);
            batterySoC += chargeAmount;
            batteryFlow = chargeAmount;

            // Remaining -> Grid Export / Wasted
            gridExport = netEnergy - chargeAmount;
        } else {
            // Deficit -> Discharge Battery
            const deficit = Math.abs(netEnergy);
            const energyAvailable = Math.max(0, batterySoC - minSoCWh); // Stop at the DoD floor
            const dischargeAmount = Math.min(deficit, energyAvailable);
            batterySoC -= dischargeAmount;
            batteryFlow = -dischargeAmount;

            // Remaining -> Grid Import / Generator
            gridImport = deficit - dischargeAmount;
        }

        hourlyData.push({
            hour: `${i}:00`,
            solar: Math.round(solarGenWh),
            load: Math.round(loadWh),
            batteryState: Math.round((batterySoC / batteryCapacityWh) * 100), // %
            batteryFlow: Math.round(batteryFlow),
            gridImport: Math.round(gridImport),
            gridExport: Math.round(gridExport)
        });
    }

    return {
        data: hourlyData,
        note
    };
}

export function checkOptimality(systemSize, outageHours, constants = DEFAULT_CONSTANTS) {
    const c = { ...DEFAULT_CONSTANTS, ...constants };
    const { pvKw, batteryKwh, inverterKw } = systemSize.recommended;
    const warnings = [];

    const usableBatteryKwh = batteryKwh * c.DEPTH_OF_DISCHARGE * c.INVERTER_EFFICIENCY;
    const peakLoadKw = (systemSize.peakPowerW || 0) / 1000;
    const backupKwh = (systemSize.backupEnergyWh ?? (peakLoadKw * 1000 * outageHours)) / 1000;

    // 1. Battery: energy needed during the outage vs usable energy
    if (backupKwh > usableBatteryKwh) {
        warnings.push({
            type: 'warning',
            message: `Battery size (${batteryKwh} kWh) is tight for ${outageHours} hours with the selected loads. Consider reducing load or adding a battery module.`
        });
    } else {
        const hoursAtPeak = peakLoadKw > 0 ? usableBatteryKwh / peakLoadKw : Infinity;
        warnings.push({
            type: 'success',
            message: hoursAtPeak >= outageHours
                ? `Battery covers ${outageHours} hours even if everything runs at once.`
                : `Battery covers ${outageHours} hours of normal use (about ${hoursAtPeak.toFixed(1)} h if everything runs at once).`
        });
    }

    // 2. Solar recharge
    const dailyGenKwh = pvKw * c.PEAK_SUN_HOURS * c.SYSTEM_EFFICIENCY;
    if (dailyGenKwh < usableBatteryKwh) {
        warnings.push({
            type: 'warning',
            message: `Solar Array (${pvKw} kW) may struggle to fully recharge the battery in one day after a full drain.`
        });
    } else {
        warnings.push({
            type: 'success',
            message: `Solar Array is sized to recharge the battery within a day.`
        });
    }

    // 3. Inverter headroom
    if (peakLoadKw > 0) {
        const headroom = (inverterKw - peakLoadKw) / peakLoadKw;
        if (headroom < 0.2) {
            warnings.push({
                type: 'warning',
                message: `Inverter (${inverterKw} kW) is running close to capacity. Avoid adding more heavy appliances.`
            });
        }
    }

    // 4. Grid dependency
    if (dailyGenKwh > (systemSize.totalDailyEnergyWh / 1000) * 1.5) {
        warnings.push({
            type: 'info',
            message: `System generates significantly more energy than daily use. You will reduce your grid bill to near zero.`
        });
    }

    return warnings;
}
