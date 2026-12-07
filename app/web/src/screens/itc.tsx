// ITC1 ITC Register: credit on each purchase bill by type, blocked credit, whether the supplier reported it in a 2B, and bills unpaid after 180 days (Rule 37).
import { useState } from 'react';
import { useLoad, ddmmyyyy } from '../lib/ui';
import { usePeriod, PeriodBar, csv, plain } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const H = [['iamt', 'IGST'], ['camt', 'CGST'], ['samt', 'SGST'], ['csamt', 'Cess']] as const;
const sum = (x: any) => H.reduce((a, [k]) => a + (x?.[k] || 0), 0);
const TYPE: Record<string, string> = { inputs: 'Inputs', capital_goods: 'Capital goods', input_services: 'Input services', blocked: 'Blocked (17(5))', rule37: 'To reverse: unpaid over 180 days' };

export function ItcRegister(_: Ctx) {
  const { p, setP, qs, ready } = usePeriod(); const [only, setOnly] = useState('');
  const { data: r, err } = useLoad<any>(ready ? `/api/gst/itc-register?${qs}` : null);
  const rows = (r?.rows || []).filter((x: any) => !only || (only === '2b' ? x.in2b === false : only === 'r37' ? x.rule37 : sum(x.blocked) !== 0));
  const exp = () => r && csv(`ITC register ${r.from} to ${r.to}`, [['Entry', 'Supplier', 'GSTIN', 'Bill No.', 'Bill Date', 'Eligible IGST', 'Eligible CGST', 'Eligible SGST', 'Eligible Cess', 'Blocked', 'In 2B', 'Payment', 'Days', 'Rule 37'],
    ...r.rows.map((x: any) => [x.number, x.party, x.gstin, x.no, x.date, x.eligible.iamt, x.eligible.camt, x.eligible.samt, x.eligible.csamt, sum(x.blocked), x.in2b == null ? '' : x.in2b ? 'Yes' : 'No', x.paid, x.days ?? '', x.rule37 ? 'Reverse' : ''])]);
  return <>
    <div className="path">GST › Returns › <b>ITC Register</b></div>
    <div className="ph"><div><h1>ITC Register</h1><p>Input tax credit on every purchase bill and debit note: by type, blocked credit added to cost, whether the supplier has reported the bill in a GSTR-2B, and bills still unpaid 180 days after their date (credit to be reversed under Rule 37 until paid).</p></div>
      <PeriodBar p={p} setP={setP} onCsv={exp} /></div>
    {err && <div className="cd empty">{err}</div>}
    {r && <div className="cd-stack">
      <div className="cd"><h2 data-sn="1">Credit by Type</h2><div className="tw"><table className="rp"><thead><tr><th>Type</th>{H.map(([k, n]) => <th key={k} className="num">{n}</th>)}<th className="num">Total ₹</th></tr></thead>
        <tbody>{Object.entries(r.totals).filter(([, x]: any) => sum(x)).map(([k, x]: any) => <tr key={k}><td>{TYPE[k]}</td>{H.map(([h]) => <td key={h} className="num">{plain(x[h])}</td>)}<td className="num">{plain(sum(x))}</td></tr>)}</tbody></table></div></div>
      <div className="cd"><div className="tabs">{[['', `All (${r.counts.bills})`], ['2b', `Not in 2B (${r.counts.notIn2b})`], ['r37', `Unpaid over 180 days (${r.counts.rule37})`], ['blk', `Blocked (${r.counts.blocked})`]].map(([k, n], ti) =>
        <button data-sn={'T' + (ti + 1)} key={k} className={only === k ? 'on' : ''} onClick={() => setOnly(k)}>{n}</button>)}</div>
        <div className="tw"><table className="rp"><thead><tr><th>Entry</th><th>Supplier</th><th>Bill</th><th className="num">Eligible ₹</th><th className="num">Blocked ₹</th><th>In 2B</th><th>Payment</th></tr></thead>
          <tbody>{rows.map((x: any) => <tr key={x.id}><td className="code">{x.number}<small>{x.kind}</small></td><td>{x.party}<small>{x.gstin || 'No GSTIN'}</small></td>
            <td className="code">{x.no}<small>{ddmmyyyy(x.date)}</small></td><td className="num">{plain(sum(x.eligible))}</td><td className="num">{plain(sum(x.blocked))}</td>
            <td>{x.in2b == null ? '' : <span className={'pill ' + (x.in2b ? 'ok' : 'warn')}>{x.in2b ? 'Yes' : 'Not yet'}</span>}</td>
            <td>{x.paid}{x.days != null && <small>{x.days} days{x.rule37 ? ' · reverse credit' : ''}</small>}</td></tr>)}</tbody></table></div>
        <p className="note">Days are counted to {ddmmyyyy(r.as_on)}. Set an item’s credit type on IT01 Items; blocked items carry their tax in cost.</p></div>
    </div>}
  </>;
}
