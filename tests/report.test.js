import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import PDFReportTemplate from '../src/components/PDFReportTemplate.jsx';
import { calculateSystemSize, calculateFinancials, calculateHourlyEnergy, DEFAULT_CONSTANTS } from '../src/utils/logic';
import { PRESETS } from '../src/data/presets';
import { REPORT_TYPES, getReportType } from '../src/utils/reportTypes';

const loads = [{ name: 'Refrigerator', watts: 150, hours: 10, quantity: 1, dutyCycle: 1, backup: true }, { name: 'LED Bulbs', watts: 10, hours: 6, quantity: 8, dutyCycle: 1, backup: true }];
const size = calculateSystemSize(loads, 4);
const quote = { number: 'CRS-TEST', issuedAt: '2027-01-02T08:00:00Z', validUntil: '2027-01-16T08:00:00Z', currency: 'USD', etbPerUsd: 161.5, settings: { ...DEFAULT_CONSTANTS } };
const text = (scope, extra = {}) => renderToStaticMarkup(createElement(PDFReportTemplate, {
    reportId: 'r', systemSize: size, clientName: 'Test', userType: 'residential', outageHours: 4, quote, currency: 'USD', config: { outageDaysPerWeek: 5 }, scope,
    financials: calculateFinancials(size, { outageHoursPerDay: 4, outageDaysPerWeek: 5, monthlyBill: 90 }),
    hourlyData: calculateHourlyEnergy(size, size.totalDailyEnergyWh, 'residential', []).data, ...extra
})).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

const PRICES = /Installed price|Your electricity bill|saving against|Payback|Valid until|\$/;
const DESIGN = /Modelled operating parameters|Battery autonomy assumptions|How the system runs a day|Simulated daily energy dispatch/;

describe('client report', () => {
    it('offers full, technical and financial', () => {
        expect(REPORT_TYPES.map((t) => t.id)).toEqual(['full', 'technical', 'financial']);
        expect(getReportType(undefined).id).toBe('full');
    });
    it('full has both parts', () => {
        expect(text('full')).toMatch(PRICES);
        expect(text('full')).toMatch(DESIGN);
        expect(text('full')).toContain('Page 2 of 2');
    });
    it.each(['full', 'financial'])('%s shows the electricity bill saving', (scope) => {
        expect(text(scope)).toMatch(/Your electricity bill Save \$[\d,]+ a year/);
    });
    it('technical has no prices', () => {
        expect(text('technical')).not.toMatch(PRICES);
        expect(text('technical')).toMatch(DESIGN);
    });
    it('financial has no design pages', () => {
        expect(text('financial')).toMatch(PRICES);
        expect(text('financial')).not.toMatch(DESIGN);
        expect(text('financial')).toContain('Page 1 of 1');
    });
    it.each(REPORT_TYPES.map((t) => t.id))('%s keeps the design basis and disclaimer, without the rates used', (scope) => {
        const t = text(scope);
        expect(t).toContain('Climate Resilient Solutions (CRS)');
        expect(t).toContain('Design basis:');
        expect(t).toContain('Disclaimer:');
        expect(t).not.toMatch(/Electricity bill:|customer's bill|The bill today|exchange rate|ETB\/USD|\/kWh;|\/L;|per kWh/);
    });
});
