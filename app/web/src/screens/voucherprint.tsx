// PRN-06 VP01 Voucher Print: a receipt, payment, journal or contra voucher on paper, in the default print template's look.
import { useEffect, useState } from 'react';
import { useLoad, ddmmyyyy } from '../lib/ui';
import { imgUrl, type PrintTpl } from '../lib/printtpl';
import { SendPanel } from './sendpanel';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const addrOf = (x: any) => typeof x === 'string' ? [x] : [x?.line1 || x?.address, x?.line2, [x?.city, x?.pin].filter(Boolean).join(' - ')].filter(Boolean) as string[];
const MODE: Record<string, string> = { cheque: 'Cheque', dd: 'Demand draft', neft: 'NEFT', rtgs: 'RTGS', imps: 'IMPS', upi: 'UPI', card: 'Card', ecs: 'ECS', cash: 'Cash' };

export function VoucherSheet({ v }: { v: any }) {
  const tpl: PrintTpl = v.template; const T = tpl.layout, show = T.show; const logo = show.logo ? imgUrl(tpl, 'logo') : '', sign = show.signature ? imgUrl(tpl, 'signature') : '';
  const RP = v.kind === 'receipt' || v.kind === 'payment'; const us = v.us; const ins = v.instrument;
  return <div className={`inv vp pt-${T.accent} pt-f-${T.font} pt-s-${T.size}`}>
    <div className="inv-h"><div className="inv-from">{logo && <img className="inv-logo" src={logo} alt="" />}<div><b className="inv-co">{us.trade || us.name}</b>{us.trade && us.name && us.trade !== us.name && <div>{us.name}</div>}
      {addrOf(us.address || {}).map((x, i) => <div key={i}>{x}</div>)}{show.contact && (us.phone || us.email) && <div>{[us.phone, us.email].filter(Boolean).join(' · ')}</div>}{us.gstin && <div>GSTIN {us.gstin}</div>}</div></div>
      <div className="inv-t">{v.status === 'cancelled' && <div className="inv-copy">Cancelled</div>}<b className="inv-title">{v.title}</b><div>No. <b className="code">{v.number}</b></div><div>Date {ddmmyyyy(v.date)}</div>{v.ref_no && <div>Ref. {v.ref_no}</div>}</div></div>
    {RP && v.party && <div className="inv-p"><div><span>{v.kind === 'receipt' ? 'Received with thanks from' : 'Paid to'}</span><b>{v.party.name}</b>{v.party.address && <div>{v.party.address}</div>}{v.party.gstin && <div>GSTIN {v.party.gstin}</div>}</div>
      <div><span>{v.kind === 'receipt' ? 'Received in' : 'Paid from'}</span><b>{v.via.join(', ')}</b>{ins && <div>{MODE[ins.mode] || ins.mode}{ins.instrument_no ? ' No. ' + ins.instrument_no : ''}{ins.instrument_date ? ' dated ' + ddmmyyyy(ins.instrument_date) : ''}</div>}</div></div>}
    <table className="rp inv-l"><thead><tr><th>Account</th><th>Particulars</th><th className="num">Debit ₹</th><th className="num">Credit ₹</th></tr></thead>
      <tbody>{v.lines.map((l: any) => <tr key={l.line_no}><td>{l.ledger}</td><td>{l.narration || ''}{l.bills.filter((b: any) => b.ref_type !== 'on_account').map((b: any) => <small key={b.bill}>{b.ref_type === 'advance' ? 'Advance' : b.ref_type === 'new' ? 'New ref.' : 'Against'} {b.bill}: ₹{f2(b.amount)}</small>)}
        {l.instrument?.favouring && <small>Favouring {l.instrument.favouring}</small>}</td><td className="num">{l.dr ? f2(l.dr) : ''}</td><td className="num">{l.cr ? f2(l.cr) : ''}</td></tr>)}</tbody>
      <tfoot><tr className="tot"><td colSpan={2}>Total</td><td className="num">{f2(v.total)}</td><td className="num">{f2(v.total)}</td></tr></tfoot></table>
    <div className="inv-f"><div><p><b>{RP ? (v.kind === 'receipt' ? 'Amount received' : 'Amount paid') : 'Amount'}: ₹{f2(v.amount)}</b></p><p><b>Amount in words:</b> {v.words}</p>{v.narration && <p><b>Narration:</b> {v.narration}</p>}
      {v.kind === 'receipt' && ins?.mode === 'cheque' && <p className="note">Subject to realisation of the cheque.</p>}</div></div>
    <div className="vp-sign"><div>Prepared by{v.made_by ? <><br /><b>{v.made_by}</b></> : null}</div><div>Checked by</div><div>{v.kind === 'payment' ? 'Receiver’s signature' : 'Approved by'}</div>
      <div>For {us.trade || us.name}{sign ? <div className="inv-sign"><img src={sign} alt="" /></div> : <><br /><br /></>}{T.signatory && <div><b>{T.signatory}</b></div>}Authorised Signatory</div></div>
    {show.footer && T.footer && <div className="inv-foot">{T.footer}</div>}
  </div>;
}

export function VoucherPrint({ go, toast }: Ctx) {
  const [id] = useState(() => sessionStorage.getItem('nm_voucher_print'));
  const { data: v, err } = useLoad<any>(id ? `/api/vouchers/${id}/print` : null);
  // FLW-09: a customer's receipt goes to them by email (PDF) or WhatsApp; "Save and Send" on RV01 opens this straight away.
  const [mail, setMail] = useState(() => sessionStorage.getItem('nm_voucher_send') === id && !!id);
  useEffect(() => { sessionStorage.removeItem('nm_voucher_send'); }, []);
  const sendable = v?.kind === 'receipt' && v?.status === 'posted' && !!v?.party;
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.altKey && (e.key === 'm' || e.key === 'M') && sendable) { e.preventDefault(); setMail(true); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [sendable]);
  if (!id) return <div className="cd empty">Open a voucher (Receipt, Payment, Journal or Contra) and press Print.</div>;
  if (err) return <div className="cd empty">{err}</div>;
  if (!v) return <div className="cd empty">Loading…</div>;
  const back = ({ receipt: 'RV01', payment: 'PV01', contra: 'CV01' } as Record<string, string>)[v.kind] || 'JV01';
  return <>
    <div className="path no-print">Accounting › Vouchers › <b>{v.number}</b></div>
    <div className="ph no-print"><div><h1>{v.title} {v.number}</h1><p>{v.status === 'cancelled' ? <span className="pill bad">Cancelled</span> : <span className="pill ok">Posted</span>}</p></div>
      <div className="tools"><button className="btn" onClick={() => go(back)}>Back</button>{sendable && <button className="btn" onClick={() => setMail(true)} title="Alt+M">Email or WhatsApp</button>}<button className="btn p" onClick={() => window.print()}>Print</button></div></div>
    {sendable && mail && <SendPanel title={`Receipt ${v.number} to ${v.party.name}`} url={`/api/mail/receipt/${v.id}`} kind="receipt" share={{ voucher_id: v.id }} toast={toast} onClose={() => setMail(false)} sn="1" />}
    <div className="pt-paper pt-p-a4"><VoucherSheet v={v} /></div>
  </>;
}
