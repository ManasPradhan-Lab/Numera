// FLW-01..05 Day-to-day flow (Dec 2026 research against Tally, Zoho, Busy, Odoo):
// FLW-01 next-step buttons on a document (quotation → order → challan → invoice; PO → GRN → bill), FLW-02 copy as new,
// FLW-03 voucher print (VP01: receipt, payment advice, journal, contra), FLW-04 delivery addresses (Bill to / Ship to),
// FLW-05 receive or pay straight from an invoice or bill. Plus the company letterhead on printed reports.
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, Field } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toLocaleDateString('en-CA');
const take = <T,>(k: string): T | null => { try { const s = sessionStorage.getItem(k); if (!s) return null; sessionStorage.removeItem(k); return JSON.parse(s); } catch { return null; } };
const put = (k: string, v: unknown) => sessionStorage.setItem(k, JSON.stringify(v));

// ---------- FLW-01 / FLW-02: open the next document with this one's lines, or a copy ----------
export type MakeFrom = { doc_id?: string; party: string; ship_to_id?: string; copy?: { item: string; qty: string; uqc: string; rate: string; disc: string; godown: string }[]; terms?: string; narration?: string };
const MAKE_KEY = 'nm_make_from';
export const makeFrom = (m: MakeFrom, code: string, go: Ctx['go']) => { put(MAKE_KEY, m); go(code); };
export const takeMakeFrom = () => take<MakeFrom>(MAKE_KEY);
/** Which documents can be made next from each kind (codes of the entry screens), as Tally's "Order → Delivery → Invoice" chain. */
export const NEXT: Record<string, { code: string; label: string }[]> = {
  quotation: [{ code: 'SO01', label: 'Make Sales Order' }],
  sales_order: [{ code: 'DC01', label: 'Make Delivery Challan' }, { code: 'SI01', label: 'Make Invoice' }],
  delivery_challan: [{ code: 'SI01', label: 'Make Invoice' }],
  purchase_order: [{ code: 'GR02', label: 'Receive Goods (GRN)' }, { code: 'PI01', label: 'Enter Supplier Bill' }],
  goods_receipt: [{ code: 'PI01', label: 'Enter Supplier Bill' }],
};

// ---------- FLW-05: receive or pay against a bill ----------
export type VoucherPrefill = { date?: string; narr?: string; ref?: string; lines: { ledger: string; dr?: number; cr?: number; ref_type?: string; bill?: string }[] };
const VPRE_KEY = 'nm_voucher_prefill';
export const takeVoucherPrefill = () => take<VoucherPrefill>(VPRE_KEY);
/** Open a receipt (sales) or payment (purchase) voucher filled with the party, the pending amount and the bill. */
export async function settleBill(invoiceId: string, go: Ctx['go']) {
  const [e, v] = await Promise.all([send('GET', `/api/invoices/${invoiceId}/edit`), send('GET', '/api/invoices/' + invoiceId)]);
  const S = v.kind === 'sales';
  const bill = S ? e.number : (e.ref_no || e.number);
  const pend: any[] = await send('GET', `/api/ledgers/${e.party_id}/pending-bills`);
  const p = pend.find(x => x.bill_name === bill); const due = Math.round(Math.abs(p?.pending ?? 0) * 100) / 100;
  if (!due) throw new Error(`${bill} has nothing pending: it is already settled`);
  const bank = S ? v.bank?.name || '' : '';
  put(VPRE_KEY, { date: today(), narr: S ? `Received against ${bill}` : `Paid against bill ${bill}`, lines: S
    ? [{ ledger: e.party, cr: due, ref_type: 'against', bill }, { ledger: bank, dr: due }]
    : [{ ledger: e.party, dr: due, ref_type: 'against', bill }, { ledger: bank, cr: due }] } satisfies VoucherPrefill);
  go(S ? 'RV01' : 'PV01');
}

// ---------- FLW-04: delivery addresses ----------
const BLANK_A = { id: '', label: '', name: '', gstin: '', line1: '', line2: '', city: '', pin: '', state_code: '', phone: '', is_default: false };
export function DeliveryAddresses({ ledgerId, party, toast }: { ledgerId: string; party: string; toast: (t: string) => void }) {
  const { data, reload } = useLoad<any[]>(`/api/ledgers/${ledgerId}/addresses`);
  const { data: states } = useLoad<any[]>('/api/states');
  const [f, setF] = useState<typeof BLANK_A | null>(null); const [err, setErr] = useState('');
  const set = (k: string) => (e: any) => setF({ ...f!, [k]: e.target.type === 'checkbox' ? e.target.checked : k === 'gstin' ? e.target.value.toUpperCase() : e.target.value });
  const save = async () => { try { if (f!.id) await send('PUT', '/api/party-addresses/' + f!.id, f); else await send('POST', `/api/ledgers/${ledgerId}/addresses`, f);
    toast(`Delivery address ${f!.label} saved`); setF(null); setErr(''); reload(); } catch (e: any) { setErr(e.message); } };
  const del = async (a: any) => { try { await send('DELETE', '/api/party-addresses/' + a.id); toast(`${a.label} removed`); reload(); } catch (e: any) { toast(e.message); } };
  return <div className="cd"><h2 data-sn="3">Delivery Addresses (Ship to)<span className="note" style={{ marginInlineStart: 'auto' }}>Sites and godowns of {party}</span></h2>
    {data && !data.length && !f && <p className="note">None yet. Add one when goods go somewhere other than the billing address: it prints as “Ship to” and goes on the e-invoice and e-way bill.</p>}
    {data && data.length > 0 && <div className="tw"><table className="rp"><thead><tr><th>Name</th><th>Address</th><th>GSTIN</th><th></th></tr></thead>
      <tbody>{data.map(a => <tr key={a.id}><td><b>{a.label}</b>{a.is_default && <span className="pill info" style={{ marginInlineStart: 6 }}>Default</span>}{a.name && <small>{a.name}</small>}</td>
        <td>{[a.line1, a.line2, `${a.city} - ${a.pin}`, a.state_name].filter(Boolean).join(', ')}</td><td className="code">{a.gstin || ''}</td>
        <td className="x"><button className="btn t" onClick={() => setF({ ...BLANK_A, ...a, name: a.name || '', gstin: a.gstin || '', line2: a.line2 || '', phone: a.phone || '' })}>Edit</button><button className="btn t" onClick={() => del(a)}>Remove</button></td></tr>)}</tbody></table></div>}
    {f ? <>{err && <p className="msg bad" role="alert">{err}</p>}<div className="frm">
      <Field label="Short name *" hint="e.g. Pune site, Godown 2"><input autoFocus value={f.label} onChange={set('label')} maxLength={60} /></Field>
      <Field label="Consignee name" hint="Blank: the party itself"><input value={f.name} onChange={set('name')} maxLength={120} /></Field>
      <Field label="Address line 1 *" wide><input value={f.line1} onChange={set('line1')} maxLength={120} /></Field>
      <Field label="Address line 2" wide><input value={f.line2} onChange={set('line2')} maxLength={120} /></Field>
      <Field label="City *"><input value={f.city} onChange={set('city')} maxLength={60} /></Field>
      <Field label="PIN code *"><input inputMode="numeric" value={f.pin} onChange={set('pin')} maxLength={6} /></Field>
      <Field label="State *"><select value={f.state_code} onChange={set('state_code')}><option value="">Choose…</option>{states?.map((s: any) => <option key={s.code} value={s.code}>{s.code} {s.name}</option>)}</select></Field>
      <Field label="Consignee GSTIN" hint="If the site has its own registration"><input value={f.gstin} onChange={set('gstin')} maxLength={15} /></Field>
      <Field label="Phone at site"><input value={f.phone} onChange={set('phone')} maxLength={20} /></Field>
      <label className="chkl fl w"><input type="checkbox" checked={f.is_default} onChange={set('is_default')} />Use this address by default on new documents</label></div>
      <div className="fbar"><button className="btn p" onClick={save}>Save Address</button><button className="btn" onClick={() => { setF(null); setErr(''); }}>Close</button></div></>
      : <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF({ ...BLANK_A })}>Add Delivery Address</button></div>}
  </div>;
}

/** Ship-to picker on quotations, orders, challans and invoices. The party's default address is picked unless one is set. */
export function ShipToField({ partyId, value, set }: { partyId?: string; value: string; set: (v: string) => void }) {
  const { data } = useLoad<any[]>(partyId ? `/api/ledgers/${partyId}/addresses` : null);
  useEffect(() => { if (!data) return; if (value && value !== 'none' && !data.some(a => a.id === value)) { set(''); return; } if (!value) { const d = data.find(a => a.is_default); if (d) set(d.id); } }, [data]);
  if (!partyId || !data?.length) return null;
  const a = data.find(x => x.id === value);
  return <label className="fld"><span>Ship To</span><select className="in" value={value || 'none'} onChange={e => set(e.target.value)} aria-label="Ship to address">
    <option value="none">Same as billing address</option>{data.map(x => <option key={x.id} value={x.id}>{x.label} · {x.city}</option>)}</select>
    {a && <small>{[a.line1, a.city, a.pin, 'state ' + a.state_code].join(', ')}{a.gstin ? ' · ' + a.gstin : ''}</small>}</label>;
}
export const shipId = (v: string) => v && v !== 'none' ? v : undefined;

/** "Ship to" block on a printed document. */
export function ShipToBlock({ s, label = 'Ship to' }: { s: any; label?: string }) {
  if (!s) return null;
  return <div className="inv-ship"><span>{label}</span><b>{s.name}</b><div>{s.line1 || s.address}</div>{s.line2 && <div>{s.line2}</div>}<div>{s.city} - {s.pin}</div>
    {s.gstin && <div>GSTIN {s.gstin}</div>}<div>State {s.state_name ? s.state_name + ', ' : ''}code {s.state}</div></div>;
}

// ---------- Letterhead on printed reports ----------
/** Company name, address and GSTIN at the top of every printed report (documents carry their own header). */
export function PrintHead() {
  const { data: co } = useLoad<any>('/api/company/profile');
  const { data: regs } = useLoad<any[]>('/api/gst-registrations');
  if (!co) return null;
  const a = co.address || {}; const g = (regs || []).find((r: any) => !r.valid_to) || (regs || [])[0];
  const now = new Date();
  return <div className="prt-co print-only"><b>{co.legal_name || co.name}</b>
    <span>{[a.line1, a.line2, [a.city, a.pin].filter(Boolean).join(' - '), co.state].filter(Boolean).join(', ')}</span>
    <span>{[g?.gstin && 'GSTIN ' + g.gstin, co.pan && 'PAN ' + co.pan].filter(Boolean).join(' · ')}</span>
    <span className="prt-at">Printed {ddmmyyyy(now.toLocaleDateString('en-CA'))} {now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span></div>;
}

// ---------- FLW-03 Voucher print (VP01) ----------
const VP_KEY = 'nm_voucher_print';
export const openVoucherPrint = (id: string, go: Ctx['go']) => { sessionStorage.setItem(VP_KEY, id); go('VP01'); };
const MODE: Record<string, string> = { cheque: 'Cheque', neft: 'NEFT', rtgs: 'RTGS', imps: 'IMPS', upi: 'UPI', card: 'Card', dd: 'Demand draft', other: 'Other' };

export function VoucherPrint({ go }: Ctx) {
  const id = sessionStorage.getItem(VP_KEY);
  const { data: v, err } = useLoad<any>(id ? `/api/vouchers/${id}/print` : null);
  const [copy, setCopy] = useState<'one' | 'two'>('one');
  if (!id) return <div className="cd empty">Open a receipt, payment, journal or contra voucher and choose Print.</div>;
  if (err) return <div className="cd empty">{err}</div>;
  if (!v) return <div className="cd empty">Loading…</div>;
  const back = ({ receipt: 'RV01', payment: 'PV01', contra: 'CV01' } as Record<string, string>)[v.base] || 'JV01';
  const sheet = (label: string | null) => <VoucherSheet key={label || 'one'} v={v} label={label} />;
  return <>
    <div className="path no-print">Accounting › Vouchers › <b>{v.title} {v.number}</b></div>
    <div className="ph no-print"><div><h1>{v.title} {v.number || '(draft)'}</h1><p>{v.status === 'cancelled' ? <span className="pill bad">Cancelled</span> : v.optional ? <span className="pill warn">Optional (not in the books)</span> : <span className="pill ok">Posted</span>} · ₹{f2(v.amount)}</p></div>
      <div className="tools"><button className="btn" onClick={() => go(back)}>Back</button>
        {['receipt', 'payment'].includes(v.base) && <select className="in" aria-label="Copies" value={copy} onChange={e => setCopy(e.target.value as any)}><option value="one">One copy</option><option value="two">Party copy and office copy</option></select>}
        <button className="btn p" onClick={() => window.print()}>Print</button></div></div>
    {copy === 'two' ? <>{sheet(v.base === 'receipt' ? 'Customer copy' : 'Payee copy')}{sheet('Office copy')}</> : sheet(null)}
  </>;
}

function VoucherSheet({ v, label }: { v: any; label: string | null }) {
  const co = v.company, a = co.address || {}, ins = v.instrument;
  const R = v.base === 'receipt', P = v.base === 'payment', slip = R || P;
  return <div className="inv vp">
    <div className="inv-h"><div><b className="inv-co">{co.name}</b>{co.legal_name && co.legal_name !== co.name && <div>{co.legal_name}</div>}
      {[a.line1, a.line2, [a.city, a.pin].filter(Boolean).join(' - ')].filter(Boolean).map((x: string, i: number) => <div key={i}>{x}</div>)}
      {(co.phone || co.email) && <div>{[co.phone, co.email].filter(Boolean).join(' · ')}</div>}{co.gstin && <div>GSTIN {co.gstin}</div>}</div>
      <div className="inv-t">{label && <div className="inv-copy">{label}</div>}<b className="inv-title">{v.title}</b><div>No. <b className="code">{v.number || 'Draft'}</b></div><div>Date {ddmmyyyy(v.date)}</div>{v.ref_no && <div>Ref. {v.ref_no}</div>}</div></div>
    {v.status === 'cancelled' && <p className="pill bad">CANCELLED</p>}
    {slip && v.party && <div className="inv-p"><div><span>{R ? 'Received with thanks from' : 'Paid to'}</span><b>{v.party.name}</b>{v.party.address && <div>{v.party.address}</div>}{(v.party.city || v.party.pin) && <div>{[v.party.city, v.party.pin].filter(Boolean).join(' - ')}</div>}{v.party.gstin && <div>GSTIN {v.party.gstin}</div>}</div>
      <div><span>Amount</span><b className="vp-amt">₹ {f2(v.amount)}</b><div>{v.words}</div>
        <div>{R ? 'By' : 'Through'} {ins ? `${MODE[ins.mode] || ins.mode || ''}${ins.instrument_no ? ' No. ' + ins.instrument_no : ''}${ins.instrument_date ? ' dated ' + ddmmyyyy(ins.instrument_date) : ''} · ` : ''}{v.through.join(', ')}</div></div></div>}
    <table className="rp inv-l"><thead><tr><th>#</th><th>Particulars</th><th className="num">Debit ₹</th><th className="num">Credit ₹</th></tr></thead>
      <tbody>{v.lines.map((l: any) => <tr key={l.line_no}><td>{l.line_no}</td><td><b>{l.ledger}</b>{l.narration && <small>{l.narration}</small>}
        {l.bills.map((b: any, i: number) => <small key={i}>{b.ref_type === 'against' ? 'Against' : b.ref_type === 'advance' ? 'Advance' : b.ref_type === 'on_account' ? 'On account' : 'New ref.'} {b.bill_name}{b.bill_date ? ' dated ' + ddmmyyyy(b.bill_date) : ''}: ₹{f2(b.amount)}</small>)}
        {l.bank && (l.bank.instrument_no || l.bank.mode) && <small>{MODE[l.bank.mode] || l.bank.mode} {l.bank.instrument_no}{l.bank.instrument_date ? ' · ' + ddmmyyyy(l.bank.instrument_date) : ''}{l.bank.favouring ? ' · favouring ' + l.bank.favouring : ''}</small>}</td>
        <td className="num">{l.dr ? f2(l.dr) : ''}</td><td className="num">{l.cr ? f2(l.cr) : ''}</td></tr>)}</tbody>
      <tfoot><tr className="tot"><td></td><td>Total</td><td className="num">{f2(v.lines.reduce((s: number, l: any) => s + (l.dr || 0), 0))}</td><td className="num">{f2(v.lines.reduce((s: number, l: any) => s + (l.cr || 0), 0))}</td></tr></tfoot></table>
    {!slip && <p><b>Amount in words:</b> {v.words}</p>}
    {v.narration && <p><b>Narration:</b> {v.narration}</p>}
    {R && ins?.mode === 'cheque' && <p className="note">Subject to realisation of the cheque.</p>}
    <div className="vp-sign">{[...(P ? ['Receiver’s signature'] : []), 'Prepared by', 'Checked by'].map(x => <div key={x}><div className="vp-gap" /><div>{x}</div></div>)}
      <div className="vp-for"><div>For {co.name}</div><div className="vp-gap" /><div>Authorised Signatory</div></div></div>
  </div>;
}
