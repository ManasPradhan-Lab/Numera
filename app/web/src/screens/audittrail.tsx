// AU01 Edit Log (PLT-02): who added, changed, cancelled or deleted what, and when, with the values before and after.
// PW01 Change Password (PLT-14): a signed-in person changes their own password; their other sessions are signed out.
import { Fragment, useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const today = () => new Date().toLocaleDateString('en-CA');
const label = (s: string) => s.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
const show = (v: any) => v == null ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v);

/** Fields that differ between before and after (all of after for a new record). */
function changes(before: any, after: any) {
  const b = before || {}, a = after || {}; const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])];
  return keys.filter(k => JSON.stringify(b[k]) !== JSON.stringify(a[k])).map(k => ({ k, b: b[k], a: a[k] }));
}

export function AuditTrail(_: Ctx) {
  const [f, setF] = useState({ from: today(), to: today(), entity: '', action: '', user: '', q: '' });
  const [url, setUrl] = useState(`/api/audit?from=${f.from}&to=${f.to}`);
  const { data: ch } = useLoad<any>('/api/audit/choices');
  const { data: r, err } = useLoad<any>(url);
  const [open, setOpen] = useState<number | null>(null);
  const run = () => { setOpen(null); setUrl(`/api/audit?${new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString()}`); };
  return <div>
    <div className="path">Settings › Setup › <b>Edit Log</b></div>
    <div className="ph"><div><h1>Edit Log</h1><p>Every entry, change, cancellation and deletion, with who made it, when, and the values before and after. The log cannot be edited or deleted, even by the owner.</p></div></div>
    <div className="cd"><div className="fg">
      <label className="fld"><span>From</span><input className="in" type="date" value={f.from} onChange={e => setF({ ...f, from: e.target.value })} /></label>
      <label className="fld"><span>To</span><input className="in" type="date" value={f.to} onChange={e => setF({ ...f, to: e.target.value })} /></label>
      <label className="fld"><span>Record</span><select className="in" value={f.entity} onChange={e => setF({ ...f, entity: e.target.value })}><option value="">All</option>{ch?.entities.map((x: string) => <option key={x} value={x}>{label(x)}</option>)}</select></label>
      <label className="fld"><span>Action</span><select className="in" value={f.action} onChange={e => setF({ ...f, action: e.target.value })}><option value="">All</option>{ch?.actions.map((x: string) => <option key={x} value={x}>{label(x)}</option>)}</select></label>
      <label className="fld"><span>Person</span><select className="in" value={f.user} onChange={e => setF({ ...f, user: e.target.value })}><option value="">Everyone</option>{ch?.users.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label className="fld"><span>Contains</span><input className="in" value={f.q} onChange={e => setF({ ...f, q: e.target.value })} placeholder="Number, name or amount" /></label>
    </div><div className="foot"><button className="btn p" onClick={run}>Show</button>{r && <span className="note">{r.rows.length}{r.more ? '+' : ''} changes from {ddmmyyyy(r.from)} to {ddmmyyyy(r.to)}{r.more ? ' (showing the latest; narrow the filters to see the rest)' : ''}</span>}</div></div>
    {err && <div className="cd empty">{err}</div>}
    {r && <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>When</th><th>Person</th><th>Record</th><th>Action</th><th>Reference</th><th>What changed</th></tr></thead><tbody>
      {!r.rows.length ? <tr><td colSpan={6} className="empty">No changes in this period.</td></tr> : r.rows.map((x: any) => {
        const c = changes(x.before, x.after); const ref = x.after?.number || x.before?.number || x.after?.name || x.before?.name || x.entity_id;
        return <Fragment key={x.id}>
          <tr className="click" onClick={() => setOpen(open === x.id ? null : x.id)}><td className="mono">{ddmmyyyy(x.at)} {x.at.slice(11, 16)}</td><td>{x.user_name}</td><td>{label(x.entity)}</td><td>{label(x.action)}</td><td>{show(ref)}</td>
            <td>{open === x.id ? '▾' : '▸'} {c.length ? c.slice(0, 3).map(z => label(z.k)).join(', ') + (c.length > 3 ? ` and ${c.length - 3} more` : '') : '—'}</td></tr>
          {open === x.id && <tr><td colSpan={6}><table className="rp"><thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead><tbody>
            {c.length ? c.map(z => <tr key={z.k}><td>{label(z.k)}</td><td className="au-v">{show(z.b)}</td><td className="au-v">{show(z.a)}</td></tr>) : <tr><td colSpan={3} className="empty">No values recorded for this action.</td></tr>}
          </tbody></table></td></tr>}
        </Fragment>; })}
    </tbody></table></div></div>}
  </div>;
}

export function ChangePassword({ toast }: Ctx) {
  const [f, setF] = useState({ current: '', next: '', again: '' }); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const save = async () => {
    setMsg(''); if (f.next !== f.again) { setMsg('The new password and the repeat do not match'); return; }
    setBusy(true); try { await send('POST', '/api/auth/password', { current: f.current, next: f.next }); toast('Password changed; your other sessions are signed out'); setF({ current: '', next: '', again: '' }); dispatchEvent(new Event('nm-password-changed')); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  return <div>
    <div className="path">Settings › Setup › <b>Change Password</b></div>
    <div className="ph"><div><h1>Change Password</h1><p>Change the password you sign in with. Every other place you are signed in is signed out.</p></div></div>
    <div className="cd"><div className="fg">
      <label className="fld"><span>Current Password</span><input className="in" type="password" autoComplete="current-password" value={f.current} onChange={e => setF({ ...f, current: e.target.value })} /></label>
      <label className="fld"><span>New Password</span><input className="in" type="password" autoComplete="new-password" value={f.next} onChange={e => setF({ ...f, next: e.target.value })} /></label>
      <label className="fld"><span>Repeat New Password</span><input className="in" type="password" autoComplete="new-password" value={f.again} onChange={e => setF({ ...f, again: e.target.value })} /></label>
    </div><div className="foot"><button className="btn p" disabled={busy || !f.current || !f.next} onClick={save}>Change Password</button>{msg && <span className="msg bad">{msg}</span>}</div></div>
  </div>;
}
