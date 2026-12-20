import { describe, it, expect, beforeEach } from 'vitest';
import * as core from '../api/_staff-core.js';

// In-memory stand-ins for Supabase. The "admin's inbox" holds the latest code Supabase emailed.
function fakeDeps() {
    let t = new Date('2026-12-17T10:00:00Z');
    let n = 0;
    const userList = [
        { id: 'admin1', email: 'boss@icloud.com', app_metadata: { role: 'admin' }, user_metadata: { full_name: 'Boss' } },
        { id: 'field1', email: 'field@example.com', app_metadata: { role: 'field' }, user_metadata: { full_name: 'Field One' } }
    ];
    const requests = [], otps = [], passwords = {}, adminResets = [], inbox = {};
    let nextCode = 100000;
    let ownCode = 500000;
    let emailWorks = true;
    return {
        state: { userList, requests, otps, passwords, adminResets, inbox, tick: (ms) => { t = new Date(t.getTime() + ms); }, breakEmail: () => { emailWorks = false; } },
        now: () => t,
        randomCode: () => String(++ownCode),
        otp: {
            send: async (email) => { if (!emailWorks) throw new Error('535 authentication failed'); inbox[email] = String(++nextCode); },
            verify: async (email, code) => { const ok = inbox[email] === code; if (ok) delete inbox[email]; return ok; }
        },
        users: {
            list: async () => userList,
            create: async ({ email, password, name }) => { const u = { id: `u${++n}`, email, app_metadata: {}, user_metadata: { full_name: name } }; userList.push(u); passwords[u.id] = password; return u; },
            setRole: async (id, role) => { userList.find((u) => u.id === id).app_metadata = { role }; },
            setPassword: async (id, pw) => { passwords[id] = pw; },
            remove: async (id) => { userList.splice(userList.findIndex((u) => u.id === id), 1); },
            sendAdminResetEmail: async (email) => { adminResets.push(email); }
        },
        store: {
            insertRequest: async (r) => { const row = { id: `r${++n}`, ...r }; requests.push(row); return row; },
            listRequests: async () => requests,
            getRequest: async (id) => requests.find((r) => r.id === id) || null,
            pendingRequestFor: async (uid) => requests.find((r) => r.user_id === uid && r.status === 'pending') || null,
            updateRequest: async (id, p) => Object.assign(requests.find((r) => r.id === id), p),
            countPendingRequests: async () => requests.filter((r) => r.status === 'pending').length,
            insertOtp: async (o) => { otps.push({ id: `o${++n}`, seq: n, ...o }); },
            latestOtp: async () => [...otps].sort((a, b) => b.seq - a.seq)[0] || null,
            countOtpSince: async (uid, iso) => otps.filter((o) => o.user_id === uid && o.created_at >= iso).length,
            updateOtp: async (id, p) => Object.assign(otps.find((o) => o.id === id), p),
            listOpenOtp: async (iso) => otps.filter((o) => !o.used_at && o.expires_at > iso)
        }
    };
}

const ADMIN = 'boss@icloud.com';

describe('new field officer: first sign-in needs the admin\u2019s code', () => {
    let d;
    beforeEach(() => { d = fakeDeps(); });

    it('creates the account with no role and emails a code to the admin only', async () => {
        await core.requestAccess(d, { name: 'New Officer', email: ' New@Example.com ', password: 'longenough' });
        const u = d.state.userList.find((x) => x.email === 'new@example.com');
        expect(u.app_metadata.role).toBeUndefined();
        expect(Object.keys(d.state.inbox)).toEqual([ADMIN]);
        expect(d.state.requests[0].status).toBe('pending');
    });

    it('the admin\u2019s code activates the account as a field officer', async () => {
        await core.requestAccess(d, { name: 'New Officer', email: 'new@example.com', password: 'longenough' });
        await expect(core.activate(d, { email: 'new@example.com', code: '999999' })).rejects.toThrow(/wrong or has expired/);
        await core.activate(d, { email: 'new@example.com', code: d.state.inbox[ADMIN] });
        expect(d.state.userList.find((x) => x.email === 'new@example.com').app_metadata.role).toBe('field');
        expect(d.state.requests[0].status).toBe('approved');
    });

    it('expired activation codes are refused and a new one can be sent', async () => {
        await core.requestAccess(d, { name: 'A', email: 'a@b.co', password: 'longenough' });
        const first = d.state.inbox[ADMIN];
        d.state.tick(61 * 60e3);
        await expect(core.activate(d, { email: 'a@b.co', code: first })).rejects.toThrow(/expired/);
        await core.resendActivation(d, { email: 'a@b.co' });
        await core.activate(d, { email: 'a@b.co', code: d.state.inbox[ADMIN] });
        expect(d.state.userList.find((x) => x.email === 'a@b.co').app_metadata.role).toBe('field');
    });

    it('rejects short passwords and existing emails', async () => {
        await expect(core.requestAccess(d, { name: 'A', email: 'a@b.co', password: 'short' })).rejects.toThrow(/at least 8/);
        await expect(core.requestAccess(d, { name: 'A', email: 'FIELD@example.com', password: 'longenough' })).rejects.toThrow(/already exists/);
    });

    it('the admin can still approve or reject from the Staff tab', async () => {
        const { requestId } = await core.requestAccess(d, { name: 'A', email: 'a@b.co', password: 'longenough' });
        await core.decide(d, { requestId, approve: true }, 'admin1');
        expect(d.state.userList.find((u) => u.email === 'a@b.co').app_metadata.role).toBe('field');
        const second = await core.requestAccess(d, { name: 'B', email: 'b@b.co', password: 'longenough' });
        await core.decide(d, { requestId: second.requestId, approve: false }, 'admin1');
        expect(d.state.userList.find((u) => u.email === 'b@b.co')).toBeUndefined();
    });
});

describe('field officer password change with the admin\u2019s code', () => {
    let d;
    beforeEach(() => { d = fakeDeps(); });

    it('emails the code to the admin, and the code sets the new password once', async () => {
        expect(await core.requestReset(d, { email: 'field@example.com' })).toEqual({ ok: true, kind: 'code' });
        const code = d.state.inbox[ADMIN];
        await core.completeReset(d, { email: 'field@example.com', code: `${code.slice(0, 3)} ${code.slice(3)}`, password: 'brandnew99' });
        expect(d.state.passwords.field1).toBe('brandnew99');
        await expect(core.completeReset(d, { email: 'field@example.com', code, password: 'again12345' })).rejects.toThrow(/wrong or has expired/);
    });

    it('a code issued for one officer can\u2019t be used by another', async () => {
        await core.requestAccess(d, { name: 'Other', email: 'other@example.com', password: 'longenough' });
        await core.requestReset(d, { email: 'field@example.com' });
        await expect(core.activate(d, { email: 'other@example.com', code: d.state.inbox[ADMIN] })).rejects.toThrow(/wrong or has expired/);
    });

    it('locks after 5 wrong codes', async () => {
        await core.requestReset(d, { email: 'field@example.com' });
        const code = d.state.inbox[ADMIN];
        for (let i = 0; i < 5; i++) {
            await expect(core.completeReset(d, { email: 'field@example.com', code: '000000', password: 'brandnew99' })).rejects.toThrow();
        }
        await expect(core.completeReset(d, { email: 'field@example.com', code, password: 'brandnew99' })).rejects.toThrow(/wrong/);
        expect(d.state.passwords.field1).toBeUndefined();
    });

    it('allows at most 3 codes an hour per officer', async () => {
        for (let i = 0; i < 3; i++) { await core.requestReset(d, { email: 'field@example.com' }); d.state.tick(1000); }
        await expect(core.requestReset(d, { email: 'field@example.com' })).rejects.toThrow(/Too many codes/);
    });

    it('the admin gets their own reset email; unknown emails get a clear answer', async () => {
        expect(await core.requestReset(d, { email: ADMIN })).toEqual({ ok: true, kind: 'link' });
        expect(d.state.adminResets).toEqual([ADMIN]);
        await expect(core.requestReset(d, { email: 'nobody@example.com' })).rejects.toThrow(/No staff account/);
    });
});

describe('codes in the Staff tab', () => {
    it('work when the email never arrives, and show only in the admin overview', async () => {
        const d = fakeDeps();
        d.state.breakEmail();
        await core.requestAccess(d, { name: 'New', email: 'new@example.com', password: 'longenough' });
        expect(d.state.inbox).toEqual({});
        const o = await core.overview(d);
        const code = o.waiting[0].code;
        expect(code).toMatch(/^\d{6}$/);
        await core.activate(d, { email: 'new@example.com', code });
        expect(d.state.userList.find((u) => u.email === 'new@example.com').app_metadata.role).toBe('field');
    });

    it('either the emailed code or the Staff-tab code works, once', async () => {
        const d = fakeDeps();
        await core.requestReset(d, { email: 'field@example.com' });
        const tabCode = (await core.overview(d)).waiting[0].code;
        expect(tabCode).not.toBe(d.state.inbox[ADMIN]);
        await core.completeReset(d, { email: 'field@example.com', code: tabCode, password: 'brandnew99' });
        expect(d.state.passwords.field1).toBe('brandnew99');
        await expect(core.completeReset(d, { email: 'field@example.com', code: tabCode, password: 'again12345' })).rejects.toThrow();
    });
});

describe('admin overview and revoke', () => {
    it('lists staff, pending requests and codes waiting to be used; revoke keeps admins safe', async () => {
        const d = fakeDeps();
        await core.requestAccess(d, { name: 'A', email: 'a@b.co', password: 'longenough' });
        d.state.tick(70 * 1000);
        await core.requestReset(d, { email: 'field@example.com' });
        const o = await core.overview(d);
        expect(o.staff.map((s) => s.role)).toEqual(['admin', 'field']);
        expect(o.pending).toHaveLength(1);
        expect(o.waiting.map((w) => [w.email, w.kind])).toEqual([['field@example.com', 'reset']]);
        expect(JSON.stringify(o)).not.toContain(d.state.inbox[ADMIN]);
        await core.revoke(d, { userId: 'field1' }, 'admin1');
        expect(d.state.userList.find((u) => u.id === 'field1').app_metadata.role).toBeNull();
        await expect(core.revoke(d, { userId: 'admin1' }, 'admin1')).rejects.toThrow();
    });
});
