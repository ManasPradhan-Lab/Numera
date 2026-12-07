// PLT-13 CA01 My Clients (every company this login can open, with what needs doing) and US02 Company Users (who can open this company).
import { useRef, useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const openCo = (id: string, toast: (m: string) => void, hash = '#/home') => send('POST', '/api/session/company', { company_id: id }).then(() => { location.hash = hash; location.reload(); }).catch(e => toast(e.message));

export function MyClients({ toast }: Ctx) {
  const { data, err, reload } = useLoad<any>('/api/users/me/clients'); const [q, setQ] = useState('');
  const answer = (id: string, act: string) => send('POST', `/api/users/me/invites/${id}/${act}`, {}).then(() => { toast(act === 'accept' ? 'Invitation accepted: the company is in your list' : 'Invitation declined'); reload(); }).catch(e => toast(e.message));
  if (err) return <div className="cd empty">{err}</div>;
  const rows = (data?.clients || []).filter((x: any) => !q || (x.name + ' ' + (x.gstin || '')).toLowerCase().includes(q.toLowerCase()));
  const T = data?.totals;
  return <div>
    <div className="path">Settings › Practice › <b>My Clients</b></div>
    <div className="ph"><div><h1>My Clients</h1><p>Every company you can open with this login, whichever business it belongs to: returns overdue or due in the next 7 days, entries held for approval, the last entry and the lock date. Press Open (or Enter on a row) to work in that company.</p></div>
      <div className="tools rp-bar"><input className="in" placeholder="Find a client or GSTIN" value={q} onChange={e => setQ(e.target.value)} style={{ width: 220 }} /></div></div>
    {data?.invites.length > 0 && <div className="cd"><h2 data-sn="1">Invitations</h2><div className="tw"><table className="rp"><tbody>{data.invites.map((i: any) => <tr key={i.id}>
      <td><b>{i.company}</b><small>{i.invited_by ? `from ${i.invited_by}, ` : ''}{i.on_date}</small></td><td>as {i.role}</td>
      <td className="row-act"><button className="btn" onClick={() => answer(i.id, 'decline')}>Decline</button><button className="btn p" onClick={() => answer(i.id, 'accept')}>Accept</button></td></tr>)}</tbody></table></div></div>}
    {T && <div className="rp-cards"><div className="cd"><span>Clients</span><b>{T.clients}</b></div><div className="cd"><span>With returns overdue</span><b className={T.overdue ? 'bad' : ''}>{T.overdue}</b></div>
      <div className="cd"><span>With returns due this week</span><b>{T.due_soon}</b></div><div className="cd"><span>With held entries</span><b>{T.held}</b></div></div>}
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Client</th><th>GSTIN</th><th>Your role</th><th>Year</th><th>Next due</th><th className="num">Overdue</th><th className="num">Held</th><th>Last entry</th><th>Locked up to</th><th></th></tr></thead>
      <tbody>{rows.length ? rows.map((x: any) => <tr key={x.id} className={'click' + (x.current ? ' on' : '')} onClick={() => !x.current && openCo(x.id, toast)}>
        <td><b>{x.name}</b><small>{x.account !== x.name ? x.account : ''}{x.current ? ' · open now' : ''}</small></td><td className="code">{x.gstin || '—'}</td><td>{x.role_name}</td><td>{x.fy}</td>
        <td>{x.next ? <>{ddmmyyyy(x.next.date)} {x.next.title}<small>{x.next.detail}</small></> : <span className="note">Nothing due this week</span>}</td>
        <td className="num">{x.overdue ? <span className="pill bad">{x.overdue}</span> : '0'}</td><td className="num">{x.held ? <span className="pill warn">{x.held}</span> : '0'}</td>
        <td>{x.last_entry ? ddmmyyyy(x.last_entry) : 'No entries'}</td><td>{x.lock_date ? ddmmyyyy(x.lock_date) : 'Not locked'}</td>
        <td className="row-act">{x.current ? <span className="pill ok">Open</span> : <button className="btn t" onClick={e => { e.stopPropagation(); openCo(x.id, toast); }}>Open</button>}</td></tr>)
        : <tr><td colSpan={10} className="empty">{data ? 'No company matches.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
    <p className="note">A business gives you access from its Company Users screen (US02), using the e-mail of this login. Overdue counts come from each client's Compliance Calendar.</p>
  </div>;
}

export function CompanyUsers({ toast, company }: Ctx) {
  const { data, err, reload } = useLoad<any>('/api/users'); const [f, setF] = useState({ email: '', name: '', role: 'accountant', password: '' }); const [msg, setMsg] = useState(''); const last = useRef<any>(null);
  const go = async (fn: () => Promise<any>, done: string) => { setMsg(''); try { await fn(); toast(done); reload(); return true; } catch (e: any) { setMsg(e.message); return false; } };
  const add = async () => { if (await go(() => send('POST', '/api/users', f).then(r => { last.current = r; }), f.name || f.password ? `Done for ${f.email}` : `Invitation recorded for ${f.email}`)) setF({ email: '', name: '', role: 'accountant', password: '' }); };
  if (err) return <div className="cd empty">{err}</div>;
  const roles = data?.roles || [];
  return <div>
    <div className="path">Settings › Setup › <b>Company Users</b></div>
    <div className="ph"><div><h1>Company Users</h1><p>Who can open {company?.name || 'this company'} and what each may do. Add your staff with a first password, or give your CA access using the e-mail of the Numera login they already have; they will see this company in their My Clients list. Only the owner can make changes.</p></div></div>
    {msg && <ul className="errs"><li>{msg}</li></ul>}
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Name</th><th>E-mail</th><th>Role</th><th>Status</th><th>Last sign-in</th><th></th></tr></thead>
      <tbody>{data?.users.map((u: any) => <tr key={u.id}><td><b>{u.name}</b>{u.outside && <small>own login, outside this business (e.g. a CA)</small>}</td><td>{u.email}</td>
        <td>{u.id === data.me ? u.role_name : <select className="in" aria-label={'Role of ' + u.name} value={u.role} onChange={e => go(() => send('PUT', '/api/users/' + u.id, { role: e.target.value }), `${u.name} is now ${roles.find((r: any) => r.code === e.target.value)?.name}`)}>{roles.map((r: any) => <option key={r.code} value={r.code}>{r.name}</option>)}</select>}</td>
        <td>{u.status === 'active' ? <span className="pill ok">Active</span> : <span className="pill bad">{u.status === 'locked' ? 'Locked' : u.status}</span>}</td><td>{u.last_login || 'Never'}</td>
        <td className="row-act">{u.status === 'locked' && !u.outside && <button className="btn t" onClick={() => go(() => send('PUT', '/api/users/' + u.id, { unlock: true }), `${u.name} unlocked`)}>Unlock</button>}
          {u.id !== data.me && <button className="btn t" onClick={() => go(() => send('DELETE', '/api/users/' + u.id), `${u.name} can no longer open this company`)}>Remove</button>}</td></tr>)
        ?? <tr><td colSpan={6} className="empty">Loading…</td></tr>}</tbody></table></div></div>
    {data?.invites.length > 0 && <div className="cd"><h2 data-sn="1">Waiting to Accept</h2><div className="tw"><table className="rp"><tbody>{data.invites.map((i: any) => <tr key={i.id}><td>{i.email}</td><td>{i.role_name}</td><td>invited {i.on_date}</td>
      <td className="row-act"><button className="btn t" onClick={() => go(() => send('DELETE', '/api/users/invites/' + i.id), 'Invitation cancelled')}>Cancel</button></td></tr>)}</tbody></table></div></div>}
    <div className="cd"><h2 data-sn="2">Give Access</h2><div className="fg">
      <label className="fld"><span>E-mail</span><input className="in" type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></label>
      <label className="fld"><span>Role</span><select className="in" value={f.role} onChange={e => setF({ ...f, role: e.target.value })}>{roles.map((r: any) => <option key={r.code} value={r.code}>{r.name}</option>)}</select></label>
      <label className="fld"><span>Name (new login only)</span><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
      <label className="fld"><span>First password (new login only)</span><input className="in" type="password" autoComplete="new-password" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} /></label></div>
      <p className="note cd-pad">{(roles.find((r: any) => r.code === f.role)?.description || '').replace(/\.?$/, '.')} For someone who already has a Numera login (such as your CA), give only the e-mail: they see an invitation in their My Clients list and get access once they accept. For new staff, also give a name and first password.</p>
      <div className="foot"><span className="r"></span><button className="btn p" onClick={add} disabled={!f.email}>Give Access</button></div></div>
  </div>;
}
