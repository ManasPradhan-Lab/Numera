// IN01 Interest on Overdue (ACC-09): interest on customers' overdue bills, and interest owed to micro and small
// suppliers paid late (MSMED Act section 16), bill by bill, with one-click posting as a journal.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv, ExportMenu } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toLocaleDateString('en-CA');

export function Interest({ toast, go }: Ctx) {
  const [side, setSide] = useState<'receivable' | 'payable'>('receivable'); const [to, setTo] = useState(today()); const [open, setOpen] = useState('');
  const { data: r, err, reload } = useLoad<any>(`/api/interest?side=${side}&to=${to}`);
  const post = async (p: any) => { try { const x = await send('POST', '/api/interest/post', { side, to, party_id: p.id }); toast(`${x.number} saved: interest ₹${f2(x.amount)} for ${x.party}`); reload(); } catch (e: any) { toast(e.message); } };
  const exp = () => r && csv(`Interest ${side} to ${to}`, [['Party', 'Bill', 'Bill date', 'Due', 'Days late', 'Amount', 'Rate %', 'Interest'], ...r.parties.flatMap((p: any) => p.rows.map((x: any) => [p.name, x.bill, x.date, x.due, x.days, x.amount, x.rate, x.interest]))]);
  return <div>
    <div className="path">Reports › Outstanding › <b>Interest on Overdue</b></div>
    <div className="ph"><div><h1>Interest on Overdue</h1><p>{side === 'receivable' ? 'Interest on customers’ bills past their due date, at each customer’s rate or the company rate (Company Settings, Accounting), after any grace days. Post it to bill the customer.'
      : 'Interest you owe micro and small suppliers paid after the agreed days (at most 45): three times the RBI bank rate, compounded monthly (MSMED Act section 16). It is not an allowed expense for income tax. Post it to provide for it.'}</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>Up To</span><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} /></label><ExportMenu run={exp} disabled={!r} /></div></div>
    <div className="cd"><div className="tabs">{([['receivable', 'From Customers'], ['payable', 'To MSME Suppliers']] as const).map(([k, n], ti) => <button data-sn={'T' + (ti + 1)} key={k} className={side === k ? 'on' : ''} onClick={() => setSide(k)}>{n}</button>)}</div></div>
    {err && <div className="cd empty">{err}</div>}
    {r && <div className="cd-stack">
      <div className="rp-cards"><div className="cd"><span>Rate</span><b>{r.rate ? `${r.rate}% a year` : 'Not set'}</b>{side === 'payable' && <small className="note">3 × RBI bank rate {r.bankRate}%</small>}</div>
        <div className="cd"><span>Parties</span><b>{r.parties.length}</b></div><div className="cd"><span>Interest to {ddmmyyyy(r.to)}</span><b>₹{f2(r.total)}</b></div></div>
      <div className="cd">{r.parties.length ? <div className="tw"><table className="rp"><thead><tr><th>Party</th><th className="num">Bills</th><th className="num">Overdue ₹</th><th className="num">Interest ₹</th><th></th></tr></thead>
        <tbody>{r.parties.map((p: any) => [<tr key={p.id} className="click" onClick={() => setOpen(open === p.id ? '' : p.id)}><td><b>{p.name}</b>{p.msme && <small>{p.msme}</small>}</td><td className="num">{p.rows.length}</td><td className="num">{f2(p.amount)}</td><td className="num">{f2(p.interest)}</td>
          <td className="row-act"><button className="btn t" onClick={e => { e.stopPropagation(); post(p); }}>Post Interest</button></td></tr>,
          open === p.id && <tr key={p.id + 'b'}><td colSpan={5}><table className="rp"><thead><tr><th>Bill</th><th>Date</th><th>Due</th><th className="num">Days Late</th><th className="num">Amount ₹</th><th className="num">Rate</th><th className="num">Interest ₹</th></tr></thead>
            <tbody>{p.rows.map((x: any, k: number) => <tr key={k}><td className="code">{x.bill}</td><td>{ddmmyyyy(x.date)}</td><td>{ddmmyyyy(x.due)}</td><td className="num">{x.days}</td><td className="num">{f2(x.amount)}</td><td className="num">{x.rate}%</td><td className="num">{f2(x.interest)}</td></tr>)}</tbody></table></td></tr>])}</tbody></table></div>
        : <p className="note cd-pad">{side === 'receivable' && !r.rate ? 'No interest rate is set. Set one in Company Settings, Accounting, or on a customer in Ledgers.' : 'Nothing overdue that carries interest.'} <button className="lnk" onClick={() => go(side === 'receivable' ? 'AR01' : 'AP01')}>See ageing</button></p>}</div></div>}
  </div>;
}
