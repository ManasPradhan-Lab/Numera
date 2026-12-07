// CFC1 Cash Forecast (AI-07), ANM1 Unusual Entries (AI-07) and FG01 Fraud and Mistake Guard (AI-18).
import { useState } from 'react';
import { useLoad, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const TABS: Record<string, string> = { CFC1: 'Cash Forecast', ANM1: 'Unusual Entries', FG01: 'Fraud and Mistake Guard' };
const LV: Record<string, [string, string]> = { error: ['Act now', 'bad'], warn: ['Check', 'warn'], info: ['Note', 'info'] };
const iso = (d: Date) => d.toLocaleDateString('en-CA');
const ago = (n: number) => iso(new Date(Date.now() - n * 864e5));

export function Insights({ tab, go }: Ctx) {
  const t = tab && TABS[tab] ? tab : 'CFC1';
  const [weeks, setWeeks] = useState(13);
  const [from, setFrom] = useState(ago(90)); const [to, setTo] = useState(iso(new Date()));
  const [lv, setLv] = useState('');
  const { data: f, err } = useLoad<any>(t === 'CFC1' ? `/api/insights/cash-forecast?weeks=${weeks}` : null);
  const { data: g, err: e2 } = useLoad<any>(t !== 'CFC1' ? `/api/insights/${t === 'ANM1' ? 'anomalies' : 'guard'}?from=${from}&to=${to}` : null);
  const flags = (g?.flags ?? []).filter((x: any) => !lv || x.level === lv);
  const exp = () => {
    if (t === 'CFC1' && f) csv('Cash forecast', [['Week', 'From', 'To', 'Customer receipts', 'Supplier payments', 'Post-dated', 'Regular in', 'Regular out', 'Net', 'Closing'], ...f.weeks.map((w: any) => [w.week, w.from, w.to, w.receipts, w.payments, w.scheduled, w.regular_in, w.regular_out, w.net, w.closing])]);
    else if (g) csv(TABS[t], [['Level', 'What', 'Detail', 'Entry', 'Date', 'Amount', 'By'], ...flags.map((x: any) => [LV[x.level][0], x.title, x.detail, x.number ?? '', x.date ?? '', x.amount ?? '', x.who ?? ''])]);
  };
  return <div>
    <div className="path">Reports › {t === 'CFC1' ? 'Financial' : 'Books'} › <b>{TABS[t]}</b></div>
    <div className="ph"><div><h1>{TABS[t]}</h1><p>{t === 'CFC1' ? 'Cash and bank week by week from today: customer bills on the date each customer usually pays (learned from their receipts), supplier bills on their due date, post-dated entries already made, and the regular flows not tied to bills (cash sales, salaries, rent) at their average of the last 12 weeks.'
      : t === 'ANM1' ? 'Entries that do not look like the rest of the books: amounts far above what a ledger usually sees, journals between ledgers never paired before, large round-figure journals, an expense jumping in a month, cash limits of income-tax, cash in hand below nil, and entries dated on a Sunday.'
      : 'Signs worth a second look: possible duplicate supplier bills, money paid out and received back with no sale, sales changed after GSTR-1 was filed, changes at odd hours, entries made long after their date, parties sharing a phone, PAN or bank account, and many cancellations by one person.'}</p></div>
      <div className="tools rp-bar">{t === 'CFC1' ? <select className="in" value={weeks} onChange={e => setWeeks(+e.target.value)}>{[4, 8, 13, 26].map(w => <option key={w} value={w}>Next {w} weeks</option>)}</select>
        : <><DateInput className="in" value={from} onChange={e => setFrom(e.target.value)} /><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} />
          <select className="in" value={lv} onChange={e => setLv(e.target.value)}><option value="">All levels</option>{Object.entries(LV).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select></>}
        <button className="btn" onClick={exp} disabled={t === 'CFC1' ? !f : !g}>Export</button></div></div>
    <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>
    {(err || e2) && <div className="cd empty">{err || e2}</div>}

    {t === 'CFC1' && f && <>
      <div className="rp-cards"><div className="cd"><span>Cash and bank today</span><b>₹{f2(f.opening)}</b></div><div className="cd"><span>Expected in from customers</span><b>₹{f2(f.receivables)}</b></div>
        <div className="cd"><span>Due to suppliers</span><b>₹{f2(f.payables)}</b></div><div className="cd"><span>Lowest point</span><b>₹{f2(f.low.amount)}</b><small>{f.low.week ? `week ${f.low.week}` : 'today'}</small></div>
        <div className="cd"><span>After {f.weeks.length} weeks</span><b>₹{f2(f.closing)}</b></div></div>
      {f.first_negative != null && <div className="cd note bad">Cash and bank go below nil {f.first_negative === 0 ? 'already' : `in week ${f.first_negative} (${ddmmyyyy(f.weeks[f.first_negative - 1].from)} to ${ddmmyyyy(f.weeks[f.first_negative - 1].to)})`}: collect early, delay a payment, or arrange a limit.</div>}
      <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Week</th><th className="num">Customers ₹</th><th className="num">Suppliers ₹</th><th className="num">Post-dated ₹</th><th className="num">Regular In ₹</th><th className="num">Regular Out ₹</th><th className="num">Net ₹</th><th className="num">Closing ₹</th></tr></thead>
        <tbody>{f.weeks.map((w: any) => <tr key={w.week} className={w.closing < 0 ? 'neg' : ''}><td>{w.week}<small>{ddmmyyyy(w.from)} to {ddmmyyyy(w.to)}</small></td><td className="num">{f2(w.receipts)}</td><td className="num">{f2(w.payments)}</td><td className="num">{f2(w.scheduled)}</td>
          <td className="num">{f2(w.regular_in)}</td><td className="num">{f2(w.regular_out)}</td><td className="num">{f2(w.net)}</td><td className="num"><b>{f2(w.closing)}</b></td></tr>)}</tbody></table></div></div></div>
        <div className="col view"><div className="cd"><h2 data-sn="1">Biggest receipts expected</h2><div className="tw"><table className="rp"><thead><tr><th>Customer</th><th>Bill</th><th>Expected</th><th className="num">₹</th></tr></thead>
          <tbody>{f.biggest_receipts.length ? f.biggest_receipts.map((b: any, i: number) => <tr key={i}><td>{b.party}</td><td>{b.bill}</td><td>{ddmmyyyy(b.expected)}</td><td className="num">{f2(b.amount)}</td></tr>) : <tr><td colSpan={4} className="empty">No open customer bills.</td></tr>}</tbody></table></div>
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => go('LP01')}>Late-payer Insights</button></div></div></div></div></>}

    {t !== 'CFC1' && g && <>
      <div className="rp-cards">{Object.entries(LV).map(([k, [n]]) => <div className="cd" key={k}><span>{n}</span><b>{g.counts[k] ?? 0}</b></div>)}</div>
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Level</th><th>What</th><th>Entry</th><th>Date</th><th className="num">₹</th></tr></thead>
        <tbody>{flags.length ? flags.map((x: any, i: number) => <tr key={i} className={x.voucher_id ? 'click' : ''} onClick={() => x.voucher_id && go('DB01')}><td><span className={'pill ' + LV[x.level][1]}>{LV[x.level][0]}</span></td>
          <td><b>{x.title}</b><small>{x.detail}</small></td><td>{x.number ?? ''}</td><td>{x.date ? ddmmyyyy(x.date) : ''}</td><td className="num">{x.amount == null ? '' : f2(x.amount)}</td></tr>)
          : <tr><td colSpan={5} className="empty">Nothing found in this period.</td></tr>}</tbody></table></div></div></>}
  </div>;
}
