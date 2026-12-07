// PL02 Price Lists (default and customer-wise, quantity breaks, new rates from a date) and SC01 Schemes (buy X get Y free, extra discount).
import { useEffect, useMemo, useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const today = () => new Date().toLocaleDateString('en-CA');
const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
type Row = { item_id: string; item: string; uqc: string; min_qty: string; rate: string; discount_pct: string; item_rate?: number; old?: number };

export function PriceLists({ toast }: Ctx) {
  const { data: lists, reload } = useLoad<any[]>('/api/price-lists');
  const { data: items } = useLoad<any[]>('/api/items');
  const { data: ledgers, reload: reLed } = useLoad<any[]>('/api/ledgers');
  const [sel, setSel] = useState(''); const [date, setDate] = useState(today());
  const [nw, setNw] = useState({ name: '', side: 'sales', is_default: false });
  const cur = lists?.find(l => l.id === sel) || lists?.[0];
  const { data: sheet, reload: reSheet } = useLoad<any>(cur ? `/api/price-lists/${cur.id}/items?date=${date}` : null);
  const [rows, setRows] = useState<Row[]>([]); const [from, setFrom] = useState(today()); const [err, setErr] = useState(''); const [q, setQ] = useState('');
  // Every stock item, with its rate on this list (if any) and quantity breaks as extra rows.
  useEffect(() => { if (!sheet || !items) return;
    const have = new Map<string, any[]>(); for (const r of sheet.rows) { if (!have.has(r.item_id)) have.set(r.item_id, []); have.get(r.item_id)!.push(r); }
    const out: Row[] = [];
    for (const it of items.filter(i => i.is_active)) {
      const rs = have.get(it.id);
      if (rs) for (const r of rs) out.push({ item_id: it.id, item: it.name, uqc: r.uqc, min_qty: r.min_qty ? String(r.min_qty) : '', rate: String(r.rate), discount_pct: r.discount_pct ? String(r.discount_pct) : '', item_rate: r.item_rate, old: r.rate });
      else out.push({ item_id: it.id, item: it.name, uqc: it.uqc, min_qty: '', rate: '', discount_pct: '', item_rate: cur?.side === 'purchase' ? it.purchase_rate : it.sale_rate });
    }
    setRows(out);
  }, [sheet, items]);
  const changed = rows.filter(r => (r.old == null ? r.rate !== '' : String(r.old) !== r.rate) || r.min_qty !== '' && r.old == null);
  const set = (i: number, p: Partial<Row>) => setRows(rs => rs.map((r, k) => k === i ? { ...r, ...p } : r));
  const addBreak = (i: number) => setRows(rs => [...rs.slice(0, i + 1), { ...rs[i], min_qty: '', rate: '', discount_pct: '', old: undefined }, ...rs.slice(i + 1)]);
  const save = async () => {
    // A revision replaces all rows of an item and unit on that date, so send every row of each changed item.
    const ids = new Set(changed.map(r => r.item_id + r.uqc));
    try { const r = await send('PUT', `/api/price-lists/${cur.id}/items`, { valid_from: from, rows: rows.filter(x => ids.has(x.item_id + x.uqc)).map(x => ({ item_id: x.item_id, uqc: x.uqc, min_qty: Number(x.min_qty || 0), rate: x.rate, discount_pct: x.discount_pct })) });
      toast(`${r.saved} rate${r.saved === 1 ? '' : 's'} saved from ${ddmmyyyy(from)}`); setErr(''); reSheet(); reload(); } catch (e: any) { setErr(e.message); }
  };
  const create = async () => { try { const r = await send('POST', '/api/price-lists', nw); setSel(r.id); setNw({ name: '', side: 'sales', is_default: false }); reload(); toast(`${r.name} added`); } catch (e: any) { toast(e.message); } };
  const parties = useMemo(() => (ledgers || []).filter(l => l.is_active && (cur?.side === 'purchase' ? l.group_name === 'Sundry Creditors' : l.group_name === 'Sundry Debtors')), [ledgers, cur]);
  const toggleParty = async (pid: string, on: boolean) => {
    const ids = parties.filter(p => p.price_list_id === cur.id && p.id !== pid).map(p => p.id); if (on) ids.push(pid);
    try { await send('PUT', `/api/price-lists/${cur.id}/parties`, { party_ids: ids }); reLed(); reload(); } catch (e: any) { toast(e.message); }
  };
  const shown = rows.map((r, i) => ({ r, i })).filter(x => !q || x.r.item.toLowerCase().includes(q.toLowerCase()));
  return <div>
    <div className="path">Sales › Masters › <b>Price Lists</b></div>
    <div className="ph"><div><h1>Price Lists</h1><p>The default list applies to everyone; a customer given its own list gets that list's rates. Rates can have quantity breaks and change from a date, so older invoices keep their rates.</p></div>
      <div className="tools">{cur && <button className="btn" onClick={() => csv(`price-list-${cur.name}-${date}.csv`, [['Item', 'Unit', 'From Qty', 'Rate', 'Disc %'], ...rows.filter(r => r.rate).map(r => [r.item, r.uqc, r.min_qty || 0, r.rate, r.discount_pct || 0])])}>Excel</button>}</div></div>
    <div className="ent">
      <div className="col view">
        <div className="cd"><h2 data-sn="1">{cur ? <>{cur.name} <span className="pill info" style={{ marginInlineStart: 8 }}>{cur.side === 'purchase' ? 'Purchase' : 'Sales'}{cur.is_default ? ' · Default' : ''}</span></> : 'No price list yet'}</h2>
          {cur && <><div className="fg">
            <label className="fld"><span>Show Rates As On</span><DateInput className="in" value={date} onChange={e => setDate(e.target.value)} /></label>
            <label className="fld"><span>Find Item</span><input className="in" value={q} onChange={e => setQ(e.target.value)} /></label>
            <label className="fld"><span>New Rates Apply From <i>*</i></span><DateInput className="in" value={from} onChange={e => setFrom(e.target.value)} /></label></div>
          <div className="tw"><table className="rp"><thead><tr><th>Item</th><th>Unit</th><th className="num">From Qty</th><th className="num">Rate ₹</th><th className="num">Disc %</th><th className="num">Item Rate</th><th></th></tr></thead>
            <tbody>{shown.map(({ r, i }) => <tr key={i}><td>{r.item}</td><td>{r.uqc}</td>
              <td className="amt"><input className="in num" inputMode="decimal" value={r.min_qty} placeholder="0" onChange={e => set(i, { min_qty: e.target.value })} style={{ width: 80 }} aria-label={`From quantity ${r.item}`} /></td>
              <td className="amt"><input className="in num" inputMode="decimal" value={r.rate} onChange={e => set(i, { rate: e.target.value })} style={{ width: 100 }} aria-label={`Rate ${r.item}`} /></td>
              <td className="amt"><input className="in num" inputMode="decimal" value={r.discount_pct} onChange={e => set(i, { discount_pct: e.target.value })} style={{ width: 70 }} aria-label={`Discount ${r.item}`} /></td>
              <td className="num">{r.item_rate != null ? f2(r.item_rate) : ''}</td><td className="x"><button className="btn t" onClick={() => addBreak(i)} title="Another rate from a larger quantity">+ Break</button></td></tr>)}</tbody></table></div>
          {err && <ul className="errs"><li>{err}</li></ul>}
          <div className="foot"><span className="pill info">{changed.length} changed</span><span className="r"></span><button className="btn p" disabled={!changed.length} onClick={save}>Save Rates from {ddmmyyyy(from)}</button></div></>}
        </div>
      </div>
      <div className="col view">
        <div className="cd"><h2 data-sn="2">Lists</h2><ul className="ls">{lists?.map(l => <li key={l.id}><button onClick={() => setSel(l.id)}><span>{l.name}<small>{l.side === 'purchase' ? 'Purchase' : 'Sales'}{l.is_default ? ' · Default' : ''} · {l.items} items · {l.parties} parties</small></span></button></li>)}
          {!lists?.length && <li className="note">None yet.</li>}</ul>
          <div className="fg one"><label className="fld"><span>New List</span><input className="in" value={nw.name} onChange={e => setNw({ ...nw, name: e.target.value })} placeholder="Dealers, Retail, Projects…" /></label>
            <label className="fld"><span>For</span><select className="in" value={nw.side} onChange={e => setNw({ ...nw, side: e.target.value })}><option value="sales">Sales</option><option value="purchase">Purchase</option></select></label>
            <label className="chkl"><input type="checkbox" checked={nw.is_default} onChange={e => setNw({ ...nw, is_default: e.target.checked })} />Default for everyone</label></div>
          <div className="foot"><span className="r"></span><button className="btn" disabled={!nw.name.trim()} onClick={create}>Add List</button></div></div>
        {cur && !cur.is_default && <div className="cd"><h2 data-sn="3">{cur.side === 'purchase' ? 'Suppliers' : 'Customers'} on {cur.name}</h2><ul className="ls">{parties.map(p => <li key={p.id}><label className="chkl"><input type="checkbox" checked={p.price_list_id === cur.id} onChange={e => toggleParty(p.id, e.target.checked)} />{p.name}</label></li>)}
          {!parties.length && <li className="note">No parties.</li>}</ul></div>}
      </div>
    </div>
  </div>;
}

export function Schemes({ toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/schemes');
  const { data: items } = useLoad<any[]>('/api/items');
  const { data: groups } = useLoad<any[]>('/api/item-groups');
  const { data: lists } = useLoad<any[]>('/api/price-lists');
  const blank = { name: '', valid_from: today(), valid_to: today(), on: 'item', item: '', item_group_id: '', min_qty: '', free_qty: '', extra_disc: '', price_list_id: '' };
  const [f, setF] = useState(blank); const [err, setErr] = useState('');
  const it = items?.find(i => i.name.toLowerCase() === f.item.trim().toLowerCase());
  const save = async () => {
    try { await send('POST', '/api/schemes', { ...f, item_id: f.on === 'item' ? it?.id : undefined, item_group_id: f.on === 'group' ? f.item_group_id : undefined });
      toast(`${f.name} added`); setF(blank); setErr(''); reload(); } catch (e: any) { setErr(e.message); }
  };
  const stop = async (s: any) => { try { await send('POST', `/api/schemes/${s.id}/stop`); toast(`${s.name} stopped`); reload(); } catch (e: any) { toast(e.message); } };
  const t = today();
  return <div>
    <div className="path">Sales › Masters › <b>Schemes</b></div>
    <div className="ph"><div><h1>Schemes</h1><p>Buy a quantity and get goods free, or an extra discount, between two dates. Free goods go on the invoice at nil value; GST is on what the customer pays.</p></div></div>
    <div className="ent">
      <div className="col view">
        <div className="cd"><h2 data-sn="1">Schemes</h2><div className="tw"><table className="rp"><thead><tr><th>Scheme</th><th>On</th><th>Runs</th><th className="num">Buy</th><th className="num">Free</th><th className="num">Extra Disc</th><th>For</th><th></th></tr></thead>
          <tbody>{list?.map(s => { const live = s.is_active && s.valid_from <= t && s.valid_to >= t;
            return <tr key={s.id}><td>{s.name}</td><td>{s.item || (s.item_group && 'Group: ' + s.item_group)}</td><td>{ddmmyyyy(s.valid_from)} to {ddmmyyyy(s.valid_to)}</td><td className="num">{s.min_qty}</td><td className="num">{s.free_qty || ''}</td><td className="num">{s.extra_disc ? s.extra_disc + '%' : ''}</td><td>{s.price_list || 'Everyone'}</td>
              <td>{!s.is_active ? <span className="pill bad">Stopped</span> : live ? <><span className="pill ok">Running</span> <button className="btn t" onClick={() => stop(s)}>Stop</button></> : <span className="pill info">{s.valid_from > t ? 'Starts later' : 'Ended'}</span>}</td></tr>; })}
            {!list?.length && <tr><td colSpan={8} className="note">No schemes yet.</td></tr>}</tbody></table></div></div>
      </div>
      <div className="col view">
        <div className="cd"><h2 data-sn="2">New Scheme</h2><div className="fg one">
          <label className="fld"><span>Name <i>*</i></span><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="Diwali tile offer" /></label>
          <label className="fld"><span>From <i>*</i></span><DateInput className="in" value={f.valid_from} onChange={e => setF({ ...f, valid_from: e.target.value })} /></label>
          <label className="fld"><span>To <i>*</i></span><DateInput className="in" value={f.valid_to} onChange={e => setF({ ...f, valid_to: e.target.value })} /></label>
          <label className="fld"><span>On</span><select className="in" value={f.on} onChange={e => setF({ ...f, on: e.target.value })}><option value="item">One item</option><option value="group">Every item of a group</option></select></label>
          {f.on === 'item' ? <label className="fld"><span>Item <i>*</i></span><input className="in" list="nm-sc-items" value={f.item} onChange={e => setF({ ...f, item: e.target.value })} /></label>
            : <label className="fld"><span>Item Group <i>*</i></span><select className="in" value={f.item_group_id} onChange={e => setF({ ...f, item_group_id: e.target.value })}><option value="">Choose</option>{groups?.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}
          <label className="fld"><span>Buy (quantity) <i>*</i></span><input className="in num" inputMode="decimal" value={f.min_qty} onChange={e => setF({ ...f, min_qty: e.target.value })} /></label>
          <label className="fld"><span>Get Free (quantity)</span><input className="in num" inputMode="decimal" value={f.free_qty} onChange={e => setF({ ...f, free_qty: e.target.value })} /></label>
          <label className="fld"><span>Or Extra Discount %</span><input className="in num" inputMode="decimal" value={f.extra_disc} onChange={e => setF({ ...f, extra_disc: e.target.value })} /></label>
          <label className="fld"><span>Only for Price List</span><select className="in" value={f.price_list_id} onChange={e => setF({ ...f, price_list_id: e.target.value })}><option value="">Everyone</option>{lists?.filter(l => l.side === 'sales').map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        </div>{err && <ul className="errs"><li>{err}</li></ul>}
          <div className="foot"><span className="r"></span><button className="btn p" disabled={!f.name.trim()} onClick={save}>Add Scheme</button></div></div>
      </div>
    </div>
    <datalist id="nm-sc-items">{items?.filter(i => i.is_active).map(i => <option key={i.id} value={i.name} />)}</datalist>
  </div>;
}
