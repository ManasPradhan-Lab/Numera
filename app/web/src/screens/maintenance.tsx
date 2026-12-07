// PM-01..03 Plant maintenance: MCH1 Machines, PMS1 Preventive Maintenance, BRK1 Breakdowns (maintenance jobs), SPR1 Spares and Downtime.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { MCH1: 'Machines', PMS1: 'Preventive Maintenance', BRK1: 'Breakdowns and Jobs', SPR1: 'Spares and Downtime' };
const STATE: Record<string, [string, string]> = { ok: ['On track', 'ok'], due: ['Due', 'warn'], overdue: ['Overdue', 'bad'], paused: ['Paused', 'mute'], open: ['Open', 'warn'], done: ['Done', 'ok'], cancelled: ['Cancelled', 'mute'], active: ['Active', 'ok'], idle: ['Idle', 'mute'], scrapped: ['Scrapped', 'mute'] };
const today = () => new Date().toLocaleDateString('en-CA');
const nowLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('en-CA'); };
const when = (s: string | null) => s ? `${ddmmyyyy(s.slice(0, 10))} ${s.slice(11, 16)}` : '';
const hm = (m: number) => m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? (m % 60) + ' min' : ''}` : `${m} min`;
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ s }: { s: string }) => { const [n, k] = STATE[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;

export function MaintenanceScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'MCH1';
  return <div>
    <div className="path">Production › Maintenance › <b>{TABS[t]}</b></div>
    {t === 'MCH1' && <Machines {...c} />}{t === 'PMS1' && <Plans {...c} />}{t === 'BRK1' && <Jobs {...c} />}{t === 'SPR1' && <Analysis {...c} />}
  </div>;
}

function Summary() {
  const { data: s } = useLoad<any>('/api/maintenance/summary'); if (!s) return null;
  return <section className="kp">{[['Preventive Overdue', s.overdue], ['Preventive Due Soon', s.due], ['Machines Down', s.open_breakdowns], ['Open Jobs', s.open_jobs]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>;
}

// ---------- MCH1 ----------
const blankMachine = () => ({ name: '', code: '', category: '', make: '', model: '', serial_no: '', location: '', installed_on: '', warranty_until: '', criticality: 'B', hours_per_day: 8, asset_id: '', status: 'active', note: '', specs: [{ name: '', value: '' }] });
function Machines({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/maintenance/machines'); const { data: assets } = useLoad<any>('/api/assets');
  const [f, setF] = useState<any>(null); const [cur, setCur] = useState<any>(null); const [msg, setMsg] = useState(''); const [rd, setRd] = useState<any>({ date: today(), reading: '' });
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const open = async (id: string) => { setMsg(''); setF(null); try { setCur(await send('GET', '/api/maintenance/machines/' + id)); } catch (x: any) { toast(x.message); } };
  const save = async () => { setMsg(''); try { const r = await send(f.id ? 'PUT' : 'POST', '/api/maintenance/machines' + (f.id ? '/' + f.id : ''), f); toast(`${f.name} saved`); setF(null); reload(); open(f.id || r.id); } catch (x: any) { setMsg(x.message); } };
  const reading = async () => { setMsg(''); try { await send('POST', `/api/maintenance/machines/${cur.id}/reading`, rd); toast('Reading saved'); setRd({ ...rd, reading: '' }); reload(); open(cur.id); } catch (x: any) { setMsg(x.message); } };
  const fld = (k: string, label: string, p: any = {}) => <label className="fld"><span>{label}</span><input className="in" value={f[k] ?? ''} onChange={e => set(k, e.target.value)} {...p} /></label>;
  const exp = () => list && csv('Machines', [['Code', 'Name', 'Category', 'Make', 'Model', 'Serial', 'Location', 'Criticality', 'Hour meter', 'Warranty until', 'Breakdowns (12 months)', 'Cost (12 months)', 'Status'],
    ...list.map(m => [m.code, m.name, m.category ?? '', m.make ?? '', m.model ?? '', m.serial_no ?? '', m.location ?? '', m.criticality, m.meter, m.warranty_until ?? '', m.breakdowns_year, m.cost_year, m.status])]);
  return <>
    <div className="ph"><div><h1>Machines</h1><p>Every machine and piece of equipment: make, model, serial number, where it stands, how critical it is, its warranty and specifications, the fixed asset it is booked as, and its hour meter. Open one to see its whole maintenance history.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => { setMsg(''); setCur(null); setF(blankMachine()); }}>New Machine</button></div></div>
    <Tabs t="MCH1" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Code</th><th>Machine</th><th>Location</th><th>Criticality</th><th className="num">Hour Meter</th><th>Warranty</th><th className="num">Breakdowns (12 m)</th><th className="num">Cost (12 m)</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(m => <tr key={m.id} className="click" onClick={() => open(m.id)}><td className="mono">{m.code}</td><td><b>{m.name}</b><small>{[m.make, m.model].filter(Boolean).join(' ')}</small></td><td>{m.location ?? ''}</td><td>{m.criticality}</td>
        <td className="num">{m.meter || ''}</td><td>{m.warranty_until ? <>{ddmmyyyy(m.warranty_until)}{m.warranty_days < 0 ? <small>expired</small> : m.warranty_days <= 60 ? <small>ends in {m.warranty_days} days</small> : null}</> : ''}</td>
        <td className="num">{m.breakdowns_year || ''}</td><td className="num">{amt(m.cost_year)}</td><td>{m.open_jobs ? <span className="pill warn">Under repair</span> : <Pill s={m.status} />}</td></tr>)
        : <tr><td colSpan={9} className="empty">{list ? 'No machines yet. Add one with New Machine.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.id ? f.name : 'New Machine'}</h2><div className="fg">
        {fld('name', 'Name', { autoFocus: true })}{!f.id && fld('code', 'Code (blank = next M number)')}{fld('category', 'Category')}{fld('make', 'Make')}{fld('model', 'Model')}{fld('serial_no', 'Serial No.')}{fld('location', 'Location / Line')}
        <label className="fld"><span>Installed On</span><DateInput className="in" value={f.installed_on ?? ''} onChange={e => set('installed_on', e.target.value)} /></label>
        <label className="fld"><span>Warranty Until</span><DateInput className="in" value={f.warranty_until ?? ''} onChange={e => set('warranty_until', e.target.value)} /></label>
        <label className="fld"><span>Criticality</span><select className="in" value={f.criticality} onChange={e => set('criticality', e.target.value)}><option value="A">A: stops production</option><option value="B">B: slows production</option><option value="C">C: standby or support</option></select></label>
        {fld('hours_per_day', 'Working Hours a Day', { inputMode: 'decimal' })}
        <label className="fld"><span>Fixed Asset</span><select className="in" value={f.asset_id ?? ''} onChange={e => set('asset_id', e.target.value)}><option value="">Not linked</option>{(assets?.rows ?? []).filter((a: any) => a.status === 'active').map((a: any) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}</select></label>
        {f.id && <label className="fld"><span>Status</span><select className="in" value={f.status} onChange={e => set('status', e.target.value)}><option value="active">Active</option><option value="idle">Idle</option><option value="scrapped">Scrapped</option></select></label>}
        {f.specs.map((s: any, i: number) => <label className="fld" key={i}><span>Specification {i + 1}</span><div className="hr-dow">
          <input className="in" placeholder="Power, capacity…" value={s.name} onChange={e => set('specs', f.specs.map((x: any, j: number) => j === i ? { ...x, name: e.target.value } : x))} />
          <input className="in" placeholder="15 kW" value={s.value} onChange={e => set('specs', f.specs.map((x: any, j: number) => j === i ? { ...x, value: e.target.value } : x))} /></div></label>)}
        <div className="fld"><span>&nbsp;</span><button className="btn" onClick={() => set('specs', [...f.specs, { name: '', value: '' }])}>Add Specification</button></div>
        <label className="fld wide"><span>Note</span><input className="in" value={f.note ?? ''} onChange={e => set('note', e.target.value)} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
      {cur && !f && <div className="col view"><div className="cd"><h2 data-sn="2">{cur.code} {cur.name} <small>{[cur.make, cur.model, cur.serial_no].filter(Boolean).join(' · ')}</small></h2>
        <p className="note">{cur.location ? cur.location + ' · ' : ''}criticality {cur.criticality} · {cur.hours_per_day} h a day · hour meter {cur.meter}{cur.meter_on ? ` on ${ddmmyyyy(cur.meter_on)}` : ''}{cur.asset_code ? ` · fixed asset ${cur.asset_code}` : ''}</p>
        {cur.specs.length > 0 && <div className="tw"><table className="rp"><tbody>{cur.specs.map((s: any, i: number) => <tr key={i}><td>{s.name}</td><td>{s.value}</td></tr>)}</tbody></table></div>}
        <div className="fg"><label className="fld"><span>Reading Date</span><DateInput className="in" value={rd.date} onChange={e => setRd({ ...rd, date: e.target.value })} /></label>
          <label className="fld"><span>Hour Meter Reading</span><input className="in" inputMode="decimal" value={rd.reading} onChange={e => setRd({ ...rd, reading: e.target.value })} /></label></div>
        {cur.plans.length > 0 && <><h2 data-sn="3">Preventive Plans</h2><div className="tw"><table className="rp"><tbody>{cur.plans.map((p: any) => <tr key={p.id}><td>{p.title}</td><td>{p.due_on ? ddmmyyyy(p.due_on) : ''}{p.due_hours != null ? ` · at ${p.due_hours} h` : ''}</td><td><Pill s={p.state} /></td></tr>)}</tbody></table></div></>}
        <h2 data-sn="4">History</h2><div className="tw"><table className="rp"><thead><tr><th>Job</th><th>Reported</th><th>Work</th><th className="num">Down</th><th className="num">Cost</th><th>Status</th></tr></thead>
          <tbody>{cur.history.length ? cur.history.map((j: any) => <tr key={j.id}><td className="mono">{j.number}</td><td>{when(j.reported_at)}</td><td>{j.kind === 'breakdown' ? j.problem : j.plan ?? j.problem}{j.cause ? <small>{j.cause} · {j.action}</small> : null}</td>
            <td className="num">{j.kind === 'breakdown' ? hm(j.downtime_min) : ''}</td><td className="num">{amt(j.total_cost)}</td><td><Pill s={j.status} /></td></tr>) : <tr><td colSpan={6} className="empty">No maintenance yet.</td></tr>}</tbody></table></div>
        <Err msg={msg} />
        <div className="foot"><button className="btn" onClick={() => { setMsg(''); setF({ ...blankMachine(), ...cur, specs: cur.specs.length ? cur.specs : [{ name: '', value: '' }] }); }}>Edit</button><span className="r"></span><button className="btn" onClick={() => setCur(null)}>Close</button>
          <button className="btn p" disabled={rd.reading === ''} onClick={reading}>Save Reading</button></div></div></div>}</div>
  </>;
}

// ---------- PMS1 ----------
function Plans({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/maintenance/plans'); const { data: ms } = useLoad<any[]>('/api/maintenance/machines');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const save = async () => { setMsg(''); try { await send(f.id ? 'PUT' : 'POST', '/api/maintenance/plans' + (f.id ? '/' + f.id : ''), f); toast(`${f.title} saved`); setF(null); reload(); } catch (x: any) { setMsg(x.message); } };
  const start = async (p: any) => { try { const r = await send('POST', '/api/maintenance/jobs', { plan_id: p.id }); toast(`Job ${r.number} opened for ${p.machine_code}`); reload(); } catch (x: any) { toast(x.message); } };
  const exp = () => list && csv('Preventive maintenance', [['Machine', 'Work', 'Every days', 'Every hours', 'Last done', 'Due on', 'Due at hours', 'Hour meter', 'Status'], ...list.map(p => [p.machine_code, p.title, p.every_days ?? '', p.every_hours ?? '', p.last_done_on ?? '', p.due_on ?? '', p.due_hours ?? '', p.meter, p.state])]);
  return <>
    <div className="ph"><div><h1>Preventive Maintenance</h1><p>Planned servicing for each machine, every so many days or so many running hours (whichever comes first), with the checklist the technician ticks. Due within 7 days or close on hours shows as Due. Start a job from a plan; closing the job sets the next due date and hours.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => { setMsg(''); setF({ machine_id: ms?.[0]?.id ?? '', title: '', every_days: '', every_hours: '', checklist: '', last_done_on: '', last_done_hours: '', active: true }); }}>New Plan</button></div></div>
    <Tabs t="PMS1" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Machine</th><th>Work</th><th>Every</th><th>Last Done</th><th>Next Due</th><th>Status</th><th></th></tr></thead>
      <tbody>{list?.length ? list.map(p => <tr key={p.id} className="click" onClick={() => { setMsg(''); setF({ ...p, checklist: p.checklist.join('\n'), every_days: p.every_days ?? '', every_hours: p.every_hours ?? '', last_done_on: p.last_done_on ?? '', last_done_hours: p.last_done_hours ?? '' }); }}>
        <td><b>{p.machine_code}</b><small>{p.machine}</small></td><td>{p.title}<small>{p.checklist.length} checks</small></td><td>{[p.every_days ? `${p.every_days} days` : '', p.every_hours ? `${p.every_hours} h` : ''].filter(Boolean).join(' or ')}</td>
        <td>{p.last_done_on ? ddmmyyyy(p.last_done_on) : '—'}{p.last_done_hours != null ? <small>at {p.last_done_hours} h</small> : null}</td>
        <td>{p.due_on ? ddmmyyyy(p.due_on) : ''}{p.due_hours != null ? <small>at {p.due_hours} h (now {p.meter})</small> : null}</td><td>{p.open_job ? <span className="pill warn">Job open</span> : <Pill s={p.state} />}</td>
        <td>{!p.open_job && p.active && <button className="btn" onClick={e => { e.stopPropagation(); start(p); }}>Start Job</button>}</td></tr>)
        : <tr><td colSpan={7} className="empty">{list ? 'No plans yet. Add machines first, then a plan with New Plan.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.id ? f.title : 'New Plan'}</h2><div className="fg">
        {!f.id && <label className="fld"><span>Machine</span><select className="in" autoFocus value={f.machine_id} onChange={e => set('machine_id', e.target.value)}>{(ms ?? []).filter(m => m.status !== 'scrapped').map(m => <option key={m.id} value={m.id}>{m.code} {m.name}</option>)}</select></label>}
        <label className="fld"><span>Work</span><input className="in" value={f.title} placeholder="Monthly lubrication" onChange={e => set('title', e.target.value)} /></label>
        <label className="fld"><span>Every (days)</span><input className="in" inputMode="numeric" value={f.every_days} onChange={e => set('every_days', e.target.value)} /></label>
        <label className="fld"><span>Every (running hours)</span><input className="in" inputMode="decimal" value={f.every_hours} onChange={e => set('every_hours', e.target.value)} /></label>
        <label className="fld"><span>Last Done On</span><DateInput className="in" value={f.last_done_on} onChange={e => set('last_done_on', e.target.value)} /></label>
        <label className="fld"><span>Last Done at Hours</span><input className="in" inputMode="decimal" value={f.last_done_hours} onChange={e => set('last_done_hours', e.target.value)} /></label>
        <label className="fld wide"><span>Checklist (one point a line)</span><textarea className="in" rows={5} value={f.checklist} onChange={e => set('checklist', e.target.value)} /></label>
        {f.id && <label className="fld"><span>Active</span><select className="in" value={f.active ? '1' : ''} onChange={e => set('active', !!e.target.value)}><option value="1">Yes</option><option value="">Paused</option></select></label>}</div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- BRK1 ----------
function Jobs({ go, toast }: Ctx) {
  const [status, setStatus] = useState('open'); const { data: list, reload } = useLoad<any[]>('/api/maintenance/jobs' + (status ? '?status=' + status : ''));
  const { data: ms } = useLoad<any[]>('/api/maintenance/machines'); const { data: items } = useLoad<any[]>('/api/items');
  const [nb, setNb] = useState<any>(null); const [cur, setCur] = useState<any>(null); const [cl, setCl] = useState<any>({}); const [sp, setSp] = useState<any>({ item_id: '', qty: '' }); const [msg, setMsg] = useState('');
  const open = async (id: string) => { setMsg(''); setNb(null); try { const j = await send('GET', '/api/maintenance/jobs/' + id); setCur(j); setCl({ started_at: j.started_at ?? '', finished_at: nowLocal(), cause: j.cause ?? '', action: j.action ?? '', technician: j.technician ?? '', labour_cost: j.labour_cost || '', outside_cost: j.outside_cost || '', meter_at: j.meter_at ?? '', checklist: j.checklist.map((x: any) => ({ ok: x.ok, note: x.note })) }); } catch (x: any) { toast(x.message); } };
  const report = async () => { setMsg(''); try { const r = await send('POST', '/api/maintenance/jobs', nb); toast(`Breakdown ${r.number} reported`); setNb(null); reload(); open(r.id); } catch (x: any) { setMsg(x.message); } };
  const act = async (fn: () => Promise<string>, keep = false) => { setMsg(''); try { toast(await fn()); reload(); if (keep) open(cur.id); else setCur(null); } catch (x: any) { setMsg(x.message); } };
  const c = (k: string, label: string, p: any = {}) => <label className="fld"><span>{label}</span><input className="in" value={cl[k] ?? ''} onChange={e => setCl({ ...cl, [k]: e.target.value })} {...p} /></label>;
  const exp = () => list && csv('Maintenance jobs', [['Job', 'Machine', 'Kind', 'Reported', 'Problem', 'Cause', 'Action', 'Technician', 'Finished', 'Downtime min', 'Spares', 'Labour', 'Outside', 'Status'],
    ...list.map(j => [j.number, j.machine_code, j.kind, j.reported_at, j.problem ?? '', j.cause ?? '', j.action ?? '', j.technician ?? '', j.finished_at ?? '', j.downtime_min, j.spares_cost, j.labour_cost, j.outside_cost, j.status])]);
  const stock = (items ?? []).filter(i => !i.is_service && i.is_active !== false);
  return <>
    <div className="ph"><div><h1>Breakdowns and Jobs</h1><p>Report a breakdown the moment a machine stops; downtime runs from then until the job is closed. Issue spares from stock to the job (a stock journal is made in Inventory at stock value), then close it with the cause found, the action taken and labour or outside repair cost. Preventive jobs started from a plan show here too.</p></div>
      <div className="tools rp-bar"><select className="in" value={status} onChange={e => { setStatus(e.target.value); setCur(null); }}><option value="open">Open</option><option value="done">Done</option><option value="cancelled">Cancelled</option><option value="">All</option></select>
        <button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => { setMsg(''); setCur(null); setNb({ machine_id: ms?.[0]?.id ?? '', problem: '', reported_at: nowLocal(), technician: '' }); }}>Report Breakdown</button></div></div>
    <Tabs t="BRK1" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Job</th><th>Machine</th><th>Work</th><th>Reported</th><th className="num">Down</th><th className="num">Cost</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(j => <tr key={j.id} className="click" onClick={() => open(j.id)}><td className="mono">{j.number}<small>{j.kind === 'breakdown' ? 'Breakdown' : 'Preventive'}</small></td><td><b>{j.machine_code}</b><small>{j.machine}</small></td>
        <td>{j.problem}{j.cause ? <small>{j.cause}</small> : null}</td><td>{when(j.reported_at)}</td><td className="num">{j.kind === 'breakdown' || j.downtime_min ? hm(j.downtime_min) : ''}</td><td className="num">{amt(j.total_cost)}</td><td><Pill s={j.status} /></td></tr>)
        : <tr><td colSpan={7} className="empty">{list ? 'No jobs here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {nb && <div className="col view"><div className="cd"><h2 data-sn="1">Report Breakdown</h2><div className="fg">
        <label className="fld"><span>Machine</span><select className="in" autoFocus value={nb.machine_id} onChange={e => setNb({ ...nb, machine_id: e.target.value })}>{(ms ?? []).filter(m => m.status !== 'scrapped').map(m => <option key={m.id} value={m.id}>{m.code} {m.name}</option>)}</select></label>
        <label className="fld"><span>Stopped At</span><input className="in" type="datetime-local" value={nb.reported_at} onChange={e => setNb({ ...nb, reported_at: e.target.value })} /></label>
        <label className="fld wide"><span>What Went Wrong</span><input className="in" value={nb.problem} onChange={e => setNb({ ...nb, problem: e.target.value })} /></label>
        <label className="fld"><span>Technician</span><input className="in" value={nb.technician} onChange={e => setNb({ ...nb, technician: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setNb(null)}>Close</button><button className="btn p" onClick={report}>Report</button></div></div></div>}
      {cur && !nb && <div className="col view"><div className="cd"><h2 data-sn="2">{cur.number} <small>{cur.machine_code} {cur.machine} · {cur.kind === 'breakdown' ? 'breakdown' : 'preventive: ' + (cur.plan ?? '')}</small></h2>
        <p className="note">Reported {when(cur.reported_at)}{cur.problem ? ' · ' + cur.problem : ''}{cur.kind === 'breakdown' ? ` · down ${hm(cur.downtime_min)}${cur.status === 'open' ? ' so far' : ''}` : ''}</p>
        {cur.checklist.length > 0 && <div className="tw"><table className="rp"><thead><tr><th>Check</th><th>Result</th><th>Note</th></tr></thead><tbody>{cur.checklist.map((x: any, i: number) => <tr key={i}><td>{x.item}</td>
          <td>{cur.status === 'open' ? <select className="in" value={cl.checklist[i].ok == null ? '' : cl.checklist[i].ok ? '1' : '0'} onChange={e => setCl({ ...cl, checklist: cl.checklist.map((y: any, k: number) => k === i ? { ...y, ok: e.target.value === '' ? null : e.target.value === '1' } : y) })}><option value="">—</option><option value="1">Done</option><option value="0">Not OK</option></select> : x.ok ? 'Done' : 'Not OK'}</td>
          <td>{cur.status === 'open' ? <input className="in" aria-label="note" value={cl.checklist[i].note} onChange={e => setCl({ ...cl, checklist: cl.checklist.map((y: any, k: number) => k === i ? { ...y, note: e.target.value } : y) })} /> : x.note}</td></tr>)}</tbody></table></div>}
        {cur.spares.length > 0 && <><h2 data-sn="3">Spares Issued</h2><div className="tw"><table className="rp"><tbody>{cur.spares.map((s: any, i: number) => <tr key={i}><td>{s.item}</td><td className="num">{s.qty} {s.uqc}</td><td className="num">{amt(s.value)}</td><td className="mono">{s.journal}</td></tr>)}</tbody></table></div></>}
        {cur.status === 'open' ? <><div className="fg"><label className="fld"><span>Spare from Stock</span><select className="in" value={sp.item_id} onChange={e => setSp({ ...sp, item_id: e.target.value })}><option value="">Choose…</option>{stock.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
            <label className="fld"><span>Quantity</span><input className="in" inputMode="decimal" value={sp.qty} onChange={e => setSp({ ...sp, qty: e.target.value })} /></label>
            <div className="fld"><span>&nbsp;</span><button className="btn" disabled={!sp.item_id || !sp.qty} onClick={() => act(async () => { const r = await send('POST', `/api/maintenance/jobs/${cur.id}/spares`, { lines: [{ item_id: sp.item_id, qty: sp.qty }] }); setSp({ item_id: '', qty: '' }); return `Spares ₹${amt(r.value)} issued: ${r.journal}`; }, true)}>Issue Spare</button></div></div>
          <div className="fg"><label className="fld"><span>Work Started</span><input className="in" type="datetime-local" value={cl.started_at} onChange={e => setCl({ ...cl, started_at: e.target.value })} /></label>
            <label className="fld"><span>Finished (machine back)</span><input className="in" type="datetime-local" value={cl.finished_at} onChange={e => setCl({ ...cl, finished_at: e.target.value })} /></label>
            {cur.kind === 'breakdown' && <>{c('cause', 'Cause Found')}{c('action', 'Action Taken')}</>}{c('technician', 'Technician')}{c('labour_cost', 'Labour Cost (₹)', { inputMode: 'decimal' })}{c('outside_cost', 'Outside Repair (₹)', { inputMode: 'decimal' })}{c('meter_at', 'Hour Meter at Job', { inputMode: 'decimal' })}</div></>
          : <p className="note">{cur.cause ? `Cause: ${cur.cause}. Action: ${cur.action}. ` : ''}Finished {when(cur.finished_at)}{cur.technician ? ' by ' + cur.technician : ''} · spares ₹{amt(cur.spares_cost) || '0'} · labour ₹{amt(cur.labour_cost) || '0'} · outside ₹{amt(cur.outside_cost) || '0'}</p>}
        <Err msg={msg} />
        <div className="foot">{cur.status === 'open' && <button className="btn" onClick={() => act(async () => { await send('POST', `/api/maintenance/jobs/${cur.id}/cancel`, {}); return 'Job cancelled'; })}>Cancel Job</button>}<span className="r"></span><button className="btn" onClick={() => setCur(null)}>Close</button>
          {cur.status === 'open' && <button className="btn p" onClick={() => act(async () => { const r = await send('POST', `/api/maintenance/jobs/${cur.id}/close`, cl); return `Job closed · down ${hm(r.downtime_min)}`; })}>Close Job</button>}</div></div></div>}</div>
  </>;
}

// ---------- SPR1 ----------
function Analysis({ go }: Ctx) {
  const [from, setFrom] = useState(daysAgo(89)); const [to, setTo] = useState(today());
  const { data: a, err } = useLoad<any>(`/api/maintenance/analysis?from=${from}&to=${to}`);
  const exp = () => a && csv(`Downtime ${from} to ${to}`, [['Code', 'Machine', 'Criticality', 'Breakdowns', 'Downtime h', 'MTBF h', 'MTTR h', 'Availability %', 'Preventive done', 'Spares', 'Labour', 'Outside', 'Total'],
    ...a.rows.map((r: any) => [r.code, r.name, r.criticality, r.breakdowns, r.downtime_hours, r.mtbf ?? '', r.mttr ?? '', r.availability ?? '', r.preventive_done, r.spares_cost, r.labour_cost, r.outside_cost, r.total_cost])]);
  return <>
    <div className="ph"><div><h1>Spares and Downtime</h1><p>How each machine did over the period: breakdowns, hours lost, mean time between failures (running hours ÷ breakdowns), mean time to repair, availability against its working hours, and what maintenance cost in spares, labour and outside repair. The worst machines come first; causes and spares used are summed below.</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>From</span><DateInput className="in" value={from} onChange={e => setFrom(e.target.value)} /></label><label className="rp-d"><span>To</span><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} /></label><button className="btn p" onClick={exp} disabled={!a}>Export</button></div></div>
    <Tabs t="SPR1" go={go} />
    {err && <div className="cd empty">{err}</div>}
    {a && <><section className="kp">{[['Breakdowns', a.totals.breakdowns], ['Hours Lost', a.totals.downtime_hours], ['Spares Used', '₹' + (amt(a.totals.spares_cost) || '0')], ['Maintenance Cost', '₹' + (amt(a.totals.total_cost) || '0')]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Machine</th><th>Crit.</th><th className="num">Breakdowns</th><th className="num">Hours Lost</th><th className="num">MTBF (h)</th><th className="num">MTTR (h)</th><th className="num">Availability</th><th className="num">PM Done</th><th className="num">Spares</th><th className="num">Labour + Outside</th><th className="num">Total</th></tr></thead>
        <tbody>{a.rows.length ? a.rows.map((r: any) => <tr key={r.machine_id}><td><b>{r.code}</b><small>{r.name}</small></td><td>{r.criticality}</td><td className="num">{r.breakdowns || ''}</td><td className="num">{r.downtime_hours || ''}</td><td className="num">{r.mtbf ?? '—'}</td><td className="num">{r.mttr ?? '—'}</td>
          <td className="num">{r.availability != null ? r.availability + '%' : ''}</td><td className="num">{r.preventive_done || ''}</td><td className="num">{amt(r.spares_cost)}</td><td className="num">{amt(r.labour_cost + r.outside_cost)}</td><td className="num">{amt(r.total_cost)}</td></tr>)
          : <tr><td colSpan={11} className="empty">No machines yet.</td></tr>}</tbody></table></div></div>
      <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Causes of Breakdown</h2><div className="tw"><table className="rp"><thead><tr><th>Cause</th><th className="num">Times</th><th className="num">Hours Lost</th></tr></thead>
        <tbody>{a.causes.length ? a.causes.map((x: any) => <tr key={x.cause}><td>{x.cause}</td><td className="num">{x.count}</td><td className="num">{x.hours}</td></tr>) : <tr><td colSpan={3} className="empty">No breakdowns in the period.</td></tr>}</tbody></table></div></div></div>
        <div className="col view"><div className="cd"><h2 data-sn="2">Spares Used</h2><div className="tw"><table className="rp"><thead><tr><th>Spare</th><th className="num">Qty</th><th className="num">Value</th></tr></thead>
          <tbody>{a.spares.length ? a.spares.map((x: any) => <tr key={x.item}><td>{x.item}</td><td className="num">{x.qty}</td><td className="num">{amt(x.value)}</td></tr>) : <tr><td colSpan={3} className="empty">No spares issued in the period.</td></tr>}</tbody></table></div></div></div></div></>}
  </>;
}
