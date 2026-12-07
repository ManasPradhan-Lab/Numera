// SVC-01..04 Service and warranty: AMC1 AMC Contracts (billing, visits, renewal), WAR1 Warranty (from sales or by hand),
// TKT1 Service Tickets (cover, engineer, spares, resolve, sign-off and bill), CPA1 Complaints and CAPA.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { AMC1: 'AMC Contracts', WAR1: 'Warranty', TKT1: 'Service Tickets', CPA1: 'Complaints and CAPA' };
const STATE: Record<string, [string, string]> = { active: ['In force', 'ok'], expiring: ['Ending soon', 'warn'], expired: ['Expired', 'bad'], upcoming: ['Starts later', 'mute'], renewed: ['Renewed', 'mute'], cancelled: ['Cancelled', 'mute'], void: ['Void', 'mute'],
  open: ['Open', 'warn'], assigned: ['Assigned', 'warn'], resolved: ['Resolved', 'ok'], closed: ['Closed', 'mute'], investigating: ['Investigating', 'warn'], action: ['Action taken', 'ok'],
  warranty: ['Warranty', 'ok'], amc: ['AMC', 'ok'], chargeable: ['Chargeable', 'warn'] };
const KIND: Record<string, string> = { comprehensive: 'Comprehensive', non_comprehensive: 'Non-comprehensive', labour_only: 'Labour only' };
const TKIND: Record<string, string> = { breakdown: 'Breakdown', installation: 'Installation', visit: 'Preventive visit', warranty: 'Warranty claim' };
const BILL: Record<string, string> = { upfront: 'Upfront', quarterly: 'Quarterly', monthly: 'Monthly' };
const today = () => new Date().toLocaleDateString('en-CA');
const nowLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const plusMonths = (d: string, n: number) => { const x = new Date(d + 'T00:00:00'); x.setMonth(x.getMonth() + n); x.setDate(x.getDate() - 1); return x.toLocaleDateString('en-CA'); };
const stampTxt = (s: string | null) => s ? `${ddmmyyyy(s.slice(0, 10))} ${s.slice(11, 16)}` : '';
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ s }: { s: string }) => { const [n, k] = STATE[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;
const useCustomers = () => { const { data } = useLoad<any[]>('/api/ledgers'); return (data ?? []).filter(l => l.group_code === 'sd' || ['customer', 'both'].includes(l.party_type)); };
const useItems = () => { const { data } = useLoad<any[]>('/api/items'); return data ?? []; };

export function ServiceScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'TKT1';
  return <div>
    <div className="path">Sales › Service › <b>{TABS[t]}</b></div>
    {t === 'AMC1' && <Contracts {...c} />}{t === 'WAR1' && <Warranty {...c} />}{t === 'TKT1' && <Tickets {...c} />}{t === 'CPA1' && <Complaints {...c} />}
  </div>;
}
function Summary() {
  const { data: s } = useLoad<any>('/api/service/summary'); if (!s) return null;
  return <section className="kp">{[['Open Calls', s.tickets_open], ['Past Response Time', s.tickets_late], ['Contracts to Bill', s.contracts_to_bill], ['Visits Behind Plan', s.visits_behind], ['Contracts Ending', s.contracts_expiring], ['Open Complaints', s.complaints_open]]
    .map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>;
}

// ---------- AMC1 ----------
function Contracts({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/service/contracts'); const cus = useCustomers(); const items = useItems();
  const [f, setF] = useState<any>(null); const [sel, setSel] = useState<any>(null); const [x, setX] = useState<any>({}); const [msg, setMsg] = useState('');
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); try { const r = await fn(); toast(m(r)); setF(null); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => list && csv('AMC Contracts', [['Contract', 'Customer', 'Kind', 'From', 'To', 'Value', 'Billing', 'Billed', 'Visits a year', 'Visits done', 'Calls', 'Spares cost', 'State'],
    ...list.map(k => [k.number, k.customer, KIND[k.kind], k.from_date, k.to_date, k.value, BILL[k.billing], k.billed, k.visits, k.visits_done, k.calls, k.spares_cost, STATE[k.state]?.[0]])]);
  return <>
    <div className="ph"><div><h1>AMC Contracts</h1><p>Annual maintenance and service contracts: what is covered, the period, value and how it is billed, preventive visits a year and the response time promised. Bills go out in advance at the start of each period; calls under the contract are not charged.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => { setMsg(''); setSel(null); setF({ customer_id: '', kind: 'comprehensive', from_date: today(), to_date: plusMonths(today(), 12), value: '', billing: 'upfront', item_id: '', visits: 4, response_hours: '', covers: [], note: '' }); }}>New Contract</button></div></div>
    <Tabs t="AMC1" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Contract</th><th>Customer</th><th>Period</th><th className="num">Value</th><th>Billing</th><th>Visits</th><th>State</th></tr></thead>
      <tbody>{list?.length ? list.map(k => <tr key={k.id} className="click" onClick={() => { setMsg(''); setF(null); setSel(k); setX({ date: today(), value: k.value }); }}><td className="mono">{k.number}<small>{KIND[k.kind]}</small></td><td>{k.customer}</td>
        <td>{ddmmyyyy(k.from_date)} to {ddmmyyyy(k.to_date)}</td><td className="num">{amt(k.value)}<small>billed {amt(k.billed)}</small></td><td>{BILL[k.billing]}{k.to_bill ? <small className="neg-t">{k.to_bill} to bill</small> : null}</td>
        <td>{k.visits_done} of {k.visits}{k.visits_behind ? <small className="neg-t">behind plan</small> : k.next_visit ? <small>next {ddmmyyyy(k.next_visit)}</small> : null}</td><td><Pill s={k.state} /></td></tr>)
        : <tr><td colSpan={7} className="empty">{list ? 'No contracts yet. Start one with New Contract.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.number} · {sel.customer}</h2>
        <p className="note">{KIND[sel.kind]}, {ddmmyyyy(sel.from_date)} to {ddmmyyyy(sel.to_date)}{sel.response_hours ? `, response within ${sel.response_hours} hours` : ''}{sel.renewed_from ? `, renewal of ${sel.renewed_from}` : ''}. Calls so far {sel.calls}, spares used ₹{amt(sel.spares_cost)}.</p>
        <div className="tw"><table className="rp"><thead><tr><th>Bill Period</th><th className="num">Amount</th><th>Invoice</th></tr></thead><tbody>{sel.periods.map((p: any) => <tr key={p.from}><td>{ddmmyyyy(p.from)} to {ddmmyyyy(p.to)}</td><td className="num">{amt(p.amount)}</td><td className="mono">{p.bill?.number ?? ''}</td></tr>)}</tbody></table></div>
        {sel.visit_plan.length ? <p className="note">Visit plan: {sel.visit_plan.map((d: string, i: number) => `${ddmmyyyy(d)}${i < sel.visits_done ? ' (done)' : ''}`).join(', ')}</p> : null}
        {sel.status === 'active' && <div className="fg"><label className="fld"><span>Bill Date</span><DateInput className="in" value={x.date} onChange={e => setX({ ...x, date: e.target.value })} /></label>
          <label className="fld"><span>Renewal Value</span><input className="in" value={x.value} onChange={e => setX({ ...x, value: e.target.value })} /></label>
          <label className="fld wide"><span>Reason (to cancel)</span><input className="in" value={x.reason ?? ''} onChange={e => setX({ ...x, reason: e.target.value })} /></label></div>}
        <Err msg={msg} />
        <div className="foot">{sel.status === 'active' && <><button className="btn" onClick={() => run(() => send('POST', `/api/service/contracts/${sel.id}/cancel`, { reason: x.reason }), () => `${sel.number} cancelled`)}>Cancel Contract</button>
          <button className="btn" onClick={() => run(() => send('POST', `/api/service/contracts/${sel.id}/renew`, { value: x.value }), r => `Renewed as ${r.number}`)}>Renew</button></>}
          <button className="btn" onClick={() => go('TKT1')}>Calls</button><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {sel.status !== 'cancelled' && <button className="btn p" onClick={() => run(() => send('POST', `/api/service/contracts/${sel.id}/bill`, { date: x.date }), r => `Invoice ${r.number} for ${r.periods} period(s)`)}>Bill Due Periods</button>}</div></div></div>}
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">New Contract</h2><div className="fg">
        <label className="fld"><span>Customer</span><select className="in" autoFocus value={f.customer_id} onChange={e => set('customer_id', e.target.value)}><option value="">Choose…</option>{cus.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={e => set('kind', e.target.value)}>{Object.entries(KIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>From</span><DateInput className="in" value={f.from_date} onChange={e => setF({ ...f, from_date: e.target.value, to_date: plusMonths(e.target.value, 12) })} /></label>
        <label className="fld"><span>To</span><DateInput className="in" value={f.to_date} onChange={e => set('to_date', e.target.value)} /></label>
        <label className="fld"><span>Value (before GST)</span><input className="in" value={f.value} onChange={e => set('value', e.target.value)} /></label>
        <label className="fld"><span>Billing</span><select className="in" value={f.billing} onChange={e => set('billing', e.target.value)}>{Object.entries(BILL).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Service Item for Bills</span><select className="in" value={f.item_id} onChange={e => set('item_id', e.target.value)}><option value="">Choose…</option>{items.filter(i => i.is_service).map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
        <label className="fld"><span>Visits a Year</span><input className="in" value={f.visits} onChange={e => set('visits', e.target.value)} /></label>
        <label className="fld"><span>Response Within (Hours)</span><input className="in" value={f.response_hours} placeholder="By priority if blank" onChange={e => set('response_hours', e.target.value)} /></label></div>
        <h2 data-sn="3">Equipment Covered</h2><p className="note">Leave empty to cover all of the customer's equipment.</p>
        <div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th>Serial No.</th><th>Location</th></tr></thead><tbody>{f.covers.map((l: any, i: number) => <tr key={i}>
          <td><select className="in" aria-label="item" value={l.item_id} onChange={e => set('covers', f.covers.map((x: any, j: number) => j === i ? { ...x, item_id: e.target.value } : x))}><option value="">Choose…</option>{items.filter(x => !x.is_service).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></td>
          <td><input className="in" aria-label="serial" value={l.serial_no} onChange={e => set('covers', f.covers.map((x: any, j: number) => j === i ? { ...x, serial_no: e.target.value } : x))} /></td>
          <td><input className="in" aria-label="location" value={l.location} onChange={e => set('covers', f.covers.map((x: any, j: number) => j === i ? { ...x, location: e.target.value } : x))} /></td></tr>)}</tbody></table></div>
        <button className="btn" onClick={() => set('covers', [...f.covers, { item_id: '', serial_no: '', location: '' }])}>Add Equipment</button>
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/service/contracts', f), r => `${r.number} made`)}>Save Contract</button></div></div></div>}</div>
  </>;
}

// ---------- WAR1 ----------
function Warranty({ go, toast }: Ctx) {
  const [q, setQ] = useState(''); const { data: list, reload } = useLoad<any[]>('/api/service/warranties' + (q ? '?q=' + encodeURIComponent(q) : '')); const cus = useCustomers(); const items = useItems();
  const [f, setF] = useState<any>(null); const [sel, setSel] = useState<any>(null); const [why, setWhy] = useState(''); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); try { const r = await fn(); toast(m(r)); setF(null); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => list && csv('Warranty Register', [['Item', 'Serial', 'Customer', 'Invoice', 'Sold on', 'Months', 'Ends on', 'Claims', 'Cost', 'State'], ...list.map(w => [w.item, w.serial_no, w.customer ?? '', w.invoice ?? '', w.sold_on, w.months, w.ends_on, w.claims, w.cost, STATE[w.state]?.[0]])]);
  return <>
    <div className="ph"><div><h1>Warranty</h1><p>Serial-wise warranty register. Serials sold on sales invoices are registered from the item's warranty months; older sales can be added by hand. A service call on a serial under warranty is not charged, and the cost of parts is tracked against the product.</p></div>
      <div className="tools rp-bar"><input className="in" aria-label="Search" placeholder="Serial, item or customer" value={q} onChange={e => setQ(e.target.value)} /><button className="btn" onClick={exp} disabled={!list}>Export</button>
        <button className="btn" onClick={() => { setMsg(''); setSel(null); setF({ item_id: '', serial_no: '', customer_id: '', sold_on: today(), months: '', note: '' }); }}>Add by Hand</button>
        <button className="btn p" onClick={() => run(() => send('POST', '/api/service/warranties/pull', {}), r => r.registered ? `${r.registered} serials registered from sales` : 'Nothing new sold with a warranty')}>Register from Sales</button></div></div>
    <Tabs t="WAR1" go={go} /><Err msg={!f && !sel ? msg : ''} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Item</th><th>Serial No.</th><th>Customer</th><th>Sold</th><th>Warranty Till</th><th className="num">Claims</th><th>State</th></tr></thead>
      <tbody>{list?.length ? list.map(w => <tr key={w.id} className="click" onClick={() => { setMsg(''); setF(null); setWhy(''); setSel(w); }}><td>{w.item}</td><td className="mono">{w.serial_no}</td><td>{w.customer ?? ''}</td><td>{ddmmyyyy(w.sold_on)}<small>{w.invoice ?? 'by hand'}</small></td>
        <td>{ddmmyyyy(w.ends_on)}<small>{w.months} months</small></td><td className="num">{w.claims}{w.cost ? <small>₹{amt(w.cost)}</small> : null}</td><td><Pill s={w.state} /></td></tr>)
        : <tr><td colSpan={7} className="empty">{list ? 'No warranties registered. Use Register from Sales.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.item} · {sel.serial_no}</h2><p className="note">{sel.customer ?? 'No customer'}; sold {ddmmyyyy(sel.sold_on)}{sel.invoice ? ` on ${sel.invoice}` : ''}; warranty {sel.months} months till {ddmmyyyy(sel.ends_on)}. {sel.claims} claims, parts ₹{amt(sel.cost)}.</p>
        {sel.note && <p className="note" style={{ whiteSpace: 'pre-wrap' }}>{sel.note}</p>}
        {sel.status === 'active' && <div className="fg"><label className="fld wide"><span>Reason (to void)</span><input className="in" autoFocus value={why} onChange={e => setWhy(e.target.value)} /></label></div>}
        <Err msg={msg} />
        <div className="foot">{sel.status === 'active' && <button className="btn" onClick={() => run(() => send('POST', `/api/service/warranties/${sel.id}/void`, { reason: why }), () => 'Warranty void')}>Void Warranty</button>}<span className="r"></span>
          <button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={() => go('TKT1')}>Service Calls</button></div></div></div>}
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">Add Warranty by Hand</h2><div className="fg">
        <label className="fld"><span>Item</span><select className="in" autoFocus value={f.item_id} onChange={e => { const it = items.find(i => i.id === e.target.value); setF({ ...f, item_id: e.target.value, months: it?.warranty_months ?? f.months }); }}><option value="">Choose…</option>{items.filter(i => !i.is_service).map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
        <label className="fld"><span>Serial No.</span><input className="in" value={f.serial_no} onChange={e => setF({ ...f, serial_no: e.target.value })} /></label>
        <label className="fld"><span>Customer</span><select className="in" value={f.customer_id} onChange={e => setF({ ...f, customer_id: e.target.value })}><option value="">Choose…</option>{cus.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label className="fld"><span>Sold or Installed On</span><DateInput className="in" value={f.sold_on} onChange={e => setF({ ...f, sold_on: e.target.value })} /></label>
        <label className="fld"><span>Months</span><input className="in" value={f.months} onChange={e => setF({ ...f, months: e.target.value })} /></label>
        <label className="fld wide"><span>Note</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></div>
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/service/warranties', f), () => 'Warranty added')}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- TKT1 ----------
function Tickets({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/service/tickets'); const { data: an } = useLoad<any>('/api/service/analysis'); const cus = useCustomers(); const items = useItems(); const { data: ks } = useLoad<any[]>('/api/service/contracts');
  const [f, setF] = useState<any>(null); const [sel, setSel] = useState<any>(null); const [x, setX] = useState<any>({}); const [msg, setMsg] = useState(''); const [cover, setCover] = useState<any>(null);
  const run = async (fn: () => Promise<any>, m: (r: any) => string, keep = false) => { setMsg(''); try { const r = await fn(); toast(m(r)); setF(null); reload(); if (keep && sel) setSel({ ...sel, ...(await send('GET', '/api/service/tickets/' + sel.id)) }); else setSel(null); } catch (e: any) { setMsg(e.message); } };
  const look = async (g: any) => { setF(g); setCover(null); if (g.customer_id) try { setCover(await send('GET', `/api/service/cover?customer_id=${g.customer_id}&item_id=${g.item_id || ''}&serial_no=${encodeURIComponent(g.serial_no || '')}`)); } catch { /* shown on save */ } };
  const open = (t: any) => { setMsg(''); setF(null); setSel(t); setX({ engineer: t.engineer ?? '', finding: t.finding ?? '', action: t.action ?? '', resolved_at: nowLocal(), spare: '', qty: '1', signed_by: '', rating: '', feedback: '', charge: '', item_id: '' }); };
  const exp = () => list && csv('Service Tickets', [['Ticket', 'Opened', 'Customer', 'Item', 'Serial', 'Kind', 'Cover', 'Priority', 'Engineer', 'Due', 'Resolved', 'Hours', 'Late', 'Spares cost', 'Charge', 'Invoice', 'Rating', 'Status'],
    ...list.map(t => [t.number, t.opened_at, t.customer, t.item ?? '', t.serial_no ?? '', TKIND[t.kind], t.cover, t.priority, t.engineer ?? '', t.due_at, t.resolved_at ?? '', t.hours, t.late ? 'Yes' : '', t.spares_cost, t.charge, t.invoice ?? '', t.rating ?? '', t.status])]);
  return <>
    <div className="ph"><div><h1>Service Tickets</h1><p>Customer calls from logging to sign-off. Numera works out whether a call is under warranty, under an AMC or chargeable, and when the response is due. Spares on a covered call are issued from stock at cost; on a chargeable call they go on the bill with the visit charge.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => { setMsg(''); setSel(null); look({ customer_id: '', item_id: '', serial_no: '', kind: 'breakdown', priority: 'normal', problem: '', contact: '', site: '', engineer: '', contract_id: '' }); }}>New Ticket</button></div></div>
    <Tabs t="TKT1" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Ticket</th><th>Customer</th><th>Equipment</th><th>Problem</th><th>Cover</th><th>Engineer</th><th>Due</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(t => <tr key={t.id} className="click" onClick={() => open(t)}><td className="mono">{t.number}<small>{stampTxt(t.opened_at)}</small></td><td>{t.customer}{t.site ? <small>{t.site}</small> : null}</td>
        <td>{t.item ?? ''}{t.serial_no ? <small className="mono">{t.serial_no}</small> : null}</td><td className="wr">{t.problem}<small>{TKIND[t.kind]}{t.priority !== 'normal' ? ` · ${t.priority}` : ''}</small></td><td><Pill s={t.cover} />{t.contract ? <small>{t.contract}</small> : null}</td>
        <td>{t.engineer ?? ''}</td><td className={t.late ? 'neg-t' : ''}>{stampTxt(t.due_at)}</td><td><Pill s={t.status} />{t.invoice ? <small>{t.invoice}</small> : null}</td></tr>)
        : <tr><td colSpan={8} className="empty">{list ? 'No service calls yet. Log one with New Ticket.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      {an && an.engineers.length ? <div className="cd"><h2 data-sn="1">Engineers, Last 90 Days</h2><div className="tw"><table className="rp"><thead><tr><th>Engineer</th><th className="num">Calls</th><th className="num">Resolved</th><th className="num">Avg Hours</th><th className="num">In Time</th><th className="num">Rating</th></tr></thead>
        <tbody>{an.engineers.map((e: any) => <tr key={e.engineer}><td>{e.engineer}</td><td className="num">{e.calls}</td><td className="num">{e.resolved}</td><td className="num">{e.avg_hours ?? ''}</td><td className="num">{e.in_time_pct == null ? '' : e.in_time_pct + '%'}</td><td className="num">{e.rating ?? ''}</td></tr>)}</tbody></table></div>
        {an.repeats.length ? <p className="note">Repeat calls: {an.repeats.map((r: any) => `${r.item} ${r.serial_no} (${r.calls} calls: ${r.tickets.join(', ')})`).join('; ')}</p> : null}</div> : null}</div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="2">{sel.number} · {sel.customer}</h2>
        <p className="note">{TKIND[sel.kind]}{sel.item ? ` on ${sel.item}` : ''}{sel.serial_no ? ` ${sel.serial_no}` : ''}. Logged {stampTxt(sel.opened_at)}, response due {stampTxt(sel.due_at)}{sel.contact ? `. Contact ${sel.contact}` : ''}.</p>
        <p style={{ whiteSpace: 'pre-wrap' }}>{sel.problem}</p><p><Pill s={sel.cover} /> <Pill s={sel.status} /></p>
        {sel.spares.length ? <div className="tw"><table className="rp"><thead><tr><th>Spare</th><th className="num">Qty</th><th className="num">{sel.cover === 'chargeable' ? 'Rate' : 'Cost'}</th><th>Entry</th></tr></thead>
          <tbody>{sel.spares.map((s: any, i: number) => <tr key={i}><td>{s.item}</td><td className="num">{s.qty}</td><td className="num">{amt(s.to_bill ? s.rate : s.value)}</td><td className="mono">{s.journal ?? (s.to_bill ? 'on the bill' : '')}</td></tr>)}</tbody></table></div> : null}
        {sel.finding || sel.action ? <p className="note">{sel.finding ? `Found: ${sel.finding}. ` : ''}{sel.action ? `Done: ${sel.action}.` : ''}{sel.signed_by ? ` Signed off by ${sel.signed_by}${sel.rating ? `, rating ${sel.rating}/5` : ''}.` : ''}</p> : null}
        {['open', 'assigned'].includes(sel.status) && <div className="fg"><label className="fld"><span>Engineer</span><input className="in" autoFocus value={x.engineer} onChange={e => setX({ ...x, engineer: e.target.value })} /></label>
          <label className="fld"><span>Fault Found</span><input className="in" value={x.finding} onChange={e => setX({ ...x, finding: e.target.value })} /></label>
          <label className="fld wide"><span>Action Taken</span><input className="in" value={x.action} onChange={e => setX({ ...x, action: e.target.value })} /></label>
          <label className="fld"><span>Resolved At</span><input className="in" type="datetime-local" value={x.resolved_at} onChange={e => setX({ ...x, resolved_at: e.target.value })} /></label></div>}
        {['open', 'assigned', 'resolved'].includes(sel.status) && <div className="fg"><label className="fld"><span>Spare</span><select className="in" value={x.spare} onChange={e => setX({ ...x, spare: e.target.value })}><option value="">Choose…</option>{items.filter(i => !i.is_service).map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
          <label className="fld"><span>Qty</span><input className="in" value={x.qty} onChange={e => setX({ ...x, qty: e.target.value })} /></label>
          <button className="btn" onClick={() => run(() => send('POST', `/api/service/tickets/${sel.id}/spares`, { lines: [{ item_id: x.spare, qty: x.qty }] }), r => r.journal ? `Issued on ${r.journal}` : 'Added to the bill', true)}>{sel.cover === 'chargeable' ? 'Add to Bill' : 'Issue Spare'}</button></div>}
        {sel.status === 'resolved' && <div className="fg"><label className="fld"><span>Signed Off By</span><input className="in" autoFocus value={x.signed_by} onChange={e => setX({ ...x, signed_by: e.target.value })} /></label>
          <label className="fld"><span>Rating (1 to 5)</span><input className="in" value={x.rating} onChange={e => setX({ ...x, rating: e.target.value })} /></label>
          <label className="fld wide"><span>Customer Feedback</span><input className="in" value={x.feedback} onChange={e => setX({ ...x, feedback: e.target.value })} /></label>
          {sel.cover === 'chargeable' && <><label className="fld"><span>Visit Charge</span><input className="in" value={x.charge} onChange={e => setX({ ...x, charge: e.target.value })} /></label>
            <label className="fld"><span>Service Item</span><select className="in" value={x.item_id} onChange={e => setX({ ...x, item_id: e.target.value })}><option value="">Choose…</option>{items.filter(i => i.is_service).map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label></>}</div>}
        {!['closed', 'cancelled'].includes(sel.status) && <div className="fg"><label className="fld wide"><span>Reason (to cancel)</span><input className="in" value={x.reason ?? ''} onChange={e => setX({ ...x, reason: e.target.value })} /></label></div>}
        <Err msg={msg} />
        <div className="foot">{!['closed', 'cancelled'].includes(sel.status) && <button className="btn" onClick={() => run(() => send('POST', `/api/service/tickets/${sel.id}/cancel`, { reason: x.reason }), () => `${sel.number} cancelled`)}>Cancel Ticket</button>}
          {['open', 'assigned'].includes(sel.status) && <button className="btn" onClick={() => run(() => send('POST', `/api/service/tickets/${sel.id}/assign`, { engineer: x.engineer }), () => `Assigned to ${x.engineer}`, true)}>Assign</button>}
          <span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {['open', 'assigned'].includes(sel.status) && <button className="btn p" onClick={() => run(() => send('POST', `/api/service/tickets/${sel.id}/resolve`, { engineer: x.engineer, finding: x.finding, action: x.action, resolved_at: x.resolved_at }), () => `${sel.number} resolved`, true)}>Resolve</button>}
          {sel.status === 'resolved' && <button className="btn p" onClick={() => run(() => send('POST', `/api/service/tickets/${sel.id}/close`, { signed_by: x.signed_by, rating: x.rating, feedback: x.feedback, charge: x.charge, item_id: x.item_id }), r => r.invoice ? `Closed and billed on ${r.invoice}` : `${sel.number} closed`)}>Sign Off and Close</button>}</div></div></div>}
      {f && <div className="col view"><div className="cd"><h2 data-sn="3">New Ticket</h2><div className="fg">
        <label className="fld"><span>Customer</span><select className="in" autoFocus value={f.customer_id} onChange={e => look({ ...f, customer_id: e.target.value })}><option value="">Choose…</option>{cus.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>{Object.entries(TKIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Equipment</span><select className="in" value={f.item_id} onChange={e => look({ ...f, item_id: e.target.value })}><option value="">Choose…</option>{items.filter(i => !i.is_service).map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
        <label className="fld"><span>Serial No.</span><input className="in" value={f.serial_no} onChange={e => setF({ ...f, serial_no: e.target.value })} onBlur={() => look(f)} /></label>
        {f.kind === 'visit' && <label className="fld"><span>Contract</span><select className="in" value={f.contract_id} onChange={e => setF({ ...f, contract_id: e.target.value })}><option value="">Choose…</option>{(ks ?? []).filter(k => k.customer_id === f.customer_id && ['active', 'expiring'].includes(k.state)).map(k => <option key={k.id} value={k.id}>{k.number}</option>)}</select></label>}
        <label className="fld wide"><span>{f.kind === 'visit' ? 'Visit For' : 'Problem'}</span><textarea className="in" rows={2} value={f.problem} onChange={e => setF({ ...f, problem: e.target.value })} /></label>
        <label className="fld"><span>Priority</span><select className="in" value={f.priority} onChange={e => setF({ ...f, priority: e.target.value })}>{['low', 'normal', 'high', 'critical'].map(p => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}</select></label>
        <label className="fld"><span>Contact</span><input className="in" value={f.contact} placeholder="Name and phone" onChange={e => setF({ ...f, contact: e.target.value })} /></label>
        <label className="fld"><span>Site</span><input className="in" value={f.site} onChange={e => setF({ ...f, site: e.target.value })} /></label>
        <label className="fld"><span>Engineer</span><input className="in" value={f.engineer} placeholder="Assign now or later" onChange={e => setF({ ...f, engineer: e.target.value })} /></label></div>
        {cover && <p className="note"><Pill s={cover.cover} /> {cover.detail}</p>}
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/service/tickets', f), r => `${r.number} logged (${r.cover})`)}>Log Ticket</button></div></div></div>}</div>
  </>;
}

// ---------- CPA1 ----------
function Complaints({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/service/complaints'); const cus = useCustomers(); const items = useItems();
  const [f, setF] = useState<any>(null); const [sel, setSel] = useState<any>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { await fn(); toast(m); setF(null); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => list && csv('Complaints and CAPA', [['No.', 'Received', 'Customer', 'Item', 'Batch/serial', 'Category', 'Severity', 'Complaint', 'Containment', 'Root cause', 'Corrective', 'Preventive', 'Owner', 'Target', 'Status', 'Effective', 'Closed', 'Days'],
    ...list.map(p => [p.number, p.received_on, p.customer, p.item ?? '', p.batch_or_serial ?? '', p.category, p.severity, p.description, p.containment ?? '', p.root_cause ?? '', p.corrective ?? '', p.preventive ?? '', p.owner ?? '', p.target_on ?? '', p.status, p.effective == null ? '' : p.effective ? 'Yes' : 'No', p.closed_on ?? '', p.age])]);
  const S = (k: string, v: any) => setSel({ ...sel, [k]: v });
  return <>
    <div className="ph"><div><h1>Complaints and CAPA</h1><p>Customer complaints with the containment done straight away, the five whys to the root cause, and the corrective and preventive action with an owner and target date. A complaint closes only once the action is checked for effect.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => { setMsg(''); setSel(null); setF({ customer_id: '', item_id: '', batch_or_serial: '', category: 'quality', severity: 'minor', description: '', containment: '', owner: '', received_on: today() }); }}>New Complaint</button></div></div>
    <Tabs t="CPA1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>No.</th><th>Customer</th><th>Complaint</th><th>Severity</th><th>Owner</th><th>Target</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(p => <tr key={p.id} className="click" onClick={() => { setMsg(''); setF(null); setSel({ ...p, why: [...p.why, '', '', '', '', ''].slice(0, 5), effective: p.effective ?? true, closure_note: p.closure_note ?? '' }); }}>
        <td className="mono">{p.number}<small>{ddmmyyyy(p.received_on)}</small></td><td>{p.customer}{p.item ? <small>{p.item}{p.batch_or_serial ? ` ${p.batch_or_serial}` : ''}</small> : null}</td><td className="wr">{p.description}<small>{p.category}</small></td>
        <td>{p.severity}</td><td>{p.owner ?? ''}</td><td className={p.overdue ? 'neg-t' : ''}>{p.target_on ? ddmmyyyy(p.target_on) : ''}</td><td><Pill s={p.status} />{p.status === 'closed' ? <small>{p.age} days</small> : null}</td></tr>)
        : <tr><td colSpan={7} className="empty">{list ? 'No complaints logged.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.number} · {sel.customer}</h2><p style={{ whiteSpace: 'pre-wrap' }}>{sel.description}</p>
        <div className="fg"><label className="fld wide"><span>Containment (Done Straight Away)</span><input className="in" autoFocus value={sel.containment ?? ''} disabled={sel.status === 'closed'} onChange={e => S('containment', e.target.value)} /></label>
          {sel.why.map((w: string, i: number) => <label key={i} className="fld wide"><span>Why {i + 1}</span><input className="in" value={w} disabled={sel.status === 'closed'} onChange={e => S('why', sel.why.map((y: string, j: number) => j === i ? e.target.value : y))} /></label>)}
          <label className="fld wide"><span>Root Cause</span><input className="in" value={sel.root_cause ?? ''} disabled={sel.status === 'closed'} onChange={e => S('root_cause', e.target.value)} /></label>
          <label className="fld wide"><span>Corrective Action</span><input className="in" value={sel.corrective ?? ''} disabled={sel.status === 'closed'} onChange={e => S('corrective', e.target.value)} /></label>
          <label className="fld wide"><span>Preventive Action</span><input className="in" value={sel.preventive ?? ''} disabled={sel.status === 'closed'} onChange={e => S('preventive', e.target.value)} /></label>
          <label className="fld"><span>Owner</span><input className="in" value={sel.owner ?? ''} disabled={sel.status === 'closed'} onChange={e => S('owner', e.target.value)} /></label>
          <label className="fld"><span>Target</span><DateInput className="in" value={sel.target_on ?? ''} disabled={sel.status === 'closed'} onChange={e => S('target_on', e.target.value)} /></label>
          {sel.status !== 'closed' && <><label className="chkl"><input type="checkbox" checked={sel.effective} onChange={e => S('effective', e.target.checked)} /><span>Action checked and effective</span></label>
            <label className="fld wide"><span>Closure Note</span><input className="in" value={sel.closure_note} onChange={e => S('closure_note', e.target.value)} /></label></>}</div>
        <Err msg={msg} />
        <div className="foot">{sel.status !== 'closed' && <button className="btn" onClick={() => run(() => send('POST', `/api/service/complaints/${sel.id}/close`, { effective: sel.effective, closure_note: sel.closure_note }), `${sel.number} closed`)}>Close Complaint</button>}
          <span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {sel.status !== 'closed' && <button className="btn p" onClick={() => run(() => send('PUT', `/api/service/complaints/${sel.id}`, sel), 'Investigation saved')}>Save</button>}</div></div></div>}
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">New Complaint</h2><div className="fg">
        <label className="fld"><span>Customer</span><select className="in" autoFocus value={f.customer_id} onChange={e => setF({ ...f, customer_id: e.target.value })}><option value="">Choose…</option>{cus.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label className="fld"><span>Received On</span><DateInput className="in" value={f.received_on} onChange={e => setF({ ...f, received_on: e.target.value })} /></label>
        <label className="fld"><span>Item</span><select className="in" value={f.item_id} onChange={e => setF({ ...f, item_id: e.target.value })}><option value="">Choose…</option>{items.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
        <label className="fld"><span>Batch or Serial</span><input className="in" value={f.batch_or_serial} onChange={e => setF({ ...f, batch_or_serial: e.target.value })} /></label>
        <label className="fld"><span>Category</span><select className="in" value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>{['quality', 'delivery', 'billing', 'service', 'other'].map(k => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}</select></label>
        <label className="fld"><span>Severity</span><select className="in" value={f.severity} onChange={e => setF({ ...f, severity: e.target.value })}>{['minor', 'major', 'critical'].map(k => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}</select></label>
        <label className="fld wide"><span>Complaint</span><textarea className="in" rows={3} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></label>
        <label className="fld wide"><span>Containment</span><input className="in" value={f.containment} placeholder="Stock held, replacement sent…" onChange={e => setF({ ...f, containment: e.target.value })} /></label>
        <label className="fld"><span>Owner</span><input className="in" value={f.owner} onChange={e => setF({ ...f, owner: e.target.value })} /></label></div>
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/service/complaints', f), 'Complaint logged')}>Log Complaint</button></div></div></div>}</div>
  </>;
}
