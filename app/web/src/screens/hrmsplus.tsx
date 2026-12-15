// HR-12..17 (HRMS menu): ORG1 Organisation, ORC1 Positions and Org Chart, ATR1 Attendance Corrections, TRG1 Training,
// SKL1 Skills Matrix, HLT1 HR Letters, EAS1 Assets with People, EXT1 Exits and Clearance, HRA1 HR Analytics.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, [string, string]> = { ORG1: ['Organisation', 'People'], ORC1: ['Positions and Org Chart', 'People'], ATR1: ['Attendance Corrections', 'Time and Leave'], TRG1: ['Training', 'Performance'], SKL1: ['Skills Matrix', 'Performance'],
  HLT1: ['HR Letters', 'People'], EAS1: ['Assets with People', 'People'], EXT1: ['Exits and Clearance', 'People'], HRA1: ['HR Analytics', 'People'] };
const ATT_KIND: Record<string, string> = { missed_punch: 'Missed punch', on_duty: 'On duty (outside work)', wfh: 'Work from home' };
const ST: Record<string, [string, string]> = { pending: ['Pending', 'warn'], approved: ['Approved', 'ok'], rejected: ['Rejected', 'bad'], planned: ['Planned', 'info'], done: ['Done', 'ok'], cancelled: ['Cancelled', 'mute'],
  raised: ['Raised', 'warn'], accepted: ['Accepted', 'info'], cleared: ['Cleared', 'ok'], withdrawn: ['Withdrawn', 'mute'], waived: ['Waived', 'mute'] };
const TR_KIND: Record<string, string> = { induction: 'Induction', safety: 'Safety', technical: 'Technical', soft: 'Soft skills', compliance: 'Compliance' };
const ASSET: Record<string, string> = { laptop: 'Laptop', phone: 'Phone', sim: 'SIM card', id_card: 'ID / access card', vehicle: 'Vehicle', tools: 'Tools', uniform: 'Uniform', other: 'Other' };
const EXIT: Record<string, string> = { resignation: 'Resignation', termination: 'Termination', retirement: 'Retirement', contract_end: 'Contract ended', absconding: 'Absconding' };
const LEVEL = ['', '1 Learning', '2 Can do', '3 Expert', '4 Can teach'];
const today = () => new Date().toLocaleDateString('en-CA');
const rs = (n: number | null | undefined) => '₹' + (amt(n ?? 0) || '0');
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ s }: { s: string }) => { const [n, k] = ST[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Head = ({ title, text, tools }: { title: string; text: string; tools?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div>{tools ? <div className="tools rp-bar">{tools}</div> : null}</div>;
const Empty = ({ n, list, text }: { n: number; list: any; text: string }) => <tr><td colSpan={n} className="empty">{list ? text : 'Loading…'}</td></tr>;
const useEmps = () => (useLoad<any[]>('/api/hr/employees').data ?? []).filter(e => e.active);
const EmpPick = ({ value, onChange, emps, auto }: { value: string; onChange: (v: string) => void; emps: any[]; auto?: boolean }) =>
  <label className="fld"><span>Employee</span><select className="in" autoFocus={auto} value={value} onChange={e => onChange(e.target.value)}><option value="">Choose…</option>{emps.map(e => <option key={e.id} value={e.id}>{e.name} ({e.code})</option>)}</select></label>;

export function HrmsMoreScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'ORG1';
  return <div>
    <div className="path">HRMS › {TABS[t][1]} › <b>{TABS[t][0]}</b></div>
    {t === 'ORG1' && <Org {...c} />}{t === 'ORC1' && <Positions {...c} />}{t === 'ATR1' && <AttFix {...c} />}{t === 'TRG1' && <Training {...c} />}{t === 'SKL1' && <Skills {...c} />}
    {t === 'HLT1' && <Letters {...c} />}{t === 'EAS1' && <Assets {...c} />}{t === 'EXT1' && <Exits {...c} />}{t === 'HRA1' && <Analytics {...c} />}
  </div>;
}

// ---------- ORG1 ----------
function Org({ toast }: Ctx) {
  const { data: ds, reload: rd } = useLoad<any[]>('/api/hrms/org/departments'); const { data: gs, reload: rg } = useLoad<any[]>('/api/hrms/org/grades'); const { data: des, reload: rs2 } = useLoad<any[]>('/api/hrms/org/designations');
  const { data: ccs } = useLoad<any[]>('/api/cost-centres'); const emps = useEmps();
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const all = () => { rd(); rg(); rs2(); };
  const save = async () => { setMsg(''); try { const u = { dept: 'departments', grade: 'grades', desig: 'designations' }[f.what as string]; if (f.id) await send('PUT', `/api/hrms/org/${u}/${f.id}`, f); else await send('POST', `/api/hrms/org/${u}`, f); toast('Saved'); setF(null); all(); } catch (e: any) { setMsg(e.message); } };
  const del = async () => { setMsg(''); try { await send('DELETE', `/api/hrms/org/departments/${f.id}`); toast('Department removed'); setF(null); all(); } catch (e: any) { setMsg(e.message); } };
  const open = (x: any) => { setMsg(''); setF(x); };
  return <>
    <Head title="Organisation" text="Departments (with the head and the cost centre their pay is booked to), grades with a pay band and notice period, and designations under each grade. People's department and designation are matched by name, so renaming here renames them on every employee."
      tools={<><button className="btn" onClick={() => open({ what: 'dept', code: '', name: '', parent_id: '', head_id: '', cost_centre_id: '' })}>New Department</button>
        <button className="btn" onClick={() => open({ what: 'grade', code: '', name: '', rank: (gs?.length ?? 0) + 1, min_ctc: '', max_ctc: '', notice_days: 30 })}>New Grade</button>
        <button className="btn" onClick={() => open({ what: 'desig', name: '', grade_id: '' })}>New Designation</button></>} />
    <div className="ent"><div className="col view">
      <div className="cd"><h2 data-sn="1">Departments</h2><div className="tw"><table className="rp"><thead><tr><th>Code</th><th>Department</th><th>Under</th><th>Head</th><th>Cost Centre</th><th className="num">People</th></tr></thead>
        <tbody>{ds?.length ? ds.map(d => <tr key={d.id} className="click" onClick={() => open({ what: 'dept', ...d, parent_id: d.parent_id ?? '', head_id: d.head_id ?? '', cost_centre_id: d.cost_centre_id ?? '' })}><td className="mono">{d.code}</td><td>{d.name}</td><td>{d.parent ?? ''}</td><td>{d.head ?? ''}</td><td>{d.cost_centre ?? ''}</td><td className="num">{d.people}</td></tr>)
          : <Empty n={6} list={ds} text="No departments yet." />}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Grades</h2><div className="tw"><table className="rp"><thead><tr><th>Code</th><th>Grade</th><th className="num">Level</th><th className="num">Pay Band ₹ a Year</th><th className="num">Notice Days</th><th className="num">People</th></tr></thead>
        <tbody>{gs?.length ? gs.map(g => <tr key={g.id} className="click" onClick={() => open({ what: 'grade', ...g, min_ctc: g.min_ctc ?? '', max_ctc: g.max_ctc ?? '' })}><td className="mono">{g.code}</td><td>{g.name}</td><td className="num">{g.rank}</td><td className="num">{g.min_ctc != null || g.max_ctc != null ? `${amt(g.min_ctc ?? 0)} to ${g.max_ctc != null ? amt(g.max_ctc) : 'open'}` : ''}</td><td className="num">{g.notice_days}</td><td className="num">{g.people}</td></tr>)
          : <Empty n={6} list={gs} text="No grades yet." />}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="3">Designations</h2><div className="tw"><table className="rp"><thead><tr><th>Designation</th><th>Grade</th><th className="num">People</th></tr></thead>
        <tbody>{des?.length ? des.map(d => <tr key={d.id} className="click" onClick={() => open({ what: 'desig', ...d, grade_id: d.grade_id ?? '' })}><td>{d.name}</td><td>{d.grade ?? ''}</td><td className="num">{d.people}</td></tr>)
          : <Empty n={3} list={des} text="No designations yet." />}</tbody></table></div></div>
    </div>
    {f && <div className="col view"><div className="cd"><h2 data-sn="4">{f.id ? 'Change' : 'New'} {f.what === 'dept' ? 'Department' : f.what === 'grade' ? 'Grade' : 'Designation'}</h2><div className="fg">
      {f.what !== 'desig' && <label className="fld"><span>Code</span><input className="in" autoFocus value={f.code} onChange={e => setF({ ...f, code: e.target.value })} /></label>}
      <label className="fld wide"><span>Name</span><input className="in" autoFocus={f.what === 'desig'} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
      {f.what === 'dept' && <><label className="fld"><span>Comes Under</span><select className="in" value={f.parent_id} onChange={e => setF({ ...f, parent_id: e.target.value })}><option value="">(top level)</option>{(ds ?? []).filter(d => d.id !== f.id).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label className="fld"><span>Head</span><select className="in" value={f.head_id} onChange={e => setF({ ...f, head_id: e.target.value })}><option value="">None</option>{emps.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
        <label className="fld"><span>Cost Centre</span><select className="in" value={f.cost_centre_id} onChange={e => setF({ ...f, cost_centre_id: e.target.value })}><option value="">None</option>{(ccs ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label></>}
      {f.what === 'grade' && <><label className="fld"><span>Level (1 = junior)</span><input className="in num" value={f.rank} onChange={e => setF({ ...f, rank: e.target.value })} /></label>
        <label className="fld"><span>Pay Band From ₹</span><input className="in num" value={f.min_ctc} onChange={e => setF({ ...f, min_ctc: e.target.value })} /></label>
        <label className="fld"><span>Pay Band To ₹</span><input className="in num" value={f.max_ctc} onChange={e => setF({ ...f, max_ctc: e.target.value })} /></label>
        <label className="fld"><span>Notice Period (days)</span><input className="in num" value={f.notice_days} onChange={e => setF({ ...f, notice_days: e.target.value })} /></label></>}
      {f.what === 'desig' && <><label className="fld"><span>Grade</span><select className="in" value={f.grade_id} onChange={e => setF({ ...f, grade_id: e.target.value })}><option value="">None</option>{(gs ?? []).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
        {f.id && <label className="chkl fl w"><input type="checkbox" checked={!!f.apply_grade} onChange={e => setF({ ...f, apply_grade: e.target.checked })} /><span>Also put everyone with this designation in this grade</span></label>}</>}
    </div><Err msg={msg} />
      <div className="foot">{f.id && f.what === 'dept' && <button className="btn" onClick={del}>Remove</button>}<span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
    </div>
  </>;
}

// ---------- ORC1 ----------
function Positions({ toast }: Ctx) {
  const { data: p, reload } = useLoad<any>('/api/hrms/org/positions'); const { data: ch } = useLoad<any[]>('/api/hrms/org/chart');
  const { data: ds } = useLoad<any[]>('/api/hrms/org/departments'); const { data: des } = useLoad<any[]>('/api/hrms/org/designations');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { await send('PUT', '/api/hrms/org/positions', f); toast('Saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const tot = (k: string) => (p?.positions ?? []).reduce((s: number, x: any) => s + x[k], 0);
  return <>
    <Head title="Positions and Org Chart" text="How many people each department may have in each designation (sanctioned), against the people in place. Vacant posts show with the job openings already raised in Hiring. The chart follows each employee's reporting manager."
      tools={<button className="btn" onClick={() => { setMsg(''); setF({ department_id: '', designation_id: '', sanctioned: 1 }); }}>Set Sanctioned Posts</button>} />
    <section className="kp">{[['Sanctioned', tot('sanctioned')], ['In Place', tot('filled')], ['Vacant', tot('vacant')], ['Over Strength', tot('over')]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>
    <div className="ent"><div className="col view">
      <div className="cd"><h2 data-sn="1">Sanctioned Posts</h2><div className="tw"><table className="rp"><thead><tr><th>Department</th><th>Designation</th><th className="num">Sanctioned</th><th className="num">In Place</th><th className="num">Vacant</th><th className="num">Openings Raised</th></tr></thead>
        <tbody>{p?.positions.length ? p.positions.map((x: any) => <tr key={x.id} className="click" onClick={() => { setMsg(''); setF({ department_id: x.department_id, designation_id: x.designation_id, sanctioned: x.sanctioned }); }}><td>{x.department}</td><td>{x.designation}</td><td className="num">{x.sanctioned}</td><td className="num">{x.filled}</td>
          <td className="num">{x.vacant ? <span className="pill warn">{x.vacant}</span> : x.over ? <span className="pill bad">{x.over} over</span> : '0'}</td><td className="num">{x.openings || ''}</td></tr>) : <Empty n={6} list={p} text="No sanctioned posts yet. Set them department by department." />}</tbody></table></div></div>
      {p?.unplaced.length ? <div className="cd"><h2 data-sn="2">People Not Matched to a Department or Designation</h2><p className="note">Their department or designation is not in Organisation (ORG1). Add it there, or correct it on the employee.</p><div className="tw"><table className="rp"><tbody>{p.unplaced.map((e: any) => <tr key={e.id}><td>{e.name}<small>{e.code}</small></td><td>{e.department || '(no department)'}</td><td>{e.designation || '(no designation)'}</td></tr>)}</tbody></table></div></div> : null}
    </div><div className="col view">
      {f ? <div className="cd"><h2 data-sn="3">Sanctioned Posts</h2><div className="fg">
        <label className="fld"><span>Department</span><select className="in" autoFocus value={f.department_id} onChange={e => setF({ ...f, department_id: e.target.value })}><option value="">Choose…</option>{(ds ?? []).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label className="fld"><span>Designation</span><select className="in" value={f.designation_id} onChange={e => setF({ ...f, designation_id: e.target.value })}><option value="">Choose…</option>{(des ?? []).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label className="fld"><span>Sanctioned</span><input className="in num" value={f.sanctioned} onChange={e => setF({ ...f, sanctioned: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div>
      : <div className="cd"><h2 data-sn="4">Org Chart</h2><div className="tw"><table className="rp"><tbody>{ch?.length ? ch.map(e => <tr key={e.id}><td style={{ paddingLeft: 8 + e.depth * 22 }}>{e.depth ? '└ ' : ''}<b>{e.name}</b>{e.loop ? <span className="pill bad">Manager loop</span> : null}<small>{[e.designation, e.department, e.grade].filter(Boolean).join(' · ')}</small></td><td className="num" title="People reporting directly">{e.reports || ''}</td></tr>)
          : <Empty n={2} list={ch} text="No employees yet." />}</tbody></table></div></div>}
    </div></div>
  </>;
}

// ---------- ATR1 ----------
function AttFix({ toast }: Ctx) {
  const [st, setSt] = useState('pending'); const { data: list, reload } = useLoad<any[]>('/api/hrms/att-requests' + (st ? '?status=' + st : '')); const emps = useEmps();
  const [sel, setSel] = useState<any>(null); const [note, setNote] = useState(''); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const act = async (a: string) => { setMsg(''); try { await send('POST', `/api/hrms/att-requests/${sel.id}/${a}`, { note }); toast(a === 'approve' ? 'Approved: marked present' : 'Rejected'); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const save = async () => { setMsg(''); try { await send('POST', '/api/hrms/att-requests', f); toast('Request saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  return <>
    <Head title="Attendance Corrections" text="An employee who missed a punch, was out on official work or worked from home asks for the day from the phone app (Me › Attendance). The reporting manager approves there, or HR approves here; the day is then marked present. Only the last 30 days, and not a month whose salary is posted."
      tools={<><select className="in" aria-label="status" value={st} onChange={e => setSt(e.target.value)}><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="">All</option></select>
        <button className="btn" onClick={() => { setSel(null); setMsg(''); setF({ employee_id: '', date: today(), kind: 'missed_punch', in_time: '', out_time: '', reason: '' }); }}>New Request</button></>} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Requests</h2><div className="tw"><table className="rp"><thead><tr><th>Employee</th><th>Date</th><th>What</th><th>Reason</th><th>Marked Now</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(r => <tr key={r.id} className="click" onClick={() => { setF(null); setMsg(''); setNote(''); setSel(r); }}><td>{r.name}<small>{r.code}</small></td><td>{ddmmyyyy(r.date)}</td><td>{ATT_KIND[r.kind]}{r.in_time || r.out_time ? <small>{[r.in_time && 'In ' + r.in_time, r.out_time && 'Out ' + r.out_time].filter(Boolean).join(' · ')}</small> : null}</td><td className="wr">{r.reason}</td><td>{r.marked ?? 'Not marked'}</td><td><Pill s={r.status} />{r.decided_by ? <small>{r.decided_by}</small> : null}</td></tr>)
        : <Empty n={6} list={list} text="No requests here." />}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="2">{sel.name}, {ddmmyyyy(sel.date)}</h2><p className="note">{ATT_KIND[sel.kind]}{sel.in_time ? ` · in ${sel.in_time}` : ''}{sel.out_time ? ` · out ${sel.out_time}` : ''}. {sel.reason}</p>
        {sel.status === 'pending' ? <><div className="fg"><label className="fld wide"><span>Note (needed to reject)</span><input className="in" autoFocus value={note} onChange={e => setNote(e.target.value)} /></label></div><Err msg={msg} />
          <div className="foot"><button className="btn" onClick={() => act('reject')}>Reject</button><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={() => act('approve')}>Approve</button></div></>
          : <><p className="note"><Pill s={sel.status} /> {sel.note ?? ''}</p><div className="foot"><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button></div></>}</div></div>}
      {f && <div className="col view"><div className="cd"><h2 data-sn="3">New Request</h2><div className="fg">
        <EmpPick value={f.employee_id} onChange={v => setF({ ...f, employee_id: v })} emps={emps} auto />
        <label className="fld"><span>Date</span><DateInput className="in" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label>
        <label className="fld"><span>What Happened</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>{Object.entries(ATT_KIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>In Time</span><input className="in" type="time" value={f.in_time} onChange={e => setF({ ...f, in_time: e.target.value })} /></label>
        <label className="fld"><span>Out Time</span><input className="in" type="time" value={f.out_time} onChange={e => setF({ ...f, out_time: e.target.value })} /></label>
        <label className="fld wide"><span>Reason</span><input className="in" value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save Request</button></div></div></div>}
    </div>
  </>;
}

// ---------- TRG1 ----------
function Training({ toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/hrms/trainings'); const { data: cp, reload: rc } = useLoad<any>('/api/hrms/training-compliance'); const { data: skills } = useLoad<any[]>('/api/hrms/skills');
  const { data: ds } = useLoad<any[]>('/api/hrms/org/departments'); const emps = useEmps();
  const [f, setF] = useState<any>(null); const [d, setD] = useState<any>(null); const [msg, setMsg] = useState(''); const [due, setDue] = useState(true);
  const blank = { title: '', kind: 'technical', trainer: '', starts_on: today(), hours: 4, cost: 0, mandatory: false, departments: [], valid_months: '', skill_id: '', skill_level: 2, employee_ids: [] };
  const save = async () => { setMsg(''); try { const id = f.id ?? (await send('POST', '/api/hrms/trainings', f)).id; await send('PUT', `/api/hrms/trainings/${id}`, f); toast('Training saved'); setF(null); reload(); rc(); } catch (e: any) { setMsg(e.message); } };
  const done = async () => { setMsg(''); try { const r = await send('POST', `/api/hrms/trainings/${d.id}/done`, { results: d.seats, pass_score: d.pass_score }); toast(`Marked done${r.skills_raised ? `: ${r.skills_raised} skills raised` : ''}`); setD(null); reload(); rc(); } catch (e: any) { setMsg(e.message); } };
  const cancel = async () => { setMsg(''); try { await send('POST', `/api/hrms/trainings/${d.id}/cancel`); toast('Cancelled'); setD(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const seat = (i: number, k: string, v: any) => setD({ ...d, seats: d.seats.map((s: any, j: number) => j === i ? { ...s, [k]: v } : s) });
  const rows = (cp?.rows ?? []).filter((r: any) => !due || !r.ok);
  return <>
    <Head title="Training" text="Plan a programme, invite people, then mark who attended with a score and feedback. A training linked to a skill raises that skill for everyone who passes (score 50 or more). Mandatory trainings (fire safety, POSH, forklift licence…) are tracked for every person in the departments they cover, with re-certification when the validity runs out."
      tools={<><select className="in" aria-label="compliance" value={due ? 'due' : 'all'} onChange={e => setDue(e.target.value === 'due')}><option value="due">Compliance: people due</option><option value="all">Compliance: everyone</option></select>
        <button className="btn" onClick={() => cp && csv('Training compliance', [['Training', 'Employee', 'Code', 'Department', 'Last Done', 'Due By', 'OK'], ...cp.rows.map((r: any) => [r.training, r.name, r.code, r.department ?? '', r.last ?? '', r.due ?? '', r.ok ? 'Yes' : 'No'])])}>Export Compliance</button>
        <button className="btn" onClick={() => { setD(null); setMsg(''); setF({ ...blank }); }}>New Training</button></>} />
    <section className="kp">{[['Planned', (list ?? []).filter(t => t.status === 'planned').length], ['Done This Year', (list ?? []).filter(t => t.status === 'done' && t.starts_on >= today().slice(0, 4) + '-01-01').length], ['Hours Trained', (list ?? []).filter(t => t.status === 'done').reduce((s, t) => s + t.hours * t.attended, 0)], ['Mandatory Due', cp?.due ?? 0]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>
    <div className="ent"><div className="col view">
      <div className="cd"><h2 data-sn="1">Programmes</h2><div className="tw"><table className="rp"><thead><tr><th>No.</th><th>Training</th><th>Date</th><th className="num">Invited</th><th className="num">Attended</th><th className="num">Feedback</th><th className="num">Cost / Head ₹</th><th>Status</th></tr></thead>
        <tbody>{list?.length ? list.map(t => <tr key={t.id} className="click" onClick={() => { setMsg(''); if (t.status === 'planned' && t.starts_on > today()) { setD(null); setF({ ...t, valid_months: t.valid_months ?? '', skill_id: t.skill_id ?? '', skill_level: t.skill_level ?? 2, trainer: t.trainer ?? '', employee_ids: t.seats.map((s: any) => s.employee_id) }); } else { setF(null); setD({ ...t, pass_score: 50, seats: t.seats.map((s: any) => ({ ...s, attended: s.attended ?? true, score: s.score ?? '', feedback: s.feedback ?? '' })) }); } }}>
          <td className="mono">{t.number}</td><td>{t.title}{t.mandatory ? <span className="pill info">Mandatory</span> : null}<small>{[TR_KIND[t.kind], t.trainer, t.skill && `Skill: ${t.skill}`].filter(Boolean).join(' · ')}</small></td><td>{ddmmyyyy(t.starts_on)}<small>{t.hours} h</small></td><td className="num">{t.invited}</td><td className="num">{t.status === 'done' ? t.attended : ''}</td><td className="num">{t.avg_feedback ?? ''}</td><td className="num">{t.cost_per_head != null ? amt(t.cost_per_head) : ''}</td><td><Pill s={t.status} /></td></tr>)
          : <Empty n={8} list={list} text="No trainings yet." />}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Mandatory Training Compliance</h2>
        <div className="tw"><table className="rp"><thead><tr><th>Training</th><th>Employee</th><th>Department</th><th>Last Done</th><th>Valid Till</th><th>Status</th></tr></thead>
          <tbody>{rows.length ? rows.map((r: any) => <tr key={r.training + r.employee_id}><td>{r.training}</td><td>{r.name}<small>{r.code}</small></td><td>{r.department ?? ''}</td><td>{r.last ? ddmmyyyy(r.last) : 'Never'}</td><td>{r.due ? ddmmyyyy(r.due) : ''}</td><td>{r.ok ? <span className="pill ok">Valid</span> : <span className="pill bad">Due</span>}</td></tr>)
            : <Empty n={6} list={cp} text={cp?.total ? 'Everyone is up to date.' : 'No mandatory training set up.'} />}</tbody></table></div></div>
    </div>
    {f && <div className="col view"><div className="cd"><h2 data-sn="3">{f.id ? `Change ${f.number}` : 'New Training'}</h2><div className="fg">
      <label className="fld wide"><span>Title</span><input className="in" autoFocus value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
      <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>{Object.entries(TR_KIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <label className="fld"><span>Trainer</span><input className="in" value={f.trainer} onChange={e => setF({ ...f, trainer: e.target.value })} /></label>
      <label className="fld"><span>Date</span><DateInput className="in" value={f.starts_on} onChange={e => setF({ ...f, starts_on: e.target.value })} /></label>
      <label className="fld"><span>Hours</span><input className="in num" value={f.hours} onChange={e => setF({ ...f, hours: e.target.value })} /></label>
      <label className="fld"><span>Cost ₹</span><input className="in num" value={f.cost} onChange={e => setF({ ...f, cost: e.target.value })} /></label>
      <label className="fld"><span>Valid For (months, blank = always)</span><input className="in num" value={f.valid_months} onChange={e => setF({ ...f, valid_months: e.target.value })} /></label>
      <label className="fld"><span>Raises Skill</span><select className="in" value={f.skill_id} onChange={e => setF({ ...f, skill_id: e.target.value })}><option value="">None</option>{(skills ?? []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      {f.skill_id && <label className="fld"><span>To Level</span><select className="in" value={f.skill_level} onChange={e => setF({ ...f, skill_level: e.target.value })}>{[1, 2, 3, 4].map(l => <option key={l} value={l}>{LEVEL[l]}</option>)}</select></label>}
      <label className="chkl fl w"><input type="checkbox" checked={f.mandatory} onChange={e => setF({ ...f, mandatory: e.target.checked })} /><span>Mandatory (tracked for compliance)</span></label>
      {f.mandatory && <label className="fld wide"><span>For Departments (none ticked = everyone)</span><div>{(ds ?? []).map(x => <label key={x.id} className="chkl"><input type="checkbox" checked={f.departments.includes(x.name)} onChange={e => setF({ ...f, departments: e.target.checked ? [...f.departments, x.name] : f.departments.filter((y: string) => y !== x.name) })} /> {x.name} </label>)}</div></label>}
      <label className="fld wide"><span>Invite ({f.employee_ids.length})</span><div className="tw" style={{ maxHeight: 220 }}><table className="rp"><tbody>{emps.map(e => <tr key={e.id}><td><label className="chkl"><input type="checkbox" checked={f.employee_ids.includes(e.id)} onChange={x => setF({ ...f, employee_ids: x.target.checked ? [...f.employee_ids, e.id] : f.employee_ids.filter((y: string) => y !== e.id) })} /> {e.name}</label></td><td>{e.department ?? ''}</td></tr>)}</tbody></table></div></label>
    </div><Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save Training</button></div></div></div>}
    {d && <div className="col view"><div className="cd"><h2 data-sn="4">{d.number} {d.title}</h2><p className="note">{ddmmyyyy(d.starts_on)} · {d.hours} h · {rs(d.cost)}{d.skill ? ` · raises ${d.skill} to level ${d.skill_level}` : ''}</p>
      <div className="tw"><table className="rp"><thead><tr><th>Employee</th><th>Attended</th><th className="num">Score</th><th className="num">Feedback 1-5</th></tr></thead>
        <tbody>{d.seats.length ? d.seats.map((s: any, i: number) => <tr key={s.employee_id}><td>{s.name}<small>{s.code}</small></td>
          <td>{d.status === 'planned' ? <input type="checkbox" checked={s.attended} onChange={e => seat(i, 'attended', e.target.checked)} /> : s.attended ? 'Yes' : 'No'}</td>
          <td className="num">{d.status === 'planned' ? <input className="in num" aria-label="score" value={s.score} onChange={e => seat(i, 'score', e.target.value)} /> : s.score ?? ''}</td>
          <td className="num">{d.status === 'planned' ? <input className="in num" aria-label="feedback" value={s.feedback} onChange={e => seat(i, 'feedback', e.target.value)} /> : s.feedback ?? ''}</td></tr>) : <tr><td colSpan={4} className="empty">Nobody invited.</td></tr>}</tbody></table></div>
      {d.status === 'planned' && d.skill && <div className="fg"><label className="fld"><span>Pass Score</span><input className="in num" value={d.pass_score} onChange={e => setD({ ...d, pass_score: e.target.value })} /></label></div>}<Err msg={msg} />
      <div className="foot">{d.status === 'planned' && <button className="btn" onClick={cancel}>Cancel Training</button>}{d.status === 'planned' && <button className="btn" onClick={() => { setF({ ...d, valid_months: d.valid_months ?? '', skill_id: d.skill_id ?? '', trainer: d.trainer ?? '', employee_ids: d.seats.map((s: any) => s.employee_id) }); setD(null); }}>Change</button>}<span className="r"></span>
        <button className="btn" onClick={() => setD(null)}>Close</button>{d.status === 'planned' && <button className="btn p" onClick={done}>Mark Done</button>}</div></div></div>}
    </div>
  </>;
}

// ---------- SKL1 ----------
function Skills({ toast }: Ctx) {
  const { data: m, reload } = useLoad<any>('/api/hrms/skill-matrix'); const [name, setName] = useState(''); const [dep, setDep] = useState(''); const [msg, setMsg] = useState('');
  const add = async () => { setMsg(''); try { await send('POST', '/api/hrms/skills', { name }); toast('Skill added'); setName(''); reload(); } catch (e: any) { setMsg(e.message); } };
  const set = async (employee_id: string, skill_id: string, level: string) => { setMsg(''); try { await send('PUT', '/api/hrms/employee-skills', { employee_id, skill_id, level }); reload(); } catch (e: any) { setMsg(e.message); } };
  const cell = (e: string, s: string) => (m?.cells ?? []).find((x: any) => x.employee_id === e && x.skill_id === s);
  const emps = (m?.employees ?? []).filter((e: any) => !dep || e.department === dep); const deps = [...new Set((m?.employees ?? []).map((e: any) => e.department).filter(Boolean))] as string[];
  return <>
    <Head title="Skills Matrix" text="Who can do what, at which level: 1 learning, 2 can do, 3 expert, 4 can teach. Set a level here or let a training raise it. A certified skill past its date shows in red. Use it to plan cover for leave, and training for the gaps."
      tools={<><select className="in" aria-label="department" value={dep} onChange={e => setDep(e.target.value)}><option value="">All departments</option>{deps.map(d => <option key={d}>{d}</option>)}</select>
        <button className="btn" onClick={() => m && csv('Skills matrix', [['Employee', 'Code', 'Department', ...m.skills.map((s: any) => s.name)], ...emps.map((e: any) => [e.name, e.code, e.department ?? '', ...m.skills.map((s: any) => cell(e.id, s.id)?.level ?? '')])])}>Export</button></>} />
    <div className="cd"><h2 data-sn="1">Skills</h2><div className="fg"><label className="fld"><span>New Skill</span><input className="in" value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} /></label></div><Err msg={msg} />
      <div className="foot"><span className="r"></span><button className="btn p" onClick={add}>Add Skill</button></div></div>
    <div className="cd"><h2 data-sn="2">Matrix</h2><div className="tw"><table className="rp"><thead><tr><th>Employee</th>{(m?.skills ?? []).map((s: any) => <th key={s.id}>{s.name}</th>)}</tr></thead>
      <tbody>{emps.length && m?.skills.length ? emps.map((e: any) => <tr key={e.id}><td>{e.name}<small>{[e.designation, e.department].filter(Boolean).join(' · ')}</small></td>{m.skills.map((s: any) => { const x = cell(e.id, s.id); return <td key={s.id} className={x?.lapsed ? 'neg' : ''} title={x?.certified_till ? `Certified till ${ddmmyyyy(x.certified_till)}` : ''}>
        <select className="in" aria-label={`${e.name} ${s.name}`} value={x?.level ?? 0} onChange={v => set(e.id, s.id, v.target.value)}><option value={0}>–</option>{[1, 2, 3, 4].map(l => <option key={l} value={l}>{LEVEL[l]}</option>)}</select></td>; })}</tr>)
        : <Empty n={1 + (m?.skills.length ?? 0)} list={m} text="Add skills above to start the matrix." />}</tbody></table></div></div>
  </>;
}

// ---------- HLT1 ----------
function Letters({ toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/hrms/letters'); const { data: ts, reload: rt } = useLoad<any[]>('/api/hrms/letter-templates'); const emps = useLoad<any[]>('/api/hr/employees').data ?? [];
  const [f, setF] = useState<any>(null); const [pv, setPv] = useState<any>(null); const [view, setView] = useState<any>(null); const [tp, setTp] = useState<any>(null); const [msg, setMsg] = useState('');
  const fields = (txt: string) => Object.fromEntries(txt.split('\n').map(l => l.split('=')).filter(p => p.length > 1 && p[0].trim()).map(([k, ...v]) => [k.trim(), v.join('=').trim()]));
  const preview = async (x = f) => { setMsg(''); try { setPv(await send('POST', '/api/hrms/letters/preview', { ...x, fields: fields(x.extra) })); } catch (e: any) { setMsg(e.message); } };
  const issue = async () => { setMsg(''); try { const r = await send('POST', '/api/hrms/letters', { ...f, fields: fields(f.extra) }); toast(`Letter ${r.number} issued`); setF(null); setPv(null); reload(); setView(await send('GET', `/api/hrms/letters/${r.id}`)); } catch (e: any) { setMsg(e.message); } };
  const saveTp = async () => { setMsg(''); try { await send('PUT', '/api/hrms/letter-templates', tp); toast('Template saved'); setTp(null); rt(); } catch (e: any) { setMsg(e.message); } };
  const close = () => { setF(null); setPv(null); setView(null); setTp(null); setMsg(''); };
  return <>
    <Head title="HR Letters" text="Offer, appointment, confirmation, increment, warning, experience and relieving letters from templates. Name, code, designation, department, joining and leaving dates, notice and company fill in by themselves; anything else (CTC, effective date, the matter of a warning) you type as field = value. Each letter is numbered and the employee sees it in the phone app."
      tools={<><button className="btn" onClick={() => { close(); setTp({ code: '', kind: 'other', title: '', body: 'Date: {{date}}\n\nDear {{name}} ({{code}}),\n\n\n\nFor {{company}}\n\nAuthorised Signatory' }); }}>New Template</button>
        <button className="btn" onClick={() => { close(); setF({ employee_id: '', template_id: '', extra: '' }); }}>New Letter</button></>} />
    <div className="ent"><div className="col view">
      <div className="cd"><h2 data-sn="1">Letters Issued</h2><div className="tw"><table className="rp"><thead><tr><th>No.</th><th>Letter</th><th>Employee</th><th>Date</th><th>By</th></tr></thead>
        <tbody>{list?.length ? list.map(l => <tr key={l.id} className="click" onClick={async () => { close(); setView(await send('GET', `/api/hrms/letters/${l.id}`)); }}><td className="mono">{l.number}</td><td>{l.title}</td><td>{l.name}<small>{l.code}</small></td><td>{ddmmyyyy(l.issued_on)}</td><td>{l.issued_by ?? ''}</td></tr>)
          : <Empty n={5} list={list} text="No letters issued yet." />}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Templates</h2><div className="tw"><table className="rp"><tbody>{(ts ?? []).map(t => <tr key={t.id} className="click" onClick={() => { close(); setTp({ ...t }); }}><td className="mono">{t.code}</td><td>{t.title}</td></tr>)}</tbody></table></div></div>
    </div>
    {f && <div className="col view"><div className="cd"><h2 data-sn="3">New Letter</h2><div className="fg">
      <label className="fld"><span>Employee</span><select className="in" autoFocus value={f.employee_id} onChange={e => { const x = { ...f, employee_id: e.target.value }; setF(x); if (x.template_id && x.employee_id) preview(x); }}><option value="">Choose…</option>{emps.map(e => <option key={e.id} value={e.id}>{e.name} ({e.code}){e.active ? '' : ' – left'}</option>)}</select></label>
      <label className="fld"><span>Letter</span><select className="in" value={f.template_id} onChange={e => { const x = { ...f, template_id: e.target.value }; setF(x); if (x.template_id && x.employee_id) preview(x); }}><option value="">Choose…</option>{(ts ?? []).map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
      <label className="fld wide"><span>Other Fields (one per line: field = value)</span><textarea className="in" rows={3} placeholder={'ctc = 6,00,000\neffective = 01-01-2027'} value={f.extra} onChange={e => setF({ ...f, extra: e.target.value })} onBlur={() => f.template_id && f.employee_id && preview()} /></label></div>
      {pv && <>{pv.missing.length ? <p className="note">Still to fill: <b>{pv.missing.join(', ')}</b></p> : null}<div className="letter">{pv.body}</div></>}<Err msg={msg} />
      <div className="foot"><button className="btn" onClick={() => preview()}>Preview</button><span className="r"></span><button className="btn" onClick={close}>Close</button><button className="btn p" onClick={issue}>Issue Letter</button></div></div></div>}
    {view && <div className="col view"><div className="cd hr-letter print-solo"><h2 data-sn="4">{view.number} {view.title}</h2><p className="note no-print">{view.name} ({view.code}) · issued {ddmmyyyy(view.issued_on)}{view.issued_by ? ` by ${view.issued_by}` : ''}</p>
      {/* PRN-12: printed alone on A4 portrait under the company letterhead */}
      <div className="hl-head"><b className="inv-co">{view.company}</b>{view.co_address && <div>{typeof view.co_address === 'string' ? view.co_address : [view.co_address.line1, view.co_address.line2, view.co_address.city, view.co_address.pin].filter(Boolean).join(', ')}</div>}
        {(view.co_phone || view.co_email) && <div>{[view.co_phone, view.co_email].filter(Boolean).join(' · ')}</div>}{view.co_cin && <div>CIN {view.co_cin}</div>}</div>
      <div className="letter">Ref: {view.number}{'\n\n'}{view.body}</div>
      <div className="foot no-print"><span className="r"></span><button className="btn" onClick={close}>Close</button><button className="btn p" onClick={() => window.print()}>Print</button></div></div></div>}
    {tp && <div className="col view"><div className="cd"><h2 data-sn="5">{tp.id ? `Template ${tp.code}` : 'New Template'}</h2><div className="fg">
      <label className="fld"><span>Code</span><input className="in" autoFocus={!tp.id} readOnly={!!tp.id} value={tp.code} onChange={e => setTp({ ...tp, code: e.target.value })} /></label>
      <label className="fld wide"><span>Title</span><input className="in" value={tp.title} onChange={e => setTp({ ...tp, title: e.target.value })} /></label>
      <label className="fld wide"><span>Text ({'{{name}}'}, {'{{code}}'}, {'{{designation}}'}, {'{{department}}'}, {'{{doj}}'}, {'{{dol}}'}, {'{{notice_days}}'}, {'{{company}}'}, {'{{date}}'} fill in by themselves)</span><textarea className="in" rows={14} value={tp.body} onChange={e => setTp({ ...tp, body: e.target.value })} /></label></div><Err msg={msg} />
      <div className="foot"><span className="r"></span><button className="btn" onClick={close}>Close</button><button className="btn p" onClick={saveTp}>Save Template</button></div></div></div>}
    </div>
  </>;
}

// ---------- EAS1 ----------
function Assets({ toast }: Ctx) {
  const [out, setOut] = useState(true); const { data: list, reload } = useLoad<any[]>('/api/hrms/emp-assets'); const emps = useEmps();
  const [f, setF] = useState<any>(null); const [r, setR] = useState<any>(null); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { await send('POST', '/api/hrms/emp-assets', f); toast('Given'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const back = async () => { setMsg(''); try { await send('POST', `/api/hrms/emp-assets/${r.id}/return`, r); toast('Taken back'); setR(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const rows = (list ?? []).filter(a => !out || !a.returned_on);
  return <>
    <Head title="Assets with People" text="Laptops, phones, SIM cards, ID cards, vehicles, tools and uniforms given to each person, with serial number and value. When someone leaves, whatever is still out goes on their exit clearance; a damaged or lost item is shown for recovery in the full and final."
      tools={<><select className="in" aria-label="show" value={out ? 'out' : 'all'} onChange={e => setOut(e.target.value === 'out')}><option value="out">Items still out</option><option value="all">All items</option></select>
        <button className="btn" onClick={() => list && csv('Assets with people', [['Employee', 'Code', 'Item', 'Description', 'Serial', 'Given', 'Value', 'Returned', 'Condition', 'Recover'], ...rows.map(a => [a.name, a.code, ASSET[a.kind], a.description, a.serial_no ?? '', a.issued_on, a.value, a.returned_on ?? '', a.condition ?? '', a.recover])])}>Export</button>
        <button className="btn" onClick={() => { setR(null); setMsg(''); setF({ employee_id: '', kind: 'laptop', description: '', serial_no: '', issued_on: today(), value: '' }); }}>Give an Item</button></>} />
    <section className="kp">{[['Items Out', (list ?? []).filter(a => !a.returned_on).length], ['Value Out', rs((list ?? []).filter(a => !a.returned_on).reduce((s, a) => s + a.value, 0))], ['To Recover', rs((list ?? []).reduce((s, a) => s + (a.recover || 0), 0))]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Items</h2><div className="tw"><table className="rp"><thead><tr><th>Employee</th><th>Item</th><th>Serial No.</th><th>Given</th><th className="num">Value ₹</th><th>Back</th></tr></thead>
      <tbody>{rows.length ? rows.map(a => <tr key={a.id} className="click" onClick={() => { setF(null); setMsg(''); setR({ ...a, returned_on: a.returned_on ?? today(), condition: a.condition ?? 'good', recover: a.recover || '' }); }}><td>{a.name}<small>{a.code}</small></td><td>{ASSET[a.kind]}<small>{a.description}</small></td><td className="mono">{a.serial_no ?? ''}</td><td>{ddmmyyyy(a.issued_on)}</td><td className="num">{amt(a.value)}</td>
        <td>{a.returned_on ? <>{ddmmyyyy(a.returned_on)}<small>{a.condition}{a.recover ? ` · recover ₹${amt(a.recover)}` : ''}</small></> : <span className="pill warn">Out</span>}</td></tr>) : <Empty n={6} list={list} text="Nothing here." />}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">Give an Item</h2><div className="fg">
        <EmpPick value={f.employee_id} onChange={v => setF({ ...f, employee_id: v })} emps={emps} auto />
        <label className="fld"><span>Item</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>{Object.entries(ASSET).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld wide"><span>Make and Model</span><input className="in" value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></label>
        <label className="fld"><span>Serial No.</span><input className="in" value={f.serial_no} onChange={e => setF({ ...f, serial_no: e.target.value })} /></label>
        <label className="fld"><span>Given On</span><DateInput className="in" value={f.issued_on} onChange={e => setF({ ...f, issued_on: e.target.value })} /></label>
        <label className="fld"><span>Value ₹</span><input className="in num" value={f.value} onChange={e => setF({ ...f, value: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
      {r && <div className="col view"><div className="cd"><h2 data-sn="3">{ASSET[r.kind]}: {r.description}</h2><p className="note">With {r.name} since {ddmmyyyy(r.issued_on)} · value {rs(r.value)}</p>
        {r.condition && list?.find(a => a.id === r.id)?.returned_on ? <div className="foot"><span className="r"></span><button className="btn" onClick={() => setR(null)}>Close</button></div> : <><div className="fg">
          <label className="fld"><span>Returned On</span><DateInput className="in" value={r.returned_on} onChange={e => setR({ ...r, returned_on: e.target.value })} /></label>
          <label className="fld"><span>Condition</span><select className="in" autoFocus value={r.condition} onChange={e => setR({ ...r, condition: e.target.value })}><option value="good">Good</option><option value="damaged">Damaged</option><option value="lost">Lost (not returned)</option></select></label>
          {r.condition !== 'good' && <label className="fld"><span>Recover ₹ (blank = full value)</span><input className="in num" value={r.recover} onChange={e => setR({ ...r, recover: e.target.value })} /></label>}
          <label className="fld wide"><span>Note</span><input className="in" value={r.note ?? ''} onChange={e => setR({ ...r, note: e.target.value })} /></label></div><Err msg={msg} />
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => setR(null)}>Close</button><button className="btn p" onClick={back}>Take Back</button></div></>}</div></div>}
    </div>
  </>;
}

// ---------- EXT1 ----------
function Exits({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/hrms/exit-cases'); const emps = useEmps();
  const [sel, setSel] = useState(''); const { data: x, reload: rx } = useLoad<any>(sel ? `/api/hrms/exit-cases/${sel}` : null);
  const [f, setF] = useState<any>(null); const [acc, setAcc] = useState<any>({ buyout_days: 0, last_day: '' }); const [iv, setIv] = useState<any>({ why: '', liked: '', improve: '', rejoin: '' }); const [wv, setWv] = useState<any>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { await fn(); toast(m); reload(); rx(); } catch (e: any) { setMsg(e.message); } };
  const save = async () => { setMsg(''); try { const r = await send('POST', '/api/hrms/exit-cases', f); toast(`${r.number}: last day ${ddmmyyyy(r.last_day)}`); setF(null); reload(); setSel(r.id); } catch (e: any) { setMsg(e.message); } };
  const live = (list ?? []).filter(e => e.status === 'raised' || e.status === 'accepted');
  return <>
    <Head title="Exits and Clearance" text="A resignation from the phone app (Me › Resign) or entered here. Notice comes from the grade; accept it with any days bought out and the last day is worked out. Each department clears its items; anything still with the person, a loan or an open claim shows here. When all is clear, the leaving date is set and the full and final settlement (FNF1) can be made."
      tools={<button className="btn" onClick={() => { setSel(''); setMsg(''); setF({ employee_id: '', kind: 'resignation', resign_on: today(), notice_days: '', reason: '' }); }}>New Exit</button>} />
    <section className="kp">{[['Waiting to Accept', live.filter(e => e.status === 'raised').length], ['Serving Notice', live.filter(e => e.status === 'accepted').length], ['Items Pending', live.reduce((s, e) => s + e.pending, 0)], ['Cleared', (list ?? []).filter(e => e.status === 'cleared').length]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>
    <div className="ent">{!(x && sel) && <div className="col view"><div className="cd"><h2 data-sn="1">Exits</h2><div className="tw"><table className="rp"><thead><tr><th>No.</th><th>Employee</th><th>Kind</th><th>Resigned</th><th>Last Day</th><th className="num">Pending</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(e => <tr key={e.id} className={'click' + (e.id === sel ? ' on' : '')} onClick={() => { setF(null); setMsg(''); setAcc({ buyout_days: 0, last_day: '' }); setSel(e.id); }}><td className="mono">{e.number}</td><td>{e.name}<small>{[e.designation, e.department].filter(Boolean).join(' · ')}</small></td><td>{EXIT[e.kind]}{e.source === 'self' ? <small>from phone</small> : null}</td>
        <td>{ddmmyyyy(e.resign_on)}</td><td>{ddmmyyyy(e.last_day)}<small>{e.notice_days} days notice</small></td><td className="num">{e.status === 'accepted' ? `${e.pending} of ${e.items}` : ''}</td><td><Pill s={e.status} />{e.fnf ? <small>F&amp;F {e.fnf}</small> : null}</td></tr>)
        : <Empty n={7} list={list} text="No exits." />}</tbody></table></div></div></div>}
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">New Exit</h2><div className="fg">
        <EmpPick value={f.employee_id} onChange={v => setF({ ...f, employee_id: v })} emps={emps} auto />
        <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>{Object.entries(EXIT).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Resigned / Told On</span><DateInput className="in" value={f.resign_on} onChange={e => setF({ ...f, resign_on: e.target.value })} /></label>
        <label className="fld"><span>Notice Days (blank = from grade)</span><input className="in num" value={f.notice_days} onChange={e => setF({ ...f, notice_days: e.target.value })} /></label>
        <label className="fld wide"><span>Reason</span><input className="in" value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save Exit</button></div></div></div>}
      {x && sel && <div className="col view"><div className="cd"><h2 data-sn="3">{x.number} {x.name}</h2>
        <p className="note"><Pill s={x.status} /> {EXIT[x.kind]} on {ddmmyyyy(x.resign_on)} · {x.notice_days} days notice{x.buyout_days ? `, ${x.buyout_days} bought out` : ''} · last day <b>{ddmmyyyy(x.last_day)}</b>{x.reason ? ` · ${x.reason}` : ''}</p>
        <section className="kp">{[['Items Still Out', x.assets_out.length], ['To Recover', rs(x.recover)], ['Loans Left', rs(x.loans.reduce((s: number, l: any) => s + l.balance, 0))], ['Open Claims', x.claims.n ? `${x.claims.n} · ${rs(x.claims.v)}` : '0']].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>
        {x.status === 'raised' && <><div className="fg"><label className="fld"><span>Notice Days Bought Out</span><input className="in num" autoFocus value={acc.buyout_days} onChange={e => setAcc({ ...acc, buyout_days: e.target.value })} /></label>
          <label className="fld"><span>Or Last Day</span><DateInput className="in" value={acc.last_day} onChange={e => setAcc({ ...acc, last_day: e.target.value })} /></label></div><Err msg={msg} />
          <div className="foot"><button className="btn" onClick={() => run(() => send('POST', `/api/hrms/exit-cases/${x.id}/withdraw`), 'Withdrawn')}>Withdrawn</button><span className="r"></span><button className="btn" onClick={() => setSel('')}>Close</button><button className="btn p" onClick={() => run(() => send('POST', `/api/hrms/exit-cases/${x.id}/accept`, acc), 'Accepted: clearance started')}>Accept</button></div></>}
        {x.status !== 'raised' && <>{x.clearance.length ? <div className="tw"><table className="rp"><thead><tr><th>Area</th><th>Item</th><th>Status</th><th></th></tr></thead><tbody>{x.clearance.map((k: any) => <tr key={k.id}><td>{x.areas[k.area] ?? k.area}</td><td>{k.item}{k.note ? <small>{k.note}</small> : null}</td><td><Pill s={k.status} />{k.by_name ? <small>{k.by_name}, {ddmmyyyy(k.at)}</small> : null}</td>
          <td>{x.status === 'accepted' && k.status === 'pending' ? <>{k.asset_id ? <button className="btn" onClick={() => go('EAS1')}>Take Back</button> : <button className="btn" onClick={() => run(() => send('PUT', `/api/hrms/exit-cases/${x.id}/clearance/${k.id}`, { status: 'cleared' }), 'Cleared')}>Clear</button>}
            <button className="btn" onClick={() => setWv({ id: k.id, note: '' })}>Waive</button></> : null}</td></tr>)}</tbody></table></div> : null}
          {wv && <div className="fg"><label className="fld wide"><span>Why Is It Waived?</span><input className="in" autoFocus value={wv.note} onChange={e => setWv({ ...wv, note: e.target.value })} /></label><div className="foot"><span className="r"></span><button className="btn" onClick={() => setWv(null)}>Keep Pending</button><button className="btn" onClick={() => run(() => send('PUT', `/api/hrms/exit-cases/${x.id}/clearance/${wv.id}`, { status: 'waived', note: wv.note }).then(() => setWv(null)), 'Waived')}>Waive Item</button></div></div>}
          {x.status === 'accepted' && !x.interview && <><h2 data-sn="4">Exit Interview</h2><div className="fg">{[['why', 'Why Are You Leaving?'], ['liked', 'What Did You Like Here?'], ['improve', 'What Should We Improve?'], ['rejoin', 'Would You Come Back?']].map(([k, l]) => <label key={k} className="fld wide"><span>{l}</span><input className="in" value={iv[k]} onChange={e => setIv({ ...iv, [k]: e.target.value })} /></label>)}</div>
            <div className="foot"><span className="r"></span><button className="btn" onClick={() => run(() => send('POST', `/api/hrms/exit-cases/${x.id}/interview`, { answers: Object.fromEntries(Object.entries(iv).filter(([, v]) => v)) }), 'Interview saved')}>Save Interview</button></div></>}
          {x.interview && <div className="tw"><table className="rp"><tbody>{Object.entries(x.interview).filter(([k]) => k !== 'on').map(([k, v]) => <tr key={k}><td>{k}</td><td className="wr">{String(v)}</td></tr>)}</tbody></table></div>}<Err msg={msg} />
          <div className="foot">{x.status === 'cleared' && <button className="btn" onClick={() => go('FNF1')}>Full and Final</button>}{x.status === 'cleared' && <button className="btn" onClick={() => go('HLT1')}>Relieving Letter</button>}<span className="r"></span><button className="btn" onClick={() => setSel('')}>Close</button>
            {x.status === 'accepted' && <button className="btn p" onClick={() => run(() => send('POST', `/api/hrms/exit-cases/${x.id}/clear`), 'Cleared: leaving date set')}>Mark Cleared</button>}</div></>}
      </div></div>}
    </div>
  </>;
}

// ---------- HRA1 ----------
function Analytics(_: Ctx) {
  const [to, setTo] = useState(today()); const { data: a } = useLoad<any>('/api/hrms/analytics?to=' + to);
  if (!a) return <Head title="HR Analytics" text="Loading…" />;
  const maxH = Math.max(1, ...a.months.map((m: any) => m.headcount)); const mon = (m: string) => new Date(m + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
  const Bands = ({ rows, k }: { rows: any[]; k: string }) => <div className="tw"><table className="rp"><tbody>{rows.map((r: any) => <tr key={r[k]}><td>{r[k]}</td><td className="num">{r.n}</td><td style={{ width: '50%' }}><div style={{ height: 8, width: `${a.headcount ? r.n / a.headcount * 100 : 0}%`, background: 'var(--brand)', borderRadius: 4 }} /></td></tr>)}</tbody></table></div>;
  return <>
    <Head title="HR Analytics" text={`The last 12 months to ${ddmmyyyy(a.to)}: headcount, who joined and who left, attrition (annualised, on average headcount), tenure, age and gender, salary cost by department, leave taken and last month's attendance.`}
      tools={<><label className="fld"><span>To</span><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} /></label>
        <button className="btn" onClick={() => csv('HR analytics', [['Month', 'Headcount', 'Joined', 'Left'], ...a.months.map((m: any) => [m.month, m.headcount, m.joined, m.left]), [], ['Department', 'Headcount', 'Left', 'Attrition %', 'Salary cost'], ...a.departments.map((d: any) => [d.department, d.headcount, d.left, d.attrition_pct ?? '', d.cost])])}>Export</button></>} />
    <section className="kp">{[['Headcount', a.headcount], ['Joined', a.joiners], ['Left', a.leavers], ['Attrition', a.attrition_pct != null ? a.attrition_pct + '%' : '–'], ['Left Within a Year', a.early_leavers], ['Average Tenure', a.avg_tenure != null ? a.avg_tenure + ' yrs' : '–'], [`Attendance ${mon(a.attendance.month)}`, a.attendance.pct != null ? a.attendance.pct + '%' : '–']].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>
    <div className="cd"><h2 data-sn="1">Month by Month</h2><div className="tw"><table className="rp"><tbody>
      <tr>{a.months.map((m: any) => <td key={m.month} className="num" title={`${mon(m.month)}: ${m.headcount} people, ${m.joined} joined, ${m.left} left`}><div style={{ height: 70, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}><div style={{ width: 14, height: Math.max(2, m.headcount / maxH * 70), background: 'var(--brand)', borderRadius: '4px 4px 0 0' }} /></div><b>{m.headcount}</b></td>)}</tr>
      <tr>{a.months.map((m: any) => <td key={m.month} className="num"><small>{mon(m.month)}</small>{m.joined ? <small className="pos">+{m.joined}</small> : null}{m.left ? <small className="neg">−{m.left}</small> : null}</td>)}</tr></tbody></table></div></div>
    <div className="ent"><div className="col view">
      <div className="cd"><h2 data-sn="2">Departments</h2><div className="tw"><table className="rp"><thead><tr><th>Department</th><th className="num">Headcount</th><th className="num">Left</th><th className="num">Attrition %</th><th className="num">Salary Cost ₹</th></tr></thead>
        <tbody>{a.departments.length ? a.departments.map((d: any) => <tr key={d.department}><td>{d.department}</td><td className="num">{d.headcount}</td><td className="num">{d.left || ''}</td><td className="num">{d.attrition_pct ?? ''}</td><td className="num">{amt(d.cost)}</td></tr>) : <tr><td colSpan={5} className="empty">No employees.</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="3">Why People Left</h2><div className="tw"><table className="rp"><tbody>{a.exit_reasons.length ? a.exit_reasons.map((r: any) => <tr key={r.reason}><td>{r.reason}</td><td className="num">{r.n}</td></tr>) : <tr><td className="empty">Nobody left in this period.</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="4">Leave Taken</h2><div className="tw"><table className="rp"><tbody>{a.leave.length ? a.leave.map((l: any) => <tr key={l.name}><td>{l.name}</td><td className="num">{l.days} days</td></tr>) : <tr><td className="empty">No approved leave in this period.</td></tr>}</tbody></table></div></div>
    </div><div className="col view">
      <div className="cd"><h2 data-sn="5">Tenure</h2><Bands rows={a.tenure} k="label" /></div>
      <div className="cd"><h2 data-sn="6">Age{a.age_unknown ? ` (${a.age_unknown} without date of birth)` : ''}</h2><Bands rows={a.age} k="label" /></div>
      <div className="cd"><h2 data-sn="7">Gender</h2><Bands rows={a.gender} k="gender" /></div>
    </div></div>
  </>;
}
