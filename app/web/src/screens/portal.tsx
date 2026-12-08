// The customer's own page (SAL-13), opened from a private link without signing in: what is due, pay by UPI, statement,
// invoices, and "I have paid". Also PRT1 Customer Portal (make and withdraw links) and PRT2 Payments Reported.
import { useState, useEffect } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import type { Ctx } from '../shell/Shell';
import { PortalSubscriptions } from './subsportal';
import { PortalRentals } from './rentpublic';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const TYPE: Record<string, string> = { sales: 'Invoice', receipt: 'Payment received', creditnote: 'Credit note', debitnote: 'Debit note', journal: 'Adjustment', payment: 'Refund' };
const MODES: Record<string, string> = { upi: 'UPI', neft: 'NEFT', rtgs: 'RTGS', imps: 'IMPS', cheque: 'Cheque', cash: 'Cash', other: 'Other' };
const get = async (url: string) => { const r = await fetch(url); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not open'); return j; };

export function CustomerPortal({ token }: { token: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [inv, setInv] = useState<any>(null);
  const [pay, setPay] = useState<any>(null); const [msg, setMsg] = useState(''); const [thanks, setThanks] = useState('');
  const load = () => get(`/api/portal/v/${token}`).then(setD, e => setErr(e.message));
  useEffect(() => { load(); }, [token]);
  const report = async () => {
    setMsg(''); try { const r = await fetch(`/api/portal/v/${token}/paid`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(pay) }); const j = await r.json();
      if (!r.ok) throw new Error(j.error); setThanks(j.message); setPay(null); load(); } catch (e: any) { setMsg(e.message); }
  };
  if (err) return <div className="pt-wrap"><div className="cd empty">{err}</div></div>;
  if (!d) return null;
  return <div className="pt-wrap" style={{ '--sn': '"CPT1"' } as React.CSSProperties}>
    <div className="pt-head"><div><span>Account of</span><h1>{d.customer}</h1><p>with {d.company}</p></div>
      <div className="pt-due"><span>Balance due</span><b>₹{f2(Math.max(0, d.balance))}</b>{d.pay_all && <a className="btn p" href={d.pay_all.link}>Pay All by UPI</a>}</div></div>
    {thanks && <div className="cd note ok">{thanks}</div>}
    <PortalSubscriptions token={token} />
    <PortalRentals token={token} />
    <div className="cd"><h2 data-sn="1">Bills Due</h2><div className="tw"><table className="rp"><thead><tr><th>Bill</th><th>Date</th><th>Due</th><th className="num">₹</th><th></th></tr></thead>
      <tbody>{d.bills.length ? d.bills.map((b: any) => <tr key={b.bill}><td><b>{b.bill}</b></td><td>{b.date ? ddmmyyyy(b.date) : ''}</td><td>{b.due_date ? ddmmyyyy(b.due_date) : ''}{b.overdue && <small className="neg">Overdue</small>}</td>
        <td className="num">{f2(b.amount)}</td><td className="row-act">{b.upi && <a className="btn t" href={b.upi.link}>Pay by UPI</a>}<button className="btn t" onClick={() => { setMsg(''); setThanks(''); setPay({ bill: b.bill, amount: b.amount, paid_on: new Date().toLocaleDateString('en-CA'), mode: 'upi', utr: '' }); }}>I Have Paid</button></td></tr>)
        : <tr><td colSpan={5} className="empty">Nothing due. Thank you.</td></tr>}</tbody></table></div>
      {pay && <><div className="fg"><label className="fld"><span>Amount ₹</span><input className="in num" inputMode="decimal" value={pay.amount} onChange={e => setPay({ ...pay, amount: e.target.value })} /></label>
        <label className="fld"><span>Paid On</span><DateInput className="in" value={pay.paid_on} onChange={e => setPay({ ...pay, paid_on: e.target.value })} /></label>
        <label className="fld"><span>How</span><select className="in" value={pay.mode} onChange={e => setPay({ ...pay, mode: e.target.value })}>{Object.entries(MODES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>UTR / Cheque No</span><input className="in" value={pay.utr} onChange={e => setPay({ ...pay, utr: e.target.value })} /></label></div>
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setPay(null)}>Back</button><button className="btn p" onClick={report}>Tell {d.company}</button></div></>}</div>
    {d.reported.length > 0 && <div className="cd"><h2 data-sn="2">Payments You Told Us About</h2><div className="tw"><table className="rp"><tbody>{d.reported.map((r: any, i: number) => <tr key={i}><td>{ddmmyyyy(r.paid_on)}</td><td>{r.bill_name ?? ''}</td><td className="num">{f2(r.amount)}</td>
      <td><span className={'pill ' + (r.status === 'posted' ? 'ok' : r.status === 'rejected' ? 'bad' : 'info')}>{r.status === 'posted' ? 'Received' : r.status === 'rejected' ? 'Not found, please call' : 'Being checked'}</span></td></tr>)}</tbody></table></div></div>}
    <div className="cd"><h2 data-sn="3">Invoices</h2><div className="tw"><table className="rp"><thead><tr><th>Number</th><th>Date</th><th className="num">Total ₹</th><th className="num">Due ₹</th></tr></thead>
      <tbody>{d.invoices.map((i: any) => <tr key={i.id} className="click" onClick={() => get(`/api/portal/v/${token}/invoice/${i.id}`).then(setInv, e => setErr(e.message))}><td><b>{i.number}</b></td><td>{ddmmyyyy(i.date)}</td><td className="num">{f2(i.total)}</td><td className="num">{i.due ? f2(i.due) : ''}</td></tr>)}</tbody></table></div>
      {inv && <div className="pt-inv"><h2 data-sn="4">{inv.kind === 'sales' ? 'Tax Invoice' : TYPE[inv.kind]} {inv.number} · {ddmmyyyy(inv.date)}</h2><p>{inv.supplier?.name}{inv.supplier?.gstin ? ' · GSTIN ' + inv.supplier.gstin : ''}</p>
        <div className="tw"><table className="rp"><thead><tr><th>Item</th><th>HSN/SAC</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Taxable</th><th className="num">GST</th></tr></thead>
          <tbody>{inv.lines.map((l: any, k: number) => <tr key={k}><td>{l.item}</td><td>{l.hsn}</td><td className="num">{l.qty} {l.uqc}</td><td className="num">{f2(l.rate)}</td><td className="num">{f2(l.taxable)}</td><td className="num">{f2(l.tax)}</td></tr>)}</tbody></table></div>
        <div className="foot"><span className="r">Total ₹{f2(inv.totals?.total)}{inv.due ? ` · Due ₹${f2(inv.due)}` : ''}</span>{inv.upi && <a className="btn p" href={inv.upi.link}>Pay by UPI</a>}<button className="btn" onClick={() => window.print()}>Print</button><button className="btn" onClick={() => setInv(null)}>Close</button></div></div>}</div>
    <div className="cd"><h2 data-sn="5">Statement from {ddmmyyyy(d.from)}</h2><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Entry</th><th className="num">Debit ₹</th><th className="num">Credit ₹</th><th className="num">Balance ₹</th></tr></thead>
      <tbody><tr><td>{ddmmyyyy(d.from)}</td><td>Opening balance</td><td></td><td></td><td className="num">{f2(d.opening)}</td></tr>
        {d.statement.map((s: any, i: number) => <tr key={i}><td>{ddmmyyyy(s.date)}</td><td>{TYPE[s.base_type] ?? 'Entry'} {s.number}</td><td className="num">{s.dr ? f2(s.dr) : ''}</td><td className="num">{s.cr ? f2(s.cr) : ''}</td><td className="num">{f2(s.balance)}</td></tr>)}</tbody></table></div></div>
    <p className="note pt-foot">This private link works until {ddmmyyyy(d.expires)}. Powered by Numera.</p>
  </div>;
}

const TABS: Record<string, string> = { PRT1: 'Customer Portal', PRT2: 'Payments Reported' };
export function PortalAdmin({ tab, go, toast }: Ctx) {
  const t = tab && TABS[tab] ? tab : 'PRT1';
  const { data: led } = useLoad<any[]>('/api/ledgers');
  const { data: links, reload } = useLoad<any[]>(t === 'PRT1' ? '/api/portal/links' : null);
  const { data: ns, err, reload: reN } = useLoad<any[]>(t === 'PRT2' ? '/api/portal/notices' : null);
  const [who, setWho] = useState(''); const [days, setDays] = useState(90); const [made, setMade] = useState<any>(null); const [bank, setBank] = useState('');
  const custs = (led ?? []).filter(l => l.group_name === 'Sundry Debtors'); const banks = (led ?? []).filter(l => ['Bank Accounts', 'Cash-in-Hand', 'Bank OD A/c'].includes(l.group_name));
  const url = (p: string) => location.origin + p;
  const make = async () => { try { const r = await send('POST', '/api/portal/links', { ledger_id: who, days }); setMade(r); reload(); } catch (e: any) { toast(e.message); } };
  const copy = (s: string) => navigator.clipboard?.writeText(s).then(() => toast('Link copied'), () => toast('Could not copy'));
  const act = async (u: string, b: any) => { try { await send('POST', u, b); reN(); reload(); } catch (e: any) { toast(e.message); } };
  return <div>
    <div className="path">Sales › Customers › <b>{TABS[t]}</b></div>
    <div className="ph"><div><h1>{TABS[t]}</h1><p>{t === 'PRT1' ? 'A private link for a customer to see what is due bill by bill, pay by UPI, see their statement and invoices, and tell you when they have paid. No sign-in for them; the link expires, and making a new one withdraws the old.'
      : 'Payments customers told you about on their page. Check each in the bank, then post the receipt (against the bill they chose) or reject it.'}</p></div></div>
    <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>
    {err && <div className="cd empty">{err}</div>}
    {t === 'PRT1' && <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">New Link</h2><div className="fg">
      <label className="fld"><span>Customer</span><select className="in" value={who} onChange={e => { setWho(e.target.value); setMade(null); }}><option value="">Choose…</option>{custs.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
      <label className="fld"><span>Works For</span><select className="in" value={days} onChange={e => setDays(+e.target.value)}>{[7, 30, 90, 180, 365].map(n => <option key={n} value={n}>{n} days</option>)}</select></label></div>
      {made && <div className="fg one"><label className="fld"><span>Link for {made.party} (shown once; send it on WhatsApp or e-mail)</span><input className="in" readOnly value={url(made.path)} onFocus={e => e.target.select()} /></label></div>}
      <div className="foot"><span className="r"></span>{made && <button className="btn" onClick={() => copy(url(made.path))}>Copy Link</button>}<button className="btn p" disabled={!who} onClick={make}>Make Link</button></div></div></div>
      <div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Customer</th><th>Made</th><th>Works Till</th><th className="num">Opened</th><th>Status</th><th></th></tr></thead>
        <tbody>{links?.length ? links.map(l => <tr key={l.id}><td><b>{l.party}</b><small>by {l.made_by ?? ''}</small></td><td>{ddmmyyyy(l.made_on)}</td><td>{ddmmyyyy(l.expires_on)}</td><td className="num">{l.views}<small>{l.last_seen ?? ''}</small></td>
          <td><span className={'pill ' + (l.revoked ? '' : l.expired ? 'warn' : 'ok')}>{l.revoked ? 'Withdrawn' : l.expired ? 'Expired' : 'Live'}</span></td>
          <td className="row-act">{!l.revoked && !l.expired && <button className="btn t" onClick={() => act(`/api/portal/links/${l.id}/revoke`, {})}>Withdraw</button>}</td></tr>)
          : <tr><td colSpan={6} className="empty">No links yet.</td></tr>}</tbody></table></div></div></div></div>}
    {t === 'PRT2' && ns && <div className="cd"><div className="tools rp-bar"><select className="in" value={bank} onChange={e => setBank(e.target.value)}><option value="">Money came into…</option>{banks.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></div>
      <div className="tw"><table className="rp"><thead><tr><th>Customer</th><th>Bill</th><th>Paid On</th><th>How</th><th className="num">₹</th><th>Status</th><th></th></tr></thead>
        <tbody>{ns.length ? ns.map(n => <tr key={n.id}><td><b>{n.party}</b><small>told us {n.reported_at}</small></td><td>{n.bill_name ?? 'On account'}</td><td>{ddmmyyyy(n.paid_on)}</td><td>{MODES[n.mode]}<small>{n.utr ?? ''}</small></td><td className="num">{f2(n.amount)}</td>
          <td><span className={'pill ' + (n.status === 'posted' ? 'ok' : n.status === 'rejected' ? 'bad' : 'info')}>{n.status === 'posted' ? `Posted ${n.voucher ?? ''}` : n.status === 'rejected' ? 'Rejected' : 'To check'}</span>{n.note && <small>{n.note}</small>}</td>
          <td className="row-act">{n.status === 'new' && <><button className="btn t" disabled={!bank} onClick={() => act(`/api/portal/notices/${n.id}/post`, { bank_ledger_id: bank })}>Post Receipt</button>
            <button className="btn t" onClick={() => act(`/api/portal/notices/${n.id}/reject`, { reason: 'Not received in the bank' })}>Not Received</button></>}</td></tr>)
          : <tr><td colSpan={7} className="empty">No payments reported.</td></tr>}</tbody></table></div></div>}
  </div>;
}
