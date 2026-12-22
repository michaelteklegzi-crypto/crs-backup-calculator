// Typical household electricity prices outside Ethiopia, in USD per kWh, all taxes and fees
// included. Source: GlobalPetrolPrices.com country pages (latest figure published per country,
// checked December 2026). Used as the default price when the customer gives no bill, and to
// cross-check a bill. Update when prices move; countries not listed use the regional average.
//
// A live feed (e.g. a GlobalPetrolPrices API subscription) can replace this table later.

export const GRID_TARIFFS = {
    ke: { usd: 0.202, date: 'Mar 2026', name: 'Kenya' },
    ug: { usd: 0.176, date: 'Mar 2025', name: 'Uganda' },
    tz: { usd: 0.088, date: 'Sep 2025', name: 'Tanzania' },
    rw: { usd: 0.176, date: 'Jun 2025', name: 'Rwanda' },
    ng: { usd: 0.038, date: 'Mar 2026', name: 'Nigeria' },
    gh: { usd: 0.187, date: 'Sep 2025', name: 'Ghana' },
    za: { usd: 0.274, date: 'Sep 2025', name: 'South Africa' },
    ae: { usd: 0.080, date: 'Jun 2025', name: 'the United Arab Emirates' },
    bh: { usd: 0.048, date: '2025', name: 'Bahrain' },
    eg: { usd: 0.023, date: 'Q3 2026', name: 'Egypt' },
    sd: { usd: 0.019, date: 'Q3 2026', name: 'Sudan' },
    zm: { usd: 0.024, date: 'Q3 2026', name: 'Zambia' },
    ao: { usd: 0.016, date: 'Q3 2026', name: 'Angola' },
    cd: { usd: 0.066, date: 'Q3 2026', name: 'DR Congo' },
    dz: { usd: 0.041, date: 'Q3 2026', name: 'Algeria' },
    tn: { usd: 0.067, date: 'Q3 2026', name: 'Tunisia' }
};

// Regional averages (GlobalPetrolPrices, Q3 2026) for countries not in the table
const AFRICA = new Set(['dj', 'so', 'ss', 'er', 'mz', 'mw', 'zw', 'bw', 'na', 'cm', 'ci', 'sn', 'ml', 'bf', 'ne', 'td', 'cf', 'cg', 'ga', 'gq', 'bj', 'tg', 'lr', 'sl', 'gn', 'gw', 'gm', 'mr', 'ma', 'ly', 'ls', 'sz', 'mg', 'mu', 'sc', 'km', 'cv', 'st', 'bi']);
export const REGION_AVERAGE = {
    africa: { usd: 0.141, date: 'Q3 2026', label: 'the African average' },
    world: { usd: 0.179, date: 'Q3 2026', label: 'the world average' }
};

/** Typical household price for a country code ('ke'), with a short label for where it came from. */
export function typicalGridPrice(countryCode) {
    const cc = String(countryCode || '').toLowerCase();
    const t = GRID_TARIFFS[cc];
    if (t) return { usd: t.usd, source: `typical household price in ${t.name} (GlobalPetrolPrices, ${t.date})`, exact: true };
    const r = AFRICA.has(cc) ? REGION_AVERAGE.africa : REGION_AVERAGE.world;
    return { usd: r.usd, source: `${r.label} household price (GlobalPetrolPrices, ${r.date})`, exact: false };
}
