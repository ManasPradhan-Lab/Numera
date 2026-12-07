// IM01 IMS: accept, reject or keep pending each bill and note your suppliers reported, before GSTR-2B is generated.
// Suggestions come from the match with your purchase bills; no action is treated by the portal as accepted.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import { csv, plain, ExportMenu } from '../lib/report';
import { openInvoicePrint } from './invoice';
import type { Ctx } from '../shell/Shell';

const lastMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toLocaleDateString('en-CA').slice(0, 7); };
const KIND: Record<string, string> = { bill: 'Bill', supplier_credit: 'Credit note', supplier_debit: 'Debit note' };
const NAME: Record<string, string> = { accept: 'Accept', reject: 'Reject', pending: 'Pending' };
const CLS: Record<string, string> = { accept: 'ok', reject: 'bad', pending: 'warn' };

export function Ims({ toast, go }: Ctx) {
  const { data: regs } = useLoad<any[]>('/api/gst-registrations');
  const [period, setPeriod] = useState(lastMonth()); const [gstin, setGstin] = useState(''); const [show, setShow] = useState('');
  const { data: r, err, reload } = useLoad<any>(period ? `/api/gst/ims?period=${period}${gstin ? '&gstin=' + gstin : ''}` : null);
  const [edit, setEdit] = useState<Record<string, { action: string | null; reason: string }>>({});
  const cur = (x: any) => edit[x.key] ?? { action: x.action, reason: x.reason || '' };
  const set = (x: any, v: Partial<{ action: string | null; reason: string }>) => setEdit({ ...edit, [x.key]: { ...cur(x), ...v } });
  const rows = (r?.rows || []).filter((x: any) => !show || (show === 'none' ? !cur(x).action : cur(x).action === show));
  const changed = Object.keys(edit).length;
  const save = async () => { try { await send('POST', '/api/gst/ims', { period, gstin: gstin || undefined, actions: Object.entries(edit).map(([key, v]) => ({ key, ...v })) }); toast(`${changed} action${changed > 1 ? 's' : ''} saved`); setEdit({}); reload(); } catch (e: any) { toast(e.message); } };
  const useSuggested = () => { const e: any = { ...edit }; for (const x of r.rows) if (!cur(x).action) e[x.key] = { action: x.suggest.action, reason: '' }; setEdit(e); };
  const exp = () => r && csv(`IMS actions ${r.gstin} ${r.period}`, [['Supplier GSTIN', 'Supplier', 'Document', 'No.', 'Date', 'Value', 'Tax', 'Action', 'Reason', 'In books'],
    ...r.rows.map((x: any) => [x.ctin, x.supplier, KIND[x.kind], x.no, x.date, x.val, x.tax, x.action ? NAME[x.action] : 'No action (deemed accepted)', x.reason, x.book?.number || ''])]);
  return <div>
    <div className="path">GST › Returns › <b>IMS</b></div>
    <div className="ph"><div><h1>Invoice Management System</h1><p>Act on each bill and note your suppliers reported before the GSTR-2B for the month is generated: accept it, reject it (no credit), or keep it pending. Documents come from the month’s GSTR-2B upload on G2B1; make the same choices on the GST portal.</p></div>
      <div className="tools rp-bar">
        {regs && regs.length > 1 && <label className="rp-d"><span>GSTIN</span><select className="in" value={gstin} onChange={e => setGstin(e.target.value)}>{regs.map((g: any) => <option key={g.gstin} value={g.gstin}>{g.gstin}</option>)}</select></label>}
        <label className="rp-d"><span>Month</span><input className="in" type="month" value={period} onChange={e => { setPeriod(e.target.value); setEdit({}); }} /></label>
        <ExportMenu run={exp} disabled={!r} /></div></div>
    {err && <div className="cd empty">{err}</div>}
    {r && !r.uploaded && <div className="cd empty">No supplier records for {r.period} yet. Upload the month’s GSTR-2B (or IMS download) JSON on G2B1. <button className="lnk" onClick={() => go('G2B1')}>Go to G2B1</button></div>}
    {r?.uploaded && <div className="cd-stack">
      <div className="rp-cards"><div className="cd"><span>Credit accepted (incl. no action)</span><b>₹{plain(r.itc.accepted) || '0'}</b></div>
        <div className="cd"><span>Credit pending</span><b>₹{plain(r.itc.pending) || '0'}</b></div><div className="cd"><span>Credit rejected</span><b>₹{plain(r.itc.rejected) || '0'}</b></div></div>
      <div className="cd"><div className="tabs">{[['', `All (${r.counts.all})`], ['none', `No action (${r.counts.none})`], ['accept', `Accepted (${r.counts.accept})`], ['pending', `Pending (${r.counts.pending})`], ['reject', `Rejected (${r.counts.reject})`]].map(([k, n], ti) =>
        <button data-sn={'T' + (ti + 1)} key={k} className={show === k ? 'on' : ''} onClick={() => setShow(k)}>{n}</button>)}</div>
        <div className="tw"><table className="rp"><thead><tr><th>Supplier</th><th>Document</th><th className="num">Tax ₹</th><th>In Your Books</th><th>Suggested</th><th>Action</th><th>Reason</th></tr></thead>
          <tbody>{rows.map((x: any) => { const c = cur(x); return <tr key={x.key}><td>{x.supplier}<small className="code">{x.ctin}</small></td>
            <td className="code">{x.no}<small>{KIND[x.kind]} · {ddmmyyyy(x.date)}</small></td><td className="num">{plain(x.tax)}</td>
            <td>{x.book ? <button className="lnk" onClick={() => openInvoicePrint(x.book.id, go)}>{x.book.number}</button> : <span className="pill bad">Not entered</span>}<small>{x.status}</small></td>
            <td><span className={'pill ' + CLS[x.suggest.action]}>{NAME[x.suggest.action]}</span><small>{x.suggest.why}</small></td>
            <td><select className="in" value={c.action || ''} onChange={e => set(x, { action: e.target.value || null })}><option value="">No action</option><option value="accept">Accept</option><option value="pending">Pending</option><option value="reject">Reject</option></select></td>
            <td><input className="in" value={c.reason} placeholder={c.action === 'reject' ? 'Needed for reject' : ''} onChange={e => set(x, { reason: e.target.value })} /></td></tr>; })}</tbody></table></div>
        <div className="foot"><button className="btn" onClick={useSuggested}>Use Suggestions</button><span className="r">{changed ? `${changed} change${changed > 1 ? 's' : ''} not saved` : 'Saved'}</span><button className="btn p" disabled={!changed} onClick={save}>Save Actions</button></div></div>
    </div>}
  </div>;
}
