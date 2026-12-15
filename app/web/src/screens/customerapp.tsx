// CPT-01..07 The customer's own portal at #/customer (own sign-in, separate from the business's users) and the invite page
// #/customer-invite/<token> (set the password). Calls only /api/cp/*, which answers 404 when the module or the portal is off.
// Keyboard: the tabs are buttons (Tab / Enter), list rows open with Enter, the main action of each box is the blue button.
import { useEffect, useState } from 'react';
import { ddmmyyyy, amt } from '../lib/ui';
import { PortalSubscriptions } from './subsportal';
import { PortalRentals } from './rentpublic';

const today = () => new Date().toLocaleDateString('en-CA');
const ago = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('en-CA'); };
const rs = (n: number | null | undefined) => '₹' + (amt(n ?? 0) || '0.00');
const cget = async (url: string) => { const r = await fetch(url, { credentials: 'same-origin' }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Could not open'), { status: r.status }); return j; };
const cpost = async (url: string, body: any) => { const r = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not send'); return j; };
const asData = (f: File) => new Promise<string>((ok, bad) => { if (f.size > 5 * 1024 * 1024) { bad(new Error('The file is larger than 5 MB')); return; } const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(new Error('Could not read the file')); r.readAsDataURL(f); });
const saveFile = (name: string, b64: string, mime = 'application/pdf') => { const bin = atob(b64); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u8], { type: mime })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const PILL: Record<string, [string, string]> = { paid: ['Paid', 'ok'], part_paid: ['Part paid', 'warn'], due: ['Due', 'info'], overdue: ['Overdue', 'bad'], disputed: ['Disputed', 'warn'], note: ['Note', ''],
  awaiting: ['Waiting for you', 'warn'], accepted: ['Accepted', 'ok'], declined: ['Declined', 'bad'], changes: ['Changes asked', 'info'], expired: ['Expired', ''], closed: ['Closed', ''],
  open: ['With us', 'info'], answered: ['We replied', 'warn'], resolved: ['Resolved', 'ok'], rejected: ['Not accepted', 'bad'], withdrawn: ['Withdrawn', ''],
  new: ['Being checked', 'info'], booked: ['Booked', 'ok'], sent: ['Please answer', 'warn'], confirmed: ['Confirmed', 'ok'], quoted: ['Quoted', 'ok'],
  created: ['Started', ''], failed: ['Failed', 'bad'], posted: ['Paid', 'ok'], active: ['Active', 'ok'], disabled: ['Removed', ''] };
const Pill = ({ s }: { s: string }) => { const [n, k] = PILL[s] ?? [s, '']; return <span className={'pill ' + k}>{n}</span>; };
const REASONS: Record<string, string> = { short_supply: 'Short supply', rate: 'Rate or discount', damaged: 'Damaged goods', quality: 'Quality', tax: 'GST or tax', duplicate: 'Billed twice', not_ordered: 'Not ordered', other: 'Other' };
const KINDS: Record<string, string> = { po: 'Purchase order', gst: 'GST certificate', pan: 'PAN card', agreement: 'Agreement', other: 'Other' };
const useC = <T,>(url: string | null) => { const [d, setD] = useState<T | null>(null); const [n, setN] = useState(0); const [err, setErr] = useState('');
  useEffect(() => { if (!url) return; cget(url).then(x => { setD(x); setErr(''); }, e => setErr(e.message)); }, [url, n]); return { d, err, reload: () => setN(k => k + 1) }; };
const rowKey = (f: () => void) => (e: React.KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); f(); } };

export function CustomerInvite({ token }: { token: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [msg, setMsg] = useState(''); const [done, setDone] = useState(false);
  useEffect(() => { cget('/api/cp/invite/' + token).then(setD, e => setErr(e.message)); }, [token]);
  const save = async () => { setMsg(''); if (pw !== pw2) { setMsg('The two passwords are not the same'); return; } try { await cpost('/api/cp/invite/' + token, { password: pw }); setDone(true); } catch (e: any) { setMsg(e.message); } };
  if (err) return <div className="pt-wrap" style={{ '--sn': '"CIV1"' } as React.CSSProperties}><div className="cd empty">{err}</div></div>;
  if (!d) return null;
  return <div className="pt-wrap" style={{ '--sn': '"CIV1"' } as React.CSSProperties}><div className="pt-head"><div><span>Customer portal of {d.company}</span><h1>{d.customer}</h1><p>Welcome, {d.name}. Set your password to sign in with {d.email}.</p></div></div>
    {done ? <div className="cd"><p className="note ok">Your password is set.</p><div className="foot"><span className="r"></span><a className="btn p" href="#/customer">Sign In</a></div></div>
      : <form className="cd" onSubmit={e => { e.preventDefault(); save(); }}><h2 data-sn="1">Set Your Password</h2><div className="fg"><label className="fld"><span>Password (10 or more, letters and numbers)</span><input className="in" type="password" autoFocus value={pw} onChange={e => setPw(e.target.value)} /></label>
        <label className="fld"><span>Type It Again</span><input className="in" type="password" value={pw2} onChange={e => setPw2(e.target.value)} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn p" type="submit">Set Password</button></div></form>}</div>;
}

const TABS: [string, string][] = [['home', 'Home'], ['invoices', 'Invoices'], ['pay', 'Pay'], ['statement', 'Statement'], ['quotes', 'Quotes and Orders'], ['docs', 'TDS and Documents'], ['disputes', 'Disputes'], ['support', 'Support'], ['more', 'Subscriptions and Hires'], ['me', 'My Sign-in']];
export function CustomerApp() {
  const [me, setMe] = useState<any>(undefined); const [tab, setTab] = useState(() => (location.hash.split('/')[2] || 'home'));
  const check = () => cget('/api/cp/me').then(setMe, () => setMe(null));
  useEffect(() => { check(); }, []);
  const go = (t: string) => { setTab(t); history.replaceState(null, '', '#/customer/' + t); };
  if (me === undefined) return null;
  if (!me) return <CustomerLogin onDone={check} />;
  const out = () => cpost('/api/cp/logout', {}).then(() => setMe(null), () => setMe(null));
  const show = (k: string) => k === 'quotes' ? me.show.quotes || me.show.orders : k === 'disputes' ? me.show.disputes : k === 'pay' ? me.show.pay : k === 'support' ? me.show.helpdesk : k === 'more' ? me.show.subscriptions || me.show.rental : true;
  const t = TABS.some(([k]) => k === tab && show(k)) ? tab : 'home';
  return <div className="pt-wrap" style={{ '--sn': '"CPT2"' } as React.CSSProperties}>
    <div className="pt-head"><div><span>Customer portal of {me.company}</span><h1>{me.customer}</h1><p>Signed in as {me.name} ({me.email})</p></div><div className="tools"><button className="btn" onClick={out}>Sign Out</button></div></div>
    {me.welcome && t === 'home' && <div className="cd note">{me.welcome}</div>}
    <div className="cd"><div className="tabs" role="tablist">{TABS.filter(([k]) => show(k)).map(([k, n], i) => <button key={k} role="tab" data-sn={'T' + (i + 1)} aria-selected={k === t} className={k === t ? 'on' : ''} onClick={() => go(k)}>{n}</button>)}</div></div>
    {t === 'home' && <CHome go={go} me={me} />}{t === 'invoices' && <CInvoices go={go} me={me} />}{t === 'pay' && <CPay />}{t === 'statement' && <CStatement me={me} />}{t === 'quotes' && <CQuotes me={me} />}
    {t === 'docs' && <CDocs me={me} />}{t === 'disputes' && <CDisputes />}{t === 'support' && <CSupport />}{t === 'more' && <><PortalSubscriptions base="/api/cp/via/subs" /><PortalRentals base="/api/cp/via/rent" /><p className="note">Subscriptions and equipment hires with {me.company} show here.</p></>}
    {t === 'me' && <CMe me={me} />}
    <p className="note pt-foot">Your sign-in ends after an hour without use. Powered by Numera.</p>
  </div>;
}

function CustomerLogin({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ email: '', password: '', company_id: '' }); const [choose, setChoose] = useState<any[] | null>(null); const [msg, setMsg] = useState('');
  const go = async (body: any) => { setMsg(''); try { const r = await cpost('/api/cp/login', body); if (r.choose) { setChoose(r.choose); return; } onDone(); } catch (e: any) { setMsg(e.message); } };
  return <div className="pt-wrap" style={{ '--sn': '"CPT2"' } as React.CSSProperties}><div className="pt-head"><div><span>Numera</span><h1>Customer Portal</h1><p>Your invoices, statement, payments, quotations and support in one place.</p></div></div>
    <div className="cd"><h2 data-sn="1">Sign In</h2>{choose ? <><p className="note">You buy from more than one company. Choose one:</p>{choose.map(c => <p key={c.company_id}><button className="btn" onClick={() => go({ ...f, company_id: c.company_id })}>{c.company} (as {c.customer})</button></p>)}</>
      : <form onSubmit={e => { e.preventDefault(); go(f); }}><div className="fg"><label className="fld"><span>E-mail</span><input className="in" type="email" autoFocus autoComplete="username" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></label>
        <label className="fld"><span>Password</span><input className="in" type="password" autoComplete="current-password" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="note">No sign-in yet? Ask the company to invite you.</span><span className="r"></span><button className="btn p" type="submit">Sign In</button></div></form>}</div></div>;
}

function CHome({ go, me }: { go: (t: string) => void; me: any }) {
  const { d } = useC<any>('/api/cp/home'); if (!d) return null;
  const todo: [boolean, string, string][] = [[d.overdue > 0, `${rs(d.overdue)} is overdue: pay online`, 'pay'], [d.quotes > 0, `${d.quotes} quotation(s) waiting for your answer`, 'quotes'], [d.disputes > 0, `We replied on ${d.disputes} dispute(s)`, 'disputes'], [d.confirmations > 0, 'Please confirm your balance with us', 'docs']];
  return <>
    <section className="kp">{[['Balance', rs(Math.max(0, d.balance))], ['Overdue', rs(d.overdue)], [d.next_due ? `Next Due ${ddmmyyyy(d.next_due.due_date)}` : 'Next Due', d.next_due ? rs(d.next_due.amount) : 'Nothing'], ['Paid Online (30 Days)', String(d.payments)]].map(([l, v]) => <div key={l}><small>{l}</small><b>{v}</b></div>)}</section>
    <div className="cd"><h2 data-sn="2">To Do</h2><div className="tw"><table className="rp"><tbody>{todo.filter(x => x[0]).length ? todo.filter(x => x[0]).map(([, t, k]) => <tr key={k} className="click" tabIndex={0} onClick={() => go(k)} onKeyDown={rowKey(() => go(k))}><td>{t}</td></tr>)
      : <tr><td className="empty">Nothing waiting for you. Thank you.</td></tr>}</tbody></table></div>{me.show.pay && d.balance > 0 && <div className="foot"><span className="r"></span><button className="btn p" onClick={() => go('pay')}>Pay Now</button></div>}</div>
    <div className="cd"><h2 data-sn="3">What You Owe by Age</h2><div className="tw"><table className="rp"><thead><tr><th className="num">Not Yet Due</th><th className="num">1-30 Days Late</th><th className="num">31-60</th><th className="num">61-90</th><th className="num">Over 90</th></tr></thead>
      <tbody><tr>{['current', 'd30', 'd60', 'd90', 'd90p'].map(k => <td key={k} className={'num' + (k !== 'current' && d.ageing[k] > 0 ? ' neg' : '')}>{amt(d.ageing[k]) || '-'}</td>)}</tr></tbody></table></div></div>
    <div className="cd"><h2 data-sn="4">Recent Entries</h2><div className="tw"><table className="rp"><tbody>{d.recent.map((r: any, i: number) => <tr key={i}><td>{ddmmyyyy(r.date)}</td><td>{r.type} {r.number}</td><td className="num">{r.dr ? rs(r.dr) : ''}</td><td className="num">{r.cr ? rs(r.cr) : ''}</td></tr>)}</tbody></table></div></div></>;
}

function CInvoices({ go, me }: { go: (t: string) => void; me: any }) {
  const [p, setP] = useState({ from: ago(365), to: today(), q: '' }); const { d } = useC<any[]>(`/api/cp/invoices?from=${p.from}&to=${p.to}&q=${encodeURIComponent(p.q)}`);
  const [inv, setInv] = useState<any>(null); const [msg, setMsg] = useState(''); const [dis, setDis] = useState<any>(null); const [done, setDone] = useState('');
  const open = (id: string) => { setMsg(''); setDis(null); cget('/api/cp/invoices/' + id).then(setInv, e => setMsg(e.message)); };
  const pdf = async () => { setMsg(''); try { const r = await cget(`/api/cp/invoices/${inv.id}/pdf`); saveFile(r.name, r.pdf); } catch (e: any) { setMsg(e.message); } };
  const raise = async () => { setMsg(''); try { const r = await cpost('/api/cp/disputes', { invoice_id: inv.id, ...dis }); setDone(r.message); setDis(null); open(inv.id); } catch (e: any) { setMsg(e.message); } };
  return <>{done && <div className="cd note ok">{done}</div>}
    <div className="cd"><div className="fg"><label className="fld"><span>From</span><input className="in" type="date" value={p.from} onChange={e => setP({ ...p, from: e.target.value })} /></label><label className="fld"><span>To</span><input className="in" type="date" value={p.to} onChange={e => setP({ ...p, to: e.target.value })} /></label>
      <label className="fld"><span>Number</span><input className="in" value={p.q} placeholder="Search" onChange={e => setP({ ...p, q: e.target.value })} /></label></div>
      <div className="tw"><table className="rp"><thead><tr><th>Number</th><th>Date</th><th>Due On</th><th className="num">Total</th><th className="num">Due</th><th>Status</th></tr></thead>
        <tbody>{d?.length ? d.map(i => <tr key={i.id} className="click" tabIndex={0} onClick={() => open(i.id)} onKeyDown={rowKey(() => open(i.id))}><td><b>{i.number}</b><small>{i.type}</small></td><td>{ddmmyyyy(i.date)}</td><td>{ddmmyyyy(i.due_date ?? '')}</td>
          <td className="num">{amt(i.total)}</td><td className="num">{amt(i.due)}</td><td><Pill s={i.status} /></td></tr>) : <tr><td colSpan={6} className="empty">No invoices in these dates.</td></tr>}</tbody></table></div></div>
    {inv && <div className="cd pt-inv"><h2 data-sn="5">{inv.kind === 'sales' ? 'Tax Invoice' : inv.type} {inv.number} · {ddmmyyyy(inv.date)}</h2><p>{inv.supplier?.name}{inv.supplier?.gstin ? ' · GSTIN ' + inv.supplier.gstin : ''}{inv.irn ? ' · IRN ' + String(inv.irn).slice(0, 16) + '…' : ''}</p>
      <div className="tw"><table className="rp"><thead><tr><th>Item</th><th>HSN/SAC</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Taxable</th><th className="num">GST</th></tr></thead>
        <tbody>{inv.lines.map((l: any, k: number) => <tr key={k}><td>{l.item}</td><td>{l.hsn}</td><td className="num">{l.qty} {l.uqc}</td><td className="num">{amt(l.rate)}</td><td className="num">{amt(l.taxable)}</td><td className="num">{amt(l.tax)}</td></tr>)}</tbody></table></div>
      {inv.disputed && <p className="note">Dispute {inv.disputed} is open on this bill.</p>}
      {dis && <><div className="fg"><label className="fld"><span>What Is Wrong</span><select className="in" autoFocus value={dis.reason} onChange={e => setDis({ ...dis, reason: e.target.value })}>{Object.entries(REASONS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Amount in Question ₹</span><input className="in num" inputMode="decimal" value={dis.amount} onChange={e => setDis({ ...dis, amount: e.target.value })} /></label>
        <label className="fld wide"><span>Tell Us More</span><textarea className="in" rows={3} value={dis.text} onChange={e => setDis({ ...dis, text: e.target.value })} /></label></div></>}
      <Err msg={msg} />
      <div className="foot"><span className="r">Total {rs(inv.totals?.total)}{inv.due ? ` · Due ${rs(inv.due)}` : ''}</span>
        {dis ? <><button className="btn" onClick={() => setDis(null)}>Back</button><button className="btn p" onClick={raise}>Raise Dispute</button></>
          : <>{inv.kind === 'sales' && me.show.disputes && !inv.disputed && <button className="btn" onClick={() => setDis({ reason: 'short_supply', amount: '', text: '' })}>Dispute</button>}
            <button className="btn" onClick={pdf}>Download PDF</button><button className="btn" onClick={() => setInv(null)}>Close</button>{inv.due > 0 && me.show.pay && <button className="btn p" onClick={() => go('pay')}>Pay</button>}</>}</div></div>}</>;
}

declare global { interface Window { Razorpay?: any } }
function CPay() {
  const { d, reload } = useC<any>('/api/cp/pay/options'); const { d: hist, reload: reH } = useC<any[]>('/api/cp/payments');
  const [pick, setPick] = useState<Record<string, string>>({}); const [adv, setAdv] = useState(''); const [co, setCo] = useState<any>(null); const [msg, setMsg] = useState(''); const [done, setDone] = useState('');
  if (!d) return null;
  const total = Object.values(pick).reduce((a, v) => a + (Number(v) || 0), 0) + (Number(adv) || 0);
  const start = async () => { setMsg(''); setDone(''); try {
      const r = await cpost('/api/cp/pay', { bills: Object.entries(pick).filter(([, v]) => Number(v) > 0).map(([bill, amount]) => ({ bill, amount: Number(amount) })), on_account: Number(adv) || 0 });
      if (r.checkout.provider === 'razorpay') await razorpay(r); else setCo(r);
    } catch (e: any) { setMsg(e.message); } };
  const razorpay = async (r: any) => {
    if (!window.Razorpay) await new Promise<void>((ok, bad) => { const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = () => ok(); s.onerror = () => bad(new Error('Could not open the payment window')); document.head.appendChild(s); });
    new window.Razorpay({ key: r.checkout.key, order_id: r.checkout.order_id, amount: Math.round(r.amount * 100), currency: 'INR', name: r.checkout.company, description: r.number,
      handler: () => { setDone(`Thank you. ${r.number} is being confirmed by the bank; the receipt shows here in a minute.`); setPick({}); setAdv(''); setTimeout(() => { reload(); reH(); }, 4000); } }).open();
  };
  const test = async (result: string) => { setMsg(''); try { const r = await cpost(`/api/cp/pay/${co.id}/test`, { result, method: 'upi' }); setCo(null); setPick({}); setAdv('');
      setDone(r.status === 'posted' ? `Paid ${rs(r.amount)}. Receipt ${r.receipt}. Thank you.` : r.status === 'failed' ? `The payment failed: ${r.error}` : `Payment ${r.state}.`); reload(); reH(); } catch (e: any) { setMsg(e.message); } };
  if (!d.on) return <div className="cd note">Online payment is not open just now. Please pay by bank transfer.</div>;
  return <>{done && <div className="cd note ok">{done}</div>}
    {co ? <div className="cd"><h2 data-sn="16">Test Payment {co.number}</h2><p className="note">This company's portal is in test mode: no money moves. Choose what the bank says.</p>
      <p><b>{rs(co.amount)}</b> to {co.checkout.company}</p><Err msg={msg} />
      <div className="foot"><button className="btn" onClick={() => setCo(null)}>Close</button><span className="r"></span><button className="btn" onClick={() => test('failed')}>Bank Declines (Test)</button><button className="btn p" autoFocus onClick={() => test('success')}>Pay {rs(co.amount)} by UPI (Test)</button></div></div>
    : <div className="cd"><h2 data-sn="17">Choose What to Pay</h2><div className="tw"><table className="rp grid"><thead><tr><th>Bill</th><th>Date</th><th>Due On</th><th className="num">Due</th><th className="num">Pay Now</th></tr></thead>
        <tbody>{d.bills.length ? d.bills.map((b: any) => <tr key={b.bill}><td><b>{b.bill}</b>{b.disputed && <small>under dispute</small>}</td><td>{ddmmyyyy(b.date)}</td><td>{ddmmyyyy(b.due_date ?? '')}{b.overdue && <small className="neg">Overdue</small>}</td><td className="num">{amt(b.amount)}</td>
          <td className="num"><input className="in num" aria-label={'pay ' + b.bill} inputMode="decimal" placeholder="0.00" value={pick[b.bill] ?? ''} onChange={e => setPick({ ...pick, [b.bill]: e.target.value })} />
            <button className="btn t" onClick={() => setPick({ ...pick, [b.bill]: String(b.amount) })}>All</button></td></tr>) : <tr><td colSpan={5} className="empty">Nothing due. Thank you.</td></tr>}
          <tr><td colSpan={4}>Advance (not against a bill)</td><td className="num"><input className="in num" aria-label="advance" inputMode="decimal" placeholder="0.00" value={adv} onChange={e => setAdv(e.target.value)} /></td></tr></tbody></table></div><Err msg={msg} />
      <div className="foot"><button className="btn" onClick={() => setPick(Object.fromEntries(d.bills.filter((b: any) => !b.disputed).map((b: any) => [b.bill, String(b.amount)])))}>Pick All Due</button><span className="r">Total {rs(total)}{d.test ? ' · test mode' : ''}</span>
        <button className="btn p" disabled={total < d.min_pay} onClick={start}>Pay {rs(total)}</button></div></div>}
    {hist?.length ? <div className="cd"><h2 data-sn="18">Payments Made Here</h2><div className="tw"><table className="rp"><thead><tr><th>Payment</th><th>Started</th><th className="num">Amount</th><th>Status</th><th>Receipt</th></tr></thead>
      <tbody>{hist.map(h => <tr key={h.id}><td className="mono">{h.number}<small>{h.method ?? ''}</small></td><td>{h.started}</td><td className="num">{amt(h.amount)}</td><td><Pill s={h.status} />{h.error && <small>{h.error}</small>}</td><td>{h.receipt ?? ''}</td></tr>)}</tbody></table></div></div> : null}</>;
}

function CStatement({ me }: { me: any }) {
  const [p, setP] = useState({ from: ago(90), to: today() }); const { d, err } = useC<any>(`/api/cp/statement?from=${p.from}&to=${p.to}`); const { d: rc } = useC<any[]>('/api/cp/receipts');
  return <><div className="cd print-solo nohd"><h2 data-sn="19">Statement of Account</h2>
    {/* PRN-14: printed alone on A4 with who it is from, who it is for and the period */}
    <div className="print-only prn-head col"><b className="inv-co">{me.company}</b><span>Statement of account of <b>{me.customer}</b> from {ddmmyyyy(p.from)} to {ddmmyyyy(p.to)}</span></div><div className="fg"><label className="fld"><span>From</span><input className="in" type="date" value={p.from} onChange={e => setP({ ...p, from: e.target.value })} /></label><label className="fld"><span>To</span><input className="in" type="date" value={p.to} onChange={e => setP({ ...p, to: e.target.value })} /></label></div>
    <Err msg={err} />{d && <><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Entry</th><th className="num">Debit</th><th className="num">Credit</th><th className="num">Balance</th></tr></thead>
      <tbody><tr><td>{ddmmyyyy(d.from)}</td><td>Opening balance</td><td></td><td></td><td className="num">{amt(d.opening) || '0.00'}</td></tr>{d.rows.map((r: any, i: number) => <tr key={i}><td>{ddmmyyyy(r.date)}</td><td>{r.type} {r.number}</td><td className="num">{amt(r.debit)}</td><td className="num">{amt(r.credit)}</td><td className="num">{amt(r.balance) || '0.00'}</td></tr>)}
        <tr><td colSpan={2}><b>Closing balance</b></td><td className="num"><b>{amt(d.debits)}</b></td><td className="num"><b>{amt(d.credits)}</b></td><td className="num"><b>{amt(d.closing) || '0.00'}</b></td></tr></tbody></table></div>
      <div className="foot"><span className="r"></span><button className="btn" onClick={() => window.print()}>Print</button><a className="btn p" href={`/api/cp/statement?from=${p.from}&to=${p.to}&format=csv`} download>Download CSV</a></div></>}</div>
    {rc?.length ? <div className="cd"><h2 data-sn="20">Payments We Received</h2><div className="tw"><table className="rp"><tbody>{rc.map(r => <tr key={r.id}><td>{ddmmyyyy(r.date)}</td><td>{r.number}<small>{r.kind === 'journal' ? 'adjustment' : r.bank?.mode?.toUpperCase() ?? ''} {r.bank?.ref ?? ''}</small></td><td className="num">{amt(r.amount)}</td>
      <td className="wr">{(r.bills ?? []).map((b: any) => `${b.type === 'on_account' ? 'Advance' : b.bill} ${amt(b.amount)}`).join(', ')}</td></tr>)}</tbody></table></div></div> : null}</>;
}

function CQuotes({ me }: { me: any }) {
  const { d: qs, reload } = useC<any[]>(me.show.quotes ? '/api/cp/quotes' : null); const { d: os } = useC<any[]>(me.show.orders ? '/api/cp/orders' : null); const { d: rr, reload: reR } = useC<any[]>('/api/cp/reorders');
  const [sel, setSel] = useState<any>(null); const [ans, setAns] = useState<any>(null); const [ro, setRo] = useState<any>(null); const [msg, setMsg] = useState(''); const [done, setDone] = useState('');
  const reply = async () => { setMsg(''); try { const r = await cpost(`/api/cp/quotes/${sel.id}/reply`, ans); setDone(r.message); setAns(null); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const reorder = async () => { setMsg(''); try { const r = await cpost('/api/cp/reorders', { from_doc_id: ro.id, lines: Object.entries(ro.q).map(([line_no, qty]) => ({ line_no: +line_no, qty: Number(qty) })), note: ro.note }); setDone(r.message); setRo(null); reR(); } catch (e: any) { setMsg(e.message); } };
  const Lines = ({ x, left }: { x: any; left?: boolean }) => <div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Taxable</th><th className="num">GST</th>{left && <><th className="num">Delivered</th><th className="num">To Come</th></>}</tr></thead>
    <tbody>{x.lines.map((l: any) => <tr key={l.line_no}><td>{l.item}{l.description ? <small>{l.description}</small> : null}</td><td className="num">{l.qty} {l.uqc}</td><td className="num">{amt(l.rate)}</td><td className="num">{amt(l.taxable)}</td><td className="num">{amt(l.tax)}</td>{left && <><td className="num">{l.done}</td><td className="num">{l.left}</td></>}</tr>)}</tbody></table></div>;
  return <>{done && <div className="cd note ok">{done}</div>}
    {sel && <div className="cd pt-inv"><h2 data-sn="21">Quotation {sel.number} · {ddmmyyyy(sel.date)}</h2><Lines x={sel} /><p className="note">Total {rs(sel.total)}{sel.valid_till ? ` · valid till ${ddmmyyyy(sel.valid_till)}` : ''}{sel.terms ? ` · ${sel.terms}` : ''}</p>
      {ans && <div className="fg">{ans.status === 'accepted' && <><label className="fld"><span>Your Full Name (Signature)</span><input className="in" autoFocus value={ans.signed_name} onChange={e => setAns({ ...ans, signed_name: e.target.value })} /></label>
        <label className="fld"><span>Your PO Number</span><input className="in" value={ans.po_number} onChange={e => setAns({ ...ans, po_number: e.target.value })} /></label></>}
        <label className="fld wide"><span>{ans.status === 'accepted' ? 'Note (optional)' : ans.status === 'declined' ? 'Why Not' : 'What to Change'}</span><textarea className="in" rows={2} autoFocus={ans.status !== 'accepted'} value={ans.note} onChange={e => setAns({ ...ans, note: e.target.value })} /></label></div>}
      {ans?.status === 'accepted' && <p className="note">By accepting, {me.name} agrees to the quotation on behalf of {me.customer}.</p>}<Err msg={msg} />
      <div className="foot">{ans ? <><button className="btn" onClick={() => setAns(null)}>Back</button><span className="r"></span><button className="btn p" onClick={reply}>{ans.status === 'accepted' ? 'Accept Quotation' : 'Send'}</button></>
        : <><button className="btn" onClick={() => setSel(null)}>Close</button><span className="r"></span>{sel.can_answer && <><button className="btn" onClick={() => setAns({ status: 'declined', note: '' })}>Decline</button><button className="btn" onClick={() => setAns({ status: 'changes', note: '' })}>Ask for Changes</button>
          <button className="btn p" onClick={() => setAns({ status: 'accepted', signed_name: me.name, po_number: '', note: '' })}>Accept</button></>}</>}</div></div>}
    {qs && <div className="cd"><h2 data-sn="22">Quotations</h2><div className="tw"><table className="rp"><thead><tr><th>Quotation</th><th>Date</th><th>Valid Till</th><th className="num">Total</th><th>Status</th></tr></thead>
      <tbody>{qs.length ? qs.map(q => <tr key={q.id} className="click" tabIndex={0} onClick={() => { setMsg(''); setAns(null); setSel(q); }} onKeyDown={rowKey(() => { setAns(null); setSel(q); })}><td className="mono">{q.number}</td><td>{ddmmyyyy(q.date)}</td><td>{ddmmyyyy(q.valid_till ?? '')}</td><td className="num">{amt(q.total)}</td>
        <td><Pill s={q.answer} />{q.reply?.order_no ? <small>order {q.reply.order_no}</small> : null}</td></tr>) : <tr><td colSpan={5} className="empty">No quotations.</td></tr>}</tbody></table></div></div>}
    {ro && <div className="cd"><h2 data-sn="23">Order Again from {ro.number}</h2><div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Last Time</th><th className="num">Now</th></tr></thead>
      <tbody>{ro.lines.map((l: any) => <tr key={l.line_no}><td>{l.item}</td><td className="num">{l.qty} {l.uqc}</td><td><input className="in num" aria-label={'quantity ' + l.item} value={ro.q[l.line_no] ?? ''} onChange={e => setRo({ ...ro, q: { ...ro.q, [l.line_no]: e.target.value } })} /></td></tr>)}</tbody></table></div>
      <div className="fg"><label className="fld wide"><span>Note</span><input className="in" value={ro.note} onChange={e => setRo({ ...ro, note: e.target.value })} /></label></div><Err msg={msg} />
      <div className="foot"><button className="btn" onClick={() => setRo(null)}>Close</button><span className="r"></span><button className="btn p" onClick={reorder}>Ask for Quotation</button></div></div>}
    {os && <div className="cd"><h2 data-sn="24">Your Orders</h2><div className="tw"><table className="rp"><thead><tr><th>Order</th><th>Date</th><th>Items</th><th className="num">Value</th><th>Status</th><th></th></tr></thead>
      <tbody>{os.length ? os.map(o => <tr key={o.id}><td className="mono">{o.number}<small>{o.ref_no && o.ref_no !== '-' ? 'your PO ' + o.ref_no : ''}</small></td><td>{ddmmyyyy(o.date)}</td>
        <td className="wr">{o.lines.map((l: any) => `${l.item}: ${l.qty} ${l.uqc}${l.done ? `, ${l.done} done` : ''}`).join('; ')}</td><td className="num">{amt(o.total)}</td><td>{o.pending > 0 ? <span className="pill warn">{o.state}</span> : <span className="pill ok">Completed</span>}</td>
        <td><button className="btn t" onClick={() => { setMsg(''); setRo({ ...o, q: Object.fromEntries(o.lines.map((l: any) => [l.line_no, String(l.qty)])), note: '' }); }}>Order Again</button></td></tr>) : <tr><td colSpan={6} className="empty">No orders in the last year.</td></tr>}</tbody></table></div></div>}
    {rr?.length ? <div className="cd"><h2 data-sn="25">Reorder Requests</h2><div className="tw"><table className="rp"><tbody>{rr.map(r => <tr key={r.id}><td className="mono">{r.number}</td><td>{ddmmyyyy(r.asked_on)}</td><td className="wr">{r.lines.map((l: any) => `${l.item} ${l.qty}`).join(', ')}</td><td><Pill s={r.status} />{r.reply ? <small>{r.reply}</small> : null}</td>
      <td>{r.status === 'new' && <button className="btn t" onClick={() => cpost(`/api/cp/reorders/${r.id}/withdraw`, {}).then(reR, e => setMsg(e.message))}>Withdraw</button>}</td></tr>)}</tbody></table></div></div> : null}</>;
}

const fyNow = () => { const d = new Date(); const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-${String((y + 1) % 100).padStart(2, '0')}`; };
function CDocs({ me }: { me: any }) {
  const { d: tds, reload } = useC<any[]>('/api/cp/tds'); const { d: conf, reload: reC } = useC<any[]>('/api/cp/confirmations'); const { d: docs, reload: reD } = useC<any[]>('/api/cp/docs'); const { d: opts } = useC<any>('/api/cp/pay/options');
  const [f, setF] = useState<any>(null); const [file, setFile] = useState<File | null>(null); const [c, setC] = useState<any>(null); const [up, setUp] = useState<any>(null); const [msg, setMsg] = useState(''); const [done, setDone] = useState('');
  const send16a = async () => { setMsg(''); try { if (!file) throw new Error('Attach the Form 16A (PDF or picture)');
      const r = await cpost('/api/cp/tds', { ...f, bills: Object.entries(f.on).filter(([, v]) => Number(v) > 0).map(([bill, v]) => ({ bill, tds: Number(v) })), file: await asData(file), name: file.name }); setDone(r.message); setF(null); setFile(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const answer = async (agree: boolean) => { setMsg(''); try { await cpost(`/api/cp/confirmations/${c.id}`, agree ? { agree: true } : { ...c, agree: false }); setC(null); reC(); } catch (e: any) { setMsg(e.message); } };
  const upload = async () => { setMsg(''); try { if (!up.file) throw new Error('Choose the file'); const r = await cpost('/api/cp/docs', { title: up.title, kind: up.kind, file: await asData(up.file), name: up.file.name }); setDone(r.message); setUp(null); reD(); } catch (e: any) { setMsg(e.message); } };
  const fetchDoc = async (id: string) => { try { const r = await cget(`/api/cp/docs/${id}/file`); saveFile(r.name, r.file, r.mime); } catch (e: any) { setMsg(e.message); } };
  return <>{done && <div className="cd note ok">{done}</div>}
    {conf?.filter(k => k.status === 'sent').map(k => <div key={k.id} className="cd"><h2 data-sn="26">Please Confirm Your Balance</h2><p className="note">Our books show {k.our_balance >= 0 ? `you owe us ${rs(k.our_balance)}` : `we owe you ${rs(-k.our_balance)}`} as on {ddmmyyyy(k.as_on)}.</p>
      {c?.id === k.id ? <><div className="fg"><label className="fld"><span>Balance in Your Books ₹ (you owe us)</span><input className="in num" autoFocus value={c.their_balance} onChange={e => setC({ ...c, their_balance: e.target.value })} /></label>
        <label className="fld wide"><span>What Makes the Difference</span><input className="in" value={c.note} onChange={e => setC({ ...c, note: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setC(null)}>Close</button><button className="btn p" onClick={() => answer(false)}>Send My Figure</button></div></>
        : <div className="foot"><button className="btn" onClick={() => { setMsg(''); setC({ id: k.id, their_balance: '', note: '' }); }}>It Is Different</button><span className="r"></span><button className="btn p" onClick={() => { setC({ id: k.id }); cpost(`/api/cp/confirmations/${k.id}`, { agree: true }).then(reC, e => setMsg(e.message)); }}>I Confirm</button></div>}</div>)}
    {me.show.tds && <div className="cd"><h2 data-sn="27">TDS Certificates (Form 16A)</h2><p className="note">Deducted TDS on our bills? Send the Form 16A here so we close those bills short by the TDS.</p>
      {f ? <><div className="fg"><label className="fld"><span>Financial Year</span><input className="in" autoFocus value={f.fy} onChange={e => setF({ ...f, fy: e.target.value })} /></label>
        <label className="fld"><span>Quarter</span><select className="in" value={f.quarter} onChange={e => setF({ ...f, quarter: e.target.value })}>{['Q1', 'Q2', 'Q3', 'Q4'].map(q => <option key={q}>{q}</option>)}</select></label>
        <label className="fld"><span>Certificate No</span><input className="in" value={f.cert_no} onChange={e => setF({ ...f, cert_no: e.target.value })} /></label><label className="fld"><span>Your TAN</span><input className="in" value={f.tan} onChange={e => setF({ ...f, tan: e.target.value.toUpperCase() })} /></label>
        <label className="fld"><span>Section</span><input className="in" placeholder="393" value={f.section} onChange={e => setF({ ...f, section: e.target.value })} /></label><label className="fld"><span>Amount Paid ₹</span><input className="in num" value={f.amount_paid} onChange={e => setF({ ...f, amount_paid: e.target.value })} /></label>
        <label className="fld"><span>TDS ₹</span><input className="in num" value={f.tds} onChange={e => setF({ ...f, tds: e.target.value })} /></label>
        <label className="fld wide"><span>Form 16A File</span><input className="in" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => setFile(e.target.files?.[0] ?? null)} /></label></div>
        {opts?.bills?.length ? <div className="tw"><table className="rp grid"><thead><tr><th>Bill the TDS Is On</th><th className="num">Due</th><th className="num">TDS ₹</th></tr></thead><tbody>{opts.bills.map((b: any) => <tr key={b.bill}><td>{b.bill}</td><td className="num">{amt(b.amount)}</td>
          <td><input className="in num" aria-label={'tds ' + b.bill} value={f.on[b.bill] ?? ''} onChange={e => setF({ ...f, on: { ...f.on, [b.bill]: e.target.value } })} /></td></tr>)}</tbody></table></div> : null}<Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={send16a}>Send Form 16A</button></div></>
        : <div className="foot"><span className="r"></span><button className="btn p" onClick={() => { setMsg(''); setF({ fy: fyNow(), quarter: 'Q1', cert_no: '', tan: '', section: '', amount_paid: '', tds: '', on: {} }); }}>Send Form 16A</button></div>}
      {tds?.length ? <div className="tw"><table className="rp"><thead><tr><th>Sent</th><th>Year · Quarter</th><th>Certificate</th><th className="num">TDS</th><th>Status</th></tr></thead><tbody>{tds.map(t => <tr key={t.id}><td>{ddmmyyyy(t.sent_on)}<small>{t.number}</small></td><td>{t.fy} {t.quarter}</td><td className="mono">{t.cert_no}</td><td className="num">{amt(t.tds)}</td>
        <td><Pill s={t.status} />{t.reason ? <small>{t.reason}</small> : t.voucher ? <small>{t.voucher}</small> : null}</td></tr>)}</tbody></table></div> : null}</div>}
    <div className="cd"><h2 data-sn="28">Documents</h2>{up ? <><div className="fg"><label className="fld"><span>Title</span><input className="in" autoFocus value={up.title} onChange={e => setUp({ ...up, title: e.target.value })} /></label>
        <label className="fld"><span>Kind</span><select className="in" value={up.kind} onChange={e => setUp({ ...up, kind: e.target.value })}>{Object.entries(KINDS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld wide"><span>File (PDF or picture, up to 5 MB)</span><input className="in" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => setUp({ ...up, file: e.target.files?.[0] ?? null })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setUp(null)}>Close</button><button className="btn p" onClick={upload}>Upload</button></div></>
      : <div className="foot"><span className="r"></span><button className="btn" onClick={() => { setMsg(''); setUp({ title: '', kind: 'po', file: null }); }}>Upload a Document</button></div>}
      <div className="tw"><table className="rp"><tbody>{docs?.length ? docs.map(x => <tr key={x.id} className="click" tabIndex={0} onClick={() => fetchDoc(x.id)} onKeyDown={rowKey(() => fetchDoc(x.id))}><td><b>{x.title}</b><small>{x.kind_name} · {x.file_name}</small></td><td>{x.direction === 'to_customer' ? 'From us' : 'From you'}</td><td>{ddmmyyyy(x.added_on)}</td></tr>)
        : <tr><td className="empty">No documents yet.</td></tr>}</tbody></table></div></div></>;
}

function CDisputes() {
  const { d, reload } = useC<any[]>('/api/cp/disputes'); const [sel, setSel] = useState<any>(null); const [text, setText] = useState(''); const [msg, setMsg] = useState('');
  const act = async (url: string, body: any) => { setMsg(''); try { await cpost(url, body); setText(''); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  if (!d) return null;
  return <>{sel && <div className="cd"><h2 data-sn="29">{sel.number} · {sel.bill_name} · {sel.reason_name} {rs(sel.amount)}</h2><div className="tw"><table className="rp"><tbody>{sel.messages.map((m: any, i: number) => <tr key={i}><td><b>{m.by === 'staff' ? `${m.name} (us)` : m.name}</b><small>{new Date(m.at).toLocaleString('en-IN')}</small></td><td className="wr">{m.text}</td></tr>)}</tbody></table></div>
      {sel.credit_no && <p className="note ok">Settled by credit note {sel.credit_no}.</p>}
      {['open', 'answered'].includes(sel.status) && <div className="fg"><label className="fld wide"><span>Your Message</span><textarea className="in" rows={3} autoFocus value={text} onChange={e => setText(e.target.value)} /></label></div>}<Err msg={msg} />
      <div className="foot">{['open', 'answered'].includes(sel.status) && <button className="btn" onClick={() => act(`/api/cp/disputes/${sel.id}/withdraw`, {})}>Withdraw</button>}<span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
        {['open', 'answered'].includes(sel.status) && <button className="btn p" onClick={() => act(`/api/cp/disputes/${sel.id}/reply`, { text })}>Send</button>}</div></div>}
    <div className="cd"><h2 data-sn="30">Disputes</h2><p className="note">To raise one, open the invoice (Invoices tab) and choose Dispute. We do not remind you about a bill while its dispute is open.</p>
      <div className="tw"><table className="rp"><thead><tr><th>Dispute</th><th>Bill</th><th>About</th><th className="num">Amount</th><th>Status</th></tr></thead><tbody>{d.length ? d.map(x => <tr key={x.id} className="click" tabIndex={0} onClick={() => { setMsg(''); setSel(x); }} onKeyDown={rowKey(() => setSel(x))}>
        <td className="mono">{x.number}<small>{ddmmyyyy(x.raised_on)}</small></td><td>{x.bill_name}</td><td>{x.reason_name}</td><td className="num">{amt(x.amount)}</td><td><Pill s={x.status} />{x.outcome ? <small>{x.outcome}</small> : null}</td></tr>) : <tr><td colSpan={5} className="empty">No disputes.</td></tr>}</tbody></table></div></div></>;
}

function CSupport() {
  const { d, reload } = useC<any[]>('/api/cp/tickets'); const [sel, setSel] = useState<any>(null); const [f, setF] = useState<any>(null); const [text, setText] = useState(''); const [msg, setMsg] = useState('');
  const open = (id: string) => cget('/api/cp/tickets/' + id).then(x => { setSel(x); setF(null); setText(''); }, e => setMsg(e.message));
  const run = async (fn: () => Promise<any>, after?: (r: any) => void) => { setMsg(''); try { const r = await fn(); reload(); after?.(r); } catch (e: any) { setMsg(e.message); } };
  if (!d) return null;
  return <>{f && <div className="cd"><h2 data-sn="31">Raise a Ticket</h2><div className="fg"><label className="fld wide"><span>Subject</span><input className="in" autoFocus value={f.subject} onChange={e => setF({ ...f, subject: e.target.value })} /></label>
      <label className="fld wide"><span>What Happened</span><textarea className="in" rows={4} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></label></div><Err msg={msg} />
      <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => cpost('/api/cp/tickets', f), r => { setF(null); open(r.id); })}>Raise Ticket</button></div></div>}
    {sel && <div className="cd"><h2 data-sn="32">{sel.number} · {sel.subject}</h2><p><span className="pill info">{sel.state}</span></p><div className="tw"><table className="rp"><tbody>{sel.messages.map((m: any, i: number) => <tr key={i}><td><b>{m.author}</b><small>{m.at}</small></td><td className="wr">{m.body}</td></tr>)}</tbody></table></div>
      {sel.status !== 'closed' && <div className="fg"><label className="fld wide"><span>Your Reply</span><textarea className="in" rows={3} value={text} onChange={e => setText(e.target.value)} /></label></div>}<Err msg={msg} />
      <div className="foot">{['new', 'open', 'pending', 'on_hold'].includes(sel.status) && <button className="btn" onClick={() => run(() => cpost(`/api/cp/tickets/${sel.id}/solved`, {}), () => open(sel.id))}>It Is Solved</button>}<span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
        {sel.status !== 'closed' && <button className="btn p" onClick={() => run(() => cpost(`/api/cp/tickets/${sel.id}/reply`, { body: text }), () => open(sel.id))}>Send Reply</button>}</div></div>}
    <div className="cd"><h2 data-sn="33">Your Tickets</h2><div className="foot"><span className="r"></span><button className="btn p" onClick={() => { setMsg(''); setSel(null); setF({ subject: '', description: '' }); }}>Raise a Ticket</button></div>
      <div className="tw"><table className="rp"><thead><tr><th>Ticket</th><th>Subject</th><th>Updated</th><th>Status</th></tr></thead><tbody>{d.length ? d.map(t => <tr key={t.id} className="click" tabIndex={0} onClick={() => open(t.id)} onKeyDown={rowKey(() => open(t.id))}><td className="mono">{t.number}</td><td>{t.subject}</td><td>{t.updated}</td><td><span className="pill info">{t.state}</span></td></tr>)
        : <tr><td colSpan={4} className="empty">No tickets.</td></tr>}</tbody></table></div></div></>;
}

function CMe({ me }: { me: any }) {
  const { d: users, reload } = useC<any[]>('/api/cp/users'); const [pw, setPw] = useState({ old: '', password: '', again: '' }); const [u, setU] = useState<any>(null); const [link, setLink] = useState(''); const [msg, setMsg] = useState(''); const [done, setDone] = useState('');
  const change = async () => { setMsg(''); setDone(''); try { if (pw.password !== pw.again) throw new Error('The two new passwords are not the same'); await cpost('/api/cp/password', pw); setPw({ old: '', password: '', again: '' }); setDone('Password changed. Other sign-ins were ended.'); } catch (e: any) { setMsg(e.message); } };
  const add = async () => { setMsg(''); try { const r = await cpost('/api/cp/users', u); setLink(`${location.origin}${location.pathname}${r.invite_path}`); setU(null); reload(); } catch (e: any) { setMsg(e.message); } };
  return <>{done && <div className="cd note ok">{done}</div>}
    <div className="cd"><h2 data-sn="34">Change Password</h2><div className="fg"><label className="fld"><span>Present Password</span><input className="in" type="password" value={pw.old} onChange={e => setPw({ ...pw, old: e.target.value })} /></label>
      <label className="fld"><span>New Password</span><input className="in" type="password" value={pw.password} onChange={e => setPw({ ...pw, password: e.target.value })} /></label><label className="fld"><span>New Password Again</span><input className="in" type="password" value={pw.again} onChange={e => setPw({ ...pw, again: e.target.value })} /></label></div>
      {!u && <Err msg={msg} />}<div className="foot"><span className="r"></span><button className="btn p" onClick={change}>Change Password</button></div></div>
    <div className="cd"><h2 data-sn="35">People of {me.customer}</h2><div className="tw"><table className="rp"><tbody>{users?.map(x => <tr key={x.id}><td><b>{x.name}</b><small>{x.email}</small></td><td>{x.is_admin ? 'Administrator' : 'User'}</td><td><Pill s={x.status} />{!x.signed_up && x.status === 'active' ? <small>not signed up yet</small> : null}</td><td>{x.last_login ?? ''}</td>
      <td>{me.is_admin && x.status === 'active' && x.email !== me.email && <button className="btn t" onClick={() => cpost(`/api/cp/users/${x.id}/disable`, {}).then(reload, e => setMsg(e.message))}>Remove</button>}</td></tr>)}</tbody></table></div>
      {link && <div className="fg one"><label className="fld"><span>Send this link to the new person (works 7 days, once)</span><input className="in" readOnly value={link} onFocus={e => e.target.select()} /></label></div>}
      {u && <><div className="fg"><label className="fld"><span>Name</span><input className="in" autoFocus value={u.name} onChange={e => setU({ ...u, name: e.target.value })} /></label><label className="fld"><span>E-mail</span><input className="in" type="email" value={u.email} onChange={e => setU({ ...u, email: e.target.value })} /></label></div><Err msg={msg} /></>}
      {me.is_admin && <div className="foot"><span className="r"></span>{u ? <><button className="btn" onClick={() => setU(null)}>Close</button><button className="btn p" onClick={add}>Add Person</button></> : <button className="btn" onClick={() => { setMsg(''); setLink(''); setU({ name: '', email: '' }); }}>Add a Colleague</button>}</div>}</div></>;
}
