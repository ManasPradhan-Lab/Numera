// LOG-01..03 Logistics: TRN1 Transporters and Freight Rates (with item weights), DSP1 Dispatch Planning, POD1 Proof of Delivery, FRT1 Freight Bills.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { TRN1: 'Transporters and Freight Rates', DSP1: 'Dispatch Planning', POD1: 'Proof of Delivery', FRT1: 'Freight Bills' };
const STATE: Record<string, [string, string]> = { planned: ['Planned', 'warn'], dispatched: ['On the way', 'warn'], delivered: ['Delivered', 'ok'], cancelled: ['Cancelled', 'mute'],
  pending: ['Awaited', 'warn'], short: ['Short', 'bad'], refused: ['Refused', 'bad'], checked: ['To approve', 'warn'], approved: ['Approved', 'ok'], disputed: ['Disputed', 'bad'] };
const today = () => new Date().toLocaleDateString('en-CA');
const nowLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const kg = (n: number) => `${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })} kg`;
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ s }: { s: string }) => { const [n, k] = STATE[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;

export function LogisticsScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'DSP1';
  return <div>
    <div className="path">Inventory › Logistics › <b>{TABS[t]}</b></div>
    {t === 'TRN1' && <Transporters {...c} />}{t === 'DSP1' && <Planning {...c} />}{t === 'POD1' && <Pod {...c} />}{t === 'FRT1' && <Bills {...c} />}
  </div>;
}
function Summary() {
  const { data: s } = useLoad<any>('/api/logistics/summary'); if (!s) return null;
  return <section className="kp">{[['Documents Not Sent', s.pending_docs], ['Trips Planned', s.planned], ['On the Way', s.in_transit], ['Deliveries Unconfirmed 3+ Days', s.pods_overdue], ['Shortage Claims ₹', amt(s.claims_open) || '0'], ['Freight Bills to Approve', s.bills_to_check]]
    .map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>;
}

// ---------- TRN1 ----------
function Transporters({ go, toast }: Ctx) {
  const { data: ts, reload } = useLoad<any[]>('/api/logistics/transporters'); const { data: rates, reload: rr } = useLoad<any[]>('/api/logistics/rates'); const { data: ws, reload: rw } = useLoad<any[]>('/api/logistics/item-weights');
  const { data: leds } = useLoad<any[]>('/api/ledgers');
  const [f, setF] = useState<any>(null); const [r, setR] = useState<any>(null); const [w, setW] = useState<Record<string, string> | null>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { await fn(); toast(m); setF(null); setR(null); setW(null); reload(); rr(); rw(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => rates && csv('Freight Rates', [['Transporter', 'From', 'To', 'Vehicle', 'Basis', 'Rate', 'Minimum', 'Valid from', 'Valid to'], ...rates.map(x => [x.transporter, x.from_place, x.to_place, x.vehicle_type, x.basis === 'per_kg' ? 'Per kg' : 'Per trip', x.rate, x.min_charge, x.valid_from, x.valid_to ?? ''])]);
  return <>
    <div className="ph"><div><h1>Transporters and Freight Rates</h1><p>Transporters you use, with agreed freight by destination and vehicle: per trip, or per kg with a minimum. Item weights let Numera work out each load's weight and the freight it should cost.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!rates}>Export Rates</button><button className="btn" onClick={() => { setMsg(''); setF(null); setR(null); setW(Object.fromEntries((ws ?? []).map(x => [x.item_id, x.kg == null ? '' : String(x.kg)]))); }}>Item Weights</button>
        <button className="btn" onClick={() => { setMsg(''); setF(null); setW(null); setR({ transporter_id: ts?.[0]?.id ?? '', from_place: '', to_place: '', vehicle_type: '', basis: 'per_trip', rate: '', min_charge: '', valid_from: today(), valid_to: '' }); }} disabled={!ts?.length}>New Rate</button>
        <button className="btn p" onClick={() => { setMsg(''); setR(null); setW(null); setF({ name: '', ledger_id: '', trans_id: '', contact: '', phone: '', active: true }); }}>New Transporter</button></div></div>
    <Tabs t="TRN1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Transporters</h2><div className="tw"><table className="rp"><thead><tr><th>Transporter</th><th>Transporter Id</th><th>Contact</th><th>Account</th><th className="num">Rates</th><th className="num">Trips (90 Days)</th></tr></thead>
      <tbody>{ts?.length ? ts.map(t => <tr key={t.id} className="click" onClick={() => { setMsg(''); setR(null); setW(null); setF({ ...t, ledger_id: t.ledger_id ?? '', trans_id: t.trans_id ?? '', contact: t.contact ?? '', phone: t.phone ?? '' }); }}><td>{t.name}{!t.active ? <small>not in use</small> : null}</td><td className="mono">{t.trans_id ?? ''}</td>
        <td>{t.contact ?? ''}{t.phone ? <small>{t.phone}</small> : null}</td><td>{t.ledger ?? ''}</td><td className="num">{t.rates}</td><td className="num">{t.trips}</td></tr>)
        : <tr><td colSpan={6} className="empty">{ts ? 'No transporters yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Freight Rates</h2><div className="tw"><table className="rp"><thead><tr><th>Transporter</th><th>From</th><th>To</th><th>Vehicle</th><th className="num">Rate</th><th>Valid</th><th></th></tr></thead>
        <tbody>{rates?.length ? rates.map(x => <tr key={x.id}><td>{x.transporter}</td><td>{x.from_place}</td><td>{x.to_place}</td><td>{x.vehicle_type || 'Any'}</td><td className="num">{amt(x.rate)}<small>{x.basis === 'per_kg' ? `per kg, min ₹${amt(x.min_charge)}` : 'per trip'}</small></td>
          <td>{ddmmyyyy(x.valid_from)}{x.valid_to ? ` to ${ddmmyyyy(x.valid_to)}` : ' onwards'}</td><td><button className="btn" onClick={() => run(() => send('DELETE', '/api/logistics/rates/' + x.id), 'Rate removed')}>Remove</button></td></tr>)
          : <tr><td colSpan={7} className="empty">{rates ? 'No rates yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="3">{f.id ? f.name : 'New Transporter'}</h2><div className="fg">
        <label className="fld wide"><span>Name</span><input className="in" autoFocus value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>Transporter Id (GSTIN)</span><input className="in" value={f.trans_id} onChange={e => setF({ ...f, trans_id: e.target.value })} /></label>
        <label className="fld"><span>Account in Books</span><select className="in" value={f.ledger_id} onChange={e => setF({ ...f, ledger_id: e.target.value })}><option value="">None</option>{(leds ?? []).filter(l => l.group_code === 'sc').map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label className="fld"><span>Contact</span><input className="in" value={f.contact} onChange={e => setF({ ...f, contact: e.target.value })} /></label>
        <label className="fld"><span>Phone</span><input className="in" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></label>
        <label className="chkl"><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} /><span>In use</span></label></div>
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => f.id ? send('PUT', '/api/logistics/transporters/' + f.id, f) : send('POST', '/api/logistics/transporters', f), 'Transporter saved')}>Save</button></div></div></div>}
      {r && <div className="col view"><div className="cd"><h2 data-sn="4">New Freight Rate</h2><div className="fg">
        <label className="fld"><span>Transporter</span><select className="in" autoFocus value={r.transporter_id} onChange={e => setR({ ...r, transporter_id: e.target.value })}>{(ts ?? []).filter(t => t.active).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <label className="fld"><span>From</span><input className="in" value={r.from_place} onChange={e => setR({ ...r, from_place: e.target.value })} /></label>
        <label className="fld"><span>To</span><input className="in" value={r.to_place} placeholder="City of the customer" onChange={e => setR({ ...r, to_place: e.target.value })} /></label>
        <label className="fld"><span>Vehicle</span><input className="in" value={r.vehicle_type} placeholder="Any if blank, e.g. 10 T" onChange={e => setR({ ...r, vehicle_type: e.target.value })} /></label>
        <label className="fld"><span>Basis</span><select className="in" value={r.basis} onChange={e => setR({ ...r, basis: e.target.value })}><option value="per_trip">Per trip</option><option value="per_kg">Per kg</option></select></label>
        <label className="fld"><span>Rate ₹</span><input className="in" value={r.rate} onChange={e => setR({ ...r, rate: e.target.value })} /></label>
        {r.basis === 'per_kg' && <label className="fld"><span>Minimum ₹</span><input className="in" value={r.min_charge} onChange={e => setR({ ...r, min_charge: e.target.value })} /></label>}
        <label className="fld"><span>Valid From</span><DateInput className="in" value={r.valid_from} onChange={e => setR({ ...r, valid_from: e.target.value })} /></label>
        <label className="fld"><span>Valid To</span><DateInput className="in" value={r.valid_to} onChange={e => setR({ ...r, valid_to: e.target.value })} /></label></div>
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setR(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/logistics/rates', r), 'Rate saved')}>Save Rate</button></div></div></div>}
      {w && <div className="col view"><div className="cd"><h2 data-sn="5">Item Weights</h2><p className="note">Kg per unit of stock. Leave blank where the weight is not known; such items show a warning on loads.</p>
        <div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th>Unit</th><th className="num">Kg per Unit</th></tr></thead><tbody>{(ws ?? []).map(x => <tr key={x.item_id}><td>{x.name}</td><td>{x.uqc}</td>
          <td><input className="in" aria-label={'kg ' + x.name} value={w[x.item_id] ?? ''} onChange={e => setW({ ...w, [x.item_id]: e.target.value })} /></td></tr>)}</tbody></table></div>
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setW(null)}>Close</button><button className="btn p" onClick={() => run(() => send('PUT', '/api/logistics/item-weights', Object.entries(w).map(([item_id, k]) => ({ item_id, kg: k }))), 'Weights saved')}>Save Weights</button></div></div></div>}</div>
  </>;
}

// ---------- DSP1 ----------
function Planning({ go, toast }: Ctx) {
  const { data: p, reload } = useLoad<any>('/api/logistics/pending'); const { data: ts } = useLoad<any[]>('/api/logistics/transporters'); const { data: trips, reload: rt } = useLoad<any[]>('/api/logistics/dispatches');
  const [pick, setPick] = useState<string[]>([]); const [f, setF] = useState<any>({ date: today(), transporter_id: '', vehicle_type: '', capacity_kg: '', vehicle_no: '', driver: '', lr_no: '' });
  const [check, setCheck] = useState<any>(null); const [sel, setSel] = useState<any>(null); const [x, setX] = useState<any>({}); const [msg, setMsg] = useState('');
  const docs: any[] = p?.docs ?? []; const chosen = docs.filter(d => pick.includes(d.id)); const weight = chosen.reduce((a, d) => a + d.weight, 0);
  const body = () => ({ ...f, stops: chosen.map(d => d.kind === 'invoice' ? { voucher_id: d.id } : { trade_doc_id: d.id }) });
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); try { const r = await fn(); toast(m(r)); setPick([]); setCheck(null); setSel(null); reload(); rt(); } catch (e: any) { setMsg(e.message); } };
  const tryPlan = async () => { setMsg(''); try { setCheck(await send('POST', '/api/logistics/plan', body())); } catch (e: any) { setMsg(e.message); setCheck(null); } };
  const open = (t: any) => { setMsg(''); setSel(t); setX({ vehicle_no: t.vehicle_no ?? '', lr_no: t.lr_no ?? '', driver: t.driver ?? '', at: nowLocal(), reason: '' }); };
  return <>
    <div className="ph"><div><h1>Dispatch Planning</h1><p>Invoices and challans of the last 30 days not yet sent, by place. Tick the ones for one vehicle; Numera checks the load against the vehicle's capacity, prices the trip from the freight rates and flags missing e-way bills before the vehicle leaves.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={tryPlan} disabled={!pick.length}>Check Load</button><button className="btn p" onClick={() => run(() => send('POST', '/api/logistics/dispatches', body()), r => `${r.number} planned: ${kg(r.weight)}${r.freight ? `, freight ₹${amt(r.freight)}` : ''}`)} disabled={!pick.length}>Plan Trip</button></div></div>
    <Tabs t="DSP1" go={go} /><Summary />
    <div className="cd"><div className="fg">
      <label className="fld"><span>Date</span><DateInput className="in" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label>
      <label className="fld"><span>Transporter</span><select className="in" value={f.transporter_id} onChange={e => setF({ ...f, transporter_id: e.target.value })}><option value="">Choose…</option>{(ts ?? []).filter(t => t.active).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      <label className="fld"><span>Vehicle</span><input className="in" value={f.vehicle_type} placeholder="10 T" onChange={e => setF({ ...f, vehicle_type: e.target.value })} /></label>
      <label className="fld"><span>Capacity kg</span><input className="in" value={f.capacity_kg} onChange={e => setF({ ...f, capacity_kg: e.target.value })} /></label>
      <label className="fld"><span>Vehicle No.</span><input className="in" value={f.vehicle_no} onChange={e => setF({ ...f, vehicle_no: e.target.value })} /></label></div>
      <p className="note">Chosen: {chosen.length} documents, {kg(Math.round(weight * 100) / 100)}{f.capacity_kg ? ` of ${kg(+f.capacity_kg)} (${Math.round(weight / +f.capacity_kg * 100)}%)` : ''}{check ? `. Route ${check.route}; freight ${check.freight == null ? 'not priced' : '₹' + amt(check.freight)}` : ''}</p>
      {check?.warnings?.length ? <ul className="errs">{check.warnings.map((w: string) => <li key={w}>{w}</li>)}</ul> : null}<Err msg={!sel ? msg : ''} /></div>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Not Yet Sent</h2><div className="tw"><table className="rp"><thead><tr><th></th><th>Place</th><th>Document</th><th>Party</th><th className="num">Weight</th><th className="num">Value</th><th>E-way Bill</th></tr></thead>
      <tbody>{docs.length ? docs.map(d => <tr key={d.id} className="click" onClick={() => setPick(pick.includes(d.id) ? pick.filter(x => x !== d.id) : [...pick, d.id])}><td><input type="checkbox" aria-label={'load ' + d.number} checked={pick.includes(d.id)} readOnly /></td>
        <td>{d.place ?? ''}</td><td className="mono">{d.number}<small>{d.kind === 'invoice' ? 'Invoice' : 'Challan'} {ddmmyyyy(d.date)}</small></td><td>{d.party}</td><td className="num">{kg(d.weight)}{d.unweighed ? <small className="neg-t">{d.unweighed} {d.unweighed === 1 ? 'item' : 'items'} without weight</small> : null}</td><td className="num">{amt(d.value)}</td><td>{d.ewb ? <span className="pill ok">Made</span> : ''}</td></tr>)
        : <tr><td colSpan={7} className="empty">{p ? 'Everything is on a trip.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Trips</h2><div className="tw"><table className="rp"><thead><tr><th>Trip</th><th>Route</th><th>Transporter</th><th className="num">Load</th><th className="num">Freight</th><th>Status</th></tr></thead>
        <tbody>{trips?.length ? trips.map(t => <tr key={t.id} className="click" onClick={() => open(t)}><td className="mono">{t.number}<small>{ddmmyyyy(t.date)}</small></td><td>{t.route}<small>{t.stops.length} drops</small></td><td>{t.transporter ?? ''}{t.vehicle_no ? <small className="mono">{t.vehicle_no}</small> : null}</td>
          <td className="num">{kg(t.weight)}{t.load_pct != null ? <small>{t.load_pct}% full</small> : null}</td><td className="num">{t.freight_expected == null ? '' : amt(t.freight_expected)}</td><td><Pill s={t.status} /></td></tr>)
          : <tr><td colSpan={6} className="empty">{trips ? 'No trips yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="3">{sel.number} · {sel.route}</h2><p className="note">{sel.transporter ?? 'No transporter'}{sel.vehicle_type ? `, ${sel.vehicle_type}` : ''}; {kg(sel.weight)}; value ₹{amt(sel.value)}{sel.lr_no ? `; LR ${sel.lr_no}` : ''}</p>
        <div className="tw"><table className="rp"><thead><tr><th>#</th><th>Document</th><th>Party</th><th>Place</th><th className="num">Weight</th></tr></thead><tbody>{sel.stops.map((s: any) => <tr key={s.id}><td>{s.seq}</td><td className="mono">{s.doc}</td><td>{s.party}</td><td>{s.place}</td><td className="num">{kg(s.weight_kg)}</td></tr>)}</tbody></table></div>
        {sel.status === 'planned' && <div className="fg"><label className="fld"><span>Vehicle No.</span><input className="in" autoFocus value={x.vehicle_no} onChange={e => setX({ ...x, vehicle_no: e.target.value })} /></label>
          <label className="fld"><span>LR No.</span><input className="in" value={x.lr_no} onChange={e => setX({ ...x, lr_no: e.target.value })} /></label>
          <label className="fld"><span>Driver</span><input className="in" value={x.driver} onChange={e => setX({ ...x, driver: e.target.value })} /></label>
          <label className="fld"><span>Left At</span><input className="in" type="datetime-local" value={x.at} onChange={e => setX({ ...x, at: e.target.value })} /></label></div>}
        {['planned', 'dispatched'].includes(sel.status) && <div className="fg"><label className="fld wide"><span>Reason (to cancel)</span><input className="in" value={x.reason} onChange={e => setX({ ...x, reason: e.target.value })} /></label></div>}
        <Err msg={msg} />
        <div className="foot">{['planned', 'dispatched'].includes(sel.status) && <button className="btn" onClick={() => run(() => send('POST', `/api/logistics/dispatches/${sel.id}/cancel`, { reason: x.reason }), () => `${sel.number} cancelled`)}>Cancel Trip</button>}
          <span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {sel.status === 'planned' ? <button className="btn p" onClick={() => run(() => send('POST', `/api/logistics/dispatches/${sel.id}/dispatch`, x), () => `${sel.number} on the way`)}>Vehicle Left</button>
            : <button className="btn p" onClick={() => go('POD1')}>Deliveries</button>}</div></div></div>}</div>
  </>;
}

// ---------- POD1 ----------
function Pod({ go, toast }: Ctx) {
  const { data: trips, reload } = useLoad<any[]>('/api/logistics/dispatches'); const [sel, setSel] = useState<any>(null); const [x, setX] = useState<any>({}); const [msg, setMsg] = useState('');
  const rows = (trips ?? []).filter(t => ['dispatched', 'delivered'].includes(t.status)).flatMap(t => t.stops.map((s: any) => ({ ...s, trip: t.number, vehicle: t.vehicle_no, left: t.dispatched_at, transporter: t.transporter })));
  const open = (s: any) => { setMsg(''); setSel(s); setX({ status: 'delivered', received_by: '', at: nowLocal(), note: '', short_value: '', photo: '' }); };
  const photo = (file?: File) => { if (!file) return; if (file.size > 2 * 1024 * 1024) { setMsg('The photo is over 2 MB'); return; } const r = new FileReader(); r.onload = () => setX({ ...x, photo: String(r.result) }); r.readAsDataURL(file); };
  const save = async () => { setMsg(''); try { const r = await send('POST', `/api/logistics/stops/${sel.id}/pod`, x); toast(r.trip_delivered ? `${sel.trip} fully delivered` : 'Delivery recorded'); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => csv('Proof of Delivery', [['Trip', 'Vehicle', 'Document', 'Party', 'Place', 'Status', 'Received by', 'At', 'Note', 'Claim'], ...rows.map(s => [s.trip, s.vehicle ?? '', s.doc, s.party, s.place, s.pod_status, s.received_by ?? '', s.pod_at ?? '', s.pod_note ?? '', s.short_value])]);
  return <>
    <div className="ph"><div><h1>Proof of Delivery</h1><p>Each drop of a trip on the way: who received the goods and when, with a photo of the signed copy. Short or damaged goods are recorded with the value to claim from the transporter; claims are taken off the freight bill.</p></div>
      <div className="tools rp-bar"><button className="btn p" onClick={exp} disabled={!rows.length}>Export</button></div></div>
    <Tabs t="POD1" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Trip</th><th>Document</th><th>Party</th><th>Place</th><th>Received</th><th className="num">Claim</th><th>Status</th></tr></thead>
      <tbody>{rows.length ? rows.map(s => <tr key={s.id} className="click" onClick={() => open(s)}><td className="mono">{s.trip}<small>{s.vehicle ?? ''}</small></td><td className="mono">{s.doc}</td><td>{s.party}</td><td>{s.place}</td>
        <td>{s.received_by ?? ''}{s.pod_at ? <small>{ddmmyyyy(s.pod_at.slice(0, 10))} {s.pod_at.slice(11)}</small> : null}</td><td className="num">{s.short_value ? amt(s.short_value) : ''}</td><td><Pill s={s.pod_status} />{s.has_photo ? <small><a href={`/api/logistics/stops/${s.id}/photo`} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}>Photo</a></small> : null}</td></tr>)
        : <tr><td colSpan={7} className="empty">{trips ? 'No trips on the way.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.doc} · {sel.party}</h2><p className="note">{sel.trip} with {sel.transporter ?? 'transporter'} ({sel.vehicle ?? ''}) to {sel.place}; {kg(sel.weight_kg)}.</p>
        {sel.pod_status === 'pending' ? <><div className="fg">
          <label className="fld"><span>Result</span><select className="in" autoFocus value={x.status} onChange={e => setX({ ...x, status: e.target.value })}><option value="delivered">Delivered in full</option><option value="short">Short or damaged</option><option value="refused">Refused</option></select></label>
          <label className="fld"><span>Received By</span><input className="in" value={x.received_by} onChange={e => setX({ ...x, received_by: e.target.value })} /></label>
          <label className="fld"><span>At</span><input className="in" type="datetime-local" value={x.at} onChange={e => setX({ ...x, at: e.target.value })} /></label>
          {x.status !== 'delivered' && <label className="fld wide"><span>{x.status === 'short' ? 'What Was Short or Damaged' : 'Why Refused'}</span><input className="in" value={x.note} onChange={e => setX({ ...x, note: e.target.value })} /></label>}
          {x.status === 'short' && <label className="fld"><span>Claim Value ₹</span><input className="in" value={x.short_value} onChange={e => setX({ ...x, short_value: e.target.value })} /></label>}
          <label className="fld wide"><span>Photo of Signed Copy</span><input className="in" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => photo(e.target.files?.[0])} /></label></div></>
          : <p className="note"><Pill s={sel.pod_status} /> {sel.received_by ? `Received by ${sel.received_by}` : ''}{sel.pod_note ? `; ${sel.pod_note}` : ''}{sel.short_value ? `; claim ₹${amt(sel.short_value)}` : ''}</p>}
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>{sel.pod_status === 'pending' && <button className="btn p" onClick={save}>Save Delivery</button>}</div></div></div>}</div>
  </>;
}

// ---------- FRT1 ----------
function Bills({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/logistics/freight-bills'); const { data: ts } = useLoad<any[]>('/api/logistics/transporters'); const { data: trips } = useLoad<any[]>('/api/logistics/dispatches');
  const [f, setF] = useState<any>(null); const [sel, setSel] = useState<any>(null); const [note, setNote] = useState(''); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); try { const r = await fn(); toast(m(r)); setF(null); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const open = (trips ?? []).filter(t => f && t.transporter_id === f.transporter_id && ['dispatched', 'delivered'].includes(t.status) && !t.freight_bill);
  const exp = () => list && csv('Freight Bills', [['Transporter', 'Bill no.', 'Date', 'Trips', 'Amount', 'As per rates', 'Difference', 'Claims', 'Payable', 'Status', 'Booked as', 'Note'], ...list.map(b => [b.transporter, b.bill_no, b.bill_date, (b.trips ?? []).join(' '), b.amount, b.expected, b.difference, b.claims, b.payable, b.status, b.booked_as ?? '', b.note ?? ''])]);
  return <>
    <div className="ph"><div><h1>Freight Bills</h1><p>Transporters' bills checked against the trips they cover: the freight as per agreed rates, the difference, and shortage claims to deduct. Approve when it matches, or with a note; dispute otherwise. The bill is booked in accounts as a purchase bill; Numera finds it by the bill number.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => { setMsg(''); setSel(null); setF({ transporter_id: ts?.[0]?.id ?? '', bill_no: '', bill_date: today(), amount: '', dispatch_ids: [], note: '' }); }}>Check a Bill</button></div></div>
    <Tabs t="FRT1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Transporter</th><th>Bill</th><th>Trips</th><th className="num">Amount</th><th className="num">As per Rates</th><th className="num">Claims</th><th className="num">Payable</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(b => <tr key={b.id} className="click" onClick={() => { setMsg(''); setF(null); setNote(''); setSel(b); }}><td>{b.transporter}</td><td className="mono">{b.bill_no}<small>{ddmmyyyy(b.bill_date)}</small></td><td className="mono">{(b.trips ?? []).join(', ')}</td>
        <td className="num">{amt(b.amount)}</td><td className="num">{amt(b.expected)}{b.difference ? <small className={b.difference > 0 ? 'neg-t' : ''}>{b.difference > 0 ? '+' : ''}{amt(b.difference)}</small> : null}</td><td className="num">{b.claims ? amt(b.claims) : ''}</td><td className="num">{amt(b.payable)}</td>
        <td><Pill s={b.status} />{b.booked_as ? <small>{b.booked_as}</small> : <small>not booked yet</small>}</td></tr>)
        : <tr><td colSpan={8} className="empty">{list ? 'No freight bills checked yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">Check a Freight Bill</h2><div className="fg">
        <label className="fld"><span>Transporter</span><select className="in" autoFocus value={f.transporter_id} onChange={e => setF({ ...f, transporter_id: e.target.value, dispatch_ids: [] })}>{(ts ?? []).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <label className="fld"><span>Bill No.</span><input className="in" value={f.bill_no} onChange={e => setF({ ...f, bill_no: e.target.value })} /></label>
        <label className="fld"><span>Bill Date</span><DateInput className="in" value={f.bill_date} onChange={e => setF({ ...f, bill_date: e.target.value })} /></label>
        <label className="fld"><span>Amount ₹ (Before GST)</span><input className="in" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></label></div>
        <h2 data-sn="2">Trips on the Bill</h2><div className="fg">{open.length ? open.map(t => <label key={t.id} className="chkl"><input type="checkbox" checked={f.dispatch_ids.includes(t.id)} onChange={e => setF({ ...f, dispatch_ids: e.target.checked ? [...f.dispatch_ids, t.id] : f.dispatch_ids.filter((x: string) => x !== t.id) })} />
          <span>{t.number} {ddmmyyyy(t.date)} {t.route} (₹{amt(t.freight_expected ?? 0)})</span></label>) : <p className="note">No unbilled trips with this transporter.</p>}</div>
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/logistics/freight-bills', f), r => `Checked: ${r.difference ? `₹${amt(Math.abs(r.difference))} ${r.difference > 0 ? 'over' : 'under'} the rates` : 'matches the rates'}; pay ₹${amt(r.payable)}`)}>Check</button></div></div></div>}
      {sel && <div className="col view"><div className="cd"><h2 data-sn="3">{sel.transporter} · {sel.bill_no}</h2>
        <p className="note">Bill ₹{amt(sel.amount)} for {(sel.trips ?? []).join(', ')}; as per rates ₹{amt(sel.expected)} ({sel.difference >= 0 ? '+' : ''}{amt(sel.difference)}); shortage claims ₹{amt(sel.claims)}; payable ₹{amt(sel.payable)}.{sel.booked_as ? ` Booked as ${sel.booked_as}.` : ' Not booked in accounts yet.'}</p>
        {sel.note && <p className="note" style={{ whiteSpace: 'pre-wrap' }}>{sel.note}{sel.decided_by ? ` (${sel.decided_by})` : ''}</p>}
        {sel.status !== 'approved' && <div className="fg"><label className="fld wide"><span>Note</span><input className="in" autoFocus value={note} onChange={e => setNote(e.target.value)} /></label></div>}
        <Err msg={msg} />
        <div className="foot">{sel.status === 'checked' && <button className="btn" onClick={() => run(() => send('POST', `/api/logistics/freight-bills/${sel.id}/dispute`, { note }), () => 'Bill disputed')}>Dispute</button>}<span className="r"></span>
          <button className="btn" onClick={() => setSel(null)}>Close</button>{sel.status !== 'approved' && <button className="btn p" onClick={() => run(() => send('POST', `/api/logistics/freight-bills/${sel.id}/approve`, { note }), () => 'Bill approved')}>Approve</button>}</div></div></div>}</div>
  </>;
}
