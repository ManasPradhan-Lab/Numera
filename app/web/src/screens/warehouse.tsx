// WMS-01..02 Warehouse: PUT1 Put-away (bins, what is waiting to go into a bin, moves), PCK1 Pick Lists (FIFO bins, confirm pick),
// PKD1 Pack and Dispatch (scan into packages, packing list print, dispatch confirmation).
import { useEffect, useRef, useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { PUT1: 'Put-away', PCK1: 'Pick Lists', PKD1: 'Pack and Dispatch' };
const STATE: Record<string, [string, string]> = { open: ['To pick', 'warn'], picked: ['Picked', 'warn'], packed: ['Packed', 'ok'], dispatched: ['Dispatched', 'mute'], cancelled: ['Cancelled', 'mute'] };
const KIND: Record<string, string> = { rack: 'Rack', floor: 'Floor', bulk: 'Bulk', cold: 'Cold', quarantine: 'Quarantine' };
const q3 = (n: number) => (n ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ s }: { s: string }) => { const [n, k] = STATE[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;

export function WarehouseScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'PUT1';
  return <div>
    <div className="path">Inventory › Warehouse › <b>{TABS[t]}</b></div>
    {t === 'PUT1' && <Putaway {...c} />}{t === 'PCK1' && <Picks {...c} />}{t === 'PKD1' && <Pack {...c} />}
  </div>;
}
const useGodown = () => { const { data } = useLoad<any[]>('/api/godowns'); const [g, setG] = useState(''); return { list: data ?? [], g, setG }; };
function Summary({ g }: { g: string }) {
  const { data: s } = useLoad<any>(g ? '/api/warehouse/summary?godown_id=' + g : null); if (!s) return null;
  return <section className="kp">{[['Bins in Use', s.bins], ['Items to Put Away', s.to_put], ['Binned Beyond Stock', s.excess], ['To Pick', s.open], ['To Pack', s.picked], ['To Dispatch', s.packed]]
    .map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>;
}

// ---------- PUT1 ----------
function Putaway({ go, toast }: Ctx) {
  const { list: gs, g: pickG, setG } = useGodown(); const { data: pos, reload } = useLoad<any>('/api/warehouse/putaway' + (pickG ? '?godown_id=' + pickG : '')); const g = pickG || pos?.godown?.id || '';
  const { data: bs, reload: rb } = useLoad<any>(g ? '/api/warehouse/bins?godown_id=' + g : null);
  const [sel, setSel] = useState<any>(null); const [x, setX] = useState<any>({}); const [nb, setNb] = useState<any>(null); const [msg, setMsg] = useState('');
  const bins: any[] = (bs?.bins ?? []).filter((b: any) => b.active); const items: any[] = pos?.items ?? [];
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { await fn(); toast(m); setSel(null); setNb(null); reload(); rb(); } catch (e: any) { setMsg(e.message); } };
  const open = (it: any) => { setMsg(''); setNb(null); setSel(it); const best = it.bins[0]?.bin_id ?? bins.find(b => !b.total)?.id ?? ''; setX({ bin_id: best, qty: it.to_put || '', from_bin: it.bins[0]?.bin_id ?? '', to_bin: '', mqty: '', abin: it.bins[0]?.bin_id ?? '', aqty: it.excess || '' }); };
  const exp = () => csv('Bin Stock', [['Bin', 'Zone', 'Kind', 'Item', 'Qty'], ...(bs?.bins ?? []).flatMap((b: any) => b.items.length ? b.items.map((i: any) => [b.code, b.zone ?? '', KIND[b.kind], i.item, i.qty]) : [[b.code, b.zone ?? '', KIND[b.kind], '', 0]])]);
  return <>
    <div className="ph"><div><h1>Put-away</h1><p>Bins inside the godown and what sits in each. Stock that came in (purchase, receipt, production) waits here until it is put into a bin; goods billed without a pick list show as binned beyond stock until taken off.</p></div>
      <div className="tools rp-bar"><select className="in" aria-label="Godown" value={g} onChange={e => { setG(e.target.value); setSel(null); }}>{gs.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <button className="btn" onClick={exp} disabled={!bs}>Export</button><button className="btn p" onClick={() => { setMsg(''); setSel(null); setNb({ aisles: 'A', racks: 5, levels: 3, code: '', zone: '', kind: 'rack', capacity: '' }); }}>New Bins</button></div></div>
    <Tabs t="PUT1" go={go} /><Summary g={g} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Items</h2><div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">In Godown</th><th className="num">In Bins</th><th className="num">To Put Away</th><th className="num">Beyond Stock</th><th>Bins</th></tr></thead>
      <tbody>{items.length ? items.map(it => <tr key={it.item_id} className="click" onClick={() => open(it)}><td>{it.item}{it.code ? <small className="mono">{it.code}</small> : null}</td><td className="num">{q3(it.stock)}</td><td className="num">{q3(it.in_bins)}</td>
        <td className={'num' + (it.to_put ? ' neg-t' : '')}>{it.to_put ? q3(it.to_put) : ''}</td><td className={'num' + (it.excess ? ' neg-t' : '')}>{it.excess ? q3(it.excess) : ''}</td><td className="wr">{it.bins.map((b: any) => `${b.bin} (${q3(b.qty)})`).join(', ')}</td></tr>)
        : <tr><td colSpan={6} className="empty">{pos ? 'No stock in this godown.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Bins</h2><div className="tw"><table className="rp"><thead><tr><th>Bin</th><th>Zone</th><th>Kind</th><th className="num">Holds</th><th className="num">Room</th><th>Items</th></tr></thead>
        <tbody>{(bs?.bins ?? []).length ? bs.bins.map((b: any) => <tr key={b.id}><td className="mono">{b.code}{!b.active ? <small>not in use</small> : null}</td><td>{b.zone ?? ''}</td><td>{KIND[b.kind]}</td><td className="num">{q3(b.total)}</td><td className="num">{b.free == null ? '' : q3(b.free)}</td>
          <td className="wr">{b.items.map((i: any) => `${i.item} ${q3(i.qty)}`).join(', ')}</td></tr>) : <tr><td colSpan={6} className="empty">{bs ? 'No bins yet. Make them with New Bins.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="3">{sel.item}</h2><p className="note">In godown {q3(sel.stock)}, in bins {q3(sel.in_bins)}{sel.awaiting_pick ? `, billed and waiting to be picked ${q3(sel.awaiting_pick)}` : ''}{sel.picked_not_billed ? `, picked for orders not yet billed ${q3(sel.picked_not_billed)}` : ''}.</p>
        {sel.to_put > 0 && <><h2 data-sn="4">Put Away</h2><div className="fg"><label className="fld"><span>Bin</span><select className="in" autoFocus value={x.bin_id} onChange={e => setX({ ...x, bin_id: e.target.value })}><option value="">Choose…</option>{bins.map(b => <option key={b.id} value={b.id}>{b.code}{b.free != null ? ` (room ${q3(b.free)})` : ''}</option>)}</select></label>
          <label className="fld"><span>Qty</span><input className="in" value={x.qty} onChange={e => setX({ ...x, qty: e.target.value })} /></label>
          <button className="btn" onClick={() => run(() => send('POST', '/api/warehouse/putaway', { godown_id: g, lines: [{ item_id: sel.item_id, bin_id: x.bin_id, qty: x.qty }] }), 'Put away')}>Put Away</button></div></>}
        {sel.bins.length > 0 && <><h2 data-sn="5">Move Between Bins</h2><div className="fg"><label className="fld"><span>From</span><select className="in" value={x.from_bin} onChange={e => setX({ ...x, from_bin: e.target.value })}>{sel.bins.map((b: any) => <option key={b.bin_id} value={b.bin_id}>{b.bin} ({q3(b.qty)})</option>)}</select></label>
          <label className="fld"><span>To</span><select className="in" value={x.to_bin} onChange={e => setX({ ...x, to_bin: e.target.value })}><option value="">Choose…</option>{bins.filter(b => b.id !== x.from_bin).map(b => <option key={b.id} value={b.id}>{b.code}</option>)}</select></label>
          <label className="fld"><span>Qty</span><input className="in" value={x.mqty} onChange={e => setX({ ...x, mqty: e.target.value })} /></label>
          <button className="btn" onClick={() => run(() => send('POST', '/api/warehouse/move', { item_id: sel.item_id, from_bin: x.from_bin, to_bin: x.to_bin, qty: x.mqty }), 'Moved')}>Move</button></div></>}
        {sel.excess > 0 && <><h2 data-sn="6">Take Off a Bin</h2><p className="note">{q3(sel.excess)} is in bins but has already gone out of the godown's stock.</p><div className="fg">
          <label className="fld"><span>Bin</span><select className="in" value={x.abin} onChange={e => setX({ ...x, abin: e.target.value })}>{sel.bins.map((b: any) => <option key={b.bin_id} value={b.bin_id}>{b.bin} ({q3(b.qty)})</option>)}</select></label>
          <label className="fld"><span>Qty</span><input className="in" value={x.aqty} onChange={e => setX({ ...x, aqty: e.target.value })} /></label>
          <button className="btn" onClick={() => run(() => send('POST', '/api/warehouse/adjust', { item_id: sel.item_id, bin_id: x.abin, qty: x.aqty }), 'Taken off the bin')}>Take Off</button></div></>}
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button></div></div></div>}
      {nb && <div className="col view"><div className="cd"><h2 data-sn="7">New Bins</h2><p className="note">Give aisles (A, B, C), racks per aisle and levels per rack to make codes like A-01-1; or one bin code.</p><div className="fg">
        <label className="fld"><span>Aisles</span><input className="in" autoFocus value={nb.aisles} onChange={e => setNb({ ...nb, aisles: e.target.value })} /></label>
        <label className="fld"><span>Racks per Aisle</span><input className="in" value={nb.racks} onChange={e => setNb({ ...nb, racks: e.target.value })} /></label>
        <label className="fld"><span>Levels per Rack</span><input className="in" value={nb.levels} onChange={e => setNb({ ...nb, levels: e.target.value })} /></label>
        <label className="fld"><span>Or One Bin Code</span><input className="in" value={nb.code} onChange={e => setNb({ ...nb, code: e.target.value })} /></label>
        <label className="fld"><span>Zone</span><input className="in" value={nb.zone} onChange={e => setNb({ ...nb, zone: e.target.value })} /></label>
        <label className="fld"><span>Kind</span><select className="in" value={nb.kind} onChange={e => setNb({ ...nb, kind: e.target.value })}>{Object.entries(KIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Capacity (Units)</span><input className="in" value={nb.capacity} placeholder="No limit if blank" onChange={e => setNb({ ...nb, capacity: e.target.value })} /></label></div>
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setNb(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/warehouse/bins', { godown_id: g, ...nb, ...(nb.code ? { aisles: undefined } : {}) }), 'Bins made')}>Make Bins</button></div></div></div>}</div>
  </>;
}

// ---------- PCK1 ----------
function Picks({ go, toast, company }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/warehouse/pick-lists'); const { data: src, reload: rs } = useLoad<any[]>('/api/warehouse/pick-sources');
  const [f, setF] = useState<any>(null); const [sel, setSel] = useState<any>(null); const [x, setX] = useState<any>({}); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); try { const r = await fn(); toast(m(r)); setF(null); setSel(null); reload(); rs(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => list && csv('Pick Lists', [['Pick list', 'Date', 'For', 'Party', 'Godown', 'Picker', 'Item', 'Qty', 'Bins', 'Status'], ...list.flatMap(p => p.lines.map((l: any) => [p.number, p.date, p.doc, p.party, p.godown, p.picker ?? '', l.item, l.qty, (l.picked ?? l.from ?? []).map((b: any) => `${b.bin}:${b.qty}`).join(' '), p.status]))]);
  return <>
    <div className="ph"><div><h1>Pick Lists</h1><p>A pick list for a sales order or invoice tells the picker which bins to take each item from, oldest stock first. Confirm what was picked; a short pick needs a note. Picked goods then go to packing.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => { setMsg(''); setSel(null); setF({ src: '', picker: '' }); }}>New Pick List</button></div></div>
    <Tabs t="PCK1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Pick List</th><th>For</th><th>Party</th><th>Items</th><th>Picker</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(p => <tr key={p.id} className="click" onClick={() => { setMsg(''); setF(null); setSel(p); setX({ picker: p.picker ?? '', note: '', reason: '' }); }}><td className="mono">{p.number}<small>{ddmmyyyy(p.date)}</small></td><td className="mono">{p.doc}</td><td>{p.party}</td>
        <td className="wr">{p.lines.map((l: any) => `${l.item} ${q3(l.qty)}`).join(', ')}</td><td>{p.picker ?? ''}</td><td><Pill s={p.status} /></td></tr>)
        : <tr><td colSpan={6} className="empty">{list ? 'No pick lists yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">New Pick List</h2><div className="fg">
        <label className="fld wide"><span>Sales Order or Invoice</span><select className="in" autoFocus value={f.src} onChange={e => setF({ ...f, src: e.target.value })}><option value="">Choose…</option>{(src ?? []).map(s => <option key={s.id} value={s.kind + ':' + s.id}>{s.number} {s.party} ({s.kind === 'order' ? 'order' : 'invoice'} {ddmmyyyy(s.date)})</option>)}</select></label>
        <label className="fld"><span>Picker</span><input className="in" value={f.picker} onChange={e => setF({ ...f, picker: e.target.value })} /></label></div>
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => { const [k, id] = f.src.split(':'); run(() => send('POST', '/api/warehouse/pick-lists', { [k === 'order' ? 'trade_doc_id' : 'voucher_id']: id, picker: f.picker }), r => `${r.number} made`); }}>Make Pick List</button></div></div></div>}
      {sel && <div className="col view"><div className="cd print-solo"><div className="print-only prn-head"><b className="inv-co">{company?.name}</b><span>Pick List</span></div><h2 data-sn="2">{sel.number} · {sel.doc}</h2><p className="note">{sel.party}; {sel.godown}{sel.cancel_reason ? `. ${sel.cancel_reason}` : ''}</p>
        <div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">Qty</th><th>{sel.status === 'open' ? 'Take From' : 'Picked From'}</th></tr></thead>
          <tbody>{sel.lines.map((l: any) => <tr key={l.item_id}><td>{l.item}</td><td className="num">{q3(l.qty)}</td><td className="mono">{(sel.status === 'open' ? l.from : l.picked ?? []).map((b: any) => `${b.bin} × ${q3(b.qty)}`).join(', ')}{l.short ? <small className="neg-t">short {q3(l.short)}</small> : null}</td></tr>)}</tbody></table></div>
        {sel.status === 'open' && <div className="fg"><label className="fld"><span>Picker</span><input className="in" autoFocus value={x.picker} onChange={e => setX({ ...x, picker: e.target.value })} /></label>
          <label className="fld wide"><span>Note (if short)</span><input className="in" value={x.note} onChange={e => setX({ ...x, note: e.target.value })} /></label></div>}
        {!['dispatched', 'cancelled'].includes(sel.status) && <div className="fg"><label className="fld wide"><span>Reason (to cancel)</span><input className="in" value={x.reason} onChange={e => setX({ ...x, reason: e.target.value })} /></label></div>}
        <div className="print-only gk-sign"><div>Picked by{sel.picker ? ': ' + sel.picker : ''}</div><div>Checked by</div><div>Date</div></div>
        <Err msg={msg} />
        <div className="foot">{!['dispatched', 'cancelled'].includes(sel.status) && <button className="btn" onClick={() => run(() => send('POST', `/api/warehouse/pick-lists/${sel.id}/cancel`, { reason: x.reason }), () => `${sel.number} cancelled`)}>Cancel</button>}
          <button className="btn" onClick={() => window.print()}>Print</button><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {sel.status === 'open' ? <button className="btn p" onClick={() => run(() => send('POST', `/api/warehouse/pick-lists/${sel.id}/pick`, { picker: x.picker, note: x.note }), r => r.short ? 'Picked short' : 'Picked')}>Confirm Pick</button>
            : <button className="btn p" onClick={() => go('PKD1')}>Pack</button>}</div></div></div>}</div>
  </>;
}

// ---------- PKD1 ----------
function Pack({ go, toast, company }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/warehouse/pick-lists'); const todo = (list ?? []).filter(p => ['picked', 'packed'].includes(p.status));
  const [pid, setPid] = useState(''); const pick = pid || todo[0]?.id || ''; const { data: p, reload: rp } = useLoad<any>(pick ? '/api/warehouse/pick-lists/' + pick : null);
  const [code, setCode] = useState(''); const [box, setBox] = useState<any>({ weight_kg: '', dims: '' }); const [ref, setRef] = useState(''); const [msg, setMsg] = useState(''); const [last, setLast] = useState('');
  const scanRef = useRef<HTMLInputElement>(null); useEffect(() => { scanRef.current?.focus(); }, [pick, p?.status]);
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); try { const r = await fn(); const t = m(r); toast(t); setLast(t); rp(); reload(); } catch (e: any) { setMsg(e.message); } };
  const scan = () => { const c = code.trim(); if (!c) return; setCode(''); run(() => send('POST', `/api/warehouse/pick-lists/${pick}/scan`, { code: c }), r => `${r.item} +${q3(r.added)} into package ${r.package}; ${q3(r.left)} left to pack`); };
  return <>
    <div className="ph"><div><h1>Pack and Dispatch</h1><p>Scan each item's code, box barcode or serial number into the open package; Numera refuses anything not picked or already packed. Close a package with its weight, mark the list packed, print the packing list and confirm when it leaves.</p></div>
      <div className="tools rp-bar"><select className="in" aria-label="Pick list" value={pick} onChange={e => { setPid(e.target.value); setMsg(''); setLast(''); }}>{todo.length ? todo.map(x => <option key={x.id} value={x.id}>{x.number} {x.doc} {x.party}</option>) : <option value="">Nothing to pack</option>}</select>
        <button className="btn" onClick={() => window.print()} disabled={!p}>Print Packing List</button>
        {p?.status === 'packed' ? <button className="btn p" onClick={() => run(() => send('POST', `/api/warehouse/pick-lists/${pick}/dispatch`, { ref }), r => `Dispatched: ${r.ref}`)}>Confirm Dispatch</button>
          : <button className="btn p" onClick={() => run(() => send('POST', `/api/warehouse/pick-lists/${pick}/packed`, {}), r => `Packed in ${r.packages} packages`)} disabled={!p}>Mark Packed</button>}</div></div>
    <Tabs t="PKD1" go={go} /><Err msg={msg} />
    {p ? <div className="ent"><div className="col view"><div className="cd inv pk print-solo"><div className="print-only prn-head"><b className="inv-co">{company?.name}</b><span>Packing List</span></div><h2 data-sn="1">Packing List {p.number} · {p.doc}</h2><p className="note">{p.party}; {p.godown}; {p.packages.length} packages{p.packages.some((k: any) => k.weight_kg) ? `, ${q3(p.packages.reduce((a: number, k: any) => a + (+k.weight_kg || 0), 0))} kg` : ''}</p>
        <div className="tw"><table className="rp"><thead><tr><th>Package</th><th>Item</th><th className="num">Qty</th><th>Serials</th><th>Weight / Size</th></tr></thead>
          <tbody>{p.packages.length ? p.packages.flatMap((k: any) => k.lines.map((l: any, i: number) => <tr key={k.seq + l.item_id}><td>{i === 0 ? `${k.seq}${k.closed ? '' : ' (open)'}` : ''}</td><td>{l.item}</td><td className="num">{q3(l.qty)}</td><td className="mono">{(l.serials ?? []).join(', ')}</td><td>{i === 0 ? [k.weight_kg ? `${k.weight_kg} kg` : '', k.dims ?? ''].filter(Boolean).join(', ') : ''}</td></tr>))
            : <tr><td colSpan={5} className="empty">Nothing packed yet.</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Still to Pack</h2><div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">Picked</th><th className="num">Packed</th><th className="num">Left</th></tr></thead>
        <tbody>{p.lines.map((l: any) => <tr key={l.item_id}><td>{l.item}</td><td className="num">{q3(l.picked_qty)}</td><td className="num">{q3(l.packed_qty)}</td><td className={'num' + (l.picked_qty > l.packed_qty ? ' neg-t' : '')}>{q3(l.picked_qty - l.packed_qty)}</td></tr>)}</tbody></table></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="3">{p.status === 'picked' ? 'Scan' : p.status === 'packed' ? 'Dispatch' : STATE[p.status]?.[0]}</h2>
        {p.status === 'picked' && <><div className="fg"><label className="fld wide"><span>Item Code, Barcode or Serial</span><input ref={scanRef} className="in mono" value={code} onChange={e => setCode(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); scan(); } }} /></label></div>
          {last && <p className="note">{last}</p>}
          <h2 data-sn="4">Close Package</h2><div className="fg"><label className="fld"><span>Weight kg</span><input className="in" value={box.weight_kg} onChange={e => setBox({ ...box, weight_kg: e.target.value })} /></label>
            <label className="fld"><span>Size</span><input className="in" value={box.dims} placeholder="60x40x40 cm" onChange={e => setBox({ ...box, dims: e.target.value })} /></label>
            <button className="btn" onClick={() => run(() => send('POST', `/api/warehouse/pick-lists/${pick}/close-package`, box), r => `Package ${r.package} closed`)}>Close Package</button></div></>}
        {p.status === 'packed' && <div className="fg"><label className="fld wide"><span>Vehicle or LR</span><input className="in" autoFocus value={ref} placeholder="Taken from the Logistics trip if blank" onChange={e => setRef(e.target.value)} /></label></div>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => go('PCK1')}>Close</button></div></div></div></div>
      : <div className="cd"><p className="empty">{list ? 'No picked lists waiting to be packed.' : 'Loading…'}</p></div>}
  </>;
}
