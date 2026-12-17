/**
 * Staff access rules, kept free of Vercel and Supabase specifics so they can be unit-tested.
 *
 * - Anyone can ask for field access. The account is created without a role, so it can't
 *   sign in to the portal or read data until the admin approves it.
 * - A field officer who forgets their password gets no email themselves: a 6-digit code goes
 *   to the admin, who passes it on if they agree. Code + new password = new password set.
 * - An admin who forgets their password gets Supabase's normal reset email.
 *
 * deps: {
 *   users:  { list(), create({email,password,name}), setRole(id, role|null), setPassword(id, pw), remove(id), sendAdminResetEmail(email) },
 *   store:  { insertRequest(r), listRequests(), getRequest(id), updateRequest(id, patch), countPendingRequests(),
 *             insertCode(c), latestCode(userId), countCodesSince(userId, isoTime), updateCode(id, patch), listActiveCodes(nowIso) },
 *   mail:   { send({to, subject, text}) -> Promise<boolean> },
 *   now:    () => Date,
 *   randomCode: () => '123456'
 * }
 */

export const CODE_MINUTES = 30;
export const MAX_ATTEMPTS = 5;
export const MAX_CODES_PER_HOUR = 3;
export const MAX_PENDING_REQUESTS = 20;
export const MIN_PASSWORD = 8;

export class StaffError extends Error {
    constructor(status, message) { super(message); this.status = status; }
}

const norm = (e) => String(e || '').trim().toLowerCase();
const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const roleOf = (u) => String(u?.app_metadata?.role ?? '').trim().toLowerCase() || null;

async function findUser(deps, email) {
    const all = await deps.users.list();
    return all.find((u) => norm(u.email) === email) || null;
}

async function adminEmails(deps) {
    return (await deps.users.list()).filter((u) => roleOf(u) === 'admin').map((u) => u.email);
}

function checkPassword(pw) {
    if (typeof pw !== 'string' || pw.length < MIN_PASSWORD) {
        throw new StaffError(400, `Use a password of at least ${MIN_PASSWORD} characters.`);
    }
}

// ---------- Public actions (no sign-in) ----------

export async function requestAccess(deps, { name, email, password }) {
    email = norm(email);
    name = String(name || '').trim();
    if (!name) throw new StaffError(400, 'Add your full name.');
    if (!isEmail(email)) throw new StaffError(400, 'Enter a valid email address.');
    checkPassword(password);
    if ((await deps.store.countPendingRequests()) >= MAX_PENDING_REQUESTS) {
        throw new StaffError(429, 'Too many requests are waiting for approval. Contact the admin directly.');
    }
    if (await findUser(deps, email)) {
        throw new StaffError(409, 'An account with this email already exists. Sign in, or use Forgot password.');
    }
    const user = await deps.users.create({ email, password, name });
    const request = await deps.store.insertRequest({
        user_id: user.id, email, full_name: name, status: 'pending', created_at: deps.now().toISOString()
    });
    const admins = await adminEmails(deps);
    await Promise.all(admins.map((to) => deps.mail.send({
        to,
        subject: 'New field access request',
        text: `${name} (${email}) has asked for field officer access to the CRS calculator.\n\nOpen the admin portal, then Staff, to approve or reject the request.`
    }).catch(() => false)));
    return { ok: true, requestId: request.id };
}

export async function requestReset(deps, { email, redirectTo }) {
    email = norm(email);
    // The answer is the same whatever happens, so the form can't be used to find staff emails.
    const reply = { ok: true };
    if (!isEmail(email)) return reply;
    const user = await findUser(deps, email);
    if (!user) return reply;
    const role = roleOf(user);
    if (role === 'admin') {
        await deps.users.sendAdminResetEmail(email, redirectTo).catch(() => {});
        return reply;
    }
    if (role !== 'field') return reply;

    const now = deps.now();
    const hourAgo = new Date(now.getTime() - 3600e3).toISOString();
    if ((await deps.store.countCodesSince(user.id, hourAgo)) >= MAX_CODES_PER_HOUR) return reply;

    const previous = await deps.store.latestCode(user.id);
    if (previous && !previous.used_at) await deps.store.updateCode(previous.id, { used_at: now.toISOString(), outcome: 'replaced' });

    const code = deps.randomCode();
    const expires = new Date(now.getTime() + CODE_MINUTES * 60e3);
    await deps.store.insertCode({
        user_id: user.id, email, code, attempts: 0,
        created_at: now.toISOString(), expires_at: expires.toISOString()
    });
    const name = user.user_metadata?.full_name || email;
    const admins = await adminEmails(deps);
    await Promise.all(admins.map((to) => deps.mail.send({
        to,
        subject: `Password reset code for ${name}`,
        text: `${name} (${email}) asked to reset their CRS calculator password.\n\nCode: ${code}\n\nIf you approve, give them this code. It works once and expires in ${CODE_MINUTES} minutes.\nIf you didn't expect this, ignore this email and the password stays the same.`
    }).catch(() => false)));
    return reply;
}

export async function completeReset(deps, { email, code, password }) {
    email = norm(email);
    code = String(code || '').replace(/\s/g, '');
    checkPassword(password);
    const wrong = new StaffError(400, 'That code is wrong or has expired. Ask the admin for a new one.');
    const user = isEmail(email) ? await findUser(deps, email) : null;
    if (!user || roleOf(user) !== 'field') throw wrong;
    const entry = await deps.store.latestCode(user.id);
    const now = deps.now();
    if (!entry || entry.used_at || new Date(entry.expires_at) <= now || entry.attempts >= MAX_ATTEMPTS) throw wrong;
    if (entry.code !== code) {
        const attempts = entry.attempts + 1;
        await deps.store.updateCode(entry.id, attempts >= MAX_ATTEMPTS
            ? { attempts, used_at: now.toISOString(), outcome: 'too many attempts' }
            : { attempts });
        throw wrong;
    }
    await deps.users.setPassword(user.id, password);
    await deps.store.updateCode(entry.id, { used_at: now.toISOString(), outcome: 'password changed' });
    return { ok: true };
}

// ---------- Admin actions ----------

export async function overview(deps) {
    const users = await deps.users.list();
    const requests = await deps.store.listRequests();
    const codes = await deps.store.listActiveCodes(deps.now().toISOString());
    return {
        staff: users
            .filter((u) => roleOf(u))
            .map((u) => ({ id: u.id, email: u.email, name: u.user_metadata?.full_name || '', role: roleOf(u), lastSignIn: u.last_sign_in_at || null }))
            .sort((a, b) => (a.role === b.role ? a.email.localeCompare(b.email) : a.role === 'admin' ? -1 : 1)),
        pending: requests.filter((r) => r.status === 'pending'),
        codes: codes.map((c) => ({ id: c.id, email: c.email, code: c.code, expiresAt: c.expires_at }))
    };
}

export async function decide(deps, { requestId, approve }, adminId) {
    const request = await deps.store.getRequest(requestId);
    if (!request || request.status !== 'pending') throw new StaffError(404, 'This request has already been handled.');
    const patch = { status: approve ? 'approved' : 'rejected', decided_at: deps.now().toISOString(), decided_by: adminId };
    if (approve) await deps.users.setRole(request.user_id, 'field');
    else await deps.users.remove(request.user_id).catch(() => {});
    await deps.store.updateRequest(requestId, patch);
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
