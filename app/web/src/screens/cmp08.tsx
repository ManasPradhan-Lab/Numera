// CMP1 CMP-08: a composition dealer's quarterly statement: tax on turnover at the rule 7 rate plus reverse-charge tax, and posting it to the books.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import { csv, plain } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const lastQuarter = () => { const d = new Date(); d.setMonth(d.getMonth() - 3); const m = d.getMonth(); const s = m >= 3 && m < 6 ? 4 : m >= 6 && m < 9 ? 7 : m >= 9 ? 10 : 1; return `${d.getFullYear()}-${String(s).padStart(2, '0')}`; };
const Q = [['04', 'April to June'], ['07', 'July to September'], ['10', 'October to December'], ['01', 'January to March']];
const H = [['igst', 'IGST'], ['cgst', 'CGST'], ['sgst', 'SGST'], ['cess', 'Cess']] as const;

export function Cmp08({ toast, go }: Ctx) {
  const { data: regs } = useLoad<any[]>('/api/gst-registrations');
  const [quarter, setQuarter] = useState(lastQuarter()); const [gstin, setGstin] = useState(''); const [ask, setAsk] = useState(false);
  const comp = regs?.filter((g: any) => g.reg_type === 'composition') || [];
  const { data: r, err, reload } = useLoad<any>(comp.length ? `/api/gst/cmp08?quarter=${quarter}&gstin=${gstin || comp[0].gstin}` : null);
  const [y, m] = quarter.split('-');
  const post = async () => { try { const x = await send('POST', '/api/gst/cmp08/post', { quarter, gstin: gstin || undefined }); toast(`CMP-08 posted as ${x.number}; ₹${f2(x.total)} to pay`); setAsk(false); reload(); } catch (e: any) { toast(e.message); } };
  const rows = r ? [['1', 'Outward supplies (including exempt supplies)', r.table3.outward], ['2', 'Inward supplies on reverse charge (including import of services)', r.table3.rcm], ['3', 'Tax payable (1 + 2)', { value: null, ...r.table3.payable }]] as const : [];
  const exp = () => r && csv(`CMP-08 ${r.gstin} ${r.quarter}`, [['Table 3', 'Description', 'Value', 'IGST', 'CGST', 'SGST', 'Cess'], ...rows.map(([n, d, x]: any) => [n, d, x.value ?? '', x.igst, x.cgst, x.sgst, x.cess])]);
  return <div>
    <div className="path">GST › Returns › <b>CMP-08</b></div>
    <div className="ph"><div><h1>CMP-08</h1><p>Quarterly statement of a composition dealer: tax on turnover at the composition rate, plus tax on purchases under reverse charge, paid in cash by the 18th after the quarter.
      {r?.posted && <> <span className="pill info">Posted: {r.posted.number}</span></>}</p></div>
      <div className="tools rp-bar">
        {comp.length > 1 && <label className="rp-d"><span>GSTIN</span><select className="in" value={gstin} onChange={e => setGstin(e.target.value)}>{comp.map((g: any) => <option key={g.gstin} value={g.gstin}>{g.gstin}</option>)}</select></label>}
        <label className="rp-d"><span>Quarter</span><select className="in" style={{ minWidth: 190 }} value={m} onChange={e => setQuarter(`${y}-${e.target.value}`)}>{Q.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="rp-d"><span>Year</span><input className="in" type="number" value={y} onChange={e => setQuarter(`${e.target.value}-${m}`)} style={{ width: 90 }} /></label>
        <button className="btn" onClick={exp} disabled={!r}>Excel (CSV)</button></div></div>
    {regs && !comp.length && <div className="cd empty">None of this company’s GSTINs is under the composition scheme, so it files GSTR-1 and GSTR-3B (G101, G3B1). A GSTIN that opts in is marked Composition on GS01.</div>}
    {err && <div className="cd empty">{err}</div>}
    {r && <div className="cd-stack">
      <div className="rp-cards"><div className="cd"><span>Turnover in the quarter</span><b>₹{f2(r.turnover.taxable + r.turnover.exempt)}</b></div>
        <div className="cd"><span>Taxed at {r.rate}% on</span><b>₹{f2(r.turnover.base)}</b></div>
        <div className="cd"><span>Tax to pay</span><b>₹{f2(r.table3.total)}</b></div>
        <div className="cd"><span>Due by</span><b>{ddmmyyyy(r.due)}</b></div></div>
      <div className="cd"><h2>Table 3: Summary of Self-assessed Liability</h2>
        <div className="tw"><table className="rp"><thead><tr><th>Sl.</th><th>Description</th><th className="num">Value ₹</th>{H.map(([k, n]) => <th key={k} className="num">{n}</th>)}</tr></thead>
          <tbody>{rows.map(([n, d, x]: any) => <tr key={n} className={n === '3' ? 'tot' : undefined}><td>{n}</td><td>{d}</td><td className="num">{x.value == null ? '' : plain(x.value)}</td>{H.map(([k]) => <td key={k} className="num">{plain(x[k])}</td>)}</tr>)}</tbody></table></div>
        <p className="note">{r.rule}. Category is set on CO01 Settings. Exempt and nil-rated sales in the quarter: ₹{f2(r.turnover.exempt)}; {r.turnover.documents} bills of supply and credit notes. Interest for late payment is not worked out yet.</p>
        {!r.posted && !ask && <div className="foot"><span className="r">₹{f2(r.table3.total)} to pay in cash</span><button className="btn p" disabled={!(r.table3.total > 0)} onClick={() => setAsk(true)}>Post CMP-08 Journal</button></div>}
        {ask && <div className="foot"><span className="r">Posts a journal dated {ddmmyyyy(r.to)}: composition tax to the Composition Tax expense ledger, reverse-charge tax payable cleared, ₹{f2(r.table3.total)} to GST Payable.</span><button className="btn" onClick={() => setAsk(false)}>Back</button><button className="btn p" onClick={post}>Post Journal</button></div>}
        {r.posted && <div className="foot"><span className="r">Entries for this quarter made or changed after posting are listed on GQ01 GST Checks.</span><button className="btn" onClick={() => go('GQ01')}>GST Checks</button></div>}
      </div></div>}
  </div>;
}
