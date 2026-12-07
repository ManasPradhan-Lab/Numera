// QR01 QRMP: quarterly returns with monthly payment. Months 1 and 2: IFF (B2B invoices, optional) and PMT-06 deposit by the
// fixed sum or self-assessment method; the quarter: GSTR-1 and GSTR-3B, with the deposits used first at the set-off.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { plain, download } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const H = [['iamt', 'igst', 'IGST'], ['camt', 'cgst', 'CGST'], ['samt', 'sgst', 'SGST'], ['csamt', 'cess', 'Cess']] as const;
const Q = [['04', 'April to June'], ['07', 'July to September'], ['10', 'October to December'], ['01', 'January to March']];
const thisQuarter = () => { const d = new Date(); const m = d.getMonth(); const s = m >= 3 && m < 6 ? 4 : m >= 6 && m < 9 ? 7 : m >= 9 ? 10 : 1; return `${d.getFullYear()}-${String(s).padStart(2, '0')}`; };
const MONTH = (m: string) => new Date(m + '-01').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

export function Qrmp({ toast, go }: Ctx) {
  const { data: regs } = useLoad<any[]>('/api/gst-registrations');
  const { data: ledgers } = useLoad<any[]>('/api/ledgers');
  const banks = (ledgers || []).filter((l: any) => ['Bank Accounts', 'Cash-in-Hand', 'Bank OD A/c'].includes(l.group_name));
  const q = (regs || []).filter((g: any) => g.return_freq === 'qrmp');
  const [quarter, setQuarter] = useState(thisQuarter()); const [gstin, setGstin] = useState('');
  const g = gstin || q[0]?.gstin; const [y, m] = quarter.split('-');
  const { data: r, err, reload } = useLoad<any>(g ? `/api/gst/qrmp?quarter=${quarter}&gstin=${g}` : null);
  const [pay, setPay] = useState<any>(null); const [ask, setAsk] = useState(false);
  const open = (x: any, method: string) => setPay({ period: x.month, method, bank_ledger_id: banks[0]?.id || '', date: x.pmt06.due, ...Object.fromEntries(H.map(([k, h]) => [h, (method === 'fixed' ? x.pmt06.fixed : x.pmt06.self)[k] || ''])) });
  const deposit = async () => { try { const x = await send('POST', '/api/gst/qrmp/pmt06', { ...pay, gstin: g }); toast(`PMT-06 deposit saved as ${x.number}: ₹${f2(x.total)}`); setPay(null); reload(); } catch (e: any) { toast(e.message); } };
  const post = async () => { try { const x = await send('POST', '/api/gst/gstr3b/setoff', { quarter, gstin: g }); toast(`Set-off posted as ${x.number}: ₹${f2(x.from_deposits)} from deposits, ₹${f2(x.to_pay)} to pay`); setAsk(false); reload(); } catch (e: any) { toast(e.message); } };
  const qs = `quarter=${quarter}&gstin=${g}`;
  return <div>
    <div className="path">GST › Returns › <b>QRMP</b></div>
    <div className="ph"><div><h1>QRMP: Quarterly Returns, Monthly Payment</h1><p>For GSTINs with turnover up to ₹5 crore that opted for quarterly returns. Deposit tax for the first two months by PMT-06 (fixed sum or self-assessment), furnish B2B invoices through IFF if buyers need the credit early, and file GSTR-1 and GSTR-3B for the quarter.</p></div>
      <div className="tools rp-bar">
        {q.length > 1 && <label className="rp-d"><span>GSTIN</span><select className="in" value={g} onChange={e => setGstin(e.target.value)}>{q.map((x: any) => <option key={x.gstin} value={x.gstin}>{x.gstin}</option>)}</select></label>}
        <label className="rp-d"><span>Quarter</span><select className="in" style={{ minWidth: 190 }} value={m} onChange={e => setQuarter(`${y}-${e.target.value}`)}>{Q.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="rp-d"><span>Year</span><input className="in" type="number" value={y} onChange={e => setQuarter(`${e.target.value}-${m}`)} style={{ width: 90 }} /></label></div></div>
    {regs && !q.length && <div className="cd empty">None of this company’s GSTINs files quarterly. A GSTIN that opts into QRMP is marked Quarterly on GS01; monthly filers use G101 and G3B1.</div>}
    {err && <div className="cd empty">{err}</div>}
    {r && <div className="cd-stack">
      <div className="cd"><h2 data-sn="1">Months 1 and 2</h2>
        <div className="tw"><table className="rp"><thead><tr><th>Month</th><th>IFF (B2B)</th><th className="num">Fixed Sum ₹</th><th className="num">Self-assessed ₹</th><th>Deposited</th><th></th></tr></thead>
          <tbody>{r.monthly.map((x: any) => <tr key={x.month}><td><b>{MONTH(x.month)}</b><small>PMT-06 due {ddmmyyyy(x.pmt06.due)}</small></td>
            <td>{x.iff.invoices} invoices, {x.iff.notes} notes · ₹{f2(x.iff.value)}{x.iff.over_limit && <> <span className="pill warn">Over ₹50 lakh: report in GSTR-1</span></>}<small>Due {ddmmyyyy(x.iff.due)} · <button className="lnk" onClick={() => download(`/api/gst/gstr1/json?period=${x.month}&gstin=${g}`, toast)}>JSON</button></small></td>
            <td className="num">{plain(x.pmt06.fixed_total)}</td><td className="num">{plain(x.pmt06.self_total)}</td>
            <td>{x.pmt06.paid.length ? x.pmt06.paid.map((p: any) => <div key={p.number}><span className="code">{p.number}</span> ₹{f2(H.reduce((s, [k]) => s + p[k], 0))}</div>) : <span className="pill warn">Not yet</span>}</td>
            <td><button className="btn" onClick={() => open(x, 'fixed')}>Deposit</button></td></tr>)}</tbody></table></div>
        <p className="note">Fixed sum: 35% of the tax paid in cash for {r.last_quarter.quarter} (₹{f2(r.last_quarter.cash_total)}). Self-assessed: the month’s tax less its input credit. No deposit is needed if the credit covers the month or the amount is nil. Invoices furnished through IFF are not repeated in the quarter’s GSTR-1.</p>
        {pay && <div className="frm">
          <label className="fl"><span>Month</span><input value={MONTH(pay.period)} disabled /></label>
          <label className="fl"><span>Method</span><select value={pay.method} onChange={e => open(r.monthly.find((x: any) => x.month === pay.period), e.target.value)}><option value="fixed">Fixed sum (35%)</option><option value="self">Self-assessment</option></select></label>
          <label className="fl"><span>Paid from</span><select value={pay.bank_ledger_id} onChange={e => setPay({ ...pay, bank_ledger_id: e.target.value })}><option value="">Choose…</option>{banks.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          <label className="fl"><span>Date</span><DateInput value={pay.date} onChange={e => setPay({ ...pay, date: e.target.value })} /></label>
          {H.map(([, h, n]) => <label key={h} className="fl"><span>{n} ₹</span><input inputMode="decimal" value={pay[h]} onChange={e => setPay({ ...pay, [h]: e.target.value })} /></label>)}
          <div className="fbar w"><button className="btn p" onClick={deposit}>Save Deposit</button><button className="btn" onClick={() => setPay(null)}>Close</button></div></div>}
      </div>
      <div className="cd"><h2 data-sn="2">Quarter: GSTR-1 and GSTR-3B{r.gstr3b.posted && <span className="pill info">Set-off posted: {r.gstr3b.posted.number}</span>}{r.gstr3b.blockers.length > 0 && <span className="pill bad">{r.gstr3b.blockers.join('; ')}</span>}</h2>
        <div className="tw"><table className="rp"><thead><tr><th></th>{H.map(([k, , n]) => <th key={k} className="num">{n}</th>)}<th className="num">Total ₹</th></tr></thead>
          <tbody>{[['Tax payable in cash for the quarter', r.gstr3b.cash, r.gstr3b.cash_total], ['Less: PMT-06 deposits', r.gstr3b.deposits, r.gstr3b.deposits_total], ['Balance to pay with GSTR-3B', r.gstr3b.balance, r.gstr3b.balance_total], ['Deposits left over (claim refund or keep)', r.gstr3b.excess, r.gstr3b.excess_total]].map(([n, x, t]: any) =>
            <tr key={n}><td>{n}</td>{H.map(([k]) => <td key={k} className="num">{plain(x[k])}</td>)}<td className="num">{plain(t)}</td></tr>)}</tbody></table></div>
        <p className="note">GSTR-1 due {ddmmyyyy(r.gstr1.due)}; GSTR-3B due {ddmmyyyy(r.gstr3b.due)}. Downloads: <button className="lnk" onClick={() => download(`/api/gst/gstr1/json?${qs}`, toast)}>GSTR-1 JSON</button> · <button className="lnk" onClick={() => download(`/api/gst/gstr1/xlsx?${qs}`, toast)}>GSTR-1 Excel</button> · <button className="lnk" onClick={() => download(`/api/gst/gstr3b/json?${qs}`, toast)}>GSTR-3B JSON</button> · <button className="lnk" onClick={() => go('GQ01')}>GST Checks</button></p>
        {!r.gstr3b.posted && !ask && <div className="foot"><span className="r">₹{f2(r.gstr3b.balance_total)} to pay</span><button className="btn p" disabled={r.gstr3b.blockers.length > 0 || !(r.gstr3b.cash_total > 0)} onClick={() => setAsk(true)}>Post Quarter Set-off</button></div>}
        {ask && <div className="foot"><span className="r">Posts a journal dated {ddmmyyyy(r.to)}: output tax against credit, ₹{f2(r.gstr3b.cash_total - r.gstr3b.balance_total)} from the Electronic Cash Ledger, ₹{f2(r.gstr3b.balance_total)} to GST Payable.</span><button className="btn" onClick={() => setAsk(false)}>Back</button><button className="btn p" onClick={post}>Post Journal</button></div>}
      </div></div>}
  </div>;
}
