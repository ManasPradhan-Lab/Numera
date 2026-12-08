// TSH-01 TSG1 My Week: weekly timesheet grid across projects (and task), helpdesk tickets and activities, with a running timer.
// TSH-02 TSA1 Timesheet Approvals: weeks to approve or send back, who has not submitted last week, settings.
// TSH-03 TSU1 Utilisation: available, logged and billable hours per person, by project / customer / activity, cost of time.
import { useEffect, useRef, useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { TSG1: 'My Week', TSA1: 'Timesheet Approvals', TSU1: 'Utilisation' };
const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEK: Record<string, [string, string]> = { submitted: ['Submitted', 'warn'], approved: ['Approved', 'ok'], rejected: ['Sent back', 'bad'] };
const addDays = (s: string, n: number) => new Date(Date.parse(s + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const when = (s?: string | null) => s ? `${ddmmyyyy(s.slice(0, 10))} ${s.slice(11, 16)}` : '';
const h2 = (n: number) => n ? String(Math.round(n * 100) / 100) : '';
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;

export function TimeGridScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'TSG1';
  return <div><div className="path">Helpdesk › Timesheets › <b>{TABS[t]}</b></div>{t === 'TSG1' && <TsxWeek {...c} />}{t === 'TSA1' && <TsxApprovals {...c} />}{t === 'TSU1' && <TsxUtilisation {...c} />}</div>;
}

function TsxElapsed({ since }: { since: string }) {
  const [now, setNow] = useState(Date.now()); useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  const s = Math.max(0, Math.floor((now - Date.parse(since)) / 1000)); return <b className="mono">{String(Math.floor(s / 3600)).padStart(2, '0')}:{String(Math.floor(s / 60) % 60).padStart(2, '0')}:{String(s % 60).padStart(2, '0')}</b>;
}

function TsxWeek({ go, toast }: Ctx) {
  const [start, setStart] = useState(''); const [user, setUser] = useState('');
  const { data: d, reload } = useLoad<any>(`/api/tsx/week?start=${start}${user ? '&user=' + user : ''}`);
  const [lines, setLines] = useState<any[]>([]); const [dirty, setDirty] = useState(false); const [msg, setMsg] = useState('');
  const [add, setAdd] = useState({ kind: 'project', pick: '' }); const [tm, setTm] = useState({ pick: '', note: '' });
  const grid = useRef<HTMLTableElement>(null);
  useEffect(() => { if (d) { setLines(d.lines.map((l: any) => ({ ...l, cells: l.cells.map(h2) }))); setDirty(false); } }, [d]);
  if (!d) return <p className="note">Loading…</p>;
  const mine = !user || user === d.me; const locked = !mine || (d.week && d.week.status !== 'rejected');
  const opts: [string, string, any][] = [
    ...d.options.projects.flatMap((p: any) => [[`project:${p.id}:`, p.name, { kind: 'project', id: p.id, task_id: null }], ...p.tasks.map((t: any) => [`project:${p.id}:${t.id}`, `${p.name} › ${t.name}`, { kind: 'project', id: p.id, task_id: t.id }])]),
    ...d.options.tickets.map((t: any) => [`ticket:${t.id}`, `${t.number} ${t.subject}`, { kind: 'ticket', id: t.id }]),
    ...d.options.activities.map((a: string) => [`activity:${a}`, a, { kind: 'activity', activity: a }])];
  const kinds: Record<string, string> = { project: 'Project', ticket: 'Ticket', activity: 'Activity' };
  const pick = (k: string) => opts.find(o => o[0] === k);
  const addLine = () => { const o = pick(add.pick); if (!o) return; if (lines.some(l => l.key === o[0])) { setMsg('That line is already in the week'); return; }
    setLines([...lines, { key: o[0], ...o[2], label: o[1], billable: o[2].kind !== 'activity', cells: ['', '', '', '', '', '', ''], locked: [false, false, false, false, false, false, false], notes: [] }]); setAdd({ ...add, pick: '' }); setDirty(true);
    setTimeout(() => (grid.current?.querySelector(`tr:nth-last-child(1) input`) as HTMLInputElement | null)?.focus(), 50); };
  const setCell = (i: number, dd: number, v: string) => { const ls = [...lines]; ls[i] = { ...ls[i], cells: ls[i].cells.map((x: string, k: number) => k === dd ? v : x) }; setLines(ls); setDirty(true); };
  const move = (e: React.KeyboardEvent<HTMLInputElement>, i: number, dd: number) => {
    const to = e.key === 'ArrowUp' ? [i - 1, dd] : e.key === 'ArrowDown' || e.key === 'Enter' ? [i + 1, dd] : null; if (!to) return; e.preventDefault();
    (grid.current?.querySelector(`input[data-c="${to[0]}-${to[1]}"]`) as HTMLInputElement | null)?.focus(); };
  const save = async () => { setMsg(''); try { const r = await send('PUT', '/api/tsx/week', { start: d.start, lines: lines.map(l => ({ kind: l.kind, id: l.id, task_id: l.task_id, activity: l.activity, billable: l.billable, cells: l.cells.map((x: string) => Number(x) || 0) })) });
    toast(r.changed ? 'Week saved' : 'No changes'); reload(); } catch (e: any) { setMsg(e.message); } };
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { const r = await fn(); toast(typeof m === 'string' ? m : ''); reload(); return r; } catch (e: any) { setMsg(e.message); } };
  const tot = (dd: number) => lines.reduce((s, l) => s + (Number(l.cells[dd]) || 0), 0); const total = [0, 1, 2, 3, 4, 5, 6].reduce((s, k) => s + tot(k), 0);
  const exp = () => csv(`Timesheet ${d.start}`, [['Line', 'Kind', ...d.days, 'Total'], ...lines.map(l => [l.label + (l.sub ? ' › ' + l.sub : ''), kinds[l.kind], ...l.cells.map((x: string) => Number(x) || 0), l.cells.reduce((s: number, x: string) => s + (Number(x) || 0), 0)])]);
  return <>
    <div className="ph"><div><h1>My Week</h1><p>Hours for {ddmmyyyy(d.days[0])} to {ddmmyyyy(d.days[6])} on projects, helpdesk tickets and other work. Arrow keys and Enter move between cells; Ctrl+S saves. Expected {d.target} hours a week.</p></div>
      <div className="tools rp-bar">{d.people && <label className="rp-d"><span>Person</span><select className="in" value={user || d.me} onChange={e => setUser(e.target.value === d.me ? '' : e.target.value)}>{d.people.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
        <button className="btn" onClick={() => setStart(addDays(d.start, -7))}>‹ Week</button><button className="btn" onClick={() => setStart('')}>This Week</button><button className="btn" onClick={() => setStart(addDays(d.start, 7))}>Week ›</button>
        <button className="btn" onClick={exp}>Export</button></div></div>
    <Tabs t="TSG1" go={go} />
    {mine && <div className="cd"><h2 data-sn="2">Timer</h2>
      {d.timer ? <div className="foot"><span>Running on <b>{d.timer.label}</b>{d.timer.note ? ` · ${d.timer.note}` : ''} · <TsxElapsed since={d.timer.started} /></span><span className="r"></span>
          <button className="btn" onClick={() => run(() => send('DELETE', '/api/tsx/timer'), 'Timer discarded')}>Discard</button><button className="btn p" onClick={() => run(async () => { const r = await send('POST', '/api/tsx/timer/stop'); toast(r.skipped ? `Not logged: ${r.skipped}` : `${r.hours} h logged`); }, '')}>Stop and Log</button></div>
        : <div className="fg"><label className="fld"><span>Work On</span><select className="in" value={tm.pick} onChange={e => setTm({ ...tm, pick: e.target.value })}><option value="">Choose…</option>{opts.map(o => <option key={o[0]} value={o[0]}>{kinds[o[2].kind]}: {o[1]}</option>)}</select></label>
          <label className="fld wide"><span>Note</span><input className="in" value={tm.note} onChange={e => setTm({ ...tm, note: e.target.value })} /></label>
          <div className="foot"><span className="r"></span><button className="btn p" disabled={!tm.pick} onClick={() => run(() => send('POST', '/api/tsx/timer/start', { ...pick(tm.pick)![2], note: tm.note }), 'Timer started')}>Start Timer</button></div></div>}</div>}
    <div className="cd" onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); if (!locked && dirty) save(); } }}><h2 data-sn="1">Week {ddmmyyyy(d.days[0])}{d.week && <> · <span className={'pill ' + WEEK[d.week.status][1]}>{WEEK[d.week.status][0]}</span></>}</h2>
      {d.week?.status === 'rejected' && d.week.note && <p className="note">Sent back{d.week.decided_by ? ` by ${d.week.decided_by}` : ''}: {d.week.note}</p>}
      <div className="tw"><table className="rp tsg" ref={grid}><thead><tr><th>Line</th>{d.days.map((x: string, k: number) => <th key={x} className={'num' + (x === d.today ? ' today' : '')}>{DAY[k]}<small>{x.slice(8, 10)}-{x.slice(5, 7)}</small></th>)}<th className="num">Total</th></tr></thead>
        <tbody>{lines.map((l, i) => <tr key={l.key}><td>{l.label}{l.sub && <small>{l.sub}</small>}<small>{kinds[l.kind]}{l.kind !== 'activity' && !l.billable ? ' · not billable' : ''}</small></td>
          {l.cells.map((v: string, k: number) => <td key={k} className="num"><input className="in num" data-c={`${i}-${k}`} inputMode="decimal" value={v} disabled={locked || l.locked[k] || d.days[k] > d.today} aria-label={`${l.label} ${DAY[k]}`}
            title={l.locked[k] ? 'Billed' : undefined} onChange={e => setCell(i, k, e.target.value)} onKeyDown={e => move(e, i, k)} /></td>)}
          <td className="num"><b>{h2(l.cells.reduce((s: number, x: string) => s + (Number(x) || 0), 0))}</b></td></tr>)}
          {!lines.length && <tr><td colSpan={9} className="empty">No time this week yet. Add a line below or start the timer.</td></tr>}
          <tr className="tot"><td><b>Total</b></td>{[0, 1, 2, 3, 4, 5, 6].map(k => <td key={k} className="num"><b>{h2(tot(k))}</b></td>)}<td className="num"><b>{h2(total)}</b></td></tr></tbody></table></div>
      {!locked && <div className="fg"><label className="fld"><span>Add</span><select className="in" value={add.kind} onChange={e => setAdd({ kind: e.target.value, pick: '' })}>{Object.entries(kinds).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld wide"><span>{kinds[add.kind]}</span><select className="in" value={add.pick} onChange={e => setAdd({ ...add, pick: e.target.value })} onKeyDown={e => e.key === 'Enter' && addLine()}><option value="">Choose…</option>{opts.filter(o => o[2].kind === add.kind).map(o => <option key={o[0]} value={o[0]}>{o[1]}</option>)}</select></label>
        <div className="foot"><span className="r"></span><button className="btn" disabled={!add.pick} onClick={addLine}>Add Line</button></div></div>}
      <Err msg={msg} />
      <div className="foot"><span className="note">{h2(total) || 0} of {d.target} h</span><span className="r"></span>
        {mine && !locked && <button className="btn" disabled={dirty || !d.total || addDays(d.start, 4) > d.today} title={dirty ? 'Save first' : undefined} onClick={() => run(() => send('POST', '/api/tsx/week/submit', { start: d.start }), d.approvals ? 'Week submitted for approval' : 'Week submitted')}>Submit Week</button>}
        {!locked && <button className="btn p" disabled={!dirty} onClick={save}>Save Week</button>}</div></div>
  </>;
}

// UX-54: a person who approves nobody sees a plain note, not an error.
function NotApprover({ err, go }: { err: string; go: (k: string) => void }) {
  if (!/approver/i.test(err)) return <ul className="errs"><li>{err}</li></ul>;
  return <div className="cd"><p className="note">This page is for the person who approves timesheets: the owner, an accountant, or the approver named in the timesheet settings. Your own hours are in My Week.</p>
    <div className="foot"><span className="r"></span><button className="btn p" onClick={() => go('TSG1')}>Open My Week</button></div></div>;
}
function TsxApprovals({ go, toast }: Ctx) {
  const { data: d, err, reload } = useLoad<any>('/api/tsx/approvals'); const [open, setOpen] = useState<string | null>(null); const [note, setNote] = useState(''); const [msg, setMsg] = useState(''); const [s, setS] = useState<any>(null);
  useEffect(() => { if (d && !s) setS({ ...d.settings, activities: d.settings.activities.join(', '), approver_id: d.settings.approver_id || '' }); }, [d]);
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { await fn(); toast(m); setNote(''); setOpen(null); reload(); } catch (e: any) { setMsg(e.message); } };
  if (err) return <><div className="ph"><div><h1>Timesheet Approvals</h1></div></div><Tabs t="TSA1" go={go} /><NotApprover err={err} go={go} /></>;
  if (!d) return <p className="note">Loading…</p>;
  return <>
    <div className="ph"><div><h1>Timesheet Approvals</h1><p>Weeks people have submitted. Approving locks the week; sending it back with a note lets the person correct and submit again.</p></div></div>
    <Tabs t="TSA1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Weeks</h2><div className="tw"><table className="rp"><thead><tr><th>Person</th><th>Week of</th><th className="num">Hours</th><th>Status</th><th></th></tr></thead>
      <tbody>{d.weeks.length ? d.weeks.map((w: any) => <><tr key={w.id} className="click" tabIndex={0} onClick={() => setOpen(open === w.id ? null : w.id)} onKeyDown={e => e.key === 'Enter' && setOpen(open === w.id ? null : w.id)}>
        <td>{w.person}</td><td>{ddmmyyyy(w.week_start)}<small>submitted {when(w.submitted)}</small></td><td className="num">{w.hours}</td><td><span className={'pill ' + WEEK[w.status][1]}>{WEEK[w.status][0]}</span>{w.decided_by && <small>{w.decided_by}</small>}</td><td>{w.note && <small>{w.note}</small>}</td></tr>
        {open === w.id && <tr key={w.id + 'x'}><td colSpan={5}><div className="tw"><table className="rp"><tbody>{(w.lines || []).map((l: any) => <tr key={l.label}><td>{l.label}</td><td className="num">{l.hours}</td><td>{l.billable ? '' : <small>not billable</small>}</td></tr>)}</tbody></table></div>
          {w.status === 'submitted' && <div className="fg"><label className="fld wide"><span>Note (needed to send back)</span><input className="in" autoFocus value={note} onChange={e => setNote(e.target.value)} /></label>
            <div className="foot"><span className="r"></span><button className="btn" onClick={() => run(() => send('POST', `/api/tsx/approvals/${w.id}/reject`, { note }), 'Sent back')}>Send Back</button><button className="btn p" onClick={() => run(() => send('POST', `/api/tsx/approvals/${w.id}/approve`), 'Approved')}>Approve</button></div></div>}
          {w.status === 'approved' && <div className="foot"><span className="r"></span><button className="btn" onClick={() => run(() => send('POST', `/api/tsx/approvals/${w.id}/reject`, { note: note || 'Reopened for correction' }), 'Reopened')}>Reopen</button></div>}</td></tr>}</>)
        : <tr><td colSpan={5} className="empty">No weeks submitted yet.</td></tr>}</tbody></table></div><Err msg={msg} /></div></div>
      <div className="col view">
        <div className="cd"><h2 data-sn="2">Last Week Not Done · {ddmmyyyy(d.last_week)}</h2><div className="tw"><table className="rp"><tbody>{d.missing.length ? d.missing.map((m: any) => <tr key={m.id}><td>{m.name}</td><td className="num">{m.hours} h</td><td>{m.status ? <span className={'pill ' + WEEK[m.status][1]}>{WEEK[m.status][0]}</span> : <span className="pill mute">Not submitted</span>}</td></tr>)
          : <tr><td className="empty">Everyone has submitted last week.</td></tr>}</tbody></table></div></div>
        {s && <div className="cd"><h2 data-sn="3">Settings</h2><div className="fg">
          <label className="fld wide"><span>Activities (comma separated)</span><input className="in" value={s.activities} onChange={e => setS({ ...s, activities: e.target.value })} /></label>
          <label className="fld"><span>Expected Hours a Week</span><input className="in num" inputMode="decimal" value={s.week_hours} onChange={e => setS({ ...s, week_hours: e.target.value })} /></label>
          <label className="fld"><span>Approver (besides owner, accountant)</span><select className="in" value={s.approver_id} onChange={e => setS({ ...s, approver_id: e.target.value })}><option value="">None</option>{d.people.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label className="chkl"><input type="checkbox" checked={s.approvals} onChange={e => setS({ ...s, approvals: e.target.checked })} />Weeks need approval</label></div>
          <div className="foot"><span className="r"></span><button className="btn p" onClick={() => run(() => send('PUT', '/api/tsx/settings', { ...s, week_hours: Number(s.week_hours) }), 'Settings saved')}>Save</button></div></div>}</div></div>
  </>;
}

function TsxUtilisation({ go }: Ctx) {
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const { data: d, err } = useLoad<any>(`/api/tsx/utilisation?from=${from}&to=${to}`);
  const pc = (x: number | null) => x == null ? '–' : `${x}%`; const K: Record<string, string> = { project: 'Project', ticket: 'Helpdesk customer', activity: 'Activity' };
  if (err) return <><div className="ph"><div><h1>Utilisation</h1></div></div><Tabs t="TSU1" go={go} /><NotApprover err={err} go={go} /></>;
  if (!d) return <p className="note">Loading…</p>;
  const T = d.total; const cost = T.cost != null;
  const exp = () => csv(`Utilisation ${d.from} to ${d.to}`, [['Person', 'Available', 'Logged', 'Projects', 'Tickets', 'Activities', 'Billable', 'Non-billable', 'Logged %', 'Utilisation %', ...(cost ? ['Cost'] : [])],
    ...d.people.map((p: any) => [p.name, p.available, p.logged, p.project, p.ticket, p.activity, p.billable, p.non_billable, p.logged_pct ?? '', p.utilisation_pct ?? '', ...(cost ? [p.cost] : [])])]);
  return <>
    <div className="ph"><div><h1>Utilisation</h1><p>{ddmmyyyy(d.from)} to {ddmmyyyy(d.to)} ({d.days} days): hours each person could work ({d.week_hours} a week, pro rata), what they logged, and the billable share. Activities never count as billable.</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>From</span><DateInput className="in" value={from || d.from} onChange={e => setFrom(e.target.value)} /></label><label className="rp-d"><span>To</span><DateInput className="in" value={to || d.to} onChange={e => setTo(e.target.value)} /></label>
        <button className="btn" onClick={exp}>Export CSV</button></div></div>
    <Tabs t="TSU1" go={go} />
    <section className="kp"><div><small>Available</small><b>{T.available} h</b></div><div><small>Logged</small><b>{T.logged} h · {pc(T.logged_pct)}</b></div><div><small>Billable</small><b>{T.billable} h</b></div><div><small>Utilisation</small><b>{pc(T.utilisation_pct)}</b></div>{cost && <div><small>Cost of Time</small><b>{amt(T.cost) || '0'}</b></div>}</section>
    <div className="cd"><h2 data-sn="1">People</h2><div className="tw"><table className="rp"><thead><tr><th>Person</th><th className="num">Available</th><th className="num">Logged</th><th className="num">Projects</th><th className="num">Tickets</th><th className="num">Activities</th><th className="num">Billable</th><th className="num">Logged %</th><th className="num">Utilisation</th>{cost && <th className="num">Cost</th>}</tr></thead>
      <tbody>{d.people.length ? d.people.map((p: any) => <tr key={p.id}><td>{p.name}</td><td className="num">{p.available}</td><td className="num">{p.logged}</td><td className="num">{h2(p.project)}</td><td className="num">{h2(p.ticket)}</td><td className="num">{h2(p.activity)}</td><td className="num">{h2(p.billable)}</td>
        <td className="num">{pc(p.logged_pct)}</td><td className="num"><span className={'pill ' + ((p.utilisation_pct ?? 0) >= 70 ? 'ok' : (p.utilisation_pct ?? 0) >= 40 ? 'warn' : 'bad')}>{pc(p.utilisation_pct)}</span></td>{cost && <td className="num">{amt(p.cost)}</td>}</tr>)
        : <tr><td colSpan={cost ? 10 : 9} className="empty">No time logged in these dates.</td></tr>}</tbody></table></div></div>
    <div className="cd"><h2 data-sn="2">Where the Time Went</h2><div className="tw"><table className="rp"><thead><tr><th>Project, customer or activity</th><th>Kind</th><th className="num">Hours</th><th className="num">Billable</th><th className="num">People</th></tr></thead>
      <tbody>{d.by.length ? d.by.map((b: any) => <tr key={b.kind + b.label}><td>{b.label}</td><td>{K[b.kind]}</td><td className="num">{h2(b.hours)}</td><td className="num">{h2(b.billable)}</td><td className="num">{b.people}</td></tr>)
        : <tr><td colSpan={5} className="empty">Nothing yet.</td></tr>}</tbody></table></div></div>
  </>;
}
