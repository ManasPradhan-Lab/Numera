// CR01 Cost Centre Report (ACC-19): income, expense and net for each cost centre in a period, category by category,
// with what is not allocated; click a centre for the ledgers and entries behind it.
import { useState } from 'react';
import { useLoad, ddmmyyyy } from '../lib/ui';
import { usePeriod, PeriodBar, csv, inr } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => n ? n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';

export function CostReport({ go }: Ctx) {
  const { p, setP, qs, ready } = usePeriod();
  const { data: r, err } = useLoad<any>(ready ? `/api/cost-report?${qs}` : null);
  const [cat, setCat] = useState(''); const [open, setOpen] = useState('');
  const { data: d } = useLoad<any>(open && ready ? `/api/cost-centres/${open}/entries?${qs}` : null);
  const C = r?.categories.find((x: any) => x.id === cat) || r?.categories[0];
  const depth = (x: any): number => { const up = C.centres.find((y: any) => y.id === x.parent_id); return up ? 1 + depth(up) : 0; };
  const ordered = (pid: string | null): any[] => C ? C.centres.filter((x: any) => (x.parent_id || null) === pid || (pid === null && x.parent_id && !C.centres.some((y: any) => y.id === x.parent_id))).flatMap((x: any) => [x, ...ordered(x.id)]) : [];
  const rows = C ? ordered(null) : [];
  const exp = () => C && csv(`Cost centres ${C.name} ${p.from} to ${p.to}`, [['Cost centre', 'Income', 'Expense', 'Net'], ...rows.map((x: any) => [x.name, x.income, x.expense, x.net]),
    ...(C.unallocated ? [['Not allocated', C.unallocated.income, C.unallocated.expense, C.unallocated.income - C.unallocated.expense]] : [])]);
  return <div>
    <div className="path">Reports › Financial › <b>Cost Centre Report</b></div>
    <div className="ph"><div><h1>Cost Centre Report</h1><p>Income and expenses booked to each cost centre and job. A centre's figures include the centres under it. Set up centres in <button className="lnk" onClick={() => go('CC01')}>Cost Centres</button>.</p></div>
      <PeriodBar p={p} setP={setP} onCsv={exp} /></div>
    {err && <div className="cd empty">{err}</div>}
    {r && !r.categories.length && <div className="cd empty">No cost centres yet. <button className="lnk" onClick={() => go('CC01')}>Make one</button>, then pick it on voucher lines or invoices.</div>}
    {C && <div className="cd-stack">
      {r.categories.length > 1 && <div className="cd"><div className="tabs">{r.categories.map((x: any, ti: number) => <button data-sn={'T' + (ti + 1)} key={x.id} className={x.id === C.id ? 'on' : ''} onClick={() => { setCat(x.id); setOpen(''); }}>{x.name}</button>)}</div></div>}
      <div className="rp-cards"><div className="cd"><span>Income in the books</span><b>₹{f2(r.books.income) || '0.00'}</b></div><div className="cd"><span>Expenses in the books</span><b>₹{f2(r.books.expense) || '0.00'}</b></div>
        {C.unallocated && <div className="cd"><span>Not allocated in {C.name}</span><b>₹{f2(C.unallocated.expense) || '0.00'}</b><small className="note">expenses; income ₹{f2(C.unallocated.income) || '0.00'}</small></div>}</div>
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Cost Centre</th><th className="num">Income ₹</th><th className="num">Expense ₹</th><th className="num">Net ₹</th>{C.for_other && <th className="num">Balance Sheet ₹</th>}</tr></thead>
        <tbody>{rows.map((x: any) => [<tr key={x.id} className="click" onClick={() => setOpen(open === x.id ? '' : x.id)}>
          <td style={{ paddingInlineStart: 8 + depth(x) * 18 }}><b>{x.name}</b>{x.is_job && <small>{x.job_status === 'open' ? 'Open job' : 'Closed job'}</small>}</td>
          <td className="num">{f2(x.income)}</td><td className="num">{f2(x.expense)}</td><td className="num">{inr(x.net)}</td>{C.for_other && <td className="num">{f2(x.other)}</td>}</tr>,
          open === x.id && d && <tr key={x.id + 'd'}><td colSpan={C.for_other ? 5 : 4}>
            <table className="rp"><thead><tr><th>Ledger</th><th className="num">Debit ₹</th><th className="num">Credit ₹</th></tr></thead>
              <tbody>{d.ledgers.map((l: any) => <tr key={l.ledger}><td>{l.ledger}</td><td className="num">{f2(l.dr)}</td><td className="num">{f2(l.cr)}</td></tr>)}</tbody></table>
            <table className="rp"><thead><tr><th>Date</th><th>Voucher</th><th>Ledger</th><th>Centre</th><th className="num">Debit ₹</th><th className="num">Credit ₹</th></tr></thead>
              <tbody>{d.entries.length ? d.entries.map((e: any, k: number) => <tr key={k}><td>{ddmmyyyy(e.date)}</td><td className="code">{e.number}</td><td>{e.ledger}</td><td>{e.centre}</td><td className="num">{f2(e.dr)}</td><td className="num">{f2(e.cr)}</td></tr>)
                : <tr><td colSpan={6} className="empty">No entries in this period.</td></tr>}</tbody></table></td></tr>])}
          {C.unallocated && <tr className="tot"><td>Not allocated</td><td className="num">{f2(C.unallocated.income)}</td><td className="num">{f2(C.unallocated.expense)}</td><td className="num">{inr(C.unallocated.income - C.unallocated.expense)}</td>{C.for_other && <td></td>}</tr>}</tbody></table></div></div>
    </div>}
  </div>;
}
