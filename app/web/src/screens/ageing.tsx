// AR01 Receivables Ageing, AP01 Payables Ageing. Click a party to see its bills; click a bill to open the party's ledger.
import { useState } from 'react';
import { useLoad, ddmmyyyy } from '../lib/ui';
import { plain, inr, csv } from '../lib/report';
import { openLedger } from './ledgerreport';
import type { Ctx } from '../shell/Shell';

export function Ageing({ go, side }: Ctx & { side: 'receivable' | 'payable' }) {
  const [to, setTo] = useState(new Date().toLocaleDateString('en-CA')); const [basis, setBasis] = useState('due');
  const [open, setOpen] = useState<Record<string, boolean>>({}); const [onlyOver, setOnlyOver] = useState(false); const [q, setQ] = useState('');
  const { data: r, err } = useLoad<any>(`/api/reports/outstanding?side=${side}&to=${to}&basis=${basis}`);
  const title = side === 'receivable' ? 'Receivables Ageing' : 'Payables Ageing';
  const B: [string, string][] = r?.buckets || [];
  const rows = (r?.parties || []).filter((p: any) => (!onlyOver || p.overdue > 0) && (!q || p.name.toLowerCase().includes(q.toLowerCase())));
  const exp = () => csv(`${title} ${to}`, [['Party', 'GSTIN', 'Bill', 'Bill date', 'Due date', 'Days', 'Amount', ...B.map(b => b[1])],
    ...rows.flatMap((p: any) => [[p.name, p.gstin, '', '', '', '', p.balance, ...B.map(([k]) => p.buckets[k] || '')], ...p.items.map((i: any) => ['', '', i.bill, ddmmyyyy(i.date), ddmmyyyy(i.due), i.days, i.amount]),
      ...(p.onAccount ? [['', '', 'On account / advance / opening', '', '', '', p.onAccount]] : [])])]);
  return <>
    <div className="path">Reports › Outstanding › <b>{title}</b></div>
    <div className="ph"><div><h1>{title}</h1><p>{r ? `${rows.length} ${side === 'receivable' ? 'customers' : 'suppliers'} · as on ${ddmmyyyy(r.asOn)} · aged by ${basis === 'due' ? 'days past due date' : 'days since bill date'}` : 'Loading…'}</p></div>
      <div className="tools rp-bar">
        <div className="tbar"><input placeholder="Search party" value={q} onChange={e => setQ(e.target.value)} /></div>
        <label className="rp-d"><span>Age by</span><select className="in" value={basis} onChange={e => setBasis(e.target.value)}><option value="due">Due date</option><option value="bill">Bill date</option></select></label>
        <label className="rp-d"><span>As on</span><input className="in" type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
        <label className="chkl" style={{ alignSelf: 'center' }}><input type="checkbox" checked={onlyOver} onChange={e => setOnlyOver(e.target.checked)} />Overdue only</label>
        <button className="btn" onClick={exp}>Excel (CSV)</button><button className="btn" onClick={() => print()}>Print</button></div></div>
    {err && <p className="msg bad">{err}</p>}
    {r && <>
      <div className="rp-cards">
        <div className="cd"><span>Total {side === 'receivable' ? 'receivable' : 'payable'}</span><b>{inr(r.totals.balance || 0)}</b></div>
        <div className="cd"><span>Overdue</span><b>{inr(r.totals.overdue || 0)}</b></div>
        <div className="cd"><span>Over 90 days</span><b>{inr((r.totals.d180 || 0) + (r.totals.over || 0))}</b></div>
        {side === 'payable' && <div className="cd"><span>MSME: unpaid beyond the limit</span><b>{inr(r.totals.msmeOver || 0)}</b><span>Section 43B(h): not deductible until paid</span></div>}
      </div>
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>{side === 'receivable' ? 'Customer' : 'Supplier'}</th><th className="num">Balance ₹</th>{B.map(([k, l]) => <th key={k} className="num">{l}</th>)}<th className="num">On account ₹</th></tr></thead>
        <tbody>{rows.map((p: any) => [
          <tr key={p.id} className="grp click" onClick={() => setOpen({ ...open, [p.id]: !open[p.id] })}>
            <td>{open[p.id] ? '▾' : '▸'} {p.name}{p.msme && <> <span className={'pill ' + (p.msmeOver ? 'bad' : 'info')}>{p.msme === 'micro' ? 'Micro' : p.msme === 'small' ? 'Small' : 'Medium'}{p.msmeOver ? ` · ${plain(p.msmeOver)} over ${p.msmeLimit} days` : ''}</span></>}
              <small>{[p.gstin, p.creditDays != null ? `${p.creditDays} days credit` : null, p.phone].filter(Boolean).join(' · ')}</small></td>
            <td className="num">{inr(p.balance)}</td>{B.map(([k]) => <td key={k} className="num">{plain(p.buckets[k])}</td>)}<td className="num">{p.onAccount ? inr(p.onAccount) : ''}</td></tr>,
          ...(open[p.id] ? p.items.map((i: any, n: number) => <tr key={p.id + n} className="rl click" onClick={() => openLedger(p.id, go)}>
            <td>{i.bill || 'Entry'} · {ddmmyyyy(i.date)}<small>Due {ddmmyyyy(i.due)} · {i.days < 0 ? `due in ${-i.days} days` : `${i.days} days`}{i.settledOnAccount ? ` · ${plain(i.settledOnAccount)} paid on account` : ''}</small></td><td className="num">{plain(i.amount)}</td>
            {B.map(([k]) => <td key={k} className="num">{i.bucket === k ? plain(i.amount) : ''}</td>)}<td></td></tr>) : [])])}
          {!rows.length && <tr><td colSpan={B.length + 3} className="empty">Nothing outstanding.</td></tr>}</tbody>
        <tfoot><tr className="big"><td>Total</td><td className="num">{inr(r.totals.balance || 0)}</td>{B.map(([k]) => <td key={k} className="num">{plain(r.totals[k])}</td>)}<td className="num">{r.totals.onAccount ? inr(r.totals.onAccount) : ''}</td></tr></tfoot></table></div></div>
      <p className="note">Bill-wise parties are aged by their bills; others by first in, first out. Payments not set against a bill reduce the oldest bills first; "On account" shows what is left over (advances, extra payments, opening balances without bill details).{side === 'payable' ? ' MSME limit: the agreed credit days, at most 45 (15 if none agreed), for micro and small suppliers.' : ''}</p></>}
  </>;
}
