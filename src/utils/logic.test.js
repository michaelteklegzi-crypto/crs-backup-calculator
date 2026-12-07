import { describe, it, expect } from 'vitest';
import {
    calculateSystemSize,
    calculateFinancials,
    calculateHourlyEnergy,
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
        expect(getSurgeFactor({ name: 'Water Pump' })).toBe(3);
        expect(getSurgeFactor({ name: 'Refrigerator (Large)' })).toBe(3);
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
        // 3.65 / (0.9 * 0.93) * 1.1 = 4.8 kWh -> one 5 kWh module (old logic gave 15 kWh)
        expect(s.requirements.batteryKwh).toBeCloseTo(4.8, 1);
        expect(s.recommended.batteryKwh).toBe(5);
    });

    it('battery grows with outage duration', () => {
        const short = calculateSystemSize(VILLA, 4, '1-phase', C).recommended.batteryKwh;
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
        // continuous 2.2 * 1.25 = 2.75 kW, surge 6.6 / 2 = 3.3 kW -> 5 kW
        expect(s.requirements.inverterKw).toBeCloseTo(3.3, 2);
        expect(s.recommended.inverterKw).toBe(5);

        const bigPump = [load('Borehole Pump', 4000, 1, 2)];
        // surge 12 / 2 = 6 kW -> two 5 kW units
        expect(calculateSystemSize(bigPump, 4, '1-phase', C).recommended.inverterKw).toBe(10);
    });

    it('rounds 3-phase inverters to the 3-phase unit size', () => {
        const s = calculateSystemSize(VILLA, 4, '3-phase', C);
        expect(s.recommended.is3Phase).toBe(true);
        expect(s.recommended.inverterKw % C.SPEC_INVERTER_KW_3PH).toBe(0);
    });

    it('applies the minimum PV array', () => {
        const s = calculateSystemSize(APARTMENT, 4, '1-phase', C);
        expect(s.recommended.units.panels).toBe(C.MIN_PV_PANELS);
        expect(s.recommended.pvKw).toBe(3);
    });

    it('golden: small apartment, 4 h, single phase', () => {
        const s = calculateSystemSize(APARTMENT, 4, '1-phase', C);
        expect(s.recommended).toEqual({
            pvKw: 3, batteryKwh: 5, inverterKw: 5, is3Phase: false,
            units: { panels: 6, batteries: 1, inverters: 1 }
        });
    });

    it('golden: 3-bed villa, 8 h, single phase', () => {
        const s = calculateSystemSize(VILLA, 8, '1-phase', C);
        expect(s.recommended).toEqual({
            pvKw: 3, batteryKwh: 10, inverterKw: 5, is3Phase: false,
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
        expect(f.comparisonData).toHaveLength(8);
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
