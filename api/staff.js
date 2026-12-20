/**
 * POST /api/staff  { action, ... }
 *
 * Public:  request-access {name, email, password}   -> code emailed to the admin
 *          resend-activation {email}
 *          activate {email, code}
 *          request-reset {email, redirectTo}         -> code emailed to the admin (field officers)
 *          complete-reset {email, code, password}
 * Admin (Authorization: Bearer <admin session token>):
 *          overview | approve {requestId} | reject {requestId} | revoke {userId}
 *
 * Needs SUPABASE_SERVICE_ROLE_KEY in the Vercel environment. Codes are generated and emailed
 * by Supabase Auth (email OTP) to the admin's registered email; the Magic Link email template
 * must show {{ .Token }} (see README).
 */
import { createClient } from '@supabase/supabase-js';
import { randomInt } from 'node:crypto';
import * as core from './_staff-core.js';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://sgujhtscljahoagparmc.supabase.co';

function serviceKey() {
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!key) throw new core.StaffError(503, 'Staff management isn\u2019t set up yet: add SUPABASE_SERVICE_ROLE_KEY in Vercel.');
    return key;
}

// A fresh client every time. Verifying the admin's code signs that client in as the admin,
// so it must never be the client used for user and database changes.
const freshClient = () => createClient(SUPABASE_URL, serviceKey(), { auth: { persistSession: false, autoRefreshToken: false } });

function check({ data, error }) {
    if (error) throw new core.StaffError(500, error.message);
    return data;
}

async function count(query) {
    const { count: n, error } = await query;
    if (error) throw new core.StaffError(500, error.message);
    return n || 0;
}

function makeDeps(sb) {
    const users = {
        async list() {
            const all = [];
            for (let page = 1; page < 50; page++) {
                const { users: batch } = check(await sb.auth.admin.listUsers({ page, perPage: 200 }));
                all.push(...batch);
                if (batch.length < 200) break;
            }
            return all;
        },
        async create({ email, password, name }) {
            return check(await sb.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } })).user;
        },
        async setRole(id, role) { check(await sb.auth.admin.updateUserById(id, { app_metadata: { role } })); },
        async setPassword(id, password) { check(await sb.auth.admin.updateUserById(id, { password })); },
        async remove(id) { check(await sb.auth.admin.deleteUser(id)); },
        async sendAdminResetEmail(email, redirectTo) {
            const { error } = await freshClient().auth.resetPasswordForEmail(email, redirectTo ? { redirectTo } : undefined);
            if (error) throw error;
        }
    };
    const store = {
        async insertRequest(r) { return check(await sb.from('staff_requests').insert(r).select().single()); },
        async listRequests() { return check(await sb.from('staff_requests').select('*').order('created_at', { ascending: false }).limit(100)); },
        async getRequest(id) { return check(await sb.from('staff_requests').select('*').eq('id', id).maybeSingle()); },
        async pendingRequestFor(userId) {
            return check(await sb.from('staff_requests').select('*').eq('user_id', userId).eq('status', 'pending')
                .order('created_at', { ascending: false }).limit(1).maybeSingle());
        },
        async updateRequest(id, patch) { check(await sb.from('staff_requests').update(patch).eq('id', id)); },
        countPendingRequests: () => count(sb.from('staff_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending')),
        async insertOtp(row) {
            let r = await sb.from('staff_otp_requests').insert(row);
            // Before the 20261220 migration there is no code column: keep working with email codes only.
            if (r.error && /code/i.test(r.error.message || '')) { const { code, ...rest } = row; r = await sb.from('staff_otp_requests').insert(rest); }
            check(r);
        },
        async latestOtp() { return check(await sb.from('staff_otp_requests').select('*').order('created_at', { ascending: false }).limit(1).maybeSingle()); },
        countOtpSince: (userId, iso) => count(sb.from('staff_otp_requests').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', iso)),
        async updateOtp(id, patch) { check(await sb.from('staff_otp_requests').update(patch).eq('id', id)); },
        async listOpenOtp(nowIso) {
            return check(await sb.from('staff_otp_requests').select('*').is('used_at', null).gt('expires_at', nowIso).order('created_at', { ascending: false }));
        }
    };
    const otp = {
        async send(adminEmail) {
            const { error } = await freshClient().auth.signInWithOtp({ email: adminEmail, options: { shouldCreateUser: false } });
            if (error) throw error;
        },
        async verify(adminEmail, token) {
            const { data, error } = await freshClient().auth.verifyOtp({ email: adminEmail, token, type: 'email' });
            return !error && !!data?.user;
        }
    };
    return { users, store, otp, now: () => new Date(), randomCode: () => String(randomInt(0, 1e6)).padStart(6, '0') };
}

async function requireAdmin(sb, req) {
    const token = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) throw new core.StaffError(401, 'Sign in as the admin first.');
    const { data, error } = await sb.auth.getUser(token);
    const role = String(data?.user?.app_metadata?.role ?? '').toLowerCase();
    if (error || role !== 'admin') throw new core.StaffError(403, 'Only the admin can do this.');
    return data.user;
}

function safeRedirect(req, url) {
    try {
        const u = new URL(url);
        return u.host === String(req.headers?.host || '') ? u.toString() : undefined;
    } catch { return undefined; }
}

// GET /api/staff: setup self-check. Reports which piece is missing, never the key itself.
async function setupCheck() {
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    const out = {
        serviceKey: !key ? 'missing' : key.startsWith('sb_secret_') ? 'secret key (sb_secret_)' : key.startsWith('eyJ') ? 'legacy service_role key' : key.startsWith('sb_publishable_') ? 'WRONG: this is the publishable key' : 'unrecognised format',
        supabaseUrl: SUPABASE_URL.replace(/^https:\/\//, '')
    };
    if (!key) return out;
    const sb = freshClient();
    try {
        const { data, error } = await sb.auth.admin.listUsers({ page: 1, perPage: 200 });
        if (error) out.users = `error: ${error.message}`;
        else {
            const roles = data.users.map((u) => String(u.app_metadata?.role ?? '').toLowerCase());
            out.users = `ok (${data.users.length} accounts, ${roles.filter((r) => r === 'admin').length} admin, ${roles.filter((r) => r === 'field').length} field)`;
        }
    } catch (e) { out.users = `error: ${e.message}`; }
    try {
        const { error } = await sb.from('staff_otp_requests').select('code', { head: true, count: 'exact' });
        out.codeColumn = error ? `missing: run supabase/migrations/20261220_staff_codes.sql` : 'ok';
    } catch (e) { out.codeColumn = `error: ${e.message}`; }
    for (const t of ['staff_requests', 'staff_otp_requests']) {
        try {
            const { error } = await sb.from(t).select('id', { head: true, count: 'exact' });
            out[t] = error ? `error: ${error.message}` : 'ok';
        } catch (e) { out[t] = `error: ${e.message}`; }
    }
    return out;
}

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET') {
        try { return res.status(200).json(await setupCheck()); } catch (e) { return res.status(200).json({ error: e.message }); }
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    try {
        const sb = freshClient();
        const deps = makeDeps(sb);
        switch (body.action) {
            case 'request-access': return res.status(200).json(await core.requestAccess(deps, body));
            case 'resend-activation': return res.status(200).json(await core.resendActivation(deps, body));
            case 'activate': return res.status(200).json(await core.activate(deps, body));
            case 'request-reset': return res.status(200).json(await core.requestReset(deps, { email: body.email, redirectTo: safeRedirect(req, body.redirectTo) }));
            case 'complete-reset': return res.status(200).json(await core.completeReset(deps, body));
        }
        const admin = await requireAdmin(freshClient(), req);
        switch (body.action) {
            case 'overview': return res.status(200).json(await core.overview(deps));
            case 'approve': return res.status(200).json(await core.decide(deps, { requestId: body.requestId, approve: true }, admin.id));
            case 'reject': return res.status(200).json(await core.decide(deps, { requestId: body.requestId, approve: false }, admin.id));
            case 'revoke': return res.status(200).json(await core.revoke(deps, { userId: body.userId }, admin.id));
            default: return res.status(400).json({ error: 'Unknown action.' });
        }
    } catch (e) {
        const status = e instanceof core.StaffError ? e.status : 500;
        if (status >= 500) console.error('staff api', body.action, e);
        return res.status(status).json({ error: status === 500 ? 'Something went wrong on the server. Try again in a minute.' : e.message, ...(status === 500 ? { detail: String(e.message || '').slice(0, 200) } : {}) });
    }
}
