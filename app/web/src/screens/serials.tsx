// SN01 Serial Numbers: where a unit came from, where it went, warranty. BL01 Barcode Labels: print Code 128 labels for items.
import { useState } from 'react';
import { useLoad, ddmmyyyy } from '../lib/ui';
import { code128 } from '../lib/code128';
import type { Ctx } from '../shell/Shell';
import { openInvoicePrint } from './invoice';

const KIND: Record<string, string> = { opening: 'Opening stock', purchase: 'Purchase', sale: 'Sale', challan_out: 'Delivery challan', goods_receipt: 'Goods receipt',
  sales_return: 'Sales return', purchase_return: 'Purchase return', transfer: 'Transfer', adjust: 'Stock count' };

export function Serials({ go }: Ctx) {
  const [q, setQ] = useState(''); const [ask, setAsk] = useState('');
  const { data, err: error } = useLoad<any[]>(ask.length >= 2 ? `/api/serials?q=${encodeURIComponent(ask)}` : null);
  return <div>
    <div className="path">Inventory › Stock › <b>Serial Numbers</b></div>
    <div className="ph"><div><h1>Serial Numbers</h1><p>Find a unit by its serial or IMEI number: where it came from, who bought it and until when its warranty runs.</p></div>
      <div className="tools rp-bar"><form onSubmit={e => { e.preventDefault(); setAsk(q.trim()); }} className="chips">
        <input className="in" autoFocus placeholder="Serial number or part of it" value={q} onChange={e => setQ(e.target.value)} aria-label="Serial number" />
        <button className="btn p" disabled={q.trim().length < 2}>Find</button></form></div></div>
    {error && <ul className="errs"><li>{error}</li></ul>}
    {data && !data.length && <div className="cd"><p className="empty">No serial number contains “{ask.toUpperCase()}”.</p></div>}
    {data?.map(s => <div className="cd" key={s.id}>
      <h2><span className="code">{s.serial_no}</span> · {s.item}</h2>
      <p className="chips"><span className={`pill ${s.status.startsWith('In stock') ? 'ok' : 'info'}`}>{s.status}</span>
        {s.warranty_to && <span className={`pill ${s.warranty_to >= new Date().toLocaleDateString('en-CA') ? 'ok' : 'warn'}`}>Warranty to {ddmmyyyy(s.warranty_to)}</span>}
        {!s.warranty_months && <span className="note">No warranty set on this item</span>}</p>
      <div className="tw"><table className="rp"><thead><tr><th>Date</th><th>What</th><th>Number</th><th>Party</th><th>Godown</th><th className="num">In / Out</th></tr></thead>
        <tbody>{s.moves.map((m: any, i: number) => <tr key={i}><td>{ddmmyyyy(m.date)}</td><td>{KIND[m.kind] || m.kind}</td>
          <td className="code">{m.voucher_id ? <button className="lnk" onClick={() => openInvoicePrint(m.voucher_id, go)}>{m.number}</button> : m.number || ''}</td><td>{m.party || ''}</td><td>{m.godown}</td>
          <td className="num">{m.qty > 0 ? 'In' : 'Out'}</td></tr>)}</tbody></table></div>
    </div>)}
  </div>;
}

/** A Code 128 barcode as SVG; one module = 1 unit wide, scaled to the given width. */
export function Barcode({ text, height = 40 }: { text: string; height?: number }) {
  let bits = ''; try { bits = code128(text); } catch { return <span className="note">Cannot print “{text}” as a barcode</span>; }
  const q = 10; const w = bits.length + 2 * q; const bars: [number, number][] = [];
  for (let i = 0; i < bits.length;) { if (bits[i] === '1') { let j = i; while (bits[j] === '1') j++; bars.push([i, j - i]); i = j; } else i++; }
  return <svg className="bc" viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" role="img" aria-label={`Barcode ${text}`}>
    {bars.map(([x, n]) => <rect key={x} x={x + q} y={0} width={n} height={height} />)}</svg>;
}

export function BarcodeLabels(_: Ctx) {
  const { data: items } = useLoad<any[]>('/api/items');
  const [name, setName] = useState(''); const [uqc, setUqc] = useState(''); const [count, setCount] = useState('12'); const [price, setPrice] = useState(true);
  const it = items?.find(i => i.name.toLowerCase() === name.trim().toLowerCase());
  const unit = it?.units.find((u: any) => u.uqc === (uqc || it.uqc)) || it?.units[0];
  const text = unit?.barcode || it?.code || '';
  const n = Math.min(200, Math.max(0, Math.floor(Number(count) || 0)));
  const rate = it ? (it.sale_rate || 0) * (unit?.factor || 1) : 0;
  return <div>
    <div className="path no-print">Inventory › Stock › <b>Barcode Labels</b></div>
    <div className="ph"><div><h1>Barcode Labels</h1><p>Print Code 128 labels for an item. The label uses the unit's barcode; if the item has none, its item code. Scan these on bills, challans and goods receipts.</p></div>
      <div className="tools"><button className="btn p" disabled={!text || !n} onClick={() => window.print()}>Print Labels</button></div></div>
    <div className="cd no-print"><div className="fg">
      <label className="fld"><span>Item <i>*</i></span><input className="in" list="nm-bl-items" value={name} onChange={e => { setName(e.target.value); setUqc(''); }} autoComplete="off" /></label>
      <label className="fld"><span>Unit</span><select className="in" value={uqc || it?.uqc || ''} onChange={e => setUqc(e.target.value)} disabled={!it}>{it?.units.map((u: any) => <option key={u.uqc} value={u.uqc}>{u.uqc}{u.barcode ? ` · ${u.barcode}` : ''}</option>)}</select></label>
      <label className="fld"><span>Labels</span><input className="in num" inputMode="numeric" value={count} onChange={e => setCount(e.target.value)} /></label>
      <label className="chkl fl"><input type="checkbox" checked={price} onChange={e => setPrice(e.target.checked)} />Show selling price</label>
    </div>{it && !text && <p className="note">This item has no barcode and no item code. Add one in Items (IT01).</p>}</div>
    {it && text && <div className="labels">{Array.from({ length: n }, (_, k) => <div className="label" key={k}>
      <b>{it.name}</b><Barcode text={text} /><span className="code">{text}</span>
      {price && rate > 0 && <span>₹{rate.toLocaleString('en-IN', { minimumFractionDigits: 2 })} / {unit?.uqc}</span>}</div>)}</div>}
    <datalist id="nm-bl-items">{items?.filter(i => i.is_active && !i.is_service).map(i => <option key={i.id} value={i.name}>{i.code || ''}</option>)}</datalist>
  </div>;
}
