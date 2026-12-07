// TS01 Timesheets (PRJ-02): log hours against a project and task, for a day or the week; owners see everyone's time.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const iso = (d: Date) => d.toLocaleDateString('en-CA');
const monday = (d: Date) => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const addDays = (s: string, n: number) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); };

export function Timesheets({ toast, go }: Ctx) {
  const [wk, setWk] = useState(iso(monday(new Date()))); const [all, setAll] = useState(false);
  const to = addDays(wk, 6);
  const { data: rows, reload } = useLoad<any[]>(`/api/timesheets?from=${wk}&to=${to}${all ? '&user=all' : ''}`);
  const { data: projects } = useLoad<any[]>('/api/projects');
  const open = (projects || []).filter(p => p.status !== 'closed');
  const [f, setF] = useState({ date: iso(new Date()), project_id: '', task_id: '', hours: '', note: '', billable: true });
  const { data: P } = useLoad<any>(f.project_id ? `/api/projects/${f.project_id}` : null);
  const add = async () => { try { await send('POST', '/api/timesheets', f); toast('Time logged'); setF({ ...f, hours: '', note: '' }); reload(); } catch (e: any) { toast(e.message); } };
  const del = async (id: string) => { try { await send('DELETE', '/api/timesheets/' + id); toast('Removed'); reload(); } catch (e: any) { toast(e.message); } };
  const days = [...Array(7)].map((_, i) => addDays(wk, i));
  const total = (rows || []).reduce((a, r) => a + r.hours, 0);
  const exp = () => rows && csv(`Timesheet ${wk} to ${to}`, [['Date', 'Person', 'Project', 'Task', 'Hours', 'Billable', 'Note'], ...rows.map(r => [r.date, r.person, r.project, r.task || '', r.hours, r.billable ? 'Yes' : 'No', r.note || ''])]);
  return <div>
    <div className="path">Sales › Projects › <b>Timesheets</b></div>
    <div className="ph"><div><h1>Timesheets</h1><p>Hours worked on each project. Billable hours are billed from <button className="lnk" onClick={() => go('PJ01')}>Projects</button>; billed time cannot be changed unless the invoice is cancelled.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={() => setWk(addDays(wk, -7))}>‹ Week</button><span className="pill info">{ddmmyyyy(wk)} to {ddmmyyyy(to)}</span><button className="btn" onClick={() => setWk(addDays(wk, 7))}>Week ›</button>
        <label className="chkl"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} />Everyone</label><button className="btn" onClick={exp} disabled={!rows?.length}>Export</button></div></div>
    <div className="cd"><h2 data-sn="1">Log time</h2><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Project</th><th>Task</th><th className="num">Hours</th><th>Note</th><th>Billable</th><th></th></tr></thead>
      <tbody><tr><td><DateInput className="in" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} aria-label="Date" /></td>
        <td><select className="in" value={f.project_id} onChange={e => setF({ ...f, project_id: e.target.value, task_id: '' })} aria-label="Project"><option value="">Choose…</option>{open.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></td>
        <td><select className="in" value={f.task_id} onChange={e => setF({ ...f, task_id: e.target.value })} aria-label="Task"><option value="">General</option>{P?.tasks?.filter((t: any) => t.status !== 'done').map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></td>
        <td><input className="in num" inputMode="decimal" value={f.hours} onChange={e => setF({ ...f, hours: e.target.value })} aria-label="Hours" /></td>
        <td><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} aria-label="Note" /></td>
        <td><input type="checkbox" checked={f.billable} onChange={e => setF({ ...f, billable: e.target.checked })} aria-label="Billable" /></td>
        <td><button className="btn p" disabled={!f.project_id || !f.hours} onClick={add}>Add</button></td></tr></tbody></table></div>
      {!open.length && <p className="note">No open projects. <button className="lnk" onClick={() => go('PJ01')}>Make one</button>.</p>}</div>
    <div className="cd"><h2 data-sn="2">This week · {total} hours</h2><div className="tw"><table className="rp"><thead><tr><th>Date</th>{all && <th>Person</th>}<th>Project</th><th>Task</th><th className="num">Hours</th><th>Note</th><th></th></tr></thead>
      <tbody>{days.map(d => { const rs = (rows || []).filter(r => r.date === d); return rs.length ? rs.map((r, i) => <tr key={r.id}><td>{i === 0 ? ddmmyyyy(d) : ''}</td>{all && <td>{r.person}</td>}<td>{r.project}</td><td>{r.task || 'General'}</td>
        <td className="num">{r.hours}{!r.billable && <small>not billable</small>}</td><td>{r.note || ''}</td><td>{r.billed ? <span className="pill ok">Billed</span> : <button className="del" onClick={() => del(r.id)} title="Remove">✕</button>}</td></tr>)
        : <tr key={d}><td>{ddmmyyyy(d)}</td><td colSpan={all ? 6 : 5} className="note">No time</td></tr>; })}</tbody></table></div></div>
  </div>;
}
