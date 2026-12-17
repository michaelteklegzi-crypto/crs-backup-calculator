import { describe, it, expect, beforeEach } from 'vitest';
import * as core from '../api/_staff-core.js';

function fakeDeps() {
    let t = new Date('2026-12-17T10:00:00Z');
    let n = 0;
    const userList = [
        { id: 'admin1', email: 'boss@icloud.com', app_metadata: { role: 'admin' }, user_metadata: { full_name: 'Boss' } },
        { id: 'field1', email: 'field@example.com', app_metadata: { role: 'field' }, user_metadata: { full_name: 'Field One' } }
    ];
    const requests = [], codes = [], mails = [], passwords = {}, adminResets = [];
    let nextCode = '123456';
    return {
        state: { userList, requests, codes, mails, passwords, adminResets, setCode: (c) => { nextCode = c; }, tick: (ms) => { t = new Date(t.getTime() + ms); } },
        now: () => t,
        randomCode: () => nextCode,
        mail: { send: async (m) => { mails.push(m); return true; } },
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
            updateRequest: async (id, p) => Object.assign(requests.find((r) => r.id === id), p),
            countPendingRequests: async () => requests.filter((r) => r.status === 'pending').length,
            insertCode: async (c) => { codes.push({ id: `c${++n}`, ...c }); },
            latestCode: async (uid) => codes.filter((c) => c.user_id === uid).sort((a, b) => b.created_at.localeCompare(a.created_at))[0] || null,
            countCodesSince: async (uid, iso) => codes.filter((c) => c.user_id === uid && c.created_at >= iso).length,
            updateCode: async (id, p) => Object.assign(codes.find((c) => c.id === id), p),
            listActiveCodes: async (iso) => codes.filter((c) => !c.used_at && c.expires_at > iso)
        }
    };
}

describe('field access requests', () => {
    let d;
    beforeEach(() => { d = fakeDeps(); });

    it('creates an account with no role and tells the admin', async () => {
        await core.requestAccess(d, { name: 'New Officer', email: ' New@Example.com ', password: 'longenough' });
        const u = d.state.userList.find((x) => x.email === 'new@example.com');
        expect(u.app_metadata.role).toBeUndefined();
        expect(d.state.requests[0].status).toBe('pending');
        expect(d.state.mails[0].to).toBe('boss@icloud.com');
    });

    it('rejects short passwords and existing emails', async () => {
        await expect(core.requestAccess(d, { name: 'A', email: 'a@b.co', password: 'short' })).rejects.toThrow(/at least 8/);
        await expect(core.requestAccess(d, { name: 'A', email: 'FIELD@example.com', password: 'longenough' })).rejects.toThrow(/already exists/);
    });

    it('approve gives the field role; reject deletes the account', async () => {
        const { requestId } = await core.requestAccess(d, { name: 'A', email: 'a@b.co', password: 'longenough' });
        await core.decide(d, { requestId, approve: true }, 'admin1');
        expect(d.state.userList.find((u) => u.email === 'a@b.co').app_metadata.role).toBe('field');
        await expect(core.decide(d, { requestId, approve: false }, 'admin1')).rejects.toThrow(/already been handled/);

        const second = await core.requestAccess(d, { name: 'B', email: 'b@b.co', password: 'longenough' });
        await core.decide(d, { requestId: second.requestId, approve: false }, 'admin1');
        expect(d.state.userList.find((u) => u.email === 'b@b.co')).toBeUndefined();
    });
});

describe('field officer password reset via the admin', () => {
    let d;
    beforeEach(() => { d = fakeDeps(); });

    it('sends the code to the admin, not the officer, and the code sets the new password', async () => {
        await core.requestReset(d, { email: 'field@example.com' });
        expect(d.state.mails).toHaveLength(1);
        expect(d.state.mails[0].to).toBe('boss@icloud.com');
        expect(d.state.mails[0].text).toContain('123456');
        await core.completeReset(d, { email: 'field@example.com', code: '123 456', password: 'brandnew99' });
        expect(d.state.passwords.field1).toBe('brandnew99');
        await expect(core.completeReset(d, { email: 'field@example.com', code: '123456', password: 'again12345' })).rejects.toThrow(/wrong or has expired/);
    });

    it('answers the same for unknown emails and sends nothing', async () => {
        expect(await core.requestReset(d, { email: 'nobody@example.com' })).toEqual({ ok: true });
        expect(d.state.mails).toHaveLength(0);
    });

    it('sends the admin their own reset email instead of a code', async () => {
        await core.requestReset(d, { email: 'boss@icloud.com' });
        expect(d.state.adminResets).toEqual(['boss@icloud.com']);
        expect(d.state.codes).toHaveLength(0);
    });

    it('expires codes after 30 minutes', async () => {
        await core.requestReset(d, { email: 'field@example.com' });
        d.state.tick(31 * 60e3);
        await expect(core.completeReset(d, { email: 'field@example.com', code: '123456', password: 'brandnew99' })).rejects.toThrow(/expired/);
    });

    it('locks the code after 5 wrong tries', async () => {
        await core.requestReset(d, { email: 'field@example.com' });
        for (let i = 0; i < 5; i++) {
            await expect(core.completeReset(d, { email: 'field@example.com', code: '000000', password: 'brandnew99' })).rejects.toThrow();
        }
        await expect(core.completeReset(d, { email: 'field@example.com', code: '123456', password: 'brandnew99' })).rejects.toThrow(/wrong/);
        expect(d.state.passwords.field1).toBeUndefined();
    });

    it('a new request replaces the old code, and at most 3 codes an hour', async () => {
        await core.requestReset(d, { email: 'field@example.com' });
        d.state.setCode('654321'); d.state.tick(1000);
        await core.requestReset(d, { email: 'field@example.com' });
        await expect(core.completeReset(d, { email: 'field@example.com', code: '123456', password: 'brandnew99' })).rejects.toThrow();
        d.state.tick(1000);
        await core.requestReset(d, { email: 'field@example.com' });
        d.state.tick(1000);
        await core.requestReset(d, { email: 'field@example.com' });
        expect(d.state.codes).toHaveLength(3);
    });
});

describe('admin overview and revoke', () => {
    it('lists staff, pending requests and live codes; revoke removes the role but not from admins', async () => {
        const d = fakeDeps();
        await core.requestAccess(d, { name: 'A', email: 'a@b.co', password: 'longenough' });
        await core.requestReset(d, { email: 'field@example.com' });
        const o = await core.overview(d);
        expect(o.staff.map((s) => s.role)).toEqual(['admin', 'field']);
        expect(o.pending).toHaveLength(1);
        expect(o.codes[0].code).toBe('123456');
        await core.revoke(d, { userId: 'field1' }, 'admin1');
        expect(d.state.userList.find((u) => u.id === 'field1').app_metadata.role).toBeNull();
        await expect(core.revoke(d, { userId: 'admin1' }, 'admin1')).rejects.toThrow();
    });
});
