// G901 GSTR-9: the annual return's tables for a financial year, from the year's invoices, bills, 2B files and set-offs.
import { useState } from 'react';
import { useLoad } from '../lib/ui';
import { csv, plain, ExportMenu } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const H = [['txval', 'Taxable'], ['iamt', 'IGST'], ['camt', 'CGST'], ['samt', 'SGST'], ['csamt', 'Cess']] as const;
const fyNow = () => { const d = new Date(); const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-${String(y + 1).slice(2)}`; };
const Tbl = ({ title, rows, noTax }: { title: string; rows: any[]; noTax?: boolean }) => <div className="cd"><h2 data-sn="1">{title}</h2>
  <div className="tw"><table className="rp"><thead><tr><th>Pt.</th><th>Details</th>{(noTax ? H.slice(0, 1) : H).map(([k, n]) => <th key={k} className="num">{n} ₹</th>)}</tr></thead>
    <tbody>{rows.map((x: any, i: number) => <tr key={i} className={/N$|O$|J$/.test(x.no) ? 'tot' : undefined}><td>{x.no}</td><td>{x.name}</td>{(noTax ? H.slice(0, 1) : H).map(([k]) => <td key={k} className="num">{plain(x[k])}</td>)}</tr>)}</tbody></table></div></div>;

export function Gstr9(_: Ctx) {
  const { data: regs } = useLoad<any[]>('/api/gst-registrations');
  const [fy, setFy] = useState(fyNow()); const [gstin, setGstin] = useState('');
  const { data: r, err } = useLoad<any>(`/api/gst/gstr9?fy=${fy}${gstin ? '&gstin=' + gstin : ''}`);
  const y = +fy.slice(0, 4);
  const exp = () => r && csv(`GSTR-9 ${r.gstin} ${r.fy}`, [['Table', 'Details', 'Taxable', 'IGST', 'CGST', 'SGST', 'Cess'],
    ...[...r.t4, ...r.t5, ...r.t6, ...r.t7, ...r.t8].map((x: any) => [x.no, x.name, x.txval, x.iamt, x.camt, x.samt, x.csamt]),
    ...r.t9.map((x: any) => ['9', x.head, '', x.payable, x.settled, x.itc_used, '']),
    ...r.t17.map((x: any) => ['17', x.hsn, x.txval, x.iamt, x.camt, x.samt, x.csamt]), ...r.t18.map((x: any) => ['18', x.hsn, x.txval, x.iamt, x.camt, x.samt, x.csamt])]);
  return <div>
    <div className="path">GST › Returns › <b>GSTR-9</b></div>
    <div className="ph"><div><h1>GSTR-9 Annual Return</h1><p>The year’s figures in the annual return’s tables: outward supplies (from GSTR-1 rules), credit availed and reversed (from purchase bills, as in GSTR-3B), credit in GSTR-2B for the months uploaded, tax paid from the posted set-offs, and HSN summaries.</p></div>
      <div className="tools rp-bar">
        {regs && regs.length > 1 && <label className="rp-d"><span>GSTIN</span><select className="in" value={gstin} onChange={e => setGstin(e.target.value)}>{regs.map((g: any) => <option key={g.gstin} value={g.gstin}>{g.gstin}</option>)}</select></label>}
        <label className="rp-d"><span>Financial year</span><select className="in" value={fy} onChange={e => setFy(e.target.value)}>{[y - 2, y - 1, y, y + 1].map(s => `${s}-${String(s + 1).slice(2)}`).map(f => <option key={f}>{f}</option>)}</select></label>
        <ExportMenu run={exp} disabled={!r} /></div></div>
    {err && <div className="cd empty">{err}</div>}
    {r && <div className="cd-stack">
      <div className="rp-cards"><div className="cd"><span>Turnover in the year</span><b>₹{plain(r.turnover) || '0'}</b></div>
        <div className="cd"><span>Tax payable (4N)</span><b>₹{plain(r.t4.at(-1).iamt + r.t4.at(-1).camt + r.t4.at(-1).samt + r.t4.at(-1).csamt) || '0'}</b></div>
        <div className="cd"><span>Paid in cash (set-offs)</span><b>₹{plain(r.cash_paid) || '0'}</b></div>
        <div className="cd"><span>2B months uploaded</span><b>{r.months_2b.length} of 12</b></div></div>
      <Tbl title="Table 4: Outward supplies on which tax is payable" rows={r.t4} />
      <Tbl title="Table 5: Outward supplies on which no tax is payable" rows={r.t5} noTax />
      <Tbl title="Table 6: Input tax credit availed" rows={r.t6} />
      <Tbl title="Table 7: Input tax credit reversed and ineligible" rows={r.t7} />
      <Tbl title="Table 8: Other ITC information (GSTR-2B)" rows={r.t8} />
      <div className="cd"><h2 data-sn="2">Table 9: Tax Paid</h2><div className="tw"><table className="rp"><thead><tr><th>Head</th><th className="num">Tax payable ₹</th><th className="num">Settled in set-offs ₹</th><th className="num">Paid by ITC of this head ₹</th></tr></thead>
        <tbody>{r.t9.map((x: any) => <tr key={x.head}><td>{x.head}</td><td className="num">{plain(x.payable)}</td><td className="num">{plain(x.settled)}</td><td className="num">{plain(x.itc_used)}</td></tr>)}</tbody></table></div>
        <p className="note">Cash paid through GST Payable and the electronic cash ledger: ₹{plain(r.cash_paid) || '0'}. Credit of one head can pay another (Rule 88A), so the ITC column is the credit used from that head.</p></div>
      {[['Table 17: HSN Summary of Outward Supplies', r.t17], ['Table 18: HSN Summary of Inward Supplies', r.t18]].map(([t, rows]: any) => <div key={t} className="cd"><h2 data-sn="3">{t}</h2>
        <div className="tw"><table className="rp"><thead><tr><th>HSN</th><th>UQC</th><th className="num">Qty</th><th className="num">Rate %</th>{H.map(([k, n]) => <th key={k} className="num">{n} ₹</th>)}</tr></thead>
          <tbody>{rows.map((x: any, i: number) => <tr key={i}><td className="code">{x.hsn}</td><td>{x.uqc}</td><td className="num">{x.qty}</td><td className="num">{x.rt}</td>{H.map(([k]) => <td key={k} className="num">{plain(x[k])}</td>)}</tr>)}
            {!rows.length && <tr><td colSpan={9} className="empty">None in this year.</td></tr>}</tbody></table></div></div>)}
    </div>}
  </div>;
}
