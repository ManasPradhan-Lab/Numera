// ST02 Stock Transfer: move goods from one godown to another. No accounting entry; total stock and its value do not change.
import { useMemo, useState } from 'react';
import { useLoad, send, ddmmyyyy, unknownItems, DateInput } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const today = () => new Date().toLocaleDateString('en-CA');
type L = { item: string; qty: string; uqc: string };
const blank = (): L => ({ item: '', qty: '', uqc: '' });

export function StockTransfer({ toast }: Ctx) {
  const { data: items } = useLoad<any[]>('/api/items');
  const { data: godowns } = useLoad<any[]>('/api/godowns');
  const { data: list, reload } = useLoad<any[]>('/api/stock/transfers');
  const [h, setH] = useState({ date: today(), from: '', to: '', narration: '' });
  const [lines, setLines] = useState<L[]>([blank(), blank()]);
  const [err, setErr] = useState(''); const [cancelling, setCancelling] = useState<any>(null); const [reason, setReason] = useState('');
  const from = h.from || godowns?.[0]?.id || '';
  const { data: have } = useLoad<any>(from ? `/api/stock/summary?to=${h.date}&godown=${from}` : null);
  const stock = useMemo(() => new Map((have?.rows || []).map((r: any) => [r.item_id, r.qty])), [have]);
  const itemBy = (n: string) => items?.find(i => i.name.toLowerCase() === n.trim().toLowerCase() && !i.is_service);
  const setLine = (i: number, p: Partial<L>) => setLines(ls => { const n = ls.map((l, k) => k === i ? { ...l, ...p } : l);
    if (p.item !== undefined) { const it = itemBy(p.item); if (it) n[i].uqc = it.uqc; }
    if (i === n.length - 1 && n[i].item) n.push(blank()); return n; });
  const body = () => ({ date: h.date, from_godown_id: from, to_godown_id: h.to, narration: h.narration,
    lines: lines.map(l => ({ it: itemBy(l.item), l })).filter(x => x.it).map(({ it, l }) => ({ item_id: it.id, qty: Number(l.qty), uqc: l.uqc || it.uqc })) });
  const save = async () => { try { unknownItems(lines.map(l => l.item), itemBy); const r = await send('POST', '/api/stock/transfers', body()); toast(`${r.number} saved`); setLines([blank(), blank()]); setH({ ...h, narration: '' }); setErr(''); reload(); } catch (e: any) { setErr(e.message); } };
  const cancel = async () => { try { await send('POST', `/api/stock/transfers/${cancelling.id}/cancel`, { reason }); toast(`${cancelling.number} cancelled`); setCancelling(null); setReason(''); reload(); } catch (e: any) { toast(e.message); } };
  const b = body(); const ready = !!from && !!h.to && from !== h.to && b.lines.length > 0 && b.lines.every(l => l.qty > 0);
  return <div>
    <div className="path">Inventory › Stock › <b>Stock Transfer</b></div>
    <div className="ph"><div><h1>Stock Transfer</h1><p>Move goods between godowns. Total stock and its value stay the same; each godown's stock changes. Stock cannot go below nil in the godown it leaves.</p></div></div>
    <div className="ent">
      <div className="col view">
        <div className="cd"><h2 data-sn="1">From and To</h2><div className="fg">
          <label className="fld"><span>Date <i>*</i></span><DateInput className="in" value={h.date} onChange={e => setH({ ...h, date: e.target.value })} /></label>
          <label className="fld"><span>From Godown <i>*</i></span><select className="in" value={from} onChange={e => setH({ ...h, from: e.target.value })}>{godowns?.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
          <label className="fld"><span>To Godown <i>*</i></span><select className="in" value={h.to} onChange={e => setH({ ...h, to: e.target.value })}><option value="">Choose</option>{godowns?.filter(g => g.id !== from).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
          <label className="fld"><span>Note</span><input className="in" maxLength={300} value={h.narration} onChange={e => setH({ ...h, narration: e.target.value })} /></label>
        </div>{godowns && godowns.length < 2 && <p className="note">Add a second godown in Godowns (GD01) first.</p>}</div>
        <div className="cd"><h2 data-sn="2">Items</h2>
          <div className="tw"><table className="lines"><thead><tr><th>#</th><th>Item <span className="req-mark">*</span></th><th className="num">In Godown</th><th className="num">Qty</th><th>Unit</th><th></th></tr></thead>
            <tbody>{lines.map((l, i) => { const it = itemBy(l.item);
              return <tr key={i}><td>{i + 1}</td>
                <td className="lg"><input className="in" list="nm-st-items" value={l.item} onChange={e => setLine(i, { item: e.target.value })} autoComplete="off" aria-label={`Item, line ${i + 1}`} /></td>
                <td className="num">{it ? `${stock.get(it.id) ?? 0} ${it.uqc}` : ''}</td>
                <td className="amt"><input className="in num" inputMode="decimal" value={l.qty} onChange={e => setLine(i, { qty: e.target.value })} aria-label={`Quantity, line ${i + 1}`} /></td>
                <td><select className="in" style={{ minWidth: 76 }} value={l.uqc} onChange={e => setLine(i, { uqc: e.target.value })} disabled={!it}>{it?.units.map((u: any) => <option key={u.uqc} value={u.uqc}>{u.uqc}</option>)}</select></td>
                <td className="x">{lines.length > 1 && <button className="del" onClick={() => setLines(lines.filter((_, k) => k !== i))} title="Remove line">✕</button>}</td></tr>; })}</tbody></table></div>
          {err && <ul className="errs"><li>{err}</li></ul>}
          <div className="foot"><span className="r"></span><button className="btn p" onClick={save} disabled={!ready}>Save Transfer</button></div>
        </div>
      </div>
      <div className="col view">
        <div className="cd"><h2 data-sn="3">Transfers</h2><ul className="ls">{list?.length ? list.slice(0, 15).map(x =>
          <li key={x.id}><button onClick={() => x.status === 'posted' && setCancelling(x)} title={x.status === 'posted' ? 'Click to cancel' : x.cancel_reason}><span className="code">{x.number}</span>
            <span>{x.from_godown} → {x.to_godown}<small>{ddmmyyyy(x.date)} · {x.lines.length} item{x.lines.length > 1 ? 's' : ''}{x.status === 'cancelled' ? ' · Cancelled' : ''}</small></span></button></li>)
          : <li className="note">None saved yet.</li>}</ul></div>
        {cancelling && <div className="cd"><h2 data-sn="4">Cancel {cancelling.number}</h2><div className="fg one"><label className="fld"><span>Reason <i>*</i></span><input className="in" autoFocus value={reason} onChange={e => setReason(e.target.value)} /></label></div>
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => setCancelling(null)}>Keep It</button><button className="btn p" disabled={!reason.trim()} onClick={cancel}>Cancel Transfer</button></div></div>}
      </div>
    </div>
    <datalist id="nm-st-items">{items?.filter(i => i.is_active && !i.is_service).map(i => <option key={i.id} value={i.name}>{i.code || ''}</option>)}</datalist>
  </div>;
}
