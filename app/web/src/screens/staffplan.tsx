// STP-01..05 Staff Planning (HRMS menu): SPB1 planning board (people by day, open shifts, conflicts, copy week, templates,
// auto-plan, publish, push to the HRMS roster), SPO1 shift requests (take, swap, drop), SPM1 shift templates, SPY1 my
// schedule (the signed-in employee), SPA1 planning analysis (hours, capacity, cost, attendance), SPS1 roles and staff.
// One screen key 'pln'; each menu code is a tab. Rows and board cells open with Enter as well as a click.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TITLES: Record<string, string> = { SPB1: 'Planning Board', SPO1: 'Shift Requests', SPM1: 'Shift Templates', SPY1: 'My Schedule', SPA1: 'Planning Analysis', SPS1: 'Planning Roles and Staff' };
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ASK: Record<string, string> = { take: 'Take open shift', swap: 'Swap to someone', drop: 'Give up shift' };
const RST: Record<string, [string, string]> = { pending: ['Waiting', 'warn'], approved: ['Approved', 'ok'], rejected: ['Refused', 'bad'], withdrawn: ['Withdrawn', 'mute'], draft: ['Draft', 'warn'], published: ['Published', 'ok'] };
const Pill = ({ s }: { s: string }) => { const [n, k] = RST[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Head = ({ title, text, children }: { title: string; text: string; children?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div><div className="tools rp-bar">{children}</div></div>;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const monday = (d: string) => addDays(d, -((new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7));
const dow = (d: string) => new Date(d + 'T12:00:00Z').getUTCDay();
const dm = (d: string) => `${DOW[dow(d)]} ${d.slice(8, 10)}-${d.slice(5, 7)}`;
const rs = (n: number | null | undefined) => n == null ? '' : '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const row = (fn: () => void) => ({ className: 'click', tabIndex: 0, onClick: fn, onKeyDown: (e: any) => { if (e.key === 'Enter') { e.preventDefault(); fn(); } } });
const useLists = () => useLoad<any>('/api/pln/lists');

export function PlnScreens(c: Ctx) {
  const t = c.tab && TITLES[c.tab] ? c.tab : 'SPB1';
  return <div><div className="path">HRMS › Staff Planning › <b>{TITLES[t]}</b></div>
    {t === 'SPB1' && <PlnBoard {...c} />}{t === 'SPO1' && <PlnRequests {...c} />}{t === 'SPM1' && <PlnTemplates {...c} />}
    {t === 'SPY1' && <PlnMine {...c} />}{t === 'SPA1' && <PlnAnalysis {...c} />}{t === 'SPS1' && <PlnStaff {...c} />}</div>;
}

// ---------- one shift: add or change ----------
function PlnShift({ s0, L, toast, onDone, onClose }: { s0: any; L: any; toast: (s: string) => void; onDone: () => void; onClose: () => void }) {
  const [f, setF] = useState<any>({ employee_id: '', role_id: '', from: '09:00', to: '18:00', break_min: 60, work_kind: 'other', work_id: '', work_label: '', note: '', hr_shift_id: '', copies: 1, force: false, ...s0 });
  const [msg, setMsg] = useState(''); const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const hr = (id: string) => { const x = L.hr_shifts.find((s: any) => s.id === id); setF({ ...f, hr_shift_id: id, ...(x ? { from: x.starts, to: x.ends, break_min: x.break_min } : {}) }); };
  const save = async () => { setMsg(''); try {
    const r = await send(f.id ? 'PUT' : 'POST', f.id ? `/api/pln/shifts/${f.id}` : '/api/pln/shifts', { ...f, employee_id: f.employee_id || null, role_id: f.role_id || null, work_id: f.work_id || null, hr_shift_id: f.hr_shift_id || null });
    toast((f.id ? 'Shift changed' : (r.ids?.length > 1 ? `${r.ids.length} open shifts added` : 'Shift added')) + (r.warnings?.length ? `. Note: ${r.warnings.join('; ')}` : '')); onDone(); } catch (e: any) { setMsg(e.message); } };
  const del = async () => { setMsg(''); try { await send('DELETE', `/api/pln/shifts/${f.id}`); toast(f.status === 'draft' ? 'Shift removed' : 'Shift cancelled'); onDone(); } catch (e: any) { setMsg(e.message); } };
  const work = L.work[f.work_kind] ?? [];
  return <div className="cd"><h2 data-sn="3">{f.id ? 'Change Shift' : 'New Shift'}</h2><div className="fg">
    <label className="fld"><span>Person</span><select className="in" autoFocus value={f.employee_id ?? ''} onChange={set('employee_id')}><option value="">— Open shift (anyone can take) —</option>{L.people.map((p: any) => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}</select></label>
    <label className="fld"><span>Role</span><select className="in" value={f.role_id ?? ''} onChange={set('role_id')}><option value="">Any</option>{L.roles.filter((r: any) => r.active).map((r: any) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
    <label className="fld"><span>Date</span><DateInput className="in" value={f.date} onChange={({ target: { value: v } }) => setF({ ...f, date: v })} /></label>
    {L.hr_shifts.length > 0 && <label className="fld"><span>HRMS Shift</span><select className="in" value={f.hr_shift_id ?? ''} onChange={e => hr(e.target.value)}><option value="">— Own times —</option>{L.hr_shifts.map((s: any) => <option key={s.id} value={s.id}>{s.code} {s.starts}–{s.ends}</option>)}</select></label>}
    <label className="fld"><span>From</span><input className="in" type="time" value={f.from} onChange={set('from')} /></label>
    <label className="fld"><span>To</span><input className="in" type="time" value={f.to} onChange={set('to')} /></label>
    <label className="fld"><span>Break (Minutes)</span><input className="in num" inputMode="numeric" value={f.break_min} onChange={set('break_min')} /></label>
    <label className="fld"><span>Work</span><select className="in" value={f.work_kind} onChange={e => setF({ ...f, work_kind: e.target.value, work_id: '' })}>{Object.entries(L.kinds).map(([k, n]) => <option key={k} value={k}>{n as string}</option>)}</select></label>
    {work.length > 0 && <label className="fld"><span>Which</span><select className="in" value={f.work_id ?? ''} onChange={e => { const x = work.find((w: any) => w.id === e.target.value); setF({ ...f, work_id: e.target.value, work_label: x?.label ?? f.work_label }); }}><option value="">—</option>{work.map((w: any) => <option key={w.id} value={w.id}>{w.label}</option>)}</select></label>}
    <label className="fld"><span>Label on the Board</span><input className="in" value={f.work_label ?? ''} onChange={set('work_label')} placeholder="Site, counter, team…" /></label>
    <label className="fld wide"><span>Note</span><input className="in" value={f.note ?? ''} onChange={set('note')} /></label>
    {!f.id && !f.employee_id && <label className="fld"><span>How Many Open Shifts</span><input className="in num" inputMode="numeric" value={f.copies} onChange={set('copies')} /></label>}
    <label className="chkl"><input type="checkbox" checked={f.force} onChange={set('force')} /><span>Plan anyway (leave, weekly hours, appointments)</span></label></div>
    {(f.conflicts ?? []).length > 0 && <ul className="errs">{f.conflicts.map((x: any, i: number) => <li key={i}>{x.text}</li>)}</ul>}
    <Err msg={msg} /><div className="foot"><span className="r">{f.status ? <Pill s={f.status} /> : null}</span>{f.id && <button className="btn" onClick={del}>{f.status === 'draft' ? 'Remove' : 'Cancel Shift'}</button>}<button className="btn" onClick={onClose}>Close</button><button className="btn p" onClick={save}>Save</button></div></div>;
}

// ---------- SPB1 ----------
function PlnBoard({ toast }: Ctx) {
  const [week, setWeek] = useState(monday(today())); const [role, setRole] = useState(''); const [sel, setSel] = useState<any>(null); const [msg, setMsg] = useState('');
  const { data: L } = useLists(); const { data: d, reload } = useLoad<any>(`/api/pln/board?week=${week}&role=${role}`);
  const act = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); try { const r = await fn(); toast(m(r)); reload(); } catch (e: any) { setMsg(e.message); } };
  const chip = (s: any) => <div key={s.id} {...row(() => setSel({ ...s, from: s.starts, to: s.ends }))} className={'click pln-chip' + (s.status === 'draft' ? ' draft' : '') + (s.conflicts?.some((x: any) => x.hard) ? ' bad' : s.conflicts?.length ? ' warn' : '')}
    style={{ borderColor: s.color || undefined }} title={(s.conflicts ?? []).map((x: any) => x.text).join('\n')}><b>{s.starts}–{s.ends}</b><small>{[s.role, s.work_label].filter(Boolean).join(' · ')}</small>{s.requests ? <small>{s.requests} request(s)</small> : null}</div>;
  if (!d || !L) return <p className="empty">Loading…</p>;
  return <>
    <Head title="Planning Board" text="Plan who works when, for projects, helpdesk, service visits, rental crews and appointments. Leave, holidays, weekly offs and booked appointments show as clashes. Drafts are seen only here until you publish.">
      <button className="btn" onClick={() => setWeek(addDays(week, -7))}>‹ Week</button><button className="btn" onClick={() => setWeek(monday(today()))}>This Week</button><button className="btn" onClick={() => setWeek(addDays(week, 7))}>Week ›</button>
      <button className="btn p" onClick={() => setSel({ date: week })}>New Shift</button></Head>
    <section className="kp"><div><small>Week of</small><b>{ddmmyyyy(week)}</b></div><div><small>Open Shifts</small><b className={d.open.length ? 'neg-t' : ''}>{d.open.length}</b></div><div><small>Drafts (Not Published)</small><b>{d.drafts}</b></div><div><small>Clashes</small><b className={d.problems ? 'neg-t' : ''}>{d.problems}</b></div>
      <div><small>Planned Hours</small><b>{d.rows.reduce((a: number, r: any) => a + r.hours, 0).toFixed(1)}</b></div></section>
    <div className="fg"><label className="fld"><span>Role</span><select className="in" value={role} onChange={e => setRole(e.target.value)}><option value="">All roles</option>{L.roles.map((r: any) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
      <div className="fld"><span>&nbsp;</span><div className="tools">
        <button className="btn" onClick={() => act(() => send('POST', '/api/pln/copy-week', { from_week: addDays(week, -7), to_week: week }), r => `${r.made} shifts copied from last week${r.opened ? `, ${r.opened} left open (person not free)` : ''}`)}>Copy Last Week</button>
        <button className="btn" onClick={() => act(() => send('POST', '/api/pln/templates/generate', { week }), r => `${r.made} shifts made from templates`)}>From Templates</button>
        <button className="btn" onClick={() => act(() => send('POST', '/api/pln/auto-plan', { week, role: role || null }), r => `${r.filled} open shifts filled${r.still_open ? `, ${r.still_open} still open` : ''}`)}>Auto-Plan Open Shifts</button>
        <button className="btn p" disabled={!d.drafts} onClick={() => act(() => send('POST', '/api/pln/publish', { week }), r => `${r.published} shifts published. Told on WhatsApp ${r.told.whatsapp}, e-mail ${r.told.email}${r.told.none ? `, ${r.told.none} with no contact` : ''}`)}>Publish and Tell Staff</button>
        <button className="btn" onClick={() => act(() => send('POST', '/api/pln/push-roster', { week }), r => `${r.written} days written to the HRMS roster${r.skipped ? `; ${r.skipped} shifts have no HRMS shift` : ''}`)}>Push to HRMS Roster</button></div></div></div>
    <Err msg={msg} />
    <div className={'ent' + (sel ? ' plm' : ' solo')}><div className="col view"><div className="cd"><h2 data-sn="1">Week of {ddmmyyyy(week)}</h2><div className="tw"><table className="rp pln-board">
      <thead><tr><th>Person</th>{d.days.map((x: string) => <th key={x} className={(x === today() ? 'today ' : '') + (d.holidays.includes(x) ? 'pln-hol' : '')}>{dm(x)}{d.holidays.includes(x) ? <small>Holiday</small> : null}</th>)}<th className="num">Hours</th></tr></thead>
      <tbody><tr className="pln-open"><td><b>Open Shifts</b><small>Anyone in the role can take</small></td>{d.days.map((x: string) => <td key={x}>{d.open.filter((s: any) => s.date === x).map(chip)}</td>)}<td className="num">{d.open.length || ''}</td></tr>
        {d.rows.map((p: any) => <tr key={p.id}><td><b>{p.name}</b><small>{p.code}{p.cost != null ? ` · ${rs(p.cost)}` : ''}</small></td>
          {d.days.map((x: string) => { const off = (p.weekly_off ?? []).includes(dow(x)); const lv = p.leave.includes(x); const mine = d.shifts.filter((s: any) => s.employee_id === p.id && s.date === x);
            return <td key={x} className={lv ? 'pln-leave' : off ? 'pln-off' : ''} tabIndex={0} aria-label={`${p.name} ${dm(x)}`} onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) setSel({ employee_id: p.id, date: x }); }}
              onDoubleClick={() => setSel({ employee_id: p.id, date: x })}>{lv && <small>Leave</small>}{off && !lv && <small>Weekly off</small>}{mine.map(chip)}
              {!mine.length && !lv && <button className="apt-add" aria-label={`Add shift for ${p.name} on ${dm(x)}`} onClick={() => setSel({ employee_id: p.id, date: x })}>+</button>}</td>; })}
          <td className={'num' + (p.hours > p.max_week_hours ? ' neg-t' : '')}>{p.hours}<small>of {p.max_week_hours}</small></td></tr>)}
        {!d.rows.length && <tr><td colSpan={9} className="empty">No staff to plan. Add employees in HRMS, then roles in SPS1.</td></tr>}</tbody></table></div>
      <p className="note">Enter or double-click a day to add a shift; Enter on a shift to change it. Red: clash that blocks; amber: a warning. Dashed: draft.</p></div></div>
      {sel && <div className="col view"><PlnShift key={sel.id ?? `${sel.employee_id}${sel.date}`} s0={sel} L={L} toast={toast} onDone={() => { setSel(null); reload(); }} onClose={() => setSel(null)} /></div>}</div>
  </>;
}

// ---------- SPO1 ----------
function PlnRequests({ toast }: Ctx) {
  const [st, setSt] = useState('pending'); const { data, reload } = useLoad<any[]>(`/api/pln/requests?status=${st}`); const [ans, setAns] = useState<Record<string, string>>({}); const [msg, setMsg] = useState('');
  const decide = async (id: string, approve: boolean) => { setMsg(''); try { await send('POST', `/api/pln/requests/${id}/decide`, { approve, answer: ans[id] || '' }); toast(approve ? 'Approved; the board is updated' : 'Refused'); reload(); } catch (e: any) { setMsg(e.message); } };
  return <>
    <Head title="Shift Requests" text="Staff ask to take an open shift, swap a shift to a colleague or give one up, from My Schedule (SPY1) or the phone. Approving checks leave, overlaps and weekly hours again.">
      <select className="in" aria-label="Show" value={st} onChange={e => setSt(e.target.value)}><option value="pending">Waiting</option><option value="approved">Approved</option><option value="rejected">Refused</option><option value="">All</option></select></Head>
    <Err msg={msg} />
    <div className="cd"><h2 data-sn="1">Requests</h2><div className="tw"><table className="rp"><thead><tr><th>Asked</th><th>Who</th><th>Asks To</th><th>Shift</th><th>Note</th><th>Status</th><th>Answer</th><th></th></tr></thead>
      <tbody>{(data ?? []).map(q => <tr key={q.id}><td>{ddmmyyyy(q.asked.slice(0, 10))} {q.asked.slice(11)}</td><td>{q.person}</td><td>{ASK[q.kind]}{q.to_name ? <small>to {q.to_name}</small> : null}</td>
        <td>{dm(q.date)} {q.starts}–{q.ends}<small>{[q.role, q.work_label].filter(Boolean).join(' · ')}</small></td><td>{q.note ?? ''}</td><td><Pill s={q.status} /></td>
        <td>{q.status === 'pending' ? <input className="in" aria-label="Answer" value={ans[q.id] ?? ''} onChange={e => setAns({ ...ans, [q.id]: e.target.value })} /> : q.answer ?? ''}</td>
        <td>{q.status === 'pending' && <><button className="btn p" onClick={() => decide(q.id, true)}>Approve</button> <button className="btn" onClick={() => decide(q.id, false)}>Refuse</button></>}</td></tr>)}
        {!data?.length && <tr><td colSpan={8} className="empty">No requests.</td></tr>}</tbody></table></div></div>
  </>;
}

// ---------- SPM1 ----------
function PlnTemplates({ toast }: Ctx) {
  const { data: L } = useLists(); const { data, reload } = useLoad<any[]>('/api/pln/templates'); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const blank = { name: '', role_id: '', dows: [1, 2, 3, 4, 5, 6], starts: '09:00', ends: '18:00', break_min: 60, need: 1, work_kind: 'other', work_id: '', work_label: '', employee_id: '', active: true };
  const save = async () => { setMsg(''); try { await send(f.id ? 'PUT' : 'POST', f.id ? `/api/pln/templates/${f.id}` : '/api/pln/templates', { ...f, role_id: f.role_id || null, work_id: f.work_id || null, employee_id: f.employee_id || null }); toast('Template saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  if (!L) return <p className="empty">Loading…</p>;
  return <>
    <Head title="Shift Templates" text="Shifts that repeat every week: the morning counter, the night guard, two technicians for the service van. From Templates on the board makes the week's shifts; the usual person gets it when free, else it stays open.">
      <button className="btn p" onClick={() => setF(blank)}>New Template</button></Head>
    <div className={'ent' + (f ? ' plm' : ' solo')}><div className="col view"><div className="cd"><h2 data-sn="1">Templates</h2><div className="tw"><table className="rp"><thead><tr><th>Name</th><th>Days</th><th>Time</th><th>Role</th><th className="num">People</th><th>Usual Person</th><th>Work</th><th>Status</th></tr></thead>
      <tbody>{(data ?? []).map(t => <tr key={t.id} {...row(() => setF({ ...t, role_id: t.role_id ?? '', work_id: t.work_id ?? '', employee_id: t.employee_id ?? '' }))}><td>{t.name}</td><td>{t.dows.map((x: number) => DOW[x]).join(' ')}</td><td className="mono">{t.starts}–{t.ends}</td><td>{t.role ?? ''}</td><td className="num">{t.need}</td><td>{t.person ?? ''}</td><td>{L.kinds[t.work_kind]}{t.work_label ? <small>{t.work_label}</small> : null}</td><td>{t.active ? 'Active' : 'Off'}</td></tr>)}
        {!data?.length && <tr><td colSpan={8} className="empty">No templates yet.</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? f.name : 'New Template'}</h2><div className="fg">
        <label className="fld"><span>Name</span><input className="in" autoFocus value={f.name} onChange={set('name')} /></label>
        <label className="fld"><span>Role</span><select className="in" value={f.role_id} onChange={set('role_id')}><option value="">Any</option>{L.roles.map((r: any) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <div className="fld wide"><span>Days</span><div className="tools">{DOW.map((n, i) => <label key={n} className="chkl"><input type="checkbox" checked={f.dows.includes(i)} onChange={e => setF({ ...f, dows: e.target.checked ? [...f.dows, i] : f.dows.filter((x: number) => x !== i) })} /><span>{n}</span></label>)}</div></div>
        <label className="fld"><span>From</span><input className="in" type="time" value={f.starts} onChange={set('starts')} /></label>
        <label className="fld"><span>To</span><input className="in" type="time" value={f.ends} onChange={set('ends')} /></label>
        <label className="fld"><span>Break (Minutes)</span><input className="in num" value={f.break_min} onChange={set('break_min')} /></label>
        <label className="fld"><span>People Needed</span><input className="in num" value={f.need} onChange={set('need')} /></label>
        {Number(f.need) === 1 && <label className="fld"><span>Usual Person</span><select className="in" value={f.employee_id} onChange={set('employee_id')}><option value="">— Leave open —</option>{L.people.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
        <label className="fld"><span>Work</span><select className="in" value={f.work_kind} onChange={e => setF({ ...f, work_kind: e.target.value, work_id: '' })}>{Object.entries(L.kinds).map(([k, n]) => <option key={k} value={k}>{n as string}</option>)}</select></label>
        {(L.work[f.work_kind] ?? []).length > 0 && <label className="fld"><span>Which</span><select className="in" value={f.work_id} onChange={set('work_id')}><option value="">—</option>{L.work[f.work_kind].map((w: any) => <option key={w.id} value={w.id}>{w.label}</option>)}</select></label>}
        <label className="fld"><span>Label on the Board</span><input className="in" value={f.work_label ?? ''} onChange={set('work_label')} /></label>
        <label className="chkl"><input type="checkbox" checked={f.active} onChange={set('active')} /><span>Active</span></label></div>
        <Err msg={msg} /><div className="foot"><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- SPY1 ----------
function PlnMine({ toast }: Ctx) {
  const [week, setWeek] = useState(monday(today())); const { data: d, reload, err: error } = useLoad<any>(`/api/me/schedule?week=${week}`);
  const [ask, setAsk] = useState<any>(null); const [msg, setMsg] = useState('');
  const go = async () => { setMsg(''); try { await send('POST', '/api/me/shift-requests', ask); toast('Request sent to your manager'); setAsk(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const withdraw = async (id: string) => { try { await send('POST', `/api/me/shift-requests/${id}/withdraw`, {}); toast('Withdrawn'); reload(); } catch (e: any) { setMsg(e.message); } };
  if (error) return <div className="cd"><p className="empty">{error}</p></div>;
  if (!d) return <p className="empty">Loading…</p>;
  return <>
    <Head title="My Schedule" text={`${d.me.name}: your published shifts, open shifts you can take, and your requests.`}>
      <button className="btn" onClick={() => setWeek(addDays(week, -7))}>‹ Week</button><button className="btn" onClick={() => setWeek(monday(today()))}>This Week</button><button className="btn" onClick={() => setWeek(addDays(week, 7))}>Week ›</button></Head>
    <div className="cd"><h2 data-sn="1">Week of {ddmmyyyy(week)} · {d.hours} hours</h2><div className="tw"><table className="rp"><thead><tr><th>Day</th><th>Time</th><th>Role</th><th>Work</th><th>Note</th><th></th></tr></thead>
      <tbody>{d.mine.map((s: any) => <tr key={s.id}><td>{dm(s.date)}</td><td className="mono">{s.starts}–{s.ends}</td><td>{s.role ?? ''}</td><td>{s.work_label ?? ''}</td><td>{s.note ?? ''}</td>
        <td>{s.date > today() && <><button className="btn" onClick={() => setAsk({ kind: 'swap', shift_id: s.id, to_employee: '', note: '', label: `${dm(s.date)} ${s.starts}` })}>Swap</button> <button className="btn" onClick={() => setAsk({ kind: 'drop', shift_id: s.id, note: '', label: `${dm(s.date)} ${s.starts}` })}>Give Up</button></>}</td></tr>)}
        {!d.mine.length && <tr><td colSpan={6} className="empty">No published shifts this week.</td></tr>}</tbody></table></div></div>
    {ask && <div className="cd"><h2 data-sn="2">{ASK[ask.kind]}: {ask.label}</h2><div className="fg">
      {ask.kind === 'swap' && <label className="fld"><span>To</span><select className="in" autoFocus value={ask.to_employee} onChange={e => setAsk({ ...ask, to_employee: e.target.value })}><option value="">Choose</option>{d.mates.map((m: any) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
      <label className="fld wide"><span>Note for the manager</span><input className="in" value={ask.note} onChange={e => setAsk({ ...ask, note: e.target.value })} /></label></div>
      <Err msg={msg} /><div className="foot"><button className="btn" onClick={() => setAsk(null)}>Close</button><button className="btn p" onClick={go}>Send Request</button></div></div>}
    <div className="cd"><h2 data-sn="3">Open Shifts You Can Take (Next 4 Weeks)</h2><div className="tw"><table className="rp"><thead><tr><th>Day</th><th>Time</th><th>Role</th><th>Work</th><th></th></tr></thead>
      <tbody>{d.open.map((s: any) => <tr key={s.id}><td>{dm(s.date)} <small>{ddmmyyyy(s.date)}</small></td><td className="mono">{s.starts}–{s.ends}</td><td>{s.role ?? ''}</td><td>{s.work_label ?? ''}</td>
        <td><button className="btn" onClick={async () => { setMsg(''); try { await send('POST', '/api/me/shift-requests', { kind: 'take', shift_id: s.id }); toast('Asked to take it'); reload(); } catch (e: any) { setMsg(e.message); toast(e.message); } }}>Ask to Take</button></td></tr>)}
        {!d.open.length && <tr><td colSpan={5} className="empty">No open shifts for your roles.</td></tr>}</tbody></table></div></div>
    <div className="cd"><h2 data-sn="4">My Requests</h2><div className="tw"><table className="rp"><thead><tr><th>Shift</th><th>Asked</th><th>Status</th><th>Answer</th><th></th></tr></thead>
      <tbody>{d.asks.map((q: any) => <tr key={q.id}><td>{q.starts.slice(8, 10)}-{q.starts.slice(5, 7)} {q.starts.slice(11)}</td><td>{ASK[q.kind]}{q.to_name ? ` to ${q.to_name}` : ''}</td><td><Pill s={q.status} /></td><td>{q.answer ?? ''}</td>
        <td>{q.status === 'pending' && <button className="btn" onClick={() => withdraw(q.id)}>Withdraw</button>}</td></tr>)}
        {!d.asks.length && <tr><td colSpan={5} className="empty">No requests.</td></tr>}</tbody></table></div></div>
  </>;
}

// ---------- SPA1 ----------
function PlnAnalysis(_: Ctx) {
  const [from, setFrom] = useState(monday(today())); const [to, setTo] = useState(addDays(monday(today()), 6));
  const { data: d, err: error } = useLoad<any>(`/api/pln/analysis?from=${from}&to=${to}`);
  const grp = (title: string, sn: string, rows: any[]) => <div className="cd"><h2 data-sn="2" data-sn={sn}>{title}</h2><div className="tw"><table className="rp"><thead><tr><th>Name</th><th className="num">Shifts</th><th className="num">Open</th><th className="num">Hours</th><th className="num">Cost</th></tr></thead>
    <tbody>{rows.map(g => <tr key={g.name}><td>{g.name}</td><td className="num">{g.shifts}</td><td className="num">{g.open || ''}</td><td className="num">{g.hours}</td><td className="num">{rs(g.cost)}</td></tr>)}{!rows.length && <tr><td colSpan={5} className="empty">No shifts.</td></tr>}</tbody></table></div></div>;
  return <>
    <Head title="Planning Analysis" text="Planned hours against each person's capacity (weekly limit less leave), the cost of the plan, and whether people turned up for published shifts (from HRMS attendance).">
      {d && <button className="btn" onClick={() => csv('Planning analysis', [['Person', 'Shifts', 'Hours', 'Capacity', 'Utilisation %', 'Cost', 'Past shifts', 'Absent', 'Unmarked'], ...d.people.map((p: any) => [p.name, p.shifts, p.hours, p.capacity, p.utilisation, p.cost ?? '', p.past, p.absent, p.unmarked])])}>Export CSV</button>}</Head>
    <div className="fg"><label className="fld"><span>From</span><DateInput className="in" value={from} onChange={e => setFrom(e.target.value)} /></label><label className="fld"><span>To</span><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} /></label></div>
    {error && <Err msg={error} />}
    {d && <><section className="kp"><div><small>Shifts</small><b>{d.totals.shifts}</b></div><div><small>Still Open</small><b className={d.totals.open ? 'neg-t' : ''}>{d.totals.open}</b></div><div><small>Hours</small><b>{d.totals.hours}</b></div><div><small>Cost of Plan</small><b>{rs(d.totals.cost)}</b></div></section>
      <div className="cd"><h2 data-sn="1">People</h2><div className="tw"><table className="rp"><thead><tr><th>Person</th><th className="num">Shifts</th><th className="num">Hours</th><th className="num">Capacity</th><th>Utilisation</th><th className="num">Cost</th><th className="num">Absent</th><th className="num">Attendance Not Marked</th></tr></thead>
        <tbody>{d.people.map((p: any) => <tr key={p.id}><td>{p.name}</td><td className="num">{p.shifts}</td><td className="num">{p.hours}</td><td className="num">{p.capacity}</td>
          <td><span className="apt-bar"><i style={{ width: Math.min(100, p.utilisation) + '%' }} className={p.utilisation > 100 ? 'over' : ''} /></span> {p.utilisation}%</td><td className="num">{rs(p.cost)}</td><td className={'num' + (p.absent ? ' neg-t' : '')}>{p.absent || ''}</td><td className="num">{p.unmarked || ''}</td></tr>)}
          {!d.people.length && <tr><td colSpan={8} className="empty">Nobody planned.</td></tr>}</tbody></table></div></div>
      {grp('By Work', '2', d.byWork)}{grp('By Role', '3', d.byRole)}</>}
  </>;
}

// ---------- SPS1 ----------
function PlnStaff({ toast }: Ctx) {
  const { data: L, reload } = useLists(); const [r, setR] = useState<any>(null); const [m, setM] = useState<any>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, t: string) => { setMsg(''); try { await fn(); toast(t); setR(null); setM(null); reload(); } catch (e: any) { setMsg(e.message); } };
  if (!L) return <p className="empty">Loading…</p>;
  const name = (id: string) => L.roles.find((x: any) => x.id === id)?.name ?? '';
  return <>
    <Head title="Planning Roles and Staff" text="Roles (cashier, technician, driver, consultant) decide who can take which open shift. Per person: the roles, the cost per hour for the plan's cost, and the most hours a week (48 under the labour codes).">
      <button className="btn p" onClick={() => setR({ name: '', color: '#2F5D8A', active: true })}>New Role</button></Head>
    <Err msg={msg} />
    <div className="ent plm"><div className="col view"><div className="cd"><h2 data-sn="1">Roles</h2><div className="tw"><table className="rp"><thead><tr><th>Role</th><th className="num">People</th><th>Status</th></tr></thead>
      <tbody>{L.roles.map((x: any) => <tr key={x.id} {...row(() => setR({ ...x }))}><td><span className="apt-dot" style={{ background: x.color }} />{x.name}</td><td className="num">{L.people.filter((p: any) => p.roles.includes(x.id)).length}</td><td>{x.active ? 'Active' : 'Off'}</td></tr>)}
        {!L.roles.length && <tr><td colSpan={3} className="empty">No roles yet.</td></tr>}</tbody></table></div>
      {r && <><h3 className="sub">{r.id ? 'Change Role' : 'New Role'}</h3><div className="fg"><label className="fld"><span>Name</span><input className="in" autoFocus value={r.name} onChange={e => setR({ ...r, name: e.target.value })} /></label>
        <label className="fld"><span>Colour</span><input className="in" type="color" value={r.color} onChange={e => setR({ ...r, color: e.target.value })} /></label>
        <label className="chkl"><input type="checkbox" checked={r.active} onChange={e => setR({ ...r, active: e.target.checked })} /><span>Active</span></label></div>
        <div className="foot"><button className="btn" onClick={() => setR(null)}>Close</button><button className="btn p" onClick={() => run(() => send(r.id ? 'PUT' : 'POST', r.id ? `/api/pln/roles/${r.id}` : '/api/pln/roles', r), 'Role saved')}>Save</button></div></>}</div></div>
      <div className="col view"><div className="cd"><h2 data-sn="2">Staff</h2><div className="tw"><table className="rp"><thead><tr><th>Person</th><th>Roles</th><th className="num">Cost / Hour</th><th className="num">Most Hours a Week</th></tr></thead>
        <tbody>{L.people.map((p: any) => <tr key={p.id} {...row(() => setM({ ...p, cost_rate: p.cost_rate ?? '', role_ids: p.roles }))}><td>{p.name}<small>{[p.code, p.department].filter(Boolean).join(' · ')}</small></td><td>{p.roles.map(name).join(', ')}</td><td className="num">{rs(p.cost_rate)}</td><td className="num">{p.max_week_hours}</td></tr>)}</tbody></table></div>
        {m && <><h3 className="sub">{m.name}</h3><div className="fg"><div className="fld wide"><span>Roles</span><div className="tools">{L.roles.map((x: any) => <label key={x.id} className="chkl"><input type="checkbox" checked={m.role_ids.includes(x.id)} onChange={e => setM({ ...m, role_ids: e.target.checked ? [...m.role_ids, x.id] : m.role_ids.filter((y: string) => y !== x.id) })} /><span>{x.name}</span></label>)}</div></div>
          <label className="fld"><span>Cost per Hour (₹)</span><input className="in num" autoFocus value={m.cost_rate} onChange={e => setM({ ...m, cost_rate: e.target.value })} /></label>
          <label className="fld"><span>Most Hours a Week</span><input className="in num" value={m.max_week_hours} onChange={e => setM({ ...m, max_week_hours: e.target.value })} /></label></div>
          <div className="foot"><button className="btn" onClick={() => setM(null)}>Close</button><button className="btn p" onClick={() => run(() => send('PUT', `/api/pln/members/${m.id}`, m), 'Saved')}>Save</button></div></>}</div></div></div>
  </>;
}
