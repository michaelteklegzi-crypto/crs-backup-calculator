/**
 * POST /api/staff  { action, ... }
 *
 * Public:  request-access {name, email, password}
 *          request-reset  {email, redirectTo}
 *          complete-reset {email, code, password}
 * Admin (Authorization: Bearer <admin session token>):
 *          overview | approve {requestId} | reject {requestId} | revoke {userId}
 *
 * Needs SUPABASE_SERVICE_ROLE_KEY in the Vercel environment. Emails to the admin go out
 * through SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS (/ SMTP_FROM) when they are set;
 * without them, codes and requests still show in the admin portal's Staff tab.
 */
import { createClient } from '@supabase/supabase-js';
import { randomInt } from 'node:crypto';
import * as core from './_staff-core.js';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://sgujhtscljahoagparmc.supabase.co';

function supabaseAdmin() {
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!key) throw new core.StaffError(503, 'Staff management isn\u2019t set up yet: add SUPABASE_SERVICE_ROLE_KEY in Vercel.');
    return createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function check({ data, error }) {
    if (error) throw new core.StaffError(500, error.message);
    return data;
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
        async setRole(id, role) {
            check(await sb.auth.admin.updateUserById(id, { app_metadata: { role } }));
        },
        async setPassword(id, password) {
            check(await sb.auth.admin.updateUserById(id, { password }));
        },
        async remove(id) {
            check(await sb.auth.admin.deleteUser(id));
        },
        async sendAdminResetEmail(email, redirectTo) {
            check(await sb.auth.resetPasswordForEmail(email, redirectTo ? { redirectTo } : undefined));
        }
    };
    const store = {
        async insertRequest(r) { return check(await sb.from('staff_requests').insert(r).select().single()); },
        async listRequests() { return check(await sb.from('staff_requests').select('*').order('created_at', { ascending: false }).limit(100)); },
        async getRequest(id) { return check(await sb.from('staff_requests').select('*').eq('id', id).maybeSingle()); },
        async updateRequest(id, patch) { check(await sb.from('staff_requests').update(patch).eq('id', id)); },
        async countPendingRequests() {
            const { count, error } = await sb.from('staff_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending');
            if (error) throw new core.StaffError(500, error.message);
            return count || 0;
        },
        async insertCode(c) { check(await sb.from('password_reset_codes').insert(c)); },
        async latestCode(userId) {
            return check(await sb.from('password_reset_codes').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(1).maybeSingle());
        },
        async countCodesSince(userId, iso) {
            const { count, error } = await sb.from('password_reset_codes').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', iso);
            if (error) throw new core.StaffError(500, error.message);
            return count || 0;
        },
        async updateCode(id, patch) { check(await sb.from('password_reset_codes').update(patch).eq('id', id)); },
        async listActiveCodes(nowIso) {
            return check(await sb.from('password_reset_codes').select('*').is('used_at', null).gt('expires_at', nowIso).order('created_at', { ascending: false }));
        }
    };
    const mail = {
        async send({ to, subject, text }) {
            const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
            if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return false;
            const { default: nodemailer } = await import('nodemailer');
            const port = Number(SMTP_PORT || 465);
            const transport = nodemailer.createTransport({ host: SMTP_HOST, port, secure: port === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } });
            await transport.sendMail({ from: SMTP_FROM || `CRS Calculator <${SMTP_USER}>`, to, subject, text });
            return true;
        }
    };
    return { users, store, mail, now: () => new Date(), randomCode: () => String(randomInt(0, 1e6)).padStart(6, '0') };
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
        const host = String(req.headers?.host || '');
        return u.host === host ? u.toString() : undefined;
    } catch { return undefined; }
}

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    try {
        const sb = supabaseAdmin();
        const deps = makeDeps(sb);
        switch (body.action) {
            case 'request-access': return res.status(200).json(await core.requestAccess(deps, body));
            case 'request-reset': return res.status(200).json(await core.requestReset(deps, { email: body.email, redirectTo: safeRedirect(req, body.redirectTo) }));
            case 'complete-reset': return res.status(200).json(await core.completeReset(deps, body));
        }
        const admin = await requireAdmin(sb, req);
        switch (body.action) {
            case 'overview': return res.status(200).json(await core.overview(deps));
            case 'approve': return res.status(200).json(await core.decide(deps, { requestId: body.requestId, approve: true }, admin.id));
            case 'reject': return res.status(200).json(await core.decide(deps, { requestId: body.requestId, approve: false }, admin.id));
            case 'revoke': return res.status(200).json(await core.revoke(deps, { userId: body.userId }, admin.id));
            default: return res.status(400).json({ error: 'Unknown action.' });
        }
    } catch (e) {
        const status = e instanceof core.StaffError ? e.status : 500;
        if (status === 500) console.error('staff api', e);
        return res.status(status).json({ error: status === 500 ? 'Something went wrong on the server. Try again in a minute.' : e.message });
    }
}
