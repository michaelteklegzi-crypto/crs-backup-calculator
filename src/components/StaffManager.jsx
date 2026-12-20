import React, { useEffect, useState, useCallback } from 'react';
import { RefreshCw, UserCheck, UserX, KeyRound, Users } from 'lucide-react';
import { supabase } from '../utils/supabaseClient';

// Admin-only: approve field access requests, see password reset codes, remove access.
const card = { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px', padding: '1.25rem', marginBottom: '1.25rem' };
const muted = { color: '#94a3b8', fontSize: '0.85rem' };
const row = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', padding: '0.85rem 0', borderTop: '1px solid rgba(255,255,255,0.06)', flexWrap: 'wrap' };
const when = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'never');
const minutesLeft = (iso) => Math.max(0, Math.round((new Date(iso) - Date.now()) / 60000));

export default function StaffManager({ currentUser }) {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState('');

    const call = useCallback(async (payload) => {
        const { data: s } = await supabase.auth.getSession();
        const res = await fetch('/api/staff', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s?.session?.access_token || ''}` },
            body: JSON.stringify(payload)
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Something went wrong. Try again in a minute.');
        return body;
    }, []);

    const load = useCallback(async () => {
        setError('');
        try { setData(await call({ action: 'overview' })); } catch (e) { setError(e.message); }
    }, [call]);

    useEffect(() => { load(); }, [load]);

    const act = async (key, payload, confirmText) => {
        if (confirmText && !window.confirm(confirmText)) return;
        setBusy(key); setError('');
        try { await call(payload); await load(); } catch (e) { setError(e.message); } finally { setBusy(''); }
    };

    return (
        <div className="animate-fade-in" style={{ maxWidth: '880px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h3 style={{ color: 'white', margin: 0, display: 'flex', gap: '0.6rem', alignItems: 'center' }}><Users size={20} /> Staff access</h3>
                <button className="btn-secondary" onClick={load} style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}><RefreshCw size={14} /> Refresh</button>
            </div>
            {error && <div style={{ ...card, borderColor: 'rgba(248,113,113,0.4)', color: '#fca5a5' }}>{error}</div>}
            {!data && !error && <div style={muted}>Loading…</div>}

            {data && (
                <>
                    <div style={card}>
                        <h4 style={{ color: 'white', margin: '0 0 0.25rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}><KeyRound size={16} /> Codes waiting to be used</h4>
                        <div style={muted}>Give the code to the officer only if you approve. The same request is also emailed to you; either code works. Only the newest request works, and it expires after 1 hour.</div>
                        {data.waiting.length === 0 && <div style={{ ...muted, paddingTop: '0.85rem' }}>Nothing waiting.</div>}
                        {data.waiting.map((w) => (
                            <div key={w.id} style={row}>
                                <div><div style={{ color: 'white' }}>{w.email}</div><div style={muted}>{w.kind === 'activate' ? 'First sign-in (new account)' : 'Password change'} · sent {when(w.sentAt)}</div></div>
                                <div style={{ textAlign: 'right' }}>
                                    {w.code && <div style={{ fontSize: '1.5rem', letterSpacing: '0.25em', color: '#facc15', fontWeight: 700 }}>{w.code}</div>}
                                    <div style={muted}>Expires in {minutesLeft(w.expiresAt)} min</div>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div style={card}>
                        <h4 style={{ color: 'white', margin: '0 0 0.25rem' }}>Field access requests</h4>
                        <div style={muted}>People who asked for a field officer account. They can’t sign in until they enter your code, or you approve them here.</div>
                        {data.pending.length === 0 && <div style={{ ...muted, paddingTop: '0.85rem' }}>No requests waiting.</div>}
                        {data.pending.map((r) => (
                            <div key={r.id} style={row}>
                                <div><div style={{ color: 'white' }}>{r.full_name || r.email}</div><div style={muted}>{r.email} · asked {when(r.created_at)}</div></div>
                                <div style={{ display: 'flex', gap: '0.6rem' }}>
                                    <button className="btn-secondary" disabled={!!busy} onClick={() => act(`rej-${r.id}`, { action: 'reject', requestId: r.id }, `Reject ${r.email}? Their account will be deleted.`)}
                                        style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}><UserX size={14} /> Reject</button>
                                    <button className="btn-primary" disabled={!!busy} onClick={() => act(`app-${r.id}`, { action: 'approve', requestId: r.id })}
                                        style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}><UserCheck size={14} /> {busy === `app-${r.id}` ? 'Approving…' : 'Approve'}</button>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div style={card}>
                        <h4 style={{ color: 'white', margin: '0 0 0.25rem' }}>Current staff</h4>
                        <div style={muted}>Removing access takes effect within an hour, when the person’s current session expires.</div>
                        {data.staff.map((u) => (
                            <div key={u.id} style={row}>
                                <div>
                                    <div style={{ color: 'white' }}>{u.name || u.email} <span style={{ ...muted, marginLeft: '0.4rem', textTransform: 'capitalize' }}>{u.role === 'field' ? 'Field officer' : 'Admin'}</span></div>
                                    <div style={muted}>{u.email} · last sign-in {when(u.lastSignIn)}</div>
                                </div>
                                {u.role === 'field' && u.id !== currentUser?.id && (
                                    <button className="btn-secondary" disabled={!!busy} onClick={() => act(`rev-${u.id}`, { action: 'revoke', userId: u.id }, `Remove field access for ${u.email}?`)}>Remove access</button>
                                )}
                            </div>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
}
