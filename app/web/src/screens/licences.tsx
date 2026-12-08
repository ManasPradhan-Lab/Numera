// LIC-01..08 Licences and renewals (Compliance menu): LID1 dashboard, LIR1 licence register, LRN1 renewals, LIO1 conditions
// and returns, LIS1 inspections and notices, LIF1 licence fees, LIT1 licence types and settings.
// One screen key 'licences'; each menu code is a tab. Rows open with Enter as well as a click (keyboard-first).
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv, ExportMenu } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TITLES: Record<string, string> = { LID1: 'Licence Dashboard', LIR1: 'Licence Register', LRN1: 'Renewals', LIO1: 'Conditions and Returns', LIS1: 'Inspections and Notices', LIF1: 'Licence Fees', LIT1: 'Licence Settings' };
const STATE: Record<string, [string, string]> = { valid: ['Valid', 'ok'], renew_now: ['Renew Now', 'info'], expiring: ['Expiring', 'warn'], expired: ['Expired', 'bad'], applied: ['Renewal Applied', 'ok'], deemed: ['Applied in Time', 'warn'],
  lifetime: ['No Expiry', 'ok'], pending: ['Application Pending', 'info'], closed: ['Closed', 'mute'], open: ['Open', 'info'], approved: ['Approved', 'ok'], rejected: ['Rejected', 'bad'], cancelled: ['Cancelled', 'mute'],
  replied: ['Replied', 'ok'], overdue: ['Overdue', 'bad'], due_soon: ['Due Within 7 Days', 'warn'], upcoming: ['Upcoming', 'info'], done: ['Done', 'ok'], done_late: ['Done Late', 'warn'], surrendered: ['Surrendered', 'mute'], active: ['Active', 'ok'] };
const FREQ: Record<string, string> = { once: 'Once', monthly: 'Monthly', quarterly: 'Quarterly', half_yearly: 'Half-yearly', annual: 'Yearly' };
const RULE_HINT: Record<string, string> = { once: 'Date (yyyy-mm-dd)', monthly: 'Day of the next month, e.g. 15', quarterly: 'Day of the month after the quarter, e.g. 15', half_yearly: 'MM-DD, e.g. 06-01,12-01', annual: 'MM-DD, e.g. 09-30' };
const FKIND: Record<string, string> = { licence: 'Licence copy', application: 'Application', challan: 'Fee challan / receipt', certificate: 'Certificate / test report', inspection: 'Inspection report', report: 'Return filed', other: 'Other' };
const IKIND: Record<string, string> = { inspection: 'Inspection', notice: 'Notice', direction: 'Direction', show_cause: 'Show-cause Notice', closure: 'Closure Order' };
const RKIND: Record<string, string> = { renewal: 'Renewal', amendment: 'Amendment', new: 'First Application' };
const Pill = ({ s }: { s: string }) => { const [n, k] = STATE[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Head = ({ title, text, children }: { title: string; text: string; children?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div><div className="tools rp-bar">{children}</div></div>;
const rs = (n: number | null | undefined) => n == null ? '' : '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const today = () => new Date().toLocaleDateString('en-CA');
const plus = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const b64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error('The file could not be read')); r.readAsDataURL(f); });
const days = (n: number | null) => n == null ? '' : n < 0 ? `${-n} days ago` : n === 0 ? 'today' : `in ${n} days`;
/** A clickable row that also opens with Enter. */
const row = (fn: () => void, on = false) => ({ className: on ? 'on click' : 'click', tabIndex: 0, onClick: fn, onKeyDown: (e: any) => { if (e.key === 'Enter') { e.preventDefault(); fn(); } } });
const pick = (k: string) => { try { return sessionStorage.getItem('lic.' + k) || ''; } catch { return ''; } };
const keep = (k: string, v: string) => { try { sessionStorage.setItem('lic.' + k, v); } catch { /* private mode */ } };
const useSettings = () => useLoad<any>('/api/lic/settings').data;
const Users = ({ L, none }: { L: any; none: string }) => <><option value="">{none}</option>{(L?.users ?? []).map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</>;
const Money = ({ L }: { L: any }) => <><option value="">— Choose —</option>{(L?.money ?? []).map((m: any) => <option key={m.id} value={m.id}>{m.name}</option>)}</>;
const In = ({ label, v, set, wide, ...p }: any) => <label className={'fld' + (wide ? ' wide' : '')}><span>{label}</span><input className="in" value={v ?? ''} onChange={e => set(e.target.value)} {...p} /></label>;
const Dt = ({ label, v, set }: any) => <label className="fld"><span>{label}</span><DateInput className="in" value={v || ''} onChange={e => set(e.target.value)} /></label>;

export function LicenceScreens(c: Ctx) {
  const t = c.tab && TITLES[c.tab] ? c.tab : 'LID1';
  return <div><div className="path">Compliance › Licences and Renewals › <b>{TITLES[t]}</b></div>
    {t === 'LID1' && <LicDashboard {...c} />}{t === 'LIR1' && <LicRegister {...c} />}{t === 'LRN1' && <LicRenewals {...c} />}{t === 'LIO1' && <LicReturns {...c} />}
    {t === 'LIS1' && <LicInspections {...c} />}{t === 'LIF1' && <LicFees {...c} />}{t === 'LIT1' && <LicSetup {...c} />}</div>;
}

// ---------- LID1 ----------
function LicDashboard({ go }: Ctx) {
  const { data: d, err } = useLoad<any>('/api/lic/dashboard');
  if (err) return <p className="empty">{err}</p>;
  if (!d) return <p className="empty">Loading…</p>;
  const s = (k: string) => d.states[k] ?? 0;
  const open = (code: string, k?: string, v?: string) => { if (k) keep(k, v ?? ''); go(code); };
  const tiles: [string, any, string, string?, string?][] = [['Licences', d.total, 'LIR1'], ['Valid', s('valid') + s('lifetime'), 'LIR1', '', 'valid'], ['Renew Now', s('renew_now'), 'LRN1'], ['Expiring in 30 Days', s('expiring'), 'LRN1', s('expiring') ? 'neg-t' : ''],
    ['Expired', s('expired'), 'LIR1', s('expired') ? 'neg-t' : '', 'expired'], ['Renewals Applied', s('applied') + s('deemed'), 'LRN1'], ['Returns Overdue', d.returns.overdue, 'LIO1', d.returns.overdue ? 'neg-t' : ''],
    ['Notices Open', d.inspections.open, 'LIS1', d.inspections.overdue ? 'neg-t' : ''], [`Fees FY ${d.fees.fy}`, rs(d.fees.this_year + d.fees.penalties_this_year), 'LIF1']];
  return <>
    <Head title="Licence Dashboard" text="Every licence, consent and registration at a glance: what is valid, what to renew now, what has expired, returns due under licences, notices from authorities, and a compliance score for each site." />
    <section className="kp">{tiles.map(([l, v, code, cls, st]) => <div key={l} {...row(() => open(code, st ? 'state' : undefined, st))} role="button"><small>{l}</small><b className={cls}>{v}</b></div>)}</section>
    <div className="ent lic"><div className="col view"><div className="cd"><h2 data-sn="1">Needs Attention</h2><div className="tw"><table className="rp"><thead><tr><th>Licence</th><th>Site</th><th>Valid To</th><th>Status</th></tr></thead>
      <tbody>{d.attention.length ? d.attention.map((l: any) => <tr key={l.id} {...row(() => open('LIR1', 'lic', l.id))}><td>{l.title}<small>{l.type_name}{l.number ? ' · ' + l.number : ''}</small></td><td>{l.site ?? ''}</td>
        <td>{ddmmyyyy(l.valid_to)}<small>{days(l.days)}</small></td><td><Pill s={l.state} />{l.renewal_no && <small>{l.renewal_no}</small>}</td></tr>)
        : <tr><td colSpan={4} className="empty">Nothing needs attention. Every licence is in order.</td></tr>}</tbody></table></div>
      <p className="note cd-pad">To renew within 30 days: {d.expiring.d30} · 60 days: {d.expiring.d60} · 90 days: {d.expiring.d90}</p></div>
      <div className="cd"><h2 data-sn="2">Returns and Conditions Due (60 Days)</h2><div className="tw"><table className="rp"><thead><tr><th>Due</th><th>Return</th><th>Licence</th></tr></thead>
        <tbody>{d.returns.next.length ? d.returns.next.map((r: any) => <tr key={r.id + r.due} {...row(() => go('LIO1'))}><td>{ddmmyyyy(r.due)}</td><td>{r.title}{r.form && <small>{r.form}</small>}</td><td>{r.licence}</td></tr>)
          : <tr><td colSpan={3} className="empty">Nothing due in the next 60 days.</td></tr>}</tbody></table></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="3">Compliance Score by Site</h2><div className="tw"><table className="rp"><thead><tr><th>Site</th><th className="num">Licences</th><th className="num">In Order</th><th className="num">Expired</th><th className="num">Score</th></tr></thead>
        <tbody>{d.sites.length ? d.sites.map((s: any) => <tr key={s.site}><td>{s.site}</td><td className="num">{s.licences}</td><td className="num">{s.ok}</td><td className={'num' + (s.expired ? ' neg-t' : '')}>{s.expired}</td>
          <td className="num"><b className={s.score != null && s.score < 80 ? 'neg-t' : ''}>{s.score ?? '—'}</b></td></tr>) : <tr><td colSpan={5} className="empty">No licences yet.</td></tr>}</tbody></table></div>
        <p className="note cd-pad">Score: each licence in order counts 1; each return due in the last year counts 1 if filed on time, half if late.</p></div>
        <div className="cd"><h2 data-sn="4">By Kind and Authority</h2><div className="tw"><table className="rp"><tbody>
          {Object.entries(d.by_category).map(([k, n]) => <tr key={k}><td>{k}</td><td className="num">{n as number}</td></tr>)}
          {d.by_authority.map(([k, n]: any) => <tr key={'a' + k}><td><small>{k}</small></td><td className="num">{n}</td></tr>)}
          {!d.total && <tr><td className="empty">No licences yet.</td></tr>}</tbody></table></div></div></div></div>
  </>;
}

// ---------- LIR1 ----------
const blank = () => ({ type_code: '', title: '', number: '', authority: '', site: '', branch_id: '', issued_on: '', valid_from: '', valid_to: '', no_expiry: false, lead_days: '', owner_id: '', backup_id: '', capacity: '', conditions: '', portal: '', status: 'active', note: '' });
function LicRegister({ toast, go }: Ctx) {
  const [q, setQ] = useState(''); const [state, setState] = useState(pick('state')); const [all, setAll] = useState(false); const [imp, setImp] = useState<string | null>(null);
  const { data: ls, reload } = useLoad<any[]>('/api/lic/licences' + (all ? '?all=1' : '')); const { data: T } = useLoad<any>('/api/lic/types'); const L = useSettings();
  const [f, setF] = useState<any>(null); const [sel, setSel] = useState<string | null>(pick('lic') || null); const [msg, setMsg] = useState(''); const [sub, setSub] = useState('T1');
  const { data: one, reload: r1 } = useLoad<any>(sel ? '/api/lic/licences/' + sel : null);
  const [up, setUp] = useState<any>({ kind: 'licence' }); const [cl, setCl] = useState<any>(null);
  useEffect(() => { keep('lic', ''); keep('state', ''); }, []);
  const run = async (fn: () => Promise<any>, m: string | ((r: any) => string), close = true) => { setMsg(''); try { const r = await fn(); toast(typeof m === 'function' ? m(r) : m); if (close) setF(null); reload(); r1(); return r; } catch (e: any) { setMsg(e.message); } };
  const rows = (ls ?? []).filter(l => (!state || l.state === state) && (!q || `${l.title} ${l.number ?? ''} ${l.site ?? ''} ${l.authority ?? ''} ${l.type_name}`.toLowerCase().includes(q.toLowerCase())));
  const exp = () => csv('Licence register', [['Licence', 'Kind', 'Number', 'Authority', 'Site', 'Issued', 'Valid From', 'Valid To', 'Status', 'Owner', 'Back-up', 'Capacity', 'Portal'],
    ...rows.map(l => [l.title, l.type_name, l.number, l.authority, l.site, l.issued_on, l.valid_from, l.valid_to, l.state_name, l.owner, l.backup, l.capacity, l.portal])]);
  const type = (code: string) => (T?.types ?? []).find((t: any) => t.code === code);
  const setType = (code: string) => { const t = type(code); setF({ ...f, type_code: code, authority: f.authority || t?.authority || '', lead_days: t ? String(t.lead_days) : '', no_expiry: t ? !t.validity_months : false }); };
  const edit = (l: any) => { setMsg(''); setSel(null); setF({ ...blank(), ...Object.fromEntries(Object.entries(l).map(([k, v]) => [k, v ?? ''])), lead_days: String(l.lead_days), no_expiry: !l.valid_to && l.status !== 'applied' }); };
  const save = () => run(async () => { const b = { ...f, lead_days: f.lead_days === '' ? null : f.lead_days }; if (f.file) { b.file = await b64(f.file); b.file_name = f.file.name; } delete b.id;
    return f.id ? send('PUT', '/api/lic/licences/' + f.id, b) : send('POST', '/api/lic/licences', b); }, f.id ? 'Licence saved' : 'Licence added');
  const upload = (file: File) => run(async () => send('POST', `/api/lic/licences/${one.id}/files`, { ...up, file: await b64(file), name: file.name }), 'File kept', false);
  const doImport = () => run(() => send('POST', '/api/lic/licences/import', { rows: (imp ?? '').split('\n').map(x => x.trim()).filter(Boolean).map(x => x.split('\t')) }), (r: any) => { setImp(null); return `${r.added} licences added`; });
  const t = f ? type(f.type_code) : null;
  return <>
    <Head title="Licence Register" text="Every licence, consent, registration and certificate the business holds, by site, with its number, authority, validity, owner and back-up. Click one for its files, returns, renewals and history.">
      <ExportMenu run={exp} disabled={!ls} /><button className="btn" onClick={() => setImp(imp == null ? '' : null)}>Import from Excel</button>
      <button className="btn p" onClick={() => { setMsg(''); setSel(null); setF(blank()); }}>New Licence</button></Head>
    {imp != null && <div className="cd"><h2 data-sn="4">Import from Excel</h2><p className="note cd-pad">Copy rows from Excel and paste below, one licence per row, columns: kind (code like FACTORY, CTO, FSSAI_STATE, FIRE, TRADE, or the name), title, number, authority, site, issued on, valid from, valid to, owner e-mail. Dates as dd-mm-yyyy. Nothing is saved if one row is wrong.</p>
      <div className="fg"><label className="fld wide"><span>Rows</span><textarea className="in" rows={6} value={imp} onChange={e => setImp(e.target.value)} /></label></div>
      <div className="foot"><span className="r"></span><button className="btn" onClick={() => setImp(null)}>Cancel</button><button className="btn p" onClick={doImport} disabled={!imp.trim()}>Import</button></div></div>}
    <div className="fg"><label className="fld"><span>Search</span><input className="in" value={q} onChange={e => setQ(e.target.value)} placeholder="Licence, number, site, authority" /></label>
      <label className="fld"><span>Status</span><select className="in" value={state} onChange={e => setState(e.target.value)}><option value="">All</option>{['valid', 'renew_now', 'expiring', 'expired', 'applied', 'deemed', 'lifetime', 'pending'].map(k => <option key={k} value={k}>{STATE[k][0]}</option>)}</select></label>
      <label className="chkl"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} />Show surrendered and cancelled</label></div>
    <Err msg={!f && !sel ? msg : ''} />
    <div className={'ent' + (f || (sel && one) ? ' lic' : ' solo')}><div className="col view"><div className="cd"><h2 data-sn="1">Licences</h2><div className="tw"><table className="rp"><thead><tr><th>Licence</th><th>Site</th><th>Authority</th><th>Valid To</th><th>Status</th><th>Owner</th></tr></thead>
      <tbody>{rows.length ? rows.map(l => <tr key={l.id} {...row(() => { setF(null); setMsg(''); setSel(l.id); setSub('T1'); }, sel === l.id)}>
        <td>{l.title}<small>{l.type_name}{l.number ? ' · ' + l.number : ''}</small></td><td>{l.site ?? ''}</td><td><small>{l.authority ?? ''}</small></td>
        <td>{l.valid_to ? ddmmyyyy(l.valid_to) : '—'}<small>{days(l.days)}</small></td><td><Pill s={l.state} /></td><td>{l.owner ?? ''}</td></tr>)
        : <tr><td colSpan={6} className="empty">{ls ? 'No licences yet. Add one, or import your list from Excel.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? f.title : 'New Licence'}</h2><Err msg={msg} /><div className="fg">
        <label className="fld"><span>Kind of Licence <i>*</i></span><select className="in" autoFocus value={f.type_code} disabled={!!f.id} onChange={e => setType(e.target.value)}><option value="">— Choose —</option>
          {Object.entries(T?.categories ?? {}).map(([ck, cn]) => <optgroup key={ck} label={cn as string}>{(T?.types ?? []).filter((x: any) => x.category === ck).map((x: any) => <option key={x.code} value={x.code}>{x.name}</option>)}</optgroup>)}</select></label>
        <In label="Title (blank = kind and site)" v={f.title} set={(v: string) => setF({ ...f, title: v })} />
        <In label="Licence / Registration No." v={f.number} set={(v: string) => setF({ ...f, number: v })} className="in mono" />
        <In label="Issuing Authority" v={f.authority} set={(v: string) => setF({ ...f, authority: v })} />
        <In label="Site / Plant / Branch" v={f.site} set={(v: string) => setF({ ...f, site: v })} />
        <label className="fld"><span>Branch</span><select className="in" value={f.branch_id} onChange={e => setF({ ...f, branch_id: e.target.value })}><option value="">—</option>{(L?.branches ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        {!f.id && <label className="fld"><span>Stage</span><select className="in" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}><option value="active">Granted (in force)</option><option value="applied">Applied for, not yet granted</option></select></label>}
        <Dt label="Issued On" v={f.issued_on} set={(v: string) => setF({ ...f, issued_on: v })} />
        <Dt label="Valid From" v={f.valid_from} set={(v: string) => setF({ ...f, valid_from: v })} />
        {!f.no_expiry && <Dt label={`Valid To${t?.validity_months ? ` (blank = ${t.validity_months} months)` : ''}`} v={f.valid_to} set={(v: string) => setF({ ...f, valid_to: v })} />}
        <label className="chkl"><input type="checkbox" checked={!!f.no_expiry} onChange={e => setF({ ...f, no_expiry: e.target.checked, valid_to: '' })} />No expiry</label>
        <In label="Start Renewal (Days Before Expiry)" v={f.lead_days} set={(v: string) => setF({ ...f, lead_days: v })} />
        <label className="fld"><span>Owner</span><select className="in" value={f.owner_id} onChange={e => setF({ ...f, owner_id: e.target.value })}><Users L={L} none="—" /></select></label>
        <label className="fld"><span>Back-up Owner</span><select className="in" value={f.backup_id} onChange={e => setF({ ...f, backup_id: e.target.value })}><Users L={L} none="—" /></select></label>
        <In label="Applied On Portal" v={f.portal} set={(v: string) => setF({ ...f, portal: v })} placeholder="Nivesh Mitra, FoSCoS, OCMMS, DGFT…" />
        <In wide label="Licensed Capacity / Limits" v={f.capacity} set={(v: string) => setF({ ...f, capacity: v })} placeholder="Workers, HP / kW, products, tonnes a year" />
        <label className="fld wide"><span>Conditions</span><textarea className="in" rows={3} value={f.conditions} onChange={e => setF({ ...f, conditions: e.target.value })} /></label>
        <In wide label="Note" v={f.note} set={(v: string) => setF({ ...f, note: v })} />
        {!f.id && <label className="fld wide"><span>Licence Copy (PDF or picture, optional)</span><input type="file" className="in" onChange={e => setF({ ...f, file: e.target.files?.[0] })} /></label>}</div>
        {t && !f.id && (t.returns.length > 0 || t.docs.length > 0) && <p className="note cd-pad">{t.law}. {t.returns.length ? `Returns added with it: ${t.returns.map((r: any) => r.title).join(', ')}.` : ''}</p>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Cancel</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
      {!f && sel && one && <div className="col view"><div className="cd"><h2 data-sn="3">{one.title}</h2><Err msg={msg} />
        <div className="tabs">{[['T1', 'Details'], ['T2', `Files (${one.files.length})`], ['T3', `Returns (${one.obligations.length})`], ['T4', 'Renewals and History']].map(([k, n]) => <button key={k} data-sn={k} className={sub === k ? 'on' : ''} onClick={() => setSub(k)}>{n}</button>)}</div>
        {sub === 'T1' && <><div className="tw"><table className="rp"><tbody>
          <tr><td>Kind</td><td>{one.type_name}<small>{one.type?.law}</small></td></tr><tr><td>Number</td><td className="mono">{one.number ?? '—'}</td></tr><tr><td>Authority</td><td>{one.authority ?? '—'}</td></tr>
          <tr><td>Site</td><td>{one.site ?? ''}{one.branch ? ` (${one.branch})` : ''}</td></tr><tr><td>Validity</td><td>{ddmmyyyy(one.valid_from)} to {one.valid_to ? ddmmyyyy(one.valid_to) : 'no expiry'} <Pill s={one.state} /> <small>{days(one.days)}</small></td></tr>
          <tr><td>Renew From</td><td>{one.valid_to ? `${one.lead_days} days before expiry (${ddmmyyyy(plus(one.valid_to, -one.lead_days))})` : '—'}</td></tr>
          <tr><td>Owner</td><td>{one.owner ?? '—'}{one.backup ? ` · back-up ${one.backup}` : ''}</td></tr>{one.capacity && <tr><td>Capacity</td><td>{one.capacity}</td></tr>}
          {one.conditions && <tr><td>Conditions</td><td className="wr">{one.conditions}</td></tr>}{one.portal && <tr><td>Portal</td><td>{one.portal}</td></tr>}{one.note && <tr><td>Note</td><td className="wr">{one.note}</td></tr>}
          {one.type?.docs?.length > 0 && <tr><td>Renewal Needs</td><td><small>{one.type.docs.join(' · ')}</small></td></tr>}</tbody></table></div>
          {cl && <div className="fg"><label className="fld"><span>Close As</span><select className="in" value={cl.status} onChange={e => setCl({ ...cl, status: e.target.value })}><option value="surrendered">Surrendered</option><option value="cancelled">Cancelled by authority</option></select></label>
            <Dt label="On" v={cl.on} set={(v: string) => setCl({ ...cl, on: v })} /><In wide label="Reason" v={cl.reason} set={(v: string) => setCl({ ...cl, reason: v })} /></div>}
          <div className="foot">{['closed'].includes(one.state) ? <span className="r">Closed {ddmmyyyy(one.closed_on)}</span> : <>
            {cl ? <><span className="r"></span><button className="btn" onClick={() => setCl(null)}>Back</button><button className="btn p" onClick={() => run(() => send('POST', `/api/lic/licences/${one.id}/close`, cl), 'Licence closed').then(() => setCl(null))}>Close Licence</button></>
              : <><button className="btn" onClick={() => setCl({ status: 'surrendered', on: today(), reason: '' })}>Surrender / Cancel</button><button className="btn" onClick={() => run(() => send('DELETE', '/api/lic/licences/' + one.id), 'Licence removed').then(() => setSel(null))}>Delete</button><span className="r"></span>
                <button className="btn" onClick={() => edit(one)}>Edit</button>
                {one.renewal_id ? <button className="btn p" onClick={() => { keep('ren', one.renewal_id); go('LRN1'); }}>Open {one.renewal_no}</button>
                  : <button className="btn p" onClick={() => run(() => send('POST', '/api/lic/renewals', { licence_id: one.id, kind: one.valid_to ? 'renewal' : one.status === 'applied' ? 'new' : 'amendment' }), (r: any) => { keep('ren', r.id); go('LRN1'); return `${r.number} started`; }, false)}>{one.valid_to ? 'Start Renewal' : 'Start Amendment'}</button>}</>}</>}</div></>}
        {sub === 'T2' && <><div className="tw"><table className="rp"><thead><tr><th>File</th><th>Kind</th><th>For</th><th>Added</th><th></th></tr></thead><tbody>
          {one.files.length ? one.files.map((x: any) => <tr key={x.id}><td><a href={'/api/lic/files/' + x.id} target="_blank" rel="noreferrer">{x.name}</a><small>{Math.ceil(x.size / 1024)} KB</small></td><td>{FKIND[x.kind]}</td><td>{x.renewal ?? ''}</td>
            <td>{ddmmyyyy(x.uploaded_on)}<small>{x.uploaded_by}</small></td><td className="row-act"><button className="btn t" onClick={() => run(() => send('DELETE', '/api/lic/files/' + x.id), 'File removed', false)}>Remove</button></td></tr>)
            : <tr><td colSpan={5} className="empty">No files yet. Keep the licence copy, applications, challans and certificates here.</td></tr>}</tbody></table></div>
          <div className="fg"><label className="fld"><span>Kind of File</span><select className="in" value={up.kind} onChange={e => setUp({ ...up, kind: e.target.value })}>{Object.entries(FKIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
            <label className="fld"><span>For Renewal</span><select className="in" value={up.renewal_id ?? ''} onChange={e => setUp({ ...up, renewal_id: e.target.value || undefined })}><option value="">—</option>{one.renewals.map((r: any) => <option key={r.id} value={r.id}>{r.number}</option>)}</select></label>
            <label className="fld wide"><span>Add a File (PDF, picture, Word or Excel, up to 5 MB)</span><input type="file" className="in" onChange={e => { const x = e.target.files?.[0]; if (x) upload(x); e.target.value = ''; }} /></label></div></>}
        {sub === 'T3' && <><div className="tw"><table className="rp"><thead><tr><th>Return or Condition</th><th>How Often</th><th>Next Due</th></tr></thead><tbody>
          {one.obligations.length ? one.obligations.map((o: any) => <tr key={o.id} {...row(() => go('LIO1'))}><td>{o.title}{o.form && <small>{o.form}</small>}</td><td>{FREQ[o.freq]}<small>{o.due_rule}</small></td><td>{o.active ? ddmmyyyy(o.next_due) : 'Switched off'}</td></tr>)
            : <tr><td colSpan={3} className="empty">No returns or conditions. Add them in Conditions and Returns (LIO1).</td></tr>}</tbody></table></div></>}
        {sub === 'T4' && <><div className="tw"><table className="rp"><thead><tr><th>Renewal</th><th>Status</th><th>Applied</th><th>New Expiry</th><th className="num">Fee</th></tr></thead><tbody>
          {one.renewals.length ? one.renewals.map((r: any) => <tr key={r.id} {...row(() => { keep('ren', r.id); go('LRN1'); })}><td className="mono">{r.number}<small>{RKIND[r.kind]}</small></td><td><Pill s={r.status} /></td><td>{ddmmyyyy(r.applied_on)}<small>{r.app_ref}</small></td><td>{ddmmyyyy(r.new_to)}</td>
            <td className="num">{rs(r.fee + r.late_fee)}<small>{r.voucher}</small></td></tr>) : <tr><td colSpan={5} className="empty">No renewals yet.</td></tr>}</tbody></table></div>
          <div className="tw"><table className="rp"><thead><tr><th>Earlier Period</th><th>Number</th></tr></thead><tbody>{one.periods.length ? one.periods.map((p: any, i: number) => <tr key={i}><td>{ddmmyyyy(p.valid_from)} to {ddmmyyyy(p.valid_to)}</td><td className="mono">{p.number}</td></tr>)
            : <tr><td colSpan={2} className="empty">No earlier periods.</td></tr>}</tbody></table></div>
          {one.reminders.length > 0 && <p className="note cd-pad">Reminders: {one.reminders.map((r: any) => `${r.at} ${r.step < 0 ? 'escalation' : r.step + ' days'} (${r.channel}${r.sent_to ? ' to ' + r.sent_to : ''}${r.error ? ', ' + r.error : ''})`).join('; ')}</p>}</>}
      </div></div>}</div>
  </>;
}

// ---------- LRN1 ----------
function LicRenewals({ toast }: Ctx) {
  const [st, setSt] = useState('open'); const { data: rs0, reload } = useLoad<any[]>('/api/lic/renewals' + (st ? '?status=' + st : '')); const { data: ls, reload: rl } = useLoad<any[]>('/api/lic/licences'); const L = useSettings();
  const [sel, setSel] = useState<string | null>(pick('ren') || null); const { data: one, reload: r1 } = useLoad<any>(sel ? '/api/lic/renewals/' + sel : null);
  const [f, setF] = useState<any>(null); const [ap, setAp] = useState<any>(null); const [msg, setMsg] = useState('');
  useEffect(() => { keep('ren', ''); }, []);
  useEffect(() => { if (one) { setF({ docs_done: one.docs_done ?? [], applied_on: one.applied_on ?? '', app_ref: one.app_ref ?? '', inspection_on: one.inspection_on ?? '', fee: one.fee ? String(one.fee) : '', late_fee: one.late_fee ? String(one.late_fee) : '', paid_on: one.paid_on ?? '', paid_from_ledger_id: one.paid_from_ledger_id ?? '', prepaid: !!one.prepaid, note: one.note ?? '' }); setAp(null); setMsg(''); } }, [one]);
  const run = async (fn: () => Promise<any>, m: string | ((r: any) => string)) => { setMsg(''); try { const r = await fn(); toast(typeof m === 'function' ? m(r) : m); reload(); r1(); rl(); return r; } catch (e: any) { setMsg(e.message); } };
  const due = (ls ?? []).filter(l => ['renew_now', 'expiring', 'expired'].includes(l.state) && !l.renewal_id);
  const open = one && ['open', 'applied'].includes(one.status);
  return <>
    <Head title="Renewals" text="Each renewal from documents to approval: tick off the documents the authority asks for, record when it was applied with the acknowledgement number, the inspection, the fee and late fee, and the new validity once approved. Post the fee to the books in one step.">
      <select className="in" value={st} onChange={e => setSt(e.target.value)} aria-label="Show"><option value="open">Open</option><option value="approved">Approved</option><option value="">All</option></select></Head>
    <Err msg={!one ? msg : ''} />
    {due.length > 0 && <div className="cd"><h2 data-sn="1">Due to Renew, Not Started</h2><div className="tw"><table className="rp"><thead><tr><th>Licence</th><th>Site</th><th>Valid To</th><th>Status</th><th></th></tr></thead>
      <tbody>{due.map(l => <tr key={l.id}><td>{l.title}<small>{l.type_name}{l.number ? ' · ' + l.number : ''}</small></td><td>{l.site ?? ''}</td><td>{ddmmyyyy(l.valid_to)}<small>{days(l.days)}</small></td><td><Pill s={l.state} /></td>
        <td className="row-act"><button className="btn t" onClick={() => run(() => send('POST', '/api/lic/renewals', { licence_id: l.id }), (r: any) => { setSel(r.id); return `${r.number} started`; })}>Start Renewal</button></td></tr>)}</tbody></table></div></div>}
    <div className={'ent' + (one ? ' lic' : ' solo')}><div className="col view"><div className="cd"><h2 data-sn="2">Renewals</h2><div className="tw"><table className="rp"><thead><tr><th>Number</th><th>Licence</th><th>Expires</th><th>Status</th><th>Applied</th><th className="num">Fee</th></tr></thead>
      <tbody>{rs0?.length ? rs0.map(r => <tr key={r.id} {...row(() => setSel(r.id), sel === r.id)}><td className="mono">{r.number}<small>{RKIND[r.kind]}</small></td><td>{r.title}<small>{r.site ?? ''}</small></td>
        <td>{ddmmyyyy(r.valid_to)}</td><td><Pill s={r.status} /></td><td>{ddmmyyyy(r.applied_on)}<small>{r.app_ref}</small></td><td className="num">{rs(r.fee + r.late_fee)}<small>{r.voucher ?? ''}</small></td></tr>)
        : <tr><td colSpan={6} className="empty">{rs0 ? 'No renewals here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {one && f && <div className="col view"><div className="cd"><h2 data-sn="3">{one.number} · {one.title}</h2><Err msg={msg} />
        <p className="note cd-pad">{RKIND[one.kind]} · <Pill s={one.status} /> · now valid to {ddmmyyyy(one.valid_to) || '—'}{one.approved_on ? ` · approved ${ddmmyyyy(one.approved_on)}, new validity ${ddmmyyyy(one.new_from)} to ${ddmmyyyy(one.new_to)}` : ''}</p>
        {one.docs_needed.length > 0 && <div className="fg"><div className="fld wide"><span>Documents Ready ({f.docs_done.length} of {one.docs_needed.length})</span><div>{one.docs_needed.map((d: string) => <label key={d} className="chkl"><input type="checkbox" disabled={!open} checked={f.docs_done.includes(d)}
          onChange={() => setF({ ...f, docs_done: f.docs_done.includes(d) ? f.docs_done.filter((x: string) => x !== d) : [...f.docs_done, d] })} /><span>{d}</span></label>)}</div></div></div>}
        <div className="fg"><Dt label="Applied On" v={f.applied_on} set={(v: string) => setF({ ...f, applied_on: v })} /><In label="Application / Ack No." v={f.app_ref} set={(v: string) => setF({ ...f, app_ref: v })} className="in mono" />
          <Dt label="Inspection On" v={f.inspection_on} set={(v: string) => setF({ ...f, inspection_on: v })} />
          <In label="Fee (₹)" v={f.fee} set={(v: string) => setF({ ...f, fee: v })} /><In label="Late Fee (₹)" v={f.late_fee} set={(v: string) => setF({ ...f, late_fee: v })} /><Dt label="Fee Paid On" v={f.paid_on} set={(v: string) => setF({ ...f, paid_on: v })} />
          <label className="fld"><span>Paid From</span><select className="in" value={f.paid_from_ledger_id} onChange={e => setF({ ...f, paid_from_ledger_id: e.target.value })}><Money L={L} /></select></label>
          <label className="chkl"><input type="checkbox" checked={f.prepaid} onChange={e => setF({ ...f, prepaid: e.target.checked })} />Fee covers more than a year: spread it (prepaid)</label>
          <In wide label="Note" v={f.note} set={(v: string) => setF({ ...f, note: v })} /></div>
        {ap && <div className="fg"><Dt label="Approved On" v={ap.approved_on} set={(v: string) => setAp({ ...ap, approved_on: v })} /><In label="New Licence No. (blank = same)" v={ap.new_number} set={(v: string) => setAp({ ...ap, new_number: v })} className="in mono" />
          {one.kind !== 'amendment' && <><Dt label="New Valid From (blank = day after expiry)" v={ap.new_from} set={(v: string) => setAp({ ...ap, new_from: v })} /><Dt label={`New Valid To${one.validity_months ? ` (blank = ${one.validity_months} months)` : ''}`} v={ap.new_to} set={(v: string) => setAp({ ...ap, new_to: v })} /></>}</div>}
        <div className="foot">{open && !ap && <><button className="btn" onClick={() => run(() => send('POST', `/api/lic/renewals/${one.id}/cancel`, {}), 'Renewal cancelled')}>Cancel Renewal</button>
          {one.applied_on && <button className="btn" onClick={() => run(() => send('POST', `/api/lic/renewals/${one.id}/reject`, {}), 'Marked rejected')}>Rejected</button>}</>}
          <span className="r"></span>
          {ap ? <><button className="btn" onClick={() => setAp(null)}>Back</button><button className="btn p" onClick={() => run(() => send('POST', `/api/lic/renewals/${one.id}/approve`, ap), (r: any) => `Approved${r.valid_to ? ', valid to ' + ddmmyyyy(r.valid_to) : ''}`)}>Save Approval</button></>
            : <>{one.status !== 'cancelled' && <button className="btn" onClick={() => run(() => send('PUT', '/api/lic/renewals/' + one.id, { ...f, paid_from_ledger_id: f.paid_from_ledger_id || null }), 'Saved')}>Save</button>}
              {(!one.voucher || one.voucher_status === 'cancelled') && one.status !== 'cancelled' && (+f.fee || +f.late_fee) > 0 && <button className="btn" onClick={() => run(async () => { await send('PUT', '/api/lic/renewals/' + one.id, { ...f, paid_from_ledger_id: f.paid_from_ledger_id || null }); return send('POST', `/api/lic/renewals/${one.id}/post`, {}); }, (r: any) => `Fee posted: ${r.number}${r.approval ? ' (waiting for approval)' : ''}`)}>Post Fee to Books</button>}
              {open && <button className="btn p" onClick={() => setAp({ approved_on: today(), new_number: '', new_from: '', new_to: '' })}>Approved</button>}</>}</div>
        {one.voucher && <p className="note cd-pad">Fee in the books: payment voucher {one.voucher}{one.prepaid ? `; ${rs(one.amortised)} of it moved to expense so far (Licence Fees, LIF1)` : ''}.</p>}
      </div></div>}</div>
  </>;
}

// ---------- LIO1 ----------
function LicReturns({ toast }: Ctx) {
  const [from, setFrom] = useState(plus(today(), -90)); const [to, setTo] = useState(plus(today(), 120)); const [hide, setHide] = useState(true);
  const { data: rs0, reload } = useLoad<any[]>(`/api/lic/returns?from=${from}&to=${to}`); const { data: ls } = useLoad<any[]>('/api/lic/licences');
  const [mk, setMk] = useState<any>(null); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { await fn(); toast(m); setMk(null); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const rows = (rs0 ?? []).filter(r => !hide || !r.done_on);
  const exp = () => rs0 && csv('Licence returns', [['Due', 'Return', 'Form', 'Licence', 'Site', 'Status', 'Done On', 'Reference'], ...rs0.map(r => [r.due, r.title, r.form, r.licence, r.site, STATE[r.status][0], r.done_on, r.ref])]);
  return <>
    <Head title="Conditions and Returns" text="Returns and conditions that come with each licence: Environmental Statement (Form V), hazardous waste Form 4, FSSAI annual return D-1, factory annual return, IEC annual update, EC compliance reports and your own. Mark each done with the date and acknowledgement. They also show in the Compliance Calendar (CAL1).">
      <label className="rp-d"><span>From</span><DateInput className="in" value={from} onChange={e => setFrom(e.target.value)} /></label><label className="rp-d"><span>To</span><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} /></label>
      <ExportMenu run={exp} disabled={!rs0} /><button className="btn p" onClick={() => { setMsg(''); setF({ licence_id: '', kind: 'return', title: '', form: '', freq: 'annual', due_rule: '', note: '' }); }}>New Return or Condition</button></Head>
    <Err msg={msg} />
    {f && <div className="cd"><h2 data-sn="2">New Return or Condition</h2><div className="fg">
      <label className="fld"><span>Licence <i>*</i></span><select className="in" autoFocus value={f.licence_id} onChange={e => setF({ ...f, licence_id: e.target.value })}><option value="">— Choose —</option>{(ls ?? []).map(l => <option key={l.id} value={l.id}>{l.title}</option>)}</select></label>
      <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}><option value="return">Return to file</option><option value="condition">Condition to meet</option></select></label>
      <In label="What" v={f.title} set={(v: string) => setF({ ...f, title: v })} placeholder="Stack monitoring report" /><In label="Form" v={f.form} set={(v: string) => setF({ ...f, form: v })} />
      <label className="fld"><span>How Often</span><select className="in" value={f.freq} onChange={e => setF({ ...f, freq: e.target.value })}>{Object.entries(FREQ).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <In label={'Due: ' + RULE_HINT[f.freq]} v={f.due_rule} set={(v: string) => setF({ ...f, due_rule: v })} /><In wide label="Note" v={f.note} set={(v: string) => setF({ ...f, note: v })} /></div>
      <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Cancel</button><button className="btn p" onClick={() => run(() => send('POST', '/api/lic/obligations', f), 'Added')}>Save</button></div></div>}
    <div className="cd"><h2 data-sn="1">Due Dates</h2><div className="foot"><label className="chkl"><input type="checkbox" checked={hide} onChange={e => setHide(e.target.checked)} />Hide done</label></div>
      <div className="tw"><table className="rp"><thead><tr><th>Due</th><th>Return or Condition</th><th>Licence</th><th>Status</th><th>Done</th><th></th></tr></thead>
        <tbody>{rows.length ? rows.map(r => <tr key={r.id + r.due} className={mk?.id === r.id && mk?.due === r.due ? 'on' : ''}><td>{ddmmyyyy(r.due)}</td><td><b>{r.title}</b><small>{[r.form, FREQ[r.freq], r.kind === 'condition' ? 'condition' : ''].filter(Boolean).join(' · ')}</small></td>
          <td>{r.licence}<small>{r.site ?? ''}</small></td><td><Pill s={r.status} /></td><td>{ddmmyyyy(r.done_on)}{r.ref && <small className="code">{r.ref}</small>}</td>
          <td className="row-act">{r.done_on ? <button className="btn t" onClick={() => run(() => send('DELETE', `/api/lic/obligations/${r.id}/done?due=${r.due}`), 'Marked not done')}>Undo</button>
            : <button className="btn t" onClick={() => setMk({ id: r.id, due: r.due, title: `${r.title} · ${r.licence}`, done_on: today(), ref: '' })}>Mark Done</button>}
            <button className="btn t" onClick={() => run(() => send('DELETE', '/api/lic/obligations/' + r.id), 'Return removed')}>Remove</button></td></tr>)
          : <tr><td colSpan={6} className="empty">{rs0 ? 'Nothing due in this range.' : 'Loading…'}</td></tr>}</tbody></table></div>
      {mk && <><div className="fg"><label className="fld wide"><span>Mark Done</span><input className="in" value={mk.title} readOnly /></label><Dt label="Filed or Done On" v={mk.done_on} set={(v: string) => setMk({ ...mk, done_on: v })} />
        <In label="Acknowledgement / Reference" v={mk.ref} set={(v: string) => setMk({ ...mk, ref: v })} className="in code" /></div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setMk(null)}>Cancel</button><button className="btn p" onClick={() => run(() => send('POST', `/api/lic/obligations/${mk.id}/done`, mk), 'Marked done')}>Save</button></div></>}</div>
  </>;
}

// ---------- LIS1 ----------
const blankI = () => ({ licence_id: '', kind: 'inspection', authority: '', ref_no: '', date: today(), subject: '', reply_due: '', status: 'open', action: '', replied_on: '', penalty: '', paid_from_ledger_id: '' });
function LicInspections({ toast }: Ctx) {
  const { data: xs, reload } = useLoad<any[]>('/api/lic/inspections'); const { data: ls } = useLoad<any[]>('/api/lic/licences'); const L = useSettings();
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: string | ((r: any) => string), close = true) => { setMsg(''); try { const r = await fn(); toast(typeof m === 'function' ? m(r) : m); if (close) setF(null); reload(); return r; } catch (e: any) { setMsg(e.message); } };
  const exp = () => xs && csv('Inspections and notices', [['Number', 'Kind', 'Date', 'Authority', 'Reference', 'Licence', 'Subject', 'Reply Due', 'Status', 'Action', 'Penalty', 'Voucher'],
    ...xs.map(x => [x.number, x.kind_name, x.date, x.authority, x.ref_no, x.licence, x.subject, x.reply_due, x.status, x.action, x.penalty, x.voucher])]);
  const save = () => run(() => f.id ? send('PUT', '/api/lic/inspections/' + f.id, f) : send('POST', '/api/lic/inspections', f), f.id ? 'Saved' : 'Added');
  return <>
    <Head title="Inspections and Notices" text="Inspections, notices, directions and show-cause notices from the factory inspector, pollution board, food safety officer, fire department and others: the reply due date, what was done, and any penalty, posted to the books.">
      <ExportMenu run={exp} disabled={!xs} /><button className="btn p" onClick={() => { setMsg(''); setF(blankI()); }}>New Inspection or Notice</button></Head>
    <Err msg={!f ? msg : ''} />
    <div className={'ent' + (f ? ' lic' : ' solo')}><div className="col view"><div className="cd"><h2 data-sn="1">Inspections and Notices</h2><div className="tw"><table className="rp"><thead><tr><th>Number</th><th>Date</th><th>Subject</th><th>Reply Due</th><th>Status</th><th className="num">Penalty</th></tr></thead>
      <tbody>{xs?.length ? xs.map(x => <tr key={x.id} {...row(() => { setMsg(''); setF({ ...blankI(), ...Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v ?? ''])), penalty: x.penalty ? String(x.penalty) : '' }); }, f?.id === x.id)}>
        <td className="mono">{x.number}<small>{x.kind_name}</small></td><td>{ddmmyyyy(x.date)}<small>{x.authority ?? ''}</small></td><td>{x.subject}<small>{x.licence ?? ''}</small></td>
        <td className={x.overdue ? 'neg-t' : ''}>{ddmmyyyy(x.reply_due)}</td><td><Pill s={x.overdue ? 'overdue' : x.status} /></td><td className="num">{x.penalty ? rs(x.penalty) : ''}<small>{x.voucher ?? ''}</small></td></tr>)
        : <tr><td colSpan={6} className="empty">{xs ? 'No inspections or notices recorded.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? `${f.number} · ${IKIND[f.kind]}` : 'New Inspection or Notice'}</h2><Err msg={msg} /><div className="fg">
        <label className="fld"><span>Kind</span><select className="in" autoFocus value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>{Object.entries(IKIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Licence</span><select className="in" value={f.licence_id} onChange={e => setF({ ...f, licence_id: e.target.value })}><option value="">— Not for one licence —</option>{(ls ?? []).map(l => <option key={l.id} value={l.id}>{l.title}</option>)}</select></label>
        <In label="Authority" v={f.authority} set={(v: string) => setF({ ...f, authority: v })} /><In label="Their Reference No." v={f.ref_no} set={(v: string) => setF({ ...f, ref_no: v })} className="in mono" />
        <Dt label="Date" v={f.date} set={(v: string) => setF({ ...f, date: v })} /><Dt label="Reply Due" v={f.reply_due} set={(v: string) => setF({ ...f, reply_due: v })} />
        <In wide label="Subject" v={f.subject} set={(v: string) => setF({ ...f, subject: v })} />
        <label className="fld"><span>Status</span><select className="in" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}><option value="open">Open</option><option value="replied">Replied</option><option value="closed">Closed</option></select></label>
        {f.status !== 'open' && <Dt label="Replied / Closed On" v={f.replied_on} set={(v: string) => setF({ ...f, replied_on: v })} />}
        <label className="fld wide"><span>Action Taken / Reply</span><textarea className="in" rows={3} value={f.action} onChange={e => setF({ ...f, action: e.target.value })} /></label>
        <In label="Penalty / Compounding Fee (₹)" v={f.penalty} set={(v: string) => setF({ ...f, penalty: v })} />
        <label className="fld"><span>Paid From</span><select className="in" value={f.paid_from_ledger_id} onChange={e => setF({ ...f, paid_from_ledger_id: e.target.value })}><Money L={L} /></select></label></div>
        <div className="foot">{f.id && +f.penalty > 0 && (!f.voucher || f.voucher_status === 'cancelled') && <button className="btn" onClick={() => run(async () => { await send('PUT', '/api/lic/inspections/' + f.id, f); return send('POST', `/api/lic/inspections/${f.id}/post`, {}); }, (r: any) => `Penalty posted: ${r.number}`)}>Post Penalty to Books</button>}
          <span className="r"></span><button className="btn" onClick={() => setF(null)}>Cancel</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- LIF1 ----------
function LicFees({ toast }: Ctx) {
  const fy = (() => { const t = today(); const y = t.slice(5) >= '04-01' ? +t.slice(0, 4) : +t.slice(0, 4) - 1; return `${y}-04-01`; })();
  const [from, setFrom] = useState(fy); const [to, setTo] = useState(today()); const [upto, setUpto] = useState(today()); const [msg, setMsg] = useState('');
  const { data: d, reload } = useLoad<any>(`/api/lic/fees?from=${from}&to=${to}`); const { data: pp, reload: rp } = useLoad<any[]>(`/api/lic/prepaid?upto=${upto}`);
  const exp = () => d && csv('Licence fees', [['Date', 'Number', 'Licence', 'Site', 'Fee', 'Late Fee', 'Penalty', 'Voucher'], ...d.rows.map((x: any) => [x.date, x.number, x.title, x.site, x.fee, x.late_fee, x.penalty, x.voucher])]);
  const move = (pp ?? []).reduce((s, x) => s + x.to_move, 0);
  return <>
    <Head title="Licence Fees" text="Fees, late fees and penalties paid for licences, by licence and site, with the voucher that put each in the books. Fees paid for several years are kept as Prepaid Licence Fees and moved to expense month by month.">
      <label className="rp-d"><span>From</span><DateInput className="in" value={from} onChange={e => setFrom(e.target.value)} /></label><label className="rp-d"><span>To</span><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} /></label><ExportMenu run={exp} disabled={!d} /></Head>
    <Err msg={msg} />
    {d && <section className="kp"><div><small>Fees</small><b>{rs(d.totals.fee)}</b></div><div><small>Late Fees</small><b className={d.totals.late_fee ? 'neg-t' : ''}>{rs(d.totals.late_fee)}</b></div><div><small>Penalties</small><b className={d.totals.penalty ? 'neg-t' : ''}>{rs(d.totals.penalty)}</b></div><div><small>Not in the Books</small><b>{d.not_posted}</b></div></section>}
    <div className="cd"><h2 data-sn="1">Fees and Penalties Paid</h2><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Number</th><th>Licence</th><th className="num">Fee</th><th className="num">Late Fee</th><th className="num">Penalty</th><th>Voucher</th></tr></thead>
      <tbody>{d?.rows.length ? d.rows.map((x: any) => <tr key={x.src + x.id}><td>{ddmmyyyy(x.date)}</td><td className="mono">{x.number}</td><td>{x.title}<small>{x.site ?? ''}</small></td><td className="num">{x.fee ? rs(x.fee) : ''}{x.prepaid && <small>prepaid</small>}</td>
        <td className="num">{x.late_fee ? rs(x.late_fee) : ''}</td><td className="num">{x.penalty ? rs(x.penalty) : ''}</td><td>{x.voucher && x.voucher_status !== 'cancelled' ? x.voucher : <span className="pill warn">Not posted</span>}</td></tr>)
        : <tr><td colSpan={7} className="empty">{d ? 'No fees paid in this range.' : 'Loading…'}</td></tr>}</tbody></table></div>
      {d && Object.keys(d.by_site).length > 0 && <p className="note cd-pad">By site: {Object.entries(d.by_site).map(([k, v]) => `${k} ${rs(v as number)}`).join(' · ')}</p>}</div>
    <div className="cd"><h2 data-sn="2">Prepaid Fees to Spread</h2><div className="fg"><Dt label="Spread Up To" v={upto} set={setUpto} /></div><div className="tw"><table className="rp"><thead><tr><th>Renewal</th><th>Licence</th><th>Period</th><th className="num">Fee</th><th className="num">Moved So Far</th><th className="num">To Move Now</th></tr></thead>
      <tbody>{pp?.length ? pp.map(x => <tr key={x.id}><td className="mono">{x.number}</td><td>{x.title}</td><td>{ddmmyyyy(x.from_d)} to {ddmmyyyy(x.to_d)}</td><td className="num">{rs(x.fee)}</td><td className="num">{rs(x.amortised)}</td><td className="num">{rs(x.to_move)}</td></tr>)
        : <tr><td colSpan={6} className="empty">{pp ? 'No prepaid fees in the books.' : 'Loading…'}</td></tr>}</tbody></table></div>
      <div className="foot"><span className="r"></span><button className="btn p" disabled={!(move > 0)} onClick={async () => { setMsg(''); try { const r = await send('POST', '/api/lic/prepaid/post', { upto }); toast(`Journal ${r.number}: ${rs(r.amount)} moved to Licence and Registration Fees`); rp(); reload(); } catch (e: any) { setMsg(e.message); } }}>Post Journal {move > 0 ? rs(Math.round(move * 100) / 100) : ''}</button></div></div>
  </>;
}

// ---------- LIT1 ----------
function LicSetup({ toast }: Ctx) {
  const { data: T, reload } = useLoad<any>('/api/lic/types'); const { data: S, reload: rs1 } = useLoad<any>('/api/lic/settings'); const { data: log, reload: rl } = useLoad<any[]>('/api/lic/reminders');
  const [s, setS] = useState<any>(null); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [cat, setCat] = useState('');
  useEffect(() => { if (S) setS({ auto_remind: S.auto_remind, steps: (S.steps ?? []).join(', '), escalate_to: S.escalate_to ?? '', fee_ledger_id: S.fee_ledger_id ?? '' }); }, [S]);
  const run = async (fn: () => Promise<any>, m: string | ((r: any) => string)) => { setMsg(''); try { const r = await fn(); toast(typeof m === 'function' ? m(r) : m); setF(null); reload(); rs1(); rl(); } catch (e: any) { setMsg(e.message); } };
  const types = (T?.types ?? []).filter((t: any) => !cat || t.category === cat);
  return <>
    <Head title="Licence Settings" text="The ready list of Indian licences, consents and registrations with their authority, law, usual validity, when to start renewing, the documents needed and the returns that come with them. Add your own kinds; choose when owners are reminded and who hears when a licence expires.">
      <button className="btn" onClick={() => run(() => send('POST', '/api/lic/reminders/run', {}), (r: any) => r.sent.length ? `${r.sent.length} reminder${r.sent.length > 1 ? 's' : ''} sent or logged` : 'Nothing to remind today')}>Send Reminders Now</button>
      <button className="btn p" onClick={() => { setMsg(''); setF({ name: '', code: '', category: 'other', authority: '', law: '', validity_months: '12', lead_days: '60', docs: '', returns: [] }); }}>New Kind of Licence</button></Head>
    <Err msg={msg} />
    {s && <div className="cd"><h2 data-sn="1">Reminders and Books</h2><div className="fg">
      <label className="chkl"><input type="checkbox" checked={s.auto_remind} onChange={e => setS({ ...s, auto_remind: e.target.checked })} />E-mail owners every day reminders fall due (company mail server)</label>
      <In label="Remind Days Before Expiry" v={s.steps} set={(v: string) => setS({ ...s, steps: v })} placeholder="60, 30, 15, 7, 0" />
      <label className="fld"><span>After Expiry Also Tell</span><select className="in" value={s.escalate_to} onChange={e => setS({ ...s, escalate_to: e.target.value })}><Users L={S} none="Only owner and back-up" /></select></label>
      <label className="fld"><span>Fees Ledger</span><select className="in" value={s.fee_ledger_id} onChange={e => setS({ ...s, fee_ledger_id: e.target.value })}><option value="">Licence and Registration Fees (made when first used)</option></select></label></div>
      <div className="foot"><span className="r"></span><button className="btn p" onClick={() => run(() => send('PUT', '/api/lic/settings', { ...s, escalate_to: s.escalate_to || null, fee_ledger_id: s.fee_ledger_id || null }), 'Settings saved')}>Save Settings</button></div></div>}
    {f && <div className="cd"><h2 data-sn="3">New Kind of Licence</h2><div className="fg">
      <In label="Name" v={f.name} set={(v: string) => setF({ ...f, name: v })} autoFocus /><In label="Short Code" v={f.code} set={(v: string) => setF({ ...f, code: v })} className="in mono" placeholder="e.g. MINING" />
      <label className="fld"><span>Group</span><select className="in" value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>{Object.entries(T?.categories ?? {}).map(([k, n]) => <option key={k} value={k}>{n as string}</option>)}</select></label>
      <In label="Authority" v={f.authority} set={(v: string) => setF({ ...f, authority: v })} /><In label="Law" v={f.law} set={(v: string) => setF({ ...f, law: v })} />
      <In label="Usual Validity (Months, blank = no expiry)" v={f.validity_months} set={(v: string) => setF({ ...f, validity_months: v })} /><In label="Start Renewal (Days Before)" v={f.lead_days} set={(v: string) => setF({ ...f, lead_days: v })} />
      <label className="fld wide"><span>Documents Needed for Renewal (one per line)</span><textarea className="in" rows={3} value={f.docs} onChange={e => setF({ ...f, docs: e.target.value })} /></label>
      {f.returns.map((r: any, i: number) => { const set = (k: string, v: string) => setF({ ...f, returns: f.returns.map((x: any, j: number) => j === i ? { ...x, [k]: v } : x) }); return <div key={i} className="fg">
        <In label="Return" v={r.title} set={(v: string) => set('title', v)} /><In label="Form" v={r.form} set={(v: string) => set('form', v)} />
        <label className="fld"><span>How Often</span><select className="in" value={r.freq} onChange={e => set('freq', e.target.value)}>{Object.entries(FREQ).filter(([k]) => k !== 'once').map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <In label={'Due: ' + RULE_HINT[r.freq]} v={r.due} set={(v: string) => set('due', v)} /></div>; })}</div>
      <div className="foot"><button className="btn" onClick={() => setF({ ...f, returns: [...f.returns, { title: '', form: '', freq: 'annual', due: '' }] })}>Add a Return</button><span className="r"></span>
        <button className="btn" onClick={() => setF(null)}>Cancel</button><button className="btn p" onClick={() => run(() => send('POST', '/api/lic/types', f), 'Kind of licence saved')}>Save</button></div></div>}
    <div className="cd"><h2 data-sn="2">Kinds of Licence</h2><div className="fg"><label className="fld"><span>Group</span><select className="in" value={cat} onChange={e => setCat(e.target.value)}><option value="">All</option>{Object.entries(T?.categories ?? {}).map(([k, n]) => <option key={k} value={k}>{n as string}</option>)}</select></label></div>
      <div className="tw"><table className="rp"><thead><tr><th>Kind</th><th>Authority and Law</th><th>Validity</th><th>Renew From</th><th>Returns</th><th></th></tr></thead>
        <tbody>{types.map((t: any) => <tr key={t.code}><td>{t.name}<small className="code">{t.code}</small></td><td>{t.authority}<small>{t.law}</small></td><td>{t.validity_months ? `${t.validity_months} months` : 'No expiry'}</td><td>{t.lead_days ? `${t.lead_days} days before` : '—'}</td>
          <td><small>{t.returns.map((r: any) => r.title).join(', ')}</small></td><td className="row-act">{t.own && <button className="btn t" onClick={() => run(() => send('DELETE', '/api/lic/types/' + t.code), 'Removed')}>Remove</button>}</td></tr>)}</tbody></table></div>
      <p className="note cd-pad">Validity and lead days are the usual ones; they differ by state and by category of unit. Each licence keeps its own dates.</p></div>
    <div className="cd"><h2 data-sn="4">Reminders Sent</h2><div className="tw"><table className="rp"><thead><tr><th>When</th><th>Licence</th><th>Step</th><th>How</th><th>To</th></tr></thead>
      <tbody>{log?.length ? log.map((r, i) => <tr key={i}><td>{r.at}</td><td>{r.title}<small>valid to {ddmmyyyy(r.valid_to)}</small></td><td>{r.step < 0 ? 'Escalation after expiry' : `${r.step} days before`}</td><td>{r.channel === 'email' ? 'E-mail' : 'Logged (no mail server)'}{r.error && <small className="neg-t">{r.error}</small>}</td><td><small>{r.sent_to ?? ''}</small></td></tr>)
        : <tr><td colSpan={5} className="empty">No reminders yet.</td></tr>}</tbody></table></div></div>
  </>;
}
