import { describe, it, expect } from 'vitest';
import { matchBusiness, EXTRA_BUSINESS_PRESETS, GENERAL_BUSINESS } from '../src/data/businessMatch.js';
import { calculateSystemSize, getSurgeFactor, DEFAULT_CONSTANTS } from '../src/utils/logic.js';

const label = (text) => matchBusiness(text).preset.label;

describe('typed business matching', () => {
    it.each([
        ['my bakery shop', 'Bakery'],
        ['Barbershop', 'Barbershop / beauty salon'],
        ['spare parts shop', 'Garage / auto workshop'],
        ['guest house in Hawassa', 'Hotel / guest house'],
        ['Juice house', 'Juice bar'],
        ['vet clinic', 'Veterinary clinic'],
        ['dental clinic', 'Dental clinic'],
        ['health centre', 'Clinic'],
        ['medical lab', 'Medical laboratory'],
        ['primary school', 'School'],
        ['flour mill', 'Grain mill'],
        ['welding workshop', 'Welding / metal workshop'],
        ['furniture workshop', 'Carpentry / furniture workshop'],
        ['furniture shop', 'Retail shop'],
        ['internet cafe', 'Printing & internet café'],
        ['Coffee house', 'Coffee shop'],
        ['drugstore', 'Pharmacy'],
        ['ቡና ቤት', 'Coffee shop'],
        ['ዳቦ ቤት', 'Bakery'],
        ['ሆቴል', 'Hotel / guest house']
    ])('%s -> %s', (text, expected) => {
        expect(label(text)).toBe(expected);
        expect(matchBusiness(text).matched).toBe(true);
    });

    it('short words only match whole words', () => {
        expect(label('spare parts')).not.toBe('Barbershop / beauty salon');   // not "spa"
        expect(label('metal workshop')).toBe('Welding / metal workshop');      // not "shop"
        expect(label('barbershop')).not.toBe('Bar / lounge');                  // not "bar"
    });

    it('falls back to a general small business when nothing matches', () => {
        for (const text of ['solar company', 'x', '', '   ']) {
            const r = matchBusiness(text);
            expect(r.matched).toBe(false);
            expect(r.preset).toBe(GENERAL_BUSINESS);
        }
    });

    it('every extra profile sizes a system, and motors and compressors get start-up surge', () => {
        for (const p of [...EXTRA_BUSINESS_PRESETS, GENERAL_BUSINESS]) {
            const s = calculateSystemSize(p.loads, 4, '1-phase', DEFAULT_CONSTANTS);
            expect(s.recommended.batteryKwh, p.label).toBeGreaterThan(0);
            for (const l of p.loads) {
                expect(l.hours).toBeLessThanOrEqual(24);
                if (/fridge|refrigerator|freezer|compressor|cooler|pump|air conditioner/i.test(l.name)) {
                    expect(getSurgeFactor(l), l.name).toBe(DEFAULT_CONSTANTS.COMPRESSOR_SURGE_FACTOR);
                }
            }
        }
    });
});
