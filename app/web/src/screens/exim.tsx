// EXM-01..04 Exports and imports: SB01 Shipping Bills and LUT (with packing list print), ICN1 Export Incentives,
// BRC1 Foreign Payments (export proceeds for EDPMS, import payments for IDPMS), ADV1 Advance and EPCG Licences.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { SB01: 'Shipping Bills and LUT', ICN1: 'Export Incentives', BRC1: 'Foreign Payments', ADV1: 'Advance and EPCG Licences' };
const STATE: Record<string, [string, string]> = { open: ['Open', 'mute'], due_soon: ['Due soon', 'warn'], overdue: ['Overdue', 'bad'], realised: ['Realised', 'ok'], paid: ['Paid', 'ok'], not_set: ['Value not set', 'mute'], met: ['Obligation met', 'ok'], redeemed: ['Redeemed', 'ok'], lapsed: ['Lapsed', 'bad'] };
const SCHEME: Record<string, string> = { none: 'No incentive', rodtep: 'RoDTEP', drawback: 'Duty drawback', both: 'RoDTEP and drawback' };
const today = () => new Date().toLocaleDateString('en-CA');
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ s }: { s: string }) => { const [n, k] = STATE[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;
const fc = (cur: string, n: number) => `${cur} ${(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function EximScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'SB01';
  return <div>
    <div className="path no-print">Sales › Exports › <b>{TABS[t]}</b></div>
    {t === 'SB01' && <ShippingBills {...c} />}{t === 'ICN1' && <Incentives {...c} />}{t === 'BRC1' && <Payments {...c} />}{t === 'ADV1' && <Licences {...c} />}
  </div>;
}

function Summary() {
  const { data: s } = useLoad<any>('/api/exim/summary'); if (!s) return null;
  return <section className="kp no-print">{[['LUT for the Year', s.lut ? s.lut.arn : 'Not filed'], ['Invoices Without Shipping Bill', s.no_sb], ['Proceeds Awaited', s.proceeds_due], ['Proceeds Overdue', s.proceeds_overdue]]
    .map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>;
}

// ---------- SB01 ----------
const blankSb = (r: any) => ({ voucher_id: r.voucher_id, sb_no: r.sb_no ?? '', sb_date: r.sb_date ?? r.date, port_code: r.port_code ?? '', leo_date: r.leo_date ?? '', fob_fc: r.fob_fc ?? r.invoice_fc ?? '', exch_rate: r.exch_rate ?? r.fx?.rate ?? '',
  scheme: r.scheme ?? 'none', rodtep_pct: r.rodtep_pct ?? '', drawback_pct: r.drawback_pct ?? '', origin: r.origin ?? '', licence_id: r.licence_id ?? '', packages: r.packages?.length ? r.packages : [{ marks: '', description: '', qty: '', net_kg: '', gross_kg: '', size: '' }] });
function ShippingBills({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/exim/exports'); const { data: lut, reload: relut } = useLoad<any>('/api/exim/lut'); const { data: lics } = useLoad<any[]>('/api/exim/licences');
  const [f, setF] = useState<any>(null); const [inv, setInv] = useState<any>(null); const [msg, setMsg] = useState(''); const [pk, setPk] = useState<any>(null);
  const [l, setL] = useState<any>(null);
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const open = (r: any) => { setMsg(''); setPk(null); setL(null); setInv(r); setF(blankSb(r)); };
  const save = async () => { setMsg(''); try { const r = await send('POST', '/api/exim/shipping-bills', f); toast(`Shipping bill ${f.sb_no} saved · proceeds due by ${ddmmyyyy(r.realise_by)}`); setF(null); reload(); } catch (x: any) { setMsg(x.message); } };
  const del = async () => { if (!window.confirm(`Remove shipping bill ${inv.sb_no} from ${inv.number}?`)) return; setMsg(''); try { await send('DELETE', `/api/exim/shipping-bills/${inv.id}`); toast(`Shipping bill ${inv.sb_no} removed`); setF(null); setInv(null); reload(); } catch (x: any) { setMsg(x.message); } };
  const saveLut = async () => { setMsg(''); try { const r = await send('POST', '/api/exim/lut', l); toast(`LUT for ${r.fy} saved`); setL(null); relut(); } catch (x: any) { setMsg(x.message); } };
  const fld = (k: string, label: string, p: any = {}) => <label className="fld"><span>{label}</span><input className="in" value={f[k] ?? ''} onChange={e => set(k, e.target.value)} {...p} /></label>;
  const pset = (i: number, k: string, v: any) => set('packages', f.packages.map((x: any, j: number) => j === i ? { ...x, [k]: v } : x));
  const exp = () => list && csv('Export invoices', [['Invoice', 'Date', 'Buyer', 'Currency', 'Invoice value', 'Shipping bill', 'SB date', 'Port', 'FOB', 'FOB INR', 'Realise by', 'Pending', 'Status'],
    ...list.map(r => [r.number, r.date, r.party, r.currency, r.invoice_fc, r.sb_no ?? '', r.sb_date ?? '', r.port_code ?? '', r.fob_fc ?? '', r.fob_inr ?? '', r.realise_by ?? '', r.pending_fc ?? '', r.state ?? 'no shipping bill'])]);
  if (pk) return <PackingList r={pk} close={() => setPk(null)} />;
  return <>
    <div className="ph no-print"><div><h1>Shipping Bills and LUT</h1><p>Each export invoice with its shipping bill from ICEGATE: number, port, let export order date, FOB value at the customs rate and the packing list. The date the money must come in (9 months from the shipping bill) is set from it. Keep the Letter of Undertaking for the year here so exports go out without IGST.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => { setMsg(''); setF(null); setL({ arn: '', filed_on: today(), fy: lut?.fy ?? '' }); }}>LUT for the Year</button></div></div>
    <Tabs t="SB01" go={go} /><Summary />
    {lut && !lut.current && <div className="cd no-print"><p className="note">No LUT is on file for {lut.fy}. Without it, exports must charge IGST and claim a refund. File it on the GST portal (Form GST RFD-11) and enter the ARN here.</p></div>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Invoice</th><th>Buyer</th><th className="num">Value</th><th>Shipping Bill</th><th className="num">FOB (₹)</th><th>Realise By</th><th className="num">Still to Come</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(r => <tr key={r.voucher_id} className="click" onClick={() => open(r)}><td><b>{r.number}</b><small>{ddmmyyyy(r.date)}{r.lut ? ' · under LUT' : ''}</small></td><td>{r.party}</td><td className="num">{fc(r.currency, r.invoice_fc || r.invoice_inr)}</td>
        <td>{r.sb_no ? <>{r.sb_no}<small>{r.port_code} · {ddmmyyyy(r.sb_date)}</small></> : <span className="pill warn">Not entered</span>}</td><td className="num">{r.fob_inr ? amt(r.fob_inr) : ''}</td><td>{r.realise_by ? ddmmyyyy(r.realise_by) : ''}</td>
        <td className="num">{r.id ? fc(r.currency, r.pending_fc) : ''}</td><td>{r.id ? <Pill s={r.state} /> : ''}</td></tr>)
        : <tr><td colSpan={8} className="empty">{list ? 'No export invoices yet. Make a sales invoice to an overseas customer (Sales › Sales Invoice) and it shows here.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      {lut?.luts?.length > 0 && <div className="cd"><h2 data-sn="1">Letters of Undertaking</h2><div className="tw"><table className="rp"><thead><tr><th>Year</th><th>ARN</th><th>Filed On</th><th>Valid</th></tr></thead>
        <tbody>{lut.luts.map((x: any) => <tr key={x.id}><td>{x.fy}</td><td className="mono">{x.arn}</td><td>{ddmmyyyy(x.filed_on)}</td><td>{ddmmyyyy(x.valid_from)} to {ddmmyyyy(x.valid_to)}</td></tr>)}</tbody></table></div></div>}</div>
      {l && <div className="col view"><div className="cd"><h2 data-sn="2">Letter of Undertaking</h2><div className="fg">
        <label className="fld"><span>Financial Year</span><input className="in" value={l.fy} placeholder="2026-27" onChange={e => setL({ ...l, fy: e.target.value })} /></label>
        <label className="fld"><span>ARN</span><input className="in" value={l.arn} onChange={e => setL({ ...l, arn: e.target.value })} /></label>
        <label className="fld"><span>Filed On</span><DateInput className="in" value={l.filed_on} onChange={e => setL({ ...l, filed_on: e.target.value })} /></label></div>
        <p className="note">Valid from 1 April to 31 March of the year unless you change it.</p><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setL(null)}>Close</button><button className="btn p" onClick={saveLut}>Save</button></div></div></div>}
      {f && inv && <div className="col view"><div className="cd"><h2 data-sn="3">{inv.number} <small>{inv.party} · {fc(inv.currency, inv.invoice_fc || inv.invoice_inr)}</small></h2><div className="fg">
        {fld('sb_no', 'Shipping Bill No.')}<label className="fld"><span>Shipping Bill Date</span><DateInput className="in" value={f.sb_date} onChange={e => set('sb_date', e.target.value)} /></label>
        {fld('port_code', 'Port Code', { placeholder: 'INNSA1', maxLength: 6 })}<label className="fld"><span>Let Export Order Date</span><DateInput className="in" value={f.leo_date} onChange={e => set('leo_date', e.target.value)} /></label>
        {fld('fob_fc', `FOB Value (${inv.currency})`, { inputMode: 'decimal' })}{fld('exch_rate', 'Customs Exchange Rate', { inputMode: 'decimal' })}
        <label className="fld"><span>Incentive Claimed</span><select className="in" value={f.scheme} onChange={e => set('scheme', e.target.value)}>{Object.entries(SCHEME).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        {['rodtep', 'both'].includes(f.scheme) && fld('rodtep_pct', 'RoDTEP Rate % of FOB', { inputMode: 'decimal' })}{['drawback', 'both'].includes(f.scheme) && fld('drawback_pct', 'Drawback Rate % of FOB', { inputMode: 'decimal' })}
        <label className="fld"><span>Against Licence</span><select className="in" value={f.licence_id} onChange={e => set('licence_id', e.target.value)}><option value="">None</option>{(lics ?? []).filter(x => x.status === 'open' || x.id === inv?.licence_id).map(x => <option key={x.id} value={x.id}>{x.kind === 'epcg' ? 'EPCG' : 'Advance'} {x.number}</option>)}</select></label>
        <label className="fld wide"><span>Certificate of Origin</span><input className="in" value={f.origin} onChange={e => set('origin', e.target.value)} placeholder="Number and issuing body" /></label></div>
        <h2 data-sn="4">Packing List</h2><div className="tw"><table className="rp grid"><thead><tr><th>Marks and Nos.</th><th>Description</th><th className="num">Qty</th><th className="num">Net kg</th><th className="num">Gross kg</th><th>Size</th></tr></thead>
          <tbody>{f.packages.map((p: any, i: number) => <tr key={i}>{['marks', 'description', 'qty', 'net_kg', 'gross_kg', 'size'].map(k => <td key={k}><input className="in" aria-label={k} value={p[k] ?? ''} onChange={e => pset(i, k, e.target.value)} /></td>)}</tr>)}</tbody></table></div>
        <button className="btn" onClick={() => set('packages', [...f.packages, { marks: '', description: '', qty: '', net_kg: '', gross_kg: '', size: '' }])}>Add Package Line</button>
        {inv.id && <p className="note">FOB ₹{amt(inv.fob_inr)} · proceeds due by {ddmmyyyy(inv.realise_by)} · EDPMS {inv.edpms_status}</p>}<Err msg={msg} />
        <div className="foot">{inv.id && <button className="btn" onClick={() => setPk(inv)}>Packing List</button>}{inv.id && <button className="btn" onClick={del}>Remove</button>}<span className="r"></span><button className="btn" onClick={() => { setF(null); setInv(null); }}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div>
  </>;
}

const addr = (x: any) => { const a = x?.address && typeof x.address === 'object' ? x.address : x; const t = [a?.line1 || (typeof x?.address === 'string' ? x.address : ''), a?.line2, a?.city, a?.pin].filter(Boolean).join(', '); return t ? <div>{t}</div> : null; };
function PackingList({ r, close }: { r: any; close: () => void }) {
  const t = (k: string) => r.packages.reduce((a: number, p: any) => a + (+p[k] || 0), 0);
  return <>
    <div className="ph no-print"><div><h1>Packing List</h1><p>Print or save as PDF to send with the shipping documents.</p></div><div className="tools rp-bar"><button className="btn" onClick={close}>Close</button><button className="btn p" onClick={() => window.print()}>Print</button></div></div>
    <div className="inv pk print-solo"><h2 data-sn="5">Packing List</h2>
      {/* PRN-11: exporter with IEC and GSTIN, consignee with address and country, as the shipping documents need */}
      <div className="inv-p"><div><span>Exporter</span><b>{r.exporter?.trade || r.exporter?.name}</b>{addr(r.exporter?.address?.line1 ? r.exporter.address : r.co_address)}{r.exporter?.gstin && <div>GSTIN {r.exporter.gstin}</div>}<div>IEC {r.iec || <span className="neg-t no-print">not set: add it in Company Profile</span>}</div></div>
        <div><span>Consignee</span><b>{r.buyer?.name || r.party}</b>{addr(r.buyer?.address ? r.buyer : r.buyer_contact)}{r.buyer_contact?.country && <div>{r.buyer_contact.country}</div>}</div></div>
      <p>Invoice <b>{r.number}</b> dated {ddmmyyyy(r.date)}</p>
      <p>Shipping bill {r.sb_no} dated {ddmmyyyy(r.sb_date)} · Port of loading {r.port_code}{r.origin ? ` · Certificate of origin ${r.origin}` : ''}</p>
      <table className="rp"><thead><tr><th>Marks and Nos.</th><th>Description of Goods</th><th className="num">Qty</th><th className="num">Net Weight (kg)</th><th className="num">Gross Weight (kg)</th><th>Size</th></tr></thead>
        <tbody>{r.packages.map((p: any, i: number) => <tr key={i}><td>{p.marks}</td><td>{p.description}</td><td className="num">{p.qty}</td><td className="num">{p.net_kg}</td><td className="num">{p.gross_kg}</td><td>{p.size}</td></tr>)}
          <tr className="tot"><td colSpan={2}>Total</td><td className="num">{t('qty')}</td><td className="num">{t('net_kg')}</td><td className="num">{t('gross_kg')}</td><td></td></tr></tbody></table>
    </div>
  </>;
}

// ---------- ICN1 ----------
function Incentives({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/exim/incentives'); const { data: led } = useLoad<any[]>('/api/ledgers'); const banks = (led ?? []).filter(l => ['bank', 'cash', 'bod'].includes(l.group_code));
  const [cur, setCur] = useState<any>(null); const [p, setP] = useState<any>({ kind: 'drawback', amount: '', date: today(), bank: '', ref: '' }); const [msg, setMsg] = useState('');
  const act = async (url: string, b: any, done: (r: any) => string) => { setMsg(''); try { const r = await send('POST', url, b); toast(done(r)); setCur(null); reload(); } catch (x: any) { setMsg(x.message); } };
  const exp = () => data && csv('Export incentives', [['Shipping bill', 'Date', 'Buyer', 'FOB INR', 'Scheme', 'RoDTEP', 'RoDTEP used', 'Drawback', 'Drawback received', 'Booked'], ...data.rows.map((r: any) => [r.sb_no, r.sb_date, r.party, r.fob_inr, SCHEME[r.scheme], r.rodtep_amount, r.rodtep_received, r.drawback_amount, r.drawback_received, r.incentive_voucher_id ? 'yes' : 'no'])]);
  const t = data?.totals;
  return <>
    <div className="ph"><div><h1>Export Incentives</h1><p>RoDTEP and duty drawback earned on each shipping bill, at the rate on the shipping bill. Book it as income when the let export order is given; then enter drawback as it reaches the bank, and RoDTEP scrips as they are used to pay customs duty.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!data}>Export</button></div></div>
    <Tabs t="ICN1" go={go} />
    {t && <section className="kp">{[['RoDTEP Earned', t.rodtep], ['RoDTEP Used', t.rodtep_received], ['Drawback Earned', t.drawback], ['Drawback Received', t.drawback_received], ['Not Yet Booked', t.to_book]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>₹{amt(v as number) || '0'}</b></div>)}</section>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Shipping Bill</th><th>Buyer</th><th className="num">FOB (₹)</th><th className="num">RoDTEP</th><th className="num">Used</th><th className="num">Drawback</th><th className="num">Received</th><th>Booked</th></tr></thead>
      <tbody>{data?.rows?.length ? data.rows.map((r: any) => <tr key={r.id} className="click" onClick={() => { setMsg(''); setCur(r); setP({ ...p, kind: r.drawback_amount > r.drawback_received ? 'drawback' : 'rodtep', amount: '' }); }}>
        <td><b>{r.sb_no}</b><small>{r.port_code} · {ddmmyyyy(r.sb_date)}</small></td><td>{r.party}</td><td className="num">{amt(r.fob_inr)}</td><td className="num">{amt(r.rodtep_amount)}</td><td className="num">{amt(r.rodtep_received)}</td>
        <td className="num">{amt(r.drawback_amount)}</td><td className="num">{amt(r.drawback_received)}</td><td><span className={'pill ' + (r.incentive_voucher_id ? 'ok' : 'warn')}>{r.incentive_voucher_id ? 'Booked' : 'To book'}</span></td></tr>)
        : <tr><td colSpan={8} className="empty">{data ? 'No shipping bill claims an incentive yet. Choose RoDTEP or drawback on the shipping bill.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {cur && <div className="col view"><div className="cd"><h2 data-sn="1">{cur.sb_no} <small>{cur.party} · {SCHEME[cur.scheme]}</small></h2>
        <p className="note">RoDTEP ₹{amt(cur.rodtep_amount) || '0'} at {cur.rodtep_pct}% · drawback ₹{amt(cur.drawback_amount) || '0'} at {cur.drawback_pct}% of FOB ₹{amt(cur.fob_inr)}</p>
        {cur.incentive_voucher_id && <div className="fg">
          <label className="fld"><span>What Came In</span><select className="in" value={p.kind} onChange={e => setP({ ...p, kind: e.target.value })}>{cur.drawback_amount > 0 && <option value="drawback">Drawback paid into bank</option>}{cur.rodtep_amount > 0 && <option value="rodtep">RoDTEP scrip used for customs duty</option>}</select></label>
          <label className="fld"><span>Amount</span><input className="in" inputMode="decimal" value={p.amount} onChange={e => setP({ ...p, amount: e.target.value })} /></label>
          <label className="fld"><span>Date</span><DateInput className="in" value={p.date} onChange={e => setP({ ...p, date: e.target.value })} /></label>
          {p.kind === 'drawback' ? <label className="fld"><span>Bank Account</span><select className="in" value={p.bank} onChange={e => setP({ ...p, bank: e.target.value })}><option value="">Choose…</option>{banks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
            : <label className="fld"><span>Scrip / Bill of Entry No.</span><input className="in" value={p.ref} onChange={e => setP({ ...p, ref: e.target.value })} /></label>}</div>}
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setCur(null)}>Close</button>
          {!cur.incentive_voucher_id ? <button className="btn p" onClick={() => act(`/api/exim/shipping-bills/${cur.id}/accrue`, {}, r => `Incentive booked: ${r.number}`)}>Book Incentive</button>
            : <button className="btn p" onClick={() => act(`/api/exim/shipping-bills/${cur.id}/receive`, { kind: p.kind, amount: p.amount, date: p.date, bank_ledger_id: p.bank, ref: p.ref }, r => `Entered: ${r.number}`)}>Enter</button>}</div></div></div>}</div>
  </>;
}

// ---------- BRC1 ----------
function Payments({ go, toast }: Ctx) {
  const { data: ex, reload } = useLoad<any[]>('/api/exim/exports'); const { data: im, reload: reim } = useLoad<any[]>('/api/exim/imports');
  const [side, setSide] = useState<'exports' | 'imports'>('exports'); const [cur, setCur] = useState<any>(null); const [p, setP] = useState<any>({}); const [msg, setMsg] = useState('');
  const sbs = (ex ?? []).filter(r => r.id);
  const pick = (r: any) => { setMsg(''); setCur(r); setP(side === 'exports' ? { date: today(), amount_fc: r.pending_fc, inr: '', irm: '', brc: '', ext: '' } : { currency: r.currency ?? 'USD', invoice_fc: r.invoice_fc ?? '', pay_by: r.pay_by ?? '', date: today(), amount_fc: r.pending_fc || '', inr: '', ref: '' }); };
  const run = async (fn: () => Promise<string>) => { setMsg(''); try { toast(await fn()); setCur(null); reload(); reim(); } catch (x: any) { setMsg(x.message); } };
  const fl = (k: string, label: string, q: any = {}) => <label className="fld"><span>{label}</span><input className="in" value={p[k] ?? ''} onChange={e => setP({ ...p, [k]: e.target.value })} {...q} /></label>;
  const exp = () => side === 'exports' ? ex && csv('Export proceeds', [['Shipping bill', 'Date', 'Buyer', 'Currency', 'Due', 'Realised', 'Pending', 'Realise by', 'EDPMS', 'IRM / BRC'], ...sbs.map(r => [r.sb_no, r.sb_date, r.party, r.currency, Math.max(r.invoice_fc, r.fob_fc), r.realised_fc, r.pending_fc, r.realise_by, r.edpms_status, r.realised.map((x: any) => x.irm + (x.brc ? '/' + x.brc : '')).join(' ')])])
    : im && csv('Import payments', [['Bill of entry', 'Date', 'Supplier', 'Currency', 'Invoice', 'Paid', 'Pending', 'Pay by', 'IDPMS'], ...im.map(r => [r.be_no, r.be_date, r.supplier ?? '', r.currency ?? '', r.invoice_fc ?? '', r.paid_fc, r.pending_fc, r.pay_by ?? '', r.idpms_status ?? ''])]);
  return <>
    <div className="ph"><div><h1>Foreign Payments</h1><p>Export money to come in, and import bills to pay, tracked the way the bank reports them to RBI. Each shipping bill shows in EDPMS until the bank closes it with the inward remittance (IRM) and e-BRC; each bill of entry shows in IDPMS until it is paid. Overdue items are what the bank's AD branch will ask about.</p></div>
      <div className="tools rp-bar"><select className="in" value={side} onChange={e => { setSide(e.target.value as any); setCur(null); }}><option value="exports">Export proceeds (EDPMS)</option><option value="imports">Import payments (IDPMS)</option></select><button className="btn" onClick={exp}>Export</button></div></div>
    <Tabs t="BRC1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw">{side === 'exports'
      ? <table className="rp"><thead><tr><th>Shipping Bill</th><th>Buyer</th><th className="num">Due</th><th className="num">Received</th><th className="num">Still to Come</th><th>Realise By</th><th>EDPMS</th><th>Status</th></tr></thead>
        <tbody>{sbs.length ? sbs.map(r => <tr key={r.id} className="click" onClick={() => pick(r)}><td><b>{r.sb_no}</b><small>{r.port_code} · {ddmmyyyy(r.sb_date)} · {r.number}</small></td><td>{r.party}</td><td className="num">{fc(r.currency, Math.max(r.invoice_fc, r.fob_fc))}</td><td className="num">{fc(r.currency, r.realised_fc)}</td>
          <td className="num">{fc(r.currency, r.pending_fc)}</td><td>{ddmmyyyy(r.realise_by)}{r.state !== 'realised' ? <small>{r.days_left < 0 ? `${-r.days_left} days late` : `${r.days_left} days left`}</small> : null}</td><td>{r.edpms_status.replace('_', ' ')}</td><td><Pill s={r.state} /></td></tr>)
          : <tr><td colSpan={8} className="empty">{ex ? 'No shipping bills yet. Enter them on Shipping Bills and LUT.' : 'Loading…'}</td></tr>}</tbody></table>
      : <table className="rp"><thead><tr><th>Bill of Entry</th><th>Supplier</th><th className="num">Invoice</th><th className="num">Paid</th><th className="num">To Pay</th><th>Pay By</th><th>Status</th></tr></thead>
        <tbody>{im?.length ? im.map(r => <tr key={r.id} className="click" onClick={() => pick(r)}><td><b>{r.be_no}</b><small>{r.port_code} · {ddmmyyyy(r.be_date)}</small></td><td>{r.supplier ?? ''}</td><td className="num">{r.invoice_fc ? fc(r.currency, r.invoice_fc) : ''}</td><td className="num">{r.invoice_fc ? fc(r.currency, r.paid_fc) : ''}</td>
          <td className="num">{r.invoice_fc ? fc(r.currency, r.pending_fc) : ''}</td><td>{r.pay_by ? ddmmyyyy(r.pay_by) : ''}</td><td><Pill s={r.state} /></td></tr>)
          : <tr><td colSpan={7} className="empty">{im ? 'No bills of entry yet. Enter imports on Purchase › Bill of Entry.' : 'Loading…'}</td></tr>}</tbody></table>}</div></div></div>
      {cur && side === 'exports' && <div className="col view"><div className="cd"><h2 data-sn="1">{cur.sb_no} <small>{cur.party} · {fc(cur.currency, cur.pending_fc)} still to come</small></h2>
        {cur.realised.length > 0 && <div className="tw"><table className="rp"><thead><tr><th>Date</th><th className="num">Amount</th><th className="num">₹</th><th>IRM</th><th>BRC</th></tr></thead>
          <tbody>{cur.realised.map((x: any, i: number) => <tr key={i}><td>{ddmmyyyy(x.date)}</td><td className="num">{fc(cur.currency, x.amount_fc)}</td><td className="num">{x.inr ? amt(x.inr) : ''}</td><td className="mono">{x.irm}</td><td className="mono">{x.brc ?? ''}</td></tr>)}</tbody></table></div>}
        {cur.state !== 'realised' && <div className="fg"><label className="fld"><span>Date Received</span><DateInput className="in" value={p.date} onChange={e => setP({ ...p, date: e.target.value })} /></label>
          {fl('amount_fc', `Amount (${cur.currency})`, { inputMode: 'decimal' })}{fl('inr', 'Credited in ₹', { inputMode: 'decimal' })}{fl('irm', 'IRM No.')}{fl('brc', 'e-BRC No.')}
          <label className="fld"><span>Bank Extended To</span><DateInput className="in" value={p.ext} onChange={e => setP({ ...p, ext: e.target.value })} /></label></div>}
        <p className="note">Enter the bank receipt itself in Receipts as usual; this records it against the shipping bill for EDPMS.</p><Err msg={msg} />
        <div className="foot">{cur.state !== 'realised' && <button className="btn" disabled={!p.ext} onClick={() => run(async () => { await send('POST', `/api/exim/shipping-bills/${cur.id}/edpms`, { status: 'extension', realise_by: p.ext }); return 'Extension noted'; })}>Note Extension</button>}
          <span className="r"></span><button className="btn" onClick={() => setCur(null)}>Close</button>
          {cur.state !== 'realised' && <button className="btn p" onClick={() => run(async () => { const r = await send('POST', `/api/exim/shipping-bills/${cur.id}/realise`, { date: p.date, amount_fc: p.amount_fc, inr: p.inr, irm: p.irm, brc: p.brc }); return r.state === 'realised' ? 'Fully realised: EDPMS closed' : `Entered · ${cur.currency} ${r.pending_fc} still to come`; })}>Enter Receipt</button>}</div></div></div>}
      {cur && side === 'imports' && <div className="col view"><div className="cd"><h2 data-sn="2">{cur.be_no} <small>{cur.supplier ?? ''} · assessable ₹{amt(cur.assessable)}</small></h2>
        <div className="fg">{fl('currency', 'Currency', { maxLength: 3 })}{fl('invoice_fc', 'Supplier Invoice Value', { inputMode: 'decimal' })}
          <label className="fld"><span>Pay By (blank = 6 months)</span><DateInput className="in" value={p.pay_by} onChange={e => setP({ ...p, pay_by: e.target.value })} /></label></div>
        {cur.payments.length > 0 && <div className="tw"><table className="rp"><thead><tr><th>Date</th><th className="num">Amount</th><th className="num">₹</th><th>Reference</th></tr></thead>
          <tbody>{cur.payments.map((x: any) => <tr key={x.id}><td>{ddmmyyyy(x.date)}</td><td className="num">{fc(cur.currency, x.amount_fc)}</td><td className="num">{x.inr ? amt(x.inr) : ''}</td><td>{x.ref ?? ''}</td></tr>)}</tbody></table></div>}
        {cur.invoice_fc && cur.state !== 'paid' && <div className="fg"><label className="fld"><span>Date Paid</span><DateInput className="in" value={p.date} onChange={e => setP({ ...p, date: e.target.value })} /></label>
          {fl('amount_fc', `Amount (${cur.currency})`, { inputMode: 'decimal' })}{fl('inr', 'Debited in ₹', { inputMode: 'decimal' })}{fl('ref', 'SWIFT / Remittance Ref.')}</div>}
        <Err msg={msg} />
        <div className="foot"><button className="btn" onClick={() => run(async () => { await send('PUT', `/api/exim/imports/${cur.id}`, { currency: p.currency, invoice_fc: p.invoice_fc, pay_by: p.pay_by }); return 'Saved'; })}>Save Value</button>
          <span className="r"></span><button className="btn" onClick={() => setCur(null)}>Close</button>
          {cur.invoice_fc && cur.state !== 'paid' && <button className="btn p" onClick={() => run(async () => { const r = await send('POST', `/api/exim/imports/${cur.id}/payments`, { date: p.date, amount_fc: p.amount_fc, inr: p.inr, ref: p.ref }); return r.closed ? 'Fully paid: IDPMS closed' : 'Payment entered'; })}>Enter Payment</button>}</div></div></div>}</div>
  </>;
}

// ---------- ADV1 ----------
const blankLic = () => ({ kind: 'advance', number: '', issued_on: today(), duty_saved: '', obligation: '', obligation_until: '', import_until: '', note: '' });
function Licences({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/exim/licences'); const [f, setF] = useState<any>(null); const [cur, setCur] = useState<any>(null); const [msg, setMsg] = useState('');
  const [im, setIm] = useState<any>({ date: today(), be_no: '', item: '', qty: '', value: '', duty_saved: '' });
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const fld = (k: string, label: string, p: any = {}) => <label className="fld"><span>{label}</span><input className="in" value={f[k] ?? ''} onChange={e => set(k, e.target.value)} {...p} /></label>;
  const save = async () => { setMsg(''); try { const r = await send('POST', '/api/exim/licences', f); toast(`Licence saved · export ₹${amt(r.obligation)} by ${ddmmyyyy(r.obligation_until)}`); setF(null); reload(); } catch (x: any) { setMsg(x.message); } };
  const act = async (url: string, b: any, done: string) => { setMsg(''); try { await send('POST', url, b); toast(done); setCur(null); reload(); } catch (x: any) { setMsg(x.message); } };
  const exp = () => list && csv('Licences', [['Kind', 'Number', 'Issued', 'Duty saved', 'Obligation', 'Exported', 'Shortfall', 'By', 'Status'], ...list.map(x => [x.kind, x.number, x.issued_on, x.duty_saved, x.obligation, x.fulfilled, x.shortfall, x.obligation_until, x.state])]);
  return <>
    <div className="ph"><div><h1>Advance and EPCG Licences</h1><p>Duty-free import licences and the exports they commit you to. An Advance Authorisation lets inputs in duty-free against exports within 18 months; EPCG lets machinery in duty-free against exports worth six times the duty saved within six years. Link shipping bills to a licence and the export obligation fills up; redeem it when met.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => { setMsg(''); setCur(null); setF(blankLic()); }}>New Licence</button></div></div>
    <Tabs t="ADV1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Licence</th><th>Issued</th><th className="num">Duty Saved</th><th className="num">Export Obligation</th><th className="num">Exported</th><th className="num">Met</th><th>By</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(x => <tr key={x.id} className="click" onClick={() => { setMsg(''); setF(null); setCur(x); }}><td><b>{x.number}</b><small>{x.kind === 'epcg' ? 'EPCG' : 'Advance Authorisation'}</small></td><td>{ddmmyyyy(x.issued_on)}</td>
        <td className="num">{amt(x.duty_saved)}</td><td className="num">{amt(x.obligation)}</td><td className="num">{amt(x.fulfilled)}</td><td className="num">{x.fulfilled_pct}%</td><td>{ddmmyyyy(x.obligation_until)}</td><td><Pill s={x.state} /></td></tr>)
        : <tr><td colSpan={8} className="empty">{list ? 'No licences yet. Add one with New Licence.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">New Licence</h2><div className="fg">
        <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={e => set('kind', e.target.value)}><option value="advance">Advance Authorisation</option><option value="epcg">EPCG</option></select></label>
        {fld('number', 'Authorisation No.')}<label className="fld"><span>Issued On</span><DateInput className="in" value={f.issued_on} onChange={e => set('issued_on', e.target.value)} /></label>
        {fld('duty_saved', f.kind === 'epcg' ? 'Duty Saved on Capital Goods' : 'Duty Saved (or add with each import)', { inputMode: 'decimal' })}
        {fld('obligation', f.kind === 'epcg' ? 'Export Obligation (blank = 6 x duty saved)' : 'Export Obligation (FOB ₹)', { inputMode: 'decimal' })}
        <label className="fld"><span>Imports Allowed Until</span><DateInput className="in" value={f.import_until} onChange={e => set('import_until', e.target.value)} /></label>
        <label className="fld"><span>Exports Due By</span><DateInput className="in" value={f.obligation_until} onChange={e => set('obligation_until', e.target.value)} /></label>
        <label className="fld wide"><span>Note</span><input className="in" value={f.note} onChange={e => set('note', e.target.value)} /></label></div>
        <p className="note">Blank dates follow the Foreign Trade Policy: imports within 12 months (EPCG 24), exports within 18 months (EPCG 6 years).</p><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
      {cur && !f && <div className="col view"><div className="cd"><h2 data-sn="2">{cur.number} <small>{cur.kind === 'epcg' ? 'EPCG' : 'Advance Authorisation'} · {cur.fulfilled_pct}% met</small></h2>
        <p className="note">Export ₹{amt(cur.obligation)} by {ddmmyyyy(cur.obligation_until)} · exported ₹{amt(cur.fulfilled) || '0'} · shortfall ₹{amt(cur.shortfall) || '0'}{cur.days_left >= 0 && cur.status === 'open' ? ` · ${cur.days_left} days left` : ''}</p>
        {cur.exports.length > 0 && <><h2 data-sn="3">Exports Against It</h2><div className="tw"><table className="rp"><thead><tr><th>Shipping Bill</th><th>Date</th><th className="num">FOB (₹)</th></tr></thead><tbody>{cur.exports.map((s: any) => <tr key={s.id}><td>{s.sb_no}</td><td>{ddmmyyyy(s.sb_date)}</td><td className="num">{amt(s.fob_inr)}</td></tr>)}</tbody></table></div></>}
        {cur.imports.length > 0 && <><h2 data-sn="4">Duty-Free Imports</h2><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Bill of Entry</th><th>Item</th><th className="num">Value</th><th className="num">Duty Saved</th></tr></thead><tbody>{cur.imports.map((s: any, i: number) => <tr key={i}><td>{ddmmyyyy(s.date)}</td><td>{s.be_no}</td><td>{s.item}</td><td className="num">{amt(s.value)}</td><td className="num">{amt(s.duty_saved)}</td></tr>)}</tbody></table></div></>}
        {cur.status === 'open' && <div className="fg"><label className="fld"><span>Import Date</span><DateInput className="in" value={im.date} onChange={e => setIm({ ...im, date: e.target.value })} /></label>
          {([['be_no', 'Bill of Entry No.'], ['item', 'Item'], ['value', 'Value (₹)'], ['duty_saved', 'Duty Saved (₹)']] as [string, string][]).map(([k, n]) => <label key={k} className="fld"><span>{n}</span><input className="in" value={im[k]} onChange={e => setIm({ ...im, [k]: e.target.value })} /></label>)}</div>}
        <Err msg={msg} />
        <div className="foot">{cur.status === 'open' && <button className="btn" onClick={() => act(`/api/exim/licences/${cur.id}/close`, { status: 'lapsed' }, 'Marked lapsed')}>Mark Lapsed</button>}<span className="r"></span><button className="btn" onClick={() => setCur(null)}>Close</button>
          {cur.status === 'open' && <button className="btn" disabled={!im.item || !im.value} onClick={() => act(`/api/exim/licences/${cur.id}/imports`, im, 'Import added')}>Add Import</button>}
          {cur.status === 'open' && <button className="btn p" disabled={cur.state !== 'met'} onClick={() => act(`/api/exim/licences/${cur.id}/close`, { status: 'redeemed' }, 'Licence redeemed')}>Redeem</button>}</div></div></div>}</div>
  </>;
}
