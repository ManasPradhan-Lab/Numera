// USR-01..05 Settings › Users and Access: USR1 Users (login settings, company access, password, sign out, switch off),
// USR2 Permission Profiles (rights per menu module or group and action, on a system role), USR3 External Users
// (outside logins, supplier portal logins, customer and dealer links, supplier registration links), USR4 Sessions and
// Sign-ins, USR5 Access Review (who can do what, and what an auditor would ask about).
import { Fragment, useEffect, useState } from 'react';
import { useLoad, send, Field, DateInput, ddmmyyyy } from '../lib/ui';
import { Icon } from '../lib/icons';
import { MODULES } from '../lib/menu';
import { ACTIONS, ROLE_DEFAULTS, lettersFor, type Perms } from '../../../shared/access';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { USR1: 'Users', USR2: 'Permission Profiles', USR3: 'External Users', USR4: 'Sessions and Sign-ins', USR5: 'Access Review' };
const INTRO: Record<string, string> = {
  USR1: 'Everyone who can open this company: what each may do here, when and from where they may sign in, and their work details. Only the owner can make changes.',
  USR2: 'A permission profile is a named set of rights by menu and action, on top of a system role. Give it to people who need less than a full role: a billing clerk who cannot pass journals, a store keeper who sees stock but not prices. A profile can narrow its role, never widen it.',
  USR3: 'Everyone outside the business who can reach this company: CAs and auditors with their own Numera login, supplier portal logins, customer portal links, dealer order links and supplier registration links. Take any of them away here.',
  USR4: 'Who is signed in now, from where, and every sign-in attempt by the people of this company. End a sign-in that should not be open.',
  USR5: 'Who can do what in each menu, and the points an auditor would ask about: people who can both make and approve, outside logins, end dates, logins never used or unused for 90 days.',
};
const DAYS = [['1', 'Mon'], ['2', 'Tue'], ['3', 'Wed'], ['4', 'Thu'], ['5', 'Fri'], ['6', 'Sat'], ['7', 'Sun']];
const MODS = MODULES.filter(m => m.groups.length);
const Letters = ({ v }: { v: string }) => v ? <span className="acc-l">{ACTIONS.filter(a => v.includes(a[0])).map(a => <abbr key={a[0]} title={a[1]}>{a[0].toUpperCase()}</abbr>)}</span> : <span className="note">No access</span>;

export function AccessScreens({ tab, go, toast }: Ctx) {
  const t = tab && TABS[tab] ? tab : 'USR1';
  return <div>
    <div className="path">Settings › Users and Access › <b>{TABS[t]}</b></div>
    <div className="ph"><div><h1>{TABS[t]}</h1><p>{INTRO[t]}</p></div></div>
    <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>
    {t === 'USR1' && <Users toast={toast} go={go} />}
    {t === 'USR2' && <Profiles toast={toast} />}
    {t === 'USR3' && <External toast={toast} />}
    {t === 'USR4' && <Sessions toast={toast} />}
    {t === 'USR5' && <Review go={go} />}
  </div>;
}

// ---------------- USR1 Users ----------------
const blankUser = { id: '', email: '', name: '', phone: '', password: '', access: 'role:accountant', designation: '', department: '', employee_code: '', language: 'en', home_code: '', user_type: 'staff',
  valid_from: '', valid_to: '', login_from: '', login_to: '', login_days: '1234567', ip_allow: '', must_change: true, notes: '', access_to: '', back_days: '' };
function Users({ toast, go }: { toast: (m: string) => void; go: (c: string) => void }) {
  const { data, err, reload } = useLoad<any>('/api/access/users');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [q, setQ] = useState(''); const [pw, setPw] = useState<any>(null);
  const run = async (fn: () => Promise<any>, done: string) => { setMsg(''); try { await fn(); toast(done); reload(); return true; } catch (e: any) { setMsg(e.message); toast(e.message); return false; } };
  if (err) return <div className="cd empty">{err}</div>;
  const open = (u: any) => { setMsg(''); setPw(null); setF({ ...blankUser, ...Object.fromEntries(Object.entries(u).map(([k, v]) => [k, v ?? ''])), access: u.profile_id ? 'profile:' + u.profile_id : 'role:' + u.role, back_days: u.back_days ?? '' }); };
  const save = () => run(() => f.id ? send('PUT', '/api/access/users/' + f.id, f) : send('POST', '/api/access/users', f).then(r => { if (r.invited) toast('That e-mail already has a Numera login: an invitation is waiting for them in My Clients'); }),
    f.id ? `Saved ${f.name}` : `Done for ${f.email}`).then(ok => ok && setF(null));
  const rows = (data?.users || []).filter((u: any) => !q || `${u.name} ${u.email} ${u.designation || ''} ${u.department || ''} ${u.profile || u.role}`.toLowerCase().includes(q.toLowerCase()));
  const choice = (u: any) => data?.choices.find((c: any) => c.value === (u.profile_id ? 'profile:' + u.profile_id : 'role:' + u.role))?.label || u.role;
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const day = (d: string) => setF({ ...f, login_days: f.login_days.includes(d) ? f.login_days.replace(d, '') : [...f.login_days + d].sort().join('') });
  const own = f && f.id && data?.users.find((u: any) => u.id === f.id)?.outside;
  return <>
    <div className="cd"><div className="foot"><input className="in" placeholder="Find a user, designation or department" value={q} onChange={e => setQ(e.target.value)} style={{ width: 280 }} />
      <span className="r"></span><button className="btn" onClick={() => go('US02')}>Company Users (simple)</button><button className="btn p" onClick={() => { setMsg(''); setF({ ...blankUser }); }}><Icon k="plus" />New User</button></div></div>
    <div className={f ? 'split' : ''}>
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Name</th><th>Designation</th><th>Access</th><th>Status</th><th>Limits</th><th>Last sign-in</th><th className="num">Open</th></tr></thead>
        <tbody>{rows.length ? rows.map((u: any) => <tr key={u.id} className={'click' + (f?.id === u.id ? ' on' : '')} onClick={() => open(u)}>
          <td><b>{u.name}</b><small>{u.email}{u.outside ? ' · outside login' : ''}</small></td><td>{u.designation || '—'}<small>{u.department}</small></td>
          <td>{choice(u)}</td>
          <td>{u.status === 'active' ? <span className="pill ok">Active</span> : <span className="pill bad">{u.status === 'locked' ? 'Locked' : u.status === 'disabled' ? 'Switched off' : u.status}</span>}{u.must_change && <small>must change password</small>}</td>
          <td><small>{[u.access_to && `until ${ddmmyyyy(u.access_to)}`, u.back_days != null && `back-dated ${u.back_days} days`, u.login_from && `${u.login_from}–${u.login_to}`, u.login_days !== '1234567' && 'some days', u.ip_allow && 'office network', u.valid_to && `login ends ${ddmmyyyy(u.valid_to)}`].filter(Boolean).join(' · ') || 'None'}</small></td>
          <td>{u.last_login || 'Never'}</td><td className="num">{u.sessions}</td></tr>)
          : <tr><td colSpan={7} className="empty">{data ? 'No user matches.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      {f && <div className="cd"><h2 data-sn="1">{f.id ? f.name : 'New user'}</h2>{msg && <p className="msg bad">{msg}</p>}
        <div className="frm">
          {!f.id && <><Field label="E-mail" wide><input autoFocus type="email" value={f.email} onChange={set('email')} /></Field>
            <Field label="Name"><input value={f.name} onChange={set('name')} /></Field>
            <Field label="First password" hint="Leave name and password blank to invite someone who already has a Numera login"><input type="password" autoComplete="new-password" value={f.password} onChange={set('password')} /></Field></>}
          {f.id && !own && <><Field label="Name"><input autoFocus value={f.name} onChange={set('name')} /></Field><Field label="Mobile"><input value={f.phone} onChange={set('phone')} /></Field></>}
          <Field label="Access in this company" wide hint="A system role, or a permission profile (USR2) on a role"><select value={f.access} onChange={set('access')} disabled={f.id === data?.me}>
            {['System roles', 'Permission profiles'].map(g => <optgroup key={g} label={g}>{data?.choices.filter((c: any) => c.group === g).map((c: any) => <option key={c.value} value={c.value}>{c.label}</option>)}</optgroup>)}</select></Field>
          <Field label="Access ends after" hint="For auditors and temporary staff; blank = no end"><DateInput value={f.access_to} onChange={set('access_to')} /></Field>
          <Field label="Back-dated entries, days" hint="Cannot enter dates older than this; blank = no limit"><input inputMode="numeric" value={f.back_days} onChange={set('back_days')} /></Field>
          {!own && <>
            <h3 className="wide">Work details</h3>
            <Field label="Designation"><input value={f.designation} onChange={set('designation')} /></Field>
            <Field label="Department"><input value={f.department} onChange={set('department')} /></Field>
            <Field label="Employee code"><input value={f.employee_code} onChange={set('employee_code')} /></Field>
            <Field label="Kind of login"><select value={f.user_type} onChange={set('user_type')}><option value="staff">Staff</option><option value="temporary">Temporary</option><option value="service">Service (machine)</option></select></Field>
            <Field label="Menu language"><select value={f.language} onChange={set('language')}><option value="en">English</option><option value="hi">Hindi</option></select></Field>
            <Field label="Opens on screen" hint="Screen code, e.g. SI01"><input value={f.home_code} maxLength={8} onChange={e => setF({ ...f, home_code: e.target.value.toUpperCase() })} /></Field>
            <h3 className="wide">When and where they may sign in</h3>
            <Field label="Login valid from"><DateInput value={f.valid_from} onChange={set('valid_from')} /></Field>
            <Field label="Login valid to"><DateInput value={f.valid_to} onChange={set('valid_to')} /></Field>
            <Field label="From (India time)" hint="HH:MM, 24 hours"><input placeholder="09:00" value={f.login_from} onChange={set('login_from')} /></Field>
            <Field label="To (India time)"><input placeholder="20:00" value={f.login_to} onChange={set('login_to')} /></Field>
            <Field label="Days" wide><span className="row">{DAYS.map(([d, n]) => <label key={d} className="chkl"><input type="checkbox" checked={f.login_days.includes(d)} onChange={() => day(d)} />{n}</label>)}</span></Field>
            <Field label="Only from these addresses" wide hint="IP addresses, or a prefix ending in a dot such as 192.168.1. ; blank = anywhere"><input value={f.ip_allow} onChange={set('ip_allow')} /></Field>
            <Field label="Password" wide><label className="chkl"><input type="checkbox" checked={!!f.must_change} onChange={set('must_change')} />Must change the password at next sign-in</label></Field>
            <Field label="Notes" wide><input maxLength={500} value={f.notes} onChange={set('notes')} /></Field></>}
          {own && <p className="note wide">This login belongs to another business account (for example a CA firm): its own owner manages its password and sign-in settings. Here you set only what it may do in this company.</p>}
        </div>
        {pw && <div className="frm"><Field label="New password"><input autoFocus type="password" autoComplete="new-password" value={pw.password} onChange={e => setPw({ ...pw, password: e.target.value })} /></Field>
          <Field label=" "><label className="chkl"><input type="checkbox" checked={pw.must_change} onChange={e => setPw({ ...pw, must_change: e.target.checked })} />Must change at next sign-in</label></Field></div>}
        <div className="fbar">{pw ? <><button className="btn p" onClick={() => run(() => send('POST', `/api/access/users/${f.id}/password`, pw), `New password set for ${f.name}; their other sign-ins were ended`).then(ok => ok && setPw(null))}>Set Password</button><button className="btn" onClick={() => setPw(null)}>Cancel</button></>
          : <><button className="btn p" onClick={save}>{f.id ? 'Save' : 'Create User'}</button>
          {f.id && f.id !== data?.me && <>{!own && <button className="btn" onClick={() => setPw({ password: '', must_change: true })}>Reset Password</button>}
            <button className="btn" onClick={() => run(() => send('POST', `/api/access/users/${f.id}/signout`, {}), `${f.name} signed out`)}>Sign Out Everywhere</button>
            {!own && (f.status === 'active' ? <button className="btn" onClick={() => run(() => send('POST', `/api/access/users/${f.id}/status`, { status: 'disabled' }), `${f.name} switched off`).then(ok => ok && setF(null))}>Switch Off Login</button>
              : <button className="btn" onClick={() => run(() => send('POST', `/api/access/users/${f.id}/status`, { status: 'active' }), `${f.name} can sign in again`).then(ok => ok && setF(null))}>{f.status === 'locked' ? 'Unlock' : 'Switch On Login'}</button>)}
            <button className="btn" onClick={() => run(() => send('DELETE', '/api/users/' + f.id), `${f.name} can no longer open this company`).then(ok => ok && setF(null))}>Remove from Company</button></>}
          <button className="btn" onClick={() => setF(null)}>Close</button></>}</div></div>}
    </div></>;
}

// ---------------- USR2 Permission profiles ----------------
function Matrix({ perms, base, onChange, readOnly }: { perms: Perms; base: string; onChange?: (p: Perms) => void; readOnly?: boolean }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  // CON-03: menus of modules switched off for this company are shown greyed, with a note (rights kept for when it is switched on).
  const off: string[] = useLoad<any>('/api/auth/me').data?.user?.groups_off || [];
  const isOff = (k: string) => k.includes('/') ? off.includes(k) : !!MODS.find(m => m.name === k)?.groups.length && MODS.find(m => m.name === k)!.groups.every(g => off.includes(`${k}/${g.name}`));
  const ceil = ROLE_DEFAULTS[base] || {};
  const top = (k: string) => lettersFor(ceil, k) || Object.entries(ceil).find(([c]) => c.startsWith(k + '/'))?.[1] || '';
  const flip = (k: string, l: string) => { const cur = lettersFor(perms, k); onChange?.({ ...perms, [k]: cur.includes(l) ? cur.replace(l, '') : 'vcedax'.split('').filter(x => cur.includes(x) || x === l).join('') }); };
  const all = (k: string) => { const cur = lettersFor(perms, k), max = top(k); onChange?.({ ...perms, [k]: cur === max ? '' : max }); };
  const reset = (k: string) => { const p = { ...perms }; delete p[k]; onChange?.(p); };
  const row = (k: string, label: string, sub: boolean) => {
    const v = lettersFor(perms, k), own = k in perms, max = top(k);
    return <tr key={k} className={(sub ? 'acc-sub' : 'acc-mod') + (isOff(k) ? ' cns-off' : '')} title={isOff(k) ? 'This module is not switched on for this company' : undefined}>
      <td>{sub ? <span className="acc-ind">{label}{own ? <small> · own rights</small> : <small> · as {k.split('/')[0]}</small>}</span>
        : <button className="btn t" aria-expanded={!!open[k]} onClick={() => setOpen({ ...open, [k]: !open[k] })}>{open[k] ? '▾' : '▸'} <b>{label}</b></button>}{isOff(k) && <small> · module not switched on</small>}</td>
      {ACTIONS.map(([l, n]) => <td key={l} className="ctr"><input type="checkbox" aria-label={`${n} in ${k}`} checked={v.includes(l)} disabled={readOnly || !max.includes(l)} onChange={() => flip(k, l)} /></td>)}
      <td className="row-act">{!readOnly && <><button className="btn t" onClick={() => all(k)}>{v === max && max ? 'None' : 'All'}</button>{sub && own && <button className="btn t" onClick={() => reset(k)}>As Menu</button>}</>}</td></tr>;
  };
  return <div className="tw"><table className="rp acc-mx"><thead><tr><th>Menu</th>{ACTIONS.map(([l, n]) => <th key={l} className="ctr">{n}</th>)}<th></th></tr></thead>
    <tbody>{MODS.map(m => <Fragment key={m.name}>{row(m.name, m.name, false)}{open[m.name] && m.groups.map(g => row(`${m.name}/${g.name}`, g.name, true))}</Fragment>)}</tbody></table></div>;
}

function Profiles({ toast }: { toast: (m: string) => void }) {
  const { data, err, reload } = useLoad<any>('/api/access/profiles');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [sys, setSys] = useState<any>(null);
  const opened = f ? f.id || 'new:' + f.name : '';
  useEffect(() => { if (opened) document.querySelector<HTMLInputElement>('.acc-ed input')?.focus(); }, [opened && opened.split(':')[0]]);
  if (err) return <div className="cd empty">{err}</div>;
  const names: Record<string, string> = Object.fromEntries((data?.system || []).map((s: any) => [s.code, s.name]));
  const save = async () => { setMsg(''); try { await (f.id ? send('PUT', '/api/access/profiles/' + f.id, f) : send('POST', '/api/access/profiles', f)); toast(`Saved ${f.name}`); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const del = async () => { setMsg(''); try { await send('DELETE', '/api/access/profiles/' + f.id); toast(`Removed ${f.name}`); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const copy = (s: any) => { setSys(null); setMsg(''); setF({ id: '', name: `${s.name} (limited)`, description: '', base_role: s.code === 'owner' ? 'accountant' : s.code, perms: { ...(s.code === 'owner' ? ROLE_DEFAULTS.accountant : s.perms) }, active: true }); };
  return <>
    <div className="cd"><div className="foot"><span className="note">Pick a system role below to see what it can do, or start a profile from it.</span><span className="r"></span>
      <button className="btn p" onClick={() => { setSys(null); setMsg(''); setF({ id: '', name: '', description: '', base_role: 'accountant', perms: {}, active: true }); }}><Icon k="plus" />New Profile</button></div></div>
    <div>
      {!f && !sys && <div>
        <div className="cd"><h2 data-sn="1">Permission Profiles</h2><div className="tw"><table className="rp"><thead><tr><th>Profile</th><th>On role</th><th className="num">Users here</th><th className="num">All companies</th><th>Status</th><th>Changed</th></tr></thead>
          <tbody>{data?.profiles.length ? data.profiles.map((p: any) => <tr key={p.id} className={'click' + (f?.id === p.id ? ' on' : '')} onClick={() => { setSys(null); setMsg(''); setF({ ...p, description: p.description || '' }); }}>
            <td><b>{p.name}</b><small>{p.description}</small></td><td>{names[p.base_role]}</td><td className="num">{p.here}</td><td className="num">{p.users}</td>
            <td>{p.active ? <span className="pill ok">On</span> : <span className="pill warn">Off</span>}</td><td>{ddmmyyyy(p.updated)}</td></tr>)
            : <tr><td colSpan={6} className="empty">{data ? 'No profiles yet. Everyone works with a system role.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
        <div className="cd"><h2 data-sn="2">System Roles</h2><div className="tw"><table className="rp"><thead><tr><th>Role</th><th>Reaches</th><th className="num">Users here</th></tr></thead>
          <tbody>{data?.system.map((s: any) => <tr key={s.code} className={'click' + (sys?.code === s.code ? ' on' : '')} onClick={() => { setF(null); setSys(s); }}><td><b>{s.name}</b></td>
            <td><small>{Object.keys(s.perms).length ? Object.keys(s.perms).map(k => k.replace('/', ' › ')).join(', ') : 'Own payslips, leave and claims on the phone'}</small></td><td className="num">{s.users}</td></tr>)}</tbody></table></div></div>
      </div>}
      {sys && <div className="cd"><h2 data-sn="3">{sys.name}</h2><p className="note cd-pad">What this system role reaches by menu. System roles cannot be changed; start a profile from one to narrow it.</p>
        <Matrix perms={sys.perms} base={sys.code} readOnly />
        <div className="fbar"><button className="btn p" onClick={() => copy(sys)}>Start a Profile from {sys.name}</button><button className="btn" onClick={() => setSys(null)}>Close</button></div></div>}
      {f && <div className="cd acc-ed"><h2 data-sn="4">{f.id ? f.name : 'New permission profile'}</h2>{msg && <p className="msg bad">{msg}</p>}
        <div className="frm"><Field label="Name"><input autoFocus value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="On system role" hint="Its limits are the ceiling"><select value={f.base_role} onChange={e => setF({ ...f, base_role: e.target.value })}>{data?.bases.map((b: string) => <option key={b} value={b}>{names[b]}</option>)}</select></Field>
          <Field label="What it is for" wide><input maxLength={300} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></Field>
          <Field label="Status" wide><label className="chkl"><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} />On (when off, its users work with the plain system role)</label></Field></div>
        <p className="note cd-pad">Tick what people with this profile may do in each menu; open a menu (▸) to set its groups differently. Greyed boxes are beyond the system role. Lists that forms need (ledgers, items, godowns) can always be read.</p>
        <Matrix perms={f.perms} base={f.base_role} onChange={p => setF({ ...f, perms: p })} />
        <div className="fbar"><button className="btn p" onClick={save}>Save Profile</button>{f.id && <button className="btn" onClick={() => { setSys(null); setF({ ...f, id: '', name: f.name + ' (copy)' }); }}>Copy</button>}
          {f.id && <button className="btn" onClick={del}>Remove</button>}<button className="btn" onClick={() => setF(null)}>Close</button></div></div>}
    </div></>;
}

// ---------------- USR3 External users ----------------
function External({ toast }: { toast: (m: string) => void }) {
  const { data, err, reload } = useLoad<any>('/api/access/external');
  const { data: ch } = useLoad<any>('/api/access/users');
  const [inv, setInv] = useState({ email: '', access: 'role:ca_reviewer', access_to: '' }); const [msg, setMsg] = useState('');
  const act = async (kind: string, id: string, a: string, done: string) => { setMsg(''); try { await send('POST', `/api/access/external/${kind}/${id}/${a}`, {}); toast(done); reload(); } catch (e: any) { setMsg(e.message); toast(e.message); } };
  const until = async (id: string, v: string) => { try { await send('PUT', '/api/access/external/outside/' + id, { access_to: v }); toast(v ? `Access until ${ddmmyyyy(v)}` : 'No end date'); reload(); } catch (e: any) { toast(e.message); } };
  const invite = async () => { setMsg(''); try { await send('POST', '/api/access/external/invite', inv); toast(`Invitation recorded for ${inv.email}`); setInv({ ...inv, email: '' }); reload(); } catch (e: any) { setMsg(e.message); } };
  if (err) return <div className="cd empty">{err}</div>;
  if (!data) return <div className="cd empty">Loading…</div>;
  const T = data.totals; const td = data.today;
  return <>
    <section className="kp"><div><small>Outside logins</small><b>{T.outside}</b></div><div><small>Supplier portal logins on</small><b>{T.suppliers}</b></div><div><small>Customer links live</small><b>{T.customers}</b></div><div><small>Dealer links live</small><b>{T.dealers + T.registration}</b><small>and supplier registration links</small></div></section>
    {msg && <ul className="errs"><li>{msg}</li></ul>}
    <div className="cd"><h2 data-sn="1">CAs, Auditors and Other Outside Logins</h2><div className="tw"><table className="rp"><thead><tr><th>Name</th><th>Access</th><th>Status</th><th>Access ends after</th><th>Last sign-in</th><th></th></tr></thead>
      <tbody>{data.outside.length ? data.outside.map((o: any) => <tr key={o.id}><td><b>{o.name}</b><small>{o.email}</small></td><td>{o.profile || ch?.choices.find((c: any) => c.value === 'role:' + o.role)?.label || o.role}</td>
        <td>{o.pending ? <span className="pill warn">Invited</span> : o.access_to && o.access_to < td ? <span className="pill bad">Ended</span> : <span className="pill ok">Active</span>}</td>
        <td><DateInput className="in" value={o.access_to || ''} onChange={e => until(o.id, e.target.value)} /></td><td>{o.last_login || 'Never'}</td>
        <td className="row-act"><button className="btn t" onClick={() => act('outside', o.id, 'revoke', `${o.name} can no longer open this company`)}>{o.pending ? 'Cancel Invitation' : 'Take Away'}</button></td></tr>)
        : <tr><td colSpan={6} className="empty">No outside logins.</td></tr>}</tbody></table></div>
      <div className="frm"><Field label="Give access to (e-mail of their Numera login)"><input type="email" value={inv.email} onChange={e => setInv({ ...inv, email: e.target.value })} /></Field>
        <Field label="Access"><select value={inv.access} onChange={e => setInv({ ...inv, access: e.target.value })}>{ch?.choices.filter((c: any) => c.value !== 'role:owner').map((c: any) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></Field>
        <Field label="Until"><DateInput value={inv.access_to} onChange={e => setInv({ ...inv, access_to: e.target.value })} /></Field></div>
      <div className="foot"><span className="note">They accept in their My Clients list (CA01); the end date and profile go with the invitation.</span><span className="r"></span><button className="btn p" disabled={!inv.email} onClick={invite}>Invite</button></div></div>
    <div className="cd"><h2 data-sn="2">Supplier Portal Logins</h2><div className="tw"><table className="rp"><thead><tr><th>Supplier</th><th>Person</th><th>Status</th><th>Last sign-in</th><th></th></tr></thead>
      <tbody>{data.suppliers.length ? data.suppliers.map((v: any) => <tr key={v.id}><td><b>{v.party}</b></td><td>{v.name}<small>{v.email}{v.is_admin ? ' · supplier admin' : ''}</small></td>
        <td>{v.status !== 'active' ? <span className="pill bad">Switched off</span> : v.pending ? <span className="pill warn">Invited</span> : v.locked ? <span className="pill bad">Locked</span> : <span className="pill ok">Active</span>}</td><td>{v.last_login || 'Never'}</td>
        <td className="row-act">{v.status === 'active' ? <button className="btn t" onClick={() => act('supplier', v.id, 'revoke', `${v.name} switched off`)}>Switch Off</button> : <button className="btn t" onClick={() => act('supplier', v.id, 'restore', `${v.name} switched on`)}>Switch On</button>}</td></tr>)
        : <tr><td colSpan={5} className="empty">No supplier logins. Add them in Vendors › Vendor Portal › Portal Logins (VPL1).</td></tr>}</tbody></table></div></div>
    <div className="cd"><h2 data-sn="3">Customer Portal Links</h2><div className="tw"><table className="rp"><thead><tr><th>Customer</th><th>Status</th><th>Expires</th><th className="num">Visits</th><th>Last visit</th><th></th></tr></thead>
      <tbody>{data.customers.length ? data.customers.map((p: any) => <tr key={p.id}><td><b>{p.party}</b></td><td>{p.revoked ? <span className="pill bad">Taken away</span> : p.expired ? <span className="pill warn">Expired</span> : <span className="pill ok">Live</span>}</td>
        <td>{ddmmyyyy(p.expires)}</td><td className="num">{p.views}</td><td>{p.last_seen || 'Never'}</td><td className="row-act">{!p.revoked && !p.expired && <button className="btn t" onClick={() => act('customer', p.id, 'revoke', `Link of ${p.party} taken away`)}>Take Away</button>}</td></tr>)
        : <tr><td colSpan={6} className="empty">No customer links. Make them in Sales › Masters › Customer Portal (PRT1).</td></tr>}</tbody></table></div></div>
    <div className="cd"><h2 data-sn="4">Dealer Order Links</h2><div className="tw"><table className="rp"><thead><tr><th>Dealer</th><th>Tier</th><th>Link</th><th>Expires</th><th></th></tr></thead>
      <tbody>{data.dealers.length ? data.dealers.map((d: any) => <tr key={d.id}><td><b>{d.party}</b><small>{d.status !== 'active' ? d.status : ''}</small></td><td>{d.tier}</td>
        <td>{!d.live ? <span className="pill">None</span> : d.expired ? <span className="pill warn">Expired</span> : <span className="pill ok">Live</span>}</td><td>{ddmmyyyy(d.expires)}</td>
        <td className="row-act">{d.live && <button className="btn t" onClick={() => act('dealer', d.id, 'revoke', `Link of ${d.party} taken away`)}>Take Away</button>}</td></tr>)
        : <tr><td colSpan={5} className="empty">No dealers. Add them in Sales › Dealers (DLR1).</td></tr>}</tbody></table></div></div>
    <div className="cd"><h2 data-sn="5">Supplier Registration Links</h2><div className="tw"><table className="rp"><thead><tr><th>Link</th><th>Sent to</th><th>Status</th><th>Expires</th><th></th></tr></thead>
      <tbody>{data.registration.length ? data.registration.map((r: any) => { const live = !r.revoked && !r.expired && !(r.kind === 'invite' && r.used); return <tr key={r.id}><td>{r.kind === 'open' ? 'Open link (anyone)' : 'Invitation'}</td><td>{r.firm || '—'}<small>{r.email}</small></td>
        <td>{r.revoked ? <span className="pill bad">Taken away</span> : r.used && r.kind === 'invite' ? <span className="pill">Used</span> : r.expired ? <span className="pill warn">Expired</span> : <span className="pill ok">Live</span>}</td><td>{ddmmyyyy(r.expires)}</td>
        <td className="row-act">{live && <button className="btn t" onClick={() => act('registration', r.id, 'revoke', 'Registration link taken away')}>Take Away</button>}</td></tr>; })
        : <tr><td colSpan={5} className="empty">No registration links. Make them in Vendors › Supplier Onboarding (VRL1).</td></tr>}</tbody></table></div></div>
  </>;
}

// ---------------- USR4 Sessions and sign-ins ----------------
function Sessions({ toast }: { toast: (m: string) => void }) {
  const { data, err, reload } = useLoad<any>('/api/access/sessions'); const [bad, setBad] = useState(false);
  if (err) return <div className="cd empty">{err}</div>;
  if (!data) return <div className="cd empty">Loading…</div>;
  const end = async (id: string) => { try { await send('POST', `/api/access/sessions/${id}/end`, {}); toast('Sign-in ended'); reload(); } catch (e: any) { toast(e.message); } };
  const browser = (ua: string) => !ua ? '—' : /Mobile|Android|iPhone/.test(ua) ? 'Phone' : /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Other';
  const rows = data.signins.filter((e: any) => !bad || !e.ok);
  return <>
    <section className="kp"><div><small>Signed in now</small><b>{data.totals.sessions}</b></div><div><small>People signed in</small><b>{data.totals.users_on}</b></div><div><small>Failed sign-ins (last 300)</small><b className={data.totals.failed ? 'bad' : ''}>{data.totals.failed}</b></div><div><small>Ends on its own</small><b>12 h</b><small>or after the idle time-out (CO01)</small></div></section>
    <div className="cd"><h2 data-sn="1">Signed In Now</h2><div className="tw"><table className="rp"><thead><tr><th>Person</th><th>From</th><th>Browser</th><th>Started</th><th>Last active</th><th></th></tr></thead>
      <tbody>{data.sessions.length ? data.sessions.map((x: any) => <tr key={x.id}><td><b>{x.name}</b><small>{x.email}{x.here ? '' : ' · in another company'}</small></td><td className="code">{x.ip || '—'}</td><td>{browser(x.user_agent)}</td><td>{x.started}</td><td>{x.last_seen}</td>
        <td className="row-act">{x.mine ? <span className="pill info">You</span> : <button className="btn t" onClick={() => end(x.id)}>End</button>}</td></tr>)
        : <tr><td colSpan={6} className="empty">Nobody is signed in.</td></tr>}</tbody></table></div></div>
    <div className="cd"><h2 data-sn="2">Sign-in Attempts</h2><div className="foot"><label className="chkl"><input type="checkbox" checked={bad} onChange={e => setBad(e.target.checked)} />Only failed</label></div>
      <div className="tw"><table className="rp"><thead><tr><th>When</th><th>Person</th><th>Result</th><th>From</th></tr></thead>
      <tbody>{rows.length ? rows.map((e: any, i: number) => <tr key={i}><td>{e.at}</td><td>{e.name || e.email}<small>{e.name ? e.email : ''}</small></td>
        <td>{e.ok ? <span className="pill ok">Signed in</span> : <span className="pill bad">{({ bad_password: 'Wrong password', locked: 'Locked', disabled: 'Switched off', not_allowed: 'Outside allowed time or place', unknown_user: 'Unknown' } as any)[e.reason] || e.reason}</span>}</td><td className="code">{e.ip || '—'}</td></tr>)
        : <tr><td colSpan={4} className="empty">No sign-ins yet.</td></tr>}</tbody></table></div></div>
  </>;
}

// ---------------- USR5 Access review ----------------
function Review({ go }: { go: (c: string) => void }) {
  const { data, err } = useLoad<any>('/api/access/review'); const [only, setOnly] = useState(false);
  if (err) return <div className="cd empty">{err}</div>;
  if (!data) return <div className="cd empty">Loading…</div>;
  const flagged = (r: any) => r.flags.some((f: string) => !/^Owner|^Access ends/.test(f));
  const rows = data.rows.filter((r: any) => !only || flagged(r));
  const csv = () => { const head = ['Name', 'E-mail', 'Access', ...data.modules, 'Points']; const lines = [head, ...data.rows.map((r: any) => [r.name, r.email, r.access, ...data.modules.map((m: string) => ACTIONS.filter(a => r.modules[m].includes(a[0])).map(a => a[1]).join(' + ')), r.flags.join('; ')])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.map(l => l.map((c: string) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' })); a.download = 'access-review.csv'; a.click(); };
  return <>
    <section className="kp"><div><small>People with access</small><b>{data.totals.users}</b></div><div><small>Owners</small><b>{data.totals.owners}</b></div><div><small>To look at</small><b className={data.totals.flagged ? 'bad' : 'ok'}>{data.totals.flagged}</b></div><div><small>Letters</small><b className="acc-key">V C E D A X</b><small>view, create, edit, delete, approve, export</small></div></section>
    <div className="cd"><h2 data-sn="1">Who Can Do What</h2><div className="foot"><label className="chkl"><input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)} />Only people to look at</label><span className="r"></span>
      <button className="btn" onClick={() => go('USR2')}>Permission Profiles</button><button className="btn p" onClick={csv}>Download for Auditor</button></div>
      <div className="tw"><table className="rp"><thead><tr><th>Person</th><th>Access</th>{data.modules.map((m: string) => <th key={m}>{m}</th>)}<th>Points</th></tr></thead>
        <tbody>{rows.length ? rows.map((r: any) => <tr key={r.id} className="click" onClick={() => go('USR1')}><td><b>{r.name}</b><small>{r.email}</small></td><td>{r.access}</td>
          {data.modules.map((m: string) => <td key={m}><Letters v={r.modules[m]} /></td>)}
          <td className="wr">{r.flags.map((f: string) => <span key={f} className={'pill ' + (/^Owner|^Access ends/.test(f) ? 'info' : 'warn')}>{f}</span>)}</td></tr>)
          : <tr><td colSpan={data.modules.length + 3} className="empty">Nothing to look at.</td></tr>}</tbody></table></div></div>
    <p className="note">System roles show what the role reaches by menu; some screens inside a menu have their own extra checks (for example pay records only for the owner and accountant). Every change to users, roles and profiles is in the Edit Log (AU01) and Masters and Settings Changed (AUT3).</p>
  </>;
}
