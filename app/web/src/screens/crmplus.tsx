// CRM-04..07 (Sales › CRM): ACC1 Customer 360, TSK1 Tasks and Calendar, CPN1 Campaigns, FC01 Forecast and Targets.
// Public: EnquiryForm at #/enquiry/<token> (a campaign's enquiry form, no sign-in).
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { ACC1: 'Customer 360', TSK1: 'Tasks and Calendar', CPN1: 'Campaigns', FC01: 'Forecast and Targets' };
const HEALTH: Record<string, [string, string]> = { active: ['Active', 'ok'], slowing: ['Slowing', 'warn'], dormant: ['Dormant', 'bad'], never: ['No invoice yet', 'mute'] };
const KIND: Record<string, string> = { call: 'Call', visit: 'Visit', email: 'E-mail', whatsapp: 'WhatsApp', meeting: 'Meeting', todo: 'To-do', note: 'Note', task: 'Task', stage: 'Stage' };
const CHANNEL: Record<string, string> = { email: 'E-mail', whatsapp: 'WhatsApp', sms: 'SMS', exhibition: 'Exhibition', website: 'Website', marketplace: 'Marketplace (IndiaMART etc.)', ads: 'Ads', referral: 'Referral', other: 'Other' };
const STAGE: Record<string, string> = { new: 'New', contacted: 'Contacted', qualified: 'Qualified', quoted: 'Quoted', won: 'Won', lost: 'Lost' };
const today = () => new Date().toLocaleDateString('en-CA');
const plus = (d: string, n: number) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('en-CA'); };
const rs = (n: number | null | undefined) => '₹' + (amt(n ?? 0) || '0');
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Health = ({ h }: { h: string }) => { const [n, k] = HEALTH[h] ?? [h, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;
const Head = ({ title, text, tools }: { title: string; text: string; tools?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div>{tools ? <div className="tools rp-bar">{tools}</div> : null}</div>;
const linkFor = (path: string) => `${location.origin}${location.pathname}${path}`;
const monthName = (m: string) => new Date(m + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

export function CrmMoreScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'ACC1';
  return <div>
    <div className="path">Sales › CRM › <b>{TABS[t]}</b></div>
    {t === 'ACC1' && <Accounts {...c} />}{t === 'TSK1' && <Tasks {...c} />}{t === 'CPN1' && <Campaigns {...c} />}{t === 'FC01' && <Forecast {...c} />}
  </div>;
}
function Agenda() {
  const { data: a } = useLoad<any>('/api/crm/agenda'); if (!a) return null;
  return <section className="kp">{[['My Tasks Overdue', a.overdue], ['My Tasks Today', a.today], ['Next 7 Days', a.week], ['Lead Follow-ups Due', a.lead_follow_ups]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>;
}

// ---------- ACC1 ----------
function Accounts({ go, toast }: Ctx) {
  const [q, setQ] = useState(''); const [hf, setHf] = useState(''); const { data: list } = useLoad<any[]>('/api/crm/accounts?q=' + encodeURIComponent(q));
  const [sel, setSel] = useState(''); const { data: a, reload } = useLoad<any>(sel ? `/api/crm/accounts/${sel}` : null);
  const [ct, setCt] = useState<any>(null); const [note, setNote] = useState({ kind: 'call', text: '' }); const [task, setTask] = useState<any>(null); const [msg, setMsg] = useState('');
  const rows = (list ?? []).filter(x => !hf || x.health === hf);
  const run = async (fn: () => Promise<any>, m: string, after?: () => void) => { setMsg(''); try { await fn(); toast(m); after?.(); reload(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => list && csv('Customers 360', [['Customer', 'GSTIN', 'City', 'Salesman', 'Sales this FY', 'Last invoice', 'Days since', 'Health', 'Balance', 'Contacts', 'Open tasks'], ...rows.map(x => [x.name, x.gstin ?? '', x.city ?? '', x.salesman ?? '', x.sales_fy, x.last_invoice ?? '', x.days_since ?? '', HEALTH[x.health][0], x.balance, x.contacts, x.tasks])]);
  const max = a ? Math.max(1, ...a.months.map((m: any) => m.value)) : 1;
  return <>
    <Head title="Customer 360" text="Every customer on one page: sales by month for the last 12 months, top items, what they owe and what is overdue, open quotations and orders, people to talk to, open tasks, leads and the full history of calls, visits and notes. Health shows who has gone quiet: active (invoiced in 60 days), slowing (61 to 120) or dormant."
      tools={<><input className="in" placeholder="Search name or GSTIN" aria-label="search" value={q} onChange={e => setQ(e.target.value)} /><select className="in" aria-label="health" value={hf} onChange={e => setHf(e.target.value)}><option value="">All</option>{Object.entries(HEALTH).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select><button className="btn" onClick={exp} disabled={!list}>Export</button></>} />
    <Tabs t="ACC1" go={go} /><Agenda />
    <div className="ent">{!sel && <div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Customer</th><th>Salesman</th><th className="num">Sales This FY ₹</th><th>Last Invoice</th><th>Health</th><th className="num">Balance ₹</th><th className="num">Tasks</th></tr></thead>
      <tbody>{rows.length ? rows.map(x => <tr key={x.id} className={'click' + (x.id === sel ? ' on' : '')} onClick={() => { setMsg(''); setCt(null); setTask(null); setSel(x.id); }}><td>{x.name}<small>{[x.city, x.gstin].filter(Boolean).join(' · ')}</small></td><td>{x.salesman ?? ''}</td>
        <td className="num">{amt(x.sales_fy)}</td><td>{ddmmyyyy(x.last_invoice)}{x.days_since != null ? <small>{x.days_since} days ago</small> : null}</td><td><Health h={x.health} /></td><td className="num">{amt(x.balance)}</td><td className="num">{x.tasks || ''}</td></tr>)
        : <tr><td colSpan={7} className="empty">{list ? 'No customers here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>}
      {a && sel && <><div className="col view">
        <div className="cd"><h2 data-sn="1">{a.name}</h2><p className="note"><Health h={a.health} /> {a.gstin ? `GSTIN ${a.gstin} · ` : ''}{a.salesman ? `Salesman ${a.salesman} · ` : ''}{a.credit_limit ? `Limit ${rs(a.credit_limit)} · ` : ''}{a.credit_days != null ? `${a.credit_days} days credit` : ''}</p>
          <section className="kp">{[['Last 12 Months', rs(a.total_12m)], ['They Owe', rs(a.balance)], ['Overdue', rs(a.overdue)], ['Open Quotes / Orders', a.docs.length]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>
          <div className="tw"><table className="rp"><tbody><tr>{a.months.map((m: any) => <td key={m.month} className="num" title={`${monthName(m.month)}: ₹${amt(m.value) || 0}`}><div style={{ height: 60, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}><div style={{ width: 10, height: Math.max(m.value > 0 ? 2 : 0, Math.round(m.value / max * 60)), background: 'var(--accent, #2563eb)', borderRadius: '2px 2px 0 0' }} /></div><small>{monthName(m.month).slice(0, 3)}</small></td>)}</tr></tbody></table></div>
          {a.items.length ? <div className="tw"><table className="rp"><thead><tr><th>Top Items (12 months)</th><th className="num">Qty</th><th className="num">Value ₹</th></tr></thead><tbody>{a.items.map((i: any) => <tr key={i.name}><td>{i.name}</td><td className="num">{i.qty}</td><td className="num">{amt(i.value)}</td></tr>)}</tbody></table></div> : null}
          {a.docs.length ? <div className="tw"><table className="rp"><thead><tr><th>Open Quotes and Orders</th><th>Date</th><th className="num">Value ₹</th></tr></thead><tbody>{a.docs.map((d: any) => <tr key={d.id}><td className="mono">{d.number}<small>{d.kind === 'quotation' ? 'Quotation' : 'Sales order'}</small></td><td>{ddmmyyyy(d.date)}</td><td className="num">{amt(d.value)}</td></tr>)}</tbody></table></div> : null}
          {a.leads.length ? <div className="tw"><table className="rp"><thead><tr><th>Leads</th><th>Stage</th><th className="num">Value ₹</th></tr></thead><tbody>{a.leads.map((l: any) => <tr key={l.id}><td>{l.name}<small>{ddmmyyyy(l.created)}</small></td><td>{STAGE[l.stage]}</td><td className="num">{amt(l.value)}</td></tr>)}</tbody></table></div> : null}
          <div className="foot"><button className="btn" onClick={() => go('LR01')}>Open Ledger</button><span className="r"></span><button className="btn" onClick={() => setSel('')}>Back to List</button></div></div>
        </div><div className="col view"><div className="cd"><h2 data-sn="2">People</h2><div className="tw"><table className="rp"><tbody>{a.contacts.length ? a.contacts.map((p: any) => <tr key={p.id} className="click" onClick={() => setCt({ ...p, birthday: p.birthday ?? '' })}><td>{p.name}{p.is_primary ? ' ★' : ''}<small>{p.designation ?? ''}</small></td><td>{p.phone ?? ''}<small>{p.email ?? ''}</small></td><td>{p.birthday ? <small>birthday {ddmmyyyy(p.birthday).slice(0, 5)}</small> : ''}</td></tr>)
          : <tr><td className="empty">No people noted yet.</td></tr>}</tbody></table></div>
          {ct ? <><div className="fg"><label className="fld"><span>Name</span><input className="in" autoFocus value={ct.name} onChange={e => setCt({ ...ct, name: e.target.value })} /></label><label className="fld"><span>Designation</span><input className="in" value={ct.designation ?? ''} onChange={e => setCt({ ...ct, designation: e.target.value })} /></label>
            <label className="fld"><span>Phone</span><input className="in" value={ct.phone ?? ''} onChange={e => setCt({ ...ct, phone: e.target.value })} /></label><label className="fld"><span>E-mail</span><input className="in" value={ct.email ?? ''} onChange={e => setCt({ ...ct, email: e.target.value })} /></label>
            <label className="fld"><span>Birthday</span><DateInput className="in" value={ct.birthday} onChange={e => setCt({ ...ct, birthday: e.target.value })} /></label><label className="fld chkl"><input type="checkbox" checked={!!ct.is_primary} onChange={e => setCt({ ...ct, is_primary: e.target.checked })} /> <span>Main contact</span></label></div>
            <div className="foot">{ct.id && <button className="btn" onClick={() => run(() => send('DELETE', `/api/crm/contacts/${ct.id}`), 'Removed', () => setCt(null))}>Remove</button>}<span className="r"></span><button className="btn" onClick={() => setCt(null)}>Cancel</button>
              <button className="btn" onClick={() => run(() => ct.id ? send('PUT', `/api/crm/contacts/${ct.id}`, ct) : send('POST', '/api/crm/contacts', { ...ct, ledger_id: sel }), 'Saved', () => setCt(null))}>Save Person</button></div></>
            : <div className="foot"><span className="r"></span><button className="btn" onClick={() => setCt({ name: '', designation: '', phone: '', email: '', birthday: '', is_primary: !a.contacts.length })}>Add Person</button></div>}</div>
        <div className="cd"><h2 data-sn="3">Tasks and History</h2>
          {a.tasks.length ? <div className="tw"><table className="rp"><tbody>{a.tasks.map((t: any) => <tr key={t.id}><td>{ddmmyyyy(t.due_on)}</td><td>{KIND[t.kind]}: {t.title}<small>{t.assigned ?? ''}</small></td></tr>)}</tbody></table></div> : null}
          <div className="fg"><label className="fld"><span>What</span><select className="in" value={note.kind} onChange={e => setNote({ ...note, kind: e.target.value })}>{['call', 'visit', 'meeting', 'whatsapp', 'email', 'note'].map(k => <option key={k} value={k}>{KIND[k]}</option>)}</select></label>
            <label className="fld wide"><span>Notes</span><input className="in" value={note.text} onChange={e => setNote({ ...note, text: e.target.value })} /></label></div>
          {task && <div className="fg"><label className="fld wide"><span>Next Task</span><input className="in" value={task.title} onChange={e => setTask({ ...task, title: e.target.value })} /></label><label className="fld"><span>On</span><DateInput className="in" value={task.due_on} onChange={e => setTask({ ...task, due_on: e.target.value })} /></label></div>}
          <Err msg={msg} /><div className="foot"><button className="btn" onClick={() => setTask(task ? null : { title: '', due_on: plus(today(), 7), kind: 'call' })}>{task ? 'No Task' : 'Plan a Task'}</button><span className="r"></span>
            {task && <button className="btn" onClick={() => run(() => send('POST', '/api/crm/tasks', { ...task, ledger_id: sel }), 'Task planned', () => setTask(null))}>Save Task</button>}
            <button className="btn" onClick={() => run(() => send('POST', `/api/crm/accounts/${sel}/note`, note), 'Noted', () => setNote({ kind: 'call', text: '' }))}>Add to History</button></div>
          <div className="tw"><table className="rp"><tbody>{a.history.length ? a.history.map((h: any, i: number) => <tr key={i}><td>{new Date(h.at).toLocaleDateString('en-IN')}<small>{KIND[h.kind] ?? h.kind}{h.by_name ? ' · ' + h.by_name : ''}</small></td><td className="wr">{h.lead ? <small>Lead {h.lead}: </small> : null}{h.text}</td></tr>)
            : <tr><td className="empty">No history yet.</td></tr>}</tbody></table></div></div>
      </div></>}
    </div></>;
}

// ---------- TSK1 ----------
function Tasks({ go, toast }: Ctx) {
  const [scope, setScope] = useState('mine'); const [week, setWeek] = useState(() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toLocaleDateString('en-CA'); });
  const { data: list, reload } = useLoad<any[]>(`/api/crm/tasks?status=open${scope === 'all' ? '&scope=all' : ''}`); const { data: wk } = useLoad<any[]>(`/api/crm/tasks?from=${week}&to=${plus(week, 6)}${scope === 'all' ? '&scope=all' : ''}`);
  const { data: people } = useLoad<any[]>('/api/crm/people'); const { data: leads } = useLoad<any[]>('/api/leads'); const { data: accts } = useLoad<any[]>('/api/crm/accounts');
  const [sel, setSel] = useState<any>(null); const [x, setX] = useState<any>({ outcome: '', next: '', next_on: '' }); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const t0 = today(); const groups: [string, any[]][] = [['Overdue', (list ?? []).filter(t => t.due_on < t0)], ['Today', (list ?? []).filter(t => t.due_on === t0)], ['Coming Up', (list ?? []).filter(t => t.due_on > t0)]];
  const done = async () => { setMsg(''); try { await send('POST', `/api/crm/tasks/${sel.id}/done`, { outcome: x.outcome, next: x.next ? { title: x.next, due_on: x.next_on || plus(t0, 3) } : undefined }); toast('Done'); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const save = async () => { setMsg(''); try { const b = { ...f, lead_id: f.rel.startsWith('l:') ? f.rel.slice(2) : null, ledger_id: f.rel.startsWith('c:') ? f.rel.slice(2) : null }; if (f.id) await send('PUT', `/api/crm/tasks/${f.id}`, b); else await send('POST', '/api/crm/tasks', b); toast('Task saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const who = (t: any) => t.lead ? `${t.lead}${t.lead_firm ? ', ' + t.lead_firm : ''}` : t.customer ?? '';
  const phone = (t: any) => t.lead_phone || t.customer_phone;
  return <>
    <Head title="Tasks and Calendar" text="Calls, visits, meetings and to-dos for each person, on a lead or a customer. Mark a task done with what happened: it goes into the lead's or customer's history, and you can plan the next one in the same step (for a lead, that also sets the next follow-up)."
      tools={<><select className="in" aria-label="whose" value={scope} onChange={e => setScope(e.target.value)}><option value="mine">My tasks</option><option value="all">Everyone's</option></select>
        <button className="btn" onClick={() => { setSel(null); setMsg(''); setF({ title: '', kind: 'call', due_on: t0, due_time: '', priority: 'normal', rel: '', assigned_to: '' }); }}>New Task</button></>} />
    <Tabs t="TSK1" go={go} /><Agenda />
    <div className="ent"><div className="col view">
      {groups.map(([g, ts]) => <div className="cd" key={g}><h2 data-sn="1">{g} ({ts.length})</h2><div className="tw"><table className="rp"><tbody>{ts.length ? ts.map(t => <tr key={t.id} className="click" onClick={() => { setF(null); setMsg(''); setX({ outcome: '', next: '', next_on: '' }); setSel(t); }}>
        <td>{ddmmyyyy(t.due_on)}{t.due_time ? <small>{t.due_time}</small> : null}</td><td>{t.priority === 'high' ? <span className="pill bad">High</span> : null} {KIND[t.kind]}: {t.title}<small>{who(t)}</small></td><td>{phone(t) ? <a href={'tel:' + phone(t)} onClick={e => e.stopPropagation()}>{phone(t)}</a> : ''}</td><td>{scope === 'all' ? t.assigned ?? '' : ''}</td></tr>)
        : <tr><td className="empty">Nothing here.</td></tr>}</tbody></table></div></div>)}
      <div className="cd"><h2 data-sn="2">Week of {ddmmyyyy(week)}</h2><div className="foot"><button className="btn" onClick={() => setWeek(plus(week, -7))}>Previous Week</button><span className="r"></span><button className="btn" onClick={() => setWeek(plus(week, 7))}>Next Week</button></div>
        <div className="tw"><table className="rp"><thead><tr>{Array.from({ length: 7 }, (_, k) => plus(week, k)).map(d => <th key={d} className={d === t0 ? 'on' : ''}>{new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' })}</th>)}</tr></thead>
          <tbody><tr>{Array.from({ length: 7 }, (_, k) => plus(week, k)).map(d => <td key={d} style={{ verticalAlign: 'top' }}>{(wk ?? []).filter(t => t.due_on === d).map(t => <div key={t.id} className={t.status === 'open' ? '' : 'mute'}><small>{t.due_time ?? ''} {KIND[t.kind]}</small> {t.status === 'done' ? '✓ ' : ''}{t.title}</div>)}</td>)}</tr></tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="3">{KIND[sel.kind]}: {sel.title}</h2><p className="note">Due {ddmmyyyy(sel.due_on)}{sel.due_time ? ' at ' + sel.due_time : ''}{who(sel) ? ` · ${who(sel)}` : ''}{sel.assigned ? ` · ${sel.assigned}` : ''}</p>
        <div className="fg"><label className="fld wide"><span>What Happened</span><textarea className="in" rows={3} autoFocus value={x.outcome} onChange={e => setX({ ...x, outcome: e.target.value })} /></label>
          <label className="fld wide"><span>Next Task (optional)</span><input className="in" value={x.next} onChange={e => setX({ ...x, next: e.target.value })} /></label>
          <label className="fld"><span>Next On</span><DateInput className="in" value={x.next_on} onChange={e => setX({ ...x, next_on: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><button className="btn" onClick={() => send('POST', `/api/crm/tasks/${sel.id}/cancel`, { outcome: x.outcome }).then(() => { toast('Task dropped'); setSel(null); reload(); }, e => setMsg(e.message))}>Drop Task</button>
          <button className="btn" onClick={() => { setF({ ...sel, rel: sel.lead_id ? 'l:' + sel.lead_id : sel.ledger_id ? 'c:' + sel.ledger_id : '', due_time: sel.due_time ?? '', assigned_to: sel.assigned_to ?? '' }); setSel(null); }}>Change</button><span className="r"></span>
          <button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={done}>Mark Done</button></div></div></div>}
      {f && <div className="col view"><div className="cd"><h2 data-sn="4">{f.id ? 'Change Task' : 'New Task'}</h2><div className="fg">
        <label className="fld wide"><span>What</span><input className="in" autoFocus value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
        <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>{['call', 'visit', 'meeting', 'whatsapp', 'email', 'todo'].map(k => <option key={k} value={k}>{KIND[k]}</option>)}</select></label>
        <label className="fld"><span>On</span><DateInput className="in" value={f.due_on} onChange={e => setF({ ...f, due_on: e.target.value })} /></label>
        <label className="fld"><span>Time</span><input className="in" type="time" value={f.due_time} onChange={e => setF({ ...f, due_time: e.target.value })} /></label>
        <label className="fld"><span>Priority</span><select className="in" value={f.priority} onChange={e => setF({ ...f, priority: e.target.value })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></label>
        <label className="fld wide"><span>For</span><select className="in" value={f.rel} onChange={e => setF({ ...f, rel: e.target.value })}><option value="">Nobody in particular</option>
          <optgroup label="Leads">{(leads ?? []).filter(l => !['won', 'lost'].includes(l.stage)).map(l => <option key={l.id} value={'l:' + l.id}>{l.name}{l.firm ? ', ' + l.firm : ''}</option>)}</optgroup>
          <optgroup label="Customers">{(accts ?? []).map(a => <option key={a.id} value={'c:' + a.id}>{a.name}</option>)}</optgroup></select></label>
        <label className="fld"><span>Who</span><select className="in" value={f.assigned_to} onChange={e => setF({ ...f, assigned_to: e.target.value })}><option value="">Me</option>{(people ?? []).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save Task</button></div></div></div>}
    </div></>;
}

// ---------- CPN1 ----------
function Campaigns({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/crm/campaigns'); const [f, setF] = useState<any>(null); const [link, setLink] = useState<any>(null); const [paste, setPaste] = useState<any>(null); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { if (f.id) await send('PUT', `/api/crm/campaigns/${f.id}`, f); else await send('POST', '/api/crm/campaigns', f); toast('Campaign saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const form = async (k: any) => { try { const r = await send('POST', `/api/crm/campaigns/${k.id}/form`, {}); setLink({ ...r, name: k.name }); reload(); } catch (e: any) { toast(e.message); } };
  const imp = async () => { setMsg(''); try { const rows = paste.text.split('\n').map((l: string) => l.split(/\t|,/).map(s => s.trim())).filter((r: string[]) => r.some(Boolean)).map((r: string[]) => ({ name: r[0], phone: r[1], firm: r[2], city: r[3], email: r[4], need: r.slice(5).filter(Boolean).join(', ') }));
    const r = await send('POST', `/api/crm/campaigns/${paste.id}/leads`, { rows }); toast(`${r.added} leads added, ${r.again} already open`); if (r.bad.length) setMsg(r.bad.join('; ')); else setPaste(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => list && csv('Campaigns', [['Code', 'Name', 'Channel', 'From', 'To', 'Budget', 'Cost', 'Leads', 'Qualified', 'Won', 'Won value', 'Cost per lead', 'ROI %'], ...list.map(k => [k.code, k.name, CHANNEL[k.channel], k.start_on, k.end_on ?? '', k.budget, k.cost, k.leads, k.qualified, k.won, k.won_value, k.cost_per_lead ?? '', k.roi_pct ?? ''])]);
  return <>
    <Head title="Campaigns" text="Exhibitions, WhatsApp blasts, ads, marketplace listings and referral drives, with their budget and actual cost. Each campaign can have its own enquiry form link: anyone who fills it becomes a lead tagged with the campaign. You can also paste a list of visitors. A phone number already open as a lead gets a note instead of a second lead. ROI compares the value won with the cost."
      tools={<><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn" onClick={() => { setMsg(''); setPaste(null); setF({ code: '', name: '', channel: 'exhibition', start_on: today(), end_on: '', budget: '', cost: '', note: '' }); }}>New Campaign</button></>} />
    <Tabs t="CPN1" go={go} /><Agenda />
    {link && <div className="cd"><h2 data-sn="1">Enquiry Form for {link.name}</h2><p className="note">Put this link on the stall QR code, the ad or the WhatsApp message. A new link stops the old one.</p>
      <div className="tw"><table className="rp"><tbody><tr><td className="mono"><small>{linkFor(link.path)}</small></td><td><button className="btn" onClick={() => navigator.clipboard?.writeText(linkFor(link.path)).then(() => toast('Link copied'), () => toast('Copy the link by hand'))}>Copy Link</button><button className="btn" onClick={() => setLink(null)}>Hide</button></td></tr></tbody></table></div></div>}
    <div className={f || paste ? 'ent' : ''}><div className={f || paste ? 'col view' : ''}><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Campaign</th><th>Channel</th><th>Dates</th><th className="num">Cost ₹</th><th className="num">Leads</th><th className="num">Won</th><th className="num">Won ₹</th><th className="num">Per Lead ₹</th><th className="num">ROI</th><th></th></tr></thead>
      <tbody>{list?.length ? list.map(k => <tr key={k.id} className="click" onClick={() => { setMsg(''); setPaste(null); setF({ ...k, end_on: k.end_on ?? '' }); }}><td>{k.name}<small>{k.code}{k.status === 'closed' ? ' · closed' : k.form_live ? ' · form live' : ''}</small></td><td>{CHANNEL[k.channel]}</td>
        <td>{ddmmyyyy(k.start_on)}{k.end_on ? <small>to {ddmmyyyy(k.end_on)}</small> : null}</td><td className="num">{amt(k.cost)}<small>of {amt(k.budget) || 0}</small></td><td className="num">{k.leads}<small>{k.qualified} qualified</small></td><td className="num">{k.won}</td><td className="num">{amt(k.won_value)}</td><td className="num">{amt(k.cost_per_lead)}</td>
        <td className="num">{k.roi_pct == null ? '' : <span className={k.roi_pct >= 0 ? 'pos-t' : 'neg-t'}>{k.roi_pct}%</span>}</td>
        <td onClick={e => e.stopPropagation()}>{k.status === 'active' && <><button className="btn" onClick={() => form(k)}>Form Link</button><button className="btn" onClick={() => { setF(null); setMsg(''); setPaste({ id: k.id, name: k.name, text: '' }); }}>Paste Leads</button></>}</td></tr>)
        : <tr><td colSpan={10} className="empty">{list ? 'No campaigns yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? f.name : 'New Campaign'}</h2><div className="fg">
        <label className="fld"><span>Code</span><input className="in" autoFocus value={f.code} onChange={e => setF({ ...f, code: e.target.value })} /></label>
        <label className="fld wide"><span>Name</span><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>Channel</span><select className="in" value={f.channel} onChange={e => setF({ ...f, channel: e.target.value })}>{Object.entries(CHANNEL).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>From</span><DateInput className="in" value={f.start_on} onChange={e => setF({ ...f, start_on: e.target.value })} /></label>
        <label className="fld"><span>To</span><DateInput className="in" value={f.end_on} onChange={e => setF({ ...f, end_on: e.target.value })} /></label>
        <label className="fld"><span>Budget ₹</span><input className="in num" value={f.budget} onChange={e => setF({ ...f, budget: e.target.value })} /></label>
        <label className="fld"><span>Actual Cost ₹</span><input className="in num" value={f.cost} onChange={e => setF({ ...f, cost: e.target.value })} /></label>
        <label className="fld wide"><span>Note</span><input className="in" value={f.note ?? ''} onChange={e => setF({ ...f, note: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot">{f.id && f.status === 'active' && <button className="btn" onClick={() => send('PUT', `/api/crm/campaigns/${f.id}`, { status: 'closed' }).then(() => { toast('Campaign closed'); setF(null); reload(); }, e => setMsg(e.message))}>Close Campaign</button>}<span className="r"></span>
          <button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save Campaign</button></div></div></div>}
      {paste && <div className="col view"><div className="cd"><h2 data-sn="3">Paste Leads into {paste.name}</h2><p className="note">One person a line: name, phone, firm, city, e-mail, what they need (comma or tab between them, as copied from Excel). Up to 2,000 lines.</p>
        <div className="fg"><label className="fld wide"><span>List</span><textarea className="in" rows={10} autoFocus value={paste.text} onChange={e => setPaste({ ...paste, text: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setPaste(null)}>Close</button><button className="btn p" onClick={imp}>Add Leads</button></div></div></div>}
    </div></>;
}

// ---------- FC01 ----------
function Forecast({ go, toast }: Ctx) {
  const [month, setMonth] = useState(today().slice(0, 7)); const { data: f, reload } = useLoad<any>(`/api/crm/forecast?from=${month}&months=6`); const { data: t, reload: rt } = useLoad<any>(`/api/crm/targets?month=${month}`); const { data: w } = useLoad<any>('/api/crm/winloss');
  const [tv, setTv] = useState<Record<string, string>>({}); const [ed, setEd] = useState<Record<string, any>>({}); const [msg, setMsg] = useState('');
  useEffect(() => { setTv({}); }, [month]);
  const saveT = async () => { setMsg(''); try { await send('PUT', '/api/crm/targets', { month, rows: Object.entries(tv).map(([salesman_id, value]) => ({ salesman_id, value })) }); toast('Targets saved'); setTv({}); rt(); } catch (e: any) { setMsg(e.message); } };
  const saveL = async (id: string) => { try { await send('PUT', `/api/leads/${id}/forecast`, ed[id]); const { [id]: _, ...rest } = ed; setEd(rest); reload(); toast('Lead updated'); } catch (e: any) { toast(e.message); } };
  const fix = [...(f?.slipped ?? []), ...(f?.no_date ?? [])];
  return <>
    <Head title="Forecast and Targets" text="What is likely to close in the coming months. Each open lead counts at its value times its chance, which is its own chance or else the stage's (new 10%, contacted 20%, qualified 40%, quoted 60%). Commit is leads at 70% or more. Targets per salesman are measured on invoiced sales (the invoice's salesman, else the customer's)."
      tools={<input className="in" type="month" aria-label="month" value={month} onChange={e => e.target.value && setMonth(e.target.value)} />} />
    <Tabs t="FC01" go={go} /><Agenda />
    <div className="cd"><h2 data-sn="1">Forecast by Month</h2><div className="tw"><table className="rp"><thead><tr><th>Month</th><th className="num">Leads</th><th className="num">Best Case ₹</th><th className="num">Weighted ₹</th><th className="num">Commit ₹</th><th className="num">Won ₹</th></tr></thead>
      <tbody>{(f?.months ?? []).map((m: any) => <tr key={m.month}><td>{monthName(m.month)}</td><td className="num">{m.leads}</td><td className="num">{amt(m.best)}</td><td className="num">{amt(m.weighted)}</td><td className="num">{amt(m.commit)}</td><td className="num">{amt(m.won)}</td></tr>)}</tbody></table></div>
      {f?.by_salesman.length ? <div className="tw"><table className="rp"><thead><tr><th>Salesman (next 6 months)</th><th className="num">Leads</th><th className="num">Best Case ₹</th><th className="num">Weighted ₹</th></tr></thead><tbody>{f.by_salesman.map((s: any) => <tr key={s.salesman}><td>{s.salesman}</td><td className="num">{s.leads}</td><td className="num">{amt(s.best)}</td><td className="num">{amt(s.weighted)}</td></tr>)}</tbody></table></div> : null}</div>
    <div className="cd"><h2 data-sn="2">Leads Needing a Close Date ({fix.length})</h2><p className="note">Open leads with no expected close, or whose close date has passed. Give them a date and chance so the forecast is real.</p>
      <div className="tw"><table className="rp grid"><thead><tr><th>Lead</th><th>Stage</th><th className="num">Value ₹</th><th>Expected Close</th><th className="num">Chance %</th><th></th></tr></thead><tbody>{fix.length ? fix.slice(0, 40).map((l: any) => { const e = ed[l.id] ?? { expected_close: l.expected_close ?? '', probability: l.probability ?? '' };
        return <tr key={l.id}><td>{l.name}<small>{[l.firm, l.salesman].filter(Boolean).join(' · ')}</small></td><td>{STAGE[l.stage]}</td><td className="num">{amt(l.value)}</td>
          <td><DateInput className="in" value={e.expected_close} onChange={x => setEd({ ...ed, [l.id]: { ...e, expected_close: x.target.value } })} /></td>
          <td><input className="in num" aria-label={'chance ' + l.name} placeholder={String(l.chance)} value={e.probability} onChange={x => setEd({ ...ed, [l.id]: { ...e, probability: x.target.value } })} /></td><td>{ed[l.id] && <button className="btn" onClick={() => saveL(l.id)}>Save</button>}</td></tr>; })
        : <tr><td colSpan={6} className="empty">Every open lead has a close date ahead.</td></tr>}</tbody></table></div></div>
    <div className="cd"><h2 data-sn="3">Salesman Targets, {monthName(month)}</h2><div className="tw"><table className="rp grid"><thead><tr><th>Salesman</th><th className="num">Target ₹</th><th className="num">Invoiced ₹</th><th className="num">Done</th><th className="num">Leads Won ₹</th><th className="num">Closing This Month</th></tr></thead>
      <tbody>{t?.rows.length ? t.rows.map((r: any) => <tr key={r.salesman_id}><td>{r.name}</td><td><input className="in num" aria-label={'target ' + r.name} value={tv[r.salesman_id] ?? (r.target ? String(r.target) : '')} onChange={e => setTv({ ...tv, [r.salesman_id]: e.target.value })} /></td>
        <td className="num">{amt(r.invoiced)}</td><td className="num">{r.pct == null ? '' : <span className={r.pct >= 100 ? 'pos-t' : r.pct < 50 ? 'neg-t' : ''}>{r.pct}%</span>}</td><td className="num">{amt(r.won)}</td><td className="num">{r.closing}</td></tr>)
        : <tr><td colSpan={6} className="empty">{t ? 'Add salesmen in Salesmen and Beats first.' : 'Loading…'}</td></tr>}</tbody></table></div>
      <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn p" disabled={!Object.keys(tv).length} onClick={saveT}>Save Targets</button></div></div>
    <div className="cd"><h2 data-sn="4">Won and Lost This Year</h2><div className="tw"><table className="rp"><thead><tr><th>Salesman</th><th className="num">Won</th><th className="num">Lost</th><th className="num">Win Rate</th><th className="num">Won ₹</th><th className="num">Days to Win</th><th>Lost Mostly For</th></tr></thead>
      <tbody>{w?.rows.length ? w.rows.map((r: any) => <tr key={r.salesman}><td>{r.salesman}</td><td className="num">{r.won}</td><td className="num">{r.lost}</td><td className="num">{r.win_rate == null ? '' : r.win_rate + '%'}</td><td className="num">{amt(r.won_value)}</td><td className="num">{r.days_to_win ?? ''}</td><td>{r.top_reason ?? ''}</td></tr>)
        : <tr><td colSpan={7} className="empty">No leads closed this year yet.</td></tr>}</tbody></table></div></div>
  </>;
}

// ---------- public enquiry form ----------
export function EnquiryForm({ token }: { token: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [f, setF] = useState({ name: '', firm: '', phone: '', email: '', city: '', need: '' }); const [msg, setMsg] = useState(''); const [done, setDone] = useState(false);
  useEffect(() => { fetch('/api/portal/enquiry/' + token).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not open'); setD(j); }).catch(e => setErr(e.message)); }, [token]);
  const submit = async () => { setMsg(''); try { const r = await fetch('/api/portal/enquiry/' + token, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(f) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not send'); setDone(true); } catch (e: any) { setMsg(e.message); } };
  if (err) return <div className="pt-wrap"><div className="cd empty">{err}</div></div>;
  if (!d) return null;
  const fld = (k: keyof typeof f, label: string, wide = false, attrs: any = {}) => <label className={'fld' + (wide ? ' wide' : '')}><span>{label}</span><input className="in" value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} {...attrs} /></label>;
  return <div className="pt-wrap" style={{ '--sn': '"ENQ1"' } as React.CSSProperties}>
    <div className="pt-head"><div><span>{d.campaign}</span><h1>{d.company}</h1><p>Tell us what you need and we will call you back.</p></div></div>
    {done ? <div className="cd"><p className="note">Thank you, {f.name}. We have your enquiry and will call you on {f.phone}.</p></div>
      : <div className="cd"><h2 data-sn="1">Your Enquiry</h2><div className="fg">{fld('name', 'Your Name', false, { autoFocus: true })}{fld('phone', 'Mobile', false, { inputMode: 'tel' })}{fld('firm', 'Firm')}{fld('city', 'City')}{fld('email', 'E-mail', false, { type: 'email' })}
        <label className="fld wide"><span>What Do You Need?</span><textarea className="in" rows={4} value={f.need} onChange={e => setF({ ...f, need: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn p" onClick={submit}>Send Enquiry</button></div></div>}
  </div>;
}
