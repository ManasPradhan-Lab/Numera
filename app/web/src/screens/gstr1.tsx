// G101 GSTR-1: outward supplies of a month by return table, built from invoices, credit notes and challans; checks and the tie to output tax in the books.
import { useState } from 'react';
import { useLoad, ddmmyyyy } from '../lib/ui';
import { csv, plain, download } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const lastMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toLocaleDateString('en-CA').slice(0, 7); };
const TABS = [['summary', 'Summary'], ['b2b', 'B2B'], ['b2cl', 'B2C Large'], ['exp', 'Exports'], ['b2cs', 'B2C Others'], ['nil', 'Nil Rated'], ['notes', 'Credit Notes'], ['hsn', 'HSN'], ['docs', 'Documents'], ['checks', 'Checks']] as const;
const Tax = ({ r }: { r: any }) => <><td className="num">{f2(r.txval)}</td><td className="num">{plain(r.iamt)}</td><td className="num">{plain(r.camt)}</td><td className="num">{plain(r.samt)}</td><td className="num">{plain(r.csamt)}</td></>;
const TaxHead = () => <><th className="num">Taxable ₹</th><th className="num">IGST</th><th className="num">CGST</th><th className="num">SGST</th><th className="num">Cess</th></>;

export function Gstr1({ toast }: Ctx) {
  const { data: regs } = useLoad<any[]>('/api/gst-registrations');
  const [period, setPeriod] = useState(lastMonth()); const [gstin, setGstin] = useState(''); const [tab, setTab] = useState<string>('summary');
  const { data: r, err } = useLoad<any>(period ? `/api/gst/gstr1?period=${period}${gstin ? '&gstin=' + gstin : ''}` : null);
  const T = r?.tables;
  const invRows = (rows: any[], party = true) => rows.flatMap((x: any) => x.itms.map((t: any, k: number) => <tr key={x.inum + t.rt}>
    <td className="code">{k ? '' : x.inum}</td><td>{k ? '' : ddmmyyyy(x.idt)}</td>{party && <td>{k ? '' : <>{x.party}<small>{x.ctin}{x.inv_typ && x.inv_typ !== 'R' ? ' · ' + x.inv_typ : ''}</small></>}</td>}
    <td>{k ? '' : x.pos}</td><td className="num">{k ? '' : f2(x.val)}</td><td className="num">{t.rt}%</td><Tax r={t} /></tr>));
  const exportCsv = () => r && csv(`GSTR-1 ${r.gstin} ${r.period}`, [['Table', 'Section', 'Count', 'Taxable', 'IGST', 'CGST', 'SGST', 'Cess'], ...r.summary.map((s: any) => [s.table, s.name, s.count, s.txval, s.iamt, s.camt, s.samt, s.csamt]),
    [], ['HSN', 'Tab', 'UQC', 'Qty', 'Rate', 'Taxable', 'IGST', 'CGST', 'SGST', 'Cess'], ...(['b2b', 'b2c'] as const).flatMap(k => r.hsn[k].map((x: any) => [x.hsn_sc, k.toUpperCase(), x.uqc, x.qty, x.rt, x.txval, x.iamt, x.camt, x.samt, x.csamt]))]);
  const tieOk = r?.tie && r.tie.diff < 0.01;
  return <div>
    <div className="path">GST › Returns › <b>GSTR-1</b></div>
    <div className="ph"><div><h1>GSTR-1</h1><p>Outward supplies of the month, sorted into the return’s tables from the invoices, credit notes and challans as issued.
      {r && <> {r.issues.length ? <span className="pill warn">{r.issues.length} to check</span> : <span className="pill ok">No problems found</span>}
        {r.tie && <> {tieOk ? <span className="pill ok">Ties to output tax in the books</span> : <span className="pill bad">Differs from the books by {f2(r.tie.diff)}</span>}</>}</>}</p></div>
      <div className="tools rp-bar">
        {regs && regs.length > 1 && <label className="rp-d"><span>GSTIN</span><select className="in" value={gstin} onChange={e => setGstin(e.target.value)}>{regs.map((g: any) => <option key={g.gstin} value={g.gstin}>{g.gstin}</option>)}</select></label>}
        <label className="rp-d"><span>Month</span><input className="in" type="month" value={period} onChange={e => setPeriod(e.target.value)} /></label>
        <button className="btn" onClick={exportCsv} disabled={!r}>Summary (CSV)</button>
        <button className="btn" disabled={!r} onClick={() => download(`/api/gst/gstr1/xlsx?period=${period}${gstin ? '&gstin=' + gstin : ''}`, toast)}>Excel (Offline Tool)</button>
        <button className="btn" disabled={!r} onClick={() => download(`/api/gst/gstr1/json?period=${period}${gstin ? '&gstin=' + gstin : ''}`, toast)}>Portal JSON</button></div></div>
    {err && <div className="cd empty">{err}</div>}
    {r && <div className="cd"><div className="tabs">{TABS.map(([k, n], ti) => <button data-sn={'T' + (ti + 1)} key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{n}{k === 'checks' && r.issues.length ? ` (${r.issues.length})` : ''}</button>)}</div>
      <div className="tw">
        {tab === 'summary' && <table className="rp"><thead><tr><th>Table</th><th>Section</th><th className="num">Count</th><TaxHead /></tr></thead>
          <tbody>{r.summary.map((s: any) => <tr key={s.key}><td className="code">{s.table}</td><td>{s.name}</td><td className="num">{s.count || ''}</td><Tax r={s} /></tr>)}
            <tr><td></td><td><b>Tax on outward supplies (net of credit notes)</b></td><td></td><td className="num"><b>{f2(r.net.txval)}</b></td><td className="num"><b>{plain(r.net.iamt)}</b></td><td className="num"><b>{plain(r.net.camt)}</b></td><td className="num"><b>{plain(r.net.samt)}</b></td><td className="num"><b>{plain(r.net.csamt)}</b></td></tr>
            {r.tie && <tr><td></td><td>Output tax in the books</td><td></td><td></td><td className="num">{plain(r.tie.books.iamt)}</td><td className="num">{plain(r.tie.books.camt)}</td><td className="num">{plain(r.tie.books.samt)}</td><td className="num">{plain(r.tie.books.csamt)}</td></tr>}</tbody></table>}
        {tab === 'b2b' && <table className="rp"><thead><tr><th>Invoice</th><th>Date</th><th>Buyer</th><th>POS</th><th className="num">Value ₹</th><th className="num">Rate</th><TaxHead /></tr></thead><tbody>{invRows(T.b2b.rows)}</tbody></table>}
        {tab === 'b2cl' && <table className="rp"><thead><tr><th>Invoice</th><th>Date</th><th>POS</th><th className="num">Value ₹</th><th className="num">Rate</th><TaxHead /></tr></thead><tbody>{invRows(T.b2cl.rows, false)}</tbody></table>}
        {tab === 'exp' && <table className="rp"><thead><tr><th>Invoice</th><th>Date</th><th>Type</th><th className="num">Value ₹</th><th className="num">Rate</th><TaxHead /></tr></thead>
          <tbody>{T.exp.rows.flatMap((x: any) => x.itms.map((t: any, k: number) => <tr key={x.inum + t.rt}><td className="code">{k ? '' : x.inum}</td><td>{k ? '' : ddmmyyyy(x.idt)}</td><td>{k ? '' : x.exp_typ === 'WPAY' ? 'With payment of tax' : 'Under LUT / bond'}</td><td className="num">{k ? '' : f2(x.val)}</td><td className="num">{t.rt}%</td><Tax r={t} /></tr>))}</tbody></table>}
        {tab === 'b2cs' && <table className="rp"><thead><tr><th>Supply</th><th>POS</th><th className="num">Rate</th><TaxHead /></tr></thead>
          <tbody>{T.b2cs.rows.map((x: any) => <tr key={x.pos + x.rt}><td>{x.sply_ty === 'INTRA' ? 'Within state' : 'Other state'}</td><td>{x.pos}</td><td className="num">{x.rt}%</td><Tax r={x} /></tr>)}</tbody></table>}
        {tab === 'nil' && <table className="rp"><thead><tr><th>Supply</th><th className="num">Nil Rated ₹</th><th className="num">Exempt ₹</th><th className="num">Non-GST ₹</th></tr></thead>
          <tbody>{T.nil.rows.map((x: any) => <tr key={x.sply_ty}><td>{({ INTRB2B: 'Inter-state to registered', INTRAB2B: 'Intra-state to registered', INTRB2C: 'Inter-state to unregistered', INTRAB2C: 'Intra-state to unregistered' } as any)[x.sply_ty]}</td>
            <td className="num">{f2(x.nil_amt)}</td><td className="num">{plain(x.expt_amt)}</td><td className="num">{plain(x.ngsup_amt)}</td></tr>)}</tbody></table>}
        {tab === 'notes' && <table className="rp"><thead><tr><th>Note</th><th>Date</th><th>Buyer / Type</th><th>Against</th><th className="num">Value ₹</th><th className="num">Rate</th><TaxHead /></tr></thead>
          <tbody>{[...T.cdnr.rows, ...T.cdnur.rows].flatMap((x: any) => x.itms.map((t: any, k: number) => <tr key={x.nt_num + t.rt}><td className="code">{k ? '' : x.nt_num}</td><td>{k ? '' : ddmmyyyy(x.nt_dt)}</td>
            <td>{k ? '' : x.ctin ? <>{x.party}<small>{x.ctin}</small></> : x.typ}</td><td>{k ? '' : <>{x.against}<small>{ddmmyyyy(x.against_dt)}</small></>}</td><td className="num">{k ? '' : f2(x.val)}</td><td className="num">{t.rt}%</td><Tax r={t} /></tr>))}</tbody></table>}
        {tab === 'hsn' && (['b2b', 'b2c'] as const).map(k => <div key={k}><h3 className="sub">{k === 'b2b' ? 'To registered buyers (B2B)' : 'To unregistered buyers and exports (B2C)'}</h3>
          <table className="rp"><thead><tr><th>HSN / SAC</th><th>UQC</th><th className="num">Qty</th><th className="num">Rate</th><TaxHead /></tr></thead>
            <tbody>{r.hsn[k].map((x: any) => <tr key={x.hsn_sc + x.uqc + x.rt}><td className="code">{x.hsn_sc || '—'}</td><td>{x.uqc}</td><td className="num">{x.qty || ''}</td><td className="num">{x.rt}%</td><Tax r={x} /></tr>)}</tbody></table></div>)}
        {tab === 'docs' && <table className="rp"><thead><tr><th>Document</th><th>From</th><th>To</th><th className="num">Total</th><th className="num">Cancelled</th><th className="num">Net Issued</th></tr></thead>
          <tbody>{r.docs.map((d: any) => <tr key={d.doc_num + d.from}><td>{d.doc_typ}</td><td className="code">{d.from}</td><td className="code">{d.to}</td><td className="num">{d.totnum}</td><td className="num">{d.cancel || ''}</td><td className="num">{d.net_issue}</td></tr>)}</tbody></table>}
        {tab === 'checks' && (r.issues.length ? <table className="rp"><thead><tr><th>Document</th><th>Date</th><th>To Check</th></tr></thead>
          <tbody>{r.issues.map((x: any, i: number) => <tr key={i}><td className="code">{x.number}</td><td>{ddmmyyyy(x.date)}</td><td>{x.what}</td></tr>)}</tbody></table> : <p className="note">Every line has an HSN of {r.digits} or more digits and every sale with tax has invoice details.</p>)}
      </div>
      <p className="note">HSN digits: {r.digits} (Company Settings). B2C large limit ₹{r.limit.toLocaleString('en-IN')}. Reverse-charge supplies, amendments, e-commerce sales and advances are not in this version.</p>
    </div>}
  </div>;
}
