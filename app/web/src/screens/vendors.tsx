// PUR-07/08: the supplier's own page (opened from a private link, no sign-in), VE01 Vendors (onboarding, documents, performance,
// portal link, approve / block) and VUP1 Bills from Vendors (invoices sent through the portal).
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const get = async (url: string) => { const r = await fetch(url); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not open'); return j; };
const post = async (url: string, body: any) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not send'); return j; };
const asData = (f: File) => new Promise<string>((ok, bad) => { if (f.size > 5 * 1024 * 1024) { bad(new Error('The file is larger than 5 MB')); return; } const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(new Error('Could not read the file')); r.readAsDataURL(f); });
const ST: Record<string, [string, string]> = { new: ['New', 'info'], documents: ['Documents received', 'warn'], approved: ['Approved', 'ok'], blocked: ['Blocked', 'bad'] };
const UP: Record<string, [string, string]> = { new: ['Received, being checked', 'info'], booked: ['Booked', 'ok'], rejected: ['Returned', 'bad'] };

export function SupplierPortal({ token }: { token: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [msg, setMsg] = useState(''); const [thanks, setThanks] = useState('');
  const [bill, setBill] = useState<any>(null); const [doc, setDoc] = useState<any>(null); const [busy, setBusy] = useState(false);
  const load = () => get(`/api/portal/s/${token}`).then(setD, e => setErr(e.message));
  useEffect(() => { load(); }, [token]);
  const sendIt = async (url: string, body: any, file: File | null, done: () => void) => {
    setMsg(''); if (!file) { setMsg('Attach the file'); return; } setBusy(true);
    try { const r = await post(url, { ...body, file: await asData(file), name: file.name }); setThanks(r.message); done(); load(); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  if (err) return <div className="pt-wrap"><div className="cd empty">{err}</div></div>;
  if (!d) return null;
  return <div className="pt-wrap" style={{ '--sn': '"SPT1"' } as React.CSSProperties}>
    <div className="pt-head"><div><span>Supplier account</span><h1>{d.supplier}</h1><p>with {d.company}{d.gstin ? ' · GSTIN ' + d.gstin : ''}</p></div>
      <div className="pt-due"><span>{d.company} owes you</span><b>₹{f2(Math.max(0, d.owed))}</b><button className="btn p" onClick={() => { setThanks(''); setMsg(''); setDoc(null); setBill({ bill_no: '', bill_date: new Date().toLocaleDateString('en-CA'), amount: '', po_id: '', note: '', file: null }); }}>Send an Invoice</button></div></div>
    {thanks && <div className="cd note ok">{thanks}</div>}
    {bill && <div className="cd"><h2 data-sn="1">Send an Invoice</h2><div className="fg">
      <label className="fld"><span>Your Invoice No</span><input className="in" value={bill.bill_no} maxLength={16} onChange={e => setBill({ ...bill, bill_no: e.target.value })} /></label>
      <label className="fld"><span>Invoice Date</span><input className="in" type="date" value={bill.bill_date} onChange={e => setBill({ ...bill, bill_date: e.target.value })} /></label>
      <label className="fld"><span>Invoice Total ₹</span><input className="in num" inputMode="decimal" value={bill.amount} onChange={e => setBill({ ...bill, amount: e.target.value })} /></label>
      <label className="fld"><span>Against Order</span><select className="in" value={bill.po_id} onChange={e => setBill({ ...bill, po_id: e.target.value })}><option value="">None / not sure</option>{d.orders.map((o: any) => <option key={o.id} value={o.id}>{o.number} of {ddmmyyyy(o.date)}</option>)}</select></label>
      <label className="fld"><span>Invoice File (PDF or photo, up to 5 MB)</span><input className="in" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => setBill({ ...bill, file: e.target.files?.[0] || null })} /></label>
      <label className="fld"><span>Note</span><input className="in" value={bill.note} onChange={e => setBill({ ...bill, note: e.target.value })} /></label></div>
      {msg && <ul className="errs"><li>{msg}</li></ul>}
      <div className="foot"><span className="r"></span><button className="btn" onClick={() => setBill(null)}>Back</button><button className="btn p" disabled={busy} onClick={() => sendIt(`/api/portal/s/${token}/bill`, { ...bill, file: undefined }, bill.file, () => setBill(null))}>{busy ? 'Sending…' : 'Send Invoice'}</button></div></div>}
    {d.uploads.length > 0 && <div className="cd"><h2 data-sn="2">Invoices You Sent</h2><div className="tw"><table className="rp"><thead><tr><th>Invoice</th><th>Date</th><th className="num">₹</th><th>Sent</th><th>Status</th></tr></thead><tbody>
      {d.uploads.map((u: any) => <tr key={u.id}><td><b>{u.bill_no}</b></td><td>{ddmmyyyy(u.bill_date)}</td><td className="num">{f2(u.amount)}</td><td>{ddmmyyyy(u.sent_on)}</td>
        <td><span className={'pill ' + UP[u.status][1]}>{UP[u.status][0]}</span>{u.reason && <small>{u.reason}{u.status === 'rejected' ? '. Please send a corrected copy with the same number.' : ''}</small>}</td></tr>)}</tbody></table></div></div>}
    <div className="cd"><h2 data-sn="3">Bills Not Yet Paid</h2><div className="tw"><table className="rp"><thead><tr><th>Bill</th><th>Date</th><th>Due</th><th className="num">₹</th></tr></thead><tbody>
      {d.due.length ? d.due.map((b: any) => <tr key={b.bill}><td><b>{b.bill}</b></td><td>{b.date ? ddmmyyyy(b.date) : ''}</td><td>{b.due_date ? ddmmyyyy(b.due_date) : ''}</td><td className="num">{f2(b.amount)}</td></tr>)
        : <tr><td colSpan={4} className="empty">{d.owed > 0 ? 'Bill-wise details are not kept for this account; see the balance above.' : 'Nothing pending.'}</td></tr>}
      {d.on_account > 0 && <tr><td colSpan={3}>Less: paid on account, not yet set against a bill</td><td className="num">({f2(d.on_account)})</td></tr>}</tbody></table></div></div>
    <div className="cd"><h2 data-sn="4">Purchase Orders</h2><div className="tw"><table className="rp"><thead><tr><th>Order</th><th>Date</th><th>Deliver by</th><th>Items</th><th className="num">Total ₹</th><th>Status</th></tr></thead><tbody>
      {d.orders.length ? d.orders.map((o: any) => <tr key={o.id}><td><b>{o.number}</b></td><td>{ddmmyyyy(o.date)}</td><td>{o.due_date ? ddmmyyyy(o.due_date) : ''}</td><td>{o.lines.map((l: any) => `${l.item} × ${l.qty} ${l.unit}`).join(', ')}</td><td className="num">{f2(o.total)}</td><td>{o.status === 'open' ? 'Open' : 'Closed'}</td></tr>)
        : <tr><td colSpan={6} className="empty">No orders in the last year.</td></tr>}</tbody></table></div></div>
    <div className="cd"><h2 data-sn="5">Bills Booked by {d.company}</h2><div className="tw"><table className="rp"><thead><tr><th>Your bill</th><th>Bill date</th><th>Booked on</th><th className="num">₹</th></tr></thead><tbody>
      {d.bills.length ? d.bills.map((b: any, i: number) => <tr key={i}><td><b>{b.bill_no || b.number}</b></td><td>{ddmmyyyy(b.bill_date)}</td><td>{ddmmyyyy(b.booked_on)}</td><td className="num">{f2(b.total)}</td></tr>) : <tr><td colSpan={4} className="empty">None yet.</td></tr>}</tbody></table></div></div>
    <div className="cd"><h2 data-sn="6">Payments Made to You</h2><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Reference</th><th className="num">₹</th></tr></thead><tbody>
      {d.payments.length ? d.payments.map((p: any, i: number) => <tr key={i}><td>{ddmmyyyy(p.date)}</td><td>{p.number}{p.narration ? <small>{p.narration}</small> : null}</td><td className="num">{f2(p.amount)}</td></tr>) : <tr><td colSpan={3} className="empty">None in the last year.</td></tr>}</tbody></table></div></div>
    <div className="cd"><h2 data-sn="7">Your Documents</h2><p className="note cd-pad">{d.company} needs: {d.onboarding.needed.map((n: any) => `${n.name}${n.sent ? ' (sent)' : ''}`).join(', ')}.</p>
      <div className="tw"><table className="rp"><tbody>{d.onboarding.docs.map((x: any, i: number) => <tr key={i}><td>{x.name}</td><td>{x.file_name}</td><td>{ddmmyyyy(x.uploaded_on)}</td><td>{x.verified ? <span className="pill ok">Checked</span> : <span className="pill info">Received</span>}</td></tr>)}</tbody></table></div>
      {doc ? <><div className="fg"><label className="fld"><span>Document</span><select className="in" value={doc.kind} onChange={e => setDoc({ ...doc, kind: e.target.value })}>{Object.entries(d.doc_kinds).map(([k, n]: any) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Valid Until (if any)</span><input className="in" type="date" value={doc.expires_on} onChange={e => setDoc({ ...doc, expires_on: e.target.value })} /></label>
        <label className="fld"><span>File (PDF or photo, up to 5 MB)</span><input className="in" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => setDoc({ ...doc, file: e.target.files?.[0] || null })} /></label></div>
        {msg && !bill && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setDoc(null)}>Back</button><button className="btn p" disabled={busy} onClick={() => sendIt(`/api/portal/s/${token}/doc`, { kind: doc.kind, expires_on: doc.expires_on }, doc.file, () => setDoc(null))}>Send Document</button></div></>
        : <div className="foot"><span className="r"></span><button className="btn" onClick={() => { setThanks(''); setMsg(''); setBill(null); setDoc({ kind: d.onboarding.needed.find((n: any) => !n.sent)?.kind || 'other', expires_on: '', file: null }); }}>Send a Document</button></div>}</div>
    <p className="note pt-foot">This private link works until {ddmmyyyy(d.expires)}. Powered by Numera.</p>
  </div>;
}

export function VendorScreens(c: Ctx) { return c.tab === 'VUP1' ? <VendorBills {...c} /> : <Vendors {...c} />; }

function Vendors({ toast, go }: Ctx) {
  const { data, err, reload } = useLoad<any>('/api/vendors'); const [sel, setSel] = useState(''); const [q, setQ] = useState(''); const [st, setSt] = useState('');
  const rows = (data?.vendors || []).filter((v: any) => (!st || v.status === st) && (!q || (v.name + ' ' + (v.gstin || '')).toLowerCase().includes(q.toLowerCase())));
  if (err) return <div className="cd empty">{err}</div>;
  const C = data?.counts;
  return <div>
    <div className="path">Vendors › Vendor Master › <b>Vendors</b></div>
    <div className="ph"><div><h1>Vendors</h1><p>Every supplier with its onboarding status, documents, GST filing score and open orders. Approve a vendor once its GST, PAN and bank documents are in; a blocked vendor cannot be given new purchase orders. Send a supplier its private link so it can see orders and payments and send invoices and documents itself.</p></div>
      <div className="tools rp-bar"><select className="in" aria-label="Status" value={st} onChange={e => setSt(e.target.value)}><option value="">All</option>{Object.entries(ST).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select>
        <input className="in" placeholder="Find a vendor or GSTIN" value={q} onChange={e => setQ(e.target.value)} style={{ width: 200 }} />{C?.new_bills ? <button className="btn" onClick={() => go('VUP1')}>{C.new_bills} Bills Sent In</button> : null}</div></div>
    {C && <div className="rp-cards"><div className="cd"><span>Vendors</span><b>{C.all}</b></div><div className="cd"><span>Approved</span><b>{C.approved}</b></div><div className="cd"><span>Waiting for documents or approval</span><b>{C.waiting}</b></div><div className="cd"><span>Blocked</span><b>{C.blocked}</b></div></div>}
    <div className={'ent ' + (sel ? 've' : 'solo')}><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Vendor</th><th>Status</th><th>Documents</th><th>GST score</th><th className="num">Open POs</th><th className="num">Bills sent in</th></tr></thead><tbody>
      {rows.length ? rows.map((v: any) => <tr key={v.id} className={'click' + (sel === v.id ? ' on' : '')} onClick={() => setSel(v.id)}><td><b>{v.name}</b><small>{[v.gstin, v.city].filter(Boolean).join(' · ')}</small></td>
        <td><span className={'pill ' + ST[v.status][1]}>{ST[v.status][0]}</span></td><td>{v.docs}{v.missing.length ? <small>Missing: {v.missing.join(', ')}</small> : null}{v.expired ? <small className="neg">{v.expired} expired</small> : null}</td>
        <td>{v.score == null ? <span className="note">No 2B data</span> : <>{v.grade} · {v.score}%</>}</td><td className="num">{v.open_pos}</td><td className="num">{v.new_bills || ''}</td></tr>)
        : <tr><td colSpan={6} className="empty">{data ? 'No vendors match.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <VendorCard id={sel} close={() => setSel('')} toast={toast} changed={reload} />}</div>
  </div>;
}

function VendorCard({ id, close, toast, changed }: { id: string; close: () => void; toast: (m: string) => void; changed: () => void }) {
  const { data: v, reload } = useLoad<any>('/api/vendors/' + id); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [up, setUp] = useState<any>({ kind: 'gst', expires_on: '', file: null });
  const [link, setLink] = useState('');
  useEffect(() => { if (v) setF({ status: v.profile.status, category: v.profile.category || '', contact_name: v.profile.contact_name || '', notes: v.profile.notes || '', blocked_reason: v.profile.blocked_reason || '', without_docs: false }); }, [v]);
  useEffect(() => setLink(''), [id]);
  const go = async (fn: () => Promise<any>, done: string) => { setMsg(''); try { await fn(); toast(done); reload(); changed(); } catch (e: any) { setMsg(e.message); } };
  const upload = () => go(async () => { if (!up.file) throw new Error('Attach the file'); await send('POST', `/api/vendors/${id}/docs`, { kind: up.kind, expires_on: up.expires_on, file: await asData(up.file), name: up.file.name }); setUp({ kind: 'gst', expires_on: '', file: null }); }, 'Document saved');
  const makeLink = () => go(async () => { const r = await send('POST', '/api/portal/links', { ledger_id: id, days: 180 }); setLink(`${location.origin}/#/supplier/${r.token}`); }, 'Link made: copy it and send it to the vendor');
  if (!v || !f) return <div className="col side"><div className="cd empty">Loading…</div></div>;
  const P = v.performance;
  return <div className="col side"><div className="cd"><h2 data-sn="1">{v.name}</h2>
    <dl className="kv"><dt>GSTIN</dt><dd>{v.gstin || 'Unregistered'}</dd><dt>PAN</dt><dd>{v.pan || '—'}</dd>{v.msme_type && <><dt>MSME</dt><dd>{v.msme_type} {v.udyam_no}</dd></>}
      <dt>Bills, last 12 months</dt><dd>{P.bills} · ₹{f2(P.purchases)}</dd><dt>Returns</dt><dd>₹{f2(P.returns)} ({P.return_pct}%)</dd>
      <dt>Deliveries late</dt><dd>{P.deliveries ? `${P.late} of ${P.deliveries} orders` : 'No receipts against orders with a delivery date'}</dd>
      <dt>GST filing score</dt><dd>{v.score?.score != null ? `${v.score.grade} · ${v.score.score}% of bills in 2B` : 'No 2B data yet'}</dd></dl>
    <div className="fg one">
      <label className="fld"><span>Status</span><select className="in" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}>{Object.entries(ST).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select></label>
      {f.status === 'blocked' && <label className="fld"><span>Reason for blocking</span><input className="in" value={f.blocked_reason} onChange={e => setF({ ...f, blocked_reason: e.target.value })} /></label>}
      {f.status === 'approved' && v.profile.status !== 'approved' && <label className="chkl"><input type="checkbox" checked={f.without_docs} onChange={e => setF({ ...f, without_docs: e.target.checked })} />Approve without the missing documents</label>}
      <label className="fld"><span>Category</span><input className="in" value={f.category} placeholder="Raw material, packing, services…" onChange={e => setF({ ...f, category: e.target.value })} /></label>
      <label className="fld"><span>Contact Person</span><input className="in" value={f.contact_name} onChange={e => setF({ ...f, contact_name: e.target.value })} /></label>
      <label className="fld"><span>Notes</span><input className="in" value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} /></label></div>
    {msg && <ul className="errs"><li>{msg}</li></ul>}
    <div className="foot"><button className="btn" onClick={close}>Close</button><span className="r"></span><button className="btn p" onClick={() => go(() => send('PUT', '/api/vendors/' + id, f), 'Vendor saved')}>Save</button></div></div>
    <div className="cd"><h2 data-sn="2">Documents</h2>{!v.docs.length && <p className="note cd-pad">No documents yet. Needed: {v.needed.map((k: string) => v.doc_kinds[k]).join(', ')}.</p>}<div className="tw"><table className="rp"><tbody>{v.docs.map((d: any) => <tr key={d.id}><td>{v.doc_kinds[d.kind]}<small>{d.file_name} · {d.source === 'vendor' ? 'sent by vendor' : 'added here'} {ddmmyyyy(d.uploaded_on)}{d.expires_on ? ' · valid until ' + ddmmyyyy(d.expires_on) : ''}</small></td>
      <td className="row-act"><a className="btn t" href={`/api/vendors/docs/${d.id}/file`} target="_blank" rel="noreferrer">View</a>{d.verified ? <span className="pill ok">Checked</span> : <button className="btn t" onClick={() => go(() => send('POST', `/api/vendors/docs/${d.id}/verify`, {}), 'Marked as checked')}>Mark Checked</button>}
        <button className="btn t" onClick={() => go(() => send('POST', `/api/vendors/docs/${d.id}/delete`, {}), 'Document removed')}>Remove</button></td></tr>)}</tbody></table></div>
      <div className="fg one"><label className="fld"><span>Add Document</span><select className="in" value={up.kind} onChange={e => setUp({ ...up, kind: e.target.value })}>{Object.entries(v.doc_kinds).map(([k, n]: any) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Valid Until</span><input className="in" type="date" value={up.expires_on} onChange={e => setUp({ ...up, expires_on: e.target.value })} /></label>
        <label className="fld"><span>File</span><input className="in" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => setUp({ ...up, file: e.target.files?.[0] || null })} /></label></div>
      <div className="foot"><span className="r"></span><button className="btn" onClick={upload}>Upload</button></div></div>
    <div className="cd"><h2 data-sn="3">Vendor's Own Page</h2><p className="note cd-pad">A private link (180 days) where this vendor sees your orders, the bills you booked, payments and dues, and sends invoices and documents. A new link replaces the old one.</p>
      {link && <div className="fg one"><label className="fld"><span>Copy and send</span><input className="in code" readOnly value={link} onFocus={e => e.target.select()} /></label></div>}
      <div className="foot"><span className="r"></span><button className="btn" onClick={makeLink}>Make Link</button></div></div>
  </div>;
}

function VendorBills({ toast, go }: Ctx) {
  const [st, setSt] = useState('new'); const { data, err, reload } = useLoad<any[]>('/api/vendors/uploads' + (st ? '?status=' + st : '')); const [msg, setMsg] = useState(''); const [rej, setRej] = useState<{ id: string; reason: string } | null>(null);
  const act = async (id: string, a: string, body: any = {}, done = 'Done') => { setMsg(''); try { const r = await send('POST', `/api/vendors/uploads/${id}/${a}`, body); toast(done); reload(); return r; } catch (e: any) { setMsg(e.message); } };
  // UX-27: a booked amount that differs from what the vendor sent is confirmed first.
  const markBooked = async (id: string) => { setMsg(''); try { await send('POST', `/api/vendors/uploads/${id}/booked`, {}); toast('Marked as booked'); reload(); }
    catch (e: any) { if (/anyway\?$/.test(e.message) && window.confirm(e.message)) await act(id, 'booked', { accept_difference: true }, 'Marked as booked, with the difference noted'); else setMsg(e.message); } };
  if (err) return <div className="cd empty">{err}</div>;
  return <div>
    <div className="path">Vendors › Vendor Master › <b>Bills from Vendors</b></div>
    <div className="ph"><div><h1>Bills from Vendors</h1><p>Invoices your suppliers sent through their own page. Open the file, have it read into a draft purchase bill (checked and posted in Scan Purchase Bills), or book it yourself in Purchase Bill with the supplier's bill number and mark it booked. Return a wrong invoice with the reason; the supplier sees it and can send a corrected copy.</p></div>
      <div className="tools rp-bar"><select className="in" aria-label="Status" value={st} onChange={e => setSt(e.target.value)}><option value="new">To check</option><option value="booked">Booked</option><option value="rejected">Returned</option><option value="">All</option></select></div></div>
    {msg && <ul className="errs"><li>{msg}</li></ul>}
    {rej && <div className="cd"><h2 data-sn="4">Return the Invoice</h2><div className="fg one"><label className="fld"><span>Reason (the vendor sees this)</span><input className="in" value={rej.reason} onChange={e => setRej({ ...rej, reason: e.target.value })} placeholder="GSTIN wrong, rate differs from the PO…" /></label></div>
      <div className="foot"><button className="btn" onClick={() => setRej(null)}>Close</button><span className="r"></span><button className="btn p" onClick={async () => { await act(rej.id, 'reject', { reason: rej.reason }, 'Invoice returned to the vendor'); setRej(null); }}>Return</button></div></div>}
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Vendor</th><th>Their invoice</th><th>Date</th><th className="num">₹</th><th>Against PO</th><th>Sent</th><th>Status</th><th></th></tr></thead><tbody>
      {data?.length ? data.map((u: any) => <tr key={u.id}><td><b>{u.vendor}</b>{u.note && <small>{u.note}</small>}</td><td className="code">{u.bill_no}</td><td>{ddmmyyyy(u.bill_date)}</td><td className="num">{f2(u.amount)}</td><td>{u.po_number || ''}</td><td>{u.sent_at}</td>
        <td><span className={'pill ' + UP[u.status][1]}>{u.status === 'new' ? 'To check' : u.status === 'booked' ? 'Booked ' + (u.voucher_no || '') : 'Returned'}</span>{u.reason && <small>{u.reason}</small>}{u.status === 'new' && u.booked_as && <small>Booked as {u.booked_as}: mark it booked</small>}{u.draft_id && u.status === 'new' && <small>Draft made: see Scan Purchase Bills</small>}</td>
        <td className="row-act"><a className="btn t" href={`/api/vendors/uploads/${u.id}/file`} target="_blank" rel="noreferrer">Open</a>
          {u.status === 'new' && <><button className="btn t" onClick={() => act(u.id, 'read', {}, 'Read into a draft bill: check it in Scan Purchase Bills').then(r => r && go('AIB1'))}>Read with AI</button>
            <button className="btn t" onClick={() => markBooked(u.id)}>Mark Booked</button><button className="btn t" onClick={() => setRej({ id: u.id, reason: '' })}>Return</button></>}
          {u.status !== 'new' && <button className="btn t" onClick={() => act(u.id, 'reopen', {}, 'Back to check')}>Reopen</button>}</td></tr>)
        : <tr><td colSpan={8} className="empty">{data ? 'Nothing here.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
  </div>;
}
