// SFC-01..02 Shop floor: SFE1 Floor Entry (output, rejection and stoppages by machine and shift; booked against the production
// order; ideal rates), OEE1 Machine Efficiency (availability x performance x quality by machine, shift, item and day; loss Pareto).
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { SFE1: 'Floor Entry', OEE1: 'Machine Efficiency (OEE)' };
const today = () => new Date().toLocaleDateString('en-CA');
const back = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('en-CA'); };
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const P = ({ v }: { v: number | null }) => v == null ? <>–</> : <span className={'pill ' + (v >= 85 ? 'ok' : v >= 60 ? 'warn' : 'bad')}>{v}%</span>;
const q = (n: number) => (Math.round(n * 1000) / 1000).toLocaleString('en-IN');
const hm = (m: number) => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;

export function ShopfloorScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'SFE1';
  return <div>
    <div className="path">Production › Shop Floor › <b>{TABS[t]}</b></div>
    {t === 'SFE1' ? <FloorEntry {...c} /> : <Oee {...c} />}
  </div>;
}

// ---------- SFE1 ----------
const blank = () => ({ date: today(), shift_id: '', machine_id: '', production_order_id: '', item_id: '', operator: '', planned_min: '', good_qty: '', reject_qty: '', downtime: [{ reason: '', minutes: '' }], rejects: [{ reason: '', qty: '' }], note: '' });
function FloorEntry({ go, toast }: Ctx) {
  const { data: s, reload: reloadS } = useLoad<any>('/api/shopfloor/setup'); const [from, setFrom] = useState(back(6)); const [to, setTo] = useState(today());
  const { data: list, reload } = useLoad<any[]>(`/api/shopfloor/entries?from=${from}&to=${to}&all=1`);
  const [f, setF] = useState<any>(blank()); const [msg, setMsg] = useState(''); const [sel, setSel] = useState<any>(null); const [why, setWhy] = useState(''); const [rate, setRate] = useState<any>(null);
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const order = s?.orders.find((o: any) => o.id === f.production_order_id); const item = order?.item_id ?? f.item_id;
  const shift = s?.shifts.find((x: any) => x.id === f.shift_id); const mach = s?.machines.find((m: any) => m.id === f.machine_id);
  const planned = Number(f.planned_min) || shift?.minutes || (mach ? Math.round(mach.hours_per_day * 60) : 0);
  const ideal = s?.rates.find((r: any) => r.machine_id === f.machine_id && r.item_id === item)?.ideal_per_hour;
  const down = f.downtime.reduce((a: number, d: any) => a + (Number(d.minutes) || 0), 0);
  const save = async () => { setMsg(''); try {
    const r = await send('POST', '/api/shopfloor/entries', { ...f, item_id: item, planned_min: f.planned_min || undefined, downtime: f.downtime.filter((d: any) => Number(d.minutes) > 0), rejects: f.rejects.filter((d: any) => Number(d.qty) > 0) });
    toast(`${r.number} saved${r.stock_doc ? `, production ${r.stock_doc}` : ''}: OEE ${r.oee ?? '–'}%`); setF({ ...blank(), date: f.date, shift_id: f.shift_id, machine_id: f.machine_id, production_order_id: f.production_order_id, item_id: f.item_id }); reload(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => list && csv('Floor Entries', [['Entry', 'Date', 'Shift', 'Machine', 'Item', 'Order', 'Operator', 'Planned Min', 'Down Min', 'Good', 'Rejected', 'Availability %', 'Performance %', 'Quality %', 'OEE %', 'Status'],
    ...list.map(e => [e.number, e.date, e.shift ?? '', e.machine, e.item, e.order_no ?? '', e.operator ?? '', e.planned_min, e.down_min, e.good_qty, e.reject_qty, e.availability, e.performance, e.quality, e.oee, e.status])]);
  return <>
    <div className="ph"><div><h1>Floor Entry</h1><p>At the end of each shift, the operator or supervisor enters what each machine made, what was rejected and why, and every stoppage. With a production order the good pieces are booked into stock and materials are used for everything made.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={() => { setMsg(''); setRate({ machine_id: f.machine_id, item_id: item ?? '', ideal_per_hour: ideal ?? '' }); }}>Ideal Rates</button><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={save}>Save Entry</button></div></div>
    <Tabs t="SFE1" go={go} />
    <div className="ent"><div className="col view">
      <div className="cd"><h2 data-sn="1">Shift Entry</h2>{s && !s.machines.length ? <p className="note">Add machines first in Production › Maintenance › Machines.</p> : null}<div className="fg">
        <label className="fld"><span>Date</span><DateInput className="in" value={f.date} onChange={e => set('date', e.target.value)} /></label>
        <label className="fld"><span>Shift</span><select className="in" autoFocus value={f.shift_id} onChange={e => set('shift_id', e.target.value)}><option value="">No shift (machine day)</option>{(s?.shifts ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.code} {x.name} {x.starts}-{x.ends}</option>)}</select></label>
        <label className="fld"><span>Machine</span><select className="in" value={f.machine_id} onChange={e => set('machine_id', e.target.value)}><option value="">Choose…</option>{(s?.machines ?? []).map((m: any) => <option key={m.id} value={m.id}>{m.code} {m.name}</option>)}</select></label>
        <label className="fld"><span>Production Order</span><select className="in" value={f.production_order_id} onChange={e => set('production_order_id', e.target.value)}><option value="">None (record time only)</option>{(s?.orders ?? []).map((o: any) => <option key={o.id} value={o.id}>{o.number} {o.item} ({q(o.qty)} {o.uqc})</option>)}</select></label>
        {!order && <label className="fld"><span>Item Made</span><select className="in" value={f.item_id} onChange={e => set('item_id', e.target.value)}><option value="">Choose…</option>{(s?.items ?? []).map((i: any) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>}
        <label className="fld"><span>Operator</span><input className="in" value={f.operator} onChange={e => set('operator', e.target.value)} /></label>
        <label className="fld"><span>Planned Minutes</span><input className="in" value={f.planned_min} placeholder={planned ? String(planned) : ''} onChange={e => set('planned_min', e.target.value)} /></label>
        <label className="fld"><span>Good Quantity</span><input className="in" inputMode="decimal" value={f.good_qty} onChange={e => set('good_qty', e.target.value)} /></label>
        <label className="fld"><span>Rejected Quantity</span><input className="in" inputMode="decimal" value={f.reject_qty} onChange={e => set('reject_qty', e.target.value)} /></label></div>
        <p className="note">{planned ? `Planned ${hm(planned)}, stopped ${hm(down)}, running ${hm(Math.max(0, planned - down))}.` : 'Choose the machine.'} {ideal ? `Ideal ${ideal} an hour.` : f.machine_id && item ? 'No ideal rate for this machine and item: set it with Ideal Rates.' : ''}</p></div>
      <div className="cd"><h2 data-sn="2">Stoppages</h2><div className="tw"><table className="rp grid"><thead><tr><th>Reason</th><th className="num">Minutes</th></tr></thead><tbody>{f.downtime.map((d: any, i: number) => <tr key={i}>
        <td><select className="in" aria-label={'stop reason ' + (i + 1)} value={d.reason} onChange={e => set('downtime', f.downtime.map((x: any, j: number) => j === i ? { ...x, reason: e.target.value } : x))}><option value="">Choose…</option>{(s?.down_reasons ?? []).map((r: string) => <option key={r}>{r}</option>)}</select></td>
        <td><input className="in num" aria-label={'stop minutes ' + (i + 1)} value={d.minutes} onChange={e => set('downtime', f.downtime.map((x: any, j: number) => j === i ? { ...x, minutes: e.target.value } : x))} /></td></tr>)}</tbody></table></div>
        <div className="foot"><button className="btn" onClick={() => set('downtime', [...f.downtime, { reason: '', minutes: '' }])}>Add Stoppage</button></div></div>
      <div className="cd"><h2 data-sn="3">Rejections</h2><div className="tw"><table className="rp grid"><thead><tr><th>Reason</th><th className="num">Quantity</th></tr></thead><tbody>{f.rejects.map((d: any, i: number) => <tr key={i}>
        <td><select className="in" aria-label={'reject reason ' + (i + 1)} value={d.reason} onChange={e => set('rejects', f.rejects.map((x: any, j: number) => j === i ? { ...x, reason: e.target.value } : x))}><option value="">Choose…</option>{(s?.reject_reasons ?? []).map((r: string) => <option key={r}>{r}</option>)}</select></td>
        <td><input className="in num" aria-label={'reject qty ' + (i + 1)} value={d.qty} onChange={e => set('rejects', f.rejects.map((x: any, j: number) => j === i ? { ...x, qty: e.target.value } : x))} /></td></tr>)}</tbody></table></div>
        <Err msg={msg} />
        <div className="foot"><button className="btn" onClick={() => set('rejects', [...f.rejects, { reason: '', qty: '' }])}>Add Reason</button><span className="r"></span><button className="btn" onClick={() => { setF(blank()); setMsg(''); }}>Clear</button></div></div>
      <div className="cd"><h2 data-sn="4">Entries <DateInput className="in" aria-label="From" value={from} onChange={e => setFrom(e.target.value)} /> to <DateInput className="in" aria-label="To" value={to} onChange={e => setTo(e.target.value)} /></h2>
        <div className="tw"><table className="rp"><thead><tr><th>Entry</th><th>Shift</th><th>Machine</th><th>Item</th><th className="num">Good</th><th className="num">Rejected</th><th>Stopped</th><th>OEE</th></tr></thead>
          <tbody>{list?.length ? list.map(e => <tr key={e.id} className="click" onClick={() => { setWhy(''); setMsg(''); setSel(e); }}><td className="mono">{e.number}<small>{ddmmyyyy(e.date)}{e.status === 'cancelled' ? ' · cancelled' : ''}</small></td><td>{e.shift ?? '–'}</td><td>{e.machine}<small>{e.operator ?? ''}</small></td>
            <td>{e.item}{e.order_no ? <small>{e.order_no}{e.stock_doc ? ` · ${e.stock_doc}` : ''}</small> : null}</td><td className="num">{q(e.good_qty)}</td><td className="num">{q(e.reject_qty)}</td><td>{e.down_min ? hm(e.down_min) : '–'}</td><td>{e.status === 'cancelled' ? <span className="pill mute">Cancelled</span> : <P v={e.oee} />}</td></tr>)
            : <tr><td colSpan={8} className="empty">{list ? 'No entries in these dates.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="5">{sel.number} · {sel.machine} {sel.machine_name}</h2>
        <p className="note">{ddmmyyyy(sel.date)}{sel.shift ? `, shift ${sel.shift}` : ''}{sel.operator ? `, ${sel.operator}` : ''}. {sel.item}{sel.order_no ? ` on ${sel.order_no}` : ''}{sel.stock_doc ? `, booked as ${sel.stock_doc}` : ''}.</p>
        <div className="tw"><table className="rp"><tbody>
          <tr><td>Planned</td><td className="num">{hm(sel.planned_min)}</td></tr><tr><td>Stopped</td><td className="num">{hm(sel.down_min)}</td></tr>
          {sel.downtime.map((d: any, i: number) => <tr key={'d' + i}><td><small>{d.reason}</small></td><td className="num">{d.minutes} min</td></tr>)}
          <tr><td>Good / rejected</td><td className="num">{q(sel.good_qty)} / {q(sel.reject_qty)}</td></tr>
          {sel.rejects.map((d: any, i: number) => <tr key={'r' + i}><td><small>{d.reason}</small></td><td className="num">{q(d.qty)}</td></tr>)}
          <tr><td>Availability</td><td className="num"><P v={sel.availability} /></td></tr><tr><td>Performance (ideal {sel.ideal_per_hour}/h)</td><td className="num"><P v={sel.performance} /></td></tr>
          <tr><td>Quality</td><td className="num"><P v={sel.quality} /></td></tr><tr><td><b>OEE</b></td><td className="num"><P v={sel.oee} /></td></tr></tbody></table></div>
        {sel.status === 'posted' && <div className="fg"><label className="fld wide"><span>Reason (to cancel)</span><input className="in" value={why} onChange={e => setWhy(e.target.value)} /></label></div>}
        {sel.cancel_reason && <p className="note">Cancelled: {sel.cancel_reason}</p>}
        <Err msg={msg} />
        <div className="foot">{sel.status === 'posted' && <button className="btn" onClick={async () => { setMsg(''); try { await send('POST', `/api/shopfloor/entries/${sel.id}/cancel`, { reason: why }); toast(`${sel.number} cancelled`); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } }}>Cancel Entry</button>}
          <span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button></div></div></div>}
      {rate && <div className="col view"><div className="cd"><h2 data-sn="6">Ideal Rates</h2><p className="note">The best steady output an hour of each machine for each item: performance is measured against it.</p>
        <div className="tw"><table className="rp"><thead><tr><th>Machine</th><th>Item</th><th className="num">Per Hour</th></tr></thead><tbody>{(s?.rates ?? []).map((r: any) => <tr key={r.machine_id + r.item_id} className="click" onClick={() => setRate({ machine_id: r.machine_id, item_id: r.item_id, ideal_per_hour: r.ideal_per_hour })}><td>{r.machine}</td><td>{r.item}</td><td className="num">{r.ideal_per_hour}</td></tr>)}
          {!s?.rates.length && <tr><td colSpan={3} className="empty">No rates yet.</td></tr>}</tbody></table></div>
        <div className="fg"><label className="fld"><span>Machine</span><select className="in" value={rate.machine_id} onChange={e => setRate({ ...rate, machine_id: e.target.value })}><option value="">Choose…</option>{(s?.machines ?? []).map((m: any) => <option key={m.id} value={m.id}>{m.code} {m.name}</option>)}</select></label>
          <label className="fld"><span>Item</span><select className="in" value={rate.item_id} onChange={e => setRate({ ...rate, item_id: e.target.value })}><option value="">Choose…</option>{(s?.items ?? []).map((i: any) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
          <label className="fld"><span>Ideal Output per Hour</span><input className="in" value={rate.ideal_per_hour} onChange={e => setRate({ ...rate, ideal_per_hour: e.target.value })} /></label></div>
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setRate(null)}>Close</button><button className="btn" onClick={async () => { setMsg(''); try { await send('PUT', '/api/shopfloor/rates', rate); toast('Rate saved'); reloadS(); } catch (e: any) { setMsg(e.message); } }}>Save Rate</button></div></div></div>}
    </div></>;
}

// ---------- OEE1 ----------
function Oee({ go }: Ctx) {
  const [from, setFrom] = useState(back(29)); const [to, setTo] = useState(today()); const [by, setBy] = useState('machines');
  const { data: r } = useLoad<any>(`/api/shopfloor/oee?from=${from}&to=${to}`);
  const rows: any[] = r?.[by] ?? []; const t = r?.total;
  const exp = () => r && csv('OEE', [['Group', 'Entries', 'Planned Min', 'Down Min', 'Run Min', 'Good', 'Rejected', 'Availability %', 'Performance %', 'Quality %', 'OEE %'], ...rows.map(x => [x.label, x.entries, x.planned_min, x.down_min, x.run_min, x.good, x.rejected, x.availability, x.performance, x.quality, x.oee])]);
  const maxD = Math.max(1, ...(r?.downtime ?? []).map((x: any) => x.minutes)), maxR = Math.max(1, ...(r?.rejects ?? []).map((x: any) => x.qty));
  return <>
    <div className="ph"><div><h1>Machine Efficiency (OEE)</h1><p>OEE = availability (running time out of planned) × performance (ideal time for the pieces made out of running time) × quality (good out of all made). World-class plants run near 85%; the loss lists show where the rest goes.</p></div>
      <div className="tools rp-bar"><DateInput className="in" aria-label="From" value={from} onChange={e => setFrom(e.target.value)} /><DateInput className="in" aria-label="To" value={to} onChange={e => setTo(e.target.value)} />
        <select className="in" aria-label="By" value={by} onChange={e => setBy(e.target.value)}><option value="machines">By machine</option><option value="shifts">By shift</option><option value="items">By item</option><option value="days">By day</option></select>
        <button className="btn" onClick={exp} disabled={!r}>Export</button><button className="btn p" onClick={() => go('SFE1')}>Floor Entry</button></div></div>
    <Tabs t="OEE1" go={go} />
    {t && <section className="kp">{[['OEE', t.oee], ['Availability', t.availability], ['Performance', t.performance], ['Quality', t.quality]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v == null ? '–' : `${v}%`}</b></div>)}</section>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>{by === 'machines' ? 'Machine' : by === 'shifts' ? 'Shift' : by === 'items' ? 'Item' : 'Day'}</th><th className="num">Entries</th><th className="num">Planned</th><th className="num">Stopped</th><th className="num">Good</th><th className="num">Rejected</th><th>Availability</th><th>Performance</th><th>Quality</th><th>OEE</th></tr></thead>
      <tbody>{rows.length ? rows.map(x => <tr key={x.key}><td>{by === 'days' ? ddmmyyyy(x.label) : x.label}</td><td className="num">{x.entries}</td><td className="num">{hm(x.planned_min)}</td><td className="num">{hm(x.down_min)}</td><td className="num">{q(x.good)}</td><td className="num">{q(x.rejected)}</td>
        <td><P v={x.availability} /></td><td><P v={x.performance} /></td><td><P v={x.quality} /></td><td><P v={x.oee} /></td></tr>) : <tr><td colSpan={10} className="empty">{r ? 'No floor entries in these dates.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {r && (r.downtime.length || r.rejects.length || r.breakdowns.length) ? <div className="col view">
        {r.downtime.length ? <div className="cd"><h2 data-sn="7">Stoppage Losses</h2><div className="tw"><table className="rp"><tbody>{r.downtime.map((x: any) => <tr key={x.reason}><td>{x.reason}</td><td style={{ width: '45%' }}><div className="meter"><span style={{ width: `${x.minutes / maxD * 100}%` }} /></div></td><td className="num">{hm(x.minutes)}</td></tr>)}</tbody></table></div></div> : null}
        {r.rejects.length ? <div className="cd"><h2 data-sn="8">Rejection Reasons</h2><div className="tw"><table className="rp"><tbody>{r.rejects.map((x: any) => <tr key={x.reason}><td>{x.reason}</td><td style={{ width: '45%' }}><div className="meter"><span style={{ width: `${x.qty / maxR * 100}%` }} /></div></td><td className="num">{q(x.qty)}</td></tr>)}</tbody></table></div></div> : null}
        {r.breakdowns.length ? <div className="cd"><h2 data-sn="9">Breakdowns Logged in Maintenance</h2><div className="tw"><table className="rp"><tbody>{r.breakdowns.map((x: any) => <tr key={x.code}><td>{x.code}</td><td className="num">{x.jobs} jobs</td><td className="num">{hm(x.minutes)}</td></tr>)}</tbody></table></div></div> : null}
      </div> : null}
    </div></>;
}
