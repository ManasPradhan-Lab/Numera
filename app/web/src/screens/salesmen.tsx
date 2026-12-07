// SM01 Salesmen and Beats (SAL-12): salesmen with their commission, beats (routes of customers visited on set days),
// the day's visit plan, and commission for a period with one-click posting.
import { useState } from 'react';
import { Icon } from '../lib/icons';
import { useLoad, send, Field, ddmmyyyy, DateInput } from '../lib/ui';
import { usePeriod, PeriodBar, csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const DN: Record<string, string> = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
const today = () => new Date().toLocaleDateString('en-CA');

export function Salesmen({ toast, go }: Ctx) {
  const [tab, setTab] = useState<'men' | 'beats' | 'plan' | 'comm'>('men');
  const { data: men, reload } = useLoad<any[]>('/api/salesmen');
  const { data: beats, reload: reBeats } = useLoad<any[]>('/api/beats');
  const { data: ledgers } = useLoad<any[]>('/api/ledgers');
  const [ed, setEd] = useState<any>(null); const [bt, setBt] = useState<any>(null); const [err, setErr] = useState(''); const [add, setAdd] = useState('');
  const [on, setOn] = useState(today()); const { data: plan } = useLoad<any>(tab === 'plan' ? `/api/beats/plan?on=${on}` : null);
  const { p, setP, qs, ready } = usePeriod();
  const { data: cm, reload: reCm } = useLoad<any>(tab === 'comm' && ready ? `/api/salesmen/commission?${qs}` : null);
  const customers = (ledgers || []).filter(l => l.is_active && (l.party_type === 'customer' || /debtor/i.test(l.group_name || '')));
  const saveMan = async () => { try { await send('POST', '/api/salesmen', ed); toast('Saved'); setEd(null); reload(); } catch (e: any) { setErr(e.message); } };
  const saveBeat = async () => { try { await send('POST', '/api/beats', { ...bt, customer_ids: bt.customers.map((x: any) => x.id) }); toast('Saved'); setBt(null); reBeats(); reload(); } catch (e: any) { setErr(e.message); } };
  const delBeat = async (id: string) => { try { await send('DELETE', '/api/beats/' + id); toast('Deleted'); setBt(null); reBeats(); } catch (e: any) { toast(e.message); } };
  const post = async (r: any) => { try { const x = await send('POST', `/api/salesmen/${r.id}/commission/post`, { from: p.from, to: p.to }); toast(`${x.number} saved: commission ₹${f2(x.amount)} to ${x.salesman}`); reCm(); } catch (e: any) { toast(e.message); } };
  const addCus = () => { const l = customers.find(x => x.name.toLowerCase() === add.trim().toLowerCase()); if (!l) { setErr('Choose a customer from the list'); return; }
    if (!bt.customers.some((x: any) => x.id === l.id)) setBt({ ...bt, customers: [...bt.customers, { id: l.id, name: l.name }] }); setAdd(''); setErr(''); };
  const exp = () => cm && csv(`Commission ${p.from} to ${p.to}`, [['Salesman', 'Rate %', 'Basis', 'Invoices', 'Sales', 'Returns', 'Collected', 'Commission on', 'Commission'],
    ...cm.rows.map((r: any) => [r.name, r.pct, r.basis, r.invoices, r.sales, r.returns, r.collected, r.base, r.commission])]);
  return <div>
    <div className="path">Sales › Masters › <b>Salesmen and Beats</b></div>
    <div className="ph"><div><h1>Salesmen and Beats</h1><p>Each customer's salesman is its own, or else its beat's. Sales invoices take it on their own (it can be changed on the invoice). Commission is on sales less returns, or on money collected, before GST.</p></div>
      {tab === 'comm' ? <PeriodBar p={p} setP={setP} onCsv={exp} />
        : <div className="tools">{tab === 'men' && <button className="btn p" onClick={() => { setErr(''); setEd({ name: '', phone: '', commission_pct: '', basis: 'billed' }); }}><Icon k="plus" />New Salesman</button>}
          {tab === 'beats' && <button className="btn p" onClick={() => { setErr(''); setBt({ name: '', salesman_id: '', days: [], customers: [] }); }}><Icon k="plus" />New Beat</button>}
          {tab === 'plan' && <label className="rp-d"><span>Date</span><DateInput className="in" value={on} onChange={e => setOn(e.target.value)} /></label>}</div>}</div>
    <div className="cd"><div className="tabs">{([['men', 'Salesmen'], ['beats', 'Beats'], ['plan', 'Day Plan'], ['comm', 'Commission']] as const).map(([k, n], ti) => <button data-sn={'T' + (ti + 1)} key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setErr(''); }}>{n}</button>)}</div></div>

    {tab === 'men' && <div className={ed ? 'split' : ''}>
      <div className="cd"><div className="tw"><table><thead><tr><th>Salesman</th><th>Phone</th><th className="num">Commission</th><th>On</th><th className="num">Beats</th><th className="num">Customers</th></tr></thead>
        <tbody>{men?.length ? men.map(m => <tr key={m.id} className="click" onClick={() => { setErr(''); setEd({ ...m }); }}><td><b>{m.name}</b>{!m.is_active && <small>Inactive</small>}</td><td>{m.phone}</td>
          <td className="num">{m.commission_pct}%</td><td>{m.basis === 'billed' ? 'Sales less returns' : 'Collections'}</td><td className="num">{m.beats}</td><td className="num">{m.customers}</td></tr>)
          : <tr><td colSpan={6} className="empty">No salesmen yet.</td></tr>}</tbody></table></div></div>
      {ed && <div className="cd"><h2 data-sn="1">{ed.id ? ed.name : 'New salesman'}</h2>{err && <p className="msg bad">{err}</p>}
        <div className="frm"><Field label="Name" wide><input autoFocus value={ed.name} onChange={e => setEd({ ...ed, name: e.target.value })} /></Field>
          <Field label="Phone"><input value={ed.phone || ''} onChange={e => setEd({ ...ed, phone: e.target.value })} /></Field>
          <Field label="Commission %"><input inputMode="decimal" value={ed.commission_pct} onChange={e => setEd({ ...ed, commission_pct: e.target.value })} /></Field>
          <Field label="Commission on"><select value={ed.basis} onChange={e => setEd({ ...ed, basis: e.target.value })}><option value="billed">Sales less returns</option><option value="collected">Money collected</option></select></Field>
          {ed.id && <Field label="Active"><label className="chkl"><input type="checkbox" checked={ed.is_active !== false} onChange={e => setEd({ ...ed, is_active: e.target.checked })} />Active</label></Field>}</div>
        <div className="fbar"><button className="btn p" onClick={saveMan}>Save</button><button className="btn" onClick={() => setEd(null)}>Close</button></div></div>}
    </div>}

    {tab === 'beats' && <div className={bt ? 'split' : ''}>
      <div className="cd"><div className="tw"><table><thead><tr><th>Beat</th><th>Salesman</th><th>Days</th><th className="num">Customers</th><th></th></tr></thead>
        <tbody>{beats?.length ? beats.map(b => <tr key={b.id} className="click" onClick={() => { setErr(''); setBt({ ...b, salesman_id: b.salesman_id || '' }); }}><td><b>{b.name}</b></td><td>{b.salesman || ''}</td>
          <td>{b.days.map((d: string) => DN[d]).join(', ')}</td><td className="num">{b.customers.length}</td><td className="num"><button className="btn t" onClick={e => { e.stopPropagation(); delBeat(b.id); }}>Delete</button></td></tr>)
          : <tr><td colSpan={5} className="empty">No beats yet.</td></tr>}</tbody></table></div></div>
      {bt && <div className="cd"><h2 data-sn="2">{bt.id ? bt.name : 'New beat'}</h2>{err && <p className="msg bad">{err}</p>}
        <div className="frm"><Field label="Name" wide><input autoFocus value={bt.name} onChange={e => setBt({ ...bt, name: e.target.value })} /></Field>
          <Field label="Salesman"><select value={bt.salesman_id} onChange={e => setBt({ ...bt, salesman_id: e.target.value })}><option value="">None</option>{men?.filter(m => m.is_active || m.id === bt.salesman_id).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
          <Field label="Visit days" wide><span className="row">{DAYS.map(d => <label key={d} className="chkl"><input type="checkbox" checked={bt.days.includes(d)} onChange={e => setBt({ ...bt, days: e.target.checked ? [...bt.days, d] : bt.days.filter((x: string) => x !== d) })} />{DN[d]}</label>)}</span></Field>
          <Field label="Customers on this beat" wide><span className="row"><input className="in" list="nm-sm-cus" value={add} placeholder="Customer name" onChange={e => setAdd(e.target.value)} onKeyDown={e => e.key === 'Enter' && addCus()} /><button className="btn" onClick={addCus}>Add</button></span></Field></div>
        <ul className="ls">{bt.customers.map((x: any) => <li key={x.id}><span>{x.name}</span><button className="del" onClick={() => setBt({ ...bt, customers: bt.customers.filter((y: any) => y.id !== x.id) })} title="Take off this beat">✕</button></li>)}</ul>
        <div className="fbar"><button className="btn p" onClick={saveBeat}>Save</button><button className="btn" onClick={() => setBt(null)}>Close</button></div></div>}
    </div>}

    {tab === 'plan' && plan && <div className="cd-stack">{plan.beats.length ? plan.beats.map((b: any) => <div className="cd" key={b.id}><h2 data-sn="3">{b.name}{b.salesman && <small className="note"> · {b.salesman}</small>}</h2>
      <div className="tw"><table className="rp"><thead><tr><th>Customer</th><th>City</th><th>Phone</th><th className="num">Owes ₹</th><th>Last Bill</th></tr></thead>
        <tbody>{b.customers.length ? b.customers.map((x: any) => <tr key={x.id}><td><b>{x.name}</b></td><td>{x.city || ''}</td><td>{x.phone || ''}</td><td className="num">{x.balance > 0 ? f2(x.balance) : ''}</td><td>{ddmmyyyy(x.last_bill)}</td></tr>)
          : <tr><td colSpan={5} className="empty">No customers on this beat.</td></tr>}</tbody></table></div></div>)
      : <div className="cd empty">No beat is visited on {DN[plan.day] || plan.day}, {ddmmyyyy(plan.on)}.</div>}</div>}

    {tab === 'comm' && cm && <div className="cd">{cm.rows.length ? <div className="tw"><table className="rp"><thead><tr><th>Salesman</th><th className="num">Invoices</th><th className="num">Sales ₹</th><th className="num">Returns ₹</th><th className="num">Collected ₹</th><th className="num">Commission On ₹</th><th className="num">Rate</th><th className="num">Commission ₹</th><th></th></tr></thead>
      <tbody>{cm.rows.map((r: any) => <tr key={r.id}><td><b>{r.name}</b><small>{r.basis === 'billed' ? 'On sales less returns' : 'On collections, before GST'}</small>{r.posted.map((x: any) => <small key={x.number}>Posted {x.number}: {ddmmyyyy(x.date_from)} to {ddmmyyyy(x.date_to)}, ₹{f2(x.amount)}</small>)}</td>
        <td className="num">{r.invoices}</td><td className="num">{f2(r.sales)}</td><td className="num">{f2(r.returns)}</td><td className="num">{f2(r.collected)}</td><td className="num">{f2(r.base)}</td><td className="num">{r.pct}%</td><td className="num"><b>{f2(r.commission)}</b></td>
        <td className="row-act">{r.commission > 0 && !r.posted.length && <button className="btn t" onClick={() => post(r)}>Post Commission</button>}</td></tr>)}</tbody></table></div>
      : <p className="note cd-pad">No salesmen yet. <button className="lnk" onClick={() => setTab('men')}>Add one</button>.</p>}</div>}
    <datalist id="nm-sm-cus">{customers.map(l => <option key={l.id} value={l.name} />)}</datalist>
    {tab === 'plan' && <p className="note">Customers owing money are worth a collection call on the visit. See <button className="lnk" onClick={() => go('CD01')}>Collections</button>.</p>}
  </div>;
}
