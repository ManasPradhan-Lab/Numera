// G2B1 GSTR-2B Match: upload the month's 2B file from the GST portal and match it to purchase bills and debit notes.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import { csv, plain, ExportMenu } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const lastMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toLocaleDateString('en-CA').slice(0, 7); };
const ST = [['', 'All'], ['Matched', 'Matched'], ['Mismatch', 'Mismatch'], ['In 2B only', 'In 2B Only'], ['In books only', 'In Books Only']] as const;
const cls = (s: string) => s === 'Matched' ? 'ok' : s === 'Mismatch' ? 'warn' : 'bad';
const tax = (x: any) => x ? x.iamt + x.camt + x.samt + x.csamt : 0;
const KIND: Record<string, string> = { bill: 'Bill', supplier_credit: 'Supplier credit note', supplier_debit: 'Supplier debit note', debit_note: 'Our debit note' };

export function Gstr2b({ toast }: Ctx) {
  const { data: regs } = useLoad<any[]>('/api/gst-registrations');
  const [period, setPeriod] = useState(lastMonth()); const [gstin, setGstin] = useState(''); const [show, setShow] = useState('');
  const { data: r, err, reload } = useLoad<any>(period ? `/api/gst/gstr2b?period=${period}${gstin ? '&gstin=' + gstin : ''}` : null);
  const upload = async (f?: File) => { if (!f) return; try { const text = await f.text();
    const x = await send('POST', '/api/gst/gstr2b', { period, gstin: gstin || undefined, file_name: f.name, data: text });
    toast(`${x.uploaded.count} documents read · ${x.counts.matched} matched`); reload(); } catch (e: any) { toast(e.message); } };
  const rows = (r?.rows || []).filter((x: any) => !show || x.status === show);
  const exportCsv = () => r && csv(`GSTR-2B match ${r.gstin} ${r.period}`, [['Status', 'Supplier GSTIN', 'Supplier', 'Document', '2B No.', '2B Date', '2B Tax', 'Books No.', 'Books Date', 'Books Tax', 'Note'],
    ...r.rows.map((x: any) => [x.status, x.two?.ctin || x.book?.ctin, x.book?.party || x.two?.trdnm, KIND[x.two?.kind || x.book?.kind], x.two?.no, x.two?.date, x.two ? tax(x.two) : '', x.book?.no, x.book?.date, x.book ? tax(x.book) : '', x.why.join('; ')])]);
  return <div>
    <div className="path">GST › Returns › <b>GSTR-2B Match</b></div>
    <div className="ph"><div><h1>GSTR-2B Match</h1><p>Download the month’s GSTR-2B (JSON) from the GST portal and upload it here. Each bill your suppliers reported is matched to your purchase bills by GSTIN and bill number; differences and missing bills are listed.</p></div>
      <div className="tools rp-bar">
        {regs && regs.length > 1 && <label className="rp-d"><span>GSTIN</span><select className="in" value={gstin} onChange={e => setGstin(e.target.value)}>{regs.map((g: any) => <option key={g.gstin} value={g.gstin}>{g.gstin}</option>)}</select></label>}
        <label className="rp-d"><span>Month</span><input className="in" type="month" value={period} onChange={e => setPeriod(e.target.value)} /></label>
        <label className="btn">Upload 2B (JSON)<input type="file" accept=".json,application/json" hidden onChange={e => { upload(e.target.files?.[0]); e.target.value = ''; }} /></label>
        <ExportMenu run={exportCsv} disabled={!r?.rows.length} /></div></div>
    {err && <div className="cd empty">{err}</div>}
    {r && <div className="cd-stack">
      <div className="cd"><h2 data-sn="1">{r.uploaded ? <>2B for {r.period}: {r.uploaded.count} documents <small className="note">{r.uploaded.file} · uploaded {r.uploaded.at}</small></> : <>No 2B uploaded for {r.period} yet</>}</h2>
        <div className="tw"><table className="rp"><thead><tr><th>Input Tax</th><th className="num">IGST</th><th className="num">CGST</th><th className="num">SGST</th><th className="num">Cess</th></tr></thead>
          <tbody>{[['Available as per 2B', r.itc.in2b], ['Matched with your bills', r.itc.matched], ['In your bills entered this month', r.itc.books]].map(([n, x]: any) =>
            <tr key={n}><td>{n}</td><td className="num">{plain(x.iamt)}</td><td className="num">{plain(x.camt)}</td><td className="num">{plain(x.samt)}</td><td className="num">{plain(x.csamt)}</td></tr>)}</tbody></table></div></div>
      <div className="cd"><div className="tabs">{ST.map(([k, n], ti) => <button data-sn={'T' + (ti + 1)} key={k} className={show === k ? 'on' : ''} onClick={() => setShow(k)}>{n}
        {k === 'Matched' ? ` (${r.counts.matched})` : k === 'Mismatch' ? ` (${r.counts.mismatch})` : k === 'In 2B only' ? ` (${r.counts.twoOnly})` : k === 'In books only' ? ` (${r.counts.booksOnly})` : ''}</button>)}</div>
        {rows.length ? <div className="tw"><table className="rp"><thead><tr><th>Status</th><th>Supplier</th><th>Document</th><th>2B</th><th className="num">2B Tax ₹</th><th>Your Entry</th><th className="num">Books Tax ₹</th><th>Note</th></tr></thead>
          <tbody>{rows.map((x: any, i: number) => <tr key={i}><td><span className={'pill ' + cls(x.status)}>{x.status}</span></td>
            <td>{x.book?.party || x.two?.trdnm || ''}<small>{x.two?.ctin || x.book?.ctin}</small></td><td>{KIND[x.two?.kind || x.book?.kind]}</td>
            <td className="code">{x.two ? <>{x.two.no}<small>{ddmmyyyy(x.two.date)}</small></> : ''}</td><td className="num">{x.two ? f2(tax(x.two)) : ''}</td>
            <td className="code">{x.book ? <>{x.book.no} · {x.book.number}<small>{ddmmyyyy(x.book.date)}</small></> : ''}</td><td className="num">{x.book ? f2(tax(x.book)) : ''}</td>
            <td>{x.why.join('; ')}</td></tr>)}</tbody></table></div> : <p className="note">{r.uploaded ? 'Nothing in this list.' : 'Upload the 2B file to see the match. Bills you entered are listed once it is uploaded.'}</p>}
        <p className="note">Bill numbers are compared ignoring separators and leading zeros (KD/2026/0012 = KD-2026-12). Amounts may differ by up to ₹{r.tolerance}. Bills reported in another month’s 2B are not listed as missing.</p>
      </div>
    </div>}
  </div>;
}
