// LRP1 Loan-Ready Pack (AI-22): what a bank asks for with a loan application or renewal, in one printable pack
// (print to PDF to send), with an AI covering note written from the same figures.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import { plain, csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const today = () => new Date().toLocaleDateString('en-CA');
const mon = (m: string) => { const [y, mm] = m.split('-'); return new Date(Date.UTC(+y, +mm - 1, 1)).toLocaleDateString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' }); };
const CONST: Record<string, string> = { pvt_ltd: 'Private limited company', public_ltd: 'Public limited company', opc: 'One person company', llp: 'Limited liability partnership', partnership: 'Partnership firm', proprietorship: 'Proprietorship', huf: 'HUF', trust: 'Trust', society: 'Society' };
const n2 = (v: any) => v == null ? '—' : plain(v) || '0.00';
const neg = (v: number) => v < 0 ? `(${plain(-v)})` : n2(v);

export function LoanPack({ toast }: Ctx) {
  const [to, setTo] = useState(today());
  const { data: p, err } = useLoad<any>(`/api/loan-pack?to=${to}`);
  const [purpose, setPurpose] = useState(''); const [amount, setAmount] = useState(''); const [note, setNote] = useState<any>(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const writeNote = async () => { setMsg(''); setBusy(true); try { setNote((await send('POST', `/api/loan-pack/note?to=${to}`, { purpose, amount: Number(amount) || undefined })).note); toast('Covering note written: read it before sending'); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const exp = () => p && csv(`Loan pack ${to}`, [['Month', 'Sales', 'Purchases', 'GST output', 'GST input', 'Net GST', '3B set-off', ...p.banks.flatMap((b: any) => [`${b.name} credits`, `${b.name} debits`, `${b.name} closing`])],
    ...p.trade.map((t: any, i: number) => [t.month, t.sales, t.purchases, t.gst_out, t.gst_in, t.gst_net, t.setoff_posted == null ? '' : t.setoff_posted ? 'Yes' : 'No', ...p.banks.flatMap((b: any) => [b.months[i].credits, b.months[i].debits, b.months[i].closing])])]);
  const bsSide = (side: string) => p.statements.balanceSheet.rows.filter((r: any) => r.side === side && (r.amount || r.previous));

  return <div>
    <div className="path">Reports › Financial › <b>Loan-Ready Pack</b></div>
    <div className="ph"><div><h1>Loan-Ready Pack</h1><p>Statements, ratios, GST and bank summaries the bank asks for, from your books. Print it (or save as PDF) to send with the application.</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>As On</span><input className="in" type="date" value={to} onChange={e => { setTo(e.target.value); setNote(null); }} /></label>
        <button className="btn" onClick={exp} disabled={!p}>Export</button><button className="btn" onClick={() => window.print()} disabled={!p}>Print</button></div></div>
    {err && <div className="cd empty">{err}</div>}
    {msg && <ul className="errs"><li>{msg}</li></ul>}
    {p && <div className="cd-stack">
      {p.warnings.length > 0 && <div className="cd no-print"><h2 data-sn="1">Before You Send</h2><ul className="na-points">{p.warnings.map((w: string, i: number) => <li key={i}>{w}</li>)}</ul></div>}
      <div className="cd no-print"><h2 data-sn="2">Covering Note</h2>
        {p.ai.ready ? <div className="fg">
          <label className="fld fl w"><span>Purpose of the Loan</span><input className="in" maxLength={500} placeholder="For example: renewal and increase of cash credit limit for stock" value={purpose} onChange={e => setPurpose(e.target.value)} /></label>
          <label className="fld"><span>Amount Sought ₹</span><input className="in num" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} /></label></div>
          : <p className="note cd-pad">{p.ai.reason} The pack below is complete without the note.</p>}
        <div className="foot"><span className="r"></span><button className="btn p" disabled={busy || !p.ai.ready} onClick={writeNote}>{busy ? 'Writing…' : note ? 'Write Again' : 'Write Covering Note'}</button></div></div>

      <div className="inv lp">
        <div className="inv-h"><div><div className="inv-co">{p.profile.legal_name || p.profile.name}</div>
          <div className="note">{[CONST[p.profile.constitution] || p.profile.constitution, p.profile.pan && `PAN ${p.profile.pan}`, p.profile.cin && `CIN ${p.profile.cin}`, p.gst.map((g: any) => `GSTIN ${g.gstin}`).join(', ')].filter(Boolean).join(' · ')}</div>
          <div className="note">{[p.profile.address?.line1, p.profile.address?.line2, p.profile.address?.city, p.profile.state, p.profile.address?.pin].filter(Boolean).join(', ')}</div></div>
          <div className="inv-t"><b>Loan Application Pack</b><div className="note">As on {ddmmyyyy(p.asOn)} · {p.fy.label}</div>{p.lockDate && <div className="note">Books locked to {ddmmyyyy(p.lockDate)}</div>}</div></div>

        {note && <section className="lp-sec"><h2 data-sn="3">Covering Note</h2><p><b>{note.summary}</b></p><p className="lp-note">{note.note}</p>
          {note.strengths.length > 0 && <><h3>Strengths</h3><ul className="na-points">{note.strengths.map((s: string, i: number) => <li key={i}>{s}</li>)}</ul></>}
          {note.concerns.length > 0 && <><h3>Points the Bank May Raise</h3><ul className="na-points">{note.concerns.map((c: any, i: number) => <li key={i}><b>{c.point}.</b> {c.explain}</li>)}</ul></>}
          {note.documents_to_add.length > 0 && <><h3>Also Attach</h3><ul className="na-points">{note.documents_to_add.map((s: string, i: number) => <li key={i}>{s}</li>)}</ul></>}</section>}

        <section className="lp-sec"><h2 data-sn="4">Balance Sheet as on {ddmmyyyy(p.statements.balanceSheet.asOn)}</h2>
          <div className="lp-two">{['L', 'A'].map(side => <table key={side} className="rp"><thead><tr><th>{side === 'L' ? 'Equity and Liabilities' : 'Assets'}</th><th className="num">₹</th>{p.statements.balanceSheet.previousAsOn && <th className="num">{ddmmyyyy(p.statements.balanceSheet.previousAsOn)}</th>}</tr></thead>
            <tbody>{bsSide(side).map((r: any) => <tr key={r.label}><td>{r.label}</td><td className="num">{neg(r.amount)}</td>{p.statements.balanceSheet.previousAsOn && <td className="num">{neg(r.previous)}</td>}</tr>)}</tbody>
            <tfoot><tr><td>Total</td><td className="num">{n2(side === 'L' ? p.statements.balanceSheet.liabilities : p.statements.balanceSheet.assets)}</td>{p.statements.balanceSheet.previousAsOn && <td className="num">{n2(p.statements.balanceSheet.previousTotal)}</td>}</tr></tfoot></table>)}</div></section>

        <section className="lp-sec"><h2 data-sn="5">Profit and Loss, {ddmmyyyy(p.statements.profitLoss.from)} to {ddmmyyyy(p.statements.profitLoss.to)}</h2>
          <table className="rp"><thead><tr><th></th><th className="num">This Year ₹</th>{p.statements.profitLoss.previousFrom && <th className="num">Same Period Last Year ₹</th>}</tr></thead>
            <tbody>{p.statements.profitLoss.rows.filter((r: any) => r.amount || r.previous).map((r: any) => <tr key={r.label}><td>{r.label}</td><td className="num">{neg(r.amount)}</td>{p.statements.profitLoss.previousFrom && <td className="num">{neg(r.previous)}</td>}</tr>)}
              <tr><td><b>Gross profit</b></td><td className="num"><b>{neg(p.statements.profitLoss.grossProfit)}</b></td>{p.statements.profitLoss.previousFrom && <td className="num">{neg(p.statements.profitLoss.previousGross)}</td>}</tr></tbody>
            <tfoot><tr><td>Profit before tax</td><td className="num">{neg(p.statements.profitLoss.profit)}</td>{p.statements.profitLoss.previousFrom && <td className="num">{neg(p.statements.profitLoss.previousProfit)}</td>}</tr></tfoot></table></section>

        <section className="lp-sec"><h2 data-sn="6">Key Ratios</h2><table className="rp"><thead><tr><th>Ratio</th><th className="num">Value</th><th>How Worked Out</th></tr></thead>
          <tbody>{p.ratios.map((r: any) => <tr key={r.name}><td>{r.name}</td><td className="num">{r.value == null ? '—' : `${r.value}${r.unit === '%' ? '%' : r.unit === 'days' ? ' days' : '×'}`}</td><td className="wr note">{r.formula}</td></tr>)}</tbody></table></section>

        <section className="lp-sec"><h2 data-sn="7">Sales, Purchases and GST, Last 12 Months</h2><div className="tw"><table className="rp"><thead><tr><th>Month</th><th className="num">Sales ₹</th><th className="num">Purchases ₹</th><th className="num">GST Charged</th><th className="num">GST Credit</th><th className="num">Net GST</th>{p.gst.length > 0 && <th>3B Set-off</th>}</tr></thead>
          <tbody>{p.trade.map((t: any) => <tr key={t.month}><td>{mon(t.month)}</td><td className="num">{n2(t.sales)}</td><td className="num">{n2(t.purchases)}</td><td className="num">{n2(t.gst_out)}</td><td className="num">{n2(t.gst_in)}</td><td className="num">{neg(t.gst_net)}</td>
            {p.gst.length > 0 && <td>{t.setoff_posted ? 'Posted' : t.sales || t.purchases ? 'Not posted' : ''}</td>}</tr>)}</tbody>
          <tfoot><tr><td>Total</td><td className="num">{n2(p.tradeTotals.sales)}</td><td className="num">{n2(p.tradeTotals.purchases)}</td><td className="num">{n2(p.tradeTotals.gst_out)}</td><td className="num">{n2(p.tradeTotals.gst_in)}</td><td className="num">{neg(p.tradeTotals.gst_out - p.tradeTotals.gst_in)}</td>{p.gst.length > 0 && <td></td>}</tr></tfoot></table></div>
          <p className="note">Revenue from operations and purchases from each month's profit and loss; GST from the tax ledgers. Attach the filed GSTR-3B returns for the same months.</p></section>

        {p.banks.map((b: any) => <section key={b.id} className="lp-sec"><h2 data-sn="8">{b.name}{b.account ? ` (a/c ${b.account})` : ''}</h2>
          <div className="tw"><table className="rp"><thead><tr><th>Month</th><th className="num">Opening ₹</th><th className="num">Credits ₹</th><th className="num">Debits ₹</th><th className="num">Closing ₹</th><th className="num">Entries</th><th className="num">Returns</th></tr></thead>
            <tbody>{b.months.map((m: any) => <tr key={m.month}><td>{mon(m.month)}</td><td className="num">{neg(m.opening)}</td><td className="num">{n2(m.credits)}</td><td className="num">{n2(m.debits)}</td><td className="num">{neg(m.closing)}</td><td className="num">{m.entries}</td><td className="num">{m.returns || ''}</td></tr>)}</tbody>
            <tfoot><tr><td>12 months</td><td></td><td className="num">{n2(b.totals.credits)}</td><td className="num">{n2(b.totals.debits)}</td><td className="num">Avg {neg(b.totals.average)}</td><td></td><td className="num">{b.totals.returns}</td></tr></tfoot></table></div>
          <p className="note">As in the books. Lowest month-end balance ₹{neg(b.totals.lowest)}. Returns are cheques or debits marked returned on the imported bank statement.</p></section>)}

        <section className="lp-sec lp-two">
          {[['Receivables', p.receivables], ['Payables', p.payables]].map(([t, a]: any) => <div key={t}><h2 data-sn="9">{t} as on {ddmmyyyy(p.asOn)}</h2><table className="rp"><tbody>
            {a.buckets.map((b: any) => <tr key={b.key}><td>{b.label}</td><td className="num">{n2(b.amount)}</td></tr>)}</tbody>
            <tfoot><tr><td>Total ({a.parties} parties)</td><td className="num">{n2(a.total)}</td></tr></tfoot></table></div>)}</section>

        <section className="lp-sec lp-two">
          <div><h2 data-sn="10">Largest Customers, 12 Months</h2>{p.customers.length ? <table className="rp"><thead><tr><th>Customer</th><th className="num">Sales ₹</th><th className="num">Share</th></tr></thead>
            <tbody>{p.customers.map((c: any) => <tr key={c.name}><td>{c.name}</td><td className="num">{n2(c.sales)}</td><td className="num">{c.share}%</td></tr>)}</tbody></table> : <p className="note">No sales invoices.</p>}</div>
          <div><h2 data-sn="11">Existing Borrowings</h2>{p.borrowings.length ? <table className="rp"><thead><tr><th>Lender / Account</th><th>Kind</th><th className="num">Balance ₹</th></tr></thead>
            <tbody>{p.borrowings.map((b: any) => <tr key={b.name}><td>{b.name}</td><td>{b.kind}</td><td className="num">{n2(b.balance)}</td></tr>)}</tbody></table> : <p className="note">None in the books.</p>}</div></section>
        <p className="note">Prepared from the books of account kept in Numera. Figures are unaudited unless stated.</p>
      </div>
    </div>}
  </div>;
}
