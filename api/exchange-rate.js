/**
 * GET /api/exchange-rate
 * Fetches the USD/ETB rate directly from the Commercial Bank of Ethiopia website.
 * Runs on Vercel (server side), because the bank's site can't be read from a browser (CORS).
 *
 * Response: { rate_buy, rate_sell, rate_date, source, source_url, fetched_at }
 * rate_sell = CBE transactional selling rate (what an importer pays for 1 USD).
 *
 * Backup source (optional): set ALLRATESTODAY_API_KEY in Vercel to read the same CBE board
 * via AllRatesToday if combanketh.et is down.
 */

const CBE_APIS = [
    'https://combanketh.et/cbeapi/daily-exchange-rates/?_limit=1&_sort=Date%3ADESC',
    'https://www.combanketh.et/cbeapi/daily-exchange-rates/?_limit=1&_sort=Date%3ADESC'
];
const CBE_PAGE = 'https://combanketh.et/exchange-rates';

import tls from 'node:tls';
import https from 'node:https';
import { X509Certificate } from 'node:crypto';

// combanketh.et does not send its intermediate certificate, so Node can't verify it
// ("unable to verify the first certificate"). Browsers fix this by downloading the
// intermediate from the address written in the site's own certificate (AIA).
// We do the same, then make a normal, fully verified HTTPS request.
const intermediateCache = new Map();

function peerCertificate(host) {
    return new Promise((resolve, reject) => {
        // Only used to READ the certificate; no data is sent or trusted over this socket.
        const socket = tls.connect({ host, port: 443, servername: host, rejectUnauthorized: false }, () => {
            const cert = socket.getPeerCertificate(false);
            socket.end();
            resolve(cert);
        });
        socket.setTimeout(TIMEOUT_MS, () => socket.destroy(new Error('timed out reading certificate')));
        socket.on('error', reject);
    });
}

async function intermediatePem(host) {
    if (intermediateCache.has(host)) return intermediateCache.get(host);
    const cert = await peerCertificate(host);
    const issuerUrl = cert?.infoAccess?.['CA Issuers - URI']?.[0];
    if (!issuerUrl) throw new Error('certificate has no issuer download address');
    const r = await fetch(issuerUrl);
    if (!r.ok) throw new Error(`HTTP ${r.status} downloading issuer certificate`);
    const raw = Buffer.from(await r.arrayBuffer());
    const pem = new X509Certificate(raw).toString(); // accepts DER or PEM
    intermediateCache.set(host, pem);
    return pem;
}

function httpsJson(url, ca, headers) {
    return new Promise((resolve, reject) => {
        const req = https.get(url, { ca, headers, timeout: TIMEOUT_MS }, (res) => {
            let body = '';
            res.setEncoding('utf8');
            res.on('data', (c) => { body += c; });
            res.on('end', () => {
                if (res.statusCode < 200 || res.statusCode >= 300) return reject(new Error(`HTTP ${res.statusCode}`));
                try { resolve(JSON.parse(body)); } catch (e) { reject(new Error('response was not JSON')); }
            });
        });
        req.on('timeout', () => req.destroy(new Error('timed out')));
        req.on('error', reject);
    });
}

async function getJsonWithIntermediate(url, headers) {
    const host = new URL(url).host;
    const pem = await intermediatePem(host);
    return httpsJson(url, [...tls.rootCertificates, pem], headers);
}
const TIMEOUT_MS = 9000;

async function getJson(url, headers = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
        const r = await fetch(url, {
            signal: ctrl.signal,
            headers: { 'Accept': 'application/json', 'User-Agent': 'CRS-Calculator/1.0 (+https://crs-backup-calculator.vercel.app)', ...headers }
        });
        if (!r.ok) throw new Error(`HTTP ${r.status} from ${new URL(url).host}`);
        return await r.json();
    } catch (e) {
        if (e.cause?.code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' || e.cause?.code === 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY') {
            try {
                return await getJsonWithIntermediate(url, { 'Accept': 'application/json', 'User-Agent': 'CRS-Calculator/1.0', ...headers });
            } catch (e2) {
                throw new Error(`${new URL(url).host}: incomplete certificate chain, and fetching the missing certificate failed (${e2.message})`);
            }
        }
        // Node's "fetch failed" hides the real reason (DNS, TLS certificate, timeout...) in e.cause
        const cause = e.cause ? ` (${e.cause.code || ''} ${e.cause.message || ''})`.replace(/\s+\)/, ')') : '';
        const reason = e.name === 'AbortError' ? `timed out after ${TIMEOUT_MS / 1000}s` : `${e.message}${cause}`;
        throw new Error(`${new URL(url).host}: ${reason}`);
    } finally {
        clearTimeout(timer);
    }
}

const toNum = (v) => {
    const n = typeof v === 'string' ? parseFloat(v.replace(/,/g, '')) : Number(v);
    return Number.isFinite(n) && n > 0 ? n : null;
};

// Find the USD row anywhere in CBE's JSON (the field names have changed over time).
function findUsdRow(node) {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node)) {
        for (const item of node) {
            const hit = findUsdRow(item);
            if (hit) return hit;
        }
        return null;
    }
    const code = node.CurrencyCode ?? node.currencyCode ?? node.code ?? node.currency?.CurrencyCode ?? node.currency?.code ?? node.currency;
    if (typeof code === 'string' && code.trim().toUpperCase() === 'USD') {
        const hasRate = Object.keys(node).some(k => /sell/i.test(k));
        if (hasRate) return node;
    }
    for (const v of Object.values(node)) {
        if (v && typeof v === 'object') {
            const hit = findUsdRow(v);
            if (hit) return hit;
        }
    }
    return null;
}

function pick(row, patterns) {
    for (const p of patterns) {
        const key = Object.keys(row).find(k => p.test(k));
        if (key) {
            const n = toNum(row[key]);
            if (n) return n;
        }
    }
    return null;
}

async function fromCbe() {
    let data = null;
    const failures = [];
    for (const url of CBE_APIS) {
        try { data = await getJson(url); break; } catch (e) { failures.push(e.message); }
    }
    if (!data) throw new Error(failures.join(' | '));
    const row = findUsdRow(data);
    if (!row) throw new Error('USD row not found in CBE response');
    // Prefer the transactional (transfer) rate; fall back to the cash rate.
    const sell = pick(row, [/^transaction\w*sell/i, /transfer\w*sell/i, /^cash\w*sell/i, /sell/i]);
    const buy = pick(row, [/^transaction\w*buy/i, /transfer\w*buy/i, /^cash\w*buy/i, /buy/i]);
    if (!sell) throw new Error('No USD selling rate in CBE response');
    const first = Array.isArray(data) ? data[0] : data;
    const rateDate = first?.Date ?? first?.date ?? first?.attributes?.Date ?? null;
    return {
        rate_buy: buy ?? sell,
        rate_sell: sell,
        rate_date: rateDate,
        source: 'Commercial Bank of Ethiopia',
        source_url: CBE_PAGE
    };
}

async function fromAllRatesToday() {
    const key = process.env.ALLRATESTODAY_API_KEY;
    if (!key) throw new Error('backup source not configured');
    const r = await getJson('https://allratestoday.com/api/v1/bank-rates/et/cbeth?ccy=USD', { Authorization: `Bearer ${key}` });
    const sell = toNum(r.sell ?? r.rates?.[0]?.sell);
    const buy = toNum(r.buy ?? r.rates?.[0]?.buy);
    if (!sell) throw new Error('No USD rate from AllRatesToday');
    return {
        rate_buy: buy ?? sell,
        rate_sell: sell,
        rate_date: r.bank_updated_at ?? r.captured_at ?? null,
        source: 'Commercial Bank of Ethiopia (via AllRatesToday)',
        source_url: CBE_PAGE
    };
}

export default async function handler(req, res) {
    const errors = [];
    for (const source of [fromCbe, fromAllRatesToday]) {
        try {
            const result = await source();
            res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
            return res.status(200).json({ ...result, fetched_at: new Date().toISOString() });
        } catch (e) {
            errors.push(`${source.name}: ${e.message}`);
        }
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'Could not read the bank exchange rate', details: errors });
}
