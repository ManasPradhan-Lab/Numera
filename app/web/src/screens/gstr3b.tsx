// G3B1 GSTR-3B: summary return of the month. Outward supplies come from GSTR-1, input tax from purchase bills; tax is paid from credit in the Rule 88A order and the set-off can be posted as a journal.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import { csv, plain, download, ExportMenu } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const lastMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toLocaleDateString('en-CA').slice(0, 7); };
const H = [['iamt', 'IGST'], ['camt', 'CGST'], ['samt', 'SGST'], ['csamt', 'Cess']] as const;
const Heads = ({ r }: { r: any }) => <>{H.map(([k]) => <td key={k} className="num">{plain(r[k])}</td>)}</>;
const HeadTh = () => <>{H.map(([k, n]) => <th key={k} className="num">{n}</th>)}</>;

export function Gstr3b({ toast, go }: Ctx) {
  const { data: regs } = useLoad<any[]>('/api/gst-registrations');
  const [period, setPeriod] = useState(lastMonth()); const [gstin, setGstin] = useState(''); const [ask, setAsk] = useState(false);
  const { data: r, err, reload } = useLoad<any>(period ? `/api/gst/gstr3b?period=${period}${gstin ? '&gstin=' + gstin : ''}` : null);
  const post = async () => { try { const x = await send('POST', '/api/gst/gstr3b/setoff', { period, gstin: gstin || undefined }); toast(`Set-off posted as ${x.number}; ₹${f2(x.cash)} to pay in cash`); setAsk(false); reload(); } catch (e: any) { toast(e.message); } };
  const cashTotal = r ? H.reduce((s, [k]) => s + r.setoff.cash[k], 0) : 0;
  const exportCsv = () => r && csv(`GSTR-3B ${r.gstin} ${r.period}`, [['Table', 'Description', 'Taxable', 'IGST', 'CGST', 'SGST', 'Cess'],
    ...r.t31.map((x: any) => ['3.1', x.name, x.txval, x.iamt, x.camt, x.samt, x.csamt]), ...r.t4.a.map((x: any) => ['4A', x.name, '', x.iamt, x.camt, x.samt, x.csamt]),
    ['4C', 'Net ITC available', '', r.t4.net.iamt, r.t4.net.camt, r.t4.net.samt, r.t4.net.csamt], ['6.1', 'Paid in cash', '', r.setoff.cash.iamt, r.setoff.cash.camt, r.setoff.cash.samt, r.setoff.cash.csamt]]);
  return <div>
    <div className="path">GST › Returns › <b>GSTR-3B</b></div>
    <div className="ph"><div><h1>GSTR-3B</h1><p>Summary return of the month: tax on outward supplies (from GSTR-1), input tax credit (from purchase bills), and how the tax is paid.
      {r && <> {r.blockers.length ? <span className="pill bad">{r.blockers.join('; ')}</span> : <span className="pill ok">Ties to the books</span>}{r.posted && <> <span className="pill info">Set-off posted: {r.posted.number}</span> <button className="btn t no-print" onClick={() => payGst(r.period, r.gstin, go).catch(e => toast(e.message))} title="Opens a payment voucher for what is owed on GST Payable">Pay GST</button></>}</>}</p></div>
      <div className="tools rp-bar">
        {regs && regs.length > 1 && <label className="rp-d"><span>GSTIN</span><select className="in" value={gstin} onChange={e => setGstin(e.target.value)}>{regs.map((g: any) => <option key={g.gstin} value={g.gstin}>{g.gstin}</option>)}</select></label>}
        <label className="rp-d"><span>Month</span><input className="in" type="month" value={period} onChange={e => setPeriod(e.target.value)} /></label>
        <ExportMenu run={exportCsv} disabled={!r} />
        <button className="btn" disabled={!r} onClick={() => download(`/api/gst/gstr3b/json?period=${period}${gstin ? '&gstin=' + gstin : ''}`, toast)}>Portal JSON</button></div></div>
    {err && <div className="cd empty">{err}</div>}
    {r && <div className="cd-stack">
      <div className="cd"><h2 data-sn="1">3.1 Outward and Reverse Charge Inward Supplies</h2><div className="tw"><table className="rp"><thead><tr><th>Nature of Supplies</th><th className="num">Taxable ₹</th><HeadTh /></tr></thead>
        <tbody>{r.t31.map((x: any) => <tr key={x.key}><td>{x.name}</td><td className="num">{f2(x.txval)}</td><Heads r={x} /></tr>)}</tbody></table></div></div>
      <div className="g2">
        <div className="cd"><h2 data-sn="2">3.2 Inter-State Supplies to Unregistered and Composition</h2>{r.t32.length ? <div className="tw"><table className="rp"><thead><tr><th>Place of Supply</th><th className="num">Unregistered ₹</th><th className="num">IGST</th><th className="num">Composition ₹</th><th className="num">IGST</th></tr></thead>
          <tbody>{r.t32.map((x: any) => <tr key={x.pos}><td>{x.pos}</td><td className="num">{plain(x.unreg.txval)}</td><td className="num">{plain(x.unreg.iamt)}</td><td className="num">{plain(x.comp.txval)}</td><td className="num">{plain(x.comp.iamt)}</td></tr>)}</tbody></table></div> : <p className="note">None this month.</p>}</div>
        <div className="cd"><h2 data-sn="3">5 Exempt, Nil and Non-GST Inward Supplies</h2><div className="tw"><table className="rp"><thead><tr><th>Nature</th><th className="num">Inter-State ₹</th><th className="num">Intra-State ₹</th></tr></thead>
          <tbody><tr><td>From composition suppliers, exempt and nil rated</td><td className="num">{plain(r.t5.comp_nil.inter)}</td><td className="num">{plain(r.t5.comp_nil.intra)}</td></tr>
            <tr><td>Non-GST supply</td><td className="num">{plain(r.t5.ngsup.inter)}</td><td className="num">{plain(r.t5.ngsup.intra)}</td></tr></tbody></table></div></div>
      </div>
      <div className="cd"><h2 data-sn="4">4 Eligible ITC</h2><div className="tw"><table className="rp"><thead><tr><th>Details</th><HeadTh /></tr></thead>
        <tbody><tr><td colSpan={5}><b>(A) ITC available</b></td></tr>{r.t4.a.map((x: any) => <tr key={x.key}><td>{x.name}</td><Heads r={x} /></tr>)}
          <tr><td colSpan={5}><b>(B) ITC reversed</b></td></tr>{r.t4.reversed.map((x: any) => <tr key={x.key}><td>{x.name}</td><Heads r={x} /></tr>)}<tr><td><b>(C) Net ITC available</b></td>{H.map(([k]) => <td key={k} className="num"><b>{plain(r.t4.net[k])}</b></td>)}</tr>
          <tr><td>Input tax in the books this month</td><Heads r={r.books.itc} /></tr></tbody></table></div>
        <p className="note">From {r.bills.length} purchase bill{r.bills.length === 1 ? '' : 's'} and debit note{r.bills.length === 1 ? '' : 's'}. Matching with GSTR-2B and ITC reversals come next.</p></div>
      <div className="cd"><h2 data-sn="5">6.1 Payment of Tax</h2><div className="tw"><table className="rp"><thead><tr><th>Description</th><HeadTh /></tr></thead>
        <tbody><tr><td>Tax payable on outward supplies</td><Heads r={r.liab} /></tr>{H.some(([k]) => r.rcmLiab[k]) && <tr><td>Tax payable on reverse charge (cash only)</td><Heads r={r.rcmLiab} /></tr>}<tr><td>Credit brought forward</td><Heads r={r.opening} /></tr><tr><td>Credit available (brought forward + this month)</td><Heads r={r.credit} /></tr>
          {H.map(([from, n]) => { const u = r.setoff.use.filter((x: any) => x.from === from); return u.length ? <tr key={from}><td>Paid from {n} credit</td>{H.map(([to]) => <td key={to} className="num">{plain(u.find((x: any) => x.to === to)?.amt || 0)}</td>)}</tr> : null; })}
          <tr><td><b>Paid in cash</b></td>{H.map(([k]) => <td key={k} className="num"><b>{plain(r.setoff.cash[k])}</b></td>)}</tr><tr><td>Credit carried forward</td><Heads r={r.setoff.carry} /></tr></tbody></table></div>
        <p className="note">Credit is used in the order the law sets (Rule 88A): IGST credit first, then CGST credit (CGST, then IGST) and SGST credit (SGST, then IGST). CGST credit is never used for SGST, or SGST for CGST.</p>
        {!r.posted && !ask && <div className="foot"><span className="r">Cash to pay ₹{f2(cashTotal)}</span><button className="btn p" disabled={!!r.blockers.length || !H.some(([k]) => r.liab[k] > 0)} onClick={() => setAsk(true)}>Post Set-off Journal</button></div>}
        {ask && <div className="foot"><span className="r">Posts a journal dated {ddmmyyyy(r.to)}: output tax debited, input tax credited by the credit used, ₹{f2(cashTotal)} to GST Payable.</span><button className="btn" onClick={() => setAsk(false)}>Back</button><button className="btn p" onClick={post}>Post Journal</button></div>}
      </div>
    </div>}
  </div>;
}

/** FLW-16 Fill a payment voucher with what is owed on GST Payable after the GSTR-3B set-off. */
export async function payGst(period: string, gstin: string | undefined, go: Ctx['go']) {
  const p = await send('GET', '/api/gst/payable');
  if (!p.due) throw new Error('Nothing is owed on GST Payable: the set-off needs no cash, or it is already paid');
  sessionStorage.setItem('nm_voucher_prefill', JSON.stringify({ narr: `GST paid for ${period}${gstin ? ' (GSTIN ' + gstin + ')' : ''} by challan (PMT-06), CPIN: `, lines: [{ ledger: p.ledger, dr: p.due }, { ledger: '', cr: p.due }] }));
  go('PV01');
}
