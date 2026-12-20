import { describe, it, expect } from 'vitest';
import { PRESETS } from '../src/data/presets.js';
import { calculateSystemSize, getSurgeFactor, DEFAULT_CONSTANTS } from '../src/utils/logic.js';

const all = [...PRESETS.residential, ...PRESETS.sme];

describe('property type presets', () => {
    it('lists studio to big villa, and the requested business types', () => {
        expect(PRESETS.residential.map((p) => p.label)).toEqual([
            'Studio apartment', '1-bedroom apartment', '2-bedroom apartment', '3-bedroom villa', '4-bedroom villa', 'Big villa (5+ bedrooms)'
        ]);
        for (const name of ['Coffee shop', 'Barbershop / beauty salon', 'Clinic', 'Pharmacy', 'Restaurant', 'Mini-market / supermarket']) {
            expect(PRESETS.sme.map((p) => p.label)).toContain(name);
        }
    });

    it('has unique labels and sensible appliance values', () => {
        expect(new Set(all.map((p) => p.label)).size).toBe(all.length);
        for (const p of all) {
            expect(p.loads.length).toBeGreaterThan(2);
            for (const l of p.loads) {
                expect(l.watts).toBeGreaterThan(0);
                expect(l.quantity).toBeGreaterThanOrEqual(1);
                expect(l.hours).toBeGreaterThan(0);
                expect(l.hours).toBeLessThanOrEqual(24);
                expect(l.dutyCycle).toBeGreaterThan(0);
                expect(l.dutyCycle).toBeLessThanOrEqual(1);
            }
        }
    });

    it('every preset sizes a system', () => {
        for (const p of all) {
            const s = calculateSystemSize(p.loads, 4, '1-phase', DEFAULT_CONSTANTS);
            expect(s.recommended.batteryKwh, p.label).toBeGreaterThan(0);
            expect(s.recommended.inverterKw, p.label).toBeGreaterThan(0);
        }
    });

    it('homes get bigger from studio to big villa', () => {
        const daily = PRESETS.residential.map((p) => calculateSystemSize(p.loads, 4, '1-phase', DEFAULT_CONSTANTS).totalDailyEnergyWh);
        for (let i = 1; i < daily.length; i++) expect(daily[i], PRESETS.residential[i].label).toBeGreaterThan(daily[i - 1]);
    });

    it('cooling and pumping appliances get the compressor start-up surge', () => {
        const cooling = all.flatMap((p) => p.loads).filter((l) => /fridge|refrigerator|freezer|air conditioner|pump/i.test(l.name));
        expect(cooling.length).toBeGreaterThan(5);
        for (const l of cooling) expect(getSurgeFactor(l), l.name).toBe(DEFAULT_CONSTANTS.COMPRESSOR_SURGE_FACTOR);
    });
});
