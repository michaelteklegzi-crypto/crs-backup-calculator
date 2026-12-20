/**
 * Staff access rules, kept free of Vercel and Supabase specifics so they can be unit-tested.
 *
 * Field officers never receive codes themselves. When an officer needs one, the app creates a
 * 6-digit code that the admin sees in the portal's Staff tab, and also asks Supabase to email a
 * one-time code (OTP) to the admin's registered email. Either code works. The officer asks the
 * admin for it, which is the admin's approval:
 *   - new officer:     request access (name, email, password) -> enter the admin's code -> account active
 *   - forgot password: request a reset -> enter the admin's code + new password -> sign in with it
 * Only the most recent request can use the admin's latest code, because each new code replaces the last.
 * The admin's own forgotten password goes through Supabase's normal reset email.
 *
 * deps: {
 *   users: { list(), create({email,password,name}), setRole(id, role|null), setPassword(id, pw), remove(id), sendAdminResetEmail(email, redirectTo) },
 *   otp:   { send(adminEmail), verify(adminEmail, code) -> boolean },
 *   store: { insertRequest, listRequests, getRequest, pendingRequestFor(userId), updateRequest, countPendingRequests,
 *            insertOtp(row), latestOtp(), countOtpSince(userId, iso), updateOtp(id, patch), listOpenOtp(nowIso) },
 *   now: () => Date,
 *   randomCode: () => '123456'
 * }
 */

export const OTP_MINUTES = 60;          // Supabase's default OTP lifetime
export const MAX_ATTEMPTS = 5;
export const MAX_OTP_PER_HOUR = 3;
export const MAX_PENDING_REQUESTS = 20;
export const MIN_PASSWORD = 8;

export class StaffError extends Error {
    constructor(status, message) { super(message); this.status = status; }
}

const norm = (e) => String(e || '').trim().toLowerCase();
const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const roleOf = (u) => String(u?.app_metadata?.role ?? '').trim().toLowerCase() || null;

async function findUser(deps, email) {
    return (await deps.users.list()).find((u) => norm(u.email) === email) || null;
}

async function adminEmails(deps) {
    return (await deps.users.list()).filter((u) => roleOf(u) === 'admin').map((u) => u.email);
}

function checkPassword(pw) {
    if (typeof pw !== 'string' || pw.length < MIN_PASSWORD) {
        throw new StaffError(400, `Use a password of at least ${MIN_PASSWORD} characters.`);
    }
}

// Ask Supabase to email a fresh code to the admin and remember which officer it is for.
async function issueOtp(deps, user, kind) {
    const now = deps.now();
    const hourAgo = new Date(now.getTime() - 3600e3).toISOString();
    if ((await deps.store.countOtpSince(user.id, hourAgo)) >= MAX_OTP_PER_HOUR) {
        throw new StaffError(429, 'Too many codes were requested in the last hour. Try again later.');
    }
    const admins = await adminEmails(deps);
    if (!admins.length) throw new StaffError(503, 'No admin account is set up to receive codes.');
    // The email is a convenience: the code in the Staff tab works even if the email never arrives.
    let emailed = true;
    await Promise.all(admins.map((a) => deps.otp.send(a))).catch(() => { emailed = false; });
    const previous = await deps.store.latestOtp();
    if (previous && !previous.used_at) await deps.store.updateOtp(previous.id, { used_at: now.toISOString(), outcome: 'replaced by a newer code' });
    await deps.store.insertOtp({
        user_id: user.id, email: norm(user.email), kind, attempts: 0, code: deps.randomCode(),
        created_at: now.toISOString(), expires_at: new Date(now.getTime() + OTP_MINUTES * 60e3).toISOString()
    });
    return { emailed };
}

// Check the officer's code against the admin's latest code. Returns the OTP row on success.
async function useOtp(deps, user, kind, code) {
    const wrong = new StaffError(400, 'That code is wrong or has expired. Ask the admin for a new one.');
    const now = deps.now();
    const entry = await deps.store.latestOtp();
    if (!entry || entry.user_id !== user.id || entry.kind !== kind || entry.used_at
        || new Date(entry.expires_at) <= now || entry.attempts >= MAX_ATTEMPTS) throw wrong;
    code = String(code || '').replace(/\s/g, '');
    let ok = !!entry.code && code === entry.code;
    if (!ok && /^\d{6,10}$/.test(code)) {
        for (const a of await adminEmails(deps)) {
            if (await deps.otp.verify(a, code)) { ok = true; break; }
        }
    }
    if (!ok) {
        const attempts = entry.attempts + 1;
        await deps.store.updateOtp(entry.id, attempts >= MAX_ATTEMPTS
            ? { attempts, used_at: now.toISOString(), outcome: 'too many wrong codes' }
            : { attempts });
        throw wrong;
    }
    return entry;
}

// ---------- Public actions (no sign-in) ----------

export async function requestAccess(deps, { name, email, password }) {
    email = norm(email);
    name = String(name || '').trim();
    if (!name) throw new StaffError(400, 'Add your full name.');
    if (!isEmail(email)) throw new StaffError(400, 'Enter a valid email address.');
    checkPassword(password);
    if ((await deps.store.countPendingRequests()) >= MAX_PENDING_REQUESTS) {
        throw new StaffError(429, 'Too many requests are waiting. Contact the admin directly.');
    }
    if (await findUser(deps, email)) {
        throw new StaffError(409, 'An account with this email already exists. Sign in, use Forgot password, or enter your activation code.');
    }
    const user = await deps.users.create({ email, password, name });
    const request = await deps.store.insertRequest({
        user_id: user.id, email, full_name: name, status: 'pending', created_at: deps.now().toISOString()
    });
    await issueOtp(deps, user, 'activate');
    return { ok: true, requestId: request.id };
}

// Send a new activation code for an account that is still waiting (e.g. the first code expired).
export async function resendActivation(deps, { email }) {
    email = norm(email);
    const user = isEmail(email) ? await findUser(deps, email) : null;
    if (!user || roleOf(user) || !(await deps.store.pendingRequestFor(user.id))) {
        throw new StaffError(404, 'No access request is waiting for this email. Use Request field access.');
    }
    await issueOtp(deps, user, 'activate');
    return { ok: true };
}

export async function activate(deps, { email, code }) {
    email = norm(email);
    const user = isEmail(email) ? await findUser(deps, email) : null;
    const request = user ? await deps.store.pendingRequestFor(user.id) : null;
    if (!user || roleOf(user) || !request) throw new StaffError(400, 'That code is wrong or has expired. Ask the admin for a new one.');
    const entry = await useOtp(deps, user, 'activate', code);
    await deps.users.setRole(user.id, 'field');
    const now = deps.now().toISOString();
    await deps.store.updateRequest(request.id, { status: 'approved', decided_at: now, decided_by: null });
    await deps.store.updateOtp(entry.id, { used_at: now, outcome: 'account activated' });
    return { ok: true };
}

export async function requestReset(deps, { email, redirectTo }) {
    email = norm(email);
    const user = isEmail(email) ? await findUser(deps, email) : null;
    const role = roleOf(user);
    if (role === 'admin') {
        await deps.users.sendAdminResetEmail(email, redirectTo).catch(() => {});
        return { ok: true, kind: 'link' };
    }
    if (role === 'field') {
        await issueOtp(deps, user, 'reset');
        return { ok: true, kind: 'code' };
    }
    if (user && (await deps.store.pendingRequestFor(user.id))) {
        throw new StaffError(400, 'This account isn\u2019t active yet. Ask the admin for your activation code.');
    }
    throw new StaffError(404, 'No staff account uses this email. Check the spelling, or use Request field access.');
}

export async function completeReset(deps, { email, code, password }) {
    email = norm(email);
    checkPassword(password);
    const user = isEmail(email) ? await findUser(deps, email) : null;
    if (!user || roleOf(user) !== 'field') throw new StaffError(400, 'That code is wrong or has expired. Ask the admin for a new one.');
    const entry = await useOtp(deps, user, 'reset', code);
    await deps.users.setPassword(user.id, password);
    await deps.store.updateOtp(entry.id, { used_at: deps.now().toISOString(), outcome: 'password changed' });
    return { ok: true };
}

// ---------- Admin actions ----------

export async function overview(deps) {
    const users = await deps.users.list();
    const requests = await deps.store.listRequests();
    const open = await deps.store.listOpenOtp(deps.now().toISOString());
    return {
        staff: users
            .filter((u) => roleOf(u))
            .map((u) => ({ id: u.id, email: u.email, name: u.user_metadata?.full_name || '', role: roleOf(u), lastSignIn: u.last_sign_in_at || null }))
            .sort((a, b) => (a.role === b.role ? a.email.localeCompare(b.email) : a.role === 'admin' ? -1 : 1)),
        pending: requests.filter((r) => r.status === 'pending'),
        waiting: open.map((o) => ({ id: o.id, email: o.email, kind: o.kind, code: o.code || null, sentAt: o.created_at, expiresAt: o.expires_at }))
    };
}

export async function decide(deps, { requestId, approve }, adminId) {
    const request = await deps.store.getRequest(requestId);
    if (!request || request.status !== 'pending') throw new StaffError(404, 'This request has already been handled.');
    if (approve) await deps.users.setRole(request.user_id, 'field');
    else await deps.users.remove(request.user_id).catch(() => {});
    await deps.store.updateRequest(requestId, { status: approve ? 'approved' : 'rejected', decided_at: deps.now().toISOString(), decided_by: adminId });
    return { ok: true };
}

export async function revoke(deps, { userId }, adminId) {
    if (userId === adminId) throw new StaffError(400, 'You can\u2019t remove your own admin access.');
    const user = (await deps.users.list()).find((u) => u.id === userId);
    if (!user) throw new StaffError(404, 'User not found.');
    if (roleOf(user) === 'admin') throw new StaffError(400, 'Admin accounts can only be changed in Supabase.');
    await deps.users.setRole(userId, null);
    return { ok: true };
}
