// CON-01..08 Numera Console (#/console): the admin portal above every customer account, for Numera staff only.
// Overview, customers and their companies, subscriptions and plans (no prices yet), trials, demos, module activation
// grid, and the log. Same theme and layout classes as the app; keyboard as everywhere (lib/keys.ts).
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { installKeys } from '../lib/keys';
import { LOGO, type Me } from '../shell/Shell';
import { MODULE_DEFS, PRESETS, requirements, dependents } from '../../../shared/modules';

export const CONSOLE_SCREENS: { code: string; title: string; about: string }[] = [
  { code: 'CNS1', title: 'Overview', about: 'Customers, trials, demos, what ends this week, module use' },
  { code: 'CNS2', title: 'Customers', about: 'Accounts, their companies, users, subscription and status' },
  { code: 'CNS3', title: 'Companies', about: 'Every company of every customer' },
  { code: 'CNS4', title: 'Module Activation', about: 'Switch modules on or off for each company' },
  { code: 'CNS5', title: 'Plans and Subscriptions', about: 'Plans with their modules and limits; who is on which' },
  { code: 'CNS6', title: 'Trials', about: 'Free trials: days left, extend, convert, end' },
  { code: 'CNS7', title: 'Demos', about: 'Demo accounts copied from a ready company: reset, extend, end' },
  { code: 'CNS8', title: 'Console Log', about: 'Every change made in the Console' },
];
const CONS: [string, string][] = [['proprietor', 'Proprietorship'], ['partnership', 'Partnership firm'], ['llp', 'LLP'], ['pvt_ltd', 'Private limited'], ['public_ltd', 'Public limited'], ['opc', 'One person company'], ['huf', 'HUF'], ['trust', 'Trust'], ['society', 'Society'], ['aop', 'AOP / BOI']];
const IND: [string, string][] = [['trade', 'Trading'], ['mfg', 'Manufacturing'], ['svc', 'Services'], ['retail', 'Retail']];
const TYPE: Record<string, string> = { customer: 'Customer', trial: 'Trial', demo: 'Demo', internal: 'Internal' };
const STATUS: Record<string, [string, string]> = { active: ['Active', 'ok'], suspended: ['On hold', 'bad'], closed: ['Closed', 'warn'] };
const AREAS = [...new Set(MODULE_DEFS.filter(m => !m.core).map(m => m.area))];
const TOG = MODULE_DEFS.filter(m => !m.core);
const nm = (k: string) => MODULE_DEFS.find(m => m.key === k)?.name || k;
const ddIst = (t: string) => new Date(t).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }).replaceAll('/', '-');
const ago = (t?: string | null) => { if (!t) return 'never'; const m = Math.round((Date.now() - Date.parse(t)) / 60000); return m < 2 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
const left = (d: number | null | undefined) => d == null ? '' : d < 0 ? `ended ${-d} d ago` : d === 0 ? 'ends today' : `${d} d left`;
const fyStart = () => { const d = new Date(); return `${d.getMonth() < 3 ? d.getFullYear() - 1 : d.getFullYear()}-04-01`; };
const Pill = ({ s }: { s: string }) => { const [t, k] = STATUS[s] || [s, 'info']; return <span className={'pill ' + k}>{t}</span>; };

type C = { tab: string; go: (code: string, id?: string) => void; toast: (t: string) => void; arg?: string; me: { role: string } };

export function Console({ me, tab, onSignOut }: { me: Me; tab?: string; onSignOut: () => void }) {
  const [msg, setMsg] = useState(''); const [m, setM] = useState<{ role: string; email: string } | null | false>(null);
  useEffect(() => { send('GET', '/api/console/me').then(setM).catch(() => setM(false)); return installKeys(); }, []);
  const [code, arg] = (tab || 'CNS1').split(':'); const cur = CONSOLE_SCREENS.find(s => s.code === code) || CONSOLE_SCREENS[0];
  const toast = (t: string) => { setMsg(t); window.setTimeout(() => setMsg(''), 3000); };
  const go = (c: string, id?: string) => { location.hash = '#/console/' + c + (id ? ':' + id : ''); };
  if (m === null) return null;
  if (m === false) return <div className="login"><div className="cd"><h2 data-sn="9">Numera Console</h2><p className="cd-pad">This sign-in is not Numera staff. <a href="#/home">Back to the app</a></p></div></div>;
  const ctx: C = { tab: cur.code, go, toast, arg, me: m };
  return <>
    <div className="top">
      <div className="brand">{LOGO}</div><b className="cns-t">Console</b>
      <span className="sp" />
      <div className="ic"><a className="lng" href="#/home" title="Back to the app">App</a><button className="av" title={`${me?.name} (${m.role}) · click to sign out`} onClick={onSignOut}>{(me?.name || 'N').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}</button></div>
    </div>
    <div className="wrap" style={{ '--sn': JSON.stringify(cur.code) } as React.CSSProperties}>
      <aside><h3>Console</h3>{CONSOLE_SCREENS.map(s => <button key={s.code} className={'si' + (s.code === cur.code ? ' on' : '')} title={s.about} onClick={() => go(s.code)}>{s.title}<code>{s.code}</code></button>)}
        <div className="sep" /><button className="si" onClick={() => { location.hash = '#/home'; }}>Back to the App</button></aside>
      <main key={tab}>
        <div className="path">Console › <b>{cur.title}</b></div>
        {cur.code === 'CNS1' && <CnsOverview {...ctx} />}
        {cur.code === 'CNS2' && (arg && arg !== 'new' ? <CnsCustomer {...ctx} id={arg} /> : <CnsCustomers {...ctx} />)}
        {cur.code === 'CNS3' && <CnsCompanies {...ctx} />}
        {cur.code === 'CNS4' && <CnsModuleGrid {...ctx} />}
        {cur.code === 'CNS5' && <CnsPlans {...ctx} />}
        {cur.code === 'CNS6' && <CnsTrials {...ctx} />}
        {cur.code === 'CNS7' && <CnsDemos {...ctx} />}
        {cur.code === 'CNS8' && <CnsLog {...ctx} />}
      </main>
    </div>
    <footer><span className="sn">{cur.code}</span><span className="h">Staff <code>{m.email}</code> · {m.role === 'admin' ? 'Admin' : 'Support (view only)'}</span></footer>
    <div className={'toast' + (msg ? ' o' : '')}>{msg}</div>
  </>;
}

/* ---------- CNS1 Overview ---------- */
function CnsOverview({ go }: C) {
  const { data: d, err } = useLoad<any>('/api/console/overview');
  if (err) return <div className="cd empty">{err}</div>; if (!d) return null; const c = d.counts;
  const max = Math.max(1, ...d.module_use.map((x: any) => x.companies));
  return <>
    <div className="ph"><div><h1>Overview</h1><p>Every Numera customer at a glance. Today is {ddmmyyyy(d.today)}.</p></div>
      <div className="tools"><button className="btn p" onClick={() => go('CNS2', 'new')}>New Customer</button><button className="btn" onClick={() => go('CNS7')}>New Demo</button></div></div>
    <section className="kp cns-kp">{[['Customers', c.customers], ['On Trial', c.trials], ['Demos', c.demos], ['On Hold', c.suspended], ['Companies', c.companies], ['Users', c.users], ['Online Now', c.online]].map(([l, v]) => <div key={l}><small>{l}</small><b>{v}</b></div>)}</section>
    <div className="cd"><h2 data-sn="1">Ending within 7 days</h2><div className="tw"><table className="rp"><thead><tr><th>Customer</th><th>Type</th><th>Plan</th><th>Ends</th><th></th></tr></thead><tbody>
      {d.ending.length ? d.ending.map((r: any) => <tr key={r.id} className="click" tabIndex={0} onClick={() => go('CNS2', r.id)}><td><b>{r.name}</b></td><td>{TYPE[r.account_type]}</td><td>{r.plan_code}</td><td>{ddmmyyyy(r.ends_on)}</td><td className="row-act"><button className="btn t" onClick={e => { e.stopPropagation(); go(r.account_type === 'demo' ? 'CNS7' : r.account_type === 'trial' ? 'CNS6' : 'CNS2', r.account_type === 'customer' ? r.id : undefined); }}>Open</button></td></tr>)
        : <tr><td colSpan={5} className="empty">Nothing ends this week.</td></tr>}</tbody></table></div></div>
    <div className="g2">
      <div className="cd"><h2 data-sn="2">Module use (companies with it on)</h2><div className="tw"><table className="rp"><tbody>
        {d.module_use.map((x: any) => <tr key={x.key}><td>{x.name}</td><td className="num">{x.companies}</td><td style={{ width: '45%' }}><div className="meter"><span style={{ width: `${(x.companies / max) * 100}%` }} /></div></td></tr>)}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="3">Recent changes</h2><div className="tw"><table className="rp"><tbody>
        {d.recent.length ? d.recent.map((r: any) => <tr key={r.id}><td>{ago(r.at)}<small>{r.admin_email}</small></td><td>{label(r.action)}<small>{[r.customer, r.company].filter(Boolean).join(' · ')}</small></td></tr>) : <tr><td className="empty">No changes yet.</td></tr>}
      </tbody></table></div></div>
    </div>
  </>;
}
const ACTIONS: Record<string, string> = { 'customer.create': 'Customer created', 'trial.create': 'Trial started', 'customer.update': 'Customer details changed', 'customer.suspend': 'Put on hold', 'customer.reactivate': 'Made active again', 'customer.close': 'Account closed',
  'subscription.set': 'Plan set', 'subscription.update': 'Subscription changed', 'trial.extend': 'Trial extended', 'trial.end': 'Trial ended', 'trial.convert': 'Trial converted to paid', 'company.create': 'Company added', 'user.create': 'Sign-in added',
  'user.password_reset': 'Password reset', 'modules.set': 'Modules switched', 'modules.reset': 'Modules back to plan', 'plan.create': 'Plan added', 'plan.update': 'Plan changed', 'demo.create': 'Demo made', 'demo.reset': 'Demo reset',
  'demo.extend': 'Demo extended', 'demo.end': 'Demo ended', 'demo.delete': 'Demo removed', 'demo.source_add': 'Demo company added', 'demo.source_remove': 'Demo company removed' };
const label = (a: string) => ACTIONS[a] || a;

/* ---------- CNS2 Customers ---------- */
function CnsCustomers({ go, arg, toast, me }: C) {
  const { data, err, reload } = useLoad<any[]>('/api/console/customers'); const [q, setQ] = useState(''); const [type, setType] = useState('');
  const [adding, setAdding] = useState(arg === 'new');
  const rows = (data || []).filter(r => (!type || r.account_type === type || r.status === type) && (!q || [r.name, r.contact_email, r.contact_name, r.city, r.plan_name].join(' ').toLowerCase().includes(q.toLowerCase())));
  if (err) return <div className="cd empty">{err}</div>;
  return <>
    <div className="ph"><div><h1>Customers</h1><p>Each customer is one Numera account with its own companies and users. Click a row to see and change it.</p></div>
      <div className="tools"><input className="in" placeholder="Search name, email, city" aria-label="Search customers" value={q} onChange={e => setQ(e.target.value)} />
        <select className="in" aria-label="Type" value={type} onChange={e => setType(e.target.value)}><option value="">All</option><option value="customer">Customers</option><option value="trial">Trials</option><option value="demo">Demos</option><option value="suspended">On hold</option></select>
        {me.role === 'admin' && <button className="btn p" onClick={() => setAdding(true)}>New Customer</button>}</div></div>
    {adding && <CnsNewCustomer toast={toast} close={() => setAdding(false)} done={id => { reload(); go('CNS2', id); }} />}
    <div className="cd"><h2 data-sn="1">Customers <span className="pill info">{rows.length}</span></h2><div className="tw"><table className="rp"><thead><tr><th>Customer</th><th>Type</th><th>Status</th><th>Plan</th><th>Ends</th><th className="num">Companies</th><th className="num">Users</th><th>Last used</th></tr></thead><tbody>
      {rows.map(r => <tr key={r.id} className="click" tabIndex={0} onClick={() => go('CNS2', r.id)} onKeyDown={e => e.key === 'Enter' && go('CNS2', r.id)}>
        <td><b>{r.name}</b><small>{[r.contact_name, r.contact_email, r.contact_phone, r.city].filter(Boolean).join(' · ')}</small></td><td>{TYPE[r.account_type]}</td><td><Pill s={r.status} /></td>
        <td>{r.plan_name || <span className="note">No plan (everything on)</span>}</td><td>{ddmmyyyy(r.ends_on)}</td>
        <td className="num">{r.companies}{r.max_companies ? ` / ${r.max_companies}` : ''}</td><td className="num">{r.users}{r.max_users ? ` / ${r.max_users}` : ''}</td><td>{ago(r.last_seen)}</td></tr>)}
      {data && !rows.length && <tr><td colSpan={8} className="empty">No customers match.</td></tr>}
    </tbody></table></div></div>
  </>;
}

function usePlans() { return useLoad<any[]>('/api/console/plans').data || []; }
function useStates() { return (useLoad<any>('/api/reference').data?.states || []).filter((s: any) => !['96', '97', '99'].includes(s.code)); }

function CnsNewCustomer({ toast, close, done }: { toast: (t: string) => void; close: () => void; done: (id: string) => void }) {
  const plans = usePlans(); const states = useStates();
  const [f, setF] = useState<any>({ name: '', kind: 'business', account_type: 'customer', plan_code: 'ACCOUNTING', days: '', ends_on: '', contact_phone: '', city: '', owner_name: '', owner_email: '', owner_password: '',
    co_name: '', state: '27', constitution: 'pvt_ltd', industry: 'trade', books_from: fyStart(), preset: '' });
  const [err, setErr] = useState(''); const [made, setMade] = useState<any>(null); const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const plan = plans.find(p => p.code === f.plan_code);
  const save = async () => { setErr(''); setBusy(true);
    try { const r = await send('POST', '/api/console/customers', { name: f.name, kind: f.kind, account_type: f.account_type, contact_phone: f.contact_phone, city: f.city,
        subscription: { plan_code: f.plan_code, kind: f.account_type === 'trial' ? 'trial' : 'paid', days: f.days || undefined, ends_on: f.ends_on || undefined },
        owner: { name: f.owner_name, email: f.owner_email, password: f.owner_password || undefined },
        company: { name: f.co_name || f.name, state: f.state, constitution: f.constitution, industry: f.industry, books_from: f.books_from },
        modules: f.preset ? PRESETS.find(p => p.key === f.preset)!.modules : undefined });
      setMade(r); toast(`${f.name} created`); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  if (made) return <div className="cd"><h2 data-sn="2">{f.name} is ready</h2><div className="cd-pad">
    <p>Sign-in: <b>{made.owner_email}</b>{made.temp_password ? <> with password <code className="cns-pw">{made.temp_password}</code> (shown once: send it to the owner; they can change it in Settings)</> : ' with the password you set'}.</p>
    <p>{made.subscription.kind === 'trial' ? `Trial until ${ddmmyyyy(made.subscription.ends_on)}.` : made.subscription.ends_on ? `Subscription until ${ddmmyyyy(made.subscription.ends_on)}.` : 'Subscription with no end date.'}</p></div>
    <div className="foot"><span className="r" /><button className="btn" onClick={close}>Close</button><button className="btn p" onClick={() => done(made.id)}>Open Customer</button></div></div>;
  return <div className="cd"><h2 data-sn="3">New Customer<button className="btn t" onClick={close}>Close</button></h2>
    <h3 className="sub">Customer</h3><div className="fg">
      <label className="fld"><span>Customer name <i>*</i></span><input className="in" autoFocus maxLength={120} value={f.name} onChange={set('name')} /></label>
      <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={set('kind')}><option value="business">Business</option><option value="ca_firm">CA firm (many clients)</option></select></label>
      <label className="fld"><span>Phone</span><input className="in" maxLength={20} value={f.contact_phone} onChange={set('contact_phone')} /></label>
      <label className="fld"><span>City</span><input className="in" maxLength={60} value={f.city} onChange={set('city')} /></label></div>
    <h3 className="sub">Subscription</h3><div className="fg">
      <label className="fld"><span>Start as</span><select className="in" value={f.account_type} onChange={set('account_type')}><option value="customer">Paid customer</option><option value="trial">Free trial</option></select></label>
      <label className="fld"><span>Plan <i>*</i></span><select className="in" value={f.plan_code} onChange={set('plan_code')}>{plans.filter(p => p.active).map(p => <option key={p.code} value={p.code}>{p.name}</option>)}</select></label>
      {f.account_type === 'trial' ? <label className="fld"><span>Trial days</span><input className="in" inputMode="numeric" placeholder={String(plan?.trial_days || 14)} value={f.days} onChange={set('days')} /></label>
        : <label className="fld"><span>Ends on (blank = no end)</span><DateInput className="in" value={f.ends_on} onChange={set('ends_on')} /></label>}
      <label className="fld"><span>Modules</span><select className="in" value={f.preset} onChange={set('preset')}><option value="">As the plan gives</option>{PRESETS.map(p => <option key={p.key} value={p.key}>{p.name}</option>)}</select></label></div>
    {plan && <p className="cd-pad note">{plan.name}: {plan.modules.includes('*') ? 'every module' : plan.modules.map(nm).join(', ')}{plan.max_companies ? ` · up to ${plan.max_companies} compan${plan.max_companies === 1 ? 'y' : 'ies'}` : ''}{plan.max_users ? `, ${plan.max_users} users` : ''}</p>}
    <h3 className="sub">Owner sign-in</h3><div className="fg">
      <label className="fld"><span>Owner name</span><input className="in" maxLength={120} value={f.owner_name} onChange={set('owner_name')} /></label>
      <label className="fld"><span>Owner email <i>*</i></span><input className="in" type="email" maxLength={200} value={f.owner_email} onChange={set('owner_email')} /></label>
      <label className="fld"><span>Password (blank = make one)</span><input className="in" type="password" autoComplete="new-password" value={f.owner_password} onChange={set('owner_password')} /></label></div>
    <h3 className="sub">First company</h3><div className="fg">
      <label className="fld"><span>Company name (blank = customer name)</span><input className="in" maxLength={120} value={f.co_name} onChange={set('co_name')} /></label>
      <label className="fld"><span>Type of business</span><select className="in" value={f.constitution} onChange={set('constitution')}>{CONS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <label className="fld"><span>State</span><select className="in" value={f.state} onChange={set('state')}>{states.map((s: any) => <option key={s.code} value={s.code}>{s.code} {s.name}</option>)}</select></label>
      <label className="fld"><span>Industry</span><select className="in" value={f.industry} onChange={set('industry')}>{IND.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <label className="fld"><span>Books start from</span><DateInput className="in" value={f.books_from} onChange={set('books_from')} /></label></div>
    {err && <ul className="errs"><li>{err}</li></ul>}
    <div className="foot"><span className="r" /><button className="btn" onClick={close}>Cancel</button><button className="btn p" disabled={busy || !f.name.trim() || !f.owner_email.trim()} onClick={save}>{busy ? 'Creating…' : 'Create Customer'}</button></div></div>;
}

function CnsCustomer({ id, go, toast, me }: C & { id: string }) {
  const { data: d, err, reload } = useLoad<any>('/api/console/customers/' + id); const plans = usePlans(); const states = useStates();
  const admin = me.role === 'admin';
  const [pw, setPw] = useState<{ email: string; temp_password: string } | null>(null); const [msg, setMsg] = useState('');
  const [sub, setSub] = useState<any>(null); const [co, setCo] = useState<any>(null); const [ed, setEd] = useState<any>(null); const [user, setUser] = useState<any>(null);
  const run = async (fn: () => Promise<any>, ok: string | ((r: any) => string)) => { setMsg(''); try { const r = await fn(); toast(typeof ok === 'string' ? ok : ok(r)); reload(); return r; } catch (e: any) { setMsg(e.message); } };
  if (err) return <div className="cd empty">{err} <a href="#/console/CNS2">Back to customers</a></div>; if (!d) return null;
  const t = d.customer, st = d.state, cur = d.subscriptions.find((s: any) => s.status === 'active') || d.subscriptions[0];
  const status = (s: string) => run(() => send('POST', `/api/console/customers/${id}/status`, { status: s }), s === 'active' ? `${t.name} is active again` : s === 'suspended' ? `${t.name} is on hold: its users are signed out` : `${t.name} closed`);
  return <>
    <div className="ph"><div><h1>{t.name} <Pill s={t.status} /> <span className="pill info">{TYPE[t.account_type]}</span></h1>
      <p>{[t.contact_name, t.contact_email, t.contact_phone, t.city].filter(Boolean).join(' · ') || 'No contact details'} · since {ddmmyyyy(t.created_at)}</p></div>
      <div className="tools"><button className="btn" onClick={() => go('CNS2')}>All Customers</button>
        {admin && <button className="btn" onClick={() => setEd({ name: t.name, contact_name: t.contact_name || '', contact_email: t.contact_email || '', contact_phone: t.contact_phone || '', city: t.city || '', notes: t.notes || '' })}>Edit Details</button>}
        {admin && (t.status === 'active' ? <button className="btn" onClick={() => status('suspended')}>Put On Hold</button> : <button className="btn p" onClick={() => status('active')}>Make Active</button>)}</div></div>
    {msg && <div className="cd"><ul className="errs"><li>{msg}</li></ul></div>}
    {pw && <div className="cd"><h2 data-sn="11">New password</h2><p className="cd-pad">{pw.email}: <code className="cns-pw">{pw.temp_password}</code> (shown once; their other sign-ins were ended)</p><div className="foot"><span className="r" /><button className="btn" onClick={() => setPw(null)}>Done</button></div></div>}
    {ed && <div className="cd"><h2 data-sn="12">Customer details</h2><div className="fg">
      {(['name', 'contact_name', 'contact_email', 'contact_phone', 'city'] as const).map(k => <label key={k} className="fld"><span>{{ name: 'Customer name', contact_name: 'Contact person', contact_email: 'Email', contact_phone: 'Phone', city: 'City' }[k]}</span><input className="in" value={ed[k]} onChange={e => setEd({ ...ed, [k]: e.target.value })} /></label>)}
      <label className="fld"><span>Notes</span><input className="in" value={ed.notes} onChange={e => setEd({ ...ed, notes: e.target.value })} /></label></div>
      <div className="foot"><span className="r" /><button className="btn" onClick={() => setEd(null)}>Cancel</button><button className="btn p" onClick={() => run(() => send('PUT', '/api/console/customers/' + id, ed), 'Saved').then(r => r && setEd(null))}>Save</button></div></div>}
    {st.blocked || st.read_only ? <div className="cd note bad cd-pad">{st.blocked || st.read_only}</div> : null}
    <section className="kp"><div><small>Plan</small><b>{st.plan_name || 'None'}</b></div><div><small>{t.account_type === 'trial' ? 'Trial ends' : t.account_type === 'demo' ? 'Demo ends' : 'Renews or ends'}</small><b>{st.ends_on ? ddmmyyyy(st.ends_on) : 'No end'}</b><small>{left(st.days_left)}</small></div>
      <div><small>Companies</small><b>{d.companies.length}{st.max_companies ? ` / ${st.max_companies}` : ''}</b></div><div><small>Users</small><b>{d.users.filter((u: any) => u.status !== 'disabled').length}{st.max_users ? ` / ${st.max_users}` : ''}</b></div></section>

    <div className="cd"><h2 data-sn="13">Subscription{admin && <button className="btn t" onClick={() => setSub({ plan_code: cur?.plan_code || 'ACCOUNTING', kind: 'paid', starts_on: new Date().toISOString().slice(0, 10), ends_on: '', max_companies: '', max_users: '', notes: '', keep_switches: false })}>Change Plan</button>}</h2>
      {cur && admin && <div className="foot">{cur.kind === 'trial' && cur.status === 'active' && <><button className="btn" onClick={() => run(() => send('POST', `/api/console/customers/${id}/trial`, { action: 'extend', days: 7 }), r => `Trial now ends ${ddmmyyyy(r.ends_on)}`)}>Extend Trial 7 Days</button>
          <button className="btn" onClick={() => run(() => send('POST', `/api/console/customers/${id}/trial`, { action: 'convert', plan_code: cur.plan_code }), 'Converted to a paid subscription')}>Convert to Paid</button>
          <button className="btn" onClick={() => run(() => send('POST', `/api/console/customers/${id}/trial`, { action: 'end' }), 'Trial ended: the books are now read-only')}>End Trial</button></>}
        <span className="r" /><SubLimits cur={cur} save={(b: any) => run(() => send('PUT', `/api/console/customers/${id}/subscription`, b), 'Subscription changed')} /></div>}
      {sub && <><div className="fg">
        <label className="fld"><span>Plan</span><select className="in" autoFocus value={sub.plan_code} onChange={e => setSub({ ...sub, plan_code: e.target.value })}>{plans.filter(p => p.active).map(p => <option key={p.code} value={p.code}>{p.name}</option>)}</select></label>
        <label className="fld"><span>Kind</span><select className="in" value={sub.kind} onChange={e => setSub({ ...sub, kind: e.target.value })}><option value="paid">Paid</option><option value="trial">Trial</option><option value="free">Free</option></select></label>
        <label className="fld"><span>Starts on</span><DateInput className="in" value={sub.starts_on} onChange={e => setSub({ ...sub, starts_on: e.target.value })} /></label>
        <label className="fld"><span>Ends on (blank = no end)</span><DateInput className="in" value={sub.ends_on} onChange={e => setSub({ ...sub, ends_on: e.target.value })} /></label>
        <label className="fld"><span>Most companies (blank = plan)</span><input className="in" inputMode="numeric" value={sub.max_companies} onChange={e => setSub({ ...sub, max_companies: e.target.value })} /></label>
        <label className="fld"><span>Most users (blank = plan)</span><input className="in" inputMode="numeric" value={sub.max_users} onChange={e => setSub({ ...sub, max_users: e.target.value })} /></label>
        <label className="fld"><span>Notes</span><input className="in" value={sub.notes} onChange={e => setSub({ ...sub, notes: e.target.value })} /></label>
        <label className="fld"><span>Module switches made in the grid</span><select className="in" value={sub.keep_switches ? 'keep' : 'clear'} onChange={e => setSub({ ...sub, keep_switches: e.target.value === 'keep' })}><option value="clear">Clear: use the new plan's modules</option><option value="keep">Keep them</option></select></label></div>
        <div className="foot"><span className="r" /><button className="btn" onClick={() => setSub(null)}>Cancel</button><button className="btn p" onClick={() => run(() => send('POST', `/api/console/customers/${id}/subscription`, sub), 'Plan changed').then(r => r && setSub(null))}>Start This Plan</button></div></>}
      <div className="tw"><table className="rp"><thead><tr><th>Plan</th><th>Kind</th><th>Status</th><th>From</th><th>To</th><th className="num">Companies</th><th className="num">Users</th><th>By</th></tr></thead><tbody>
        {d.subscriptions.map((s: any) => <tr key={s.id} className={s.status === 'active' ? 'on' : ''}><td><b>{s.plan_name}</b><small>{s.notes}</small></td><td>{s.kind}</td><td>{s.status}</td><td>{ddmmyyyy(s.starts_on)}</td><td>{ddmmyyyy(s.ends_on) || 'No end'}</td><td className="num">{s.max_companies ?? 'plan'}</td><td className="num">{s.max_users ?? 'plan'}</td><td>{s.by}</td></tr>)}
        {!d.subscriptions.length && <tr><td colSpan={8} className="empty">No subscription: every module is on and there are no limits.</td></tr>}</tbody></table></div></div>

    <div className="cd"><h2 data-sn="14">Companies{admin && <button className="btn t" onClick={() => setCo({ name: '', state: '27', constitution: 'pvt_ltd', industry: 'trade', books_from: fyStart() })}>Add Company</button>}</h2>
      {co && <><div className="fg">
        <label className="fld"><span>Company name <i>*</i></span><input className="in" autoFocus value={co.name} onChange={e => setCo({ ...co, name: e.target.value })} /></label>
        <label className="fld"><span>Type of business</span><select className="in" value={co.constitution} onChange={e => setCo({ ...co, constitution: e.target.value })}>{CONS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>State</span><select className="in" value={co.state} onChange={e => setCo({ ...co, state: e.target.value })}>{states.map((s: any) => <option key={s.code} value={s.code}>{s.code} {s.name}</option>)}</select></label>
        <label className="fld"><span>Industry</span><select className="in" value={co.industry} onChange={e => setCo({ ...co, industry: e.target.value })}>{IND.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Books start from</span><DateInput className="in" value={co.books_from} onChange={e => setCo({ ...co, books_from: e.target.value })} /></label></div>
        <div className="foot"><span className="r" /><button className="btn" onClick={() => setCo(null)}>Cancel</button><button className="btn p" disabled={!co.name.trim()} onClick={() => run(() => send('POST', `/api/console/customers/${id}/companies`, co), `${co.name} added`).then(r => r && setCo(null))}>Add Company</button></div></>}
      <div className="tw"><table className="rp"><thead><tr><th>Company</th><th>State</th><th className="num">Vouchers</th><th>Modules on</th><th></th></tr></thead><tbody>
        {d.companies.map((c: any) => <tr key={c.id}><td><b>{c.name}</b><small>since {ddmmyyyy(c.created_at)}{c.is_demo_source ? ' · demo company' : ''}</small></td><td>{c.state_code}</td><td className="num">{c.vouchers}</td>
          <td><small>{c.modules_on.length} of {TOG.length}: {c.modules_on.map(nm).join(', ') || 'Accounting Core only'}</small></td><td className="row-act"><button className="btn t" onClick={() => go('CNS4', c.id)}>Set Modules</button></td></tr>)}
      </tbody></table></div></div>

    <div className="cd"><h2 data-sn="15">Users{admin && <button className="btn t" onClick={() => setUser({ name: '', email: '' })}>Add Owner Sign-in</button>}</h2>
      {user && <><div className="fg"><label className="fld"><span>Name</span><input className="in" autoFocus value={user.name} onChange={e => setUser({ ...user, name: e.target.value })} /></label>
        <label className="fld"><span>Email <i>*</i></span><input className="in" type="email" value={user.email} onChange={e => setUser({ ...user, email: e.target.value })} /></label></div>
        <div className="foot"><span className="r" /><button className="btn" onClick={() => setUser(null)}>Cancel</button><button className="btn p" onClick={() => run(() => send('POST', `/api/console/customers/${id}/owner`, user), 'Sign-in added').then(r => { if (r) { setUser(null); setPw(r); } })}>Add Sign-in</button></div></>}
      <div className="tw"><table className="rp"><thead><tr><th>User</th><th>Roles</th><th>Status</th><th>Last sign-in</th><th></th></tr></thead><tbody>
        {d.users.map((u: any) => <tr key={u.id}><td><b>{u.name}</b><small>{u.email}</small></td><td>{u.roles}</td><td>{u.status}</td><td>{ago(u.last_login_at)}</td>
          <td className="row-act">{admin && <button className="btn t" onClick={() => run(() => send('POST', `/api/console/users/${u.id}/password`, {}), 'New password made').then(r => r && setPw(r))}>Reset Password</button>}</td></tr>)}</tbody></table></div></div>

    {d.demo && <div className="cd"><h2 data-sn="16">Demo</h2><p className="cd-pad">Copy of {d.demo.source_name || 'a company that is gone'} for {d.demo.prospect} · ends {ddmmyyyy(d.demo.expires_on)} · reset {d.demo.resets} time{d.demo.resets === 1 ? '' : 's'} · <a href="#/console/CNS7">Manage in Demos</a></p></div>}

    <div className="cd"><h2 data-sn="17">Changes to this customer</h2><div className="tw"><table className="rp"><tbody>
      {d.log.length ? d.log.map((l: any, i: number) => <tr key={i}><td>{ddIst(l.at)} {new Date(l.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })}<small>{l.admin_email}</small></td><td>{label(l.action)}<small>{l.company}</small></td><td><small>{detail(l.detail)}</small></td></tr>) : <tr><td className="empty">No changes yet.</td></tr>}
    </tbody></table></div></div>
  </>;
}
function SubLimits({ cur, save }: { cur: any; save: (b: any) => void }) {
  const [o, setO] = useState(false); const [v, setV] = useState({ ends_on: cur.ends_on || '', max_companies: cur.max_companies ?? '', max_users: cur.max_users ?? '' });
  if (!o) return <button className="btn" onClick={() => setO(true)}>Change Dates and Limits</button>;
  return <><DateInput className="in" aria-label="Ends on" value={v.ends_on} onChange={e => setV({ ...v, ends_on: e.target.value })} />
    <input className="in cns-n" aria-label="Most companies" placeholder="Companies" value={v.max_companies} onChange={e => setV({ ...v, max_companies: e.target.value })} />
    <input className="in cns-n" aria-label="Most users" placeholder="Users" value={v.max_users} onChange={e => setV({ ...v, max_users: e.target.value })} />
    <button className="btn" onClick={() => setO(false)}>Cancel</button><button className="btn p" onClick={() => { save(v); setO(false); }}>Save Limits</button></>;
}
const detail = (d: any) => { if (!d) return ''; if (d.on || d.off) return [d.on?.length ? 'On: ' + d.on.map(nm).join(', ') : '', d.off?.length ? 'Off: ' + d.off.map(nm).join(', ') : ''].filter(Boolean).join(' · ');
  return Object.entries(d).filter(([, v]) => v != null && typeof v !== 'object').map(([k, v]) => `${k.replace(/_/g, ' ')}: ${k.endsWith('_on') ? ddmmyyyy(String(v)) : v}`).join(' · '); };

/* ---------- CNS3 Companies ---------- */
function CnsCompanies({ go }: C) {
  const { data, err } = useLoad<any>('/api/console/companies'); const [q, setQ] = useState('');
  if (err) return <div className="cd empty">{err}</div>;
  const rows = (data?.rows || []).filter((r: any) => !q || (r.name + ' ' + r.customer).toLowerCase().includes(q.toLowerCase()));
  return <>
    <div className="ph"><div><h1>Companies</h1><p>Every company of every customer, with how many modules each has on.</p></div>
      <div className="tools"><input className="in" placeholder="Search company or customer" aria-label="Search companies" value={q} onChange={e => setQ(e.target.value)} /></div></div>
    <div className="cd"><h2 data-sn="1">Companies <span className="pill info">{rows.length}</span></h2><div className="tw"><table className="rp"><thead><tr><th>Company</th><th>Customer</th><th>State</th><th>Industry</th><th className="num">Vouchers</th><th className="num">Users</th><th>Modules</th><th></th></tr></thead><tbody>
      {rows.map((r: any) => <tr key={r.id}><td><b>{r.name}</b>{r.is_demo_source && <small>demo company</small>}</td><td><a href={`#/console/CNS2:${r.tenant_id}`}>{r.customer}</a><small>{TYPE[r.account_type]} · {STATUS[r.status]?.[0]}</small></td><td>{r.state_code}</td><td>{IND.find(x => x[0] === r.industry)?.[1]}</td>
        <td className="num">{r.vouchers}</td><td className="num">{r.users}</td><td><div className="meter"><span style={{ width: `${(r.modules_on / data.total_modules) * 100}%` }} /></div><small>{r.modules_on} of {data.total_modules}</small></td>
        <td className="row-act"><button className="btn t" onClick={() => go('CNS4', r.id)}>Set Modules</button></td></tr>)}
    </tbody></table></div></div>
  </>;
}

/* ---------- CNS4 Module Activation grid ---------- */
type Cell = { on: boolean; set: boolean };
function CnsModuleGrid({ toast, arg, me }: C) {
  const { data, err, reload } = useLoad<any>('/api/console/modules');
  const [q, setQ] = useState(''); const [cust, setCust] = useState(''); const [area, setArea] = useState('');
  const [pend, setPend] = useState<Record<string, Record<string, boolean>>>({}); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const [only, setOnly] = useState(arg || '');
  const admin = me.role === 'admin';
  const cols = TOG.filter(m => !area || m.area === area);
  const rows: any[] = useMemo(() => (data?.rows || []).filter((r: any) => (!only || r.id === only) && (!cust || r.tenant_id === cust) && (!q || (r.name + ' ' + r.customer).toLowerCase().includes(q.toLowerCase()))), [data, q, cust, only]);
  const custs = useMemo(() => [...new Map((data?.rows || []).map((r: any) => [r.tenant_id, r.customer])).entries()], [data]);
  /** What a company's switches will be once the pending changes are saved, with what they need and what needs them. */
  const after = (r: any) => { const now: Record<string, boolean> = Object.fromEntries(TOG.map(m => [m.key, (r.modules as Record<string, Cell>)[m.key].on])); const p = pend[r.id] || {};
    const next = { ...now, ...p }; for (const [k, v] of Object.entries(p)) { if (v) for (const x of requirements(k)) next[x] = true; else for (const x of dependents(k)) next[x] = false; } return { now, next }; };
  const changes = useMemo(() => { const out: { company_id: string; module_key: string; enabled: boolean }[] = []; let auto = 0;
    for (const r of data?.rows || []) if (pend[r.id]) { const { now, next } = after(r); for (const m of TOG) if (next[m.key] !== now[m.key]) { out.push({ company_id: r.id, module_key: m.key, enabled: next[m.key] }); if (!(m.key in pend[r.id])) auto++; } }
    return { out, auto }; }, [pend, data]);
  const flip = (r: any, k: string) => { if (!admin) return; const { next, now } = after(r); const v = !next[k];
    setPend(p => { const x = { ...(p[r.id] || {}) }; if (v === now[k] && !(r.modules[k].on !== v)) delete x[k]; else x[k] = v; const o: Record<string, Record<string, boolean>> = { ...p, [r.id]: x }; if (!Object.keys(x).length) delete o[r.id]; return o; }); };
  const setRow = (r: any, keys: string[] | null) => { if (!admin) return; setPend(p => ({ ...p, [r.id]: Object.fromEntries(TOG.map(m => [m.key, keys ? keys.includes(m.key) || m.key === 'core' : false])) })); };
  const setCol = (k: string) => { if (!admin) return; const anyOff = rows.some(r => !after(r).next[k]); setPend(p => { const o = { ...p }; for (const r of rows) o[r.id] = { ...(o[r.id] || {}), [k]: anyOff }; return o; }); };
  const save = async () => { setMsg(''); setBusy(true);
    try { const r = await send('POST', '/api/console/modules', { changes: changes.out }); setPend({}); toast(`${r.applied.length} switch${r.applied.length === 1 ? '' : 'es'} saved`); reload(); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const reset = async (r: any) => { try { await send('POST', '/api/console/modules/reset', { company_ids: [r.id] }); toast(`${r.name}: back to the plan's modules`); setPend(p => { const o = { ...p }; delete o[r.id]; return o; }); reload(); } catch (e: any) { setMsg(e.message); } };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && Object.keys(pend).length && !(e.target as HTMLElement).closest('input,select')) { setPend({}); toast('Changes discarded'); } };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [pend]);
  if (err) return <div className="cd empty">{err}</div>; if (!data) return null;
  const n = changes.out.length;
  return <>
    <div className="ph"><div><h1>Module Activation</h1><p>Tick a box to switch a module on for a company, untick to switch it off. A module that needs another brings it on; switching one off also switches off what needs it. Data is never removed: switching back on shows it again. Arrows move, Space ticks, Ctrl S saves, Esc discards.</p></div>
      <div className="tools"><input className="in" placeholder="Search company or customer" aria-label="Search" value={q} onChange={e => setQ(e.target.value)} />
        <select className="in" aria-label="Customer" value={cust} onChange={e => setCust(e.target.value)}><option value="">All customers</option>{custs.map(([k, v]) => <option key={k as string} value={k as string}>{v as string}</option>)}</select>
        <select className="in" aria-label="Area" value={area} onChange={e => setArea(e.target.value)}><option value="">All areas</option>{AREAS.map(a => <option key={a}>{a}</option>)}</select>
        {only && <button className="btn" onClick={() => setOnly('')}>Show All Companies</button>}</div></div>
    <div className="cd cns-grid"><h2 data-sn="1">Companies and modules <span className="pill info">{rows.length}</span>{n > 0 && <span className="pill warn">{n} change{n === 1 ? '' : 's'} not saved{changes.auto ? `, ${changes.auto} by needs` : ''}</span>}</h2>
      <div className="tw"><table className="rp"><thead>
        <tr><th rowSpan={2} className="cns-co">Company</th><th rowSpan={2} className="cns-core" title="Accounting Core: vouchers, ledgers, books, reports, settings. Always on.">Core</th>
          {AREAS.filter(a => !area || a === area).map(a => <th key={a} colSpan={cols.filter(m => m.area === a).length} className="cns-area">{a}</th>)}<th rowSpan={2}>Set</th></tr>
        <tr>{cols.map(m => <th key={m.key} className="cns-v" title={`${m.name}: ${m.about}${m.needs?.length ? `. Needs ${m.needs.map(nm).join(', ')}` : ''}. Click to tick or untick for every company shown.`}>
          <button className="cns-h" disabled={!admin} onClick={() => setCol(m.key)}><span>{m.name}</span></button></th>)}</tr></thead>
        <tbody>{rows.map(r => { const { next } = after(r); const p = pend[r.id] || {};
          return <tr key={r.id}><td className="cns-co"><b>{r.name}</b><small>{r.customer}{r.plan ? ` · ${r.plan}` : ' · no plan'}{r.status !== 'active' ? ' · ' + STATUS[r.status]?.[0] : ''}</small></td>
            <td className="cns-core"><span className="chk ok" title="Always on">✓</span></td>
            {cols.map(m => { const cell: Cell = r.modules[m.key]; const on = next[m.key]; const changed = on !== cell.on; const auto = changed && !(m.key in p);
              return <td key={m.key} className="cns-c"><button className={'cns-b' + (on ? ' on' : '') + (changed ? ' ch' : '') + (auto ? ' au' : '') + (cell.set ? ' set' : '')} disabled={!admin}
                aria-pressed={on} aria-label={`${m.name} for ${r.name}: ${on ? 'on' : 'off'}`} title={`${m.name}: ${on ? 'on' : 'off'}${changed ? (auto ? ' (changed by a needed module, not saved)' : ' (not saved)') : cell.set ? ' (set here, not from the plan)' : ' (from the plan)'}`}
                onClick={() => flip(r, m.key)}>{on ? '✓' : ''}</button></td>; })}
            <td className="row-act"><select className="in cns-set" aria-label={`Apply a set to ${r.name}`} disabled={!admin} value="" onChange={e => { const v = e.target.value; if (v === 'plan') reset(r); else if (v === 'none') setRow(r, null); else if (v) setRow(r, PRESETS.find(x => x.key === v)!.modules); }}>
              <option value="">Apply…</option><option value="plan">Back to the plan</option>{PRESETS.map(x => <option key={x.key} value={x.key}>{x.name}</option>)}<option value="none">Accounting Core only</option></select></td></tr>; })}
          {!rows.length && <tr><td colSpan={cols.length + 3} className="empty">No companies match.</td></tr>}</tbody></table></div>
      {msg && <ul className="errs"><li>{msg}</li></ul>}
      <div className="foot"><span className="note">✓ on · blank off · <span className="cns-b ch on cns-key">✓</span> changed, not saved · <span className="cns-b set on cns-key">✓</span> set here (not from the plan)</span><span className="r" />
        {n > 0 && <button className="btn" onClick={() => setPend({})}>Discard</button>}{admin && <button className="btn p" disabled={!n || busy} onClick={save}>{busy ? 'Saving…' : `Save ${n || ''} Change${n === 1 ? '' : 's'}`}</button>}</div></div>
    {n > 0 && <div className="cd"><h2 data-sn="2">What will change</h2><div className="tw"><table className="rp"><tbody>
      {Object.entries(changes.out.reduce((a: Record<string, any[]>, c) => { (a[c.company_id] ??= []).push(c); return a; }, {})).map(([co, cs]) => { const r = data.rows.find((x: any) => x.id === co);
        return <tr key={co}><td><b>{r.name}</b><small>{r.customer}</small></td><td>{cs.filter(c => c.enabled).length ? <span className="ok-t">On: {cs.filter(c => c.enabled).map(c => nm(c.module_key)).join(', ')}</span> : null}
          {cs.filter(c => !c.enabled).length ? <span className="neg-t"> Off: {cs.filter(c => !c.enabled).map(c => nm(c.module_key)).join(', ')}</span> : null}</td></tr>; })}</tbody></table></div>
      <p className="cd-pad note">Switched-off modules disappear from that company's menus, search and phone app straight away; their screens and data come back when switched on again.</p></div>}
  </>;
}

/* ---------- CNS5 Plans and Subscriptions ---------- */
function CnsPlans({ toast, me, go }: C) {
  const { data, err, reload } = useLoad<any[]>('/api/console/plans'); const cus = useLoad<any[]>('/api/console/customers').data || [];
  const [ed, setEd] = useState<any>(null); const [msg, setMsg] = useState(''); const admin = me.role === 'admin';
  const open = (p?: any) => setEd(p ? { ...p, isNew: false, all_modules: p.modules.includes('*'), modules: p.modules.includes('*') ? [] : p.modules, max_companies: p.max_companies ?? '', max_users: p.max_users ?? '' }
    : { isNew: true, code: '', name: '', description: '', modules: [], all_modules: false, max_companies: '', max_users: '', trial_days: 14, active: true, sort: 10 });
  const save = async () => { setMsg(''); try { if (ed.isNew) await send('POST', '/api/console/plans', ed); else await send('PUT', '/api/console/plans/' + ed.code, ed); toast(`${ed.name} saved`); setEd(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const tick = (k: string) => { const has = ed.modules.includes(k); let m = has ? ed.modules.filter((x: string) => x !== k && !dependents(k).includes(x)) : [...ed.modules, k, ...requirements(k)]; m = [...new Set(m)]; setEd({ ...ed, modules: m }); };
  if (err) return <div className="cd empty">{err}</div>;
  const subs = cus.filter(c => c.plan_code);
  return <>
    <div className="ph"><div><h1>Plans and Subscriptions</h1><p>A plan is a set of modules with limits on companies and users. Prices come later. Changing a plan's modules changes them for every company on it (unless switched in the grid).</p></div>
      <div className="tools">{admin && <button className="btn p" onClick={() => open()}>New Plan</button>}</div></div>
    {ed && <div className="cd"><h2 data-sn="1">{ed.isNew ? 'New plan' : ed.name}</h2><div className="fg">
      {ed.isNew && <label className="fld"><span>Code <i>*</i></span><input className="in" autoFocus maxLength={20} value={ed.code} onChange={e => setEd({ ...ed, code: e.target.value.toUpperCase() })} /></label>}
      <label className="fld"><span>Name <i>*</i></span><input className="in" autoFocus={!ed.isNew} value={ed.name} onChange={e => setEd({ ...ed, name: e.target.value })} /></label>
      <label className="fld"><span>Description</span><input className="in" value={ed.description || ''} onChange={e => setEd({ ...ed, description: e.target.value })} /></label>
      <label className="fld"><span>Most companies (blank = any)</span><input className="in" inputMode="numeric" value={ed.max_companies} onChange={e => setEd({ ...ed, max_companies: e.target.value })} /></label>
      <label className="fld"><span>Most users (blank = any)</span><input className="in" inputMode="numeric" value={ed.max_users} onChange={e => setEd({ ...ed, max_users: e.target.value })} /></label>
      <label className="fld"><span>Trial days</span><input className="in" inputMode="numeric" value={ed.trial_days} onChange={e => setEd({ ...ed, trial_days: e.target.value })} /></label>
      <label className="fld"><span>Offered</span><select className="in" value={ed.active ? 'y' : 'n'} onChange={e => setEd({ ...ed, active: e.target.value === 'y' })}><option value="y">Yes</option><option value="n">No (kept for those on it)</option></select></label></div>
      <h3 className="sub">Modules <label className="cns-all"><input type="checkbox" checked={ed.all_modules} onChange={e => setEd({ ...ed, all_modules: e.target.checked })} /> Every module, also ones added later</label></h3>
      {!ed.all_modules && <div className="cns-mods">{AREAS.map(a => <div key={a}><h6>{a}</h6>{TOG.filter(m => m.area === a).map(m => <label key={m.key} className="cns-m" title={m.about}><input type="checkbox" checked={ed.modules.includes(m.key)} onChange={() => tick(m.key)} /> {m.name}</label>)}</div>)}</div>}
      {msg && <ul className="errs"><li>{msg}</li></ul>}
      <div className="foot"><span className="note">Accounting Core is in every plan.</span><span className="r" /><button className="btn" onClick={() => setEd(null)}>Cancel</button><button className="btn p" onClick={save}>Save Plan</button></div></div>}
    <div className="cd"><h2 data-sn="2">Plans</h2><div className="tw"><table className="rp"><thead><tr><th>Plan</th><th>Modules</th><th className="num">Companies</th><th className="num">Users</th><th className="num">Trial days</th><th className="num">Customers</th><th></th></tr></thead><tbody>
      {(data || []).map(p => <tr key={p.code} className={admin ? 'click' : ''} onClick={() => admin && open(p)}><td><b>{p.name}</b> <code>{p.code}</code>{!p.active && <span className="pill warn">Not offered</span>}<small>{p.description}</small></td>
        <td><small>{p.modules.includes('*') ? 'Every module' : `${p.modules.length}: ${p.modules.map(nm).join(', ')}`}</small></td><td className="num">{p.max_companies ?? 'Any'}</td><td className="num">{p.max_users ?? 'Any'}</td><td className="num">{p.trial_days}</td><td className="num">{p.customers}</td>
        <td className="row-act">{admin && <button className="btn t" onClick={e => { e.stopPropagation(); open(p); }}>Edit</button>}</td></tr>)}</tbody></table></div></div>
    <div className="cd"><h2 data-sn="3">Subscriptions</h2><div className="tw"><table className="rp"><thead><tr><th>Customer</th><th>Plan</th><th>Kind</th><th>From</th><th>To</th><th>Status</th></tr></thead><tbody>
      {subs.map(c => <tr key={c.id} className="click" tabIndex={0} onClick={() => go('CNS2', c.id)}><td><b>{c.name}</b></td><td>{c.plan_name}</td><td>{c.sub_kind}</td><td>{ddmmyyyy(c.starts_on)}</td><td>{ddmmyyyy(c.ends_on) || 'No end'}</td><td><Pill s={c.status} /></td></tr>)}
      {!subs.length && <tr><td colSpan={6} className="empty">No subscriptions yet.</td></tr>}</tbody></table></div></div>
  </>;
}

/* ---------- CNS6 Trials ---------- */
function CnsTrials({ toast, go, me }: C) {
  const { data, err, reload } = useLoad<any>('/api/console/trials'); const plans = usePlans(); const [conv, setConv] = useState<Record<string, string>>({}); const [msg, setMsg] = useState('');
  const [f, setF] = useState(''); const admin = me.role === 'admin';
  const act = async (id: string, body: any, ok: (r: any) => string) => { setMsg(''); try { const r = await send('POST', `/api/console/customers/${id}/trial`, body); toast(ok(r)); reload(); } catch (e: any) { setMsg(e.message); } };
  if (err) return <div className="cd empty">{err}</div>;
  const rows = (data?.rows || []).filter((r: any) => !f || r.state === f);
  const P: Record<string, string> = { running: 'ok', ending: 'warn', ended: 'bad', converted: 'info' };
  return <>
    <div className="ph"><div><h1>Trials</h1><p>Free trials run until their end date; after it the books stay readable but cannot be changed until you extend the trial or convert it to a subscription.</p></div>
      <div className="tools"><select className="in" aria-label="Show" value={f} onChange={e => setF(e.target.value)}><option value="">All trials</option><option value="running">Running</option><option value="ending">Ending in 3 days</option><option value="ended">Ended</option><option value="converted">Converted</option></select>
        {admin && <button className="btn p" onClick={() => go('CNS2', 'new')}>New Trial</button>}</div></div>
    {msg && <div className="cd"><ul className="errs"><li>{msg}</li></ul></div>}
    <div className="cd"><h2 data-sn="1">Trials <span className="pill info">{rows.length}</span></h2><div className="tw"><table className="rp"><thead><tr><th>Customer</th><th>Plan</th><th>Started</th><th>Ends</th><th>State</th><th className="num">Entries made</th><th>Last used</th><th></th></tr></thead><tbody>
      {rows.map((r: any) => <tr key={r.id}><td><a href={`#/console/CNS2:${r.id}`}><b>{r.name}</b></a><small>{[r.contact_name, r.contact_email, r.contact_phone].filter(Boolean).join(' · ')}</small></td><td>{r.plan_name}</td><td>{ddmmyyyy(r.starts_on)}</td><td>{ddmmyyyy(r.ends_on)}<small>{r.state !== 'converted' ? left(r.days_left) : ''}</small></td>
        <td><span className={'pill ' + P[r.state]}>{r.state[0].toUpperCase() + r.state.slice(1)}</span></td><td className="num">{r.vouchers}</td><td>{ago(r.last_seen)}</td>
        <td className="row-act">{admin && r.state !== 'converted' && <>
          <button className="btn t" onClick={() => act(r.id, { action: 'extend', days: 7 }, x => `${r.name}: trial until ${ddmmyyyy(x.ends_on)}`)}>+7 Days</button>
          <button className="btn t" onClick={() => act(r.id, { action: 'extend', days: 14 }, x => `${r.name}: trial until ${ddmmyyyy(x.ends_on)}`)}>+14 Days</button>
          <select className="in cns-set" aria-label={`Plan to convert ${r.name} to`} value={conv[r.id] || r.plan_code} onChange={e => setConv({ ...conv, [r.id]: e.target.value })}>{plans.filter(p => p.active).map(p => <option key={p.code} value={p.code}>{p.name}</option>)}</select>
          <button className="btn t" onClick={() => act(r.id, { action: 'convert', plan_code: conv[r.id] || r.plan_code }, () => `${r.name} is now a paying customer`)}>Convert</button>
          {r.state !== 'ended' && <button className="btn t" onClick={() => act(r.id, { action: 'end' }, () => `${r.name}: trial ended, books read-only`)}>End</button>}</>}</td></tr>)}
      {data && !rows.length && <tr><td colSpan={8} className="empty">No trials{f ? ' in this state' : ''}. Start one from New Trial.</td></tr>}</tbody></table></div></div>
  </>;
}

/* ---------- CNS7 Demos ---------- */
function CnsDemos({ toast, me }: C) {
  const { data, err, reload } = useLoad<any>('/api/console/demos'); const plans = usePlans(); const admin = me.role === 'admin';
  const [f, setF] = useState({ prospect: '', email: '', phone: '', days: '7', source_company: '', plan_code: 'ENTERPRISE' }); const [msg, setMsg] = useState(''); const [made, setMade] = useState<any>(null); const [busy, setBusy] = useState('');
  const run = async (key: string, fn: () => Promise<any>, ok: (r: any) => string) => { setMsg(''); setBusy(key); try { const r = await fn(); toast(ok(r)); reload(); return r; } catch (e: any) { setMsg(e.message); } finally { setBusy(''); } };
  if (err) return <div className="cd empty">{err}</div>; if (!data) return null;
  const sources = data.sources.filter((s: any) => s.is_demo_source); const src = f.source_company || sources[0]?.id || '';
  return <>
    <div className="ph"><div><h1>Demos</h1><p>A demo is a full copy of a ready company (with its entries) in its own account, with a sign-in for the prospect and an end date. Reset puts the copy back as it was; the company it was copied from is never touched.</p></div></div>
    {msg && <div className="cd"><ul className="errs"><li>{msg}</li></ul></div>}
    {made && <div className="cd"><h2 data-sn="1">Demo ready</h2><p className="cd-pad">Sign-in <b>{made.email}</b>{made.temp_password && <> password <code className="cns-pw">{made.temp_password}</code></>} · until {ddmmyyyy(made.expires_on)} · {made.rows} rows copied.</p><div className="foot"><span className="r" /><button className="btn" onClick={() => setMade(null)}>Done</button></div></div>}
    {admin && <div className="cd"><h2 data-sn="2">New demo</h2>{sources.length ? <><div className="fg">
      <label className="fld"><span>For (prospect) <i>*</i></span><input className="in" value={f.prospect} onChange={e => setF({ ...f, prospect: e.target.value })} /></label>
      <label className="fld"><span>Their email (sign-in) <i>*</i></span><input className="in" type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></label>
      <label className="fld"><span>Phone</span><input className="in" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></label>
      <label className="fld"><span>Days</span><input className="in" inputMode="numeric" value={f.days} onChange={e => setF({ ...f, days: e.target.value })} /></label>
      <label className="fld"><span>Copy of</span><select className="in" value={src} onChange={e => setF({ ...f, source_company: e.target.value })}>{sources.map((s: any) => <option key={s.id} value={s.id}>{s.name} ({s.vouchers} entries)</option>)}</select></label>
      <label className="fld"><span>Modules (plan)</span><select className="in" value={f.plan_code} onChange={e => setF({ ...f, plan_code: e.target.value })}>{plans.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}</select></label></div>
      <div className="foot"><span className="r" /><button className="btn p" disabled={!!busy || !f.prospect.trim() || !f.email.trim()} onClick={() => run('new', () => send('POST', '/api/console/demos', { ...f, source_company: src, days: +f.days }), r => `Demo for ${f.prospect} ready`).then(r => { if (r) { setMade(r); setF({ ...f, prospect: '', email: '', phone: '' }); } })}>{busy === 'new' ? 'Copying…' : 'Make Demo'}</button></div></>
      : <p className="cd-pad note">First choose which company demos are copied from, in Demo companies below.</p>}</div>}
    <div className="cd"><h2 data-sn="3">Demos <span className="pill info">{data.rows.length}</span></h2><div className="tw"><table className="rp"><thead><tr><th>For</th><th>Sign-in</th><th>Copy of</th><th>Ends</th><th className="num">Resets</th><th>Last used</th><th></th></tr></thead><tbody>
      {data.rows.map((d: any) => <tr key={d.id}><td><a href={`#/console/CNS2:${d.tenant_id}`}><b>{d.prospect}</b></a><small>{d.companies}</small></td><td>{d.email}</td><td>{d.source_name || 'gone'}</td>
        <td>{ddmmyyyy(d.expires_on)}<small>{left(d.days_left)}</small></td><td className="num">{d.resets}</td><td>{ago(d.last_seen)}</td>
        <td className="row-act">{admin && <><button className="btn t" disabled={!!busy} onClick={() => run(d.id, () => send('POST', `/api/console/demos/${d.id}/reset`, {}), r => `${d.prospect}: demo reset (${r.rows} rows)`)}>{busy === d.id ? 'Resetting…' : 'Reset'}</button>
          <button className="btn t" onClick={() => run('x', () => send('POST', `/api/console/demos/${d.id}/extend`, { days: 7 }), r => `${d.prospect}: until ${ddmmyyyy(r.expires_on)}`)}>+7 Days</button>
          {d.days_left >= 0 && <button className="btn t" onClick={() => run('x', () => send('POST', `/api/console/demos/${d.id}/end`, {}), () => `${d.prospect}: demo ended`)}>End</button>}
          <button className="btn t" onClick={() => confirm(`Remove the demo for ${d.prospect} and everything in it?`) && run('x', () => send('DELETE', `/api/console/demos/${d.id}`), () => `Demo for ${d.prospect} removed`)}>Remove</button></>}</td></tr>)}
      {!data.rows.length && <tr><td colSpan={7} className="empty">No demos yet.</td></tr>}</tbody></table></div></div>
    <div className="cd"><h2 data-sn="4">Demo companies</h2><p className="cd-pad note">Companies that demos can be copied from. Keep one with good sample entries (for example "Sharma Traders (restored)").</p><div className="tw"><table className="rp"><thead><tr><th>Company</th><th>Customer</th><th className="num">Entries</th><th></th></tr></thead><tbody>
      {data.sources.slice(0, 30).map((s: any) => <tr key={s.id}><td><b>{s.name}</b></td><td>{s.customer}</td><td className="num">{s.vouchers}</td>
        <td className="row-act">{admin && (s.is_demo_source ? <button className="btn t" onClick={() => run('x', () => send('POST', '/api/console/demo-sources', { company_id: s.id, on: false }), () => `${s.name} is no longer a demo company`)}>Stop Using</button>
          : <button className="btn t" onClick={() => run('x', () => send('POST', '/api/console/demo-sources', { company_id: s.id, on: true }), () => `${s.name} can now be copied for demos`)}>Use for Demos</button>)}</td></tr>)}</tbody></table></div></div>
  </>;
}

/* ---------- CNS8 Console Log ---------- */
function CnsLog({}: C) {
  const [a, setA] = useState(''); const { data, err } = useLoad<any[]>('/api/console/log' + (a ? '?action=' + a : ''));
  if (err) return <div className="cd empty">{err}</div>;
  return <>
    <div className="ph"><div><h1>Console Log</h1><p>Every change made in the Console: who, when, to which customer or company.</p></div>
      <div className="tools"><select className="in" aria-label="Kind" value={a} onChange={e => setA(e.target.value)}><option value="">Everything</option>{['customer', 'subscription', 'trial', 'company', 'user', 'modules', 'plan', 'demo'].map(x => <option key={x} value={x}>{x[0].toUpperCase() + x.slice(1)}</option>)}</select></div></div>
    <div className="cd"><h2 data-sn="1">Changes</h2><div className="tw"><table className="rp"><thead><tr><th>When</th><th>By</th><th>What</th><th>Customer</th><th>Company</th><th>Details</th></tr></thead><tbody>
      {(data || []).map(l => <tr key={l.id}><td>{ddIst(l.at)} {new Date(l.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })}</td><td>{l.admin_email}</td><td>{label(l.action)}</td>
        <td>{l.tenant_id ? <a href={`#/console/CNS2:${l.tenant_id}`}>{l.customer}</a> : ''}</td><td>{l.company}</td><td><small>{detail(l.detail)}</small></td></tr>)}
      {data && !data.length && <tr><td colSpan={6} className="empty">Nothing yet.</td></tr>}</tbody></table></div></div>
  </>;
}
export { Fragment };
