// BOM1 Bill of Materials and PRD1 Production Orders. Production itself is entered on SJ01 Stock Journal, filled from the recipe.
import { useMemo, useState } from 'react';
import { useLoad, send, ddmmyyyy, unknownItems, DateInput } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const today = () => new Date().toLocaleDateString('en-CA');
const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const KINDS = [['input', 'Input'], ['byproduct', 'By-product'], ['scrap', 'Scrap']] as const;
type BL = { kind: string; item: string; qty: string; wastage: string; rate: string };
const blank = (kind = 'input'): BL => ({ kind, item: '', qty: '', wastage: '', rate: '' });
export const SJ_PREFILL = 'nm_sj_prefill';
const stateCls = (s: string) => s === 'Completed' ? 'ok' : s === 'Cancelled' ? 'bad' : s === 'Closed' ? 'warn' : 'info';

export function Boms({ toast }: Ctx) {
  const { data: items } = useLoad<any[]>('/api/items');
  const { data: list, reload } = useLoad<any[]>('/api/boms');
  const [edit, setEdit] = useState<string | null>(null);
  const [h, setH] = useState({ name: '', item: '', out: '', def: true, active: true, notes: '' });
  const [lines, setLines] = useState<BL[]>([blank(), blank()]); const [err, setErr] = useState('');
  const stockItems = useMemo(() => (items || []).filter(i => !i.is_service), [items]);
  const itemBy = (n: string) => stockItems.find(i => i.name.toLowerCase() === n.trim().toLowerCase());
  const P = itemBy(h.item);
  const setLine = (i: number, p: Partial<BL>) => setLines(ls => { const n = ls.map((l, k) => k === i ? { ...l, ...p } : l); if (i === n.length - 1 && n[i].item) n.push(blank()); return n; });
  const open = (b: any | null) => { setErr(''); if (!b) { setEdit(null); setH({ name: '', item: '', out: '', def: true, active: true, notes: '' }); setLines([blank(), blank()]); return; }
    setEdit(b.id); setH({ name: b.name, item: b.item, out: String(b.output_qty), def: b.is_default, active: b.is_active, notes: b.notes || '' });
    setLines([...b.lines.map((l: any) => ({ kind: l.kind, item: l.item, qty: String(l.qty), wastage: l.wastage_pct ? String(l.wastage_pct) : '', rate: l.rate != null ? String(l.rate) : '' })), blank()]); };
  const save = async () => { try { unknownItems(lines.map(l => l.item), itemBy);
    const body = { name: h.name, item_id: P?.id, output_qty: Number(h.out), is_default: h.def, is_active: h.active, notes: h.notes,
      lines: lines.map(l => ({ l, it: itemBy(l.item) })).filter(x => x.it).map(({ l, it }) => ({ kind: l.kind, item_id: it.id, qty: Number(l.qty), wastage_pct: Number(l.wastage || 0), rate: l.rate === '' ? 0 : Number(l.rate) })) };
    const r = await send(edit ? 'PUT' : 'POST', edit ? '/api/boms/' + edit : '/api/boms', body); toast(`${r.name} saved`); reload(); open(r); } catch (e: any) { setErr(e.message); } };
  const cur = list?.find(b => b.id === edit);
  return <div>
    <div className="path">Inventory › Manufacturing › <b>Bill of Materials</b></div>
    <div className="ph"><div><h1>Bill of Materials</h1><p>The recipe for a product: what goes in for a batch, with normal wastage, and the by-products or scrap that come out at a set value. Production entries and orders are filled from it.</p></div></div>
    <div className="ent">
      <div className="col view">
        <div className="cd"><h2 data-sn="1">{edit ? 'Edit ' + h.name : 'New Bill of Materials'}</h2><div className="fg">
          <label className="fld"><span>Name <i>*</i></span><input className="in" maxLength={80} value={h.name} onChange={e => setH({ ...h, name: e.target.value })} autoFocus /></label>
          <label className="fld"><span>Product <i>*</i></span><input className="in" list="nm-bom-items" value={h.item} onChange={e => setH({ ...h, item: e.target.value, name: h.name || e.target.value })} autoComplete="off" /></label>
          <label className="fld"><span>Batch Makes <i>*</i></span><input className="in num" inputMode="decimal" value={h.out} onChange={e => setH({ ...h, out: e.target.value })} />{P && <small>{P.uqc}</small>}</label>
          <label className="chkl"><input type="checkbox" checked={h.def} onChange={e => setH({ ...h, def: e.target.checked })} />Default recipe for this product</label>
          {edit && <label className="chkl"><input type="checkbox" checked={h.active} onChange={e => setH({ ...h, active: e.target.checked })} />Active</label>}
        </div></div>
        <div className="cd"><h2 data-sn="2">Inputs and Outputs</h2>
          <div className="tw"><table className="lines"><thead><tr><th>#</th><th>Type</th><th>Item <span className="req-mark">*</span></th><th className="num">Qty per Batch</th><th>Unit</th><th className="num">Wastage %</th><th className="num">Set Rate ₹</th><th></th></tr></thead>
            <tbody>{lines.map((l, i) => { const it = itemBy(l.item); return <tr key={i}><td>{i + 1}</td>
              <td><select className="in" value={l.kind} onChange={e => setLine(i, { kind: e.target.value })} aria-label={`Type, line ${i + 1}`}>{KINDS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></td>
              <td className="lg"><input className="in" list="nm-bom-items" value={l.item} onChange={e => setLine(i, { item: e.target.value })} autoComplete="off" aria-label={`Item, line ${i + 1}`} /></td>
              <td className="amt"><input className="in num" inputMode="decimal" value={l.qty} onChange={e => setLine(i, { qty: e.target.value })} aria-label={`Quantity, line ${i + 1}`} /></td>
              <td>{it?.uqc || ''}</td>
              <td className="amt">{l.kind === 'input' ? <input className="in num" inputMode="decimal" value={l.wastage} onChange={e => setLine(i, { wastage: e.target.value })} aria-label={`Wastage, line ${i + 1}`} /> : ''}</td>
              <td className="amt">{l.kind !== 'input' ? <input className="in num" inputMode="decimal" value={l.rate} placeholder="0" onChange={e => setLine(i, { rate: e.target.value })} aria-label={`Set rate, line ${i + 1}`} /> : ''}</td>
              <td className="x">{lines.length > 1 && <button className="del" onClick={() => setLines(lines.filter((_, k) => k !== i))} title="Remove line">✕</button>}</td></tr>; })}</tbody></table></div>
          <p className="note">Quantities are in each item’s main unit. Wastage adds to what is issued (25 bags with 4% wastage issues 26). By-products and scrap come into stock at the set rate, which is taken off the product’s cost.</p>
          {err && <ul className="errs"><li>{err}</li></ul>}
          <div className="foot">{cur && <span className="pill info">Cost now ₹{f2(cur.unit_cost)} per {cur.uqc}</span>}<span className="r"></span>{edit && <button className="btn" onClick={() => open(null)}>New</button>}<button className="btn p" onClick={save} disabled={!h.name.trim() || !P || !(Number(h.out) > 0)}>Save</button></div>
        </div>
      </div>
      <div className="col view">
        <div className="cd"><h2 data-sn="3">Recipes</h2><ul className="ls">{list?.length ? list.map(b => <li key={b.id}><button onClick={() => open(b)}><span>{b.name}<small>{b.output_qty} {b.uqc} of {b.item}{b.is_default ? ' · default' : ''}{b.is_active ? '' : ' · inactive'}</small></span><span className="r num">{f2(b.unit_cost)}</span></button></li>)
          : <li className="note">None yet.</li>}</ul></div>
      </div>
    </div>
    <datalist id="nm-bom-items">{stockItems.filter(i => i.is_active).map(i => <option key={i.id} value={i.name}>{i.code || ''}</option>)}</datalist>
  </div>;
}

export function ProductionOrders({ toast, go }: Ctx) {
  const { data: boms } = useLoad<any[]>('/api/boms');
  const { data: list, reload } = useLoad<any[]>('/api/production-orders');
  const [h, setH] = useState({ bom: '', qty: '', date: today(), due: '', narration: '' }); const [err, setErr] = useState('');
  const [sel, setSel] = useState<string | null>(null); const [ask, setAsk] = useState<null | 'close' | 'cancel'>(null); const [reason, setReason] = useState('');
  const { data: o, reload: reloadO } = useLoad<any>(sel ? '/api/production-orders/' + sel : null);
  const active = (boms || []).filter(b => b.is_active);
  const { data: plan } = useLoad<any>(h.bom && Number(h.qty) > 0 ? `/api/boms/${h.bom}/explode?qty=${Number(h.qty)}&date=${h.date}` : null);
  const create = async () => { try { const r = await send('POST', '/api/production-orders', { bom_id: h.bom, qty: Number(h.qty), date: h.date, due_date: h.due || undefined, narration: h.narration });
    toast(`${r.number} saved`); setH({ ...h, qty: '', due: '', narration: '' }); setErr(''); reload(); setSel(r.id); } catch (e: any) { setErr(e.message); } };
  const act = async () => { try { await send('POST', `/api/production-orders/${sel}/${ask}`, { reason }); toast(`${o.number} ${ask === 'close' ? 'closed' : 'cancelled'}`); setAsk(null); setReason(''); reload(); reloadO(); } catch (e: any) { toast(e.message); } };
  const record = () => { sessionStorage.setItem(SJ_PREFILL, JSON.stringify({ production_order_id: o.id, number: o.number, bom_id: o.bom_id, qty: o.pending })); go('SJ01'); };
  return <div>
    <div className="path">Inventory › Manufacturing › <b>Production Orders</b></div>
    <div className="ph"><div><h1>Production Orders</h1><p>Plan how much of a product to make from its recipe. Each production entry made against the order issues materials and brings in the goods; the order shows what is made, what is pending and the materials still to issue.</p></div></div>
    <div className="ent">
      <div className="col view">
        <div className="cd"><h2 data-sn="1">New Production Order</h2><div className="fg">
          <label className="fld"><span>Recipe <i>*</i></span><select className="in" value={h.bom} onChange={e => setH({ ...h, bom: e.target.value })}><option value="">Choose…</option>{active.map(b => <option key={b.id} value={b.id}>{b.name} ({b.item})</option>)}</select></label>
          <label className="fld"><span>Quantity to Make <i>*</i></span><input className="in num" inputMode="decimal" value={h.qty} onChange={e => setH({ ...h, qty: e.target.value })} /></label>
          <label className="fld"><span>Date <i>*</i></span><DateInput className="in" value={h.date} onChange={e => setH({ ...h, date: e.target.value })} /></label>
          <label className="fld"><span>Due By</span><DateInput className="in" value={h.due} onChange={e => setH({ ...h, due: e.target.value })} /></label>
        </div>
          {plan && <div className="tw"><table className="rp"><thead><tr><th>Material Needed</th><th className="num">Qty</th><th className="num">In Stock</th><th className="num">Short</th><th className="num">Value ₹</th></tr></thead>
            <tbody>{plan.consume.map((x: any) => <tr key={x.item_id}><td>{x.item}{x.has_bom && <small>has its own recipe</small>}</td><td className="num">{x.qty} {x.uqc}</td><td className="num">{x.in_stock}</td><td className={'num' + (x.short ? ' neg-t' : '')}>{x.short || ''}</td><td className="num">{f2(x.value)}</td></tr>)}
              <tr><td><b>Estimated cost per unit</b></td><td></td><td></td><td></td><td className="num"><b>{f2(plan.unit_cost)}</b></td></tr></tbody></table></div>}
          {err && <ul className="errs"><li>{err}</li></ul>}
          <div className="foot">{plan?.short ? <span className="pill warn">{plan.short} material{plan.short > 1 ? 's' : ''} short</span> : null}<span className="r"></span><button className="btn p" onClick={create} disabled={!h.bom || !(Number(h.qty) > 0)}>Save Order</button></div>
        </div>
        {o && <div className="cd"><h2 data-sn="2">{o.number} · {o.item}<span className={'pill ' + stateCls(o.state)} style={{ marginInlineStart: 8 }}>{o.state}</span></h2>
          <dl className="kv"><dt>Recipe</dt><dd>{o.bom}</dd><dt>To make</dt><dd>{o.qty} {o.uqc}</dd><dt>Made</dt><dd>{o.produced} {o.uqc}</dd><dt>Pending</dt><dd>{o.pending} {o.uqc}</dd>
            {o.unit_cost != null && <><dt>Actual cost per unit</dt><dd>₹{f2(o.unit_cost)}</dd></>}{o.due_date && <><dt>Due by</dt><dd>{ddmmyyyy(o.due_date)}</dd></>}{o.close_reason && <><dt>Reason</dt><dd>{o.close_reason}</dd></>}</dl>
          <div className="tw"><table className="rp"><thead><tr><th>Material</th><th className="num">Planned</th><th className="num">Issued</th><th className="num">Still to Issue</th></tr></thead>
            <tbody>{o.materials.map((m: any) => <tr key={m.item_id}><td>{m.item}</td><td className="num">{m.planned} {m.uqc}</td><td className="num">{m.used}</td><td className="num">{m.to_issue || ''}</td></tr>)}</tbody></table></div>
          <WipCard o={o} toast={toast} done={() => { reload(); reloadO(); }} />
          {o.entries.length > 0 && <p className="note">Production entries: {o.entries.map((e: any) => `${e.number} (${ddmmyyyy(e.date)})`).join(', ')}</p>}
          {o.status === 'open' && <div className="foot"><span className="r"></span>{o.entries.length ? <button className="btn" onClick={() => setAsk('close')}>Close Order</button> : <button className="btn" onClick={() => setAsk('cancel')}>Cancel Order</button>}
            {o.pending > 0 && <button className="btn p" onClick={record}>Record Production</button>}</div>}
          {ask && <><div className="fg one"><label className="fld"><span>Reason <i>*</i></span><input className="in" autoFocus value={reason} onChange={e => setReason(e.target.value)} /></label></div>
            <div className="foot"><span className="r"></span><button className="btn" onClick={() => setAsk(null)}>Back</button><button className="btn p" disabled={!reason.trim()} onClick={act}>{ask === 'close' ? 'Close Order' : 'Cancel Order'}</button></div></>}
        </div>}
      </div>
      <div className="col view">
        <div className="cd"><h2 data-sn="3">Orders</h2><ul className="ls">{list?.length ? list.map(x => <li key={x.id}><button onClick={() => { setSel(x.id); setAsk(null); }}><span className="code">{x.number}</span>
          <span>{x.item}<small>{x.produced} of {x.qty} {x.uqc} · <span className={'pill ' + stateCls(x.state)}>{x.state}</span></small></span></button></li>) : <li className="note">None yet.</li>}</ul></div>
      </div>
    </div>
  </div>;
}

/** MFG-03: materials issued to the order sit in the Work in Progress godown until production uses them. */
function WipCard({ o, toast, done }: { o: any; toast: (m: string) => void; done: () => void }) {
  const { data: w, reload } = useLoad<any>(`/api/production-orders/${o.id}/wip?v=${o.produced}`);
  const [f, setF] = useState({ date: today(), qty: '', extra: '' }); const [err, setErr] = useState('');
  if (!w) return null;
  const run = async (what: 'issue' | 'produce' | 'return') => {
    try {
      const body: any = { date: f.date }; if (what === 'produce') { body.qty = Number(f.qty || o.pending); body.extra_cost = Number(f.extra || 0); }
      const r = await send('POST', `/api/production-orders/${o.id}/${what}`, body);
      toast(`${r.number} saved`); setErr(''); setF({ ...f, qty: '', extra: '' }); reload(); done();
    } catch (e: any) { setErr(e.message); }
  };
  const open = o.status === 'open'; const inWip = w.rows.some((x: any) => x.in_wip > 0); const toIssue = w.rows.some((x: any) => x.to_issue > 0);
  return <div className="wip">
    <h3>Work in Progress <small>{w.godown.name} · ₹{f2(w.value)}</small></h3>
    <div className="tw"><table className="rp"><thead><tr><th>Material</th><th className="num">Issued</th><th className="num">Returned</th><th className="num">Used</th><th className="num">In WIP</th><th className="num">To Issue</th></tr></thead>
      <tbody>{w.rows.map((m: any) => <tr key={m.item_id}><td>{m.item}</td><td className="num">{m.issued || ''}</td><td className="num">{m.returned || ''}</td><td className="num">{m.used || ''}</td>
        <td className="num"><b>{m.in_wip || ''}</b></td><td className="num">{m.to_issue || ''}</td></tr>)}</tbody></table></div>
    {(open || inWip) && <div className="fg">
      <label className="fld"><span>Date</span><DateInput className="in" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label>
      {open && inWip && <><label className="fld"><span>Quantity Made</span><input className="in num" inputMode="decimal" placeholder={String(o.pending)} value={f.qty} onChange={e => setF({ ...f, qty: e.target.value })} /></label>
        <label className="fld"><span>Labour, Overheads ₹</span><input className="in num" inputMode="decimal" value={f.extra} onChange={e => setF({ ...f, extra: e.target.value })} aria-describedby="extra-note" /><small id="extra-note" className="note">Adds to the cost of the goods made (AS-2 conversion cost). It books no expense: enter wages, power and other costs as usual, and absorb only what has actually been spent.</small></label></>}
    </div>}
    {err && <ul className="errs"><li>{err}</li></ul>}
    <div className="foot"><span className="r"></span>
      {inWip && <button className="btn" onClick={() => run('return')}>Return to Store</button>}
      {open && toIssue && <button className="btn" onClick={() => run('issue')}>Issue to WIP</button>}
      {open && inWip && <button className="btn p" onClick={() => run('produce')}>Make from WIP</button>}</div>
  </div>;
}
