// FR01 Festival-aware Reorder and FCL1 Festival Calendar (AI-17).
import { useState, useEffect } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const q3 = (n: number) => (n || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });
const TABS: Record<string, string> = { FR01: 'Festival Reorder', FCL1: 'Festival Calendar' };
const KIND: Record<string, string> = { festival: 'Festival', wedding: 'Wedding season', season: 'Weather season', local: 'Local event' };
const blank = () => ({ name: '', kind: 'local', starts_on: '', ends_on: '', lead_days: 14, uplift: '', is_active: true });

export function FestReorder({ tab, go, toast }: Ctx) {
  const t = tab && TABS[tab] ? tab : 'FR01';
  const [cover, setCover] = useState(30); const [lead, setLead] = useState(7); const [safety, setSafety] = useState(7);
  const { data: r, err, reload } = useLoad<any>(t === 'FR01' ? `/api/reorder/forecast?cover=${cover}&lead=${lead}&safety=${safety}` : null);
  const [year, setYear] = useState(new Date().getFullYear());
  const { data: cal, err: e2, reload: reCal } = useLoad<any[]>(t === 'FCL1' ? `/api/season-events?year=${year}` : null);
  const [qty, setQty] = useState<Record<string, string>>({}); const [pick, setPick] = useState<Record<string, boolean>>({});
  const [sel, setSel] = useState<string | null>(null); const [ed, setEd] = useState<any>(null); const [msg, setMsg] = useState('');
  useEffect(() => { if (r) { const q: Record<string, string> = {}, p: Record<string, boolean> = {}; for (const x of r.rows) { q[x.item_id] = String(x.suggest || ''); p[x.item_id] = x.suggest > 0; } setQty(q); setPick(p); } }, [r]);
  const x = r?.rows.find((y: any) => y.item_id === sel);
  const chosen = (r?.rows ?? []).filter((y: any) => pick[y.item_id] && Number(qty[y.item_id]) > 0);
  const draft = async () => {
    try { const o = await send('POST', '/api/reorder/forecast/po', { lines: chosen.map((y: any) => ({ item_id: y.item_id, qty: Number(qty[y.item_id]) })) });
      toast(`${o.orders.length} purchase order${o.orders.length > 1 ? 's' : ''} drafted: ${o.orders.map((p: any) => p.number).join(', ')}`); reload(); } catch (e: any) { toast(e.message); }
  };
  const save = async () => { setMsg(''); try { await send(ed.id ? 'PUT' : 'POST', ed.id ? `/api/season-events/${ed.id}` : '/api/season-events', ed); setEd(null); reCal(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => { if (r) csv('Festival reorder', [['Item', 'Supplier', 'Per day lately', 'Season ×', 'Forecast', 'Safety', 'Stock', 'On order', 'Suggested', 'Value ₹', 'Why'],
    ...r.rows.map((y: any) => [y.name, y.supplier ?? '', y.base_per_day, y.season, y.forecast, y.safety, y.stock, y.on_order, y.suggest, y.value, y.why])]); };
  return <div>
    <div className="path">Inventory › Stock › <b>{TABS[t]}</b></div>
    <div className="ph"><div><h1>{TABS[t]}</h1><p>{t === 'FR01' ? 'What to buy for the coming weeks: each item\'s recent daily sales, adjusted for the month (summer, monsoon, winter) and for the lift it showed around the same festival or wedding season last year. Less stock and open purchase orders, plus a safety margin. Tick the lines and draft purchase orders, one per usual supplier.'
      : 'Festivals, wedding seasons and weather seasons that move your sales. Buying starts the lead days before each one. Add local fairs and events; set a lift only for events your sales history cannot teach yet.'}</p></div>
      <div className="tools rp-bar">{t === 'FR01' ? <>
        <select className="in" value={cover} onChange={e => setCover(+e.target.value)}>{[15, 30, 45, 60, 90].map(n => <option key={n} value={n}>Cover {n} days</option>)}</select>
        <select className="in" value={lead} onChange={e => setLead(+e.target.value)}>{[0, 3, 7, 14, 21, 30].map(n => <option key={n} value={n}>Supplier takes {n} days</option>)}</select>
        <select className="in" value={safety} onChange={e => setSafety(+e.target.value)}>{[0, 3, 7, 14].map(n => <option key={n} value={n}>Safety {n} days</option>)}</select>
        <button className="btn" onClick={exp} disabled={!r}>Export</button><button className="btn p" onClick={draft} disabled={!chosen.length}>Draft Purchase Orders ({chosen.length})</button></>
        : <><select className="in" value={year} onChange={e => setYear(+e.target.value)}>{[-1, 0, 1].map(d => new Date().getFullYear() + d).map(y => <option key={y} value={y}>{y}</option>)}</select>
          <button className="btn p" onClick={() => { setMsg(''); setEd(blank()); }}>Add Event</button></>}</div></div>
    <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>
    {(err || e2) && <div className="cd empty">{err || e2}</div>}

    {t === 'FR01' && r && <>
      <div className="rp-cards"><div className="cd"><span>Items to buy</span><b>{r.to_buy}</b></div><div className="cd"><span>Suggested value</span><b>₹{f2(r.value)}</b></div>
        {r.coming.slice(0, 3).map((e: any) => <div className="cd" key={e.key + e.from}><span>{e.name}</span><b>{ddmmyyyy(e.from)}</b><small>buy from {ddmmyyyy(e.buy_from)}</small></div>)}</div>
      <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th></th><th>Item</th><th className="num">Per Day</th><th className="num">Forecast</th><th className="num">Stock</th><th className="num">On Order</th><th className="num">Buy</th><th>Supplier</th></tr></thead>
        <tbody>{r.rows.length ? r.rows.map((y: any) => <tr key={y.item_id} className={'click' + (sel === y.item_id ? ' sel' : '')} onClick={() => setSel(y.item_id)}>
          <td onClick={e => e.stopPropagation()}><input type="checkbox" checked={!!pick[y.item_id]} onChange={e => setPick({ ...pick, [y.item_id]: e.target.checked })} /></td>
          <td><b>{y.name}</b><small>{y.why}</small></td><td className="num">{q3(y.base_per_day)}</td><td className="num">{q3(y.forecast)}</td><td className="num">{q3(y.stock)}</td><td className="num">{q3(y.on_order)}</td>
          <td className="num" onClick={e => e.stopPropagation()}><input className="in num fr-q" inputMode="decimal" value={qty[y.item_id] ?? ''} onChange={e => setQty({ ...qty, [y.item_id]: e.target.value })} /></td>
          <td>{y.supplier ?? <span className="pill warn">Not set</span>}</td></tr>) : <tr><td colSpan={8} className="empty">No item sales yet to forecast from.</td></tr>}</tbody></table></div></div></div>
        {x && <div className="col view"><div className="cd"><h2 data-sn="1">{x.name}</h2><dl className="kv"><dt>Sells lately</dt><dd>{q3(x.base_per_day)} {x.uqc} a day (festival days left out)</dd>
          <dt>History</dt><dd>{x.history_days} days</dd><dt>Season</dt><dd>{x.season === 1 ? 'No month pattern (needs a year of sales)' : `×${x.season} for these weeks`}</dd>
          <dt>Without festivals</dt><dd>{q3(x.plain)} {x.uqc}</dd><dt>Forecast</dt><dd><b>{q3(x.forecast)} {x.uqc}</b> over {x.lead_days + r.cover} days</dd><dt>Safety</dt><dd>{q3(x.safety)}</dd>
          {x.runs_out && <><dt>Runs out about</dt><dd>{ddmmyyyy(x.runs_out)}</dd></>}</dl>
          <div className="tw"><table className="rp"><thead><tr><th>Event in the Period</th><th>From</th><th className="num">Lift</th><th>How Known</th></tr></thead>
            <tbody>{x.drivers.length ? x.drivers.map((d: any, i: number) => <tr key={i}><td>{d.name}</td><td>{ddmmyyyy(d.from)}</td><td className="num">×{d.x}</td><td>{d.how}</td></tr>) : <tr><td colSpan={4} className="empty">No festival in the period.</td></tr>}</tbody></table></div>
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => go('FCL1')}>Festival Calendar</button></div></div></div>}
      </div></>}

    {t === 'FCL1' && cal && <div className="ent">
      <div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Event</th><th>Kind</th><th>From</th><th>To</th><th className="num">Buy Days Before</th><th className="num">Lift Set</th><th>Active</th><th></th></tr></thead>
        <tbody>{cal.length ? cal.map(e => <tr key={e.id}><td><b>{e.name}</b></td><td>{KIND[e.kind]}</td><td>{ddmmyyyy(e.starts_on)}</td><td>{ddmmyyyy(e.ends_on)}</td><td className="num">{e.lead_days}</td><td className="num">{e.uplift ? '×' + e.uplift : ''}</td>
          <td>{e.is_active ? <span className="pill ok">Yes</span> : <span className="pill">No</span>}</td><td className="row-act"><button className="btn t" onClick={() => { setMsg(''); setEd({ ...e, uplift: e.uplift ?? '' }); }}>Edit</button></td></tr>)
          : <tr><td colSpan={8} className="empty">No events in {year}. Add the dates for this year.</td></tr>}</tbody></table></div></div></div>
      {ed && <div className="col view"><div className="cd"><h2 data-sn="1">{ed.id ? 'Change Event' : 'New Event'}</h2><div className="fg">
        <label className="fld"><span>Name</span><input className="in" value={ed.name} onChange={e => setEd({ ...ed, name: e.target.value })} /></label>
        <label className="fld"><span>Kind</span><select className="in" value={ed.kind} onChange={e => setEd({ ...ed, kind: e.target.value })}>{Object.entries(KIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>From</span><DateInput className="in" value={ed.starts_on} onChange={e => setEd({ ...ed, starts_on: e.target.value })} /></label>
        <label className="fld"><span>To</span><DateInput className="in" value={ed.ends_on} onChange={e => setEd({ ...ed, ends_on: e.target.value })} /></label>
        <label className="fld"><span>Buying Starts (days before)</span><input className="in num" inputMode="numeric" value={ed.lead_days} onChange={e => setEd({ ...ed, lead_days: e.target.value })} /></label>
        <label className="fld"><span>Lift (×, only if no history)</span><input className="in num" inputMode="decimal" value={ed.uplift} onChange={e => setEd({ ...ed, uplift: e.target.value })} /></label>
        <label className="chkl fl"><input type="checkbox" checked={ed.is_active} onChange={e => setEd({ ...ed, is_active: e.target.checked })} />Active</label>
      </div>{msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setEd(null)}>Back</button><button className="btn p" onClick={save}>Save Event</button></div></div></div>}
    </div>}
  </div>;
}
