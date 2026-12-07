// PS01 Physical Stock: count sheet for a godown, differences posted as stock adjustments. RO01 Reorder: what to buy, turned into purchase orders.
import { useMemo, useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const today = () => new Date().toLocaleDateString('en-CA');
const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const PO_PREFILL = 'nm_po_prefill';

export function PhysicalStock({ toast }: Ctx) {
  const { data: godowns } = useLoad<any[]>('/api/godowns');
  const { data: list, reload } = useLoad<any[]>('/api/stock/counts');
  const [h, setH] = useState({ date: today(), godown: '', narration: '', q: '' });
  const g = h.godown || godowns?.[0]?.id || '';
  const { data: sheet, reload: reSheet } = useLoad<any>(g ? `/api/stock/count-sheet?godown=${g}&date=${h.date}` : null);
  const [counted, setCounted] = useState<Record<string, string>>({}); const [reason, setReason] = useState<Record<string, string>>({});
  const [err, setErr] = useState(''); const [cancelling, setCancelling] = useState<any>(null); const [why, setWhy] = useState('');
  const rows = useMemo(() => (sheet?.rows || []).filter((r: any) => !h.q || r.name.toLowerCase().includes(h.q.toLowerCase()) || (r.code || '').toLowerCase().includes(h.q.toLowerCase())), [sheet, h.q]);
  const entered = (sheet?.rows || []).filter((r: any) => counted[r.item_id] !== undefined && counted[r.item_id] !== '');
  const diff = (r: any) => Math.round((Number(counted[r.item_id]) - r.book) * 1000) / 1000;
  const short = entered.filter((r: any) => diff(r) < 0).reduce((a: number, r: any) => a - diff(r) * r.rate, 0), excess = entered.filter((r: any) => diff(r) > 0).reduce((a: number, r: any) => a + diff(r) * r.rate, 0);
  const save = async () => {
    try { const r = await send('POST', '/api/stock/counts', { date: h.date, godown_id: g, narration: h.narration, lines: entered.map((x: any) => ({ item_id: x.item_id, counted: Number(counted[x.item_id]), reason: reason[x.item_id] })) });
      toast(`${r.number} saved · ${r.differences} difference${r.differences === 1 ? '' : 's'} · shortage ₹${f2(r.shortage)} · excess ₹${f2(r.excess)}`); setCounted({}); setReason({}); setErr(''); reload(); reSheet(); } catch (e: any) { setErr(e.message); }
  };
  const cancel = async () => { try { await send('POST', `/api/stock/counts/${cancelling.id}/cancel`, { reason: why }); toast(`${cancelling.number} cancelled`); setCancelling(null); setWhy(''); reload(); reSheet(); } catch (e: any) { toast(e.message); } };
  const gname = godowns?.find(x => x.id === g)?.name || '';
  return <div>
    <div className="path">Inventory › Stock › <b>Physical Stock</b></div>
    <div className="ph"><div><h1>Physical Stock</h1><p>Enter what was counted. The difference from the books is posted as a stock adjustment on that date; the closing stock in the Profit and Loss and Balance Sheet follows.</p></div>
      <div className="tools"><button className="btn" disabled={!sheet} onClick={() => csv(`count-sheet-${gname}-${h.date}.csv`, [['Item', 'Code', 'Group', 'Unit', 'Book Qty', 'Counted'], ...(sheet?.rows || []).map((r: any) => [r.name, r.code || '', r.group || '', r.uqc, r.book, ''])])}>Blank Count Sheet (Excel)</button></div></div>
    <div className="ent">
      <div className="col view">
        <div className="cd"><h2 data-sn="1">Count</h2><div className="fg">
          <label className="fld"><span>Counted On <i>*</i></span><DateInput className="in" value={h.date} onChange={e => setH({ ...h, date: e.target.value })} /></label>
          <label className="fld"><span>Godown <i>*</i></span><select className="in" value={g} onChange={e => { setH({ ...h, godown: e.target.value }); setCounted({}); }}>{godowns?.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
          <label className="fld"><span>Find Item</span><input className="in" value={h.q} onChange={e => setH({ ...h, q: e.target.value })} placeholder="Name or code" /></label>
          <label className="fld"><span>Note</span><input className="in" maxLength={300} value={h.narration} onChange={e => setH({ ...h, narration: e.target.value })} placeholder="Counted by…" /></label>
        </div></div>
        <div className="cd"><h2 data-sn="2">Items in {gname}</h2>
          <div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">Book Qty</th><th className="num">Counted</th><th className="num">Difference</th><th className="num">Value ₹</th><th>Reason</th></tr></thead>
            <tbody>{rows.map((r: any) => { const has = counted[r.item_id] !== undefined && counted[r.item_id] !== ''; const d = has ? diff(r) : 0;
              return <tr key={r.item_id}><td>{r.name}{r.group && <small>{r.group}</small>}</td><td className="num">{r.book} {r.uqc}</td>
                <td className="amt"><input className="in num" inputMode="decimal" value={counted[r.item_id] ?? ''} onChange={e => setCounted({ ...counted, [r.item_id]: e.target.value })} aria-label={`Counted ${r.name}`} style={{ width: 90 }} /></td>
                <td className={'num' + (d < 0 ? ' neg' : '')}>{has ? (d > 0 ? '+' : '') + d : ''}</td><td className="num">{has && d ? f2(d * r.rate) : ''}</td>
                <td>{has && d !== 0 && <input className="in" maxLength={100} value={reason[r.item_id] ?? ''} onChange={e => setReason({ ...reason, [r.item_id]: e.target.value })} placeholder="Breakage, theft…" />}</td></tr>; })}
              {!rows.length && <tr><td colSpan={6} className="note">No stock items.</td></tr>}</tbody></table></div>
          {err && <ul className="errs"><li>{err}</li></ul>}
          <div className="foot"><span className="pill info">{entered.length} counted</span>{short > 0 && <span className="pill bad">Shortage ₹{f2(short)}</span>}{excess > 0 && <span className="pill ok">Excess ₹{f2(excess)}</span>}<span className="r"></span>
            <button className="btn p" disabled={!entered.length} onClick={save}>Post Count</button></div></div>
      </div>
      <div className="col view">
        <div className="cd"><h2 data-sn="3">Counts</h2><ul className="ls">{list?.length ? list.slice(0, 15).map(x => { const s = x.lines.filter((l: any) => l.diff < 0).reduce((a: number, l: any) => a - l.value, 0);
          return <li key={x.id}><button onClick={() => x.status === 'posted' && setCancelling(x)} title={x.status === 'posted' ? 'Click to cancel' : x.cancel_reason}><span className="code">{x.number}</span>
            <span>{x.godown}<small>{ddmmyyyy(x.date)} · {x.lines.filter((l: any) => l.diff).length} differences{s ? ' · short ₹' + f2(s) : ''}{x.status === 'cancelled' ? ' · Cancelled' : ''}</small></span></button></li>; })
          : <li className="note">No counts yet.</li>}</ul></div>
        {cancelling && <div className="cd"><h2 data-sn="4">Cancel {cancelling.number}</h2><div className="fg one"><label className="fld"><span>Reason <i>*</i></span><input className="in" autoFocus value={why} onChange={e => setWhy(e.target.value)} /></label></div>
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => setCancelling(null)}>Keep It</button><button className="btn p" disabled={!why.trim()} onClick={cancel}>Cancel Count</button></div></div>}
      </div>
    </div>
  </div>;
}

export function Reorder({ go }: Ctx) {
  const { data: rows } = useLoad<any[]>('/api/stock/reorder');
  const [pick, setPick] = useState<Record<string, string>>({});
  const qty = (r: any) => pick[r.item_id] ?? String(r.suggest);
  const bySupplier = useMemo(() => { const m = new Map<string, any[]>(); for (const r of rows || []) { const k = r.supplier || ''; if (!m.has(k)) m.set(k, []); m.get(k)!.push(r); } return [...m.entries()]; }, [rows]);
  const makePO = (supplier: string, list: any[]) => {
    sessionStorage.setItem(PO_PREFILL, JSON.stringify({ party: supplier, lines: list.filter(r => Number(qty(r)) > 0).map(r => ({ item: r.name, qty: qty(r), uqc: r.uqc, rate: r.rate ?? '' })) }));
    go('PO01');
  };
  return <div>
    <div className="path">Inventory › Stock › <b>Reorder</b></div>
    <div className="ph"><div><h1>Reorder</h1><p>Items at or below their reorder level (set on Items, IT01). What is already on open purchase orders is taken off; the suggestion is at least the item's reorder quantity.</p></div></div>
    {!rows ? <div className="cd empty">Loading…</div> : !rows.length ? <div className="cd empty">Nothing is below its reorder level.</div> : bySupplier.map(([sup, list]) =>
      <div className="cd" key={sup}><h2 data-sn="1">{sup || 'No usual supplier set'}</h2>
        <div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">In Stock</th><th className="num">Reorder Level</th><th className="num">On Order</th><th className="num">Order Qty</th><th className="num">Last Rate ₹</th></tr></thead>
          <tbody>{list.map(r => <tr key={r.item_id}><td>{r.name}</td><td className={'num' + (r.stock < 0 ? ' neg' : '')}>{r.stock} {r.uqc}</td><td className="num">{r.level}</td><td className="num">{r.on_order || ''}</td>
            <td className="amt"><input className="in num" inputMode="decimal" value={qty(r)} onChange={e => setPick({ ...pick, [r.item_id]: e.target.value })} aria-label={`Order quantity ${r.name}`} style={{ width: 90 }} /></td><td className="num">{r.rate ? f2(r.rate) : ''}</td></tr>)}</tbody></table></div>
        <div className="foot"><span className="r"></span><button className="btn p" onClick={() => makePO(sup, list)}>Make Purchase Order</button></div></div>)}
  </div>;
}

/** EX02 Expiry: batches with stock that have expired or expire within the days chosen. */
export function Expiry(_: Ctx) {
  const [days, setDays] = useState('90'); const [date, setDate] = useState(today());
  const { data } = useLoad<any>(`/api/stock/expiry?date=${date}&days=${Number(days) || 0}`);
  return <div>
    <div className="path">Inventory › Stock › <b>Expiry</b></div>
    <div className="ph"><div><h1>Expiry</h1><p>{data ? <>Batches with stock that expire within {data.days} days of {ddmmyyyy(data.date)}: ₹{f2(data.value)} at cost{data.expired ? <> · <span className="pill bad">{data.expired} already expired</span></> : null}</> : 'Loading…'}</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>As on</span><DateInput className="in" value={date} onChange={e => setDate(e.target.value)} /></label>
        <label className="rp-d"><span>Within days</span><input className="in num" inputMode="numeric" value={days} onChange={e => setDays(e.target.value)} style={{ width: 70 }} /></label>
        {data && <button className="btn" onClick={() => csv(`expiry-${date}.csv`, [['Item', 'Batch', 'Godown', 'Expiry', 'Days left', 'Qty', 'Value'], ...data.rows.map((r: any) => [r.item, r.batch_no, r.godown, r.expiry_date, r.days_left, r.qty, r.value])])}>Excel</button>}</div></div>
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Item</th><th>Batch</th><th>Godown</th><th>Expiry</th><th className="num">Days Left</th><th className="num">Qty</th><th className="num">Value ₹</th></tr></thead>
      <tbody>{data?.rows.map((r: any, i: number) => <tr key={i}><td>{r.item}</td><td className="code">{r.batch_no}</td><td>{r.godown}</td><td>{ddmmyyyy(r.expiry_date)}</td>
        <td className="num">{r.days_left < 0 ? <span className="pill bad">Expired {-r.days_left}d ago</span> : r.days_left}</td><td className="num">{r.qty} {r.uqc}</td><td className="num">{f2(r.value)}</td></tr>)}
        {data && !data.rows.length && <tr><td colSpan={7} className="empty">Nothing expires in this period.</td></tr>}</tbody></table></div></div>
  </div>;
}

/** SA02 Stock Ageing: closing stock by age of receipt. MV01 Stock Movement: fast, slow and non-moving items over a period. */
export function StockAgeing(_: Ctx) {
  const [date, setDate] = useState(today());
  const { data } = useLoad<any>(`/api/stock/ageing?date=${date}`);
  return <div>
    <div className="path">Inventory › Stock › <b>Stock Ageing</b></div>
    <div className="ph"><div><h1>Stock Ageing</h1><p>{data ? <>Closing stock ₹{f2(data.value)} on {ddmmyyyy(data.date)}, aged by when it came in (latest receipts are taken to be in stock). Over 90 days: ₹{f2(data.totals[3] + data.totals[4])}</> : 'Loading…'}</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>As on</span><DateInput className="in" value={date} onChange={e => setDate(e.target.value)} /></label>
        {data && <button className="btn" onClick={() => csv(`stock-ageing-${date}.csv`, [['Item', 'Qty', 'Value', ...data.labels.map((l: string) => l + ' days'), 'Oldest (days)'], ...data.rows.map((r: any) => [r.name, r.qty, r.value, ...r.buckets.map((b: any) => b.value), r.oldest])])}>Excel</button>}</div></div>
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Value ₹</th>{data?.labels.map((l: string) => <th key={l} className="num">{l} days</th>)}<th className="num">Oldest</th></tr></thead>
      <tbody>{data?.rows.map((r: any) => <tr key={r.item_id}><td>{r.name}</td><td className="num">{r.qty} {r.uqc}</td><td className="num">{f2(r.value)}</td>
        {r.buckets.map((b: any, k: number) => <td key={k} className={'num' + (k >= 3 && b.value ? ' neg' : '')}>{b.value ? f2(b.value) : ''}{b.qty ? <small>{b.qty} {r.uqc}</small> : null}</td>)}<td className="num">{r.oldest} d</td></tr>)}
        {data && !data.rows.length && <tr><td colSpan={9} className="empty">No stock on this date.</td></tr>}</tbody>
      {data && <tfoot><tr className="tot"><td>Total</td><td></td><td className="num">{f2(data.value)}</td>{data.totals.map((t: number, k: number) => <td key={k} className="num">{f2(t)}</td>)}<td></td></tr></tfoot>}</table></div></div>
  </div>;
}

export function StockMovement(_: Ctx) {
  const [to, setTo] = useState(today()); const [from, setFrom] = useState('');
  const { data } = useLoad<any>(`/api/stock/movement?to=${to}${from ? '&from=' + from : ''}`);
  const pill = (c: string) => <span className={'pill ' + (c === 'Fast' ? 'ok' : c === 'Medium' ? 'info' : c === 'Slow' ? 'warn' : 'bad')}>{c}</span>;
  return <div>
    <div className="path">Inventory › Stock › <b>Stock Movement</b></div>
    <div className="ph"><div><h1>Stock Movement</h1><p>{data ? <>Goods out (sales, challans, consumption, returns to suppliers) over {data.days} days. Turns = quantity out ÷ average stock. Non-moving stock ₹{f2(data.value.non)}, slow ₹{f2(data.value.slow)}.</> : 'Loading…'}</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>From</span><DateInput className="in" value={from || data?.from || ''} onChange={e => setFrom(e.target.value)} /></label>
        <label className="rp-d"><span>To</span><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} /></label>
        {data && <button className="btn" onClick={() => csv(`stock-movement-${data.from}-${data.to}.csv`, [['Item', 'Class', 'Opening', 'Out', 'Closing', 'Value', 'Turns', 'Cover days', 'Last sale', 'Days since sale'], ...data.rows.map((r: any) => [r.name, r.class, r.opening, r.out, r.closing, r.value, r.turns ?? '', r.cover_days ?? '', r.last_sale ?? '', r.days_since_sale ?? ''])])}>Excel</button>}</div></div>
    {data && <div className="rp-cards"><div className="cd"><span>Fast</span><b>₹{f2(data.value.fast)}</b></div><div className="cd"><span>Medium</span><b>₹{f2(data.value.medium)}</b></div><div className="cd"><span>Slow</span><b>₹{f2(data.value.slow)}</b></div><div className="cd"><span>Non-moving</span><b>₹{f2(data.value.non)}</b></div></div>}
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Item</th><th>Class</th><th className="num">Opening</th><th className="num">Out</th><th className="num">Closing</th><th className="num">Value ₹</th><th className="num">Turns</th><th className="num">Cover (days)</th><th>Last Sale</th></tr></thead>
      <tbody>{data?.rows.map((r: any) => <tr key={r.item_id}><td>{r.name}</td><td>{pill(r.class)}</td><td className="num">{r.opening}</td><td className="num">{r.out}</td><td className="num">{r.closing} {r.uqc}</td><td className="num">{f2(r.value)}</td>
        <td className="num">{r.turns ?? '—'}</td><td className="num">{r.cover_days ?? '—'}</td><td>{r.last_sale ? <>{ddmmyyyy(r.last_sale)}<small>{r.days_since_sale} days ago</small></> : 'Never'}</td></tr>)}
        {data && !data.rows.length && <tr><td colSpan={9} className="empty">No stock or movement in this period.</td></tr>}</tbody></table></div></div>
  </div>;
}
