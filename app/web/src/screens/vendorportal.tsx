// VPT-01..04 Vendor portal.
// Buyer side (Vendors › Vendor Portal): VPL1 Portal Logins, VPO1 Order Acceptance, ASN1 Dispatch Notices, VQ01 Vendor Queries,
// VCR1 Change Requests, BCF1 Balance Confirmations.
// Supplier side: VendorApp at #/vendor (own sign-in) and VendorInvite at #/vendor-invite/<token> (set the password).
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { VPL1: 'Portal Logins', VPO1: 'Order Acceptance', ASN1: 'Dispatch Notices', VQ01: 'Vendor Queries', VCR1: 'Change Requests', BCF1: 'Balance Confirmations' };
const STATE: Record<string, [string, string]> = { active: ['Active', 'ok'], disabled: ['Disabled', 'mute'], accepted: ['Accepted', 'ok'], declined: ['Declined', 'bad'], sent: ['On the way', 'warn'], awaiting: ['Waiting for reply', 'warn'], received: ['Received', 'ok'],
  cancelled: ['Cancelled', 'mute'], open: ['Open', 'warn'], answered: ['Answered', 'ok'], closed: ['Closed', 'mute'], pending: ['Waiting', 'warn'], approved: ['Approved', 'ok'], rejected: ['Rejected', 'bad'],
  confirmed: ['Confirmed', 'ok'], disputed: ['Disputed', 'bad'], paid: ['Paid', 'ok'], part_paid: ['Part paid', 'warn'], due: ['Due', 'mute'], overdue: ['Overdue', 'bad'], booked: ['Booked', 'ok'], new: ['With us', 'warn'], submitted: ['With us', 'warn'] };
const KIND: Record<string, string> = { bank: 'Bank account', contact: 'Contact and address', msme: 'MSME registration' };
const ABOUT: Record<string, string> = { payment: 'Payment', bill: 'Bill', order: 'Order', tds: 'TDS', other: 'Other' };
const today = () => new Date().toLocaleDateString('en-CA');
const rs = (n: number | null | undefined) => '₹' + (amt(n ?? 0) || '0');
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ s }: { s: string }) => { const [n, k] = STATE[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;
const linkFor = (path: string) => `${location.origin}${location.pathname}${path}`;
const Thread = ({ m }: { m: any[] }) => <div className="tw"><table className="rp"><tbody>{m.map((x, i) => <tr key={i}><td><b>{x.by === 'vendor' ? x.name : `${x.name} (buyer)`}</b><small>{x.at}</small></td><td className="wr">{x.text}</td></tr>)}</tbody></table></div>;

export function VendorPortalScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'VPL1';
  return <div>
    <div className="path">Vendors › Vendor Portal › <b>{TABS[t]}</b></div>
    {t === 'VPL1' && <Logins {...c} />}{t === 'VPO1' && <Acks {...c} />}{t === 'ASN1' && <Asns {...c} />}{t === 'VQ01' && <Queries {...c} />}{t === 'VCR1' && <Changes {...c} />}{t === 'BCF1' && <Confirms {...c} />}
  </div>;
}
function Summary() {
  const { data: s } = useLoad<any>('/api/vendor-portal/summary'); if (!s) return null;
  return <section className="kp">{[['Suppliers Signed Up', `${s.suppliers} · ${s.logins} users`], ['Orders Not Accepted', s.po_unacked], ['Goods on the Way', s.asn_open], ['Queries / Changes', `${s.queries_open} · ${s.changes_pending}`]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>;
}
const Head = ({ title, text, tools }: { title: string; text: string; tools?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div>{tools ? <div className="tools rp-bar">{tools}</div> : null}</div>;

// ---------- VPL1 ----------
function Logins({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/vendor-logins'); const { data: ledgers } = useLoad<any[]>('/api/ledgers');
  const [f, setF] = useState<any>(null); const [link, setLink] = useState<any>(null); const [msg, setMsg] = useState('');
  const sups = (ledgers ?? []).filter(l => l.group_code === 'sc' || ['supplier', 'both'].includes(l.party_type));
  const run = async (fn: () => Promise<any>, m: (r: any) => string, after?: (r: any) => void) => { setMsg(''); try { const r = await fn(); toast(m(r)); after?.(r); reload(); } catch (e: any) { setMsg(e.message); } };
  return <>
    <Head title="Portal Logins" text="Give a supplier's staff their own sign-in to the vendor portal. They get a one-time link to set a password (valid 7 days), then sign in at the vendor portal page with their e-mail. The first person is the supplier's administrator and can add colleagues. A supplier sees only its own orders, bills and payments."
      tools={<><button className="btn" onClick={() => window.open(linkFor('#/vendor'), '_blank')}>Open Vendor Sign-in</button><button className="btn p" onClick={() => { setMsg(''); setLink(null); setF({ ledger_id: '', name: '', email: '', is_admin: true }); }}>Invite Supplier</button></>} />
    <Tabs t="VPL1" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Supplier</th><th>Person</th><th>Signed Up</th><th>Last Sign-in</th><th>Status</th><th></th></tr></thead>
      <tbody>{list?.length ? list.map(x => <tr key={x.id}><td>{x.supplier}</td><td>{x.name}{x.is_admin ? ' (admin)' : ''}<small>{x.email}</small></td><td>{x.signed_up ? 'Yes' : x.invite_live ? 'Invited' : <small className="neg-t">link expired</small>}</td><td>{x.last_login ?? ''}</td><td><Pill s={x.status} /></td>
        <td>{x.status === 'active' && !x.signed_up && <button className="btn" onClick={() => run(() => send('POST', `/api/vendor-logins/${x.id}/invite`), () => 'New link made', r => setLink({ ...r, who: x.name }))}>New Link</button>}
          <button className="btn" onClick={() => run(() => send('POST', `/api/vendor-logins/${x.id}/${x.status === 'active' ? 'disable' : 'enable'}`), () => x.status === 'active' ? 'Login disabled' : 'Login enabled')}>{x.status === 'active' ? 'Disable' : 'Enable'}</button></td></tr>)
        : <tr><td colSpan={6} className="empty">{list ? 'No supplier logins yet. Start with Invite Supplier.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {link && !f && <div className="col view"><div className="cd"><h2 data-sn="1">Send This Link to {link.who}</h2><p className="note">One-time link to set a password, valid for 7 days. Send it by mail or WhatsApp.</p>
        <div className="tw"><table className="rp"><tbody><tr><td className="mono"><small>{linkFor(link.invite_path)}</small></td><td><button className="btn" onClick={() => navigator.clipboard?.writeText(linkFor(link.invite_path)).then(() => toast('Link copied'), () => toast('Copy the link by hand'))}>Copy Link</button></td></tr></tbody></table></div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setLink(null)}>Close</button></div></div></div>}
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">Invite Supplier</h2><div className="fg">
        <label className="fld wide"><span>Supplier</span><select className="in" autoFocus value={f.ledger_id} onChange={e => setF({ ...f, ledger_id: e.target.value })}><option value="">Choose…</option>{sups.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label className="fld"><span>Person's Name</span><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>E-mail</span><input className="in" type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></label>
        <label className="fld chkl"><input type="checkbox" checked={f.is_admin} onChange={e => setF({ ...f, is_admin: e.target.checked })} /> <span>Can add their colleagues</span></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/vendor-logins', f), () => 'Login made: send the link', r => { setLink({ ...r, who: f.name }); setF(null); })}>Invite</button></div></div></div>}
    </div></>;
}

// ---------- VPO1 ----------
function Acks({ go }: Ctx) {
  const { data: list } = useLoad<any[]>('/api/vendor-acks');
  const exp = () => list && csv('Order Acceptance', [['PO', 'Date', 'Supplier', 'Value', 'On portal', 'Answer', 'Promised by', 'Note'], ...list.map(x => [x.number, x.date, x.supplier, x.total, x.on_portal ? 'Yes' : 'No', x.ack ?? 'Not yet', x.promised_on ?? '', x.note ?? ''])]);
  return <>
    <Head title="Order Acceptance" text="Open purchase orders and whether the supplier has accepted them on the portal, with the date they promise to deliver by, or declined them with a reason." tools={<button className="btn" onClick={exp} disabled={!list}>Export</button>} />
    <Tabs t="VPO1" go={go} /><Summary />
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Order</th><th>Supplier</th><th className="num">Value</th><th>Answer</th><th>Deliver By</th><th>Note</th></tr></thead>
      <tbody>{list?.length ? list.map(x => <tr key={x.id}><td className="mono">{x.number}<small>{ddmmyyyy(x.date)}</small></td><td>{x.supplier}{!x.on_portal ? <small>not on the portal</small> : null}</td><td className="num">{amt(x.total)}</td>
        <td>{x.ack ? <Pill s={x.ack} /> : x.on_portal ? <span className="pill warn">Not yet</span> : ''}</td><td>{ddmmyyyy(x.promised_on)}</td><td className="wr">{x.note ?? ''}</td></tr>)
        : <tr><td colSpan={6} className="empty">{list ? 'No open purchase orders.' : 'Loading…'}</td></tr>}</tbody></table></div></div></>;
}

// ---------- ASN1 ----------
function Asns({ go, toast }: Ctx) {
  const [status, setStatus] = useState('sent'); const { data: list, reload } = useLoad<any[]>('/api/vendor-asns' + (status ? '?status=' + status : '')); const { data: gds } = useLoad<any[]>('/api/godowns');
  const [sel, setSel] = useState<any>(null); const [x, setX] = useState<any>({}); const [msg, setMsg] = useState('');
  const receive = async () => { setMsg(''); try { const r = await send('POST', `/api/vendor-asns/${sel.id}/receive`, x); toast(`${r.grn} made`); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  return <>
    <Head title="Dispatch Notices" text="What suppliers have sent against purchase orders: invoice, vehicle, LR and e-way bill, and quantities. When the goods arrive, receive the notice: a goods receipt is made against the order with the quantities you actually got." tools={<select className="in" aria-label="status" value={status} onChange={e => setStatus(e.target.value)}><option value="">All</option>{['sent', 'received', 'cancelled'].map(s => <option key={s} value={s}>{STATE[s][0]}</option>)}</select>} />
    <Tabs t="ASN1" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Notice</th><th>Supplier</th><th>Order</th><th>Sent / Expected</th><th>Invoice · Vehicle</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(a => <tr key={a.id} className="click" onClick={() => { setMsg(''); setSel(a); setX({ date: today(), godown_id: '', qty: Object.fromEntries(a.lines.map((l: any) => [l.line_no, String(l.qty)])) }); }}>
        <td className="mono">{a.number}</td><td>{a.supplier}</td><td className="mono">{a.po}</td><td>{ddmmyyyy(a.ship_date)}{a.expected_on ? <small>expected {ddmmyyyy(a.expected_on)}</small> : null}</td>
        <td>{a.invoice_no ?? ''}<small>{[a.vehicle_no, a.lr_no && 'LR ' + a.lr_no, a.eway_bill && 'EWB ' + a.eway_bill].filter(Boolean).join(' · ')}</small></td><td><Pill s={a.status} />{a.grn ? <small>{a.grn}</small> : null}</td></tr>)
        : <tr><td colSpan={6} className="empty">{list ? 'No dispatch notices here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.number} · {sel.supplier}</h2>
        <p className="note">Against {sel.po}{sel.transporter ? `, by ${sel.transporter}` : ''}.{sel.note ? ` ${sel.note}` : ''}</p>
        <div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Sent</th><th className="num">Received</th></tr></thead><tbody>{sel.lines.map((l: any) => <tr key={l.line_no}><td>{l.item}</td><td className="num">{l.qty} {l.uqc}</td>
          <td>{sel.status === 'sent' ? <input className="in num" aria-label={'received ' + l.item} value={x.qty?.[l.line_no] ?? ''} onChange={e => setX({ ...x, qty: { ...x.qty, [l.line_no]: e.target.value } })} /> : ''}</td></tr>)}</tbody></table></div>
        {sel.status === 'sent' && <div className="fg"><label className="fld"><span>Received On</span><DateInput className="in" value={x.date} onChange={e => setX({ ...x, date: e.target.value })} /></label>
          <label className="fld"><span>Godown</span><select className="in" value={x.godown_id} onChange={e => setX({ ...x, godown_id: e.target.value })}><option value="">As on the order</option>{(gds ?? []).map((g: any) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label></div>}
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>{sel.status === 'sent' && <button className="btn p" onClick={receive}>Receive Goods</button>}</div></div></div>}
    </div></>;
}

// ---------- VQ01 ----------
function Queries({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/vendor-queries'); const [sel, setSel] = useState<any>(null); const [text, setText] = useState(''); const [msg, setMsg] = useState('');
  const reply = async (close: boolean) => { setMsg(''); try { await send('POST', `/api/vendor-queries/${sel.id}/reply`, { text, close }); toast(close ? 'Query closed' : 'Answer sent'); setSel(null); setText(''); reload(); } catch (e: any) { setMsg(e.message); } };
  return <>
    <Head title="Vendor Queries" text="Questions suppliers raise on the portal about payments, bills, orders or TDS. Answer here: the supplier sees the answer when they sign in." />
    <Tabs t="VQ01" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Query</th><th>Supplier</th><th>About</th><th>Subject</th><th>Last Message</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(q => <tr key={q.id} className="click" onClick={() => { setMsg(''); setText(''); setSel(q); }}><td className="mono">{q.number}<small>{ddmmyyyy(q.raised_on)}</small></td><td>{q.supplier}</td><td>{ABOUT[q.about]}{q.ref ? <small>{q.ref}</small> : null}</td><td className="wr">{q.subject}</td><td>{q.updated}</td><td><Pill s={q.status} /></td></tr>)
        : <tr><td colSpan={6} className="empty">{list ? 'No queries from suppliers.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.number} · {sel.subject}</h2><Thread m={sel.messages} />
        {sel.status !== 'closed' && <div className="fg"><label className="fld wide"><span>Answer</span><textarea className="in" rows={4} autoFocus value={text} onChange={e => setText(e.target.value)} /></label></div>}<Err msg={msg} />
        <div className="foot">{sel.status !== 'closed' && <button className="btn" onClick={() => reply(true)}>Close Query</button>}<span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {sel.status !== 'closed' && <button className="btn p" onClick={() => reply(false)}>Send Answer</button>}</div></div></div>}
    </div></>;
}

// ---------- VCR1 ----------
function Changes({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/vendor-changes'); const [sel, setSel] = useState<any>(null); const [why, setWhy] = useState(''); const [msg, setMsg] = useState('');
  const act = async (a: string) => { setMsg(''); try { await send('POST', `/api/vendor-changes/${sel.id}/${a}`, { reason: why }); toast(a === 'approve' ? 'Change made in the supplier ledger' : 'Request rejected'); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const show = (k: any) => k.kind === 'bank' ? `A/c ${k.data.acno}, IFSC ${k.data.ifsc}, ${k.data.holder}${k.data.bank ? ', ' + k.data.bank : ''}` : k.kind === 'msme' ? (k.data.msme_type ? `${k.data.msme_type}, ${k.data.udyam_no}` : 'Not registered') : Object.entries(k.data).filter(([, v]) => v).map(([f, v]) => `${f}: ${v}`).join(', ');
  return <>
    <Head title="Change Requests" text="Bank account, contact and MSME changes a supplier asks for on the portal. Nothing changes in the books until approved here. Check a new bank account against the cancelled cheque before approving: only the owner or accountant can approve it." />
    <Tabs t="VCR1" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Supplier</th><th>Change</th><th>New Details</th><th>Asked</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(k => <tr key={k.id} className="click" onClick={() => { setMsg(''); setWhy(''); setSel(k); }}><td>{k.supplier}</td><td>{KIND[k.kind]}</td><td className="wr">{show(k)}</td><td>{ddmmyyyy(k.asked_on)}<small>{k.asked_by}</small></td><td><Pill s={k.status} />{k.reason ? <small>{k.reason}</small> : null}</td></tr>)
        : <tr><td colSpan={5} className="empty">{list ? 'No change requests.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{KIND[sel.kind]} · {sel.supplier}</h2><p className="note">New: {show(sel)}.{sel.before ? ` Before: ${JSON.stringify(sel.before)}` : ''}</p>
        {sel.doc_id && <p><a className="btn" href={`/api/vendor-changes/${sel.id}/doc`} target="_blank" rel="noreferrer">View Cancelled Cheque</a></p>}
        {sel.status === 'pending' && <div className="fg"><label className="fld wide"><span>Reason (to reject)</span><input className="in" value={why} onChange={e => setWhy(e.target.value)} /></label></div>}<Err msg={msg} />
        <div className="foot">{sel.status === 'pending' && <button className="btn" onClick={() => act('reject')}>Reject</button>}<span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {sel.status === 'pending' && <button className="btn p" onClick={() => act('approve')}>Approve</button>}</div></div></div>}
    </div></>;
}

// ---------- BCF1 ----------
function Confirms({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/vendor-confirmations'); const [asOn, setAsOn] = useState(today()); const [msg, setMsg] = useState('');
  const ask = async () => { setMsg(''); try { const r = await send('POST', '/api/vendor-confirmations', { as_on: asOn }); toast(`Asked ${r.asked} suppliers`); reload(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => list && csv('Balance Confirmations', [['Supplier', 'As on', 'Our books', 'Their books', 'Difference', 'Status', 'Note'], ...list.map(k => [k.supplier, k.as_on, k.our_balance, k.their_balance ?? '', k.their_balance != null ? k.their_balance - k.our_balance : '', k.status, k.note ?? ''])]);
  return <>
    <Head title="Balance Confirmations" text="Ask every supplier on the portal to confirm what you owe them as on a date (year-end, or for the auditor). They confirm, or give their figure and what makes the difference."
      tools={<><DateInput className="in" aria-label="as on" value={asOn} onChange={e => setAsOn(e.target.value)} /><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={ask}>Ask Suppliers</button></>} />
    <Tabs t="BCF1" go={go} /><Summary /><Err msg={msg} />
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Supplier</th><th>As On</th><th className="num">Our Books</th><th className="num">Their Books</th><th className="num">Difference</th><th>Status</th><th>Note</th></tr></thead>
      <tbody>{list?.length ? list.map(k => <tr key={k.id}><td>{k.supplier}{!k.on_portal ? <small>not on the portal</small> : null}</td><td>{ddmmyyyy(k.as_on)}</td><td className="num">{amt(k.our_balance) || '0.00'}</td><td className="num">{k.their_balance != null ? amt(k.their_balance) || '0.00' : ''}</td>
        <td className={'num' + (k.status === 'disputed' ? ' neg-t' : '')}>{k.their_balance != null ? amt(k.their_balance - k.our_balance) : ''}</td><td><Pill s={k.status === 'sent' ? 'awaiting' : k.status} /><small>{ddmmyyyy(k.responded_on)}</small></td><td className="wr">{k.note ?? ''}</td></tr>)
        : <tr><td colSpan={7} className="empty">{list ? 'None asked yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></>;
}

// ================= supplier side =================
const vget = async (url: string) => { const r = await fetch(url); const j = await r.json().catch(() => ({})); if (!r.ok) { const e: any = new Error(j.error || 'Could not open'); e.status = r.status; throw e; } return j; };
const vpost = async (url: string, body: any, method = 'POST') => { const r = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) }); const j = await r.json().catch(() => ({})); if (!r.ok) { const e: any = new Error(j.error || 'Could not send'); e.status = r.status; throw e; } return j; };
const asData = (f: File) => new Promise<string>((ok, bad) => { if (f.size > 5 * 1024 * 1024) { bad(new Error('The file is larger than 5 MB')); return; } const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(new Error('Could not read the file')); r.readAsDataURL(f); });

export function VendorInvite({ token }: { token: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [msg, setMsg] = useState(''); const [done, setDone] = useState(false);
  useEffect(() => { vget('/api/vp/invite/' + token).then(setD, e => setErr(e.message)); }, [token]);
  const save = async () => { setMsg(''); if (pw !== pw2) { setMsg('The two passwords are not the same'); return; } try { await vpost('/api/vp/invite/' + token, { password: pw }); setDone(true); } catch (e: any) { setMsg(e.message); } };
  if (err) return <div className="pt-wrap"><div className="cd empty">{err}</div></div>;
  if (!d) return null;
  return <div className="pt-wrap"><div className="pt-head"><div><span>Vendor portal of {d.company}</span><h1>{d.supplier}</h1><p>Welcome, {d.name}. Set your password to sign in with {d.email}.</p></div></div>
    {done ? <div className="cd"><p className="note ok">Your password is set.</p><div className="foot"><span className="r"></span><a className="btn p" href="#/vendor">Sign In</a></div></div>
      : <div className="cd"><h2 data-sn="1">Set Your Password</h2><div className="fg"><label className="fld"><span>Password (10 or more, letters and numbers)</span><input className="in" type="password" autoFocus value={pw} onChange={e => setPw(e.target.value)} /></label>
        <label className="fld"><span>Type It Again</span><input className="in" type="password" value={pw2} onChange={e => setPw2(e.target.value)} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn p" onClick={save}>Set Password</button></div></div>}</div>;
}

const VTABS: Record<string, string> = { home: 'Home', orders: 'Orders', invoices: 'Raise Invoice', tenders: 'Tenders', auctions: 'Auctions', early: 'Get Paid Early', perf: 'My Performance', bills: 'Bills', payments: 'Payments', statement: 'Statement', queries: 'Queries', docs: 'Documents', details: 'My Details' };
export function VendorApp() {
  const [me, setMe] = useState<any>(undefined); const [tab, setTab] = useState('home');
  const check = () => vget('/api/vp/me').then(setMe, () => setMe(null));
  useEffect(() => { check(); }, []);
  if (me === undefined) return null;
  if (!me) return <VendorLogin onDone={check} />;
  const out = () => vpost('/api/vp/logout', {}).then(() => setMe(null));
  return <div className="pt-wrap">
    <div className="pt-head"><div><span>Vendor portal of {me.company}</span><h1>{me.supplier}</h1><p>Signed in as {me.name} ({me.email})</p></div><div className="tools"><button className="btn" onClick={out}>Sign Out</button></div></div>
    <div className="cd"><div className="tabs">{Object.entries(VTABS).map(([k, n]) => <button key={k} className={k === tab ? 'on' : ''} onClick={() => setTab(k)}>{n}</button>)}</div></div>
    {tab === 'home' && <VHome go={setTab} />}{tab === 'orders' && <VOrders />}{tab === 'invoices' && <VInvoices />}{tab === 'tenders' && <VTenders />}{tab === 'auctions' && <VAuctions />}{tab === 'early' && <VEarly />}{tab === 'perf' && <VPerf />}{tab === 'bills' && <VBills />}{tab === 'payments' && <VPayments />}{tab === 'statement' && <VStatement />}{tab === 'queries' && <VQueries />}{tab === 'docs' && <VDocs />}{tab === 'details' && <VDetails me={me} />}
  </div>;
}
function VendorLogin({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ email: '', password: '', company_id: '' }); const [choose, setChoose] = useState<any[] | null>(null); const [msg, setMsg] = useState('');
  const go = async (body: any) => { setMsg(''); try { const r = await vpost('/api/vp/login', body); if (r.choose) { setChoose(r.choose); return; } onDone(); } catch (e: any) { setMsg(e.message); } };
  return <div className="pt-wrap"><div className="pt-head"><div><span>Numera</span><h1>Vendor Portal</h1><p>For suppliers: orders, dispatch, bills and payments.</p></div></div>
    <div className="cd"><h2 data-sn="1">Sign In</h2>{choose ? <><p className="note">You supply more than one company. Choose one:</p>{choose.map(c => <p key={c.company_id}><button className="btn" onClick={() => go({ ...f, company_id: c.company_id })}>{c.company} (as {c.supplier})</button></p>)}</>
      : <form onSubmit={e => { e.preventDefault(); go(f); }}><div className="fg"><label className="fld"><span>E-mail</span><input className="in" type="email" autoFocus value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></label>
        <label className="fld"><span>Password</span><input className="in" type="password" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn p" type="submit">Sign In</button></div></form>}</div></div>;
}
const useV = <T,>(url: string) => { const [d, setD] = useState<T | null>(null); const [n, setN] = useState(0); useEffect(() => { vget(url).then(setD, () => setD(null)); }, [url, n]); return { d, reload: () => setN(n + 1) }; };
function VHome({ go }: { go: (t: string) => void }) {
  const { d } = useV<any>('/api/vp/home'); const { d: ann, reload } = useV<any[]>('/api/vp/announcements'); if (!d) return null;
  const read = (a: any) => { if (!a.read) vpost(`/api/vp/announcements/${a.id}/read`, {}).then(reload, () => undefined); };
  return <>{ann?.length ? <div className="cd"><h2 data-sn="33">Announcements</h2><div className="tw"><table className="rp"><tbody>{ann.map((a: any) => <tr key={a.id} className="click" tabIndex={0} onClick={() => read(a)} onKeyDown={e => e.key === 'Enter' && read(a)}>
      <td className="wr"><b>{a.title}</b>{a.read ? null : <> <span className="pill warn">New</span></>}<small>{a.body}</small></td><td>{ddmmyyyy(a.from_on)}</td></tr>)}</tbody></table></div><p className="note">Click a notice to mark it read.</p></div> : null}<section className="kp">{[['We Owe You', rs(d.owed)], ['Overdue', rs(d.overdue)], ['Next Due', d.next_due ? `${rs(d.next_due.pending)} on ${ddmmyyyy(d.next_due.due_on)}` : 'Nothing'], ['Orders to Accept · Ship', `${d.to_accept} · ${d.to_ship}`]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>
    <div className="cd"><h2 data-sn="2">To Do</h2><div className="tw"><table className="rp"><tbody>
      {d.to_accept > 0 && <tr className="click" onClick={() => go('orders')}><td>{d.to_accept} order(s) to accept or decline</td></tr>}
      {d.to_ship > 0 && <tr className="click" onClick={() => go('orders')}><td>{d.to_ship} order(s) with goods still to send: tell us when you dispatch</td></tr>}
      {d.answered > 0 && <tr className="click" onClick={() => go('queries')}><td>{d.answered} query(ies) answered</td></tr>}
      {d.confirmations > 0 && <tr className="click" onClick={() => go('statement')}><td>Please confirm your balance with us</td></tr>}
      {!d.to_accept && !d.to_ship && !d.answered && !d.confirmations && <tr><td className="empty">Nothing waiting for you.</td></tr>}</tbody></table></div>
      {d.msme === 'micro' || d.msme === 'small' ? <p className="note">As a {d.msme} enterprise you are paid within the agreed days, at most 45 days from the bill.</p> : null}</div></>;
}
function VOrders() {
  const { d, reload } = useV<any>('/api/vp/orders'); const [ack, setAck] = useState<any>(null); const [ship, setShip] = useState<any>(null); const [msg, setMsg] = useState(''); const [done, setDone] = useState('');
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); try { const r = await fn(); setDone(m(r)); setAck(null); setShip(null); reload(); } catch (e: any) { setMsg(e.message); } };
  if (!d) return null;
  return <>{done && <div className="cd note ok">{done}</div>}
    {ack && <div className="cd"><h2 data-sn="3">Order {ack.number}</h2><div className="fg"><label className="fld"><span>Answer</span><select className="in" value={ack.status} onChange={e => setAck({ ...ack, status: e.target.value })}><option value="accepted">I accept</option><option value="declined">I cannot supply</option></select></label>
      {ack.status === 'accepted' && <label className="fld"><span>I Will Deliver By</span><input className="in" type="date" value={ack.promised_on} onChange={e => setAck({ ...ack, promised_on: e.target.value })} /></label>}
      <label className="fld wide"><span>Note</span><input className="in" value={ack.note} onChange={e => setAck({ ...ack, note: e.target.value })} /></label></div><Err msg={msg} />
      <div className="foot"><span className="r"></span><button className="btn" onClick={() => setAck(null)}>Close</button><button className="btn p" onClick={() => run(() => vpost(`/api/vp/orders/${ack.id}/ack`, ack), () => `Your answer on ${ack.number} has reached us`)}>Send</button></div></div>}
    {ship && <div className="cd"><h2 data-sn="4">Dispatch Against {ship.number}</h2><div className="fg">
      {[['ship_date', 'Dispatched On', 'date'], ['expected_on', 'Should Reach By', 'date'], ['invoice_no', 'Your Invoice No'], ['vehicle_no', 'Vehicle No'], ['transporter', 'Transporter'], ['lr_no', 'LR / Docket No'], ['eway_bill', 'E-way Bill No']].map(([k, n, t]) =>
        <label key={k} className="fld"><span>{n}</span><input className="in" type={t || 'text'} value={ship[k]} onChange={e => setShip({ ...ship, [k]: e.target.value })} /></label>)}</div>
      <div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Still to Send</th><th className="num">Sent Now</th></tr></thead><tbody>{ship.lines.filter((l: any) => l.to_ship > 0).map((l: any) => <tr key={l.line_no}><td>{l.item}</td><td className="num">{l.to_ship} {l.uqc}</td>
        <td><input className="in num" aria-label={'sent ' + l.item} value={ship.q[l.line_no] ?? ''} onChange={e => setShip({ ...ship, q: { ...ship.q, [l.line_no]: e.target.value } })} /></td></tr>)}</tbody></table></div><Err msg={msg} />
      <div className="foot"><span className="r"></span><button className="btn" onClick={() => setShip(null)}>Close</button><button className="btn p" onClick={() => run(() => vpost('/api/vp/asn', { ...ship, po_id: ship.id, lines: Object.entries(ship.q).map(([line_no, qty]) => ({ line_no: +line_no, qty })) }), r => `Dispatch notice ${r.number} sent`)}>Send Dispatch Notice</button></div></div>}
    <div className="cd"><h2 data-sn="5">Purchase Orders</h2><div className="tw"><table className="rp"><thead><tr><th>Order</th><th>Items</th><th className="num">Value</th><th>Your Answer</th><th></th></tr></thead>
      <tbody>{d.orders.length ? d.orders.map((o: any) => <tr key={o.id}><td className="mono">{o.number}<small>{ddmmyyyy(o.date)}{o.due_date ? ', needed by ' + ddmmyyyy(o.due_date) : ''}</small></td>
        <td className="wr">{o.lines.map((l: any) => `${l.item}: ${l.qty} ${l.uqc} (received ${l.received}${l.in_transit ? `, on the way ${l.in_transit}` : ''})`).join('; ')}</td><td className="num">{amt(o.total)}</td>
        <td>{o.ack ? <><Pill s={o.ack} />{o.promised_on ? <small>by {ddmmyyyy(o.promised_on)}</small> : null}</> : o.status === 'open' ? <span className="pill warn">Please answer</span> : <span className="pill mute">{o.status}</span>}</td>
        <td>{o.status === 'open' && <button className="btn" onClick={() => { setMsg(''); setDone(''); setShip(null); setAck({ id: o.id, number: o.number, status: 'accepted', promised_on: o.promised_on ?? '', note: o.ack_note ?? '' }); }}>{o.ack ? 'Change' : 'Answer'}</button>}
          {o.can_ship && <button className="btn" onClick={() => { setMsg(''); setDone(''); setAck(null); setShip({ ...o, ship_date: today(), expected_on: '', invoice_no: '', vehicle_no: '', transporter: '', lr_no: '', eway_bill: '', q: {} }); }}>Dispatch</button>}</td></tr>)
        : <tr><td colSpan={5} className="empty">No orders in the last year.</td></tr>}</tbody></table></div></div>
    {d.asns.length ? <div className="cd"><h2 data-sn="6">Dispatch Notices</h2><div className="tw"><table className="rp"><tbody>{d.asns.map((a: any) => <tr key={a.id}><td className="mono">{a.number}</td><td>{a.po}</td><td>{ddmmyyyy(a.ship_date)}</td><td>{a.lines.map((l: any) => `${l.item} ${l.qty}`).join(', ')}</td>
      <td><Pill s={a.status} />{a.grn ? <small>{a.grn}</small> : null}</td><td>{a.status === 'sent' && <button className="btn" onClick={() => run(() => vpost(`/api/vp/asn/${a.id}/cancel`, {}), () => `${a.number} cancelled`)}>Cancel</button>}</td></tr>)}</tbody></table></div></div> : null}</>;
}
// VMS-03: bill an open purchase order (PO flip) or send the e-invoice JSON / signed QR from the IRP.
function VInvoices() {
  const { d: pos, reload } = useV<any[]>('/api/vp/invoiceable'); const { d: sent, reload: re2 } = useV<any[]>('/api/vp/invoices');
  const [f, setF] = useState<any>(null); const [file, setFile] = useState<File | null>(null); const [msg, setMsg] = useState(''); const [done, setDone] = useState<any>(null);
  const po = f && pos?.find(p => p.id === f.po_id);
  const lineAmt = (l: any) => { const q = +(f?.qty[l.line_no] || 0); const t = q * l.rate * (1 - l.discount_pct / 100); return t * (1 + l.gst_rate / 100); };
  const total = po ? po.lines.reduce((a: number, l: any) => a + lineAmt(l), 0) : 0;
  const readJson = async (x: File | null) => { if (!x) return; setF({ ...f, einvoice: await x.text() }); };
  const save = async () => { setMsg(''); try {
    const body: any = { invoice_no: f.invoice_no, invoice_date: f.invoice_date, einvoice: f.einvoice?.trim() || undefined };
    if (f.po_id) { body.po_id = f.po_id; body.lines = Object.entries(f.qty).filter(([, q]) => +(q as any) > 0).map(([n, q]) => ({ line_no: +n, qty: +(q as any) })); }
    if (file) { body.file = await asData(file); body.name = file.name; }
    const r = await vpost('/api/vp/invoices', body); setDone(r); setF(null); setFile(null); reload(); re2(); } catch (e: any) { setMsg(e.message); } };
  if (!pos || !sent) return null;
  return <>{done && <div className="cd note ok">Invoice reached us as {done.number}, total {rs(done.total)}.{done.checks.some((x: any) => !x.ok) ? ' We will look at: ' + done.checks.filter((x: any) => !x.ok).map((x: any) => x.text).join('; ') : ''}</div>}
    <div className="cd"><h2 data-sn="20">Orders You Can Bill</h2><p className="note">Choose a purchase order to raise your invoice from it: lines, rates and GST come from the order, so it matches our books. Or send the e-invoice (JSON from the IRP, or the signed QR text) with or without an order.</p>
      <div className="tw"><table className="rp"><thead><tr><th>Order</th><th>Lines Left</th><th></th></tr></thead><tbody>{pos.length ? pos.map(p => <tr key={p.id}><td>{p.number}<small>{ddmmyyyy(p.date)}</small></td><td className="wr">{p.lines.map((l: any) => `${l.item}: ${l.left} ${l.uqc}`).join('; ')}</td>
        <td><button className="btn p" onClick={() => { setMsg(''); setDone(null); setF({ po_id: p.id, invoice_no: '', invoice_date: today(), einvoice: '', qty: Object.fromEntries(p.lines.map((l: any) => [l.line_no, String(l.left)])) }); }}>Bill This Order</button></td></tr>)
        : <tr><td colSpan={3} className="empty">No open order left to bill.</td></tr>}</tbody></table></div>
      <div className="foot"><span className="r"></span><button className="btn" onClick={() => { setMsg(''); setDone(null); setF({ po_id: '', invoice_no: '', invoice_date: '', einvoice: '', qty: {} }); }}>Send an E-invoice</button></div></div>
    {f && <div className="cd"><h2 data-sn="21">{po ? `Invoice on ${po.number}` : 'Send an E-invoice'}</h2>
      <div className="fg"><label className="fld"><span>Your Invoice No</span><input className="in" maxLength={16} value={f.invoice_no} placeholder={po ? '' : 'read from the e-invoice'} onChange={e => setF({ ...f, invoice_no: e.target.value })} /></label>
        <label className="fld"><span>Invoice Date</span><input className="in" type="date" value={f.invoice_date} onChange={e => setF({ ...f, invoice_date: e.target.value })} /></label>
        <label className="fld"><span>E-invoice JSON File</span><input className="in" type="file" accept=".json,application/json" onChange={e => readJson(e.target.files?.[0] ?? null)} /></label>
        <label className="fld"><span>Invoice PDF or Photo</span><input className="in" type="file" accept="application/pdf,image/*" onChange={e => setFile(e.target.files?.[0] ?? null)} /></label>
        <label className="fld wide"><span>Or Paste the E-invoice JSON or Signed QR Text</span><textarea className="in" rows={3} value={f.einvoice} onChange={e => setF({ ...f, einvoice: e.target.value })} /></label></div>
      {po && <div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Left</th><th className="num">Billing Now</th><th className="num">Rate</th><th className="num">GST %</th><th className="num">Amount with GST</th></tr></thead>
        <tbody>{po.lines.map((l: any) => <tr key={l.line_no}><td>{l.description}<small>{l.hsn}</small></td><td className="num">{l.left} {l.uqc}</td><td className="num"><input className="in num" inputMode="decimal" aria-label={'qty ' + l.item} value={f.qty[l.line_no] ?? ''} onChange={e => setF({ ...f, qty: { ...f.qty, [l.line_no]: e.target.value } })} /></td>
          <td className="num">{amt(l.rate)}</td><td className="num">{l.gst_rate}</td><td className="num">{amt(Math.round(lineAmt(l) * 100) / 100)}</td></tr>)}
          <tr><td colSpan={5}><b>Invoice Total</b></td><td className="num"><b>{rs(Math.round(total * 100) / 100)}</b></td></tr></tbody></table></div>}
      <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Send Invoice</button></div></div>}
    <div className="cd"><h2 data-sn="22">Invoices Raised Here</h2><div className="tw"><table className="rp"><thead><tr><th>Invoice</th><th>Order</th><th className="num">Total</th><th>Status</th></tr></thead>
      <tbody>{sent.length ? sent.map((u: any) => <tr key={u.number}><td>{u.invoice_no}<small>{ddmmyyyy(u.invoice_date)} · our ref {u.number}{u.einvoice ? ' · e-invoice' : ''}</small></td><td>{u.po ?? ''}</td><td className="num">{amt(u.total)}</td>
        <td><Pill s={u.status} />{u.bill ? <small>bill {u.bill}</small> : null}{u.reason ? <small className="neg-t">{u.reason}</small> : null}</td></tr>)
        : <tr><td colSpan={4} className="empty">None yet.</td></tr>}</tbody></table></div></div></>;
}
// VMS-05: tenders this supplier is invited to: details, questions, corrigenda, sealed bid (technical answers, prices, EMD), result.
const TSTAGE: Record<string, string> = { bidding: 'Taking bids', closed: 'Bids closed', to_open: 'Bids closed', tech_open: 'Being evaluated', opened: 'Being evaluated', awarded: 'Decided', cancelled: 'Cancelled' };
const TRES: Record<string, [string, string]> = { awarded: ['Awarded to you', 'ok'], not_awarded: ['Not awarded', 'mute'], disqualified: ['Not qualified', 'bad'], cancelled: ['Cancelled', 'mute'] };
function VTenders() {
  const { d: list, reload } = useV<any[]>('/api/vp/tenders'); const [t, setT] = useState<any>(null); const [f, setF] = useState<any>(null); const [file, setFile] = useState<File | null>(null);
  const [q, setQ] = useState(''); const [msg, setMsg] = useState(''); const [done, setDone] = useState('');
  const open = async (id: string) => { setMsg(''); setDone(''); try { const x = await vget(`/api/vp/tenders/${id}`); setT(x); const b = x.bid;
    setF({ answers: x.criteria.map((_: any, i: number) => b.tech?.answers?.[i] ?? ''), note: b.tech?.note ?? '', rates: x.lines.map((_: any, i: number) => String(b.commercial?.lines?.[i]?.rate ?? '')), lead: x.lines.map((_: any, i: number) => String(b.commercial?.lines?.[i]?.lead_days ?? '')),
      freight: String(b.commercial?.freight ?? ''), payment_days: String(b.commercial?.payment_days ?? ''), valid_until: b.commercial?.valid_until ?? '', cnote: b.commercial?.note ?? '', emd_ref: b.emd_ref ?? '' }); } catch (e: any) { setMsg(e.message); } };
  const doit = async (fn: () => Promise<any>, text: (r: any) => string) => { setMsg(''); try { const r = await fn(); setDone(text(r)); reload(); await open(t.id); } catch (e: any) { setMsg(e.message); } };
  const submit = () => doit(async () => vpost(`/api/vp/tenders/${t.id}/bid`, { tech: { answers: f.answers, note: f.note }, emd_ref: f.emd_ref,
    commercial: { lines: t.lines.map((_: any, i: number) => ({ rate: f.rates[i], lead_days: f.lead[i] })), freight: f.freight, payment_days: f.payment_days, valid_until: f.valid_until, note: f.cnote },
    ...(file ? { file: await asData(file), name: file.name } : {}) }), r => `Bid sealed at ${r.submitted_at}. Receipt: ${r.bid_hash}`);
  if (!list) return null;
  const bidding = t?.stage === 'bidding';
  return <>
    <div className="cd"><h2 data-sn="23">Tenders for You</h2><div className="tw"><table className="rp"><thead><tr><th>Tender</th><th>Bids Close</th><th>Your Bid</th><th>Status</th></tr></thead>
      <tbody>{list.length ? list.map(x => <tr key={x.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(x.id)} onClick={() => open(x.id)}><td>{x.title}<small>{x.number}</small></td><td>{x.bid_due}</td>
        <td>{x.bid_status === 'submitted' ? <span className="pill ok">Sent {x.submitted_at}</span> : <span className="pill mute">{x.bid_status === 'invited' ? 'Not sent' : x.bid_status === 'declined' ? 'Declined' : 'Withdrawn'}</span>}</td>
        <td>{x.result ? <span className={'pill ' + TRES[x.result][1]}>{TRES[x.result][0]}</span> : TSTAGE[x.stage] ?? x.stage}</td></tr>)
        : <tr><td colSpan={4} className="empty">No tender for you just now.</td></tr>}</tbody></table></div></div>
    {done && <div className="cd note ok wr">{done}</div>}
    {t && f && <div className="cd"><h2 data-sn="24">{t.number}: {t.title}</h2>
      <p className="note">{t.kind === 'single' ? 'Single envelope (price only)' : 'Two-envelope: your technical answers are read first; your prices are opened only if you qualify'} · bids close {t.bid_due}{t.emd_amount ? ` · EMD ₹${amt(t.emd_amount)}${t.bid.emd_status === 'exempt' ? ' (you are exempt as a micro or small enterprise)' : ''}` : ''}</p>
      {t.scope ? <p className="note wr">{t.scope}</p> : null}{t.terms ? <p className="note wr">Terms: {t.terms}</p> : null}
      {t.notices.map((n: any, i: number) => <p key={i} className="note warn wr">Corrigendum {n.at}: {n.text}{n.new_due ? ` (bids now close ${n.new_due})` : ''}</p>)}
      {t.result ? <p className="note"><span className={'pill ' + TRES[t.result][1]}>{TRES[t.result][0]}</span>{t.bid.tech_note ? ` ${t.bid.tech_note}` : ''}</p> : null}
      {t.bid.bid_hash ? <p className="note wr">Your bid was sealed {t.bid.submitted_at}. Receipt {t.bid.bid_hash}</p> : null}
      {t.criteria.length ? <div className="fg">{t.criteria.map((c: string, i: number) => <label key={i} className="fld wide"><span>{c}</span><input className="in" disabled={!bidding} value={f.answers[i]} onChange={e => setF({ ...f, answers: f.answers.map((a: string, j: number) => j === i ? e.target.value : a) })} /></label>)}
        <label className="fld wide"><span>Technical Documents (PDF, up to 5 MB)</span><input className="in" type="file" disabled={!bidding} accept="application/pdf,image/*" onChange={e => setFile(e.target.files?.[0] ?? null)} /></label></div> : null}
      <div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Your Rate ₹</th><th className="num">Delivery Days</th></tr></thead>
        <tbody>{t.lines.map((l: any, i: number) => <tr key={i}><td>{l.item}<small>{l.spec ?? ''}</small></td><td className="num">{l.qty} {l.uqc}</td>
          <td><input className="in num" aria-label={'rate ' + l.item} inputMode="decimal" disabled={!bidding} value={f.rates[i]} onChange={e => setF({ ...f, rates: f.rates.map((x: string, j: number) => j === i ? e.target.value : x) })} /></td>
          <td><input className="in num" aria-label={'days ' + l.item} inputMode="numeric" disabled={!bidding} value={f.lead[i]} onChange={e => setF({ ...f, lead: f.lead.map((x: string, j: number) => j === i ? e.target.value : x) })} /></td></tr>)}</tbody></table></div>
      <div className="fg"><label className="fld"><span>Freight ₹</span><input className="in num" inputMode="decimal" disabled={!bidding} value={f.freight} onChange={e => setF({ ...f, freight: e.target.value })} /></label>
        <label className="fld"><span>Credit Days</span><input className="in num" inputMode="numeric" disabled={!bidding} value={f.payment_days} onChange={e => setF({ ...f, payment_days: e.target.value })} /></label>
        <label className="fld"><span>Price Valid Till</span><input className="in" type="date" disabled={!bidding} value={f.valid_until} onChange={e => setF({ ...f, valid_until: e.target.value })} /></label>
        {t.bid.emd_status === 'due' || t.bid.emd_ref ? <label className="fld"><span>EMD UTR / DD No</span><input className="in" disabled={!bidding} value={f.emd_ref} onChange={e => setF({ ...f, emd_ref: e.target.value })} /></label> : null}
        <label className="fld wide"><span>Note</span><input className="in" disabled={!bidding} value={f.cnote} onChange={e => setF({ ...f, cnote: e.target.value })} /></label></div><Err msg={msg} />
      {bidding && <div className="foot"><span className="r"></span>{t.bid.status === 'submitted' ? <button className="btn" onClick={() => doit(() => vpost(`/api/vp/tenders/${t.id}/withdraw`, {}), () => 'Bid withdrawn')}>Withdraw Bid</button>
        : <button className="btn" onClick={() => doit(() => vpost(`/api/vp/tenders/${t.id}/decline`, {}), () => 'You have declined this tender')}>Decline</button>}<button className="btn p" onClick={submit}>{t.bid.status === 'submitted' ? 'Replace Bid' : 'Seal and Send Bid'}</button></div>}
      <h2 data-sn="25">Questions</h2>{t.queries.length ? <div className="tw"><table className="rp"><tbody>{t.queries.map((x: any) => <tr key={x.id}><td className="wr">{x.question}{x.mine ? <small>your question</small> : null}</td><td className="wr">{x.answer ?? <small>not answered yet</small>}</td></tr>)}</tbody></table></div> : <p className="note">Answers to any bidder's question show here for all.</p>}
      {bidding && <><div className="fg"><label className="fld wide"><span>Ask a Question</span><input className="in" value={q} onChange={e => setQ(e.target.value)} /></label></div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => doit(async () => { await vpost(`/api/vp/tenders/${t.id}/query`, { question: q }); setQ(''); }, () => 'Question sent')}>Send Question</button></div></>}
    </div>}</>;
}
// VMS-06: live reverse auctions: countdown, own rank, next allowed total, bid by rates.
const AST: Record<string, string> = { scheduled: 'Starts soon', live: 'Live', ended: 'Ended', awarded: 'Decided', cancelled: 'Cancelled' };
const clk = (s: number) => `${Math.floor(s / 3600) ? Math.floor(s / 3600) + 'h ' : ''}${Math.floor(s % 3600 / 60)}m ${String(s % 60).padStart(2, '0')}s`;
function VAuctions() {
  const { d: list } = useV<any[]>('/api/vp/auctions'); const [a, setA] = useState<any>(null); const [rates, setRates] = useState<string[]>([]); const [msg, setMsg] = useState(''); const [done, setDone] = useState('');
  const load = async (id: string, fill = false) => { try { const x = await vget(`/api/vp/auctions/${id}`); setA(x); if (fill) setRates(x.lines.map((_: any, i: number) => String(x.my_rates?.[i] ?? ''))); } catch (e: any) { setMsg(e.message); } };
  useEffect(() => { if (!a || !['live', 'scheduled'].includes(a.stage)) return; const k = setInterval(() => load(a.id), 3000); return () => clearInterval(k); }, [a?.id, a?.stage]);
  const total = a ? a.lines.reduce((s: number, l: any, i: number) => s + l.qty * (+rates[i] || 0), 0) : 0;
  const bid = async () => { setMsg(''); setDone(''); try { const r = await vpost(`/api/vp/auctions/${a.id}/bid`, { rates }); setA(r); setDone(`Bid of ₹${amt(r.total)} taken: you are L${r.my_rank}${r.extended_to ? `. The end moved to ${r.extended_to}` : ''}`); } catch (e: any) { setMsg(e.message); } };
  if (!list) return null;
  return <>
    <div className="cd"><h2 data-sn="26">Auctions for You</h2><div className="tw"><table className="rp"><thead><tr><th>Auction</th><th>Window</th><th>Status</th></tr></thead>
      <tbody>{list.length ? list.map(x => <tr key={x.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && load(x.id, true)} onClick={() => { setDone(''); setMsg(''); load(x.id, true); }}><td>{x.title}<small>{x.number}</small></td><td>{x.start_at}<small>to {x.end_at}</small></td>
        <td>{x.result ? <span className={'pill ' + (x.result === 'awarded' ? 'ok' : 'mute')}>{x.result === 'awarded' ? 'Awarded to you' : 'Not awarded'}</span> : AST[x.stage] ?? x.stage}</td></tr>)
        : <tr><td colSpan={3} className="empty">No auction for you just now.</td></tr>}</tbody></table></div></div>
    {a && <div className="cd"><h2 data-sn="27">{a.number}: {a.title}</h2>
      <section className="kp">{[['Status', a.stage === 'live' ? `Live: ${clk(a.seconds_left)} left` : a.stage === 'scheduled' ? `Starts in ${clk(a.seconds_to_start)}` : AST[a.stage] ?? a.stage], ['Your Rank', a.my_rank ? `L${a.my_rank} of ${a.bidders}` : 'No bid yet'],
        ['Your Last Bid ₹', a.my_total ? amt(a.my_total) : '-'], ['Next Bid at Most ₹', amt(a.next_max)], ...(a.show_l1 ? [['Lowest Bid ₹', a.l1 ? amt(a.l1) : '-']] : [])].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>
      {a.result ? <p className="note"><span className={'pill ' + (a.result === 'awarded' ? 'ok' : 'mute')}>{a.result === 'awarded' ? 'Awarded to you: the purchase order follows' : a.result === 'cancelled' ? 'Cancelled' : 'Not awarded'}</span></p> : null}
      <p className="note">Ceiling ₹{amt(a.ceiling)}. Each new bid must be at least {a.dec_type === 'pct' ? `${a.dec_value}%` : `₹${amt(a.dec_value)}`} below your own last bid.{a.extend_mins ? ` A bid in the last ${a.extend_mins} minutes moves the end ${a.extend_mins} minutes on.` : ''}</p>
      <div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Your Rate ₹</th><th className="num">Amount ₹</th></tr></thead>
        <tbody>{a.lines.map((l: any, i: number) => <tr key={i}><td>{l.item}</td><td className="num">{l.qty} {l.uqc}</td><td><input className="in num" aria-label={'rate ' + l.item} inputMode="decimal" disabled={a.stage !== 'live'} value={rates[i] ?? ''} onChange={e => setRates(rates.map((x, j) => j === i ? e.target.value : x))} onKeyDown={e => e.key === 'Enter' && bid()} /></td>
          <td className="num">{amt(Math.round(l.qty * (+rates[i] || 0) * 100) / 100)}</td></tr>)}
          <tr><td colSpan={3}><b>Lot Total</b></td><td className={'num' + (total > a.next_max + 0.004 ? ' neg-t' : '')}><b>₹{amt(Math.round(total * 100) / 100)}</b></td></tr></tbody></table></div>
      {done && <p className="note ok">{done}</p>}<Err msg={msg} />
      {a.stage === 'live' && <div className="foot"><span className="r"></span><button className="btn p" onClick={bid}>Place Bid</button></div>}
      {a.my_bids.length ? <div className="tw"><table className="rp"><tbody>{a.my_bids.map((b: any, i: number) => <tr key={i}><td>{b.at}</td><td className="num">₹{amt(b.total)}</td></tr>)}</tbody></table></div> : null}
    </div>}</>;
}
// VMS-08: ask to be paid a bill early for a discount.
const ERS: Record<string, [string, string]> = { requested: ['Asked', 'warn'], paid: ['Paid early', 'ok'], declined: ['Declined', 'bad'], cancelled: ['Withdrawn', 'mute'] };
function VEarly() {
  const [on, setOn] = useState(today()); const { d, reload } = useV<any>(`/api/vp/early-pay?pay_on=${on}`); const [msg, setMsg] = useState(''); const [done, setDone] = useState('');
  const ask = async (b: any) => { setMsg(''); setDone(''); try { await vpost('/api/vp/early-pay', { bill_name: b.bill_name, pay_on: on }); setDone(`Asked: bill ${b.bill_name}, ₹${amt(b.net)} on ${ddmmyyyy(on)} (discount ₹${amt(b.discount)})`); reload(); } catch (e: any) { setMsg(e.message); } };
  const cancel = async (r: any) => { try { await vpost(`/api/vp/early-pay/${r.id}/cancel`, {}); reload(); } catch (e: any) { setMsg(e.message); } };
  if (!d) return null;
  return <>
    <div className="cd"><h2 data-sn="29">Get Paid Early</h2>{!d.active ? <p className="note">Early payment is not offered just now.</p> : <>
      <p className="note">Bills due at least {d.min_days} days later can be paid early. The discount is {d.apr}% a year for the days gained: for example ₹1,00,000 paid 30 days early costs ₹{amt(Math.round(100000 * d.apr / 100 * 30 / 365 * 100) / 100)}.</p>
      <div className="fg"><label className="fld"><span>Pay Me On</span><input className="in" type="date" min={today()} value={on} onChange={e => setOn(e.target.value || today())} /></label></div>
      <div className="tw"><table className="rp"><thead><tr><th>Bill</th><th>Due</th><th className="num">Bill ₹</th><th className="num">Days Early</th><th className="num">Discount ₹</th><th className="num">You Get ₹</th><th></th></tr></thead>
        <tbody>{d.offers.length ? d.offers.map((b: any) => <tr key={b.bill_name}><td>{b.bill_name}<small>{ddmmyyyy(b.bill_date)}</small></td><td>{ddmmyyyy(b.due_date)}</td><td className="num">{amt(b.amount)}</td><td className="num">{b.days}</td><td className="num">{amt(b.discount)}</td><td className="num">{amt(b.net)}</td>
          <td><button className="btn p" onClick={() => ask(b)}>Ask</button></td></tr>) : <tr><td colSpan={7} className="empty">No bill can be paid early just now.</td></tr>}</tbody></table></div></>}
      {done && <p className="note ok">{done}</p>}<Err msg={msg} /></div>
    {d.requests.length ? <div className="cd"><h2 data-sn="30">Your Requests</h2><div className="tw"><table className="rp"><tbody>{d.requests.map((r: any) => <tr key={r.id}><td>{r.bill_name}<small>asked {ddmmyyyy(r.asked_on)}</small></td><td>{ddmmyyyy(r.pay_on)}</td><td className="num">₹{amt(r.amount - r.discount)}<small>discount ₹{amt(r.discount)}</small></td>
      <td><span className={'pill ' + ERS[r.status][1]}>{ERS[r.status][0]}</span>{r.reason ? <small>{r.reason}</small> : null}</td><td>{r.status === 'requested' ? <button className="btn" onClick={() => cancel(r)}>Withdraw</button> : null}</td></tr>)}</tbody></table></div></div> : null}
  </>;
}
const SCS: Record<string, [string, string]> = { open: ['Your answer needed', 'warn'], responded: ['Answered, being checked', 'ok'], closed: ['Closed', 'mute'] };
function VPerf() {
  const { d, reload } = useV<any>('/api/vp/performance'); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [done, setDone] = useState('');
  const answer = async () => { setMsg(''); try { await vpost(`/api/vp/scars/${f.id}/respond`, f); setDone(`Your answer on ${f.number} has reached us`); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  if (!d) return null; const s = d.score; const p = (v: number | null) => v == null ? 'No data' : v + '%';
  return <>
    <div className="cd"><h2 data-sn="31">My Performance</h2><p className="note">Your score for {ddmmyyyy(d.from)} to {ddmmyyyy(d.to)}, worked out from our purchase orders, goods receipts, inspections and bills. Grade A is 85 and above.</p>
      {s ? <section className="kp">{[['Grade', s.grade ?? '—'], ['Score', s.score ?? '—'], ['On Time', p(s.on_time)], ['In Full', p(s.in_full)], ['Quality', p(s.quality)], ['Price as Agreed', p(s.price)], ['Tenders Answered', p(s.response)]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>
        : <p className="empty">Nothing to score yet.</p>}</div>
    {done && <div className="cd note ok">{done}</div>}
    <div className="cd"><h2 data-sn="32">Corrective Action Requests</h2><div className="tw"><table className="rp"><thead><tr><th>Request</th><th>Problem</th><th>Your Answer</th><th>Status</th><th></th></tr></thead>
      <tbody>{d.scars.length ? d.scars.map((r: any) => <tr key={r.id}><td>{r.number}<small>{ddmmyyyy(r.raised_on)}{r.ref ? ` · ${r.ref}` : ''}</small></td><td className="wr">{r.title}<small>{r.issue}</small>{r.status === 'open' && r.rounds ? <small className="neg-t">Sent back: {r.close_note}</small> : null}</td>
        <td className="wr">{r.root_cause ? <>{r.root_cause}<small>{r.action}</small></> : ''}</td><td><span className={'pill ' + SCS[r.status][1]}>{SCS[r.status][0]}</span>{r.status === 'open' ? <small>by {ddmmyyyy(r.due_on)}</small> : null}</td>
        <td>{r.status === 'open' && <button className="btn p" onClick={() => { setMsg(''); setDone(''); setF({ id: r.id, number: r.number, root_cause: r.root_cause ?? '', action: r.action ?? '', action_by: r.action_by ?? today() }); }}>Answer</button>}</td></tr>)
        : <tr><td colSpan={5} className="empty">No request from us.</td></tr>}</tbody></table></div>
      {f && <><div className="fg"><label className="fld wide"><span>Root Cause</span><textarea className="in" rows={3} value={f.root_cause} onChange={e => setF({ ...f, root_cause: e.target.value })} autoFocus /></label>
        <label className="fld wide"><span>Corrective Action</span><textarea className="in" rows={3} value={f.action} onChange={e => setF({ ...f, action: e.target.value })} /></label>
        <label className="fld"><span>Done By</span><input className="in" type="date" value={f.action_by} onChange={e => setF({ ...f, action_by: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={answer}>Send Answer</button></div></>}</div>
    {d.debit_notes.length ? <div className="cd"><h2 data-sn="34">Debit Notes</h2><div className="tw"><table className="rp"><tbody>{d.debit_notes.map((n: any) => <tr key={n.number}><td>{n.number}<small>{ddmmyyyy(n.date)}{n.ref_no ? ` · ${n.ref_no}` : ''}</small></td><td className="wr">{n.narration ?? ''}</td><td className="num">₹{amt(n.amount)}</td></tr>)}</tbody></table></div></div> : null}
  </>;
}
function VBills() {
  const { d, reload } = useV<any>('/api/vp/bills'); const [f, setF] = useState<any>(null); const [file, setFile] = useState<File | null>(null); const [msg, setMsg] = useState(''); const [done, setDone] = useState('');
  const save = async () => { setMsg(''); if (!file) { setMsg('Attach your invoice (PDF or photo)'); return; } try { await vpost('/api/vp/bills', { ...f, file: await asData(file), name: file.name }); setDone(`Invoice ${f.bill_no} has reached us`); setF(null); setFile(null); reload(); } catch (e: any) { setMsg(e.message); } };
  if (!d) return null;
  return <>{done && <div className="cd note ok">{done}</div>}
    <div className="cd"><div className="foot"><span className="r"></span><button className="btn p" onClick={() => { setMsg(''); setDone(''); setF({ bill_no: '', bill_date: today(), amount: '', note: '' }); }}>Send an Invoice</button></div></div>
    {f && <div className="cd"><h2 data-sn="7">Send an Invoice</h2><div className="fg"><label className="fld"><span>Your Invoice No</span><input className="in" maxLength={16} value={f.bill_no} onChange={e => setF({ ...f, bill_no: e.target.value })} /></label>
      <label className="fld"><span>Invoice Date</span><input className="in" type="date" value={f.bill_date} onChange={e => setF({ ...f, bill_date: e.target.value })} /></label>
      <label className="fld"><span>Invoice Total ₹</span><input className="in" inputMode="decimal" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></label>
      <label className="fld wide"><span>File (PDF or photo, up to 5 MB)</span><input className="in" type="file" accept="application/pdf,image/*" onChange={e => setFile(e.target.files?.[0] ?? null)} /></label></div><Err msg={msg} />
      <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Send</button></div></div>}
    <div className="cd"><h2 data-sn="8">Bills in Our Books</h2><div className="tw"><table className="rp"><thead><tr><th>Bill</th><th className="num">Amount</th><th className="num">TDS</th><th className="num">Paid</th><th className="num">To Be Paid</th><th>Due</th><th>Status</th></tr></thead>
      <tbody>{d.booked.length ? d.booked.map((b: any) => <tr key={b.number}><td>{b.bill_no}<small>{ddmmyyyy(b.bill_date)}, booked {ddmmyyyy(b.booked_on)}</small></td><td className="num">{amt(b.amount)}</td><td className="num">{amt(b.tds)}</td><td className="num">{amt(b.paid)}</td><td className="num">{amt(b.pending)}</td><td>{ddmmyyyy(b.due_on)}</td><td><Pill s={b.state} /></td></tr>)
        : <tr><td colSpan={7} className="empty">No bills in the last year.</td></tr>}</tbody></table></div>
      {d.msme === 'micro' || d.msme === 'small' ? <p className="note">Due dates follow the MSME rule: the agreed days, at most 45 days from the bill date.</p> : null}</div>
    <div className="cd"><h2 data-sn="9">Invoices You Sent</h2><div className="tw"><table className="rp"><tbody>{d.sent.length ? d.sent.map((u: any) => <tr key={u.id}><td>{u.bill_no}<small>{ddmmyyyy(u.bill_date)}</small></td><td className="num">{amt(u.amount)}</td><td>{ddmmyyyy(u.sent_on)}</td><td><Pill s={u.status} />{u.booked_as ? <small>{u.booked_as}</small> : null}{u.reason ? <small className="neg-t">{u.reason}</small> : null}</td></tr>)
      : <tr><td className="empty">None sent through the portal.</td></tr>}</tbody></table></div></div></>;
}
function VPayments() {
  const { d } = useV<any[]>('/api/vp/payments'); const { d: sch } = useV<any[]>('/api/vp/scheduled-payments'); const [open, setOpen] = useState<string | null>(null); if (!d) return null;
  return <>{sch?.length ? <div className="cd"><h2 data-sn="28">Payments Scheduled</h2><div className="tw"><table className="rp"><thead><tr><th>Bill</th><th>Pay Date</th><th className="num">Amount</th><th>Status</th></tr></thead>
    <tbody>{sch.map((x: any, i: number) => <tr key={i}><td>{x.bill_name}{x.advance ? <small>₹{amt(x.advance)} set off from your advance</small> : null}</td><td>{ddmmyyyy(x.date)}</td><td className="num">{amt(x.amount)}</td>
      <td>{x.status === 'paid' ? <span className="pill ok">Paid{x.utr ? ` · UTR ${x.utr}` : ''}</span> : x.status === 'failed' ? <span className="pill bad">Returned by bank</span> : x.status === 'approval' ? <span className="pill mute">Being approved</span> : <span className="pill warn">With the bank</span>}</td></tr>)}</tbody></table></div></div> : null}
  <div className="cd"><h2 data-sn="10">Payments and Remittance Advice</h2><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Voucher</th><th className="num">Amount</th><th>Bank Reference</th><th></th></tr></thead>
    <tbody>{d.length ? d.flatMap((p: any) => [<tr key={p.id}><td>{ddmmyyyy(p.date)}</td><td className="mono">{p.number}</td><td className="num">{amt(p.amount)}</td><td>{p.utr ? `${String(p.mode).toUpperCase()} UTR ${p.utr}` : p.bank_status ? STATE[p.bank_status]?.[0] ?? p.bank_status : ''}</td>
      <td><button className="btn" onClick={() => setOpen(open === p.id ? null : p.id)}>{open === p.id ? 'Hide' : 'Bills Paid'}</button></td></tr>,
      open === p.id && <tr key={p.id + 'x'}><td colSpan={5}><table className="rp"><thead><tr><th>Bill</th><th className="num">Paid Now</th><th className="num">TDS on the Bill</th></tr></thead><tbody>{p.bills.map((b: any) => <tr key={b.bill}><td>{b.bill}</td><td className="num">{amt(b.amount)}</td><td className="num">{amt(b.tds)}</td></tr>)}
        {p.on_account > 0 && <tr><td>On account (advance)</td><td className="num">{amt(p.on_account)}</td><td></td></tr>}</tbody></table></td></tr>])
      : <tr><td colSpan={5} className="empty">No payments in the last year.</td></tr>}</tbody></table></div></div></>;
}
function VStatement() {
  const [p, setP] = useState({ from: (() => { const x = new Date(); x.setDate(x.getDate() - 90); return x.toLocaleDateString('en-CA'); })(), to: today() });
  const { d } = useV<any>(`/api/vp/statement?from=${p.from}&to=${p.to}`); const { d: conf, reload } = useV<any[]>('/api/vp/confirmations'); const [c, setC] = useState<any>(null); const [msg, setMsg] = useState('');
  const answer = async (agree: boolean) => { setMsg(''); try { await vpost(`/api/vp/confirmations/${c.id}`, { ...c, agree }); setC(null); reload(); } catch (e: any) { setMsg(e.message); } };
  return <>{conf?.filter(k => k.status === 'sent').map(k => <div key={k.id} className="cd"><h2 data-sn="11">Please Confirm Your Balance</h2><p className="note">Our books show we owe you {rs(k.our_balance)} as on {ddmmyyyy(k.as_on)}.</p>
      {c?.id === k.id ? <><div className="fg"><label className="fld"><span>Balance in Your Books ₹</span><input className="in" value={c.their_balance} onChange={e => setC({ ...c, their_balance: e.target.value })} /></label>
        <label className="fld wide"><span>What Makes the Difference</span><input className="in" value={c.note} onChange={e => setC({ ...c, note: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setC(null)}>Close</button><button className="btn p" onClick={() => answer(false)}>Send My Figure</button></div></>
        : <div className="foot"><button className="btn" onClick={() => { setMsg(''); setC({ id: k.id, their_balance: '', note: '' }); }}>It Is Different</button><span className="r"></span><button className="btn p" onClick={() => { setC({ id: k.id }); vpost(`/api/vp/confirmations/${k.id}`, { agree: true }).then(reload, e => setMsg(e.message)); }}>I Confirm</button></div>}</div>)}
    <div className="cd"><div className="fg"><label className="fld"><span>From</span><input className="in" type="date" value={p.from} onChange={e => setP({ ...p, from: e.target.value })} /></label><label className="fld"><span>To</span><input className="in" type="date" value={p.to} onChange={e => setP({ ...p, to: e.target.value })} /></label></div>
      {d && <><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Entry</th><th>Reference</th><th className="num">Billed</th><th className="num">Paid / Adjusted</th><th className="num">Balance</th></tr></thead>
        <tbody><tr><td colSpan={5}>Opening balance</td><td className="num">{amt(d.opening) || '0.00'}</td></tr>{d.rows.map((r: any, i: number) => <tr key={i}><td>{ddmmyyyy(r.date)}</td><td>{r.type}<small>{r.number}</small></td><td className="wr">{r.ref}{r.narration ? <small>{r.narration}</small> : null}</td><td className="num">{amt(r.billed)}</td><td className="num">{amt(r.paid)}</td><td className="num">{amt(r.balance) || '0.00'}</td></tr>)}
          <tr><td colSpan={5}><b>Closing balance</b></td><td className="num"><b>{amt(d.closing) || '0.00'}</b></td></tr></tbody></table></div><p className="note">{d.note}</p></>}</div></>;
}
function VQueries() {
  const { d, reload } = useV<any[]>('/api/vp/queries'); const [f, setF] = useState<any>(null); const [sel, setSel] = useState<any>(null); const [text, setText] = useState(''); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>) => { setMsg(''); try { await fn(); setF(null); setSel(null); setText(''); reload(); } catch (e: any) { setMsg(e.message); } };
  if (!d) return null;
  return <><div className="cd"><div className="foot"><span className="r"></span><button className="btn p" onClick={() => { setMsg(''); setSel(null); setF({ about: 'payment', ref: '', subject: '', text: '' }); }}>Ask a Question</button></div></div>
    {f && <div className="cd"><h2 data-sn="12">Ask a Question</h2><div className="fg"><label className="fld"><span>About</span><select className="in" value={f.about} onChange={e => setF({ ...f, about: e.target.value })}>{Object.entries(ABOUT).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <label className="fld"><span>Bill / Order No</span><input className="in" value={f.ref} onChange={e => setF({ ...f, ref: e.target.value })} /></label><label className="fld wide"><span>Subject</span><input className="in" value={f.subject} onChange={e => setF({ ...f, subject: e.target.value })} /></label>
      <label className="fld wide"><span>Your Question</span><textarea className="in" rows={4} value={f.text} onChange={e => setF({ ...f, text: e.target.value })} /></label></div><Err msg={msg} />
      <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => vpost('/api/vp/queries', f))}>Send</button></div></div>}
    {sel && <div className="cd"><h2 data-sn="13">{sel.number} · {sel.subject}</h2><Thread m={sel.messages} />{sel.status !== 'closed' && <div className="fg"><label className="fld wide"><span>Reply</span><textarea className="in" rows={3} value={text} onChange={e => setText(e.target.value)} /></label></div>}<Err msg={msg} />
      <div className="foot">{sel.status !== 'closed' && <button className="btn" onClick={() => run(() => vpost(`/api/vp/queries/${sel.id}/reply`, { text, close: true }))}>Close Query</button>}<span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
        {sel.status !== 'closed' && <button className="btn p" onClick={() => run(() => vpost(`/api/vp/queries/${sel.id}/reply`, { text }))}>Send Reply</button>}</div></div>}
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Query</th><th>Subject</th><th>Updated</th><th>Status</th></tr></thead><tbody>{d.length ? d.map(q => <tr key={q.id} className="click" onClick={() => { setMsg(''); setF(null); setText(''); setSel(q); }}><td className="mono">{q.number}</td><td>{q.subject}<small>{ABOUT[q.about]}{q.ref ? ' · ' + q.ref : ''}</small></td><td>{q.updated}</td><td><Pill s={q.status} /></td></tr>)
      : <tr><td colSpan={4} className="empty">No queries yet.</td></tr>}</tbody></table></div></div></>;
}
// VMS-02: documents the buyer asks for (renewals), uploaded here.
function VDocs() {
  const { d, reload } = useV<any>('/api/vp/doc-requests'); const [files, setFiles] = useState<Record<string, File | null>>({}); const [exp, setExp] = useState<Record<string, string>>({}); const [msg, setMsg] = useState(''); const [done, setDone] = useState('');
  const up = async (r: any) => { setMsg(''); setDone(''); try { const f = files[r.id]; if (!f) throw new Error('Choose the file first'); await vpost(`/api/vp/doc-requests/${r.id}`, { name: f.name, file: await asData(f), expires_on: exp[r.id] || null }); setDone(`${d.kinds[r.kind]} sent. Thank you.`); reload(); } catch (e: any) { setMsg(e.message); } };
  if (!d) return null;
  return <>
    <div className="cd"><h2 data-sn="18">Documents Asked</h2>{d.requests.length ? <div className="tw"><table className="rp grid"><tbody>{d.requests.map((r: any) => <tr key={r.id}><td>{d.kinds[r.kind]}<small>{r.note ?? ''} · asked {ddmmyyyy(r.asked_on)}</small></td>
      <td><input className="in" type="file" aria-label={'file ' + d.kinds[r.kind]} accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => setFiles({ ...files, [r.id]: e.target.files?.[0] ?? null })} /></td>
      <td><input className="in" type="date" aria-label={'valid till ' + d.kinds[r.kind]} value={exp[r.id] ?? ''} onChange={e => setExp({ ...exp, [r.id]: e.target.value })} /></td><td><button className="btn p" onClick={() => up(r)}>Send</button></td></tr>)}</tbody></table></div>
      : <p className="note">Nothing asked just now.</p>}{done && <p className="note">{done}</p>}<Err msg={msg} /></div>
    <div className="cd"><h2 data-sn="19">Documents With Us</h2><div className="tw"><table className="rp"><tbody>{d.docs.map((x: any, i: number) => <tr key={i}><td>{d.kinds[x.kind] ?? x.kind}<small>{x.file_name}</small></td><td>{x.expires_on ? `valid till ${ddmmyyyy(x.expires_on)}` : ''}</td><td>{x.verified ? <span className="pill ok">Verified</span> : <small>being checked</small>}</td></tr>)}</tbody></table></div></div>
  </>;
}
function VDetails({ me }: { me: any }) {
  const { d, reload } = useV<any>('/api/vp/changes'); const { d: users, reload: reloadU } = useV<any[]>('/api/vp/users'); const [f, setF] = useState<any>(null); const [file, setFile] = useState<File | null>(null); const [u, setU] = useState<any>(null); const [link, setLink] = useState(''); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { await vpost('/api/vp/changes', { ...f, ...(file ? { file: await asData(file), name: file.name } : {}) }); setF(null); setFile(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const addU = async () => { setMsg(''); try { const r = await vpost('/api/vp/users', u); setLink(linkFor(r.invite_path)); setU(null); reloadU(); } catch (e: any) { setMsg(e.message); } };
  if (!d) return null;
  return <>{f && <div className="cd"><h2 data-sn="14">Change {KIND[f.kind]}</h2><div className="fg">
      {f.kind === 'bank' && [['acno', 'Account No'], ['ifsc', 'IFSC'], ['holder', 'Account Holder'], ['bank', 'Bank'], ['branch', 'Branch']].map(([k, n]) => <label key={k} className="fld"><span>{n}</span><input className="in" value={f[k] ?? ''} onChange={e => setF({ ...f, [k]: e.target.value })} /></label>)}
      {f.kind === 'bank' && <label className="fld wide"><span>Cancelled Cheque or Bank Letter</span><input className="in" type="file" accept="application/pdf,image/*" onChange={e => setFile(e.target.files?.[0] ?? null)} /></label>}
      {f.kind === 'contact' && [['person', 'Contact Person'], ['phone', 'Phone'], ['email', 'E-mail'], ['address', 'Address'], ['city', 'City'], ['pin', 'PIN']].map(([k, n]) => <label key={k} className="fld"><span>{n}</span><input className="in" value={f[k] ?? ''} onChange={e => setF({ ...f, [k]: e.target.value })} /></label>)}
      {f.kind === 'msme' && <><label className="fld"><span>MSME Type</span><select className="in" value={f.msme_type ?? ''} onChange={e => setF({ ...f, msme_type: e.target.value })}><option value="">Choose…</option><option value="micro">Micro</option><option value="small">Small</option><option value="medium">Medium</option><option value="none">Not registered</option></select></label>
        <label className="fld"><span>Udyam No</span><input className="in" placeholder="UDYAM-MH-01-0001234" value={f.udyam_no ?? ''} onChange={e => setF({ ...f, udyam_no: e.target.value })} /></label></>}</div>
      <p className="note">{f.kind === 'bank' ? 'For your safety, a new bank account is used only after we check it against the cheque.' : 'We update our records once we approve the change.'}</p><Err msg={msg} />
      <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Send for Approval</button></div></div>}
    <div className="cd"><h2 data-sn="15">Details With Us</h2><div className="tw"><table className="rp"><tbody>
      <tr><td>Bank account</td><td>{d.current.bank ? `${d.current.bank.acno} · ${d.current.bank.ifsc ?? ''}` : 'Not given'}</td><td><button className="btn" onClick={() => { setMsg(''); setF({ kind: 'bank' }); }}>Change</button></td></tr>
      <tr><td>Contact</td><td>{[d.current.contact.person, d.current.contact.phone, d.current.contact.email, d.current.contact.city].filter(Boolean).join(' · ') || 'Not given'}</td><td><button className="btn" onClick={() => { setMsg(''); setF({ kind: 'contact' }); }}>Change</button></td></tr>
      <tr><td>MSME</td><td>{d.current.msme.msme_type ? `${d.current.msme.msme_type}${d.current.msme.udyam_no ? ', ' + d.current.msme.udyam_no : ''}` : 'Not registered'}</td><td><button className="btn" onClick={() => { setMsg(''); setF({ kind: 'msme' }); }}>Change</button></td></tr></tbody></table></div>
      {d.changes.length ? <><h2 data-sn="16">Changes Asked</h2><div className="tw"><table className="rp"><tbody>{d.changes.map((k: any) => <tr key={k.id}><td>{KIND[k.kind]}</td><td>{ddmmyyyy(k.asked_on)}</td><td><Pill s={k.status} />{k.reason ? <small>{k.reason}</small> : null}</td></tr>)}</tbody></table></div></> : null}</div>
    {me.is_admin && <div className="cd"><h2 data-sn="17">Your Team's Logins</h2><div className="tw"><table className="rp"><tbody>{(users ?? []).map(x => <tr key={x.id}><td>{x.name}{x.is_admin ? ' (admin)' : ''}<small>{x.email}</small></td><td>{x.signed_up ? `Last sign-in ${x.last_login ?? '—'}` : 'Invited'}</td><td><Pill s={x.status} /></td>
      <td>{x.status === 'active' && x.email !== me.email && <button className="btn" onClick={() => vpost(`/api/vp/users/${x.id}`, {}, 'DELETE').then(reloadU, e => setMsg(e.message))}>Remove</button>}</td></tr>)}</tbody></table></div>
      {link && <p className="note">Send this one-time link to your colleague: <span className="mono">{link}</span></p>}
      {u ? <><div className="fg"><label className="fld"><span>Name</span><input className="in" value={u.name} onChange={e => setU({ ...u, name: e.target.value })} /></label><label className="fld"><span>E-mail</span><input className="in" type="email" value={u.email} onChange={e => setU({ ...u, email: e.target.value })} /></label></div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setU(null)}>Close</button><button className="btn p" onClick={addU}>Add</button></div></>
        : <div className="foot"><span className="r"></span><button className="btn p" onClick={() => { setLink(''); setU({ name: '', email: '' }); }}>Add a Colleague</button></div>}<Err msg={msg} /></div>}</>;
}
