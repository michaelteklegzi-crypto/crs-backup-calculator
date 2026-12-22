import { describe, it, expect } from 'vitest';
import {
    SYSTEM_TYPES,
    pvSystemEfficiency,
    resolveSite,
    calculateSystemSize,
    calculateFinancials,
    calculateHourlyEnergy,
    phaseFootnote,
    localizeConstants,
    checkOptimality,
    getSurgeFactor,
    getCoincidenceFactor,
    DEFAULT_CONSTANTS as C
} from './logic';

const load = (name, watts, quantity, hours, dutyCycle = 1, extra = {}) => ({ name, watts, quantity, hours, dutyCycle, ...extra });

// Same as the "3-Bedroom Villa" preset in GuidedCalculator.jsx
const VILLA = [
    load('LED Bulbs (Pack)', 100, 1, 6),
    load('WiFi Router', 15, 1, 24),
    load('Refrigerator', 200, 1, 24, 0.3),
    load('LCD TV', 150, 2, 4),
    load('Water Pump', 750, 1, 1),
    load('Electric Kettle', 2000, 1, 0.5)
];

// Same as the "Small Apartment" preset
const APARTMENT = [
    load('LED Bulbs (Pack)', 40, 1, 5),
    load('WiFi Router', 10, 1, 24),
    load('Refrigerator', 150, 1, 24, 0.3),
    load('LCD TV', 100, 1, 4)
];

describe('helpers', () => {
    it('detects motor loads for surge', () => {
        expect(getSurgeFactor({ name: 'Water Pump' })).toBe(5);
        expect(getSurgeFactor({ name: 'Refrigerator (Large)' })).toBe(5);
        expect(getSurgeFactor({ name: 'Washing Machine' })).toBe(3);
        expect(getSurgeFactor({ name: 'Electric Kettle' })).toBe(1);
        expect(getSurgeFactor({ name: 'Borehole pump', surge_factor: 6 })).toBe(6);
        expect(getSurgeFactor({ name: 'LED Bulbs' })).toBe(1);
        expect(getSurgeFactor({ name: 'LED Bulbs', surgeFactor: 2 })).toBe(2);
    });

    it('coincidence factor falls smoothly and has a floor', () => {
        expect(getCoincidenceFactor(1)).toBe(0.9);
        expect(getCoincidenceFactor(4)).toBeCloseTo(0.84);
        expect(getCoincidenceFactor(50)).toBe(0.6);
    });
});

describe('calculateSystemSize', () => {
    it('uses real daily hours for daily energy', () => {
        const s = calculateSystemSize(VILLA, 4, '1-phase', C);
        // 600 + 360 + 1440 + 1200 + 750 + 1000
        expect(s.totalDailyEnergyWh).toBe(5350);
    });

    it('sizes the battery from energy used during the outage, not peak x hours', () => {
        const s = calculateSystemSize(VILLA, 4, '1-phase', C);
        // LED 400 + router 60 + fridge 240 + TV 1200 + pump 750 + kettle 1000
        expect(s.backupEnergyWh).toBe(3650);
        // 3.65 / (0.9 DoD * 0.93 inverter * 0.80 end-of-life) = 5.45 kWh -> two 5 kWh modules
        expect(s.requirements.batteryKwh).toBeCloseTo(5.45, 2);
        expect(s.recommended.batteryKwh).toBe(10);
    });

    it('battery grows with outage duration', () => {
        const short = calculateSystemSize(VILLA, 1, '1-phase', C).recommended.batteryKwh;
        const long = calculateSystemSize(VILLA, 12, '1-phase', C).recommended.batteryKwh;
        expect(long).toBeGreaterThan(short);
    });

    it('excludes loads marked backup: false from the battery', () => {
        const withKettle = calculateSystemSize(VILLA, 4, '1-phase', C);
        const noKettle = calculateSystemSize(
            VILLA.map(l => (l.name === 'Electric Kettle' ? { ...l, backup: false } : l)),
            4, '1-phase', C
        );
        expect(noKettle.backupEnergyWh).toBe(withKettle.backupEnergyWh - 1000);
        expect(noKettle.totalDailyEnergyWh).toBe(withKettle.totalDailyEnergyWh);
    });

    it('inverter covers motor start-up surge', () => {
        const pumpOnly = [load('Borehole Pump', 2200, 1, 2)];
        const s = calculateSystemSize(pumpOnly, 4, '1-phase', C);
        // continuous 2.2 * 1.25 = 2.75 kW, surge (2.2 * 5) / 2 = 5.5 kW -> two 5 kW units
        expect(s.requirements.inverterKw).toBeCloseTo(5.5, 2);
        expect(s.recommended.inverterKw).toBe(10);

        const smallPump = [load('Borehole Pump', 1500, 1, 2)];
        // surge (1.5 * 5) / 2 = 3.75 kW -> one 5 kW unit
        expect(calculateSystemSize(smallPump, 4, '1-phase', C).recommended.inverterKw).toBe(5);
    });

    it('rounds 3-phase inverters to the 3-phase unit size', () => {
        const s = calculateSystemSize(VILLA, 4, '3-phase', C);
        expect(s.recommended.is3Phase).toBe(true);
        expect(s.recommended.inverterKw % C.SPEC_INVERTER_KW_3PH).toBe(0);
    });

    it('3-phase: three-phase inverter price and at least 3 battery packs', () => {
        const one = calculateSystemSize(APARTMENT, 2, '1-phase', C);
        const three = calculateSystemSize(APARTMENT, 2, '3-phase', C);
        expect(one.recommended.units.batteries).toBeLessThan(3);
        expect(three.recommended.units.batteries).toBe(C.MIN_BATTERIES_3PH);
        expect(three.recommended.batteryKwh).toBe(C.MIN_BATTERIES_3PH * C.SPEC_BATTERY_KWH);
        expect(three.recommended.minBatteriesApplied).toBe(true);
        const fin3 = calculateFinancials(three, { outageHoursPerDay: 2 }, C);
        expect(fin3.inverterCost).toBe(three.recommended.units.inverters * C.COST_UNIT_INVERTER_3PH);
        expect(fin3.batteryCost).toBe(C.MIN_BATTERIES_3PH * C.COST_UNIT_BATTERY);
        // A large 3-phase load already above the minimum is unchanged by it
        const big = calculateSystemSize(VILLA, 12, '3-phase', C);
        expect(big.recommended.units.batteries).toBeGreaterThanOrEqual(C.MIN_BATTERIES_3PH);
    });

    it('unknown phase is priced as single phase, with a footnote', () => {
        const unknown = calculateSystemSize(VILLA, 4, 'unknown', C);
        const single = calculateSystemSize(VILLA, 4, '1-phase', C);
        expect(unknown.recommended).toMatchObject({ is3Phase: false, phaseAssumed: true });
        expect(unknown.recommended.inverterKw).toBe(single.recommended.inverterKw);
        expect(calculateFinancials(unknown, { outageHoursPerDay: 4 }, C).capexSolar).toBe(calculateFinancials(single, { outageHoursPerDay: 4 }, C).capexSolar);
        expect(phaseFootnote(unknown, C)).toMatch(/single-phase.*revised upward.*at least 3 battery packs/);
        expect(phaseFootnote(single, C)).toBeNull();
        expect(phaseFootnote(calculateSystemSize(VILLA, 4, '3-phase', C), C)).toBeNull();
    });

    it('applies the minimum PV array', () => {
        const s = calculateSystemSize(APARTMENT, 4, '1-phase', C);
        expect(s.recommended.units.panels).toBe(C.MIN_PV_PANELS);
        expect(s.recommended.pvKw).toBe(3);
    });

    it('golden: small apartment, 4 h, single phase', () => {
        const s = calculateSystemSize(APARTMENT, 4, '1-phase', C);
        expect(s.recommended).toEqual({
            pvKw: 3, batteryKwh: 5, inverterKw: 5, is3Phase: false, phaseAssumed: false, minBatteriesApplied: false,
            units: { panels: 6, batteries: 1, inverters: 1 }
        });
    });

    it('golden: 3-bed villa, 8 h, single phase', () => {
        const s = calculateSystemSize(VILLA, 8, '1-phase', C);
        expect(s.recommended).toEqual({
            pvKw: 3, batteryKwh: 10, inverterKw: 5, is3Phase: false, phaseAssumed: false, minBatteriesApplied: false,
            units: { panels: 6, batteries: 2, inverters: 1 }
        });
    });

    it('handles empty and bad input without NaN', () => {
        const s = calculateSystemSize([], 4, '1-phase', C);
        expect(s.totalDailyEnergyWh).toBe(0);
        expect(s.recommended.batteryKwh).toBe(C.SPEC_BATTERY_KWH);
        const bad = calculateSystemSize([load('X', 'abc', 1, 4)], 4, '1-phase', C);
        expect(Number.isNaN(bad.recommended.pvKw)).toBe(false);
    });

    it('respects overridden constants', () => {
        const s = calculateSystemSize(VILLA, 8, '1-phase', { ...C, SPEC_BATTERY_KWH: 2.5 });
        expect(s.recommended.batteryKwh % 2.5).toBe(0);
    });
});

describe('calculateFinancials', () => {
    it('CAPEX equals the sum of components', () => {
        const s = calculateSystemSize(VILLA, 4, '1-phase', C);
        const f = calculateFinancials(s, { outageHoursPerDay: 4 }, C);
        expect(f.capexSolar).toBe(f.panelCost + f.batteryCost + f.inverterCost + f.installationCost);
        expect(f.comparisonData).toHaveLength(C.ANALYSIS_YEARS + 1);
    });
});

describe('calculateHourlyEnergy', () => {
    it('never discharges below the depth-of-discharge floor', () => {
        const s = calculateSystemSize(VILLA, 4, '1-phase', C);
        const { data } = calculateHourlyEnergy(s, s.totalDailyEnergyWh * 3, 'residential', VILLA, C);
        const floor = Math.round((1 - C.DEPTH_OF_DISCHARGE) * 100);
        data.forEach(h => expect(h.batteryState).toBeGreaterThanOrEqual(floor));
    });
});

describe('checkOptimality', () => {
    it('flags a battery that is too small for the outage energy', () => {
        const s = calculateSystemSize(VILLA, 4, '1-phase', C);
        const tiny = { ...s, recommended: { ...s.recommended, batteryKwh: 2 } };
        const w = checkOptimality(tiny, 4, C);
        expect(w[0].type).toBe('warning');
    });
});

describe('generator comparison', () => {
    it('sizes the generator to the load', () => {
        const small = calculateFinancials(calculateSystemSize(VILLA, 4, '1-phase', C), { outageHoursPerDay: 4 }, C);
        // Small homes get the base generator: 10 kVA, 650,000 ETB, 3.5 L/h (the minimum)
        expect(small.generator.kva).toBe(10);
        expect(small.capexDiesel).toBe(650000);
        expect(small.generator.fuelLph).toBe(3.5);

        const big = [load('Office AC', 3500, 3, 8), load('Lighting', 1000, 1, 10)];
        const f = calculateFinancials(calculateSystemSize(big, 4, '3-phase', C), { outageHoursPerDay: 4 }, C);
        // 3 x 3.5 kW AC + 1 kW: larger generator, cost and fuel scale up from the base
        expect(f.generator.kva).toBeGreaterThan(10);
        expect(f.capexDiesel).toBe(650000 * f.generator.kva / 10);
        expect(f.generator.fuelLph).toBeGreaterThanOrEqual(3.5 * f.generator.kva / 10);
    });

    it('fixed mode uses the old generator constants', () => {
        const s = calculateSystemSize(VILLA, 4, '1-phase', C);
        const f = calculateFinancials(s, { outageHoursPerDay: 4 }, { ...C, GEN_AUTO_SIZE: 0 });
        expect(f.capexDiesel).toBe(C.GEN_CAPEX);
        expect(f.generator.fuelLph).toBe(C.GEN_FUEL_CONSUMPTION_LPH);
    });

    it('reports payback in months, monthly savings and NPV', () => {
        const s = calculateSystemSize(VILLA, 8, '1-phase', C);
        const f = calculateFinancials(s, { outageHoursPerDay: 8 }, C);
        expect(f.paybackMonths).toBeGreaterThanOrEqual(0); // 0 = solar already cheaper on day one
        expect(f.paybackMonths).toBeLessThanOrEqual(84);
        expect(f.monthlySavingsYear1).toBe(Math.round((f.comparisonData[1].DieselYearly - f.comparisonData[1].SolarYearly) / 12));
        expect(typeof f.npvSavings).toBe('number');
    });
});

describe('site location', () => {
    const SUNNY = { name: 'Dire Dawa', annualPsh: 6.2, monthlyPsh: [6.3, 6.6, 6.7, 6.6, 6.5, 6.3, 5.6, 5.7, 6.1, 6.3, 6.3, 6.1], tMax: 34 };
    const CLOUDY = { name: 'Rainy town', annualPsh: 4.5, monthlyPsh: [5.5, 5.6, 5.4, 5.0, 4.6, 3.9, 3.2, 3.3, 3.9, 4.5, 5.0, 5.4], tMax: 22 };

    it('falls back to the Ethiopian default when no site is chosen', () => {
        const site = resolveSite(null, C);
        expect(site.isDefault).toBe(true);
        expect(site.annualPsh).toBe(C.PEAK_SUN_HOURS);
    });

    it('finds the worst month from monthly data', () => {
        const site = resolveSite(CLOUDY, C);
        expect(site.worstPsh).toBe(3.2);
        expect(site.worstMonth).toBe(6); // July
    });

    it('heat lowers PV efficiency', () => {
        expect(pvSystemEfficiency(C, 34)).toBeLessThan(pvSystemEfficiency(C, 22));
        // Addis-like site lands close to the old flat 0.85
        expect(pvSystemEfficiency(C, 23)).toBeGreaterThan(0.80);
        expect(pvSystemEfficiency(C, 23)).toBeLessThan(0.86);
    });

    it('a cloudier site needs a bigger array for the same load', () => {
        const big = [load('Office AC', 1500, 2, 8), load('Lighting', 400, 1, 10), load('Computers', 200, 5, 8)];
        const sunny = calculateSystemSize(big, 4, '1-phase', C, { site: SUNNY });
        const cloudy = calculateSystemSize(big, 4, '1-phase', C, { site: CLOUDY });
        expect(cloudy.recommended.pvKw).toBeGreaterThan(sunny.recommended.pvKw);
    });

    it('can size the array for the cloudiest month', () => {
        const big = [load('Office AC', 1500, 2, 8), load('Lighting', 400, 1, 10), load('Computers', 200, 5, 8)];
        const annual = calculateSystemSize(big, 4, '1-phase', C, { site: CLOUDY });
        const worst = calculateSystemSize(big, 4, '1-phase', { ...C, PV_SIZE_TO_WORST_MONTH: 1 }, { site: CLOUDY });
        expect(worst.recommended.pvKw).toBeGreaterThan(annual.recommended.pvKw);
        expect(worst.site.designPsh).toBe(3.2);
    });
});

describe('battery-only (grid-charged) system', () => {
    const opts = { systemType: SYSTEM_TYPES.BATTERY_ONLY };

    it('has no solar panels but the same battery and inverter', () => {
        const solar = calculateSystemSize(VILLA, 4, '1-phase', C);
        const bo = calculateSystemSize(VILLA, 4, '1-phase', C, opts);
        expect(bo.recommended.pvKw).toBe(0);
        expect(bo.recommended.units.panels).toBe(0);
        expect(bo.recommended.batteryKwh).toBe(solar.recommended.batteryKwh);
        expect(bo.recommended.inverterKw).toBe(solar.recommended.inverterKw);
    });

    it('costs less up front, pays for grid charging, still beats diesel', () => {
        const s = calculateSystemSize(VILLA, 4, '1-phase', C, opts);
        const f = calculateFinancials(s, { outageHoursPerDay: 4 }, C);
        expect(f.panelCost).toBe(0);
        expect(f.installationCost).toBe(C.COST_INSTALLATION_BATTERY_ONLY);
        expect(f.analysis.solarFraction).toBe(0);
        expect(f.analysis.annualBillSavings).toBeLessThan(0); // pays a little more grid than the diesel path
        expect(f.monthlySavingsYear1).toBeGreaterThan(0); // but saves on fuel
    });

    it('simulation shows no solar and reports grid recharge time', () => {
        const s = calculateSystemSize(VILLA, 4, '1-phase', C, opts);
        const { data, note } = calculateHourlyEnergy(s, s.totalDailyEnergyWh, 'residential', VILLA, C);
        expect(data.every(h => h.solar === 0)).toBe(true);
        expect(note).toMatch(/Battery-only/);
        const w = checkOptimality(s, 4, C);
        expect(w.some(x => /Recharges from the grid/.test(x.message))).toBe(true);
    });
});

describe('lifetime finance', () => {
    it('replaces the battery once and counts it in the CRS path', () => {
        const s = calculateSystemSize(VILLA, 4, '1-phase', C);
        const f = calculateFinancials(s, { outageHoursPerDay: 4 }, C);
        const swap = f.comparisonData.find(d => d.year === C.BATTERY_LIFE_YEARS);
        expect(swap.batteryReplacement).toBe(f.batteryCost);
        expect(f.comparisonData.filter(d => d.batteryReplacement > 0)).toHaveLength(1);
    });

    it('panel degradation raises grid use over time', () => {
        const sized = calculateSystemSize([load('Office AC', 1500, 2, 8), load('Computers', 200, 5, 8)], 4, '1-phase', C);
        // Same array on a cloudier site than it was sized for, so the grid tops up and the top-up grows as panels age
        const s = { ...sized, site: { ...sized.site, annualPsh: 3 } };
        const f = calculateFinancials(s, { outageHoursPerDay: 4 }, { ...C, GRID_INFLATION_RATE: 0, BATTERY_LIFE_YEARS: 99 });
        expect(f.comparisonData[10].SolarYearly).toBeGreaterThan(f.comparisonData[1].SolarYearly);
    });

    it('simulated solar day matches kWp x sun hours x efficiency', () => {
        const s = calculateSystemSize(VILLA, 4, '1-phase', C);
        const { data } = calculateHourlyEnergy(s, s.totalDailyEnergyWh, 'residential', VILLA, C);
        const total = data.reduce((a, h) => a + h.solar, 0);
        expect(total / 1000).toBeCloseTo(s.recommended.pvKw * s.site.annualPsh * s.pvEfficiency, 0);
    });
});

describe('settings migration', () => {
    it('resets the old 10% reserve so ageing is not counted twice', async () => {
        const { migrateSettings } = await import('./logic');
        const m = migrateSettings({ BATTERY_RESERVE_PERCENT: 10, COST_UNIT_BATTERY: 200000 });
        expect(m.BATTERY_RESERVE_PERCENT).toBe(0);
        expect(m.COST_UNIT_BATTERY).toBe(200000);
        expect(m.SETTINGS_VERSION).toBe(3);
        expect(migrateSettings({ SETTINGS_VERSION: 2, BATTERY_RESERVE_PERCENT: 5 }).BATTERY_RESERVE_PERCENT).toBe(5);
    });

    it('v3: old 3 birr price becomes 5.1; old 5% world price rise becomes 15%; custom values kept', async () => {
        const { migrateSettings } = await import('./logic');
        const m = migrateSettings({ SETTINGS_VERSION: 2, GRID_PRICE_PER_KWH: 3, INTL_GRID_INFLATION_RATE: 0.05 });
        expect(m).toMatchObject({ GRID_PRICE_PER_KWH: 5.1, INTL_GRID_INFLATION_RATE: 0.15, SETTINGS_VERSION: 3 });
        expect(migrateSettings({ SETTINGS_VERSION: 2, GRID_PRICE_PER_KWH: 4.2 }).GRID_PRICE_PER_KWH).toBe(4.2);
        expect(migrateSettings({ SETTINGS_VERSION: 3, GRID_PRICE_PER_KWH: 3 }).GRID_PRICE_PER_KWH).toBe(3);
    });
});

describe('electricity bill saving', () => {
    it('solar: year 1, 5 and 10-year totals grow with the yearly price rise', () => {
        const s = calculateSystemSize(VILLA, 4, '1-phase', C);
        const { billSaving: b } = calculateFinancials(s, { outageHoursPerDay: 4 }, C);
        expect(b.year1).toBeGreaterThan(0);
        expect(b.monthly1).toBe(Math.round(b.year1 / 12));
        expect(b.total5).toBeGreaterThan(5 * b.year1 * 0.95);
        expect(b.total10).toBeGreaterThan(2 * b.total5);
        expect(b.priceRisePercent).toBe(Math.round(C.GRID_INFLATION_RATE * 100));
        expect(b.source).toBe('tariff');
        expect(b.cutPercent).toBeGreaterThan(0);
    });

    it('battery only: no bill saving', () => {
        const s = calculateSystemSize(VILLA, 4, '1-phase', C, { systemType: SYSTEM_TYPES.BATTERY_ONLY });
        expect(calculateFinancials(s, { outageHoursPerDay: 4 }, C).billSaving).toBeNull();
    });

    it('monthly bill outside Ethiopia: scaled up for blackout hours, gives the price per kWh, cross-checked', () => {
        const priced = localizeConstants(C, { currency: 'USD', etbPerUsd: 150, countryCode: 'ke' });
        expect(priced.GRID_PRICE_PER_KWH).toBe(0.202);
        const s = calculateSystemSize(VILLA, 4, '1-phase', priced);
        const annualKwh = s.totalDailyEnergyWh / 1000 * 365;
        const f = calculateFinancials(s, { outageHoursPerDay: 4, outageDaysPerWeek: 7, monthlyBill: 100 }, priced);
        const b = f.billSaving;
        expect(b.source).toBe('bill');
        expect(b.adjustedMonthlyBill).toBe(Math.round(100 * 24 / 20));
        expect(b.pricePerKwh).toBeCloseTo(100 * 24 / 20 * 12 / annualKwh, 3);
        expect(['ok', 'high', 'low']).toContain(b.check);
        expect(b.priceRisePercent).toBe(15);
        // a bill far above typical is flagged
        expect(calculateFinancials(s, { outageHoursPerDay: 4, monthlyBill: 2000 }, priced).billSaving.check).toBe('high');
    });

    it('unknown country falls back to the regional average', () => {
        expect(localizeConstants(C, { currency: 'USD', etbPerUsd: 150, countryCode: 'dj' }).GRID_PRICE_PER_KWH).toBe(0.141);
        expect(localizeConstants(C, { currency: 'USD', etbPerUsd: 150, countryCode: 'fr' }).GRID_PRICE_PER_KWH).toBe(0.179);
    });

    it('off grid: every appliance, bigger battery and solar, no bill left', () => {
        const normal = calculateSystemSize(VILLA, 4, '1-phase', C);
        const og = calculateSystemSize(VILLA, 4, '1-phase', C, { offGrid: true });
        expect(og.offGrid).toBe(true);
        expect(og.recommended.batteryKwh).toBeGreaterThanOrEqual(normal.recommended.batteryKwh);
        expect(og.requirements.batteryKwh).toBeGreaterThan(normal.requirements.batteryKwh);
        expect(og.requirements.pvKw).toBeGreaterThan(normal.requirements.pvKw);
        const f = calculateFinancials(og, { outageHoursPerDay: 4 }, C);
        expect(f.billSaving.billWithYearly).toBe(0);
        expect(f.billSaving.cutPercent).toBe(100);
        const n = calculateFinancials(normal, { outageHoursPerDay: 4 }, C).billSaving;
        expect(f.billSaving.billTodayYearly).toBe(n.billTodayYearly); // same starting bill for every option
        expect(f.billSaving.year1).toBeGreaterThanOrEqual(n.year1);
        // battery-only cannot be off grid
        expect(calculateSystemSize(VILLA, 4, '1-phase', C, { offGrid: true, systemType: SYSTEM_TYPES.BATTERY_ONLY }).offGrid).toBe(false);
    });
});

describe('outage window, outage frequency, self-consumption, IRR', () => {
    it('covers the evening outage with no unserved energy', () => {
        for (const systemType of [SYSTEM_TYPES.SOLAR, SYSTEM_TYPES.BATTERY_ONLY]) {
            const s = calculateSystemSize(VILLA, 4, '1-phase', C, { systemType });
            const { data, summary } = calculateHourlyEnergy(s, s.totalDailyEnergyWh, 'residential', VILLA, C, { outageStartHour: 18, outageHours: 4 });
            expect(data.filter(h => h.gridOff).map(h => h.hour)).toEqual(['18:00', '19:00', '20:00', '21:00']);
            expect(summary.unservedWh).toBe(0);
        }
    });

    it('flags unserved energy when the battery is too small', () => {
        const s = calculateSystemSize(VILLA, 4, '1-phase', C);
        const tiny = { ...s, recommended: { ...s.recommended, batteryKwh: 1 } };
        const { summary } = calculateHourlyEnergy(tiny, s.totalDailyEnergyWh * 4, 'residential', VILLA, C, { outageStartHour: 18, outageHours: 6 });
        expect(summary.unservedWh).toBeGreaterThan(0);
    });

    it('fewer outage days per week means less fuel saved', () => {
        const s = calculateSystemSize(VILLA, 4, '1-phase', C);
        const daily = calculateFinancials(s, { outageHoursPerDay: 4, outageDaysPerWeek: 7 }, C);
        const twice = calculateFinancials(s, { outageHoursPerDay: 4, outageDaysPerWeek: 2 }, C);
        expect(twice.monthlySavingsYear1).toBeLessThan(daily.monthlySavingsYear1);
        expect(twice.outageDaysPerWeek).toBe(2);
    });

    it('counts only solar the home can use', () => {
        const s = calculateSystemSize(APARTMENT, 4, '1-phase', C); // 3 kWp minimum array, small load
        const f = calculateFinancials(s, { outageHoursPerDay: 4 }, C);
        expect(f.analysis.selfConsumption).toBeLessThan(1);
        expect(f.analysis.annualSolarUsedKwh).toBeLessThan(f.analysis.annualSolarKwh);
    });

    it('IRR is null when CRS is cheaper up front, a rate otherwise', async () => {
        const { internalRateOfReturn } = await import('./logic');
        expect(internalRateOfReturn([100, 10, 10])).toBeNull();
        expect(internalRateOfReturn([-1000, 1100])).toBeCloseTo(0.10, 3);
    });

    it('uses a measured peak from a field audit when it is higher', () => {
        const est = calculateSystemSize(VILLA, 4, '1-phase', C);
        const measured = calculateSystemSize(VILLA, 4, '1-phase', C, { measuredPeakW: 6000 });
        expect(measured.peakPowerW).toBe(6000);
        expect(measured.recommended.inverterKw).toBeGreaterThan(est.recommended.inverterKw);
    });
});

describe('currency', () => {
    it('Ethiopia (or no site) is ETB, elsewhere USD', async () => {
        const { currencyForSite } = await import('./logic');
        expect(currencyForSite(null)).toBe('ETB');
        expect(currencyForSite({ name: 'Bahir Dar, Amhara, Ethiopia', countryCode: 'et' })).toBe('ETB');
        expect(currencyForSite({ name: 'Nairobi, Kenya', countryCode: 'ke' })).toBe('USD');
        expect(currencyForSite({ name: 'Adama, Oromia, Ethiopia' })).toBe('ETB'); // older saved site without code
    });

    it('converts equipment at the hedged rate and uses local USD running costs', async () => {
        const { localizeConstants } = await import('./logic');
        const usd = localizeConstants(C, { currency: 'USD', etbPerUsd: 160, fuelPriceUsd: 1.5, gridPriceUsd: 0.2 });
        const rate = 160 * 1.15;
        expect(usd.COST_UNIT_BATTERY).toBeCloseTo(C.COST_UNIT_BATTERY / rate, 6);
        expect(usd.GEN_CAPEX).toBeCloseTo(650000 / rate, 6);
        expect(usd.FUEL_PRICE_PER_LITER).toBe(1.5);
        expect(usd.GRID_PRICE_PER_KWH).toBe(0.2);
        expect(usd.INFLATION_RATE).toBe(C.INTL_FUEL_INFLATION_RATE);
        expect(localizeConstants(C, { currency: 'ETB' }).COST_UNIT_BATTERY).toBe(C.COST_UNIT_BATTERY);
    });

    it('a USD quote is the ETB quote divided by the rate, for equipment', async () => {
        const { localizeConstants } = await import('./logic');
        const s = calculateSystemSize(VILLA, 4, '1-phase', C);
        const etb = calculateFinancials(s, { outageHoursPerDay: 4 }, C);
        const usd = calculateFinancials(s, { outageHoursPerDay: 4 }, localizeConstants(C, { currency: 'USD', etbPerUsd: 160 }));
        expect(usd.capexSolar).toBeCloseTo(etb.capexSolar / (160 * 1.15), 6);
        expect(usd.capexDiesel).toBeCloseTo(etb.capexDiesel / (160 * 1.15), 1); // rounded to the cent
    });
});
