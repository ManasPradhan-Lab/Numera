// PJ01 Projects (PRJ-01, PRJ-03, PRJ-04): projects with tasks and milestones, time logged, billing by hours, milestones or
// monthly retainer, and profit (billed less the cost of time and costs booked to the project).
import { useState } from 'react';
import { Icon } from '../lib/icons';
import { useLoad, send, Field, ddmmyyyy, DateInput } from '../lib/ui';
import { inr } from '../lib/report';
import { rupee } from '../lib/api';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number | null) => n == null ? '' : n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toLocaleDateString('en-CA');
const BILL: Record<string, string> = { hourly: 'By the hour', milestone: 'By milestone', retainer: 'Monthly retainer', none: 'Not billed' };
const ST: Record<string, string> = { todo: 'To do', doing: 'Doing', done: 'Done' };
const blankP = { name: '', customer: '', billing: 'hourly', item: '', hourly_rate: '', retainer_amount: '', budget_hours: '', starts_on: today(), ends_on: '', status: 'open', notes: '' };

export function Projects({ toast, go }: Ctx) {
  const [tab, setTab] = useState<'list' | 'rates'>('list');
  const { data: list, reload } = useLoad<any[]>('/api/projects');
  const { data: ledgers } = useLoad<any[]>('/api/ledgers'); const { data: items } = useLoad<any[]>('/api/items');
  const { data: people, reload: rePeople } = useLoad<any[]>('/api/people');
  const [sel, setSel] = useState(''); const { data: P, reload: reP } = useLoad<any>(sel ? `/api/projects/${sel}` : null);
  const [ed, setEd] = useState<any>(null); const [task, setTask] = useState<any>(null); const [err, setErr] = useState('');
  const [bill, setBill] = useState<any>(null);
  const ledId = (n: string) => ledgers?.find(l => l.name.toLowerCase() === n.trim().toLowerCase())?.id;
  const itemId = (n: string) => items?.find(l => l.name.toLowerCase() === n.trim().toLowerCase())?.id;
  const both = () => { reload(); reP(); };
  const run = async (fn: () => Promise<any>, msg: string) => { try { await fn(); toast(msg); setErr(''); both(); } catch (e: any) { setErr(e.message); toast(e.message); } };
  const saveP = () => run(async () => { const r = await send('POST', '/api/projects', { ...ed, customer_ledger_id: ed.customer ? ledId(ed.customer) || 'x' : null, item_id: ed.item ? itemId(ed.item) || 'x' : null }); setEd(null); setSel(r.id); if (r.warning) setTimeout(() => toast(r.warning), 1600); }, 'Project saved');
  const saveT = () => run(async () => { await send('POST', `/api/projects/${sel}/tasks`, task); setTask(null); }, 'Task saved');
  const setStatus = (t: any, status: string) => run(() => send('POST', `/api/projects/${sel}/tasks`, { ...t, status }), 'Task updated');
  const preview = async () => { try { setBill(await send('GET' as any, `/api/projects/${sel}/to-bill?upto=${today()}`)); } catch (e: any) { toast(e.message); } };
  const doBill = () => run(async () => { const r = await send('POST', `/api/projects/${sel}/bill`, { date: today(), upto: bill.upto }); toast(`${r.number} raised`); setBill(null); }, 'Invoice raised');
  const F = P?.figures;
  return <div>
    <div className="path">Sales › Projects › <b>Projects</b></div>
    <div className="ph"><div><h1>Projects</h1><p>Tasks, milestones and time for each client project, billed by the hour, by milestone or as a monthly retainer. Profit counts the cost of time (Staff Rates) and costs booked to the project. Log time in <button className="lnk" onClick={() => go('TS01')}>Timesheets</button>.</p></div>
      <div className="tools">{tab === 'list' && <button className="btn p" onClick={() => { setErr(''); setEd({ ...blankP }); setSel(''); }}><Icon k="plus" />New Project</button>}</div></div>
    <div className="cd"><div className="tabs"><button data-sn="T1" className={tab === 'list' ? 'on' : ''} onClick={() => setTab('list')}>Projects</button><button data-sn="T2" className={tab === 'rates' ? 'on' : ''} onClick={() => setTab('rates')}>Staff Rates</button></div></div>

    {tab === 'rates' && <div className="cd"><p className="note cd-pad">The cost of an hour of each person's time (salary and overheads ÷ working hours). Used for project profit; it makes no entry in the books.</p>
      <div className="tw"><table className="rp"><thead><tr><th>Person</th><th>Role</th><th className="num">Cost of an Hour ₹</th></tr></thead>
        <tbody>{people?.map(u => <tr key={u.id}><td>{u.name}</td><td>{u.role}</td><td className="num"><input className="in num" inputMode="decimal" defaultValue={u.cost_rate ?? ''} aria-label={`Hourly cost of ${u.name}`}
          onBlur={e => e.target.value !== String(u.cost_rate ?? '') && send('PUT', `/api/people/${u.id}/rate`, { cost_rate: e.target.value || 0 }).then(() => { toast('Saved'); rePeople(); }).catch(x => toast(x.message))} /></td></tr>)}</tbody></table></div></div>}

    {tab === 'list' && <div className={ed || sel ? 'split' : ''}>
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Project</th><th>Billing</th><th className="num">Hours</th><th className="num">Billed ₹</th><th className="num">Unbilled ₹</th><th className="num">Profit ₹</th></tr></thead>
        <tbody>{list?.length ? list.map(p => <tr key={p.id} className={'click' + (p.id === sel ? ' on' : '')} onClick={() => { setEd(null); setTask(null); setBill(null); setErr(''); setSel(p.id); }}>
          <td><b>{p.name}</b><small>{[p.customer, `${p.done}/${p.tasks} tasks done`, p.status !== 'open' && (p.status === 'closed' ? 'Closed' : 'On hold')].filter(Boolean).join(' · ')}</small></td>
          <td>{BILL[p.billing]}</td><td className="num">{p.hours}{p.hours_used != null && <small className={p.hours_used > 100 ? 'pill bad' : ''}>{p.hours_used}% of budget</small>}</td>
          <td className="num">{f2(p.billed)}</td><td className="num">{f2(p.unbilled_value)}</td><td className="num">{inr(p.profit)}</td></tr>)
          : <tr><td colSpan={6} className="empty">No projects yet.</td></tr>}</tbody></table></div></div>

      {ed && <div className="cd"><h2 data-sn="1">{ed.id ? 'Change project' : 'New project'}</h2>{err && <p className="msg bad">{err}</p>}
        <div className="frm"><Field label="Name" wide><input autoFocus value={ed.name} onChange={e => setEd({ ...ed, name: e.target.value })} /></Field>
          <Field label="Customer"><input list="nm-pj-led" value={ed.customer} onChange={e => setEd({ ...ed, customer: e.target.value })} /></Field>
          <Field label="Billing"><select value={ed.billing} onChange={e => setEd({ ...ed, billing: e.target.value })}>{Object.entries(BILL).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>
          {ed.billing !== 'none' && <Field label="Service billed" hint="An item with its SAC and GST rate"><input list="nm-pj-items" value={ed.item} onChange={e => setEd({ ...ed, item: e.target.value })} /></Field>}
          {ed.billing === 'hourly' && <Field label="Rate per hour ₹"><input inputMode="decimal" value={ed.hourly_rate ?? ''} onChange={e => setEd({ ...ed, hourly_rate: e.target.value })} /></Field>}
          {ed.billing === 'retainer' && <Field label="Retainer a month ₹"><input inputMode="decimal" value={ed.retainer_amount ?? ''} onChange={e => setEd({ ...ed, retainer_amount: e.target.value })} /></Field>}
          <Field label="Budget hours"><input inputMode="decimal" value={ed.budget_hours ?? ''} onChange={e => setEd({ ...ed, budget_hours: e.target.value })} /></Field>
          <Field label="Starts"><DateInput value={ed.starts_on || ''} onChange={e => setEd({ ...ed, starts_on: e.target.value })} /></Field>
          <Field label="Ends"><DateInput value={ed.ends_on || ''} onChange={e => setEd({ ...ed, ends_on: e.target.value })} /></Field>
          {ed.id && <Field label="Status"><select value={ed.status} onChange={e => setEd({ ...ed, status: e.target.value })}><option value="open">Open</option><option value="on_hold">On hold</option><option value="closed">Closed</option></select></Field>}</div>
        <div className="fbar"><button className="btn p" onClick={saveP}>Save</button><button className="btn" onClick={() => setEd(null)}>Close</button></div></div>}

      {!ed && sel && P && <div className="cd"><h2 data-sn="2">{P.name}</h2>{err && <p className="msg bad">{err}</p>}
        <div className="rp-cards"><div className="cd"><span>Hours</span><b>{F.hours}</b>{F.budget_hours && <small className="note">of {F.budget_hours} budgeted</small>}</div>
          <div className="cd"><span>Billed</span><b>₹{f2(F.billed)}</b><small className="note">₹{f2(F.unbilled_value)} not billed yet</small></div>
          <div className="cd"><span>Cost</span><b>₹{f2(F.time_cost + F.other_cost)}</b><small className="note">time ₹{f2(F.time_cost)}, booked ₹{f2(F.other_cost)}</small></div>
          <div className="cd"><span>Profit</span><b>{rupee(F.profit)}</b>{F.margin != null && <small className="note">{F.margin}% of billing</small>}</div></div>
        <div className="fbar"><button className="btn" onClick={() => setEd({ ...blankP, ...P, customer: P.customer || '', item: P.item || '', hourly_rate: P.hourly_rate ?? '', retainer_amount: P.retainer_amount ?? '', budget_hours: P.budget_hours ?? '', ends_on: P.ends_on || '' })}>Change</button>
          <button className="btn" onClick={() => setTask({ name: '', owner_id: '', status: 'todo', due_on: '', est_hours: '', is_milestone: P.billing === 'milestone', milestone_amount: '' })}>+ Task</button>
          {P.billing !== 'none' && <button className="btn p" onClick={preview}>Bill Now</button>}</div>
        {bill && <div className="cd-pad">{bill.lines.length ? <><table className="rp"><thead><tr><th>To bill up to {ddmmyyyy(bill.upto)}</th><th className="num">Qty</th><th className="num">Rate ₹</th></tr></thead>
          <tbody>{bill.lines.map((l: any, i: number) => <tr key={i}><td>{l.description}</td><td className="num">{l.qty}</td><td className="num">{f2(l.rate)}</td></tr>)}</tbody></table>
          <div className="fbar"><span className="pill info">₹{f2(bill.total)} before GST</span><span className="r"></span><button className="btn" onClick={() => setBill(null)}>Not Now</button><button className="btn p" onClick={doBill}>Raise Invoice</button></div></>
          : <p className="note">Nothing to bill yet.</p>}</div>}
        {task && <div className="frm"><Field label="Task" wide><input autoFocus value={task.name} onChange={e => setTask({ ...task, name: e.target.value })} /></Field>
          <Field label="Owner"><select value={task.owner_id || ''} onChange={e => setTask({ ...task, owner_id: e.target.value })}><option value="">None</option>{people?.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
          <Field label="Due"><DateInput value={task.due_on || ''} onChange={e => setTask({ ...task, due_on: e.target.value })} /></Field>
          <Field label="Estimated hours"><input inputMode="decimal" value={task.est_hours ?? ''} onChange={e => setTask({ ...task, est_hours: e.target.value })} /></Field>
          <Field label="Milestone"><label className="chkl"><input type="checkbox" checked={task.is_milestone} onChange={e => setTask({ ...task, is_milestone: e.target.checked })} />Billed when done</label></Field>
          {task.is_milestone && <Field label="Amount ₹"><input inputMode="decimal" value={task.milestone_amount ?? ''} onChange={e => setTask({ ...task, milestone_amount: e.target.value })} /></Field>}
          <Field label=" "><span className="row"><button className="btn p" onClick={saveT}>Save Task</button><button className="btn" onClick={() => setTask(null)}>Close</button></span></Field></div>}
        <div className="tw"><table className="rp"><thead><tr><th>Task</th><th>Owner</th><th>Due</th><th className="num">Hours</th><th>Status</th></tr></thead>
          <tbody>{P.tasks.length ? P.tasks.map((t: any) => <tr key={t.id}><td><button className="lnk" onClick={() => setTask({ ...t, owner_id: t.owner_id || '', due_on: t.due_on || '', est_hours: t.est_hours ?? '', milestone_amount: t.milestone_amount ?? '' })}>{t.name}</button>
            {t.is_milestone && <small>Milestone ₹{f2(t.milestone_amount)}{t.billed ? ` · billed ${t.billed}` : ''}</small>}</td><td>{t.owner || ''}</td>
            <td>{t.due_on ? <span className={t.status !== 'done' && t.due_on < today() ? 'pill bad' : ''}>{ddmmyyyy(t.due_on)}</span> : ''}</td><td className="num">{t.hours}{t.est_hours ? ` / ${t.est_hours}` : ''}</td>
            <td><select className="in" value={t.status} disabled={!!t.billed} onChange={e => setStatus(t, e.target.value)} aria-label={`Status of ${t.name}`}>{Object.entries(ST).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></td></tr>)
            : <tr><td colSpan={5} className="empty">No tasks yet.</td></tr>}</tbody></table></div>
        <h2 data-sn="3">Time and invoices</h2>
        <ul className="ls">{P.time.slice(0, 12).map((s: any) => <li key={s.id}><span className="code">{ddmmyyyy(s.date)}</span><span>{s.person} · {s.hours} h{s.task ? ' · ' + s.task : ''}{s.note ? ' · ' + s.note : ''}{!s.billable ? ' · not billable' : ''}</span><span className="r note">{s.billed || ''}</span></li>)}
          {P.bills.map((b: any) => <li key={b.id}><span className="code">{b.number}</span><span>{ddmmyyyy(b.date)}{b.status === 'cancelled' ? ' · cancelled' : ''}</span><span className="r num">₹{f2(b.total)}</span></li>)}
          {!P.time.length && !P.bills.length && <li className="note">No time or invoices yet.</li>}</ul>
      </div>}
    </div>}
    <datalist id="nm-pj-led">{ledgers?.filter(l => l.is_active && (l.party_type === 'customer' || /debtor/i.test(l.group_name || ''))).map(l => <option key={l.id} value={l.name} />)}</datalist>
    <datalist id="nm-pj-items">{items?.filter(i => i.is_service).map(i => <option key={i.id} value={i.name} />)}</datalist>
  </div>;
}
