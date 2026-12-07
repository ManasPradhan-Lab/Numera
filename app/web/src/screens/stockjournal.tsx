// SJ01 Stock Journal: materials consumed and goods produced (conversion, repacking, assembly), or consumption alone (own use, samples, damage).
import { useEffect, useMemo, useState } from 'react';
import { SJ_PREFILL } from './manufacturing';
import { useLoad, send, ddmmyyyy, unknownItems, DateInput } from '../lib/ui';
import { BatchFields, SerialFields } from './orders';
import type { Ctx } from '../shell/Shell';

const today = () => new Date().toLocaleDateString('en-CA');
const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
type L = { item: string; qty: string; uqc: string; share: string; fixed?: string; batch_no?: string; expiry_date?: string; serials?: string };
const blank = (): L => ({ item: '', qty: '', uqc: '', share: '' });

export function StockJournal({ toast }: Ctx) {
  const { data: items } = useLoad<any[]>('/api/items');
  const { data: godowns } = useLoad<any[]>('/api/godowns');
  const { data: list, reload } = useLoad<any[]>('/api/stock/journals');
  const [h, setH] = useState({ date: today(), out_g: '', in_g: '', extra: '', narration: '' });
  const [outs, setOuts] = useState<L[]>([blank()]); const [ins, setIns] = useState<L[]>([blank()]);
  const { data: boms } = useLoad<any[]>('/api/boms');
  const [mk, setMk] = useState<{ bom: string; qty: string; order?: string; number?: string }>({ bom: '', qty: '' });
  // Opened from a production order (PRD1): recipe, order and pending quantity come filled in.
  useEffect(() => { const raw = sessionStorage.getItem(SJ_PREFILL); if (!raw) return; sessionStorage.removeItem(SJ_PREFILL);
    const p = JSON.parse(raw); setMk({ bom: p.bom_id, qty: String(p.qty), order: p.production_order_id, number: p.number }); fill(p.bom_id, p.qty); }, []);
  const fill = async (bom: string, qty: number) => { if (!bom || !(qty > 0)) return; try {
    const x = await send('GET', `/api/boms/${bom}/explode?qty=${qty}&date=${h.date}`);
    setOuts([...x.consume.map((l: any) => ({ ...blank(), item: l.item, qty: String(l.qty), uqc: l.uqc })), blank()]);
    setIns([...x.produce.map((l: any) => ({ ...blank(), item: l.item, qty: String(l.qty), uqc: l.uqc, fixed: l.kind === 'main' ? undefined : String(l.fixed_rate) })), blank()]); setErr(''); } catch (e: any) { setErr(e.message); } };
  const [err, setErr] = useState(''); const [cancelling, setCancelling] = useState<any>(null); const [reason, setReason] = useState(''); const [open, setOpen] = useState<any>(null);
  const outG = h.out_g || godowns?.[0]?.id || '', inG = h.in_g || outG;
  const { data: val } = useLoad<any>(`/api/stock/summary?to=${h.date}`);
  const { data: have } = useLoad<any>(outG ? `/api/stock/summary?to=${h.date}&godown=${outG}` : null);
  const rate = useMemo(() => new Map((val?.rows || []).map((r: any) => [r.item_id, r.rate])), [val]);
  const inStock = useMemo(() => new Map((have?.rows || []).map((r: any) => [r.item_id, r.qty])), [have]);
  const itemBy = (n: string) => items?.find(i => i.name.toLowerCase() === n.trim().toLowerCase() && !i.is_service);
  const factor = (it: any, uqc: string) => it?.units.find((u: any) => u.uqc === (uqc || it.uqc))?.factor || 1;
  const edit = (set: typeof setOuts) => (i: number, p: Partial<L>) => set(ls => { const n = ls.map((l, k) => k === i ? { ...l, ...p } : l);
    if (p.item !== undefined) { const it = itemBy(p.item); if (it) n[i].uqc = it.uqc; }
    if (i === n.length - 1 && n[i].item) n.push(blank()); return n; });
  const setOut = edit(setOuts), setIn = edit(setIns);
  const used = outs.map(l => ({ l, it: itemBy(l.item) })).filter(x => x.it);
  const made = ins.map(l => ({ l, it: itemBy(l.item) })).filter(x => x.it);
  const consumed = used.reduce((a, { l, it }) => a + (Number(l.qty) || 0) * factor(it, l.uqc) * (Number(rate.get(it.id)) || 0), 0);
  const cost = consumed + (made.length ? Number(h.extra) || 0 : 0);
  // Same split as the server: share %, else quantity × purchase rate, else quantity.
  // By-products and scrap with a set rate take that value first.
  const split = useMemo(() => { if (!made.length) return [];
    const base = made.map(({ l, it }) => (Number(l.qty) || 0) * factor(it, l.uqc));
    const isF = made.map(x => x.l.fixed != null && x.l.fixed !== '');
    const fixedSum = made.reduce((a, x, k) => a + (isF[k] ? base[k] * (Number(x.l.fixed) || 0) : 0), 0); const rest = cost - fixedSum;
    const main = made.filter((_, k) => !isF[k]);
    const w = made.map((x, k) => isF[k] ? 0 : main.some(m => m.l.share !== '') ? Number(x.l.share) || 0 : main.every(m => m.it.purchase_rate > 0) ? base[k] * x.it.purchase_rate : base[k]);
    const tw = w.reduce((a, x) => a + x, 0) || 1;
    return made.map((x, k) => isF[k] ? { value: base[k] * (Number(x.l.fixed) || 0), per: Number(x.l.fixed) || 0 } : { value: rest * w[k] / tw, per: base[k] ? rest * w[k] / tw / base[k] : 0 }); }, [made, cost]);
  const line = (l: L, g: string) => { const it = itemBy(l.item)!; return { item_id: it.id, qty: Number(l.qty), uqc: l.uqc || it.uqc, godown_id: g, share: l.share === '' ? null : Number(l.share), fixed_rate: l.fixed == null || l.fixed === '' ? undefined : Number(l.fixed), batch_no: l.batch_no, expiry_date: l.expiry_date, serials: l.serials }; };
  const save = async () => { try { unknownItems([...outs.map(l => l.item), ...ins.map(l => l.item)], itemBy);
    const r = await send('POST', '/api/stock/journals', { date: h.date, narration: h.narration, extra_cost: Number(h.extra) || 0, bom_id: mk.bom || undefined, production_order_id: mk.order, consume: used.map(x => line(x.l, outG)), produce: made.map(x => line(x.l, inG)) });
    toast(`${r.number} saved`); setMk({ bom: '', qty: '' }); setOuts([blank()]); setIns([blank()]); setH({ ...h, extra: '', narration: '' }); setErr(''); reload(); } catch (e: any) { setErr(e.message); } };
  const cancel = async () => { try { await send('POST', `/api/stock/journals/${cancelling.id}/cancel`, { reason }); toast(`${cancelling.number} cancelled`); setCancelling(null); setReason(''); reload(); } catch (e: any) { toast(e.message); } };
  const ready = used.length > 0 && used.every(x => Number(x.l.qty) > 0) && made.every(x => Number(x.l.qty) > 0) && (made.length > 0 || !!h.narration.trim());
  const table = (side: 'out' | 'in', ls: L[], set: (i: number, p: Partial<L>) => void, del: (i: number) => void) =>
    <div className="tw"><table className="lines"><thead><tr><th>#</th><th>Item</th>{side === 'out' && <th className="num">In Godown</th>}<th className="num">Qty</th><th>Unit</th>
      {side === 'in' && <th className="num">Cost Share %</th>}<th className="num">Rate ₹</th><th className="num">Value ₹</th><th></th></tr></thead>
      <tbody>{ls.map((l, i) => { const it = itemBy(l.item); const k = made.findIndex(x => x.l === l);
        const r = side === 'out' ? (it ? (Number(rate.get(it.id)) || 0) * factor(it, l.uqc) : 0) : (split[k]?.per || 0) * factor(it, l.uqc);
        return <tr key={i}><td>{i + 1}</td>
          <td className="lg"><input className="in" list="nm-sj-items" value={l.item} onChange={e => set(i, { item: e.target.value })} autoComplete="off" aria-label={`${side === 'out' ? 'Consumed' : 'Produced'} item, line ${i + 1}`} />
            {it && <><BatchFields l={l as any} it={it} inward={side === 'in'} godown={side === 'out' ? outG : inG} set={p => set(i, p as any)} /><SerialFields l={l as any} it={it} inward={side === 'in'} godown={outG} set={p => set(i, p as any)} /></>}</td>
          {side === 'out' && <td className="num">{it ? `${inStock.get(it.id) ?? 0} ${it.uqc}` : ''}</td>}
          <td className="amt"><input className="in num" inputMode="decimal" value={l.qty} onChange={e => set(i, { qty: e.target.value })} aria-label={`${side === 'out' ? 'Consumed' : 'Produced'} quantity, line ${i + 1}`} /></td>
          <td><select className="in" style={{ minWidth: 76 }} value={l.uqc} onChange={e => set(i, { uqc: e.target.value })} disabled={!it}>{it?.units.map((u: any) => <option key={u.uqc} value={u.uqc}>{u.uqc}</option>)}</select></td>
          {side === 'in' && <td className="amt">{l.fixed != null ? <input className="in num" inputMode="decimal" value={l.fixed} onChange={e => set(i, { fixed: e.target.value })} aria-label={`Set rate, line ${i + 1}`} title="By-product or scrap at a set rate" />
            : <input className="in num" inputMode="decimal" placeholder="auto" value={l.share} onChange={e => set(i, { share: e.target.value })} aria-label={`Cost share, line ${i + 1}`} />}{l.fixed != null && <small>set rate</small>}</td>}
          <td className="num">{it ? f2(r) : ''}</td><td className="num">{it ? f2(r * (Number(l.qty) || 0)) : ''}</td>
          <td className="x">{ls.length > 1 && <button className="del" onClick={() => del(i)} title="Remove line">✕</button>}</td></tr>; })}</tbody></table></div>;
  return <div>
    <div className="path">Inventory › Stock › <b>Stock Journal</b></div>
    <div className="ph"><div><h1>Stock Journal</h1><p>Turn materials into other goods (making, repacking, assembly), or record goods used up (own use, samples, damage). Goods produced carry the cost of what went into them plus any extra cost. No accounting entry: the stock value moves between items.</p></div></div>
    <div className="ent">
      <div className="col view">
        {!!boms?.length && <div className="cd"><h2 data-sn="1">From a Recipe{mk.number && <span className="pill info" style={{ marginInlineStart: 8 }}>For {mk.number}</span>}</h2><div className="fg">
          <label className="fld"><span>Bill of Materials</span><select className="in" value={mk.bom} disabled={!!mk.order} onChange={e => setMk({ ...mk, bom: e.target.value })}><option value="">None (enter lines by hand)</option>{boms.filter(b => b.is_active).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          <label className="fld"><span>Quantity to Make</span><input className="in num" inputMode="decimal" value={mk.qty} onChange={e => setMk({ ...mk, qty: e.target.value })} /></label>
          <div className="fld"><span>&nbsp;</span><button className="btn" disabled={!mk.bom || !(Number(mk.qty) > 0)} onClick={() => fill(mk.bom, Number(mk.qty))}>Fill Lines</button></div>
        </div><p className="note">Fills the materials (with wastage) and the goods made. Change the quantities to what was actually used and made.</p></div>}
        <div className="cd"><h2 data-sn="2">Details</h2><div className="fg">
          <label className="fld"><span>Date <i>*</i></span><DateInput className="in" value={h.date} onChange={e => setH({ ...h, date: e.target.value })} /></label>
          <label className="fld"><span>Consumed From</span><select className="in" value={outG} onChange={e => setH({ ...h, out_g: e.target.value })}>{godowns?.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
          <label className="fld"><span>Produced Into</span><select className="in" value={inG} onChange={e => setH({ ...h, in_g: e.target.value })}>{godowns?.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
          <label className="fld"><span>Note {!made.length && <i>*</i>}</span><input className="in" maxLength={300} placeholder={made.length ? '' : 'Why the goods were used up'} value={h.narration} onChange={e => setH({ ...h, narration: e.target.value })} /></label>
        </div></div>
        <div className="cd"><h2 data-sn="3">Consumed (goes out of stock)</h2>{table('out', outs, setOut, i => setOuts(outs.filter((_, k) => k !== i)))}</div>
        <div className="cd"><h2 data-sn="4">Produced (comes into stock)</h2>{table('in', ins, setIn, i => setIns(ins.filter((_, k) => k !== i)))}
          <div className="fg"><label className="fld"><span>Extra Cost ₹</span><input className="in num" inputMode="decimal" value={h.extra} disabled={!made.length} onChange={e => setH({ ...h, extra: e.target.value })} title="Labour, power or other cost of making, already booked as an expense" /></label></div>
          <p className="note">Leave this table empty to record consumption only. Cost share is worked out from purchase rates (or quantities) unless you give it for every line.</p>
          {err && <ul className="errs"><li>{err}</li></ul>}
          <div className="foot"><span className="r">Consumed ₹{f2(consumed)}{made.length ? <> · Produced ₹{f2(cost)}</> : null}</span><button className="btn p" onClick={save} disabled={!ready}>Save Journal</button></div>
        </div>
      </div>
      <div className="col view">
        <div className="cd"><h2 data-sn="5">Stock Journals</h2><ul className="ls">{list?.length ? list.slice(0, 15).map(x =>
          <li key={x.id}><button onClick={() => setOpen(open?.id === x.id ? null : x)}><span className="code">{x.number}</span>
            <span>{x.purpose === 'production' ? 'Production' + (x.production_order ? ' · ' + x.production_order : '') : x.purpose === 'conversion' ? 'Conversion' : 'Consumption'}<small>{ddmmyyyy(x.date)} · ₹{f2(x.lines.filter((l: any) => l.side === 'consume').reduce((a: number, l: any) => a + l.value, 0))}{x.status === 'cancelled' ? ' · Cancelled' : ''}</small></span></button></li>)
          : <li className="note">None saved yet.</li>}</ul></div>
        {open && <div className="cd"><h2 data-sn="6">{open.number}</h2><p className="note">{open.narration}{open.status === 'cancelled' ? ` · Cancelled: ${open.cancel_reason}` : ''}</p>
          <div className="tw"><table className="rp"><tbody>{open.lines.map((l: any) => <tr key={l.line_no}><td>{l.item}<small>{l.side === 'consume' ? 'Out' : 'In'} · {l.qty} {l.uqc}</small></td><td className="num">{f2(l.value)}</td></tr>)}
            {open.extra_cost ? <tr><td>Extra cost</td><td className="num">{f2(open.extra_cost)}</td></tr> : null}</tbody></table></div>
          {open.status === 'posted' && <div className="foot"><span className="r"></span><button className="btn" onClick={() => setCancelling(open)}>Cancel Journal</button></div>}</div>}
        {cancelling && <div className="cd"><h2 data-sn="7">Cancel {cancelling.number}</h2><div className="fg one"><label className="fld"><span>Reason <i>*</i></span><input className="in" autoFocus value={reason} onChange={e => setReason(e.target.value)} /></label></div>
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => setCancelling(null)}>Keep It</button><button className="btn p" disabled={!reason.trim()} onClick={cancel}>Cancel Journal</button></div></div>}
      </div>
    </div>
    <datalist id="nm-sj-items">{items?.filter(i => i.is_active && !i.is_service).map(i => <option key={i.id} value={i.name}>{i.code || ''}</option>)}</datalist>
  </div>;
}
