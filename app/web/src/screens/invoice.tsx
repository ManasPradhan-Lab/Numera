// SI01 Sales Invoice, PI01 Purchase Bill (items with GST), IP01 invoice print, ST01 Stock Summary with opening stock and item stock ledger.
import { PdfButtons } from './dsc';
import { CustomFields } from '../lib/custom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLoad, send, ddmmyyyy, unknownItems, DateInput } from '../lib/ui';
import { WaButton } from '../lib/wa';
import { inr, plain, csv, ExportMenu } from '../lib/report';
import { openVoucher } from './voucher';
import { MOVE_KIND } from '../lib/stockkinds';
import { LANGS, printLabel, regional } from '../lib/printlang';
import { DEFAULT_LAYOUT } from '../../../shared/printlayout';
import { STD, imgUrl, type PrintTpl } from '../lib/printtpl';
import QRCode from 'qrcode';
import type { Ctx } from '../shell/Shell';
import { makeFrom, takeMakeFrom, settleBill, ShipToField, ShipToBlock, shipId, BranchField } from './flow';
import { PullPanel, PriceNote, BatchFields, SerialFields, ScanBox, addScanned, usePricing, type PL } from './orders';

const today = () => new Date().toLocaleDateString('en-CA');
const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
type L = PL;
const blank = (): L => ({ item: '', qty: '', uqc: '', rate: '', disc: '', godown: '' });
const PRINT_KEY = 'nm_invoice';
export const openInvoicePrint = (id: string, go: Ctx['go']) => { sessionStorage.setItem(PRINT_KEY, id); go('IP01'); };
const EDIT_KEY = 'nm_invoice_edit';
export const changeInvoice = (id: string, kind: string, go: Ctx['go']) => { sessionStorage.setItem(EDIT_KEY, id); go(kind === 'purchase' ? 'PI01' : 'SI01'); };

export function InvoiceEntry({ toast, go, kind }: Ctx & { kind: 'sales' | 'purchase' }) {
  const S = kind === 'sales'; const title = S ? 'Sales Invoice' : 'Purchase Bill';
  const { data: ledgers } = useLoad<any[]>('/api/ledgers');
  const { data: items } = useLoad<any[]>('/api/items');
  const { data: godowns } = useLoad<any[]>('/api/godowns');
  const { data: ref } = useLoad<any>('/api/reference');
  const { data: list, reload } = useLoad<any[]>('/api/invoices?kind=' + kind);
  const [h, setH] = useState({ party: '', date: today(), pos: '', ref_no: '', due: '', lut: false, narration: '', over: false, below: false, low: false, tx: '' });
  const { data: natures } = useLoad<any[]>('/api/tds/natures');
  const { data: ccs } = useLoad<any[]>('/api/cost-centres'); const [cc, setCc] = useState('');
  const { data: men } = useLoad<any[]>(kind === 'sales' ? '/api/salesmen' : null); const [sm, setSm] = useState('');
  const [lines, setLines] = useState<L[]>([blank(), blank()]);
  const [pv, setPv] = useState<any>(null); const [err, setErr] = useState('');
  type CH = { ledger: string; amount: string; gst: string; to_stock: boolean; by: string };
  const blankCh = (): CH => ({ ledger: '', amount: '', gst: '', to_stock: !S, by: 'value' });
  const [charges, setCharges] = useState<CH[]>([]);
  const [editing, setEditing] = useState<{ id: string; number: string } | null>(null);
  const [ship, setShip] = useState(''); const [auto, setAuto] = useState(''); const [branch, setBranch] = useState('');
  // FLW-01/02: opened with "Make Invoice" from an order or challan (its lines are pulled in), or "Copy as New".
  useEffect(() => { const m = takeMakeFrom(); if (!m) return; setH(x => ({ ...x, party: m.party, narration: m.narration || '' })); setShip(m.ship_to_id || ''); setBranch(m.branch_id || '');
    if (m.copy) setLines([...m.copy.map(l => ({ ...blank(), ...l })), blank()]); else if (m.doc_id) setAuto(m.doc_id); }, []);
  // Opened with "Change" from the printed invoice: load it as entered.
  useEffect(() => { const id = sessionStorage.getItem(EDIT_KEY); if (!id) return; sessionStorage.removeItem(EDIT_KEY);
    send('GET', `/api/invoices/${id}/edit`).then((v: any) => { if (v.kind !== kind) return; setEditing({ id: v.id, number: v.number });
      setH({ party: v.party, date: v.date, pos: v.place_of_supply || '', ref_no: v.ref_no || '', due: v.doc?.due_date || '', lut: !!v.doc?.lut, narration: v.narration || '', over: false, below: false, low: false, tx: (S ? v.doc?.tcs?.nature : v.doc?.tds?.nature) || 'none' }); setShip(v.doc?.ship_to?.id || 'none'); setBranch(v.branch_id || ''); setCc(v.doc?.cost_centre?.id || ''); setSm(v.doc?.salesman?.id || 'none');
      setLines([...v.lines.map((l: any) => ({ item: l.item, qty: String(l.qty), uqc: l.uqc, rate: String(v.doc?.fx?.rate ? Math.round(l.rate / v.doc.fx.rate * 10000) / 10000 : l.rate), disc: l.discount_pct ? String(l.discount_pct) : '', godown: l.godown_id || '',
        from_doc_id: l.from_doc_id || undefined, from_line_no: l.from_line_no || undefined, from: l.from_number || undefined })), blank()]);
      setCharges((v.doc?.charges || []).map((x: any) => ({ ledger: x.name, amount: String(x.fx_amount ?? x.taxable), gst: String(x.gst_rate), to_stock: !!x.to_stock, by: x.by || 'value' }))); }).catch((e: any) => setErr(e.message)); }, []);
  const parties = useMemo(() => (ledgers || []).filter(l => l.is_active && ['Sundry Debtors', 'Sundry Creditors', 'Cash-in-Hand', 'Bank Accounts'].includes(l.group_name)), [ledgers]);
  const P = parties.find(p => p.name.toLowerCase() === h.party.trim().toLowerCase());
  const itemBy = (n: string) => items?.find(i => i.name.toLowerCase() === n.trim().toLowerCase());
  const chLedgers = useMemo(() => (ledgers || []).filter(l => l.is_active && (S ? ['I', 'E'] : ['E']).includes(l.nature)), [ledgers, S]);
  const chBy = (n: string) => chLedgers.find(l => l.name.toLowerCase() === n.trim().toLowerCase());
  usePricing(S ? 'sales' : 'purchase', editing || P?.currency ? undefined : P?.id, h.date, lines, setLines, itemBy);
  // GAP-01: a customer kept in a foreign currency is invoiced in that currency at the day's rate (Currencies and Rates), which can be changed.
  const cur: string | null = S && P?.currency ? P.currency : null;
  const [fx, setFx] = useState(''); const fxTyped = useRef(false);
  useEffect(() => { fxTyped.current = false; }, [cur]);
  useEffect(() => { if (!cur || fxTyped.current) return; send('GET', `/api/fx/rate/${cur}?date=${h.date}`).then((r: any) => setFx(r.rate ? String(r.rate) : '')).catch(() => {}); }, [cur, h.date]);
  const body = () => ({ kind, date: h.date, party_id: P?.id, ship_to_id: S ? shipId(ship) : undefined, branch_id: branch || undefined, place_of_supply: h.pos || undefined, ref_no: h.ref_no, due_date: h.due || undefined, lut: h.lut, fx_rate: cur ? Number(fx) || undefined : undefined, narration: h.narration, allow_over_limit: h.over, allow_below_list: h.below, allow_below_margin: h.low, [S ? 'tcs' : 'tds']: h.tx || undefined, cost_centre_id: cc || undefined, salesman_id: S ? sm || undefined : undefined,
    lines: lines.map(l => ({ it: itemBy(l.item), l })).filter(x => x.it).map(({ it, l }) => ({ item_id: it.id, qty: Number(l.qty), uqc: l.uqc || it.uqc, rate: Number(l.rate), discount_pct: Number(l.disc || 0), godown_id: l.godown || undefined, scheme_id: l.scheme_id, description: l.description, batch_no: l.batch_no || undefined, expiry_date: l.expiry_date || undefined, serials: l.serials || undefined,
      from_doc_id: l.from_doc_id, from_line_no: l.from_line_no })),
    charges: charges.filter(x => x.ledger || x.amount).map(x => ({ ledger_id: chBy(x.ledger)?.id, amount: Number(x.amount), gst_rate: x.gst === '' ? null : Number(x.gst), to_stock: !S && x.to_stock, by: x.by })) });
  // Live preview of tax and totals from the server, so the screen shows exactly what will be saved.
  const tm = useRef<number>(0);
  useEffect(() => { clearTimeout(tm.current); const b = body();
    if (!P || !b.lines.length || b.lines.some(l => !(l.qty > 0))) { setPv(null); return; }
    tm.current = window.setTimeout(() => send('POST', '/api/invoices/preview', b).then(r => { setPv(r); setErr(''); }).catch(e => { setPv(null); setErr(e.message); }), 250);
  }, [h, lines, items, ledgers, charges]);
  const setLine = (i: number, p: Partial<L>) => setLines(ls => { const n = ls.map((l, k) => k === i ? { ...l, ...p } : l);
    if (p.item !== undefined) { const it = itemBy(p.item); if (it) { n[i].uqc = it.uqc; if (!n[i].rate) n[i].rate = String((S ? it.sale_rate : it.purchase_rate) ?? ''); if (!n[i].qty) n[i].qty = '1'; } }
    if (i === n.length - 1 && n[i].item) n.push(blank()); return n; });
  const save = async (print: boolean) => {
    try { unknownItems(lines.map(l => l.item), itemBy); const r = await send(editing ? 'PUT' : 'POST', editing ? '/api/invoices/' + editing.id : '/api/invoices', body()); toast(`${r.number} ${editing ? 'changed' : 'saved'} · ₹${f2(r.total)}${r.warning ? ' · ' + r.warning : ''}`); reload(); setEditing(null); setShip(''); setAuto('');
      setSm(''); setCc(''); setLines([blank(), blank()]); setCharges([]); setH({ ...h, party: '', ref_no: '', due: '', lut: false, narration: '', over: false, below: false, low: false, tx: '' }); setPv(null); setErr('');
      if (print) openInvoicePrint(r.id, go); } catch (e: any) { setErr(e.message); }
  };
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(false); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  const t = pv?.doc.totals; const X = S ? pv?.doc.tcs : pv?.doc.tds; const exportParty = P && ['sez', 'overseas'].includes(P.gst_treatment);
  return <div>
    <div className="path">{S ? 'Sales' : 'Purchase'} › Documents › <b>{title}</b></div>
    <div className="ph"><div><h1>{editing ? `Change ${title} ${editing.number}` : title}</h1><p>{S ? 'Items with GST: CGST and SGST within the state, IGST to other states. Saving posts to the books, opens the bill and reduces stock.' : 'Supplier bill with items and input GST. Saving posts to the books, opens the bill and adds stock at cost.'}</p></div></div>
    <div className="ent">
      <div className="col view">
        <div className="cd"><h2 data-sn="1">{S ? 'Customer' : 'Supplier'} and Details{pv && <span className="pill info" style={{ marginInlineStart: 8 }}>{pv.doc.kind === 'bill_of_supply' ? 'Bill of supply' : pv.doc.kind === 'export_invoice' ? 'Export invoice' : 'Tax invoice'} · {pv.doc.kind === 'export_invoice' || exportParty ? (P?.gst_treatment === 'sez' ? 'SEZ supply' : 'Export (outside India)') : pv.doc.intra ? 'Within state' : 'Other state'}</span>}</h2>
          <div className="fg">
            <label className="fld"><span>{S ? 'Customer' : 'Supplier'} <i>*</i></span><input className="in" list="nm-parties" value={h.party} onChange={e => setH({ ...h, party: e.target.value })} autoFocus autoComplete="off" />
              {P && <small>{P.gstin || 'Unregistered'}{P.state_code ? ' · state ' + P.state_code : ''}</small>}</label>
            <label className="fld"><span>Date <i>*</i></span><DateInput className="in" value={h.date} onChange={e => setH({ ...h, date: e.target.value })} /></label>
            {S && men && men.length > 0 && <label className="fld"><span>Salesman</span><select className="in" value={sm} onChange={e => setSm(e.target.value)} aria-label="Salesman">
              <option value="">From customer or beat</option><option value="none">None</option>{men.filter(m => m.is_active || m.id === sm).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
            {ccs && ccs.length > 0 && <label className="fld"><span>Cost Centre / Job</span><select className="in" value={cc} onChange={e => setCc(e.target.value)} aria-label="Cost centre or job">
              <option value="">None</option>{ccs.filter(x => !x.is_job || x.job_status === 'open' || x.id === cc).map(x => <option key={x.id} value={x.id}>{x.name}{x.is_job ? ' (job)' : ''}</option>)}</select></label>}
            <label className="fld"><span>{S ? 'Order / Ref. No.' : 'Supplier Bill No.'}{!S && <i> *</i>}</span><input className="in" maxLength={40} value={h.ref_no} onChange={e => setH({ ...h, ref_no: e.target.value })} /></label>
            <label className="fld"><span>Place of Supply</span><select className="in" value={h.pos} onChange={e => setH({ ...h, pos: e.target.value })}><option value="">{P?.state_code ? 'Party’s state (' + P.state_code + ')' : 'Our state'}</option>
              {ref?.states.map((s: any) => <option key={s.code} value={s.code}>{s.code} {s.name}</option>)}</select></label>
            {S && <ShipToField partyId={P?.id} value={ship} set={setShip} pos={{ value: h.pos, set: v => setH(x => ({ ...x, pos: v })), party: P, states: ref?.states }} />}
            <BranchField value={branch} set={setBranch} purchase={!S} />
            <label className="fld"><span>Due Date</span><DateInput className="in" value={h.due} onChange={e => setH({ ...h, due: e.target.value })} title="Blank: date plus the party’s credit days" /></label>
            {cur && <label className="fld"><span>Exchange rate ₹ for 1 {cur} <i>*</i></span><input className="in num" inputMode="decimal" value={fx} onChange={e => { fxTyped.current = true; setFx(e.target.value); }} aria-label={`Exchange rate for ${cur}`} title="Rates and charges below are in this currency; the books and GST returns get rupees at this rate" /></label>}
            {exportParty && <label className="fld"><span>Export</span><span className="row"><label className="chkl"><input type="checkbox" checked={h.lut} onChange={e => setH({ ...h, lut: e.target.checked })} />Under LUT (no IGST)</label></span></label>}
          </div></div>
        {editing ? <div className="cd"><div className="foot"><span className="pill warn">Changing {editing.number}: the number stays; books, bill and stock are redone when you save</span><span className="r"></span>
          <button className="btn" onClick={() => { setEditing(null); setSm(''); setCc(''); setLines([blank(), blank()]); setCharges([]); setH({ ...h, party: '', ref_no: '', due: '', lut: false, narration: '', over: false, below: false, low: false }); }}>Stop Changing</button></div></div>
          : <PullPanel target={kind} partyId={P?.id} lines={lines} setLines={setLines} auto={auto} />}
        <div className="cd"><h2 data-sn="2">Items</h2>
          <div className="fg"><ScanBox onItem={addScanned(setLines)} /></div>
          <div className="tw"><table className="lines"><thead><tr><th>#</th><th>Item <span className="req-mark">*</span></th><th className="num">Qty</th><th>Unit</th><th className="num">Rate {cur || '₹'}</th><th className="num">Disc %</th><th className="num">Taxable ₹</th><th className="num">GST</th><th></th></tr></thead>
            <tbody>{lines.map((l, i) => { const it = itemBy(l.item); const pl = pv?.lines.find((x: any) => x.item.id === it?.id && x.line_no === lines.slice(0, i + 1).filter(y => itemBy(y.item)).length);
              return <tr key={i} onKeyDown={e => { if (e.altKey && e.key.toLowerCase() === 'g') { const g = (e.currentTarget as HTMLElement).querySelector<HTMLSelectElement>('select[aria-label^="Godown"]'); if (g) { e.preventDefault(); g.focus(); } } }}><td>{i + 1}</td>
                <td className="lg"><input className="in" list="nm-items" value={l.item} onChange={e => setLine(i, { item: e.target.value })} autoComplete="off" readOnly={!!l.from_doc_id} aria-label={`Item, line ${i + 1}`} />{l.item.trim() && items && !itemBy(l.item) && <small className="bad">No such item: pick from the list</small>}
                  <PriceNote l={l} lines={lines} setLines={setLines} />
                  {!l.from_doc_id && <><BatchFields l={l} it={it} inward={!S} godown={l.godown || undefined} set={p => setLine(i, p)} /><SerialFields l={l} it={it} inward={!S} godown={l.godown || undefined} set={p => setLine(i, p)} /></>}
                  <small>{l.from ? `From ${l.from}${l.left != null ? ' · ' + l.left + ' pending' : ''} · ` : ''}{it ? `${it.hsn ? (it.is_service ? 'SAC ' : 'HSN ') + it.hsn : 'No HSN'}${it.gst_rate != null ? ' · GST ' + it.gst_rate + '%' : ''}` : ''}</small>
                  {it && !it.is_service && godowns && godowns.length > 1 && <div className="row bw"><select className="in" value={l.godown} onChange={e => setLine(i, { godown: e.target.value })} aria-label={`Godown, line ${i + 1}`} tabIndex={-1} title="Godown (Tab skips it; Alt+G to reach it)"><option value="">{godowns[0]?.name}</option>{godowns.slice(1).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></div>}</td>
                <td className="amt"><input className="in num" inputMode="decimal" value={l.qty} onChange={e => setLine(i, { qty: e.target.value })} aria-label={`Quantity, line ${i + 1}`} /></td>
                <td><select className="in" style={{ minWidth: 76 }} value={l.uqc} onChange={e => setLine(i, { uqc: e.target.value })} disabled={!it}>{it?.units.map((u: any) => <option key={u.uqc} value={u.uqc}>{u.uqc}</option>)}</select></td>
                <td className="amt"><input className="in num" inputMode="decimal" value={l.rate} onChange={e => setLine(i, { rate: e.target.value, manual: true })} aria-label={`Rate, line ${i + 1}`} /></td>
                <td className="amt"><input className="in num" inputMode="decimal" value={l.disc} onChange={e => setLine(i, { disc: e.target.value, manual: true })} aria-label={`Discount, line ${i + 1}`} style={{ width: 60 }} /></td>
                <td className="num">{pl ? f2(pl.taxable) : ''}</td><td className="num">{pl ? <>{pv.doc.kind === 'bill_of_supply' ? 0 : pl.gst_rate}%<small>{f2(pl.cgst + pl.sgst + pl.igst)}</small></> : ''}</td>
                <td className="x">{lines.length > 1 && <button className="del" onClick={() => setLines(lines.filter((_, k) => k !== i))} title="Remove line">✕</button>}</td></tr>; })}</tbody></table></div>
          <h3 className="sub">Other Charges</h3>
          {charges.length > 0 && <div className="tw"><table className="lines"><thead><tr><th>Ledger</th><th className="num">Amount ₹</th><th className="num">GST %</th>{!S && <th>Stock Cost</th>}<th className="num">Tax ₹</th><th></th></tr></thead>
            <tbody>{charges.map((x, i) => { const set = (p: Partial<CH>) => setCharges(cs => cs.map((y, k) => k === i ? { ...y, ...p } : y)); const pc = pv?.doc.charges?.[i];
              return <tr key={i}><td className="lg"><input className="in" list="nm-ch-ledgers" value={x.ledger} onChange={e => set({ ledger: e.target.value })} placeholder={S ? 'Freight / Packing Collected' : 'Freight Inward'} aria-label={`Charge ledger ${i + 1}`} autoComplete="off" /></td>
                <td className="amt"><input className="in num" inputMode="decimal" value={x.amount} onChange={e => set({ amount: e.target.value })} aria-label={`Charge amount ${i + 1}`} /></td>
                <td className="amt"><input className="in num" inputMode="decimal" value={x.gst} placeholder={pc ? String(pc.gst_rate) : 'auto'} onChange={e => set({ gst: e.target.value })} aria-label={`Charge GST rate ${i + 1}`} style={{ width: 60 }} /></td>
                {!S && <td><label className="chkl"><input type="checkbox" checked={x.to_stock} onChange={e => set({ to_stock: e.target.checked })} />Add</label>
                  {x.to_stock && <select className="in" value={x.by} onChange={e => set({ by: e.target.value })} aria-label="Split by"><option value="value">by value</option><option value="qty">by quantity</option></select>}</td>}
                <td className="num">{pc ? f2(pc.cgst + pc.sgst + pc.igst) : ''}</td>
                <td className="x"><button className="del" onClick={() => setCharges(charges.filter((_, k) => k !== i))} title="Remove charge">✕</button></td></tr>; })}</tbody></table></div>}
          <div className="foot"><span className="note">Freight, packing, insurance on this {S ? 'invoice' : 'bill'}: taxed at the rate of the main goods unless you give one.{!S && ' Tick Add to put it into the cost of the goods.'}</span><span className="r"></span><button className="btn" onClick={() => setCharges([...charges, blankCh()])}>Add Charge</button></div>
          {err && <ul className="errs"><li>{err}</li></ul>}
          {/credit limit/.test(err) && <label className="chkl"><input type="checkbox" checked={h.over} onChange={e => setH({ ...h, over: e.target.checked })} />Allow over limit (owner only)</label>}
          {S && pv?.margin?.length > 0 && <ul className="errs mg-w">{pv.margin.map((m: any) => <li key={m.item_id}><b>{m.name}</b>: selling at ₹{f2(m.sell)} a {m.uqc} against cost ₹{f2(m.cost)}{m.level === 'below_cost' ? `, below cost: loss ₹${f2(m.loss)}` : `, margin ${m.margin}% against the minimum ${m.min}%`}</li>)}</ul>}
          {/below cost or minimum margin/i.test(err) && <label className="chkl"><input type="checkbox" checked={h.low} onChange={e => setH({ ...h, low: e.target.checked })} />Allow below margin (owner only)</label>}
          {/price list/.test(err) && <label className="chkl"><input type="checkbox" checked={h.below} onChange={e => setH({ ...h, below: e.target.checked })} />Allow below price list (owner only)</label>}
          <div className="foot">{t ? <span className="pill ok">Total ₹{f2(t.total)}</span> : <span className="pill info">Pick the {S ? 'customer' : 'supplier'} and items</span>}<span className="r"></span>
            <button className="btn" onClick={() => save(false)} disabled={!pv}>Save · Ctrl+S</button><button className="btn p" onClick={() => save(true)} disabled={!pv}>Save and Print</button></div>
        </div>
        {editing && <CustomFields key={editing.id} entity="voucher" id={editing.id} toast={toast} />}
        <div className="cd"><h2 data-sn="3">Narration</h2><div className="fg one"><textarea className="in" maxLength={1000} value={h.narration} onChange={e => setH({ ...h, narration: e.target.value })} /></div></div>
      </div>
      <div className="col view">
        <div className="cd"><h2 data-sn="4">Totals</h2><dl className="kv">{t ? <><dt>Taxable value</dt><dd>{f2(t.taxable)}</dd>{pv.doc.charges ? <><dt>of which charges</dt><dd>{f2(pv.doc.charges.reduce((a: number, x: any) => a + x.taxable, 0))}</dd></> : null}{t.cgst ? <><dt>CGST</dt><dd>{f2(t.cgst)}</dd><dt>SGST</dt><dd>{f2(t.sgst)}</dd></> : null}
          {t.igst ? <><dt>IGST</dt><dd>{f2(t.igst)}</dd></> : null}{t.cess ? <><dt>Cess</dt><dd>{f2(t.cess)}</dd></> : null}{t.round ? <><dt>Round off</dt><dd>{f2(t.round)}</dd></> : null}
          <dt><b>Total{pv.doc.fx ? ' ₹' : ''}</b></dt><dd><b>{f2(t.total)}</b></dd>{pv.doc.fx && <><dt><b>Invoice value {pv.doc.fx.currency}</b></dt><dd><b>{f2(pv.doc.fx.total)}</b></dd><dt>Customer owes (at ₹{pv.doc.fx.rate})</dt><dd>₹{f2(pv.doc.fx.inr)}</dd>{pv.doc.fx.igst_refund ? <><dt>IGST refund due</dt><dd>₹{f2(pv.doc.fx.igst_refund)}</dd></> : null}</>}{X?.tax ? <><dt>{S ? 'Add TCS' : 'Less TDS'} {X.rate}%</dt><dd>{S ? '' : '−'}{f2(X.tax)}</dd><dt><b>{S ? 'Receivable' : 'Payable'}</b></dt><dd><b>{f2(t.net)}</b></dd></> : null}<dt>Place of supply</dt><dd>{pv.doc.pos}</dd>{pv.doc.due_date && <><dt>Due</dt><dd>{ddmmyyyy(pv.doc.due_date)}</dd></>}</> : <><dt>Totals appear as you add items</dt><dd></dd></>}</dl>
          {P && <div className="fg one"><label className="fld"><span>{S ? 'TCS' : 'TDS'}</span><select className="in" value={h.tx} onChange={e => setH({ ...h, tx: e.target.value })}>
            <option value="">{(S ? P.tcs_code : P.tds_section) ? 'As on the party: ' + (natures?.find(n => n.key === (S ? P.tcs_code : P.tds_section))?.name || '') : 'As on the party (none set)'}</option><option value="none">None on this {S ? 'invoice' : 'bill'}</option>
            {natures?.filter(n => n.kind === (S ? 'tcs' : 'tds')).map(n => <option key={n.key} value={n.key}>{n.name} · {n.old}</option>)}</select>
            {X && <small>{X.sec} · code {X.pay_code}{X.note ? ' · ' + X.note : ''}</small>}</label></div>}</div>
        <div className="cd"><h2 data-sn="5">Recent {title}s</h2><ul className="ls">{list?.length ? list.slice(0, 8).map(x =>
          <li key={x.id}><button onClick={() => openInvoicePrint(x.id, go)}><span className="code">{x.number}</span><span>{x.party}</span><span className="r num">{x.status === 'cancelled' ? 'Cancelled' : f2(x.total)}</span></button></li>)
          : <li className="note">None saved yet.</li>}</ul></div>
      </div>
    </div>
    <datalist id="nm-parties">{parties.map(l => <option key={l.id} value={l.name}>{l.group_name}</option>)}</datalist>
    <datalist id="nm-ch-ledgers">{chLedgers.map(l => <option key={l.id} value={l.name}>{l.group_name}</option>)}</datalist>
    <datalist id="nm-items">{items?.filter(i => i.is_active).map(i => <option key={i.id} value={i.name}>{i.code || ''}</option>)}</datalist>
  </div>;
}

/** SAL-09: UPI QR for the amount still due; any UPI app can scan it. */
/** e-Invoice block: IRN, acknowledgement and the signed QR (practice IRNs are marked as such). */
function Irn({ e }: { e: any }) {
  const [svg, setSvg] = useState('');
  useEffect(() => { QRCode.toString(e.signed_qr, { type: 'svg', margin: 0, errorCorrectionLevel: 'L' }).then(setSvg).catch(() => setSvg('')); }, [e.signed_qr]);
  return <div className="inv-irn"><div className="upi-qr" dangerouslySetInnerHTML={{ __html: svg }} /><div>{e.mode === 'practice' && <span className="pill warn">PRACTICE: not a valid e-invoice</span>}
    <div>IRN <span className="code">{e.irn}</span></div><div>Ack No. {e.ack_no} · Ack Date {e.ack_dt}</div></div></div>;
}

export function UpiQr({ upi }: { upi: any }) {
  const [svg, setSvg] = useState('');
  useEffect(() => { QRCode.toString(upi.link, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }).then(setSvg).catch(() => setSvg('')); }, [upi.link]);
  return <div className="upi"><div className="upi-qr" dangerouslySetInnerHTML={{ __html: svg }} /><div><b>Scan to pay ₹{f2(upi.amount)}</b><div>UPI {upi.id}</div><small>{upi.name}</small></div></div>;
}
/** SAL-10: WhatsApp opens a chat with the invoice details (wa.me link: nothing paid; the share is logged). Email opens the
 * sending panel when the mail server is set up (ML01), else the device's email app. */
function ShareButtons({ v, toast }: { v: any; toast: (m: string) => void }) {
  const t = v.doc.totals; const from = v.doc.supplier;
  const msg = `Dear ${v.doc.party.name},\nInvoice ${v.number} dated ${ddmmyyyy(v.date)} for ₹${f2(t.total)} from ${from.trade || from.name}.` + (v.due_amount > 0 ? `\nAmount due: ₹${f2(v.due_amount)}${v.doc.due_date ? ' by ' + ddmmyyyy(v.doc.due_date) : ''}.` : '') + (v.upi ? `\nPay by UPI to ${v.upi.id}.` : '') + '\nThank you.';
  const phone = String(v.contact?.phone || '').replace(/\D/g, ''); const wa = phone ? (phone.length === 10 ? '91' + phone : phone) : '';
  const logWa = () => { send('POST', '/api/mail/share', { kind: 'invoice', voucher_id: v.id, to: wa }).catch(e => toast(e.message)); };
  const open = () => window.dispatchEvent(new CustomEvent('nm-mail-open'));
  return <><a className="btn" href={`https://wa.me/${wa}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer" onClick={logWa} title={wa ? 'Opens WhatsApp with the message to ' + phone : 'No phone on the customer ledger; choose the chat in WhatsApp'}>WhatsApp</a>
    <button className="btn" onClick={open} title="Email the invoice with its PDF (Alt+M)">Email</button>
    <a className="btn" href={`mailto:${v.contact?.email || ''}?subject=${encodeURIComponent(`Invoice ${v.number} from ${from.trade || from.name}`)}&body=${encodeURIComponent(msg)}`} title={v.contact?.email ? 'Opens your own email app' : 'No email on the customer ledger'}>Email App</a></>;
}

/** SAL-10: send the invoice by email from Numera with the PDF attached; shows what was sent before. */
function MailPanel({ v, toast }: { v: any; toast: (m: string) => void }) {
  const [on, setOn] = useState(false); const { data: p, reload } = useLoad<any>(on ? `/api/mail/invoice/${v.id}` : null);
  const [f, setF] = useState<any>(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  useEffect(() => { const o = () => setOn(true); const k = (e: KeyboardEvent) => { if (e.altKey && (e.key === 'm' || e.key === 'M')) { e.preventDefault(); setOn(true); } };
    addEventListener('nm-mail-open', o); addEventListener('keydown', k); return () => { removeEventListener('nm-mail-open', o); removeEventListener('keydown', k); }; }, []);
  useEffect(() => { if (p && !f) setF({ to: p.to, cc: '', subject: p.subject, body: p.body }); }, [p]);
  if (!on) return null;
  const close = () => { setOn(false); setF(null); setMsg(''); };
  const go = async () => { setBusy(true); setMsg(''); try { await send('POST', `/api/mail/invoice/${v.id}`, f); toast(`Invoice ${v.number} emailed to ${f.to}`); reload(); close(); } catch (e: any) { setMsg(e.message); reload(); } finally { setBusy(false); } };
  return <div className="cd no-print mail-panel"><h2 data-sn="1">Email Invoice {v.number}</h2>
    {p && !p.configured ? <><p className="note cd-pad">The mail server is not set up yet. The owner sets it once in Settings › Setup › Email Settings (ML01); until then use Email App.</p><div className="foot esc"><span className="r"></span><button className="btn" onClick={close}>Close</button></div></>
    : !f ? <p className="note cd-pad">Loading…</p> : <>
      <div className="fg"><label className="fld"><span>To</span><input className="in" value={f.to} onChange={e => setF({ ...f, to: e.target.value })} placeholder="customer@example.com" autoFocus /></label>
        <label className="fld"><span>Copy to</span><input className="in" value={f.cc} onChange={e => setF({ ...f, cc: e.target.value })} /></label></div>
      <div className="fg one"><label className="fld"><span>Subject</span><input className="in" value={f.subject} maxLength={250} onChange={e => setF({ ...f, subject: e.target.value })} /></label>
        <label className="fld"><span>Message{p.attach_pdf ? ' (the invoice PDF is attached)' : ''}</span><textarea className="in" rows={7} value={f.body} onChange={e => setF({ ...f, body: e.target.value })} /></label></div>
      {msg && <ul className="errs"><li>{msg}</li></ul>}
      {p.log.length > 0 && <table className="rp"><thead><tr><th>Sent</th><th>By</th><th>To</th><th>Status</th></tr></thead><tbody>{p.log.map((x: any) => <tr key={x.id}><td>{x.at}</td><td>{x.channel === 'whatsapp' ? 'WhatsApp' : x.auto ? 'Automatic' : 'Email'}<small>{x.by}</small></td><td>{x.to_addr}</td><td><span className={'pill ' + (x.status === 'failed' ? 'bad' : 'ok')}>{x.status === 'failed' ? 'Failed' : x.status === 'shared' ? 'Shared' : 'Sent'}</span>{x.error && <small>{x.error}</small>}</td></tr>)}</tbody></table>}
      <div className="foot esc"><span className="r"></span><button className="btn" onClick={close}>Close</button><button className="btn p" disabled={busy || !f.to} onClick={go}>{busy ? 'Sending…' : 'Send Email'}</button></div></>}
  </div>;
}

const COPIES = ['Original for Recipient', 'Duplicate for Transporter', 'Triplicate for Supplier'], ALL3 = 'All three copies';
/** Address lines from a company address {line1, line2, city, pin} or a ledger contact {address, city, pin}. */
const addrOf = (x: any) => [x?.line1 || x?.address, x?.line2, [x?.city, x?.pin].filter(Boolean).join(' - ')].filter(Boolean) as string[];

/** SAL-11: the template an invoice prints with (layout + where its pictures are). Purchase bills keep the standard look. */
export type { PrintTpl } from '../lib/printtpl';

/** One printed sheet of an invoice, in the chosen template. Used by IP01 and by the PT01 designer preview. */
export function InvoiceSheet({ v, tpl = STD, lang = 'en', label = null }: { v: any; tpl?: PrintTpl; lang?: string; label?: string | null }) {
  const d = v.doc, t = d.totals, S = v.kind === 'sales' || v.kind === 'creditnote'; const intra = d.intra;
  // PRN-02: we issue every document here except a supplier's purchase bill, so a debit note for goods sent back carries our name on top.
  const U = v.kind !== 'purchase';
  const T = S ? tpl.layout : DEFAULT_LAYOUT, show = T.show; const logo = S && show.logo ? imgUrl(tpl, 'logo') : '', sign = S && show.signature ? imgUrl(tpl, 'signature') : '';
  const head = docTitle(v); const L = printLabel(lang);
  // BUG-18: in the item table the regional word goes under the English one, so long Tamil or Telugu labels do not push the tax columns off the page.
  const H = (k: Parameters<typeof L>[0]) => { const x = L(k), at = x.indexOf(' / '); return at < 0 ? x : <>{x.slice(0, at)}<br /><span className="inv-rg">{x.slice(at + 3)}</span></>; };
  const headL = lang === 'en' ? head : head === 'Tax Invoice' ? L('tax_invoice') : head === 'Bill of Supply' ? L('bill_of_supply') : head;
  const [from, to] = U ? [d.supplier, d.party] : [d.party, d.supplier];
  // BUG-02: names and addresses of both sides (Rule 46); old invoices take the party address from the ledger.
  const pAddr = addrOf(d.party?.address || d.party?.city ? d.party : v.party_contact), sAddr = addrOf(d.supplier?.address || {});
  const [fromAddr, toAddr] = U ? [sAddr, pAddr] : [pAddr, sAddr];
  const sn = v.state_names || {}; const [fromSt, toSt] = U ? [sn.supplier, sn.party] : [sn.party, sn.supplier];
  const abroad = d.kind === 'export_invoice' && !to.gstin && (d.pos === '96' || v.party_treatment === 'overseas');
  const disc = show.disc_col || v.lines.some((l: any) => l.discount_pct); const terms = d.terms || (S ? T.terms : '');
  const blank = <td></td>;
  return <div className={`inv pt-${T.accent} pt-f-${T.font} pt-s-${T.size} pt-p-${T.paper}`} key={label || 'one'}>
    {logo && T.logo_pos === 'centre' && <div className="inv-logo c"><img src={logo} alt="" /></div>}
    <div className="inv-h"><div className="inv-from">{logo && T.logo_pos === 'left' && <img className="inv-logo" src={logo} alt="" />}<div><b className="inv-co">{from.trade || from.name}</b>{S && show.tagline && T.tagline && <div className="inv-tag">{T.tagline}</div>}{from.trade && from.name && from.trade !== from.name && <div>{from.name}</div>}{fromAddr.map((x, i) => <div key={i}>{x}</div>)}{(!S || show.contact) && (from.phone || from.email) && <div>{[from.phone, from.email].filter(Boolean).join(' · ')}</div>}{from.gstin && <div>GSTIN {from.gstin}</div>}{from.state && <div>State {fromSt ? fromSt + ', ' : ''}code {from.state}</div>}</div></div>
      <div className="inv-t">{logo && T.logo_pos === 'right' && <img className="inv-logo" src={logo} alt="" />}{label && <div className="inv-copy">{label}</div>}<b className="inv-title">{headL}</b>{d.kind === 'bill_of_supply' && <div className="inv-decl">Composition taxable person, not eligible to collect tax on supplies</div>}<div>{L('no')} <b className="code">{U ? v.number : v.ref_no}</b></div><div>{L('date')} {ddmmyyyy(v.date)}</div>{!U && <div>Our ref. {v.number}</div>}{d.against && <div>Against {d.against.number}{d.against.ref_no && !S ? ' (' + d.against.ref_no + ')' : ''} dated {ddmmyyyy(d.against.date)}</div>}</div></div>
    {v.einvoice && <Irn e={v.einvoice} />}
    <div className="inv-p"><div><span>{S ? L('bill_to') : U ? 'To (supplier)' : L('received_by')}</span><b>{to.trade || to.name}</b>{toAddr.map((x, i) => <div key={i}>{x}</div>)}{to.gstin ? <div>GSTIN {to.gstin}</div> : <div>{abroad ? 'Outside India (export)' : 'Unregistered'}</div>}{to.state && <div>State {toSt ? toSt + ', ' : ''}code {to.state}</div>}</div>
      {d.ship_to && <ShipToBlock s={d.ship_to} />}
      <div><span>{L('place')}</span><b>{d.pos} {v.pos_name}</b>{d.kind !== 'bill_of_supply' && <div>{L('reverse')}: <b>{d.rcm?.total ? L('yes') : L('no_')}</b></div>}{d.due_date && !d.against && <div>{L('due')} {ddmmyyyy(d.due_date)}</div>}{show.custom && (v.custom || []).map((x: any) => <div key={x.label}>{x.label}: {x.value === true ? 'Yes' : x.value === false ? 'No' : String(x.value)}</div>)}{v.ref_no && S && !d.against && <div>Order ref. {v.ref_no}</div>}</div></div>
    <table className="rp inv-l"><thead><tr><th>#</th><th>{H('item')}</th><th>HSN/SAC</th><th className="num">{H('qty')}</th><th className="num">{H('rate')}</th>{disc && <th className="num">Disc %</th>}<th className="num">{H('taxable')}</th><th className="num">GST %</th>{intra ? <><th className="num">CGST</th><th className="num">SGST</th></> : <th className="num">IGST</th>}</tr></thead>
      <tbody>{v.lines.map((l: any) => <tr key={l.line_no}><td>{l.line_no}</td><td>{l.item}{show.description && l.description && <small>{l.description}</small>}{show.batches && l.batches && <small>Batch {l.batches}</small>}</td><td className="code">{l.hsn}</td><td className="num">{l.qty} {l.uqc}</td><td className="num">{f2(l.rate)}</td>{disc && <td className="num">{l.discount_pct || ''}</td>}
        <td className="num">{f2(l.taxable)}</td><td className="num">{d.kind === 'bill_of_supply' ? '—' : l.gst_rate}</td>{intra ? <><td className="num">{f2(l.cgst)}</td><td className="num">{f2(l.sgst)}</td></> : <td className="num">{f2(l.igst)}</td>}</tr>)}
        {(d.charges || []).map((x: any, i: number) => <tr key={'c' + i}><td></td><td>{x.name}</td><td className="code">{x.hsn}</td><td></td><td></td>{disc && blank}<td className="num">{f2(x.taxable)}</td><td className="num">{x.gst_rate}</td>{intra ? <><td className="num">{f2(x.cgst)}</td><td className="num">{f2(x.sgst)}</td></> : <td className="num">{f2(x.igst)}</td>}</tr>)}</tbody>
      <tfoot><tr className="tot"><td></td><td colSpan={disc ? 5 : 4}>Total</td><td className="num">{f2(t.taxable)}</td><td></td>{intra ? <><td className="num">{f2(t.cgst)}</td><td className="num">{f2(t.sgst)}</td></> : <td className="num">{f2(t.igst)}</td>}</tr></tfoot></table>
    <div className="inv-f">
      <div>{show.hsn_summary && <table className="rp inv-hsn"><thead><tr><th>HSN/SAC</th><th className="num">Taxable</th><th className="num">Rate</th>{intra ? <><th className="num">CGST</th><th className="num">SGST</th></> : <th className="num">IGST</th>}</tr></thead>
        <tbody>{v.hsnSummary.map((x: any, i: number) => <tr key={i}><td className="code">{x.hsn}</td><td className="num">{f2(x.taxable)}</td><td className="num">{x.gst_rate}%</td>{intra ? <><td className="num">{f2(x.cgst)}</td><td className="num">{f2(x.sgst)}</td></> : <td className="num">{f2(x.igst)}</td>}</tr>)}</tbody></table>}
        {show.words && <p><b>{L('words')}:</b> {d.words}</p>}{show.bank && v.bank && <p><b>Bank:</b> {v.bank.name} · A/c {v.bank.acno}{v.bank.ifsc ? ' · IFSC ' + v.bank.ifsc : ''}</p>}{show.upi && v.upi && <UpiQr upi={v.upi} />}{d.reason && <p><b>Reason:</b> {d.reason}</p>}{show.terms && terms && <p className="inv-terms">{terms}</p>}</div>
      <dl className="kv inv-tot"><dt>{L('taxable')}</dt><dd>{f2(t.taxable)}</dd>{t.cgst ? <><dt>CGST</dt><dd>{f2(t.cgst)}</dd><dt>SGST</dt><dd>{f2(t.sgst)}</dd></> : null}{t.igst ? <><dt>IGST</dt><dd>{f2(t.igst)}</dd></> : null}
        {t.cess ? <><dt>Cess</dt><dd>{f2(t.cess)}</dd></> : null}{t.round ? <><dt>Round off</dt><dd>{f2(t.round)}</dd></> : null}<dt><b>{d.against ? 'Note total' : L('total')} ₹</b></dt><dd><b>{f2(t.total)}</b></dd>{d.fx && <><dt><b>Invoice value {d.fx.currency}</b></dt><dd><b>{f2(d.fx.total)}</b></dd><dt>Rate used</dt><dd>₹{d.fx.rate} per {d.fx.currency}</dd>{d.fx.igst_refund ? <><dt>Payable by buyer</dt><dd>{d.fx.currency} {f2(d.fx.total)} (IGST {f2(d.fx.igst_refund)} paid by us, refund claimed)</dd></> : null}</>}{d.tcs?.tax ? <><dt>TCS u/s {d.tcs.sec.replace(' Table', '')} @ {d.tcs.rate}%</dt><dd>{f2(d.tcs.tax)}</dd><dt><b>Total receivable ₹</b></dt><dd><b>{f2(t.net)}</b></dd></> : null}</dl></div>
    {U && <div className="inv-s"><div>{show.certified && <>Certified that the particulars given above are true and correct.{regional(lang, 'certified') && <div>{regional(lang, 'certified')}</div>}</>}</div>
      <div>For {from.trade || from.name}{sign ? <div className="inv-sign"><img src={sign} alt="" /></div> : <><br /><br /><br /></>}{T.signatory && <div><b>{T.signatory}</b>{T.designation ? ', ' + T.designation : ''}</div>}{L('signatory')}</div></div>}
    {S && show.footer && T.footer && <div className="inv-foot">{T.footer}</div>}
  </div>;
}

/** PRN-05: what Rule 46 / 53 asks to be on the invoice but is missing from the masters, shown above the sheet (never printed). */
export function printGaps(v: any): string[] {
  const d = v.doc || {}, us = d.supplier || {}, to = d.party || {}, out: string[] = [];
  const has = (x: any) => !!(x?.address && (typeof x.address === 'string' ? x.address.trim() : x.address.line1 || x.address.city)) || !!x?.city;
  if (!has(us)) out.push('Our address is not on the invoice: add it in Company Settings (Rule 46(a))');
  const pc = v.party_contact || {};
  if (!has(to) && !pc.address && !pc.city && (to.gstin || (d.totals?.total || 0) >= 50000)) out.push(`${to.name || 'The customer'}'s address is missing: add it on the ledger (Rule 46(e)/(f))`);
  const noHsn = (v.lines || []).filter((l: any) => !l.hsn).map((l: any) => l.item);
  if (noHsn.length) out.push(`No HSN/SAC code on ${noHsn.join(', ')}: add it on the item (Rule 46(g))`);
  if (!d.words) out.push('Amount in words is missing');
  return out;
}
function PrintChecks({ v }: { v: any }) {
  const g = printGaps(v); if (!g.length) return null;
  return <div className="cd no-print"><ul className="errs">{g.map(x => <li key={x}>{x}</li>)}</ul></div>;
}

const docTitle = (v: any) => { const d = v.doc, S = v.kind === 'sales' || v.kind === 'creditnote';
  return d.kind === 'credit_note' ? 'Credit Note' : d.kind === 'debit_note' ? 'Debit Note' : d.kind === 'bill_of_supply' ? 'Bill of Supply' : d.kind === 'export_invoice' ? (d.lut ? 'Export Invoice (supply under LUT without payment of IGST)' : 'Export Invoice (with payment of IGST)') : S ? 'Tax Invoice' : 'Purchase Bill'; };

/** FLW-02 Copy as New: same party, ship-to and lines (rates as entered); new date and number. */
async function copyInvoice(id: string, kind: string, go: Ctx['go']) {
  const e = await send('GET', `/api/invoices/${id}/edit`); const fx = e.doc?.fx?.rate;
  makeFrom({ party: e.party, ship_to_id: e.doc?.ship_to?.id, branch_id: e.doc?.deliver_to?.branch_id, copy: e.lines.map((l: any) => ({ item: l.item, qty: String(l.qty), uqc: l.uqc, rate: String(fx ? Math.round(l.rate / fx * 10000) / 10000 : l.rate), disc: l.discount_pct ? String(l.discount_pct) : '', godown: l.godown_id || '' })) }, kind === 'purchase' ? 'PI01' : 'SI01', go);
}

export function InvoicePrint({ go, toast }: Ctx) {
  const id = sessionStorage.getItem(PRINT_KEY);
  const { data: v, err } = useLoad<any>(id ? '/api/invoices/' + id : null);
  const { data: forTpl } = useLoad<any>(id ? '/api/print-templates/for/' + id : null);
  const { data: tpls } = useLoad<any>('/api/print-templates');
  const [copy, setCopy] = useState<string | null>(null);
  const [pickLang, setLang] = useState<string | null>(null);
  const [pickTpl, setTpl] = useState('');
  if (!id) return <div className="cd empty">Open an invoice from the Sales Invoice or Purchase Bill screen.</div>;
  if (err) return <div className="cd empty">{err}</div>;
  if (!v) return <div className="cd empty">Loading…</div>;
  const d = v.doc, S = v.kind === 'sales' || v.kind === 'creditnote';
  const tpl: PrintTpl = (pickTpl && tpls?.templates.find((x: any) => x.id === pickTpl)) || forTpl || STD;
  // PLT-10: labels in the customer's language (contact language on the ledger), chosen again on the toolbar.
  const lang = pickLang ?? (S && LANGS[v.party_contact?.language] ? v.party_contact.language : 'en');
  const marked = S && !d.against; // BUG-03, Rule 48: Original / Duplicate / Triplicate on invoices
  const cp = copy ?? (S && tpl.layout.copies === 'three' ? ALL3 : COPIES[0]);
  const sheet = (label: string | null) => <InvoiceSheet key={label || 'one'} v={v} tpl={tpl} lang={lang} label={label} />;
  return <>
    <div className="path no-print">{S ? 'Sales' : 'Purchase'} › <b>{v.number}</b></div>
    <div className="ph no-print"><div><h1>{docTitle(v)} {v.number}</h1><p>{v.status === 'cancelled' ? <span className="pill bad">Cancelled</span> : <span className="pill ok">Posted</span>}</p></div>
      <div className="tools"><button className="btn" onClick={() => go(S ? 'SI01' : 'PI01')}>Back</button>{v.kind === 'sales' && v.status === 'posted' && <ShareButtons v={v} toast={toast} />}{v.kind === 'sales' && v.status === 'posted' && <WaButton kind="invoice" id={v.id} toast={toast} />}{['sales', 'purchase'].includes(v.kind) && v.status === 'posted' && <button className="btn" onClick={() => changeInvoice(v.id, v.kind, go)}>Change</button>}{['sales', 'purchase'].includes(v.kind) && v.status === 'posted' && <button className="btn" onClick={() => settleBill(v.id, go).catch(e => toast(e.message))}>{v.kind === 'sales' ? 'Receive Payment' : 'Pay Bill'}</button>}{['sales', 'purchase'].includes(v.kind) && <button className="btn" onClick={() => copyInvoice(v.id, v.kind, go).catch(e => toast(e.message))} title="A new invoice with the same party and items">Copy as New</button>}<button className="btn" onClick={() => openVoucher(v.id, v.kind, go)}>Accounting Entry</button>{['sales', 'creditnote', 'debitnote'].includes(v.kind) && <PdfButtons v={v} toast={toast} template={tpl.id} />}
        {S && tpls?.templates.length > 0 && <select className="in" aria-label="Print template" title="Print template (PT01)" value={tpl.id || ''} onChange={e => setTpl(e.target.value)}>{!tpl.id && <option value="">Standard</option>}{tpls.templates.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}
        {S && <select className="in" aria-label="Print language" title="Print language" value={lang} onChange={e => setLang(e.target.value)}>{Object.entries(LANGS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>}{marked && <select className="in" aria-label="Copy" value={cp} onChange={e => setCopy(e.target.value)}>{[...COPIES, ALL3].map(x => <option key={x}>{x}</option>)}</select>}<button className="btn p" onClick={() => window.print()}>Print</button></div></div>
    {S && <PrintChecks v={v} />}
    {S && v.kind === 'sales' && v.status === 'posted' && <MailPanel v={v} toast={toast} />}
    <div className={`pt-paper pt-p-${S ? tpl.layout.paper : 'a4'}`}>{marked ? (cp === ALL3 ? COPIES.map(sheet) : sheet(cp)) : sheet(null)}</div>
  </>;
}

export function StockSummary({ toast }: Ctx) {
  const [to, setTo] = useState(today()); const [open, setOpen] = useState('');
  const { data, reload } = useLoad<any>('/api/stock/summary?to=' + to);
  const { data: led } = useLoad<any>(open ? `/api/stock/item/${open}?to=${to}` : null);
  const { data: items } = useLoad<any[]>('/api/items'); const { data: godowns } = useLoad<any[]>('/api/godowns');
  const { data: ob, reload: reOb } = useLoad<any[]>('/api/stock/opening');
  const [f, setF] = useState({ item: '', godown_id: '', qty: '', rate: '', batch_no: '', expiry_date: '', serials: '' }); const [err, setErr] = useState('');
  const it = items?.find(i => i.name.toLowerCase() === f.item.trim().toLowerCase());
  const saveOb = () => send('PUT', '/api/stock/opening', { item_id: it?.id, godown_id: f.godown_id || undefined, qty: f.qty, rate: f.rate, batch_no: f.batch_no, expiry_date: f.expiry_date || undefined, serials: f.serials || undefined })
    .then(() => { toast('Opening stock saved for ' + it?.name); setF({ item: '', godown_id: '', qty: '', rate: '', batch_no: '', expiry_date: '', serials: '' }); setErr(''); reload(); reOb(); }).catch(e => setErr(e.message));
  return <>
    <div className="path">Inventory › Stock › <b>Stock Summary</b></div>
    <div className="ph"><div><h1>Stock Summary</h1><p>{data ? <>Closing stock ₹{f2(data.total)} as on {ddmmyyyy(data.to)}{data.negative ? <> · <span className="pill bad">{data.negative} items below zero</span></> : null}{data.belowReorder ? <> · <span className="pill warn">{data.belowReorder} below reorder level</span></> : null}</> : 'Loading…'}</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>As on</span><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} /></label>
        {data && <ExportMenu run={() => csv('Stock summary ' + to, [['Item', 'Code', 'Unit', 'Quantity', 'Rate', 'Value', 'Method'], ...data.rows.map((r: any) => [r.name, r.code || '', r.uqc, r.qty, r.rate, r.value, r.method])])} />}</div></div>
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">In</th><th className="num">Out</th><th className="num">Closing qty</th><th className="num">Rate ₹</th><th className="num">Value ₹</th></tr></thead><tbody>
      {data?.rows.map((r: any) => [<tr key={r.item_id} className="click" onClick={() => setOpen(open === r.item_id ? '' : r.item_id)}><td>{open === r.item_id ? '▾ ' : '▸ '}{r.name}<small>{r.code ? r.code + ' · ' : ''}{r.method === 'fifo' ? 'FIFO' : r.method === 'weighted_average' ? 'Weighted average' : r.method === 'last_purchase' ? 'Last purchase' : 'Standard'}</small></td>
        <td className="num">{r.inQty || ''}</td><td className="num">{r.outQty || ''}</td><td className="num">{r.qty < 0 ? <span className="pill bad">{r.qty} {r.uqc}</span> : `${r.qty} ${r.uqc}`}{r.reorder != null && r.qty < r.reorder && <small>Reorder at {r.reorder}</small>}</td>
        <td className="num">{f2(r.rate)}</td><td className="num">{plain(r.value)}</td></tr>,
        open === r.item_id && led && <tr key={r.item_id + 'l'}><td colSpan={6}><table className="rp"><thead><tr><th>Date</th><th>Entry</th><th>Party</th><th>Godown</th><th className="num">In</th><th className="num">Out</th><th className="num">Balance</th></tr></thead><tbody>
          <tr className="grp"><td>{ddmmyyyy(led.from)}</td><td>Opening</td><td></td><td></td><td></td><td></td><td className="num">{led.opening}</td></tr>
          {led.rows.map((m: any, i: number) => <tr key={i}><td>{ddmmyyyy(m.date)}</td><td>{m.number}<small>{MOVE_KIND[m.kind] || m.kind}</small></td><td>{m.party}</td><td>{m.godown}</td><td className="num">{m.qty > 0 ? m.qty : ''}</td><td className="num">{m.qty < 0 ? -m.qty : ''}</td><td className="num">{m.balance}</td></tr>)}</tbody></table></td></tr>])}
      {data && !data.rows.length && <tr><td colSpan={6} className="empty">No stock yet. Enter opening stock below, or a purchase bill (PI01).</td></tr>}</tbody>
      {data?.rows.length > 0 && <tfoot><tr className="tot"><td colSpan={5}>Total closing stock</td><td className="num">{inr(data.total)}</td></tr></tfoot>}</table></div></div>
    <div className="cd no-print"><h2 data-sn="1">Opening Stock</h2>{err && <p className="msg bad">{err}</p>}
      <div className="tools rp-bar pad"><label className="rp-d"><span>Item</span><input className="in" list="nm-st-items" value={f.item} onChange={e => setF({ ...f, item: e.target.value })} style={{ width: 240 }} /></label>
        <label className="rp-d"><span>Godown</span><select className="in" value={f.godown_id} onChange={e => setF({ ...f, godown_id: e.target.value })}>{godowns?.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
        <label className="rp-d"><span>Quantity{it ? ' (' + it.uqc + ')' : ''}</span><input className="in num" inputMode="decimal" value={f.qty} onChange={e => setF({ ...f, qty: e.target.value })} /></label>
        <label className="rp-d"><span>Cost rate ₹</span><input className="in num" inputMode="decimal" value={f.rate} onChange={e => setF({ ...f, rate: e.target.value })} /></label>
        {it?.batches_on && <><label className="rp-d"><span>Batch No. *</span><input className="in" maxLength={40} value={f.batch_no} onChange={e => setF({ ...f, batch_no: e.target.value })} style={{ width: 110 }} /></label>
          <label className="rp-d"><span>Expiry</span><DateInput className="in" value={f.expiry_date} onChange={e => setF({ ...f, expiry_date: e.target.value })} /></label></>}
        {it?.serials_on && <label className="rp-d"><span>Serial Nos. *</span><input className="in" value={f.serials} onChange={e => setF({ ...f, serials: e.target.value })} placeholder="SN1, SN2…" style={{ width: 200 }} /></label>}
        <button className="btn p" onClick={saveOb} disabled={!it}>Save</button></div>
      {ob && ob.length > 0 && <div className="tw"><table className="rp"><thead><tr><th>Item</th><th>Godown</th><th className="num">Quantity</th><th className="num">Value ₹</th></tr></thead><tbody>
        {ob.map(o => <tr key={o.id}><td>{o.item}{o.batch_no && <small>Batch {o.batch_no}{o.expiry_date ? ' · expires ' + ddmmyyyy(o.expiry_date) : ''}</small>}</td><td>{o.godown}</td><td className="num">{o.qty} {o.uqc}</td><td className="num">{plain(o.value)}</td></tr>)}</tbody>
        <tfoot><tr className="tot"><td colSpan={3}>Total (the Stock-in-Hand opening balance follows this)</td><td className="num">{inr(ob.reduce((a, o) => a + o.value, 0))}</td></tr></tfoot></table></div>}
      <datalist id="nm-st-items">{items?.filter(i => !i.is_service).map(i => <option key={i.id} value={i.name} />)}</datalist></div>
  </>;
}

export function Returns({ toast, go, kind }: Ctx & { kind: 'sales' | 'purchase' }) {
  const S = kind === 'sales'; const title = S ? 'Sales Return (Credit Note)' : 'Purchase Return (Debit Note)';
  const { data: list } = useLoad<any[]>('/api/invoices?kind=' + kind);
  const [src, setSrc] = useState(''); const [date, setDate] = useState(today()); const [reason, setReason] = useState('');
  const { data: R, reload } = useLoad<any>(src ? '/api/returns/source/' + src : null);
  const [q, setQ] = useState<Record<number, string>>({}); const [sn, setSn] = useState<Record<number, string>>({}); const [err, setErr] = useState('');
  useEffect(() => { setQ({}); setErr(''); }, [src]);
  const save = () => send('POST', '/api/returns', { against_id: src, date, reason, lines: Object.entries(q).filter(([, v]) => Number(v) > 0).map(([k, v]) => ({ line_no: Number(k), qty: Number(v), serials: sn[Number(k)] || undefined })) })
    .then(r => { toast(`${r.number} saved against ${r.against} · ₹${f2(r.total)}`); reload(); openInvoicePrint(r.id, go); }).catch(e => setErr(e.message));
  return <>
    <div className="path">{S ? 'Sales' : 'Purchase'} › Documents › <b>{title}</b></div>
    <div className="ph"><div><h1>{title}</h1><p>Goods returned against {S ? 'an invoice' : 'a bill'}: same rate and GST as the original, stock {S ? 'comes back' : 'goes out'}, and the {S ? 'customer' : 'supplier'} account is adjusted against that bill.</p></div></div>
    <div className="cd"><div className="tools rp-bar pad">
      <label className="rp-d" style={{ flex: 1 }}><span>Against {S ? 'invoice' : 'bill'}</span><select className="in" style={{ minWidth: 380 }} value={src} onChange={e => setSrc(e.target.value)}><option value="">Choose…</option>
        {list?.filter(x => x.status === 'posted').map(x => <option key={x.id} value={x.id}>{x.number}{x.ref_no && !S ? ' (' + x.ref_no + ')' : ''} · {ddmmyyyy(x.date)} · {x.party} · ₹{f2(x.total)}</option>)}</select></label>
      <label className="rp-d"><span>Return date</span><DateInput className="in" value={date} onChange={e => setDate(e.target.value)} /></label>
      <label className="rp-d" style={{ flex: 1 }}><span>Reason</span><input className="in" maxLength={300} value={reason} onChange={e => setReason(e.target.value)} placeholder="Damaged, wrong item, rate difference…" /></label></div>
      {err && <p className="msg bad">{err}</p>}
      {R && <><p className="pad muted">{R.invoice.party.name} · {R.invoice.party.gstin || 'Unregistered'} · GST notes allowed up to {ddmmyyyy(R.invoice.deadline)}</p>
        <div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">On {S ? 'invoice' : 'bill'}</th><th className="num">Returned before</th><th className="num">Can return</th><th className="num">Rate ₹</th><th className="num">GST %</th><th className="num">Return now</th></tr></thead><tbody>
          {R.lines.map((l: any) => <tr key={l.line_no}><td>{l.item}</td><td className="num">{l.qty} {l.uqc}</td><td className="num">{l.returned || ''}</td><td className="num">{l.left}</td><td className="num">{f2(l.rate)}</td><td className="num">{l.gst}</td>
            <td className="num"><input className="in num" inputMode="decimal" style={{ width: 90 }} disabled={!l.left} value={q[l.line_no] || ''} onChange={e => setQ({ ...q, [l.line_no]: e.target.value })} aria-label={'Return quantity of ' + l.item} />{l.serials_on && Number(q[l.line_no]) > 0 && <input className="in" placeholder="Serial numbers returned" value={sn[l.line_no] || ''} onChange={e => setSn({ ...sn, [l.line_no]: e.target.value })} aria-label={'Serials returned of ' + l.item} />}</td></tr>)}</tbody></table></div>
        <div className="foot"><span className="r"></span><button className="btn p" onClick={save} disabled={!Object.values(q).some(v => Number(v) > 0)}>Save {S ? 'Credit' : 'Debit'} Note and Print</button></div></>}
    </div>
  </>;
}
