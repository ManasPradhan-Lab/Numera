// QT01 Quotation, SO01 Sales Order, DC01 Delivery Challan, PO01 Purchase Order, GR02 Goods Receipt, RIN1/ROU1 Rejections, OV01 document view and print.
// Lines can be pulled from the earlier document (quotation → order → challan → invoice; order → GRN → bill).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLoad, send, ddmmyyyy, unknownItems, DateInput } from '../lib/ui';
import type { Ctx } from '../shell/Shell';
import { makeFrom, takeMakeFrom, NEXT, ShipToField, ShipToBlock, shipId } from './flow';

const today = () => new Date().toLocaleDateString('en-CA');
const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export type DocKind = 'quotation' | 'sales_order' | 'delivery_challan' | 'purchase_order' | 'goods_receipt' | 'rejection_in' | 'rejection_out';
export const DOC: Record<DocKind, { title: string; code: string; side: 'sales' | 'purchase'; due?: string; ref: string; about: string }> = {
  quotation: { title: 'Quotation', code: 'QT01', side: 'sales', due: 'Valid Until', ref: 'Enquiry Ref.', about: 'Prices offered to a customer. Nothing is posted; it can be turned into a sales order.' },
  sales_order: { title: 'Sales Order', code: 'SO01', side: 'sales', due: 'Delivery By', ref: 'Customer PO No.', about: 'What the customer has ordered. Delivered on challans or invoiced directly; the pending quantity is tracked line by line.' },
  delivery_challan: { title: 'Delivery Challan', code: 'DC01', side: 'sales', ref: 'Vehicle / LR No.', about: 'Goods sent before the invoice. Stock goes out now; the books are posted when the challan is invoiced.' },
  purchase_order: { title: 'Purchase Order', code: 'PO01', side: 'purchase', due: 'Delivery By', ref: 'Supplier Quote Ref.', about: 'Order placed on a supplier. Orders above the approval limit wait for the owner before goods can be received.' },
  goods_receipt: { title: 'Goods Receipt', code: 'GR02', side: 'purchase', ref: 'Supplier Challan No.', about: 'Goods received against an order. Stock comes in at the order rate and is revalued when the bill is entered.' },
  rejection_in: { title: 'Rejection In', code: 'RIN1', side: 'sales', ref: 'Customer Ref. / LR No.', about: 'Goods the customer sent back from a delivery challan before it was invoiced. Stock comes back in; the challan’s pending quantity goes down. Nothing is posted to the books.' },
  rejection_out: { title: 'Rejection Out', code: 'ROU1', side: 'purchase', ref: 'Our Challan / LR No.', about: 'Goods sent back to the supplier from a goods receipt before the bill. Stock goes out at the receipt rate; the GRN’s pending quantity goes down. Nothing is posted to the books.' },
};
const REJ = (k: DocKind) => k === 'rejection_in' || k === 'rejection_out';
const MOVES_STOCK = (k: DocKind) => k === 'delivery_challan' || k === 'goods_receipt' || REJ(k);
const INWARD = (k: DocKind) => k === 'goods_receipt' || k === 'rejection_in';
const VIEW_KEY = 'nm_tradedoc';
export const openDoc = (id: string, go: Ctx['go']) => { sessionStorage.setItem(VIEW_KEY, id); go('OV01'); };
const stateCls = (s: string) => s === 'Completed' || s === 'Posted' ? 'ok' : s === 'Cancelled' ? 'bad' : s === 'Awaiting approval' || s === 'Short closed' ? 'warn' : 'info';

export type PL = { item: string; qty: string; uqc: string; rate: string; disc: string; godown: string; from_doc_id?: string; from_line_no?: number; from?: string; left?: number;
  manual?: boolean; source?: string; batch_no?: string; expiry_date?: string; mfg_date?: string; serials?: string; scheme_id?: string; description?: string; offer?: { qty: number; uqc: string; scheme: string; scheme_id: string } };
export const blankLine = (): PL => ({ item: '', qty: '', uqc: '', rate: '', disc: '', godown: '' });

/** Fill rates from the party's price list (unless typed by hand) and show scheme offers under each line. */
export function usePricing(side: 'sales' | 'purchase', partyId: string | undefined, date: string, lines: PL[], setLines: (f: (ls: PL[]) => PL[]) => void, itemBy: (n: string) => any) {
  const key = JSON.stringify([partyId, date, lines.map(l => [l.item, l.qty, l.uqc, !!l.manual, l.scheme_id, l.from_doc_id])]);
  const tm = useRef<number>(0);
  useEffect(() => { clearTimeout(tm.current);
    const want = lines.map((l, i) => ({ i, l, it: itemBy(l.item) })).filter(x => x.it && !x.l.scheme_id && !x.l.from_doc_id);
    if (!partyId || !want.length) return;
    tm.current = window.setTimeout(() => send('POST', '/api/prices/quote', { side, party_id: partyId, date, lines: want.map(x => ({ item_id: x.it.id, qty: Number(x.l.qty) || 1, uqc: x.l.uqc || x.it.uqc })) }).then((r: any) => {
      setLines(ls => ls.map((l, k) => { const n = want.findIndex(x => x.i === k); if (n < 0) return l; const p = r.lines[n]; if (!p) return l;
        const offer = p.free ? { qty: p.free.qty, uqc: p.free.uqc, scheme: p.free.scheme, scheme_id: p.free.scheme_id } : undefined;
        const upd: PL = { ...l, offer, source: p.source || undefined };
        if (!l.manual && p.rate != null) { upd.rate = String(p.rate); upd.disc = p.discount_pct ? String(p.discount_pct) : ''; }
        return JSON.stringify(upd) === JSON.stringify(l) ? l : upd; })); }).catch(() => {}), 300);
  }, [key]);
}
/** Under a line: where the rate came from, and a scheme's free goods with a button to add them. */
export function PriceNote({ l, lines, setLines }: { l: PL; lines: PL[]; setLines: (f: (ls: PL[]) => PL[]) => void }) {
  if (l.scheme_id) return <small className="ok-t">{l.description}</small>;
  const added = l.offer && lines.some(x => x.scheme_id === l.offer!.scheme_id && x.item === l.item);
  if (!l.source && !l.offer) return null;
  return <small>{l.source && !l.manual ? (l.source === 'Item rate' ? "Item's own rate" : `Rate from ${l.source}`) : l.source ? 'Rate typed' : ''}{l.offer && <> · <b>{l.offer.scheme}</b>: {l.offer.qty} {l.offer.uqc} free {added ? '(added)' : <button className="btn t" onClick={() => setLines(ls => { const n = ls.filter(x => x.item); return [...n, freeLine(l), blankLine()]; })}>Add Free Goods</button>}</>}</small>;
}
/** Batch of a batch-kept item: typed (with expiry) when goods come in; picked from stock, or earliest expiry first, when they go out. */
export function BatchFields({ l, it, inward, godown, set }: { l: PL; it: any; inward: boolean; godown?: string; set: (p: Partial<PL>) => void }) {
  const { data: bs } = useLoad<any[]>(it?.batches_on && !inward ? `/api/stock/batches?item_id=${it.id}${godown ? '&godown=' + godown : ''}` : null);
  if (!it?.batches_on) return null;
  if (inward) return <div className="row bw"><input className="in" placeholder="Batch No. *" maxLength={40} value={l.batch_no || ''} onChange={e => set({ batch_no: e.target.value })} aria-label="Batch number" style={{ width: 120 }} />
    <DateInput className="in" title="Expiry date" value={l.expiry_date || ''} onChange={e => set({ expiry_date: e.target.value })} aria-label="Expiry date" /></div>;
  return <div className="row bw"><select className="in" value={l.batch_no || ''} onChange={e => set({ batch_no: e.target.value })} aria-label="Batch">
    <option value="">Earliest expiry first</option>{bs?.map(b => <option key={b.id} value={b.batch_no}>{b.batch_no} · {b.qty} left{b.expiry_date ? ' · exp ' + ddmmyyyy(b.expiry_date) : ''}</option>)}</select></div>;
}
/** Serial numbers of a serial-kept item: typed or scanned coming in; ticked from what is in stock going out. */
export function SerialFields({ l, it, inward, godown, set }: { l: PL; it: any; inward: boolean; godown?: string; set: (p: Partial<PL>) => void }) {
  const { data: have } = useLoad<string[]>(it?.serials_on && !inward ? `/api/serials/in-stock?item_id=${it.id}${godown ? '&godown=' + godown : ''}` : null);
  if (!it?.serials_on) return null;
  const list = (l.serials || '').split(/[\n,;]+/).map(x => x.trim().toUpperCase()).filter(Boolean);
  const need = Math.round(Number(l.qty) || 0);
  const tag = <small className={list.length === need ? 'ok-t' : ''}>{list.length} of {need} serial numbers</small>;
  if (inward) return <div><textarea className="in" rows={2} placeholder="Serial numbers, one per line or comma-separated" value={l.serials || ''} onChange={e => set({ serials: e.target.value })} aria-label="Serial numbers" />{tag}</div>;
  const toggle = (s: string) => { const n = list.includes(s) ? list.filter(x => x !== s) : [...list, s]; set({ serials: n.join(', '), qty: String(n.length) }); };
  return <div className="chips">{have?.map(s => <label key={s} className="chkl"><input type="checkbox" checked={list.includes(s)} onChange={() => toggle(s)} />{s}</label>)}{!have?.length && <small>None in stock</small>}{tag}</div>;
}

/** Scan a barcode, item code or serial number: adds the item (or one more of it). */
export function ScanBox({ onItem }: { onItem: (r: { name: string; uqc: string; serial_no?: string }) => void }) {
  const [v, setV] = useState(''); const [msg, setMsg] = useState('');
  const go = async () => { const code = v.trim(); if (!code) return; try { const r = await send('GET', '/api/scan/' + encodeURIComponent(code)); onItem(r); setMsg(r.name + (r.serial_no ? ' · ' + r.serial_no : '')); } catch (e: any) { setMsg(e.message); } setV(''); };
  return <label className="fld scan"><span>Scan</span><input className="in" value={v} onChange={e => setV(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); go(); } }} placeholder="Barcode, item code or serial" aria-label="Scan barcode" />{msg && <small>{msg}</small>}</label>;
}
/** Add a scanned item to the lines: one more on its line, or a new line; a serial goes with it. */
export const addScanned = (setLines: (f: (ls: PL[]) => PL[]) => void) => (r: { name: string; uqc: string; serial_no?: string }) => setLines(ls => {
  const i = ls.findIndex(l => l.item === r.name && !l.from_doc_id && !l.scheme_id);
  const add = (l: PL): PL => r.serial_no ? { ...l, serials: [l.serials, r.serial_no].filter(Boolean).join(', '), qty: String((Number(l.qty) || 0) + 1) } : { ...l, qty: String((Number(l.qty) || 0) + 1) };
  if (i >= 0) return ls.map((l, k) => k === i ? add(l) : l);
  const n = ls.filter(l => l.item); return [...n, add({ ...blankLine(), item: r.name, uqc: r.uqc, qty: '0' }), blankLine()];
});
/** The free-goods line a scheme gives. */
export const freeLine = (l: PL): PL => ({ ...blankLine(), item: l.item, qty: String(l.offer!.qty), uqc: l.offer!.uqc, rate: '0', manual: true, scheme_id: l.offer!.scheme_id, description: 'Free: ' + l.offer!.scheme });

/** Open lines of the party's earlier documents, to pull into this one. */
export function PullPanel({ target, partyId, lines, setLines, auto }: { target: string; partyId?: string; lines: PL[]; setLines: (f: (ls: PL[]) => PL[]) => void; auto?: string }) {
  const { data } = useLoad<any[]>(partyId ? `/api/orders/pending?for=${target}&party_id=${partyId}` : null);
  // FLW-01: opened with "Make ..." from a document: all its pending lines come in once.
  const done = useRef(''); useEffect(() => { if (auto && data && done.current !== auto) { done.current = auto; const xs = data.filter(x => x.doc_id === auto && x.approval !== 'pending'); if (xs.length) add(xs); } }, [auto, data]);
  if (!partyId || !data?.length) return null;
  const taken = (x: any) => lines.some(l => l.from_doc_id === x.doc_id && l.from_line_no === x.line_no);
  const add = (xs: any[]) => setLines(ls => [...ls.filter(l => l.item), ...xs.filter(x => !taken(x)).map(x => ({ item: x.item, qty: String(x.left), uqc: x.uqc, rate: String(x.rate), disc: x.discount_pct ? String(x.discount_pct) : '',
    godown: x.godown_id || '', from_doc_id: x.doc_id, from_line_no: x.line_no, from: x.doc_number, left: x.left })), blankLine()]);
  const docs = [...new Map(data.map(x => [x.doc_id, x])).values()];
  return <div className="cd"><h2 data-sn="6">Pending for this party <span className="pill info" style={{ marginInlineStart: 8 }}>{data.length} line{data.length > 1 ? 's' : ''}</span></h2>
    <div className="tw"><table className="rp"><thead><tr><th>Document</th><th>Date</th><th>Item</th><th className="num">Ordered</th><th className="num">Pending</th><th className="num">Rate</th><th></th></tr></thead>
      <tbody>{data.map(x => <tr key={x.doc_id + x.line_no}><td className="code">{x.doc_number}{x.approval === 'pending' && <span className="pill warn" style={{ marginInlineStart: 6 }}>Awaiting approval</span>}</td><td>{ddmmyyyy(x.doc_date)}</td><td>{x.item}</td>
        <td className="num">{x.qty} {x.uqc}</td><td className="num">{x.left}</td><td className="num">{f2(x.rate)}</td>
        <td className="x">{taken(x) ? <span className="note">Added</span> : <button className="btn" disabled={x.approval === 'pending'} onClick={() => add([x])}>Add</button>}</td></tr>)}</tbody></table></div>
    {docs.length > 0 && <div className="foot">{docs.map(d => <button key={d.doc_id} className="btn" disabled={d.approval === 'pending'} onClick={() => add(data.filter(x => x.doc_id === d.doc_id))}>Add all of {d.doc_number}</button>)}</div>}
  </div>;
}

export function DocEntry({ toast, go, kind }: Ctx & { kind: DocKind }) {
  const K = DOC[kind]; const S = K.side === 'sales';
  const { data: ledgers } = useLoad<any[]>('/api/ledgers');
  const { data: items } = useLoad<any[]>('/api/items');
  const { data: godowns } = useLoad<any[]>('/api/godowns');
  const { data: ref } = useLoad<any>('/api/reference');
  const { data: list, reload } = useLoad<any[]>('/api/orders?kind=' + kind);
  const [h, setH] = useState({ party: '', date: today(), pos: '', ref_no: '', due: '', narration: '', terms: '', over: false, below: false });
  const [lines, setLines] = useState<PL[]>([blankLine(), blankLine()]);
  const [pv, setPv] = useState<any>(null); const [err, setErr] = useState('');
  const [ship, setShip] = useState(''); const [auto, setAuto] = useState('');
  // FLW-01/02: "Make ..." from the earlier document (its lines are pulled in), or "Copy as New".
  useEffect(() => { const m = takeMakeFrom(); if (!m) return; setH(x => ({ ...x, party: m.party, terms: m.terms || '', narration: m.narration || '' })); setShip(m.ship_to_id || '');
    if (m.copy) setLines([...m.copy.map(l => ({ ...blankLine(), ...l })), blankLine()]); else if (m.doc_id) setAuto(m.doc_id); }, []);
  // Purchase order started from Reorder (RO01): supplier and lines come filled in.
  useEffect(() => { if (kind !== 'purchase_order') return; const raw = sessionStorage.getItem('nm_po_prefill'); if (!raw) return; sessionStorage.removeItem('nm_po_prefill');
    const p = JSON.parse(raw); setH(x => ({ ...x, party: p.party || '' })); setLines([...p.lines.map((l: any) => ({ ...blankLine(), item: l.item, qty: String(l.qty), uqc: l.uqc, rate: String(l.rate ?? '') })), blankLine()]); }, []);
  const parties = useMemo(() => (ledgers || []).filter(l => l.is_active && ['Sundry Debtors', 'Sundry Creditors'].includes(l.group_name)), [ledgers]);
  const P = parties.find(p => p.name.toLowerCase() === h.party.trim().toLowerCase());
  const itemBy = (n: string) => items?.find(i => i.name.toLowerCase() === n.trim().toLowerCase());
  const pullFor = kind === 'quotation' || kind === 'purchase_order' ? null : kind;
  usePricing(K.side, P?.id, h.date, lines, setLines, itemBy);
  const body = () => ({ kind, date: h.date, party_id: P?.id, ship_to_id: S ? shipId(ship) : undefined, place_of_supply: h.pos || undefined, ref_no: h.ref_no || undefined, due_date: h.due || undefined, narration: h.narration, terms: h.terms, allow_over_limit: h.over, allow_below_list: h.below,
    lines: lines.map(l => ({ it: itemBy(l.item), l })).filter(x => x.it).map(({ it, l }) => ({ item_id: it.id, qty: Number(l.qty), uqc: l.uqc || it.uqc, rate: Number(l.rate), discount_pct: Number(l.disc || 0), godown_id: l.godown || undefined, scheme_id: l.scheme_id, description: l.description, batch_no: l.batch_no || undefined, expiry_date: l.expiry_date || undefined, serials: l.serials || undefined,
      from_doc_id: l.from_doc_id, from_line_no: l.from_line_no })) });
  const tm = useRef<number>(0);
  useEffect(() => { clearTimeout(tm.current); const b = body();
    if (!P || !b.lines.length || b.lines.some(l => !(l.qty > 0))) { setPv(null); return; }
    tm.current = window.setTimeout(() => send('POST', '/api/invoices/preview', { ...b, kind: K.side, ref_no: b.ref_no || '-' }).then(r => { setPv(r); setErr(''); }).catch(e => { setPv(null); setErr(e.message); }), 250);
  }, [h, lines, items, ledgers]);
  const setLine = (i: number, p: Partial<PL>) => setLines(ls => { const n = ls.map((l, k) => k === i ? { ...l, ...p } : l);
    if (p.item !== undefined) { const it = itemBy(p.item); if (it) { n[i].uqc = it.uqc; if (!n[i].rate) n[i].rate = String((S ? it.sale_rate : it.purchase_rate) ?? ''); if (!n[i].qty) n[i].qty = '1'; } }
    if (i === n.length - 1 && n[i].item) n.push(blankLine()); return n; });
  const save = async (view: boolean) => {
    try { unknownItems(lines.map(l => l.item), itemBy); const r = await send('POST', '/api/orders', body());
      toast(`${r.number} saved · ₹${f2(r.total)}${r.approval === 'pending' ? ' · waiting for approval' : ''}${r.warning ? ' · ' + r.warning : ''}`); reload();
      setLines([blankLine(), blankLine()]); setH({ ...h, party: '', ref_no: '', due: '', narration: '', terms: '', over: false, below: false }); setPv(null); setErr(''); setShip(''); setAuto('');
      if (view) openDoc(r.id, go); } catch (e: any) { setErr(e.message); }
  };
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(false); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  const t = pv?.doc.totals;
  return <div>
    <div className="path">{S ? 'Sales' : 'Purchase'} › Documents › <b>{K.title}</b></div>
    <div className="ph"><div><h1>{K.title}</h1><p>{K.about}</p></div></div>
    <div className="ent">
      <div className="col view">
        <div className="cd"><h2 data-sn="1">{S ? 'Customer' : 'Supplier'} and Details{pv && <span className="pill info" style={{ marginInlineStart: 8 }}>{pv.doc.intra ? 'Within state' : 'Other state'}</span>}</h2>
          <div className="fg">
            <label className="fld"><span>{S ? 'Customer' : 'Supplier'} <i>*</i></span><input className="in" list="nm-doc-parties" value={h.party} onChange={e => setH({ ...h, party: e.target.value })} autoFocus autoComplete="off" />
              {P && <small>{P.gstin || 'Unregistered'}{P.state_code ? ' · state ' + P.state_code : ''}{P.credit_limit ? ' · credit limit ₹' + f2(P.credit_limit) : ''}</small>}</label>
            <label className="fld"><span>Date <i>*</i></span><DateInput className="in" value={h.date} onChange={e => setH({ ...h, date: e.target.value })} /></label>
            <label className="fld"><span>{K.ref}</span><input className="in" maxLength={40} value={h.ref_no} onChange={e => setH({ ...h, ref_no: e.target.value })} /></label>
            {S && <label className="fld"><span>Place of Supply</span><select className="in" value={h.pos} onChange={e => setH({ ...h, pos: e.target.value })}><option value="">{P?.state_code ? 'Party’s state (' + P.state_code + ')' : 'Our state'}</option>
              {ref?.states.map((s: any) => <option key={s.code} value={s.code}>{s.code} {s.name}</option>)}</select></label>}
            {S && <ShipToField partyId={P?.id} value={ship} set={setShip} />}
            {K.due && <label className="fld"><span>{K.due}</span><DateInput className="in" value={h.due} onChange={e => setH({ ...h, due: e.target.value })} /></label>}
          </div></div>
        {pullFor && <PullPanel target={pullFor} partyId={P?.id} lines={lines} setLines={setLines} auto={auto} />}
        <div className="cd"><h2 data-sn="2">Items</h2>
          {(kind === 'delivery_challan' || kind === 'goods_receipt') && <div className="fg"><ScanBox onItem={addScanned(setLines)} /></div>}
          <div className="tw"><table className="lines"><thead><tr><th>#</th><th>Item <span className="req-mark">*</span></th><th className="num">Qty</th><th>Unit</th><th className="num">Rate ₹</th><th className="num">Disc %</th><th className="num">Taxable ₹</th><th className="num">GST</th><th></th></tr></thead>
            <tbody>{lines.map((l, i) => { const it = itemBy(l.item); const pl = pv?.lines.find((x: any) => x.line_no === lines.slice(0, i + 1).filter(y => itemBy(y.item)).length && x.item.id === it?.id);
              return <tr key={i} onKeyDown={e => { if (e.altKey && e.key.toLowerCase() === 'g') { const g = (e.currentTarget as HTMLElement).querySelector<HTMLSelectElement>('select[aria-label^="Godown"]'); if (g) { e.preventDefault(); g.focus(); } } }}><td>{i + 1}</td>
                <td className="lg"><input className="in" list="nm-doc-items" value={l.item} onChange={e => setLine(i, { item: e.target.value })} autoComplete="off" readOnly={!!l.from_doc_id || REJ(kind)} placeholder={REJ(kind) && !l.item ? 'Add lines from the pending list above' : undefined} aria-label={`Item, line ${i + 1}`} />{l.item.trim() && items && !itemBy(l.item) && <small className="bad">No such item: pick from the list</small>}
                  <PriceNote l={l} lines={lines} setLines={setLines} />
                  {MOVES_STOCK(kind) && <><BatchFields l={l} it={it} inward={INWARD(kind)} godown={l.godown || undefined} set={p => setLine(i, p)} />
                    <SerialFields l={l} it={it} inward={INWARD(kind)} godown={l.godown || undefined} set={p => setLine(i, p)} /></>}
                  <small>{l.from ? `From ${l.from}${l.left != null ? ' · ' + l.left + ' pending' : ''}` : it ? `${it.hsn ? 'HSN ' + it.hsn : 'No HSN'}${it.gst_rate != null ? ' · GST ' + it.gst_rate + '%' : ''}` : ''}</small>
                  {it && !it.is_service && godowns && godowns.length > 1 && MOVES_STOCK(kind) && <div className="row bw"><select className="in" value={l.godown} onChange={e => setLine(i, { godown: e.target.value })} aria-label={`Godown, line ${i + 1}`} tabIndex={-1} title="Godown (Tab skips it; Alt+G to reach it)"><option value="">{godowns[0]?.name}</option>{godowns.slice(1).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></div>}</td>
                <td className="amt"><input className="in num" inputMode="decimal" value={l.qty} onChange={e => setLine(i, { qty: e.target.value })} aria-label={`Quantity, line ${i + 1}`} /></td>
                <td><select className="in" style={{ minWidth: 76 }} value={l.uqc} onChange={e => setLine(i, { uqc: e.target.value })} disabled={!it || !!l.from_doc_id}>{it?.units.map((u: any) => <option key={u.uqc} value={u.uqc}>{u.uqc}</option>)}</select></td>
                <td className="amt"><input className="in num" inputMode="decimal" value={l.rate} onChange={e => setLine(i, { rate: e.target.value, manual: true })} aria-label={`Rate, line ${i + 1}`} /></td>
                <td className="amt"><input className="in num" inputMode="decimal" value={l.disc} onChange={e => setLine(i, { disc: e.target.value, manual: true })} aria-label={`Discount, line ${i + 1}`} style={{ width: 60 }} /></td>
                <td className="num">{pl ? f2(pl.taxable) : ''}</td><td className="num">{pl ? <>{pl.gst_rate}%<small>{f2(pl.cgst + pl.sgst + pl.igst)}</small></> : ''}</td>
                <td className="x">{lines.length > 1 && <button className="del" onClick={() => setLines(lines.filter((_, k) => k !== i))} title="Remove line">✕</button>}</td></tr>; })}</tbody></table></div>
          {err && <ul className="errs"><li>{err}</li></ul>}
          {/credit limit/.test(err) && <label className="chkl"><input type="checkbox" checked={h.over} onChange={e => setH({ ...h, over: e.target.checked })} />Allow over limit (owner only)</label>}
          {/price list/.test(err) && <label className="chkl"><input type="checkbox" checked={h.below} onChange={e => setH({ ...h, below: e.target.checked })} />Allow below price list (owner only)</label>}
          <div className="foot">{t ? <span className="pill ok">Total ₹{f2(t.total)}</span> : <span className="pill info">Pick the {S ? 'customer' : 'supplier'} and items</span>}<span className="r"></span>
            <button className="btn" onClick={() => save(false)} disabled={!pv}>Save · Ctrl+S</button><button className="btn p" onClick={() => save(true)} disabled={!pv}>Save and View</button></div>
        </div>
        {REJ(kind) ? <div className="cd"><h2 data-sn="3">Reason <span className="req-mark">*</span></h2><div className="fg one"><textarea className="in" maxLength={300} placeholder="Why the goods were rejected (damaged, wrong item, short shelf life…)" value={h.narration} onChange={e => setH({ ...h, narration: e.target.value })} aria-label="Reason for rejection" /></div></div>
        : <div className="cd"><h2 data-sn="4">Terms and Narration</h2><div className="fg one"><textarea className="in" maxLength={500} placeholder="Terms printed on the document" value={h.terms} onChange={e => setH({ ...h, terms: e.target.value })} />
          <textarea className="in" maxLength={300} placeholder="Internal note" value={h.narration} onChange={e => setH({ ...h, narration: e.target.value })} /></div></div>}
      </div>
      <div className="col view">
        <div className="cd"><h2 data-sn="5">Totals</h2><dl className="kv">{t ? <><dt>Taxable value</dt><dd>{f2(t.taxable)}</dd>{t.cgst ? <><dt>CGST</dt><dd>{f2(t.cgst)}</dd><dt>SGST</dt><dd>{f2(t.sgst)}</dd></> : null}
          {t.igst ? <><dt>IGST</dt><dd>{f2(t.igst)}</dd></> : null}{t.round ? <><dt>Round off</dt><dd>{f2(t.round)}</dd></> : null}<dt><b>Total</b></dt><dd><b>{f2(t.total)}</b></dd></> : <><dt>Totals appear as you add items</dt><dd></dd></>}</dl></div>
        <div className="cd"><h2 data-sn="7">{K.title}s</h2><ul className="ls">{list?.length ? list.slice(0, 12).map(x =>
          <li key={x.id}><button onClick={() => openDoc(x.id, go)}><span className="code">{x.number}</span><span>{x.party}<small><span className={'pill ' + stateCls(x.state)}>{x.state}</span></small></span><span className="r num">{f2(x.total)}</span></button></li>)
          : <li className="note">None saved yet.</li>}</ul></div>
      </div>
    </div>
    <datalist id="nm-doc-parties">{parties.map(l => <option key={l.id} value={l.name}>{l.group_name}</option>)}</datalist>
    <datalist id="nm-doc-items">{items?.filter(i => i.is_active).map(i => <option key={i.id} value={i.name}>{i.code || ''}</option>)}</datalist>
  </div>;
}

/** OV01: a quotation, order, challan or GRN as issued, with what has been done against each line. */
export function DocView({ go, toast }: Ctx) {
  const id = sessionStorage.getItem(VIEW_KEY);
  const { data: d, err, reload } = useLoad<any>(id ? '/api/orders/' + id : null);
  const [ask, setAsk] = useState<null | 'close' | 'cancel'>(null); const [reason, setReason] = useState('');
  if (!id) return <div className="cd empty">Open a document from its screen (Quotation, Sales Order, Delivery Challan, Purchase Order, Goods Receipt or a Rejection).</div>;
  if (err) return <div className="cd empty">{err}</div>;
  if (!d) return <div className="cd empty">Loading…</div>;
  const K = DOC[d.kind as DocKind]; const S = K.side === 'sales'; const doc = d.doc || {}; const t = doc.totals || {};
  const act = async (what: 'approve' | 'close' | 'cancel') => {
    try { await send('POST', `/api/orders/${d.id}/${what}`, { reason }); toast(`${d.number} ${what === 'approve' ? 'approved' : what === 'close' ? 'short-closed' : 'cancelled'}`); setAsk(null); setReason(''); reload(); } catch (e: any) { toast(e.message); }
  };
  const us = doc.supplier, them = doc.party; const anyDisc = d.lines.some((l: any) => Number(l.discount_pct) > 0);
  // UX-05: addresses on the print, as on invoices.
  const addrOf = (x: any) => [x?.line1 || x?.address, x?.line2, [x?.city, x?.pin].filter(Boolean).join(' - ')].filter(Boolean) as string[];
  const coAddr = addrOf(doc.supplier?.address || {}), ptAddr = addrOf(doc.party?.address || doc.party?.city ? doc.party : d.party_contact);
  const open = d.status === 'open';
  return <>
    <div className="path no-print">{S ? 'Sales' : 'Purchase'} › {K.title} › <b>{d.number}</b></div>
    <div className="ph no-print"><div><h1>{K.title} {d.number}</h1><p><span className={'pill ' + stateCls(d.state)}>{d.state}</span>{d.approved_by_name && d.kind === 'purchase_order' && <span className="note"> Approved by {d.approved_by_name}</span>}</p></div>
      <div className="tools"><button className="btn" onClick={() => go(K.code)}>Back</button>
        {open && d.approval === 'pending' && <button className="btn" onClick={() => act('approve')}>Approve</button>}
        {open && d.state !== 'Completed' && d.kind !== 'quotation' && d.made.length > 0 && <button className="btn" onClick={() => setAsk('close')}>Short Close</button>}
        {d.status !== 'cancelled' && !d.made.length && <button className="btn" onClick={() => setAsk('cancel')}>Cancel</button>}
        {open && d.approval !== 'pending' && d.state !== 'Completed' && (NEXT[d.kind] || []).map(n => <button key={n.code} className="btn" onClick={() => makeFrom({ doc_id: d.id, party: d.party, ship_to_id: doc.ship_to?.id }, n.code, go)}>{n.label}</button>)}
        <button className="btn" title="A new document with the same party and items" onClick={() => makeFrom({ party: d.party, ship_to_id: doc.ship_to?.id, terms: doc.terms || '', copy: d.lines.map((l: any) => ({ item: l.item, qty: String(l.qty), uqc: l.uqc, rate: String(l.rate), disc: l.discount_pct ? String(l.discount_pct) : '', godown: l.godown_id || '' })) }, K.code, go)}>Copy as New</button>
        <button className="btn p" onClick={() => window.print()}>Print</button></div></div>
    {ask && <div className="cd no-print"><div className="fg"><label className="fld"><span>{ask === 'close' ? 'Why will the rest not be supplied?' : 'Reason for cancelling'} <i>*</i></span><input className="in" autoFocus maxLength={300} value={reason} onChange={e => setReason(e.target.value)} /></label></div>
      <div className="foot"><span className="r"></span><button className="btn" onClick={() => { setAsk(null); setReason(''); }}>Keep It</button><button className="btn p" disabled={!reason.trim()} onClick={() => act(ask)}>{ask === 'close' ? 'Short Close' : 'Cancel Document'}</button></div></div>}
    <div className="inv">
      {/* Every one of these is our own document (a purchase order is issued by us), so our company heads it; the supplier goes in the box below. */}
      <div className="inv-h"><div><b className="inv-co">{us?.trade || us?.name}</b>{us?.trade && us?.name && us.trade !== us.name && <div>{us.name}</div>}{coAddr.map((x, i) => <div key={i}>{x}</div>)}{(us?.phone || us?.email) && <div>{[us.phone, us.email].filter(Boolean).join(' · ')}</div>}{us?.gstin && <div>GSTIN {us.gstin}</div>}{us?.state && <div>State {d.state_names?.supplier ? d.state_names.supplier + ', ' : ''}code {us.state}</div>}</div>
        <div className="inv-t"><b>{K.title}</b><div>No. <b className="code">{d.number}</b></div><div>Date {ddmmyyyy(d.date)}</div>{d.ref_no && <div>{K.ref} {d.ref_no}</div>}{d.due_date && K.due && <div>{K.due} {ddmmyyyy(d.due_date)}</div>}</div></div>
      <div className="inv-p"><div><span>{S ? 'To' : 'Supplier'}</span><b>{them?.name}</b>{ptAddr.map((x, i) => <div key={i}>{x}</div>)}{them?.gstin ? <div>GSTIN {them.gstin}</div> : <div>Unregistered</div>}{them?.state && <div>State {d.state_names?.party ? d.state_names.party + ', ' : ''}code {them.state}</div>}</div>
        {doc.ship_to && <ShipToBlock s={doc.ship_to} />}
        <div>{d.kind === 'delivery_challan' && <><span>Purpose</span><b>Supply against order; not a tax invoice</b></>}{REJ(d.kind) && <><span>Purpose</span><b>{d.kind === 'rejection_out' ? 'Goods returned to supplier; not a tax invoice' : 'Goods received back from customer'}</b>{d.narration && <div>Reason: {d.narration}</div>}</>}{doc.pos && <div>Place of supply {doc.pos}{d.pos_name ? ' ' + d.pos_name : ''}</div>}{d.kind === 'quotation' && d.due_date && <div><b>Valid until {ddmmyyyy(d.due_date)}</b></div>}</div></div>
      <table className="rp inv-l"><thead><tr><th>#</th><th>Item</th><th>HSN/SAC</th><th className="num">Qty</th><th className="num">Rate</th>{anyDisc && <th className="num">Disc %</th>}<th className="num">Taxable</th><th className="num">GST %</th><th className="num">Tax</th><th className="num no-print">Done</th><th className="num no-print">Pending</th></tr></thead>
        <tbody>{d.lines.map((l: any) => <tr key={l.line_no}><td>{l.line_no}</td><td>{l.item}{l.from_number && <small>From {l.from_number}</small>}{l.godown && <small>{l.godown}</small>}</td><td className="code">{l.hsn || ''}</td><td className="num">{l.qty} {l.uqc}</td><td className="num">{f2(l.rate)}</td>{anyDisc && <td className="num">{l.discount_pct || ''}</td>}
          <td className="num">{f2(l.taxable)}</td><td className="num">{l.gst_rate}</td><td className="num">{f2(l.tax)}</td><td className="num no-print">{l.done || ''}</td><td className="num no-print">{l.left > 0 ? l.left : ''}</td></tr>)}</tbody>
        <tfoot><tr className="tot"><td></td><td colSpan={anyDisc ? 5 : 4}>Total</td><td className="num">{f2(t.taxable)}</td><td></td><td className="num">{f2((t.cgst || 0) + (t.sgst || 0) + (t.igst || 0) + (t.cess || 0))}</td><td className="no-print" colSpan={2}></td></tr></tfoot></table>
      <div className="inv-f"><div><p><b>Total ₹{f2(t.total)}</b> · {doc.words}</p>{doc.terms ? <p><b>Terms:</b> {doc.terms}</p> : d.kind === 'quotation' ? <p className="note">Prices are subject to the terms agreed at the time of order.</p> : null}{d.cancel_reason && <p><b>Cancelled:</b> {d.cancel_reason}</p>}</div></div>
      <div className="inv-s"><div>{d.kind === 'delivery_challan' ? 'Received the above goods in good condition.' : ''}</div><div>For {us?.trade || us?.name}<br /><br /><br />Authorised Signatory</div></div>
    </div>
    {d.made.length > 0 && <div className="cd no-print"><h2 data-sn="1">Made from this document</h2><ul className="ls">{d.made.map((m: any) => <li key={m.id}><span className="code">{m.number}</span><span>{m.kind === 'sales' ? 'Sales invoice' : m.kind === 'purchase' ? 'Purchase bill' : DOC[m.kind as DocKind]?.title}</span><span className="r">{ddmmyyyy(m.date)}</span></li>)}</ul></div>}
  </>;
}
