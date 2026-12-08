// CPT-08 Customer portal, the business side (Sales › Customer Portal): CPI1 Portal Inbox, CPU1 Portal Sign-ins, CPO1 Online
// Payments, CPQ1 Quote Answers and Reorders, CPD1 Disputes, CPF1 Form 16A from Customers, CPB1 Balance Confirmations,
// CPW1 Shared Documents, CPL1 Portal Activity, CPG1 Portal Settings. The customer's side is customerapp.tsx (#/customer).
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, amt } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { CPI1: 'Portal Inbox', CPU1: 'Portal Sign-ins', CPO1: 'Online Payments', CPQ1: 'Quote Answers and Reorders', CPD1: 'Disputes', CPF1: 'Form 16A from Customers', CPB1: 'Balance Confirmations', CPW1: 'Shared Documents', CPL1: 'Portal Activity', CPG1: 'Portal Settings' };
const ST: Record<string, [string, string]> = { active: ['Active', 'ok'], disabled: ['Disabled', 'mute'], created: ['Started', 'mute'], paid: ['Paid, receipt pending', 'warn'], failed: ['Failed', 'bad'], posted: ['Posted', 'ok'],
  accepted: ['Accepted', 'ok'], declined: ['Declined', 'bad'], changes: ['Changes asked', 'warn'], new: ['New', 'warn'], quoted: ['Quoted', 'ok'], withdrawn: ['Withdrawn', 'mute'],
  open: ['Open', 'warn'], answered: ['Answered', 'info'], resolved: ['Resolved', 'ok'], rejected: ['Rejected', 'bad'], booked: ['Booked', 'ok'], sent: ['Waiting', 'warn'], confirmed: ['Confirmed', 'ok'], disputed: ['Different', 'bad'] };
const Pill = ({ s }: { s: string }) => { const [n, k] = ST[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const WHAT: Record<string, string> = { sign_in: 'Signed in', invoice: 'Opened invoice', pdf: 'Downloaded PDF', statement: 'Viewed statement', statement_csv: 'Downloaded statement', pay_start: 'Started a payment', paid: 'Paid online', receipt_posted: 'Receipt posted',
  quote_accepted: 'Accepted quotation', quote_declined: 'Declined quotation', quote_changes: 'Asked changes to quotation', order_made: 'Order made from quotation', reorder: 'Asked to order again', form16a: 'Sent Form 16A', balance_confirmed: 'Confirmed balance',
  balance_disputed: 'Gave a different balance', upload: 'Uploaded a document', doc: 'Downloaded a document', dispute: 'Raised a dispute', dispute_reply: 'Wrote on a dispute', dispute_withdraw: 'Withdrew a dispute', ticket: 'Raised a ticket',
  subs_request: 'Asked a subscription change', rent_request: 'Asked a hire', user_add: 'Added a colleague', user_remove: 'Removed a colleague', password_set: 'Set password' };
const linkFor = (path: string) => `${location.origin}${location.pathname}${path}`;
const saveFile = (name: string, b64: string, mime: string) => { const bin = atob(b64); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u8], { type: mime })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
const asData = (f: File) => new Promise<string>((ok, bad) => { if (f.size > 5 * 1024 * 1024) { bad(new Error('The file is larger than 5 MB')); return; } const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(new Error('Could not read the file')); r.readAsDataURL(f); });

export function CportalScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'CPI1';
  return <div>
    <div className="path">Sales › Customer Portal › <b>{TABS[t]}</b></div>
    <div className="ph"><div><h1>{TABS[t]}</h1><p>Customers sign in at <span className="mono">{linkFor('#/customer')}</span> to see invoices and statement, pay online, answer quotations, send Form 16A, confirm balances, raise disputes and support tickets.</p></div></div>
    {t === 'CPI1' && <CpInbox {...c} />}{t === 'CPU1' && <CpLogins {...c} />}{t === 'CPO1' && <CpPayments {...c} />}{t === 'CPQ1' && <CpQuotes {...c} />}{t === 'CPD1' && <CpDisputes {...c} />}
    {t === 'CPF1' && <CpTds {...c} />}{t === 'CPB1' && <CpConfirm {...c} />}{t === 'CPW1' && <CpDocs {...c} />}{t === 'CPL1' && <CpActivity />}{t === 'CPG1' && <CpSettings {...c} />}
  </div>;
}

function CpInbox({ go }: Ctx) {
  const { data: d } = useLoad<any>('/api/cportal/inbox'); if (!d) return null;
  const rows: [number, string, string][] = [[d.quotes, 'quotation answers to act on (make the order or read the reason)', 'CPQ1'], [d.reorders, 'requests to order again', 'CPQ1'], [d.disputes, 'open disputes waiting for your reply', 'CPD1'],
    [d.tds, 'Form 16A to check and book', 'CPF1'], [d.confirmations, 'balances customers say are different', 'CPB1'], [d.payments_unposted, 'online payments whose receipt did not post', 'CPO1'], [d.uploads, 'documents customers uploaded', 'CPW1']];
  return <><section className="kp">{[['Customers Signed Up', d.logins], ['Active in 30 Days', d.active_30d], ['Paid Online in 30 Days', d.payments_30d], ['Waiting for You', rows.reduce((a, r) => a + r[0], 0)]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>
    <div className="cd"><h2 data-sn="1">Waiting for You</h2><div className="tw"><table className="rp"><tbody>{rows.filter(r => r[0] > 0).length ? rows.filter(r => r[0] > 0).map(([n, t, k], i) => <tr key={i} className="click" tabIndex={0} onClick={() => go(k)} onKeyDown={e => e.key === 'Enter' && go(k)}><td className="num"><b>{n}</b></td><td>{t}</td><td className="mono">{k}</td></tr>)
      : <tr><td className="empty">Nothing waiting.</td></tr>}</tbody></table></div></div></>;
}

function CpLogins({ toast }: Ctx) {
  const { data: led } = useLoad<any[]>('/api/ledgers'); const { data: rows, reload } = useLoad<any[]>('/api/cportal/logins');
  const [f, setF] = useState<any>(null); const [link, setLink] = useState(''); const [msg, setMsg] = useState('');
  const custs = (led ?? []).filter(l => l.group_name === 'Sundry Debtors');
  const add = async () => { setMsg(''); try { const r = await send('POST', '/api/cportal/logins', f); setLink(linkFor(r.invite_path)); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const act = async (id: string, a: string) => { try { const r = await send('POST', `/api/cportal/logins/${id}/${a}`, {}); if (r.invite_path) setLink(linkFor(r.invite_path)); reload(); } catch (e: any) { toast(e.message); } };
  return <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="2">Invite a Customer</h2>{f ? <><div className="fg">
      <label className="fld"><span>Customer</span><select className="in" autoFocus value={f.ledger_id} onChange={e => setF({ ...f, ledger_id: e.target.value })}><option value="">Choose…</option>{custs.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
      <label className="fld"><span>Person's Name</span><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label><label className="fld"><span>E-mail</span><input className="in" type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></label>
      <label className="fld"><span>Phone</span><input className="in" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></label>
      <label className="fld"><span>Customer Administrator</span><select className="in" value={f.is_admin ? '1' : ''} onChange={e => setF({ ...f, is_admin: !!e.target.value })}><option value="1">Yes, may add colleagues</option><option value="">No</option></select></label></div><Err msg={msg} />
      <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={add}>Make Invite Link</button></div></>
      : <div className="foot"><span className="r"></span><button className="btn p" onClick={() => { setMsg(''); setLink(''); setF({ ledger_id: '', name: '', email: '', phone: '', is_admin: true }); }}>New Invite</button></div>}
    {link && <div className="fg one"><label className="fld"><span>Invite link (shown once, works 7 days; send it on e-mail or WhatsApp)</span><input className="in" readOnly value={link} onFocus={e => e.target.select()} /></label></div>}</div></div>
    <div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Customer</th><th>Person</th><th>Last Sign-in</th><th>Status</th><th></th></tr></thead>
      <tbody>{rows?.length ? rows.map(r => <tr key={r.id}><td><b>{r.customer}</b></td><td>{r.name}{r.is_admin ? ' (admin)' : ''}<small>{r.email}</small></td><td>{r.last_login ?? (r.signed_up ? '' : r.invite_live ? 'invited' : 'invite expired')}</td><td><Pill s={r.status} /></td>
        <td className="row-act">{r.status === 'active' && !r.signed_up && <button className="btn t" onClick={() => act(r.id, 'invite')}>New Link</button>}<button className="btn t" onClick={() => act(r.id, r.status === 'active' ? 'disable' : 'enable')}>{r.status === 'active' ? 'Disable' : 'Enable'}</button></td></tr>)
        : <tr><td colSpan={5} className="empty">No customer sign-ins yet.</td></tr>}</tbody></table></div></div></div></div>;
}

function CpPayments({ toast }: Ctx) {
  const [st, setSt] = useState(''); const { data: rows, reload } = useLoad<any[]>('/api/cportal/payments' + (st ? '?status=' + st : ''));
  const post = async (id: string) => { try { const r = await send('POST', `/api/cportal/payments/${id}/post`, {}); toast('Receipt ' + r.receipt + ' posted'); reload(); } catch (e: any) { toast(e.message); } };
  return <div className="cd"><div className="tools rp-bar"><select className="in" aria-label="status" value={st} onChange={e => setSt(e.target.value)}><option value="">All</option><option value="posted">Posted</option><option value="paid">Paid, receipt pending</option><option value="failed">Failed</option><option value="created">Started</option></select></div>
    <div className="tw"><table className="rp"><thead><tr><th>Payment</th><th>Customer</th><th>Bills</th><th className="num">Amount</th><th className="num">Charges</th><th>Status</th><th>Receipt</th><th></th></tr></thead>
      <tbody>{rows?.length ? rows.map(p => <tr key={p.id}><td className="mono">{p.number}<small>{p.started}{p.gateway === 'test' ? ' · TEST' : ''}</small></td><td>{p.customer}</td><td className="wr">{(p.bills ?? []).map((b: any) => `${b.bill ?? 'Advance'} ${amt(b.amount)}`).join(', ')}</td><td className="num">{amt(p.amount)}</td><td className="num">{amt(p.fee)}</td>
        <td><Pill s={p.status} />{p.method ? <small>{p.method}{p.payment_id ? ' · ' + p.payment_id : ''}</small> : null}{p.error ? <small className="neg">{p.error}</small> : null}</td><td>{p.receipt ?? ''}</td>
        <td>{p.status === 'paid' && !p.voucher_id && <button className="btn t" onClick={() => post(p.id)}>Post Receipt</button>}</td></tr>) : <tr><td colSpan={8} className="empty">No online payments.</td></tr>}</tbody></table></div>
    <p className="note">A payment is posted as a receipt against the bills the customer chose, into the gateway's bank account, with the gateway's charges to an expense (Portal Settings).</p></div>;
}

function CpQuotes({ toast, go }: Ctx) {
  const { data: qs, reload } = useLoad<any[]>('/api/cportal/quotes'); const { data: rr, reload: reR } = useLoad<any[]>('/api/cportal/reorders');
  const run = async (url: string, body: any, ok: (r: any) => string) => { try { const r = await send('POST', url, body); toast(ok(r)); reload(); reR(); } catch (e: any) { toast(e.message); } };
  return <><div className="cd"><h2 data-sn="3">Answers on Quotations</h2><div className="tw"><table className="rp"><thead><tr><th>Quotation</th><th>Customer</th><th className="num">Total</th><th>Answer</th><th>By</th><th>Order</th><th></th></tr></thead>
    <tbody>{qs?.length ? qs.map(q => <tr key={q.doc_id}><td className="mono">{q.number}<small>{ddmmyyyy(q.date)}</small></td><td>{q.customer}</td><td className="num">{amt(q.total)}</td><td><Pill s={q.status} />{q.note ? <small>{q.note}</small> : null}{q.po_number ? <small>PO {q.po_number}</small> : null}</td>
      <td>{q.signed_name ?? q.person}<small>{q.at}</small></td><td>{q.order_no ?? ''}</td>
      <td className="row-act">{q.status === 'accepted' && !q.order_id && <button className="btn t" onClick={() => run(`/api/cportal/quotes/${q.doc_id}/order`, {}, r => `Sales order ${r.number} made`)}>Make Sales Order</button>}
        {q.status !== 'accepted' && !q.seen && <button className="btn t" onClick={() => run(`/api/cportal/quotes/${q.doc_id}/seen`, {}, () => 'Marked read')}>Mark Read</button>}
        {q.status === 'changes' && <button className="btn t" onClick={() => go('QT01')}>Revise</button>}</td></tr>) : <tr><td colSpan={7} className="empty">No answers yet.</td></tr>}</tbody></table></div></div>
    <div className="cd"><h2 data-sn="4">Requests to Order Again</h2><div className="tw"><table className="rp"><thead><tr><th>Request</th><th>Customer</th><th>Items</th><th>Status</th><th></th></tr></thead>
      <tbody>{rr?.length ? rr.map(r => <tr key={r.id}><td className="mono">{r.number}<small>{r.asked_at}{r.from_no ? ' · from ' + r.from_no : ''}</small></td><td>{r.customer}</td><td className="wr">{r.lines.map((l: any) => `${l.item} ${l.qty} ${l.uqc}`).join('; ')}{r.note ? <small>{r.note}</small> : null}</td>
        <td><Pill s={r.status} />{r.reply ? <small>{r.reply}</small> : null}</td><td className="row-act">{r.status === 'new' && <><button className="btn t" onClick={() => run(`/api/cportal/reorders/${r.id}/quote`, {}, x => `Quotation ${x.number} made at the last rates`)}>Send Quotation</button>
          <button className="btn t" onClick={() => { const why = prompt('Why decline?'); if (why) run(`/api/cportal/reorders/${r.id}/decline`, { reply: why }, () => 'Declined'); }}>Decline</button></>}</td></tr>) : <tr><td colSpan={5} className="empty">No requests.</td></tr>}</tbody></table></div></div></>;
}

function CpDisputes({ toast }: Ctx) {
  const [st, setSt] = useState('live'); const { data: rows, reload } = useLoad<any[]>('/api/cportal/disputes?status=' + st);
  const [sel, setSel] = useState<any>(null); const [text, setText] = useState(''); const [credit, setCredit] = useState(''); const { data: cns } = useLoad<any[]>(sel ? `/api/cportal/disputes/${sel.id}/credit-notes` : null); const [msg, setMsg] = useState('');
  const act = async (a: string, body: any) => { setMsg(''); try { await send('POST', `/api/cportal/disputes/${sel.id}/${a}`, body); toast(a === 'reply' ? 'Reply sent' : a === 'resolve' ? 'Resolved' : 'Rejected'); setSel(null); setText(''); setCredit(''); reload(); } catch (e: any) { setMsg(e.message); } };
  const live = sel && ['open', 'answered'].includes(sel.status);
  return <div className="ent"><div className="col view"><div className="cd"><div className="tools rp-bar"><select className="in" aria-label="status" value={st} onChange={e => setSt(e.target.value)}><option value="live">Open</option><option value="resolved">Resolved</option><option value="rejected">Rejected</option><option value="withdrawn">Withdrawn</option></select></div>
    <div className="tw"><table className="rp"><thead><tr><th>Dispute</th><th>Customer</th><th>Bill</th><th>About</th><th className="num">Amount</th><th>Status</th></tr></thead>
      <tbody>{rows?.length ? rows.map(d => <tr key={d.id} className="click" tabIndex={0} onClick={() => { setMsg(''); setSel(d); }} onKeyDown={e => e.key === 'Enter' && setSel(d)}><td className="mono">{d.number}<small>{d.updated}</small></td><td>{d.customer}</td><td>{d.bill_name}</td><td>{d.reason_name}</td><td className="num">{amt(d.amount)}</td><td><Pill s={d.status} /></td></tr>)
        : <tr><td colSpan={6} className="empty">No disputes here.</td></tr>}</tbody></table></div></div></div>
    {sel && <div className="col view"><div className="cd"><h2 data-sn="5">{sel.number} · {sel.customer} · {sel.bill_name}</h2><p className="note">{sel.reason_name}, {'₹' + amt(sel.amount)}. The bill is left out of reminders while this is open.</p>
      <div className="tw"><table className="rp"><tbody>{sel.messages.map((m: any, i: number) => <tr key={i}><td><b>{m.by === 'staff' ? `${m.name} (us)` : m.name}</b><small>{new Date(m.at).toLocaleString('en-IN')}</small></td><td className="wr">{m.text}</td></tr>)}</tbody></table></div>
      {live && <div className="fg"><label className="fld wide"><span>Reply, or How It Was Settled</span><textarea className="in" rows={3} autoFocus value={text} onChange={e => setText(e.target.value)} /></label>
        <label className="fld"><span>Settled by Credit Note</span><select className="in" value={credit} onChange={e => setCredit(e.target.value)}><option value="">None</option>{(cns ?? []).map(c => <option key={c.id} value={c.id}>{c.number} · {ddmmyyyy(c.date)} · {amt(c.total)}</option>)}</select></label></div>}<Err msg={msg} />
      <div className="foot">{live && <><button className="btn" onClick={() => act('reject', { outcome: text })}>Reject (Bill Stands)</button><button className="btn" onClick={() => act('resolve', { outcome: text, credit_id: credit || null })}>Resolve</button></>}<span className="r"></span>
        <button className="btn" onClick={() => setSel(null)}>Close</button>{live && <button className="btn p" onClick={() => act('reply', { text })}>Send Reply</button>}</div></div></div>}</div>;
}

function CpTds({ toast }: Ctx) {
  const { data: rows, reload } = useLoad<any[]>('/api/cportal/tds');
  const view = async (id: string) => { try { const r = await send('GET', `/api/cportal/tds/${id}/file`); saveFile(r.name, r.file, r.mime); } catch (e: any) { toast(e.message); } };
  const act = async (id: string, a: string, body: any) => { try { const r = await send('POST', `/api/cportal/tds/${id}/${a}`, body); toast(r.voucher ? `Journal ${r.voucher} booked` : 'Rejected'); reload(); } catch (e: any) { toast(e.message); } };
  return <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Sent</th><th>Customer</th><th>Year · Quarter</th><th>Certificate</th><th className="num">Paid</th><th className="num">TDS</th><th>On Bills</th><th>Status</th><th></th></tr></thead>
    <tbody>{rows?.length ? rows.map(t => <tr key={t.id}><td className="mono">{t.number}<small>{ddmmyyyy(t.sent_on)} {t.person ?? ''}</small></td><td>{t.customer}</td><td>{t.fy} {t.quarter}{t.section ? <small>sec {t.section}</small> : null}</td><td className="mono">{t.cert_no}<small>{t.tan ?? ''}</small></td>
      <td className="num">{amt(t.amount_paid)}</td><td className="num">{amt(t.tds)}</td><td className="wr">{(t.bills ?? []).map((b: any) => `${b.bill} ${amt(b.tds)}`).join(', ') || 'On account'}</td><td><Pill s={t.status} />{t.voucher ? <small>{t.voucher}</small> : t.reason ? <small>{t.reason}</small> : null}</td>
      <td className="row-act"><button className="btn t" onClick={() => view(t.id)}>View</button>{t.status === 'new' && <><button className="btn t" onClick={() => act(t.id, 'book', {})}>Book to TDS Receivable</button>
        <button className="btn t" onClick={() => { const why = prompt('Why reject? (for example, not in Form 26AS)'); if (why) act(t.id, 'reject', { reason: why }); }}>Reject</button></>}</td></tr>) : <tr><td colSpan={9} className="empty">No Form 16A received.</td></tr>}</tbody></table></div>
    <p className="note">Check each certificate against Form 26AS / AIS before booking. Booking posts Dr TDS Receivable, Cr the customer against the bills named (the rest on account).</p></div>;
}

function CpConfirm({ toast }: Ctx) {
  const { data: rows, reload } = useLoad<any[]>('/api/cportal/confirmations'); const [asOn, setAsOn] = useState(() => { const d = new Date(); const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-03-31`; });
  const ask = async () => { try { const r = await send('POST', '/api/cportal/confirmations', { as_on: asOn, all: true }); toast(`Asked ${r.sent} customer(s)`); reload(); } catch (e: any) { toast(e.message); } };
  return <><div className="cd"><h2 data-sn="6">Ask Customers to Confirm</h2><div className="fg"><label className="fld"><span>Balance as On</span><input className="in" type="date" value={asOn} onChange={e => setAsOn(e.target.value)} /></label></div>
    <div className="foot"><span className="note">Goes to every customer with a portal sign-in.</span><span className="r"></span><button className="btn p" onClick={ask}>Ask All</button></div></div>
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Customer</th><th>As On</th><th className="num">Our Books</th><th className="num">Their Books</th><th>Status</th><th></th></tr></thead>
      <tbody>{rows?.length ? rows.map(k => <tr key={k.id}><td>{k.customer}</td><td>{ddmmyyyy(k.as_on)}</td><td className="num">{amt(k.our_balance)}</td><td className="num">{k.their_balance != null ? amt(k.their_balance) : ''}</td><td><Pill s={k.status} />{k.note ? <small>{k.note}</small> : null}{k.answered_at ? <small>{k.person} {k.answered_at}</small> : null}</td>
        <td>{k.status === 'sent' && <button className="btn t" onClick={() => send('POST', `/api/cportal/confirmations/${k.id}/withdraw`, {}).then(reload, (e: any) => toast(e.message))}>Withdraw</button>}</td></tr>) : <tr><td colSpan={6} className="empty">None asked yet.</td></tr>}</tbody></table></div></div></>;
}

function CpDocs({ toast }: Ctx) {
  const { data: led } = useLoad<any[]>('/api/ledgers'); const { data: rows, reload } = useLoad<any[]>('/api/cportal/docs'); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const custs = (led ?? []).filter(l => l.group_name === 'Sundry Debtors');
  const add = async () => { setMsg(''); try { if (!f.file) throw new Error('Choose the file'); await send('POST', '/api/cportal/docs', { ledger_id: f.ledger_id || null, title: f.title, kind: f.kind, file: await asData(f.file), name: f.file.name }); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const view = async (id: string) => { try { const r = await send('GET', `/api/cportal/docs/${id}/file`); saveFile(r.name, r.file, r.mime); reload(); } catch (e: any) { toast(e.message); } };
  return <><div className="cd"><h2 data-sn="7">Share a Document</h2>{f ? <><div className="fg"><label className="fld"><span>Title</span><input className="in" autoFocus value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
      <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}><option value="price_list">Price list</option><option value="agreement">Agreement</option><option value="catalogue">Catalogue</option><option value="other">Other</option></select></label>
      <label className="fld"><span>With</span><select className="in" value={f.ledger_id} onChange={e => setF({ ...f, ledger_id: e.target.value })}><option value="">Every customer</option>{custs.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
      <label className="fld wide"><span>File (PDF or picture, up to 5 MB)</span><input className="in" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => setF({ ...f, file: e.target.files?.[0] ?? null })} /></label></div><Err msg={msg} />
      <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={add}>Share</button></div></>
    : <div className="foot"><span className="r"></span><button className="btn p" onClick={() => { setMsg(''); setF({ title: '', kind: 'price_list', ledger_id: '', file: null }); }}>Share a Document</button></div>}</div>
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Document</th><th>Customer</th><th>Direction</th><th>Added</th><th></th></tr></thead>
      <tbody>{rows?.length ? rows.map(d => <tr key={d.id}><td><b>{d.title}</b><small>{d.kind_name} · {d.file_name}</small></td><td>{d.customer ?? 'Every customer'}</td><td>{d.direction === 'to_customer' ? 'To customer' : <>From customer{!d.seen && <> <span className="pill warn">New</span></>}</>}</td><td>{ddmmyyyy(d.added_on)}<small>{d.by_name ?? ''}</small></td>
        <td className="row-act"><button className="btn t" onClick={() => view(d.id)}>View</button>{d.direction === 'to_customer' && <button className="btn t" onClick={() => send('DELETE', `/api/cportal/docs/${d.id}`).then(reload, (e: any) => toast(e.message))}>Remove</button>}</td></tr>)
        : <tr><td colSpan={5} className="empty">No documents.</td></tr>}</tbody></table></div></div></>;
}

function CpActivity() {
  const { data: rows } = useLoad<any[]>('/api/cportal/activity');
  return <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>When</th><th>Customer</th><th>Person</th><th>What</th><th>Reference</th></tr></thead>
    <tbody>{rows?.length ? rows.map(r => <tr key={r.id}><td>{r.at}</td><td>{r.customer ?? ''}</td><td>{r.person ?? ''}<small>{r.email ?? ''}</small></td><td>{WHAT[r.what] ?? r.what}</td><td className="mono">{r.ref ?? ''}</td></tr>) : <tr><td colSpan={5} className="empty">Nothing yet.</td></tr>}</tbody></table></div></div>;
}

function CpSettings({ toast }: Ctx) {
  const { data: s, reload } = useLoad<any>('/api/cportal/settings'); const { data: led } = useLoad<any[]>('/api/ledgers'); const [f, setF] = useState<any>(null);
  if (!s) return null; const v = f ?? s;
  const set = (k: string, x: any) => setF({ ...v, [k]: x });
  const save = async () => { try { await send('PUT', '/api/cportal/settings', { ...v, key_secret: v.key_secret_new || undefined, webhook_secret: v.webhook_secret_new || undefined }); toast('Saved'); setF(null); reload(); } catch (e: any) { toast(e.message); } };
  const banks = (led ?? []).filter(l => ['Bank Accounts', 'Bank OD A/c', 'Cash-in-Hand'].includes(l.group_name)); const exps = (led ?? []).filter(l => ['Indirect Expenses', 'Direct Expenses'].includes(l.group_name));
  const yes = (k: string, label: string) => <label className="fld"><span>{label}</span><select className="in" value={v[k] ? '1' : ''} onChange={e => set(k, !!e.target.value)}><option value="1">Yes</option><option value="">No</option></select></label>;
  return <div className="cd"><h2 data-sn="8">What Customers See</h2><div className="fg">{yes('portal_on', 'Portal Open')}{yes('pay_on', 'Pay Online')}{yes('show_quotes', 'Quotations')}{yes('show_orders', 'Sales Orders')}{yes('allow_disputes', 'Disputes')}{yes('allow_tds', 'Form 16A Upload')}
      <label className="fld wide"><span>Welcome Note on the Home Page</span><input className="in" value={v.welcome ?? ''} onChange={e => set('welcome', e.target.value)} /></label></div>
    <h2 data-sn="9">Payment Gateway</h2><div className="fg"><label className="fld"><span>Gateway</span><select className="in" value={v.gateway} onChange={e => set('gateway', e.target.value)}><option value="test">Test (no money moves)</option><option value="razorpay">Razorpay</option></select></label>
      {v.gateway === 'razorpay' && <><label className="fld"><span>Key Id</span><input className="in" value={v.key_id ?? ''} onChange={e => set('key_id', e.target.value)} /></label>
        <label className="fld"><span>Key Secret {s.has_secret ? '(kept; type to change)' : ''}</span><input className="in" type="password" value={v.key_secret_new ?? ''} onChange={e => set('key_secret_new', e.target.value)} /></label>
        <label className="fld"><span>Webhook Secret {s.has_webhook_secret ? '(kept; type to change)' : ''}</span><input className="in" type="password" value={v.webhook_secret_new ?? ''} onChange={e => set('webhook_secret_new', e.target.value)} /></label></>}
      <label className="fld"><span>Money Lands In</span><select className="in" value={v.clearing_ledger ?? ''} onChange={e => set('clearing_ledger', e.target.value || null)}><option value="">Payment Gateway Account (made when needed)</option>{banks.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
      <label className="fld"><span>Gateway Charges To</span><select className="in" value={v.fee_ledger ?? ''} onChange={e => set('fee_ledger', e.target.value || null)}><option value="">Payment Gateway Charges (made when needed)</option>{exps.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
      <label className="fld"><span>Test Charges %</span><input className="in num" value={v.fee_pct} onChange={e => set('fee_pct', e.target.value)} /></label><label className="fld"><span>Smallest Payment ₹</span><input className="in num" value={v.min_pay} onChange={e => set('min_pay', e.target.value)} /></label></div>
    <p className="note">Webhook URL for the gateway: <span className="mono">{location.origin}{s.hook_path}</span> (events payment.captured and payment.failed). Customers sign in at <span className="mono">{linkFor('#/customer')}</span>.</p>
    <div className="foot"><span className="r"></span>{f && <button className="btn" onClick={() => setF(null)}>Undo</button>}<button className="btn p" onClick={save}>Save Settings</button></div></div>;
}
