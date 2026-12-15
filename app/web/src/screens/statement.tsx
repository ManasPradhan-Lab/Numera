// FLW-08 SOA1 Statement of Account: a customer's or supplier's account for a period as it goes to them, with the bills
// still open. Print it, download the PDF, email it from Numera or share it on WhatsApp.
import { useEffect, useMemo, useState } from 'react';
import { useLoad, ddmmyyyy, send } from '../lib/ui';
import { usePeriod, PeriodBar, plain, money, download } from '../lib/report';
import { SendPanel } from './sendpanel';
import { UpiQr } from './invoice';
import type { Ctx } from '../shell/Shell';

export const openStatement = (ledgerId: string, go: (c: string) => void) => { sessionStorage.setItem('nm_statement', ledgerId); go('SOA1'); };

/** FLW-10 Month-end: statements to every customer with a balance, in one go. */
function SendAll({ from, upto, toast, onClose }: { from: string; upto: string; toast: (m: string) => void; onClose: () => void }) {
  const { data, reload } = useLoad<any>(`/api/mail/statements?upto=${upto}`);
  const [off, setOff] = useState<Set<string>>(new Set()); const [busy, setBusy] = useState(false); const [res, setRes] = useState<any>(null);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  if (!data) return <div className="cd no-print"><p className="note cd-pad">Loading…</p></div>;
  const ready = data.rows.filter((r: any) => r.email && !off.has(r.id));
  const flip = (id: string) => { const n = new Set(off); if (n.has(id)) n.delete(id); else n.add(id); setOff(n); };
  const go = async () => { setBusy(true); try { const r = await send('POST', '/api/mail/statements', { from, upto, ids: ready.map((x: any) => x.id) }); setRes(r); toast(`${r.sent} statement${r.sent === 1 ? '' : 's'} emailed`); reload(); } catch (e: any) { toast(e.message); } finally { setBusy(false); } };
  return <div className="cd no-print mail-panel"><h2 data-sn="4">Send statements to all customers with a balance · {ddmmyyyy(from)} to {ddmmyyyy(upto)}</h2>
    {!data.configured && <p className="note cd-pad">Set up the mail server first (Settings › Setup › Email Settings, ML01).</p>}
    <div className="tw"><table className="rp"><thead><tr><th>Send</th><th>Customer</th><th>Email</th><th className="num">Balance ₹</th><th>Last sent</th></tr></thead><tbody>
      {data.rows.map((r: any) => <tr key={r.id}><td><input type="checkbox" aria-label={'Send to ' + r.name} disabled={!r.email} checked={!!r.email && !off.has(r.id)} onChange={() => flip(r.id)} /></td>
        <td>{r.name}</td><td>{r.email || <span className="muted">No email saved</span>}</td><td className="num">{money(r.closing)}</td><td>{ddmmyyyy(r.last_sent)}</td></tr>)}
      {!data.rows.length && <tr><td colSpan={5} className="empty">No customer has a balance on {ddmmyyyy(upto)}.</td></tr>}</tbody></table></div>
    {res && <p className="note cd-pad">{res.sent} sent{res.failed ? `, ${res.failed} not sent (${res.errors.slice(0, 3).join('; ')})` : ''}{res.no_email.length ? `; no email for ${res.no_email.length}` : ''}.</p>}
    <div className="foot esc"><span className="r">{ready.length} of {data.rows.length} will get the statement PDF</span><button className="btn" onClick={onClose}>Close</button>
      <button className="btn p" disabled={busy || !ready.length || !data.configured} onClick={go}>{busy ? 'Sending…' : `Send ${ready.length} Statements`}</button></div>
  </div>;
}

export function Statement({ toast }: Ctx) {
  const { p, setP, qs, ready } = usePeriod();
  const { data: ledgers } = useLoad<any[]>('/api/ledgers');
  const parties = useMemo(() => (ledgers || []).filter(l => ['sd', 'sc'].includes(l.group_code) || l.party_type), [ledgers]);
  const byName = useMemo(() => new Map(parties.map(l => [l.name.toLowerCase(), l])), [parties]);
  const [id, setId] = useState(() => sessionStorage.getItem('nm_statement') || ''); const [name, setName] = useState('');
  const { data: s, err } = useLoad<any>(ready && id ? `/api/statements/${id}?${qs}` : null);
  const [mail, setMail] = useState(false); const [all, setAll] = useState(false);
  useEffect(() => setMail(false), [id]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.altKey && (e.key === 'm' || e.key === 'M') && s) { e.preventDefault(); setMail(true); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [s]);
  const shown = name || (s?.party.name ?? '');
  const pick = (v: string) => { setName(v); const l = byName.get(v.trim().toLowerCase()); if (l) { setId(l.id); sessionStorage.setItem('nm_statement', l.id); } };
  const owe = s && (s.side === 'customer' ? s.closing > 0 : s.closing < 0);
  return <>
    <div className="path no-print">Reports › Outstanding › <b>Statement of Account</b></div>
    <div className="ph no-print"><div><h1>Statement of Account</h1><p>{s ? `${s.party.name} · ${ddmmyyyy(s.from)} to ${ddmmyyyy(s.to)} · closing ${money(s.closing) || '0.00'}` : 'Choose a customer or supplier'}</p></div>
      <PeriodBar p={p} setP={setP}>
        <label className="rp-d"><span>Customer or supplier</span><input className="in soa-pick" list="nm-soa" value={shown} onChange={e => pick(e.target.value)} onFocus={e => e.target.select()} autoFocus={!id} aria-label="Customer or supplier" /></label>
      </PeriodBar></div>
    <datalist id="nm-soa">{parties.map(l => <option key={l.id} value={l.name}>{l.group_name}</option>)}</datalist>
    {err && <p className="msg bad">{err}</p>}
    {ready && <div className="tools rp-bar no-print soa-bar">{s && <><button className="btn" onClick={() => download(`/api/statements/${id}/pdf?${qs}`, toast)}>Download PDF</button>
      <button className="btn p" onClick={() => setMail(true)} title="Alt+M">Email or WhatsApp</button></>}
      <button className="btn" onClick={() => setAll(true)} title="Month-end: every customer with a balance">Send to All Customers</button></div>}
    {all && ready && <SendAll from={p.from} upto={p.to} toast={toast} onClose={() => setAll(false)} />}
    {s && mail && <SendPanel title={`Statement of account for ${s.party.name}`} url={`/api/mail/statement/${id}`} query={`from=${s.from}&upto=${s.to}`} extra={{ from: s.from, upto: s.to }}
      kind="statement" share={{ ledger_id: id }} toast={toast} onClose={() => setMail(false)} />}
    {s && <div className="cd soa"><h2 data-sn="1">Statement of account · {s.side === 'customer' ? 'Customer' : 'Supplier'}</h2>
      <div className="soa-head"><div><span className="muted">To</span><b>{s.party.name}</b>{[s.party.address, [s.party.city, s.party.pin].filter(Boolean).join(' - ')].filter(Boolean).map((x: string, i: number) => <div key={i}>{x}</div>)}{s.party.gstin && <div>GSTIN {s.party.gstin}</div>}</div>
        <div className="r"><b>Period {ddmmyyyy(s.from)} to {ddmmyyyy(s.to)}</b><div>Made on {ddmmyyyy(s.today)}</div></div></div>
      <div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Particulars</th><th>Ref.</th><th className="num">Debit ₹</th><th className="num">Credit ₹</th><th className="num">Balance ₹</th></tr></thead>
        <tbody><tr className="grp"><td>{ddmmyyyy(s.from)}</td><td>Opening balance</td><td></td><td></td><td></td><td className="num">{money(s.opening) || '0.00'}</td></tr>
          {s.rows.map((r: any, i: number) => <tr key={i}><td>{ddmmyyyy(r.date)}</td><td>{r.what} <span className="code">{r.number}</span>{r.narration && <small>{r.narration}</small>}</td><td>{r.ref || ''}</td>
            <td className="num">{plain(r.dr)}</td><td className="num">{plain(r.cr)}</td><td className="num">{money(r.balance) || '0.00'}</td></tr>)}
          {!s.rows.length && <tr><td colSpan={6} className="empty">No entries in this period.</td></tr>}</tbody>
        <tfoot><tr className="tot"><td></td><td>Total</td><td></td><td className="num">{plain(s.debit)}</td><td className="num">{plain(s.credit)}</td><td></td></tr>
          <tr className="big"><td>{ddmmyyyy(s.to)}</td><td>Closing balance{s.closing ? (owe ? (s.side === 'customer' ? ' (due from you)' : ' (due from us)') : ' (in your favour)') : ''}</td><td></td><td></td><td></td><td className="num">{money(s.closing) || '0.00'}</td></tr></tfoot></table></div>
      {s.upi && <div className="soa-upi"><UpiQr upi={s.upi} /></div>}</div>}
    {s && s.open.length > 0 && <div className="cd"><h2 data-sn="2">Bills still open{s.overdue ? ` · ₹${plain(s.overdue)} past due` : ''}</h2>
      <div className="tw"><table className="rp"><thead><tr><th>Bill</th><th>Date</th><th>Due</th><th className="num">Amount ₹</th><th className="num">Overdue</th></tr></thead>
        <tbody>{s.open.map((b: any) => <tr key={b.bill}><td className="code">{b.bill}</td><td>{ddmmyyyy(b.date)}</td><td>{ddmmyyyy(b.due)}</td><td className="num">{plain(b.amount)} {b.side}</td><td className="num">{b.overdue ? `${b.overdue} days` : ''}</td></tr>)}</tbody></table></div>
      <p className="note cd-pad">Please tell us within 15 days if anything does not match your books.</p></div>}
  </>;
}
