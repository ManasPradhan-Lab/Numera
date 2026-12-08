// FLT-01..10 Fleet: FDB1 dashboard, FVH1 vehicles, FDV1 drivers, FRN1 documents and renewals, FCH1 challans and accidents, FTR1 trip sheets,
// FTL1 tolls and driver accounts, FFU1 fuel log, FMI1 mileage checks, FSV1 service plans and due, FJC1 job cards and defects, FTY1 tyres,
// FCS1 cost per km, FPB1 post to books. One screen key 'fleet'; each menu code is a tab.
import { useMemo, useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TITLES: Record<string, [string, string]> = {
  FDB1: ['Overview', 'Fleet Dashboard'], FVH1: ['Vehicles', 'Vehicles'], FDV1: ['Vehicles', 'Drivers'], FRN1: ['Renewals', 'Vehicle Papers'], FCH1: ['Renewals', 'Challans and Accidents'],
  FTR1: ['Trips and Fuel', 'Trip Sheets'], FTL1: ['Trips and Fuel', 'Tolls and Advances'], FFU1: ['Trips and Fuel', 'Fuel Log'], FMI1: ['Trips and Fuel', 'Mileage Checks'],
  FSV1: ['Service and Tyres', 'Service Plans and Due'], FJC1: ['Service and Tyres', 'Job Cards and Defects'], FTY1: ['Service and Tyres', 'Tyres'], FCS1: ['Costs', 'Cost per Km'], FPB1: ['Costs', 'Post to Books'] };
const KIND: Record<string, string> = { truck: 'Truck', lcv: 'Light Goods (LCV)', van: 'Van', car: 'Car', two_wheeler: 'Two-wheeler', bus: 'Bus', tractor: 'Tractor', forklift: 'Forklift', other: 'Other' };
const FUEL: Record<string, string> = { diesel: 'Diesel', petrol: 'Petrol', cng: 'CNG', electric: 'Electric', lpg: 'LPG', hybrid: 'Hybrid' };
const DOCK: Record<string, string> = { rc: 'Registration (RC)', insurance: 'Insurance', puc: 'PUC', fitness: 'Fitness', permit: 'State Permit', national_permit: 'National Permit', road_tax: 'Road Tax', fastag: 'FASTag', goods_permit: 'Goods Carriage Permit', licence: 'Driving Licence', medical: 'Medical Fitness', other: 'Other' };
const HEADS: Record<string, string> = { toll: 'Toll', parking: 'Parking', loading: 'Loading / Unloading', driver_allowance: 'Driver Allowance (Bhatta)', police_rto: 'Police / RTO', repair: 'Road Repair', food: 'Food and Stay', other: 'Other' };
const PAY: Record<string, string> = { cash: 'Cash', card: 'Fuel Card', credit: 'Pump Credit', fastag: 'FASTag', company_pump: 'Own Pump', driver: 'Paid by Driver' };
const STATE: Record<string, [string, string]> = { active: ['Active', 'ok'], in_shop: ['In Workshop', 'warn'], idle: ['Idle', 'mute'], sold: ['Sold', 'mute'], valid: ['Valid', 'ok'], due: ['Due', 'warn'], expired: ['Expired', 'bad'],
  renewed: ['Renewed', 'mute'], no_expiry: ['No Expiry', 'mute'], open: ['Open', 'warn'], closed: ['Closed', 'ok'], cancelled: ['Cancelled', 'mute'], unpaid: ['Unpaid', 'bad'], paid: ['Paid', 'ok'], contested: ['Contested', 'warn'],
  waived: ['Waived', 'mute'], claimed: ['Claimed', 'warn'], approved: ['Approved', 'warn'], settled: ['Settled', 'ok'], rejected: ['Rejected', 'bad'], overdue: ['Overdue', 'bad'], ok: ['OK', 'ok'], job: ['On Job Card', 'warn'],
  fixed: ['Fixed', 'ok'], dismissed: ['Dismissed', 'mute'], stock: ['In Stock', 'mute'], fitted: ['Fitted', 'ok'], retread: ['Retreaded', 'warn'], scrapped: ['Scrapped', 'mute'], low: ['Low', 'mute'], high: ['High', 'warn'], unsafe: ['Unsafe', 'bad'] };
const today = () => new Date().toLocaleDateString('en-CA');
const ago = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('en-CA'); };
const km = (n: number | null | undefined) => n == null ? '' : `${n.toLocaleString('en-IN', { maximumFractionDigits: 1 })} km`;
const rs = (n: number | null | undefined) => n == null ? '' : '₹' + Math.round(n).toLocaleString('en-IN');
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ s }: { s: string }) => { const [n, k] = STATE[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const b64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error('The file could not be read')); r.readAsDataURL(f); });
const Opt = ({ list, none }: { list?: { id: string; name?: string; reg?: string; code?: string }[]; none?: string }) => <>{none != null && <option value="">{none}</option>}{(list ?? []).map(x => <option key={x.id} value={x.id}>{x.reg ?? (x.code ? `${x.code} ${x.name}` : x.name)}</option>)}</>;
/** Comma or tab separated text pasted from a bank, pump or FASTag statement, with a header row. */
function parseCsv(text: string) {
  const rows: string[][] = []; let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) { const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true; else if (ch === ',' || ch === '\t') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const all = rows.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean)); if (all.length < 2) return [];
  const head = all[0].map(h => h.toLowerCase());
  return all.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
const pick = (r: Record<string, string>, re: RegExp) => { const k = Object.keys(r).find(x => re.test(x)); return k ? r[k] : ''; };
const iso = (s: string) => { let m; s = s.trim(); if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) return `${m[1]}-${m[2]}-${m[3]}`; if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(s))) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; return ''; };
const num = (s: string) => { const n = parseFloat((s || '').replace(/[,₹\s]/g, '')); return Number.isFinite(n) ? n : 0; };

export function FleetScreens(c: Ctx) {
  const t = c.tab && TITLES[c.tab] ? c.tab : 'FDB1';
  return <div><div className="path">Fleet › {TITLES[t][0]} › <b>{TITLES[t][1]}</b></div>
    {t === 'FDB1' && <Dashboard {...c} />}{t === 'FVH1' && <Vehicles {...c} />}{t === 'FDV1' && <Drivers {...c} />}{t === 'FRN1' && <Renewals {...c} />}{t === 'FCH1' && <Challans {...c} />}{t === 'FTR1' && <Trips {...c} />}{t === 'FTL1' && <Tolls {...c} />}{t === 'FFU1' && <Fuel {...c} />}{t === 'FMI1' && <Mileage {...c} />}{t === 'FSV1' && <Service {...c} />}{t === 'FJC1' && <Jobs {...c} />}{t === 'FTY1' && <Tyres {...c} />}{t === 'FCS1' && <Costs {...c} />}{t === 'FPB1' && <Post {...c} />}</div>;
}
const mon = (m: string) => { const [y, mm] = m.split('-').map(Number); return new Date(Date.UTC(y, mm - 1, 1)).toLocaleDateString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' }); };
const Head = ({ title, text, children }: { title: string; text: string; children?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div><div className="tools rp-bar">{children}</div></div>;
const useLists = () => useLoad<any>('/api/fleet/lists').data;

// ---------- FDB1 ----------
function Dashboard({ go }: Ctx) {
  const { data: d } = useLoad<any>('/api/fleet/dashboard'); const { data: tr } = useLoad<any[]>('/api/fleet/costs/trend');
  if (!d) return <p className="empty">Loading…</p>;
  const tiles: [string, any, string, string?][] = [['Vehicles in Use', `${d.vehicles.active} of ${d.vehicles.total}`, 'FVH1'], ['In Workshop', d.vehicles.in_shop, 'FJC1'], ['Documents Expired', d.renewals.expired, 'FRN1', d.renewals.expired ? 'neg-t' : ''],
    ['To Renew in 30 Days', d.renewals.due, 'FRN1'], ['Service Overdue', d.service.overdue, 'FSV1', d.service.overdue ? 'neg-t' : ''], ['Service Due Soon', d.service.due, 'FSV1'], ['Open Job Cards', d.jobs_open, 'FJC1'],
    ['Unsafe Reports', d.defects.unsafe, 'FJC1', d.defects.unsafe ? 'neg-t' : ''], ['Fuel Fills to Check (30 Days)', d.fuel.flagged, 'FMI1'], ['Unpaid Challans', `${d.challans.unpaid}${d.challans.amount ? ' · ' + rs(d.challans.amount) : ''}`, 'FCH1'],
    ['Claims Pending', `${d.claims.open}${d.claims.pending ? ' · ' + rs(d.claims.pending) : ''}`, 'FCH1'], ['Trips Open', `${d.trips.open}${d.trips.long ? ` (${d.trips.long} over 3 days)` : ''}`, 'FTR1'],
    ['Idle 7+ Days', d.idle, 'FCS1'], ['Drivers Owe (Net)', rs(d.driver_balance), 'FTL1'], ['Not Yet in Books', d.unposted, 'FPB1']];
  return <>
    <Head title="Fleet Dashboard" text="What needs attention across vehicles and drivers today, and this month's running cost." />
    <section className="kp">{tiles.map(([l, v, code, cls]) => <div key={l} className="click" tabIndex={0} role="button" onClick={() => go(code)} onKeyDown={e => e.key === 'Enter' && go(code)}><small>{l}</small><b className={cls}>{v}</b></div>)}</section>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">This Month by Head</h2><div className="tw"><table className="rp"><tbody>
      {Object.entries(d.heads).map(([k, n]) => <tr key={k}><td>{n as string}</td><td className="num">{amt(d.month.heads[k])}</td></tr>)}
      <tr className="tot"><td>Total · {km(d.month.km)}</td><td className="num">{amt(d.month.total)}{d.month.per_km != null ? <small>₹{d.month.per_km} per km</small> : null}</td></tr></tbody></table></div>
      <p className="note">Average use of vehicles this month: {d.month.utilisation}% of days.</p></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="2">Highest Cost per Km (Month)</h2><div className="tw"><table className="rp"><thead><tr><th>Vehicle</th><th className="num">Km</th><th className="num">Cost</th><th className="num">Per Km</th></tr></thead>
        <tbody>{d.top.length ? d.top.map((r: any) => <tr key={r.vehicle_id}><td className="mono">{r.reg}</td><td className="num">{km(r.km)}</td><td className="num">{amt(r.total)}</td><td className="num">{r.per_km}</td></tr>) : <tr><td colSpan={4} className="empty">No running this month yet.</td></tr>}</tbody></table></div></div>
        <div className="cd"><h2 data-sn="3">Last Six Months</h2><div className="tw"><table className="rp"><thead><tr><th>Month</th><th className="num">Km</th><th className="num">Cost</th><th className="num">Per Km</th></tr></thead>
          <tbody>{(tr ?? []).map(m => <tr key={m.month}><td>{mon(m.month)}</td><td className="num">{km(m.km)}</td><td className="num">{amt(m.total)}</td><td className="num">{m.per_km ?? ''}</td></tr>)}</tbody></table></div></div></div></div>
  </>;
}

// ---------- FVH1 ----------
const blankV = () => ({ reg_no: '', kind: 'truck', make: '', model: '', year: '', fuel: 'diesel', seats: '', tank_litres: '', expected_kmpl: '', capacity_kg: '', ownership: 'owned', owner_name: '', chassis_no: '', engine_no: '',
  branch_id: '', cost_centre_id: '', asset_id: '', borrowing_id: '', van_godown_id: '', status: 'active', odometer: '', note: '', driver_id: '' });
function Vehicles({ toast }: Ctx) {
  const { data: vs, reload } = useLoad<any[]>('/api/fleet/vehicles'); const L = useLists(); const [f, setF] = useState<any>(null); const [sel, setSel] = useState<string | null>(null); const [msg, setMsg] = useState('');
  const { data: one, reload: r1 } = useLoad<any>(sel ? '/api/fleet/vehicles/' + sel : null); const [x, setX] = useState<any>({ reading: '', date: today(), driver_id: '', reset: false });
  const run = async (fn: () => Promise<any>, m: string, close = true) => { setMsg(''); try { await fn(); toast(m); if (close) setF(null); reload(); r1(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => vs && csv('Vehicles', [['Registration', 'Kind', 'Make', 'Model', 'Fuel', 'Ownership', 'Driver', 'Odometer', 'Status', 'Documents Due'], ...vs.map(v => [v.reg, KIND[v.kind], v.make, v.model, FUEL[v.fuel], v.ownership, v.driver ?? '', v.odometer, v.status, v.docs_due])]);
  const edit = (v: any) => { setMsg(''); setSel(null); setF({ ...blankV(), ...Object.fromEntries(Object.entries(v).map(([k, y]) => [k, y ?? ''])), reg_no: v.reg }); };
  return <>
    <Head title="Vehicles" text="Every vehicle with its make, fuel, expected mileage, ownership and links to its cost centre, fixed asset, vehicle loan and van godown. Click a row for odometer and driver history.">
      <button className="btn" onClick={exp} disabled={!vs}>Export</button><button className="btn p" onClick={() => { setMsg(''); setSel(null); setF(blankV()); }}>New Vehicle</button></Head>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Fleet</h2><div className="tw"><table className="rp"><thead><tr><th>Vehicle</th><th>Kind</th><th>Driver</th><th className="num">Odometer</th><th className="num">Km This Month</th><th>Attention</th><th>Status</th></tr></thead>
      <tbody>{vs?.length ? vs.map(v => <tr key={v.id} className="click" onClick={() => { setF(null); setMsg(''); setSel(v.id); setX({ reading: '', date: today(), driver_id: v.driver_id ?? '', reset: false }); }}>
        <td className="mono">{v.reg}<small>{[v.make, v.model].filter(Boolean).join(' ')}</small></td><td>{KIND[v.kind]}<small>{FUEL[v.fuel]}{v.ownership !== 'owned' ? `, ${v.ownership}` : ''}</small></td><td>{v.driver ?? ''}</td>
        <td className="num">{km(v.odometer)}<small>{ddmmyyyy(v.odometer_on)}</small></td><td className="num">{km(v.km_month)}</td>
        <td>{v.docs_expired ? <span className="pill bad">{v.docs_expired} expired</span> : null}{v.docs_due - v.docs_expired > 0 ? <span className="pill warn">{v.docs_due - v.docs_expired} due</span> : null}{v.open_defects ? <span className="pill warn">{v.open_defects} defects</span> : null}</td><td><Pill s={v.status} /></td></tr>)
        : <tr><td colSpan={7} className="empty">{vs ? 'No vehicles yet. Add the first one.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? f.reg_no : 'New Vehicle'}</h2><div className="fg">
        <label className="fld"><span>Registration No.</span><input className="in mono" autoFocus value={f.reg_no} placeholder="MH 15 AB 1234" onChange={e => setF({ ...f, reg_no: e.target.value })} /></label>
        <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>{Object.entries(KIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Make</span><input className="in" value={f.make} onChange={e => setF({ ...f, make: e.target.value })} /></label>
        <label className="fld"><span>Model</span><input className="in" value={f.model} onChange={e => setF({ ...f, model: e.target.value })} /></label>
        <label className="fld"><span>Year</span><input className="in" value={f.year} onChange={e => setF({ ...f, year: e.target.value })} /></label>
        <label className="fld"><span>Fuel</span><select className="in" value={f.fuel} onChange={e => setF({ ...f, fuel: e.target.value })}>{Object.entries(FUEL).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Seats (with Driver)</span><input className="in" value={f.seats} onChange={e => setF({ ...f, seats: e.target.value })} /></label>
        <label className="fld"><span>Tank (Litres)</span><input className="in" value={f.tank_litres} onChange={e => setF({ ...f, tank_litres: e.target.value })} /></label>
        <label className="fld"><span>Expected Km per Litre</span><input className="in" value={f.expected_kmpl} onChange={e => setF({ ...f, expected_kmpl: e.target.value })} /></label>
        <label className="fld"><span>Capacity (Kg)</span><input className="in" value={f.capacity_kg} onChange={e => setF({ ...f, capacity_kg: e.target.value })} /></label>
        <label className="fld"><span>Ownership</span><select className="in" value={f.ownership} onChange={e => setF({ ...f, ownership: e.target.value })}><option value="owned">Owned</option><option value="leased">Leased</option><option value="hired">Hired</option></select></label>
        {f.ownership !== 'owned' && <label className="fld"><span>{f.ownership === 'leased' ? 'Lessor' : 'Owner'}</span><input className="in" value={f.owner_name} onChange={e => setF({ ...f, owner_name: e.target.value })} /></label>}
        <label className="fld"><span>Chassis No.</span><input className="in mono" value={f.chassis_no} onChange={e => setF({ ...f, chassis_no: e.target.value })} /></label>
        <label className="fld"><span>Engine No.</span><input className="in mono" value={f.engine_no} onChange={e => setF({ ...f, engine_no: e.target.value })} /></label>
        <label className="fld"><span>Branch</span><select className="in" value={f.branch_id} onChange={e => setF({ ...f, branch_id: e.target.value })}><Opt list={L?.branches} none="—" /></select></label>
        <label className="fld"><span>Fixed Asset</span><select className="in" value={f.asset_id} onChange={e => setF({ ...f, asset_id: e.target.value })}><Opt list={L?.assets} none="—" /></select></label>
        <label className="fld"><span>Vehicle Loan</span><select className="in" value={f.borrowing_id} onChange={e => setF({ ...f, borrowing_id: e.target.value })}><Opt list={L?.loans} none="—" /></select></label>
        <label className="fld"><span>Van Godown (Van Sales)</span><select className="in" value={f.van_godown_id} onChange={e => setF({ ...f, van_godown_id: e.target.value })}><Opt list={L?.godowns} none="—" /></select></label>
        {!f.id && <label className="fld"><span>Odometer Now</span><input className="in" value={f.odometer} onChange={e => setF({ ...f, odometer: e.target.value })} /></label>}
        {!f.id && <label className="fld"><span>Driver</span><select className="in" value={f.driver_id} onChange={e => setF({ ...f, driver_id: e.target.value })}><Opt list={L?.drivers} none="—" /></select></label>}
        {f.id && <label className="fld"><span>Status</span><select className="in" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}>{['active', 'in_shop', 'idle', 'sold'].map(s => <option key={s} value={s}>{STATE[s][0]}</option>)}</select></label>}
        <label className="fld wide"><span>Note</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></div>
        <p className="note">A cost centre named after the registration number is made for the vehicle, so its costs show in the Cost Centre Report.{['car', 'two_wheeler'].includes(f.kind) || (f.kind === 'bus' && +f.seats <= 13 && f.seats) ? ' GST on this vehicle\'s repairs and insurance is not input credit (CGST s.17(5)).' : ''}</p>
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => f.id ? send('PUT', '/api/fleet/vehicles/' + f.id, f) : send('POST', '/api/fleet/vehicles', f), 'Vehicle saved')}>Save</button></div></div></div>}
      {sel && one && <div className="col view"><div className="cd"><h2 data-sn="3">{one.reg} · {KIND[one.kind]}</h2>
        <p className="note">{[one.make, one.model, one.year].filter(Boolean).join(' ')}; odometer {km(one.odometer)}; driver {one.driver ?? 'none'}{one.cost_centre ? `; cost centre ${one.cost_centre}` : ''}{one.asset_code ? `; asset ${one.asset_code}` : ''}{one.loan ? `; loan ${one.loan}` : ''}</p>
        <div className="fg"><label className="fld"><span>Reading</span><input className="in" autoFocus value={x.reading} onChange={e => setX({ ...x, reading: e.target.value })} /></label>
          <label className="fld"><span>Date</span><DateInput className="in" value={x.date} onChange={e => setX({ ...x, date: e.target.value })} /></label>
          <label className="chkl"><input type="checkbox" checked={x.reset} onChange={e => setX({ ...x, reset: e.target.checked })} /><span>Meter changed</span></label>
          <label className="fld"><span>Give to Driver</span><select className="in" value={x.driver_id} onChange={e => setX({ ...x, driver_id: e.target.value })}><Opt list={L?.drivers} none="No driver" /></select></label></div>
        <Err msg={msg} />
        <div className="tw"><table className="rp"><thead><tr><th>Date</th><th className="num">Reading</th><th>From</th></tr></thead><tbody>{one.readings.slice(0, 10).map((r: any, i: number) => <tr key={i}><td>{ddmmyyyy(r.date)}</td><td className="num">{km(r.reading)}</td><td>{r.source}</td></tr>)}</tbody></table></div>
        <div className="tw"><table className="rp"><thead><tr><th>Driver</th><th>From</th><th>To</th></tr></thead><tbody>{one.assignments.map((a: any) => <tr key={a.id}><td>{a.driver ?? '—'}</td><td>{ddmmyyyy(a.from_date)}</td><td>{ddmmyyyy(a.to_date) || 'now'}</td></tr>)}</tbody></table></div>
        <div className="foot"><button className="btn" onClick={() => edit(one)}>Edit</button><button className="btn" onClick={() => run(() => send('POST', `/api/fleet/vehicles/${one.id}/assign`, { driver_id: x.driver_id || null, from_date: x.date }), 'Driver changed', false)} disabled={(x.driver_id || null) === (one.driver_id || null)}>Change Driver</button>
          <span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', `/api/fleet/vehicles/${one.id}/odometer`, x), 'Reading saved', false)} disabled={!x.reading}>Save Reading</button></div></div></div>}</div>
  </>;
}

// ---------- FDV1 ----------
function Drivers({ toast, go }: Ctx) {
  const { data: ds, reload } = useLoad<any[]>('/api/fleet/drivers'); const L = useLists(); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { await (f.id ? send('PUT', '/api/fleet/drivers/' + f.id, f) : send('POST', '/api/fleet/drivers', f)); toast('Driver saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const blank = { name: '', employee_id: '', login: '', phone: '', licence_no: '', licence_class: '', licence_expiry: '', hazardous: false, badge_no: '', medical_expiry: '', joined_on: '', active: true, note: '' };
  return <>
    <Head title="Drivers" text="Drivers with licence and medical validity, the login that opens the Drive tab on their phone, and a score from the last 12 months: challans −5, accidents −15, fuel fills flagged −3.">
      <button className="btn" onClick={() => go('FTL1')}>Driver Accounts</button><button className="btn p" onClick={() => { setMsg(''); setF(blank); }}>New Driver</button></Head>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Drivers</h2><div className="tw"><table className="rp"><thead><tr><th>Driver</th><th>Vehicle</th><th>Licence</th><th>Medical</th><th className="num">Trips / Km (12 m)</th><th className="num">Challans / Accidents</th><th className="num">Score</th><th className="num">Owes</th></tr></thead>
      <tbody>{ds?.length ? ds.map(d => <tr key={d.id} className="click" onClick={() => { setMsg(''); setF({ ...blank, ...Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v ?? ''])), login: d.login ?? '' }); }}>
        <td>{d.name}{!d.active ? <small>not active</small> : d.phone ? <small>{d.phone}</small> : null}</td><td className="mono">{d.vehicle ?? ''}</td>
        <td>{d.licence_no ? <span className="mono">{d.licence_no}</span> : ''}<small>{d.licence_expiry ? ddmmyyyy(d.licence_expiry) : 'no date'} {d.licence.status !== 'valid' && d.licence.status !== 'no_expiry' ? <Pill s={d.licence.status} /> : null}</small></td>
        <td>{ddmmyyyy(d.medical_expiry)}{d.medical.status === 'due' || d.medical.status === 'expired' ? <Pill s={d.medical.status} /> : null}</td>
        <td className="num">{d.trips} / {km(d.km)}</td><td className="num">{d.challans} / {d.incidents}</td><td className="num">{d.score}</td><td className="num">{amt(d.balance)}</td></tr>)
        : <tr><td colSpan={8} className="empty">{ds ? 'No drivers yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? f.name : 'New Driver'}</h2><div className="fg">
        <label className="fld wide"><span>Name</span><input className="in" autoFocus value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>Employee</span><select className="in" value={f.employee_id} onChange={e => setF({ ...f, employee_id: e.target.value })}><Opt list={L?.employees} none="—" /></select></label>
        <label className="fld"><span>Phone Login (Email)</span><input className="in" value={f.login} onChange={e => setF({ ...f, login: e.target.value })} /></label>
        <label className="fld"><span>Phone</span><input className="in" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></label>
        <label className="fld"><span>Licence No.</span><input className="in mono" value={f.licence_no} onChange={e => setF({ ...f, licence_no: e.target.value })} /></label>
        <label className="fld"><span>Licence Class</span><input className="in" value={f.licence_class} placeholder="LMV, HMV, HGMV" onChange={e => setF({ ...f, licence_class: e.target.value })} /></label>
        <label className="fld"><span>Licence Valid To</span><DateInput className="in" value={f.licence_expiry} onChange={e => setF({ ...f, licence_expiry: e.target.value })} /></label>
        <label className="fld"><span>Badge No.</span><input className="in" value={f.badge_no} onChange={e => setF({ ...f, badge_no: e.target.value })} /></label>
        <label className="fld"><span>Medical Valid To</span><DateInput className="in" value={f.medical_expiry} onChange={e => setF({ ...f, medical_expiry: e.target.value })} /></label>
        <label className="fld"><span>Joined On</span><DateInput className="in" value={f.joined_on} onChange={e => setF({ ...f, joined_on: e.target.value })} /></label>
        <label className="chkl"><input type="checkbox" checked={f.hazardous} onChange={e => setF({ ...f, hazardous: e.target.checked })} /><span>Hazardous goods endorsement</span></label>
        <label className="chkl"><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} /><span>Active</span></label></div>
        <p className="note">Linking the employee is enough when the employee already has a login: the driver then sees Drive on the phone app.</p>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- FRN1 ----------
function Renewals({ toast }: Ctx) {
  const [days, setDays] = useState('30'); const { data: due, reload } = useLoad<any[]>('/api/fleet/renewals?days=' + days); const L = useLists();
  const [vid, setVid] = useState(''); const { data: docs, reload: rd } = useLoad<any[]>(vid ? `/api/fleet/documents?vehicle_id=${vid}&all=1` : null);
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const start = (x: any) => { setMsg(''); setF({ vehicle_id: x?.vehicle_id ?? vid ?? '', driver_id: x?.vehicle_id ? '' : x?.driver_id ?? '', kind: x?.kind ?? 'insurance', number: '', issuer: '', valid_from: x?.valid_to ?? today(), valid_to: '', cost: '', paid_by_ledger_id: '', renews_id: x?.id ?? '', file: null, file_name: '', note: '', who: x?.driver_id && !x?.vehicle_id ? 'driver' : 'vehicle' }); };
  const save = async () => { setMsg(''); try { await send('POST', '/api/fleet/documents', { ...f, vehicle_id: f.who === 'vehicle' ? f.vehicle_id : null, driver_id: f.who === 'driver' ? f.driver_id : null, renews_id: f.renews_id || null }); toast('Document saved'); setF(null); reload(); rd(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => due && csv('Fleet Renewals', [['Vehicle', 'Driver', 'Document', 'Number', 'Valid To', 'Days Left', 'Status'], ...due.map(x => [x.reg ?? '', x.driver ?? '', x.kind_name, x.number ?? '', x.valid_to, x.days, x.status])]);
  return <>
    <Head title="Vehicle Papers and Renewals" text="RC, insurance, PUC, fitness, permits, road tax and FASTag of each vehicle, and drivers' licences and medicals. Reminders step at 30, 15 and 7 days; renewing keeps the old one in history.">
      <label className="fld"><span>Within</span><select className="in" value={days} onChange={e => setDays(e.target.value)}>{['7', '15', '30', '60', '90'].map(d => <option key={d} value={d}>{d} days</option>)}</select></label>
      <button className="btn" onClick={exp} disabled={!due}>Export</button><button className="btn p" onClick={() => start(null)}>Add Document</button></Head>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">To Renew</h2><div className="tw"><table className="rp"><thead><tr><th>Vehicle / Driver</th><th>Document</th><th>Valid To</th><th className="num">Days</th><th>Reminder</th><th></th></tr></thead>
      <tbody>{due?.length ? due.map((x, i) => <tr key={x.id ?? i}><td className="mono">{x.reg ?? x.driver}</td><td>{x.kind_name}<small>{x.number ?? ''}</small></td><td>{ddmmyyyy(x.valid_to)}</td><td className="num">{x.days}</td><td><Pill s={x.status} /> {x.step && x.step !== 'expired' ? x.step + ' step' : ''}</td>
        <td><button className="btn" onClick={() => start(x)}>Renew</button></td></tr>) : <tr><td colSpan={6} className="empty">{due ? 'Nothing to renew in this window.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Documents of a Vehicle</h2><div className="fg"><label className="fld"><span>Vehicle</span><select className="in" value={vid} onChange={e => setVid(e.target.value)}><Opt list={L?.vehicles} none="Choose…" /></select></label></div>
        {vid && <div className="tw"><table className="rp"><thead><tr><th>Document</th><th>Number</th><th>Valid</th><th className="num">Cost</th><th>Status</th><th>File</th></tr></thead>
          <tbody>{docs?.length ? docs.map(x => <tr key={x.id}><td>{x.kind_name}</td><td className="mono">{x.number ?? ''}</td><td>{ddmmyyyy(x.valid_from)} to {ddmmyyyy(x.valid_to) || '—'}</td><td className="num">{amt(x.cost)}{x.voucher ? <small>{x.voucher}</small> : null}</td><td><Pill s={x.status} /></td>
            <td>{x.has_file ? <a href={`/api/fleet/documents/${x.id}/file`} target="_blank" rel="noreferrer">Open</a> : ''}</td></tr>) : <tr><td colSpan={6} className="empty">{docs ? 'No documents yet.' : 'Loading…'}</td></tr>}</tbody></table></div>}</div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="3">{f.renews_id ? 'Renew ' + DOCK[f.kind] : 'Add Document'}</h2><div className="fg">
        {!f.renews_id && <label className="fld"><span>For</span><select className="in" autoFocus value={f.who} onChange={e => setF({ ...f, who: e.target.value, kind: e.target.value === 'driver' ? 'licence' : 'insurance' })}><option value="vehicle">Vehicle</option><option value="driver">Driver</option></select></label>}
        {f.who === 'vehicle' ? <label className="fld"><span>Vehicle</span><select className="in" value={f.vehicle_id} disabled={!!f.renews_id} onChange={e => setF({ ...f, vehicle_id: e.target.value })}><Opt list={L?.vehicles} none="Choose…" /></select></label>
          : <label className="fld"><span>Driver</span><select className="in" value={f.driver_id} disabled={!!f.renews_id} onChange={e => setF({ ...f, driver_id: e.target.value })}><Opt list={L?.drivers} none="Choose…" /></select></label>}
        <label className="fld"><span>Document</span><select className="in" value={f.kind} disabled={!!f.renews_id} onChange={e => setF({ ...f, kind: e.target.value })}>{Object.entries(DOCK).filter(([k]) => f.who === 'driver' ? ['licence', 'medical', 'other'].includes(k) : !['licence', 'medical'].includes(k)).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Number</span><input className="in mono" autoFocus={!!f.renews_id} value={f.number} onChange={e => setF({ ...f, number: e.target.value })} /></label>
        <label className="fld"><span>Issued By</span><input className="in" value={f.issuer} placeholder="Insurer, RTO" onChange={e => setF({ ...f, issuer: e.target.value })} /></label>
        <label className="fld"><span>Valid From</span><DateInput className="in" value={f.valid_from} onChange={e => setF({ ...f, valid_from: e.target.value })} /></label>
        <label className="fld"><span>Valid To</span><DateInput className="in" value={f.valid_to} onChange={e => setF({ ...f, valid_to: e.target.value })} /></label>
        <label className="fld"><span>Cost ₹</span><input className="in" value={f.cost} onChange={e => setF({ ...f, cost: e.target.value })} /></label>
        <label className="fld"><span>Paid Through</span><select className="in" value={f.paid_by_ledger_id} onChange={e => setF({ ...f, paid_by_ledger_id: e.target.value })}><option value="">Choose when posting</option>{[...(L?.money ?? []), ...(L?.suppliers ?? [])].map((l: any) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label className="fld wide"><span>File (Photo or PDF, up to 3 MB)</span><input className="in" type="file" accept="image/*,application/pdf" onChange={async e => { const x = e.target.files?.[0]; if (x) setF({ ...f, file: await b64(x), file_name: x.name }); }} /></label></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- FCH1 ----------
function Challans({ toast }: Ctx) {
  const [t, setT] = useState<'c' | 'a'>('c'); const L = useLists();
  const { data: cs, reload } = useLoad<any[]>('/api/fleet/challans'); const { data: is, reload: ri } = useLoad<any[]>('/api/fleet/incidents');
  const [f, setF] = useState<any>(null); const [p, setP] = useState<any>(null); const [a, setA] = useState<any>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { await fn(); toast(m); setF(null); setP(null); setA(null); reload(); ri(); } catch (e: any) { setMsg(e.message); } };
  const blankA = { vehicle_id: '', driver_id: '', date: today(), kind: 'accident', place: '', description: '', third_party: false, fir_no: '', insurer: '', claim_no: '', surveyor: '', estimate: '', claimed: '', approved: '', received: '', received_on: '', status: 'open' };
  return <>
    <Head title="Challans and Accidents" text="Traffic challans with the driver who had the vehicle that day, paid or contested, and recovered from the driver if you choose. Accidents, theft and damage with the insurance claim from intimation to money received.">
      {t === 'c' ? <button className="btn p" onClick={() => { setMsg(''); setA(null); setF({ vehicle_id: '', driver_id: '', challan_no: '', date: today(), place: '', offence: '', amount: '', recover: false }); }}>New Challan</button>
        : <button className="btn p" onClick={() => { setMsg(''); setF(null); setA(blankA); }}>New Incident</button>}</Head>
    <div className="cd"><div className="tabs"><button data-sn="T1" className={t === 'c' ? 'on' : ''} onClick={() => setT('c')}>Traffic Challans</button><button data-sn="T2" className={t === 'a' ? 'on' : ''} onClick={() => setT('a')}>Accidents and Claims</button></div></div>
    <div className="ent"><div className="col view">
      {t === 'c' ? <div className="cd"><h2 data-sn="1">Challans</h2><div className="tw"><table className="rp"><thead><tr><th>Challan</th><th>Vehicle</th><th>Driver</th><th>Offence</th><th className="num">Fine</th><th>Status</th></tr></thead>
        <tbody>{cs?.length ? cs.map(x => <tr key={x.id} className="click" onClick={() => { setMsg(''); setP({ ...x, status: x.status === 'unpaid' ? 'paid' : x.status, paid_on: today(), paid_by_ledger_id: x.paid_by_ledger_id ?? '' }); }}><td className="mono">{x.challan_no}<small>{ddmmyyyy(x.date)}</small></td><td className="mono">{x.reg}</td><td>{x.driver ?? ''}</td><td>{x.offence}<small>{x.place ?? ''}</small></td>
          <td className="num">{amt(x.amount)}{x.recover ? <small>{x.recovered ? 'recovered' : 'to recover'}</small> : null}</td><td><Pill s={x.status} /></td></tr>) : <tr><td colSpan={6} className="empty">{cs ? 'No challans.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
        : <div className="cd"><h2 data-sn="2">Incidents</h2><div className="tw"><table className="rp"><thead><tr><th>No.</th><th>Vehicle</th><th>What</th><th className="num">Repair / Estimate</th><th className="num">Received</th><th className="num">Not Covered</th><th>Status</th></tr></thead>
          <tbody>{is?.length ? is.map(x => <tr key={x.id} className="click" onClick={() => { setMsg(''); setA({ ...blankA, ...Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v ?? ''])) }); }}><td className="mono">{x.number}<small>{ddmmyyyy(x.date)}</small></td><td className="mono">{x.reg}<small>{x.driver ?? ''}</small></td>
            <td>{x.kind}<small>{x.description}</small></td><td className="num">{amt(x.repair_cost || x.estimate)}</td><td className="num">{amt(x.received)}</td><td className="num">{amt(x.gap)}</td><td><Pill s={x.status} /></td></tr>) : <tr><td colSpan={7} className="empty">{is ? 'No incidents.' : 'Loading…'}</td></tr>}</tbody></table></div></div>}</div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="3">New Challan</h2><div className="fg">
        <label className="fld"><span>Vehicle</span><select className="in" autoFocus value={f.vehicle_id} onChange={e => setF({ ...f, vehicle_id: e.target.value })}><Opt list={L?.vehicles} none="Choose…" /></select></label>
        <label className="fld"><span>Challan No.</span><input className="in mono" value={f.challan_no} onChange={e => setF({ ...f, challan_no: e.target.value })} /></label>
        <label className="fld"><span>Date</span><DateInput className="in" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label>
        <label className="fld"><span>Driver</span><select className="in" value={f.driver_id} onChange={e => setF({ ...f, driver_id: e.target.value })}><Opt list={L?.drivers} none="Who had the vehicle that day" /></select></label>
        <label className="fld"><span>Place</span><input className="in" value={f.place} onChange={e => setF({ ...f, place: e.target.value })} /></label>
        <label className="fld wide"><span>Offence</span><input className="in" value={f.offence} placeholder="Overloading, no PUC, over-speed…" onChange={e => setF({ ...f, offence: e.target.value })} /></label>
        <label className="fld"><span>Fine ₹</span><input className="in" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></label>
        <label className="chkl"><input type="checkbox" checked={f.recover} onChange={e => setF({ ...f, recover: e.target.checked })} /><span>Recover from the driver</span></label></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/fleet/challans', f), 'Challan saved')}>Save</button></div></div></div>}
      {p && <div className="col view"><div className="cd"><h2 data-sn="4">Challan {p.challan_no}</h2><p className="note">{p.reg}, {p.offence}, ₹{amt(p.amount)}{p.voucher ? `; in the books as ${p.voucher}` : ''}</p>
        {!p.voucher && <div className="fg"><label className="fld"><span>Status</span><select className="in" autoFocus value={p.status} onChange={e => setP({ ...p, status: e.target.value })}>{['unpaid', 'paid', 'contested', 'waived'].map(s => <option key={s} value={s}>{STATE[s][0]}</option>)}</select></label>
          {p.status === 'paid' && <><label className="fld"><span>Paid On</span><DateInput className="in" value={p.paid_on} onChange={e => setP({ ...p, paid_on: e.target.value })} /></label>
            <label className="fld"><span>Paid From</span><select className="in" value={p.paid_by_ledger_id} onChange={e => setP({ ...p, paid_by_ledger_id: e.target.value })}><Opt list={L?.money} none="Choose when posting" /></select></label></>}
          <label className="chkl"><input type="checkbox" checked={p.recover} onChange={e => setP({ ...p, recover: e.target.checked })} /><span>Recover from the driver</span></label></div>}
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setP(null)}>Close</button>{!p.voucher && <button className="btn p" onClick={() => run(() => send('POST', `/api/fleet/challans/${p.id}/status`, p), 'Challan updated')}>Save</button>}</div></div></div>}
      {a && <div className="col view"><div className="cd"><h2 data-sn="5">{a.number || 'New Incident'}</h2><div className="fg">
        <label className="fld"><span>Vehicle</span><select className="in" autoFocus value={a.vehicle_id} onChange={e => setA({ ...a, vehicle_id: e.target.value })}><Opt list={L?.vehicles} none="Choose…" /></select></label>
        <label className="fld"><span>Driver</span><select className="in" value={a.driver_id} onChange={e => setA({ ...a, driver_id: e.target.value })}><Opt list={L?.drivers} none="—" /></select></label>
        <label className="fld"><span>Date</span><DateInput className="in" value={a.date} onChange={e => setA({ ...a, date: e.target.value })} /></label>
        <label className="fld"><span>Kind</span><select className="in" value={a.kind} onChange={e => setA({ ...a, kind: e.target.value })}>{['accident', 'theft', 'damage', 'fire', 'other'].map(k => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}</select></label>
        <label className="fld"><span>Place</span><input className="in" value={a.place} onChange={e => setA({ ...a, place: e.target.value })} /></label>
        <label className="fld wide"><span>What Happened</span><input className="in" value={a.description} onChange={e => setA({ ...a, description: e.target.value })} /></label>
        <label className="chkl"><input type="checkbox" checked={a.third_party} onChange={e => setA({ ...a, third_party: e.target.checked })} /><span>Third party involved</span></label>
        <label className="fld"><span>FIR No.</span><input className="in" value={a.fir_no} onChange={e => setA({ ...a, fir_no: e.target.value })} /></label>
        <label className="fld"><span>Insurer</span><input className="in" value={a.insurer} onChange={e => setA({ ...a, insurer: e.target.value })} /></label>
        <label className="fld"><span>Claim No.</span><input className="in" value={a.claim_no} onChange={e => setA({ ...a, claim_no: e.target.value })} /></label>
        <label className="fld"><span>Surveyor</span><input className="in" value={a.surveyor} onChange={e => setA({ ...a, surveyor: e.target.value })} /></label>
        <label className="fld"><span>Estimate ₹</span><input className="in" value={a.estimate} onChange={e => setA({ ...a, estimate: e.target.value })} /></label>
        <label className="fld"><span>Claimed ₹</span><input className="in" value={a.claimed} onChange={e => setA({ ...a, claimed: e.target.value })} /></label>
        <label className="fld"><span>Approved ₹</span><input className="in" value={a.approved} onChange={e => setA({ ...a, approved: e.target.value })} /></label>
        <label className="fld"><span>Received ₹</span><input className="in" value={a.received} onChange={e => setA({ ...a, received: e.target.value })} /></label>
        <label className="fld"><span>Received On</span><DateInput className="in" value={a.received_on} onChange={e => setA({ ...a, received_on: e.target.value })} /></label>
        <label className="fld"><span>Status</span><select className="in" value={a.status} onChange={e => setA({ ...a, status: e.target.value })}>{['open', 'claimed', 'approved', 'settled', 'rejected', 'closed'].map(s => <option key={s} value={s}>{STATE[s][0]}</option>)}</select></label></div>
        <p className="note">Book the claim money received in a Receipt voucher against the insurer; the repair job card shows its cost here.</p>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setA(null)}>Close</button><button className="btn p" onClick={() => run(() => a.id ? send('PUT', '/api/fleet/incidents/' + a.id, a) : send('POST', '/api/fleet/incidents', a), 'Incident saved')}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- FTR1 ----------
function Trips({ toast }: Ctx) {
  const [st, setSt] = useState('open'); const { data: ts, reload } = useLoad<any[]>('/api/fleet/trips' + (st ? '?status=' + st : '')); const L = useLists();
  const [f, setF] = useState<any>(null); const { data: src } = useLoad<any>(f?.vehicle_id ? '/api/fleet/trip-sources/' + f.vehicle_id : null);
  const [sel, setSel] = useState<string | null>(null); const { data: one, reload: r1 } = useLoad<any>(sel ? '/api/fleet/trips/' + sel : null);
  const [e, setE] = useState<any>({ head: 'toll', amount: '', paid_by: 'driver', note: '' }); const [cl, setCl] = useState<any>({ end_on: today(), end_odo: '', returned: '', returned_ledger_id: '' }); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: (r: any) => string, close = false) => { setMsg(''); try { const r = await fn(); toast(m(r)); if (close) { setF(null); setSel(null); } reload(); r1(); } catch (x: any) { setMsg(x.message); } };
  const exp = () => ts && csv('Trip Sheets', [['Trip', 'Vehicle', 'Driver', 'From', 'To', 'Start', 'End', 'Km', 'Expenses', 'Fuel', 'Cost per Km', 'Freight', 'Profit', 'Status'], ...ts.map(t => [t.number, t.reg, t.driver ?? '', t.from_place, t.to_place ?? '', t.start_on, t.end_on ?? '', t.km ?? '', t.expenses, t.fuel, t.cost_per_km ?? '', t.freight, t.profit ?? '', t.status])]);
  return <>
    <Head title="Trip Sheets" text="Each run of a vehicle: start and end odometer, route and purpose, from a logistics dispatch or a van sales day when there is one. Expenses paid by the driver go on his account when the trip is closed.">
      <label className="fld"><span>Show</span><select className="in" value={st} onChange={x => setSt(x.target.value)}><option value="open">Open</option><option value="closed">Closed</option><option value="">All</option></select></label>
      <button className="btn" onClick={exp} disabled={!ts}>Export</button><button className="btn p" onClick={() => { setMsg(''); setSel(null); setF({ vehicle_id: '', driver_id: '', start_on: today(), start_odo: '', from_place: '', to_place: '', purpose: '', kind: 'own', dispatch_id: '', van_day_id: '', customer_ledger_id: '', freight: '', advance: '', advance_ledger_id: '' }); }}>New Trip</button></Head>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Trips</h2><div className="tw"><table className="rp"><thead><tr><th>Trip</th><th>Vehicle</th><th>Route</th><th className="num">Km</th><th className="num">Cost</th><th className="num">Per Km</th><th>Status</th></tr></thead>
      <tbody>{ts?.length ? ts.map(t => <tr key={t.id} className="click" onClick={() => { setF(null); setMsg(''); setSel(t.id); setCl({ end_on: today(), end_odo: '', returned: '', returned_ledger_id: '' }); }}><td className="mono">{t.number}<small>{ddmmyyyy(t.start_on)}</small></td><td className="mono">{t.reg}<small>{t.driver ?? ''}</small></td>
        <td>{t.from_place}{t.to_place ? ` → ${t.to_place}` : ''}<small>{t.dispatch ? 'Dispatch ' + t.dispatch : t.van_day ? 'Van day ' + t.van_day : t.purpose ?? ''}</small></td><td className="num">{km(t.km)}</td><td className="num">{amt(t.cost)}{t.profit != null ? <small>profit {amt(t.profit)}</small> : null}</td><td className="num">{t.cost_per_km ?? ''}</td><td><Pill s={t.status} /></td></tr>)
        : <tr><td colSpan={7} className="empty">{ts ? 'No trips here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">New Trip</h2><div className="fg">
        <label className="fld"><span>Vehicle</span><select className="in" autoFocus value={f.vehicle_id} onChange={x => setF({ ...f, vehicle_id: x.target.value, dispatch_id: '', van_day_id: '' })}><Opt list={L?.vehicles} none="Choose…" /></select></label>
        <label className="fld"><span>Driver</span><select className="in" value={f.driver_id} onChange={x => setF({ ...f, driver_id: x.target.value })}><Opt list={L?.drivers} none="The vehicle's driver" /></select></label>
        {src?.dispatches?.length ? <label className="fld"><span>From Dispatch</span><select className="in" value={f.dispatch_id} onChange={x => setF({ ...f, dispatch_id: x.target.value })}><option value="">—</option>{src.dispatches.map((d: any) => <option key={d.id} value={d.id}>{d.number} {d.route}</option>)}</select></label> : null}
        {src?.van_days?.length ? <label className="fld"><span>Van Sales Day</span><select className="in" value={f.van_day_id} onChange={x => setF({ ...f, van_day_id: x.target.value })}><option value="">—</option>{src.van_days.map((d: any) => <option key={d.id} value={d.id}>{d.number} {d.salesman}</option>)}</select></label> : null}
        <label className="fld"><span>Start Date</span><DateInput className="in" value={f.start_on} onChange={x => setF({ ...f, start_on: x.target.value })} /></label>
        <label className="fld"><span>Start Odometer</span><input className="in" value={f.start_odo} placeholder={src ? String(src.odometer) : ''} onChange={x => setF({ ...f, start_odo: x.target.value })} /></label>
        <label className="fld"><span>From</span><input className="in" value={f.from_place} onChange={x => setF({ ...f, from_place: x.target.value })} /></label>
        <label className="fld"><span>To</span><input className="in" value={f.to_place} onChange={x => setF({ ...f, to_place: x.target.value })} /></label>
        <label className="fld wide"><span>Purpose</span><input className="in" value={f.purpose} onChange={x => setF({ ...f, purpose: x.target.value })} /></label>
        <label className="fld"><span>Trip For</span><select className="in" value={f.kind} onChange={x => setF({ ...f, kind: x.target.value })}><option value="own">Own Work</option><option value="hired_out">Hired Out to a Customer</option></select></label>
        {f.kind === 'hired_out' && <><label className="fld"><span>Customer</span><select className="in" value={f.customer_ledger_id} onChange={x => setF({ ...f, customer_ledger_id: x.target.value })}><Opt list={L?.customers} none="Choose…" /></select></label>
          <label className="fld"><span>Freight ₹</span><input className="in" value={f.freight} onChange={x => setF({ ...f, freight: x.target.value })} /></label></>}
        <label className="fld"><span>Advance to Driver ₹</span><input className="in" value={f.advance} onChange={x => setF({ ...f, advance: x.target.value })} /></label>
        {+f.advance > 0 && <label className="fld"><span>Advance Paid From</span><select className="in" value={f.advance_ledger_id} onChange={x => setF({ ...f, advance_ledger_id: x.target.value })}><Opt list={L?.money} none="Choose…" /></select></label>}</div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/fleet/trips', f), r => `${r.number} started`, true)}>Start Trip</button></div></div></div>}
      {sel && one && <div className="col view"><div className="cd"><h2 data-sn="3">{one.number} · {one.reg}</h2>
        <p className="note">{one.from_place}{one.to_place ? ` → ${one.to_place}` : ''}; {one.driver ?? 'no driver'}; start {km(one.start_odo)} on {ddmmyyyy(one.start_on)}{one.end_odo != null ? `; end ${km(one.end_odo)} (${km(one.km)})` : ''}; advance ₹{amt(one.advance) || '0'}; fuel ₹{amt(one.fuel) || '0'}</p>
        <div className="tw"><table className="rp"><thead><tr><th>Expense</th><th>Paid By</th><th className="num">Amount</th><th></th></tr></thead><tbody>{one.expense_lines.map((x: any) => <tr key={x.id}><td>{HEADS[x.head]}<small>{x.note ?? ''}</small></td><td>{x.paid_by}</td><td className="num">{amt(x.amount)}</td>
          <td>{!x.voucher_id && !(one.status === 'closed' && x.paid_by === 'driver') ? <button className="btn" onClick={() => run(() => send('DELETE', `/api/fleet/trips/${one.id}/expenses/${x.id}`), () => 'Removed')}>Remove</button> : null}</td></tr>)}
          <tr className="tot"><td colSpan={2}>Total</td><td className="num">{amt(one.expenses)}</td><td></td></tr></tbody></table></div>
        {one.status !== 'cancelled' && <div className="fg"><label className="fld"><span>Head</span><select className="in" value={e.head} onChange={x => setE({ ...e, head: x.target.value })}>{Object.entries(HEADS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label className="fld"><span>Amount ₹</span><input className="in" value={e.amount} onChange={x => setE({ ...e, amount: x.target.value })} /></label>
          <label className="fld"><span>Paid By</span><select className="in" value={e.paid_by} onChange={x => setE({ ...e, paid_by: x.target.value })}><option value="driver">Driver</option><option value="company">Company</option><option value="fastag">FASTag</option></select></label>
          <label className="fld"><span>Note</span><input className="in" value={e.note} onChange={x => setE({ ...e, note: x.target.value })} /></label>
          <button className="btn" onClick={() => run(() => send('POST', `/api/fleet/trips/${one.id}/expenses`, e), () => 'Expense added').then(() => setE({ ...e, amount: '', note: '' }))} disabled={!e.amount}>Add Expense</button></div>}
        {one.status === 'open' && <div className="fg"><label className="fld"><span>End Date</span><DateInput className="in" value={cl.end_on} onChange={x => setCl({ ...cl, end_on: x.target.value })} /></label>
          <label className="fld"><span>End Odometer</span><input className="in" value={cl.end_odo} onChange={x => setCl({ ...cl, end_odo: x.target.value })} /></label>
          <label className="fld"><span>Cash Returned ₹</span><input className="in" value={cl.returned} onChange={x => setCl({ ...cl, returned: x.target.value })} /></label>
          {+cl.returned > 0 && <label className="fld"><span>Returned To</span><select className="in" value={cl.returned_ledger_id} onChange={x => setCl({ ...cl, returned_ledger_id: x.target.value })}><Opt list={L?.money} none="Choose…" /></select></label>}</div>}
        <Err msg={msg} />
        <div className="foot">{one.status === 'open' && <button className="btn" onClick={() => run(() => send('POST', `/api/fleet/trips/${one.id}/cancel`, {}), () => `${one.number} cancelled`, true)}>Cancel Trip</button>}<span className="r"></span>
          <button className="btn" onClick={() => setSel(null)}>Close</button>{one.status === 'open' && <button className="btn p" onClick={() => run(() => send('POST', `/api/fleet/trips/${one.id}/close`, cl), r => `${one.number} closed: ${km(r.km)}; driver ${r.driver_balance >= 0 ? 'owes' : 'is owed'} ₹${amt(Math.abs(r.driver_balance)) || '0'}`)}>Close Trip</button>}</div></div></div>}</div>
  </>;
}

// ---------- FTL1 ----------
function Tolls({ toast }: Ctx) {
  const [t, setT] = useState<'t' | 'd'>('d'); const L = useLists();
  const { data: tolls, reload } = useLoad<any[]>(`/api/fleet/tolls?from=${ago(60)}&to=${today()}`); const { data: acc, reload: ra } = useLoad<any[]>('/api/fleet/driver-accounts');
  const [drv, setDrv] = useState<string | null>(null); const { data: one, reload: r1 } = useLoad<any>(drv ? `/api/fleet/drivers/${drv}/account` : null);
  const [text, setText] = useState(''); const rows = useMemo(() => parseCsv(text), [text]); const [res, setRes] = useState<any>(null);
  const [x, setX] = useState<any>({ kind: 'advance', amount: '', date: today(), ledger_id: '', note: '' }); const [msg, setMsg] = useState('');
  const lines = rows.map(r => ({ reg_no: pick(r, /vehicle|reg/), at: (() => { const s = pick(r, /date|time/); const d = iso(s); const tm = /(\d{1,2}:\d{2})/.exec(s)?.[1] ?? '00:00'; return d ? `${d} ${tm.padStart(5, '0')}` : ''; })(), plaza: pick(r, /plaza|toll|location/), amount: num(pick(r, /amount|debit|fare/)), txn_id: pick(r, /txn|transaction|ref|id/) }));
  const imp = async () => { setMsg(''); try { const r = await send('POST', '/api/fleet/tolls/import', { rows: lines }); setRes(r); setText(''); toast(`${r.added} tolls added, ${r.matched} put on trips`); reload(); } catch (e: any) { setMsg(e.message); } };
  const txn = async () => { setMsg(''); try { await send('POST', `/api/fleet/drivers/${drv}/txn`, x); toast('Saved'); setX({ ...x, amount: '', note: '' }); ra(); r1(); } catch (e: any) { setMsg(e.message); } };
  return <>
    <Head title="Tolls and Driver Advances" text="FASTag statements put on the trip the vehicle was on, and each driver's running account: advances given, expenses he paid, cash returned and fines recovered." />
    <div className="cd"><div className="tabs"><button data-sn="T1" className={t === 'd' ? 'on' : ''} onClick={() => setT('d')}>Driver Accounts</button><button data-sn="T2" className={t === 't' ? 'on' : ''} onClick={() => setT('t')}>FASTag Tolls</button></div></div>
    {t === 'd' ? <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Drivers</h2><div className="tw"><table className="rp"><thead><tr><th>Driver</th><th>Last Entry</th><th className="num">Owes (+) / Owed (−)</th></tr></thead>
      <tbody>{acc?.length ? acc.map(a => <tr key={a.id} className="click" onClick={() => { setMsg(''); setDrv(a.id); }}><td>{a.name}</td><td>{ddmmyyyy(a.last)}</td><td className="num">{a.balance ? a.balance.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''}</td></tr>) : <tr><td colSpan={3} className="empty">{acc ? 'No drivers.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {drv && one && <div className="col view"><div className="cd"><h2 data-sn="2">{one.driver}</h2><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Entry</th><th className="num">Amount</th><th className="num">Balance</th></tr></thead>
        <tbody>{one.txns.map((y: any) => <tr key={y.id}><td>{ddmmyyyy(y.date)}</td><td>{y.kind}{y.trip ? ` · ${y.trip}` : ''}<small>{y.note && !String(y.note).startsWith('challan:') ? y.note : ''}{y.voucher ? ` · ${y.voucher}` : ''}</small></td><td className="num">{amt(y.amount)}</td><td className="num">{y.balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td></tr>)}</tbody></table></div>
        <div className="fg"><label className="fld"><span>Entry</span><select className="in" autoFocus value={x.kind} onChange={e => setX({ ...x, kind: e.target.value })}><option value="advance">Advance Given</option><option value="returned">Cash Returned by Driver</option><option value="paid_out">Paid to Driver</option></select></label>
          <label className="fld"><span>Amount ₹</span><input className="in" value={x.amount} onChange={e => setX({ ...x, amount: e.target.value })} /></label>
          <label className="fld"><span>Date</span><DateInput className="in" value={x.date} onChange={e => setX({ ...x, date: e.target.value })} /></label>
          <label className="fld"><span>Cash or Bank</span><select className="in" value={x.ledger_id} onChange={e => setX({ ...x, ledger_id: e.target.value })}><Opt list={L?.money} none="Choose…" /></select></label></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setDrv(null)}>Close</button><button className="btn p" onClick={txn} disabled={!x.amount}>Save Entry</button></div></div></div>}</div>
      : <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="3">Paste FASTag Statement</h2><p className="note">Copy the statement from the bank's FASTag portal (CSV or Excel) with its header row: vehicle number, date and time, plaza, amount, transaction id.</p>
        <textarea className="in" rows={6} aria-label="FASTag statement" value={text} onChange={e => setText(e.target.value)} />
        <p className="note">{lines.length ? `${lines.length} lines read; ${lines.filter(l => l.reg_no && l.at && l.amount && l.txn_id).length} usable.` : ''}{res ? ` Last import: ${res.added} added, ${res.matched} on trips, ${res.duplicates} already there.` : ''}</p>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn p" onClick={imp} disabled={!lines.length}>Import Tolls</button></div></div>
        <div className="cd"><h2 data-sn="4">Tolls (60 Days)</h2><div className="tw"><table className="rp"><thead><tr><th>When</th><th>Vehicle</th><th>Plaza</th><th className="num">Amount</th><th>Trip</th></tr></thead>
          <tbody>{tolls?.length ? tolls.map(y => <tr key={y.id}><td>{ddmmyyyy(y.at)} {y.at.slice(11)}</td><td className="mono">{y.reg}</td><td>{y.plaza ?? ''}</td><td className="num">{amt(y.amount)}</td><td className="mono">{y.trip ?? <span className="pill warn">No trip</span>}</td></tr>) : <tr><td colSpan={5} className="empty">{tolls ? 'No tolls imported.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div></div>}
  </>;
}

// ---------- FFU1 ----------
function Fuel({ toast }: Ctx) {
  const L = useLists(); const [vid, setVid] = useState(''); const { data: fs, reload } = useLoad<any[]>(`/api/fleet/fuel?from=${ago(60)}&to=${today()}${vid ? '&vehicle_id=' + vid : ''}`);
  const [f, setF] = useState<any>(null); const [imp, setImp] = useState<any>(null); const [msg, setMsg] = useState(''); const rows = useMemo(() => imp ? parseCsv(imp.text) : [], [imp?.text]);
  const save = async () => { setMsg(''); try { const r = await send('POST', '/api/fleet/fuel', f); toast(r.flags.length ? `Saved with ${r.flags.length} check${r.flags.length > 1 ? 's' : ''} to look at` : `Saved${r.kmpl ? `: ${r.kmpl} km/L` : ''}`); setF({ ...f, odometer: '', litres: '', amount: '', bill_no: '', photo: null }); reload(); } catch (e: any) { setMsg(e.message); } };
  const lines = rows.map(r => ({ reg_no: pick(r, /vehicle|reg/), date: iso(pick(r, /date/)), litres: num(pick(r, /lit|qty|quantity/)), amount: num(pick(r, /amount|value/)), odometer: num(pick(r, /odo|km|reading/)) || undefined, bill_no: pick(r, /bill|txn|ref|invoice/), station: pick(r, /station|outlet|pump|merchant/) }));
  const runImp = async () => { setMsg(''); try { const r = await send('POST', '/api/fleet/fuel/import', { pay_mode: imp.pay_mode, rows: lines }); setImp({ ...imp, text: '', res: r }); toast(`${r.matched} matched, ${r.added.length} added`); reload(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => fs && csv('Fuel Log', [['Date', 'Vehicle', 'Driver', 'Odometer', 'Litres', 'Rate', 'Amount', 'Full Tank', 'Paid', 'Station', 'Bill', 'Checks'], ...fs.map(x => [x.date, x.reg, x.driver ?? '', x.odometer, x.litres, x.rate, x.amount, x.full_tank ? 'Yes' : 'No', PAY[x.pay_mode], x.station ?? '', x.bill_no ?? '', x.flags.join('; ')])]);
  return <>
    <Head title="Fuel Log" text="Every fill with odometer, litres and rate. Fill the tank full when you can: mileage is worked out from one full tank to the next. Fills that look wrong are marked for checking.">
      <label className="fld"><span>Vehicle</span><select className="in" value={vid} onChange={e => setVid(e.target.value)}><Opt list={L?.vehicles} none="All" /></select></label>
      <button className="btn" onClick={exp} disabled={!fs}>Export</button><button className="btn" onClick={() => { setMsg(''); setF(null); setImp({ text: '', pay_mode: 'card', res: null }); }}>Import Statement</button>
      <button className="btn p" onClick={() => { setMsg(''); setImp(null); setF({ vehicle_id: vid, driver_id: '', date: today(), odometer: '', litres: '', rate: '', amount: '', full_tank: true, station: '', pay_mode: 'cash', bill_no: '', photo: null }); }}>New Fill</button></Head>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Fills (60 Days)</h2><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Vehicle</th><th className="num">Odometer</th><th className="num">Litres</th><th className="num">Amount</th><th>Paid</th><th>Checks</th></tr></thead>
      <tbody>{fs?.length ? fs.map(x => <tr key={x.id}><td>{ddmmyyyy(x.date)}<small>{x.source !== 'office' ? x.source : ''}</small></td><td className="mono">{x.reg}<small>{x.driver ?? ''}</small></td><td className="num">{km(x.odometer)}</td><td className="num">{x.litres}{x.full_tank ? <small>full</small> : <small>part</small>}</td>
        <td className="num">{amt(x.amount)}<small>@ {x.rate}</small></td><td>{PAY[x.pay_mode]}{x.has_photo ? <small><a href={`/api/fleet/fuel/${x.id}/photo`} target="_blank" rel="noreferrer">bill photo</a></small> : null}</td>
        <td>{x.flags.length ? <ul className="errs">{x.flags.map((g: string) => <li key={g}>{g}</li>)}</ul> : ''}{!x.voucher_id ? <button className="btn" onClick={async () => { try { await send('DELETE', '/api/fleet/fuel/' + x.id); toast('Removed'); reload(); } catch (e: any) { toast(e.message); } }}>Remove</button> : <small>{x.voucher}</small>}</td></tr>)
        : <tr><td colSpan={7} className="empty">{fs ? 'No fills yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">New Fill</h2><div className="fg">
        <label className="fld"><span>Vehicle</span><select className="in" autoFocus value={f.vehicle_id} onChange={e => setF({ ...f, vehicle_id: e.target.value })}><Opt list={L?.vehicles} none="Choose…" /></select></label>
        <label className="fld"><span>Date</span><DateInput className="in" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label>
        <label className="fld"><span>Odometer</span><input className="in" value={f.odometer} onChange={e => setF({ ...f, odometer: e.target.value })} /></label>
        <label className="fld"><span>Litres</span><input className="in" value={f.litres} onChange={e => setF({ ...f, litres: e.target.value })} /></label>
        <label className="fld"><span>Rate ₹</span><input className="in" value={f.rate} onChange={e => setF({ ...f, rate: e.target.value })} /></label>
        <label className="fld"><span>Amount ₹</span><input className="in" value={f.amount} placeholder={f.litres && f.rate ? String(Math.round(+f.litres * +f.rate * 100) / 100) : ''} onChange={e => setF({ ...f, amount: e.target.value })} /></label>
        <label className="chkl"><input type="checkbox" checked={f.full_tank} onChange={e => setF({ ...f, full_tank: e.target.checked })} /><span>Tank filled full</span></label>
        <label className="fld"><span>Paid</span><select className="in" value={f.pay_mode} onChange={e => setF({ ...f, pay_mode: e.target.value })}>{Object.entries(PAY).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Driver</span><select className="in" value={f.driver_id} onChange={e => setF({ ...f, driver_id: e.target.value })}><Opt list={L?.drivers} none="The vehicle's driver" /></select></label>
        <label className="fld"><span>Station</span><input className="in" value={f.station} onChange={e => setF({ ...f, station: e.target.value })} /></label>
        <label className="fld"><span>Bill No.</span><input className="in" value={f.bill_no} onChange={e => setF({ ...f, bill_no: e.target.value })} /></label>
        <label className="fld"><span>Bill Photo</span><input className="in" type="file" accept="image/*" onChange={async e => { const x = e.target.files?.[0]; if (x) setF({ ...f, photo: await b64(x) }); }} /></label></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save Fill</button></div></div></div>}
      {imp && <div className="col view"><div className="cd"><h2 data-sn="3">Pump or Fuel-Card Statement</h2><p className="note">Paste the statement with its header row: vehicle, date, litres, amount, and if you have them odometer, bill number and station. Lines are matched to fills of the same vehicle within a day; with an odometer, unmatched lines are added as fills.</p>
        <div className="fg"><label className="fld"><span>These Were Paid By</span><select className="in" value={imp.pay_mode} onChange={e => setImp({ ...imp, pay_mode: e.target.value })}><option value="card">Fuel Card</option><option value="credit">Pump Credit</option></select></label></div>
        <textarea className="in" rows={6} aria-label="Fuel statement" autoFocus value={imp.text} onChange={e => setImp({ ...imp, text: e.target.value })} />
        <p className="note">{lines.length ? `${lines.length} lines read.` : ''}</p>
        {imp.res && <><p className="note">{imp.res.matched} matched; {imp.res.added.length} added; {imp.res.unmatched.length} not used; {imp.res.missing.length} fills in the log are not on the statement.</p>
          {imp.res.unmatched.length ? <ul className="errs">{imp.res.unmatched.slice(0, 20).map((u: any) => <li key={u.line}>Line {u.line}: {u.why}</li>)}</ul> : null}
          {imp.res.missing.length ? <ul className="errs">{imp.res.missing.slice(0, 20).map((u: any) => <li key={u.id}>{u.reg} {ddmmyyyy(u.date)} {u.litres} L ₹{amt(u.amount)} is not on the statement</li>)}</ul> : null}</>}
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setImp(null)}>Close</button><button className="btn p" onClick={runImp} disabled={!lines.length}>Match Statement</button></div></div></div>}</div>
  </>;
}

// ---------- FMI1 ----------
function Mileage(_: Ctx) {
  const [p, setP] = useState({ from: ago(90), to: today() }); const [vid, setVid] = useState('');
  const { data } = useLoad<any>(`/api/fleet/mileage?from=${p.from}&to=${p.to}${vid ? '&vehicle_id=' + vid : ''}`); const rows: any[] = data?.rows ?? []; const one = rows.find(r => r.vehicle_id === vid);
  const exp = () => csv('Mileage', [['Vehicle', 'Fuel', 'Km', 'Litres', 'Km per Litre', 'Expected', 'Variance %', 'Fuel per Km', 'Fills', 'Flagged'], ...rows.map(r => [r.reg, r.fuel, r.km, r.litres, r.kmpl ?? '', r.expected_kmpl ?? '', r.variance_pct ?? '', r.fuel_per_km ?? '', r.fills, r.flagged])]);
  return <>
    <Head title="Mileage Checks" text="Km per litre of each vehicle from full tank to full tank, against the mileage you expect of it. 15% or more below expected is marked: look for leakage, theft or a vehicle that needs service.">
      <label className="fld"><span>From</span><DateInput className="in" value={p.from} onChange={e => setP({ ...p, from: e.target.value })} /></label><label className="fld"><span>To</span><DateInput className="in" value={p.to} onChange={e => setP({ ...p, to: e.target.value })} /></label>
      <button className="btn" onClick={exp} disabled={!rows.length}>Export</button></Head>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">By Vehicle</h2><div className="tw"><table className="rp"><thead><tr><th>Vehicle</th><th className="num">Km</th><th className="num">Litres</th><th className="num">Km per Litre</th><th className="num">Expected</th><th className="num">Variance</th><th className="num">Fuel ₹ per Km</th><th className="num">Flagged Fills</th></tr></thead>
      <tbody>{rows.length ? rows.map(r => <tr key={r.vehicle_id} className="click" onClick={() => setVid(r.vehicle_id === vid ? '' : r.vehicle_id)}><td className="mono">{r.reg}<small>{FUEL[r.fuel]}</small></td><td className="num">{km(r.km)}</td><td className="num">{r.litres || ''}</td><td className="num">{r.kmpl ?? ''}</td><td className="num">{r.expected_kmpl ?? ''}</td>
        <td className={'num' + (r.variance_pct != null && r.variance_pct <= -15 ? ' neg-t' : '')}>{r.variance_pct != null ? `${r.variance_pct}%` : ''}</td><td className="num">{r.fuel_per_km ?? ''}</td><td className="num">{r.flagged || ''}</td></tr>)
        : <tr><td colSpan={8} className="empty">{data ? 'No vehicles.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {one?.stretches && <div className="col view"><div className="cd"><h2 data-sn="2">{one.reg}: Tank to Tank</h2><div className="tw"><table className="rp"><thead><tr><th>Filled On</th><th className="num">From</th><th className="num">To</th><th className="num">Km</th><th className="num">Litres</th><th className="num">Km/L</th></tr></thead>
        <tbody>{one.stretches.map((s: any) => <tr key={s.id}><td>{ddmmyyyy(s.date)}</td><td className="num">{s.from_odo}</td><td className="num">{s.to_odo}</td><td className="num">{s.km}</td><td className="num">{s.litres}</td><td className="num">{s.kmpl}</td></tr>)}</tbody></table></div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setVid('')}>Close</button></div></div></div>}</div>
  </>;
}

// ---------- FSV1 ----------
function Service({ toast, go }: Ctx) {
  const L = useLists(); const [vid, setVid] = useState(''); const { data: due, reload } = useLoad<any[]>('/api/fleet/service-due'); const { data: ps, reload: rp } = useLoad<any[]>(vid ? '/api/fleet/service-plans?vehicle_id=' + vid : null);
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); try { const r = await fn(); toast(m(r)); setF(null); reload(); rp(); } catch (e: any) { setMsg(e.message); } };
  const jobFor = async (rows: any[]) => run(() => send('POST', '/api/fleet/jobs', { vehicle_id: rows[0].vehicle_id, kind: 'service', plan_ids: rows.map(r => r.id) }), r => `${r.number} opened`).then(() => go('FJC1'));
  return <>
    <Head title="Service Plans and Due" text="Service plans for each vehicle by km and days, whichever comes first. Due soon is within 10% of the km (at least 500 km) or 15 days. Opening a job card for due services resets them when it is closed.">
      <label className="fld"><span>Vehicle</span><select className="in" value={vid} onChange={e => setVid(e.target.value)}><Opt list={L?.vehicles} none="Choose to see plans…" /></select></label>
      {vid && <button className="btn" onClick={() => run(() => send('POST', '/api/fleet/service-plans', { vehicle_id: vid, standard: true }), r => `${r.added} standard plans added`)}>Add Standard Plans</button>}
      <button className="btn p" disabled={!vid} onClick={() => { setMsg(''); setF({ vehicle_id: vid, name: '', every_km: '', every_days: '', last_km: '', last_on: '', active: true }); }}>New Plan</button></Head>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Due and Overdue</h2><div className="tw"><table className="rp"><thead><tr><th>Vehicle</th><th>Service</th><th className="num">Km Left</th><th className="num">Days Left</th><th>Status</th><th></th></tr></thead>
      <tbody>{due?.length ? due.map(x => <tr key={x.id}><td className="mono">{x.reg}</td><td>{x.name}</td><td className="num">{x.km_left ?? ''}</td><td className="num">{x.days_left ?? ''}</td><td><Pill s={x.status} /></td>
        <td><button className="btn" onClick={() => jobFor(due.filter(y => y.vehicle_id === x.vehicle_id))}>Open Job Card</button></td></tr>) : <tr><td colSpan={6} className="empty">{due ? 'Nothing due.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      {vid && <div className="cd"><h2 data-sn="2">Plans of the Vehicle</h2><div className="tw"><table className="rp"><thead><tr><th>Service</th><th className="num">Every Km</th><th className="num">Every Days</th><th>Last Done</th><th>Next</th><th>Status</th></tr></thead>
        <tbody>{ps?.length ? ps.map(x => <tr key={x.id} className="click" onClick={() => { setMsg(''); setF({ ...x, every_km: x.every_km ?? '', every_days: x.every_days ?? '', last_km: x.last_km ?? '', last_on: x.last_on ?? '' }); }}><td>{x.name}{!x.active ? <small>off</small> : null}</td><td className="num">{x.every_km ?? ''}</td><td className="num">{x.every_days ?? ''}</td>
          <td>{km(x.last_km)}<small>{ddmmyyyy(x.last_on)}</small></td><td>{x.due_km != null ? km(x.due_km) : ''}<small>{ddmmyyyy(x.due_on)}</small></td><td><Pill s={x.status} /></td></tr>) : <tr><td colSpan={6} className="empty">{ps ? 'No plans: add the standard ones.' : 'Loading…'}</td></tr>}</tbody></table></div></div>}</div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="3">{f.id ? f.name : 'New Service Plan'}</h2><div className="fg">
        <label className="fld wide"><span>Service</span><input className="in" autoFocus value={f.name} placeholder="Engine oil and filter" onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>Every Km</span><input className="in" value={f.every_km} onChange={e => setF({ ...f, every_km: e.target.value })} /></label>
        <label className="fld"><span>Every Days</span><input className="in" value={f.every_days} onChange={e => setF({ ...f, every_days: e.target.value })} /></label>
        <label className="fld"><span>Last Done at Km</span><input className="in" value={f.last_km} onChange={e => setF({ ...f, last_km: e.target.value })} /></label>
        <label className="fld"><span>Last Done On</span><DateInput className="in" value={f.last_on} onChange={e => setF({ ...f, last_on: e.target.value })} /></label>
        <label className="chkl"><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} /><span>In use</span></label></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => f.id ? send('PUT', '/api/fleet/service-plans/' + f.id, f) : send('POST', '/api/fleet/service-plans', f), () => 'Plan saved')}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- FJC1 ----------
function Jobs({ toast }: Ctx) {
  const L = useLists(); const [st, setSt] = useState('open'); const { data: js, reload } = useLoad<any[]>('/api/fleet/jobs' + (st ? '?status=' + st : '')); const { data: dfs, reload: rd } = useLoad<any[]>('/api/fleet/defects');
  const { data: items } = useLoad<any[]>('/api/items'); const [f, setF] = useState<any>(null); const [sel, setSel] = useState<any>(null); const [msg, setMsg] = useState('');
  const [pt, setPt] = useState<any>({ item_id: '', qty: '' }); const [cl, setCl] = useState<any>({});
  const run = async (fn: () => Promise<any>, m: (r: any) => string, close = true) => { setMsg(''); try { const r = await fn(); toast(m(r)); if (close) { setF(null); setSel(null); } reload(); rd(); return r; } catch (e: any) { setMsg(e.message); } };
  const open = (j: any) => { setMsg(''); setF(null); setSel(j); setCl({ closed_on: today(), work_done: j.work_done ?? '', labour_cost: '', outside_cost: '', gst: '', bill_no: j.bill_no ?? '', supplier_ledger_id: j.supplier_ledger_id ?? '', odometer: j.odometer ?? '' }); };
  return <>
    <Head title="Job Cards and Defects" text="Work on a vehicle: parts issued from stock, workshop labour and bill, days off the road. Defects reported by drivers (Drive tab) wait here; an unsafe report takes the vehicle off the road until a job card fixes it.">
      <label className="fld"><span>Show</span><select className="in" value={st} onChange={e => setSt(e.target.value)}><option value="open">Open</option><option value="closed">Closed</option><option value="">All</option></select></label>
      <button className="btn p" onClick={() => { setMsg(''); setSel(null); setF({ vehicle_id: '', kind: 'repair', complaint: '', supplier_ledger_id: '', workshop: '', opened_on: today(), odometer: '', defect_ids: [] }); }}>New Job Card</button></Head>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Job Cards</h2><div className="tw"><table className="rp"><thead><tr><th>Job</th><th>Vehicle</th><th>Work</th><th className="num">Cost</th><th className="num">Days Off Road</th><th>Status</th></tr></thead>
      <tbody>{js?.length ? js.map(j => <tr key={j.id} className="click" onClick={() => open(j)}><td className="mono">{j.number}<small>{ddmmyyyy(j.opened_on)}</small></td><td className="mono">{j.reg}<small>{j.kind}</small></td><td>{j.complaint}<small>{j.workshop ?? ''}</small></td>
        <td className="num">{amt(j.total)}{j.voucher ? <small>{j.voucher}</small> : null}</td><td className="num">{j.days_off_road}</td><td><Pill s={j.status} /></td></tr>) : <tr><td colSpan={6} className="empty">{js ? 'No job cards here.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Defects Reported</h2><div className="tw"><table className="rp"><thead><tr><th>When</th><th>Vehicle</th><th>Defect</th><th>Severity</th><th>Status</th><th></th></tr></thead>
        <tbody>{dfs?.length ? dfs.map(x => <tr key={x.id}><td>{ddmmyyyy(x.reported_at)}<small>{x.driver ?? ''}</small></td><td className="mono">{x.reg}</td><td>{x.description}{x.has_photo ? <small><a href={`/api/fleet/defects/${x.id}/photo`} target="_blank" rel="noreferrer">photo</a></small> : null}</td><td><Pill s={x.severity} /></td><td><Pill s={x.status} />{x.job ? <small>{x.job}</small> : null}</td>
          <td>{x.status === 'open' && <><button className="btn" onClick={() => { setMsg(''); setSel(null); setF({ vehicle_id: x.vehicle_id, kind: 'repair', complaint: x.description, supplier_ledger_id: '', workshop: '', opened_on: today(), odometer: '', defect_ids: (dfs ?? []).filter(y => y.vehicle_id === x.vehicle_id && y.status === 'open').map(y => y.id) }); }}>Job Card</button>
            <button className="btn" onClick={() => run(() => send('POST', `/api/fleet/defects/${x.id}/dismiss`, {}), () => 'Dismissed', false)}>Dismiss</button></>}</td></tr>) : <tr><td colSpan={6} className="empty">{dfs ? 'No open defects.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="3">New Job Card</h2><div className="fg">
        <label className="fld"><span>Vehicle</span><select className="in" autoFocus value={f.vehicle_id} onChange={e => setF({ ...f, vehicle_id: e.target.value })}><Opt list={L?.vehicles} none="Choose…" /></select></label>
        <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>{['service', 'repair', 'breakdown', 'accident', 'tyre'].map(k => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}</select></label>
        <label className="fld"><span>Opened On</span><DateInput className="in" value={f.opened_on} onChange={e => setF({ ...f, opened_on: e.target.value })} /></label>
        <label className="fld"><span>Odometer</span><input className="in" value={f.odometer} onChange={e => setF({ ...f, odometer: e.target.value })} /></label>
        <label className="fld"><span>Workshop</span><select className="in" value={f.supplier_ledger_id} onChange={e => setF({ ...f, supplier_ledger_id: e.target.value })}><Opt list={L?.suppliers} none="Own or not yet known" /></select></label>
        <label className="fld wide"><span>Work to Do</span><input className="in" value={f.complaint} onChange={e => setF({ ...f, complaint: e.target.value })} /></label></div>
        {f.defect_ids.length ? <p className="note">{f.defect_ids.length} defect{f.defect_ids.length > 1 ? 's' : ''} go on this job card.</p> : null}
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/fleet/jobs', f), r => `${r.number} opened`)}>Open Job Card</button></div></div></div>}
      {sel && <div className="col view"><div className="cd"><h2 data-sn="4">{sel.number} · {sel.reg}</h2><p className="note">{sel.complaint}{sel.plan_names?.length ? `; services: ${sel.plan_names.join(', ')}` : ''}; parts ₹{amt(sel.parts_cost) || '0'}{sel.itc_blocked ? '. GST on this vehicle\'s repairs is not input credit (s.17(5)): it is part of the cost.' : ''}</p>
        {sel.parts.length ? <div className="tw"><table className="rp"><thead><tr><th>Part</th><th className="num">Qty</th></tr></thead><tbody>{sel.parts.map((p: any, i: number) => <tr key={i}><td>{p.name}</td><td className="num">{p.qty}</td></tr>)}</tbody></table></div> : null}
        {sel.status === 'open' && <><div className="fg"><label className="fld wide"><span>Part from Stock</span><select className="in" value={pt.item_id} onChange={e => setPt({ ...pt, item_id: e.target.value })}><option value="">Choose…</option>{(items ?? []).filter((i: any) => !i.is_service).map((i: any) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
          <label className="fld"><span>Qty</span><input className="in" value={pt.qty} onChange={e => setPt({ ...pt, qty: e.target.value })} /></label>
          <button className="btn" disabled={!pt.item_id || !pt.qty} onClick={async () => { const r = await run(() => send('POST', `/api/fleet/jobs/${sel.id}/parts`, { lines: [pt] }), r => `Parts issued: ₹${amt(r.value)}`, false); if (r) { setSel({ ...sel, parts_cost: sel.parts_cost + r.value, parts: [...sel.parts, { name: items?.find((i: any) => i.id === pt.item_id)?.name, qty: pt.qty }] }); setPt({ item_id: '', qty: '' }); } }}>Issue</button></div>
          <div className="fg"><label className="fld"><span>Closed On</span><DateInput className="in" value={cl.closed_on} onChange={e => setCl({ ...cl, closed_on: e.target.value })} /></label>
            <label className="fld"><span>Odometer</span><input className="in" value={cl.odometer} onChange={e => setCl({ ...cl, odometer: e.target.value })} /></label>
            <label className="fld"><span>Workshop Labour ₹</span><input className="in" value={cl.labour_cost} onChange={e => setCl({ ...cl, labour_cost: e.target.value })} /></label>
            <label className="fld"><span>Other Workshop Charges ₹</span><input className="in" value={cl.outside_cost} onChange={e => setCl({ ...cl, outside_cost: e.target.value })} /></label>
            <label className="fld"><span>GST on Bill ₹</span><input className="in" value={cl.gst} onChange={e => setCl({ ...cl, gst: e.target.value })} /></label>
            <label className="fld"><span>Workshop</span><select className="in" value={cl.supplier_ledger_id} onChange={e => setCl({ ...cl, supplier_ledger_id: e.target.value })}><Opt list={L?.suppliers} none="—" /></select></label>
            <label className="fld"><span>Bill No.</span><input className="in" value={cl.bill_no} onChange={e => setCl({ ...cl, bill_no: e.target.value })} /></label>
            <label className="fld wide"><span>Work Done</span><input className="in" value={cl.work_done} onChange={e => setCl({ ...cl, work_done: e.target.value })} /></label></div></>}
        <Err msg={msg} />
        <div className="foot">{sel.status === 'open' && <button className="btn" onClick={() => run(() => send('POST', `/api/fleet/jobs/${sel.id}/cancel`, {}), () => `${sel.number} cancelled`)}>Cancel Job</button>}<span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {sel.status === 'open' && <button className="btn p" onClick={() => run(() => send('POST', `/api/fleet/jobs/${sel.id}/close`, cl), r => `${sel.number} closed: ₹${amt(r.total)}${r.gst_note ? '. ' + r.gst_note : ''}`)}>Close Job Card</button>}</div></div></div>}</div>
  </>;
}

// ---------- FTY1 ----------
function Tyres({ toast }: Ctx) {
  const L = useLists(); const { data: ts, reload } = useLoad<any[]>('/api/fleet/tyres'); const [f, setF] = useState<any>(null); const [m, setM] = useState<any>(null); const [msg, setMsg] = useState('');
  const { data: hist } = useLoad<any[]>(m ? `/api/fleet/tyres/${m.id}/history` : null);
  const run = async (fn: () => Promise<any>, t: string) => { setMsg(''); try { await fn(); toast(t); setF(null); setM(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const acts = (t: any) => t.status === 'fitted' ? ['rotate', 'remove'] : t.status === 'scrapped' ? [] : t.status === 'stock' ? ['fit', 'retread', 'scrap'] : ['fit', 'scrap'];
  const exp = () => ts && csv('Tyres', [['Serial', 'Make', 'Size', 'Status', 'Vehicle', 'Position', 'Km', 'Retreads', 'Cost', 'Cost per Km'], ...ts.map(t => [t.serial_no, t.make ?? '', t.size ?? '', t.status, t.reg ?? '', t.position ?? '', t.km, t.retreads, t.cost + t.retread_cost, t.cost_per_km ?? ''])]);
  return <>
    <Head title="Tyres" text="Every tyre by serial number: where it is fitted, km it has run across fittings, retreads and cost per km. A vehicle bears a tyre's price when it is first fitted, and a retread's cost on the next fitting.">
      <button className="btn" onClick={exp} disabled={!ts}>Export</button><button className="btn p" onClick={() => { setMsg(''); setM(null); setF({ serial_no: '', make: '', size: '', cost: '', bought_on: today(), note: '' }); }}>New Tyre</button></Head>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Tyre Register</h2><div className="tw"><table className="rp"><thead><tr><th>Serial</th><th>Make / Size</th><th>Where</th><th className="num">Km</th><th className="num">Retreads</th><th className="num">₹ per Km</th><th>Status</th></tr></thead>
      <tbody>{ts?.length ? ts.map(t => <tr key={t.id} className="click" onClick={() => { setMsg(''); setF(null); setM({ ...t, action: acts(t)[0] ?? '', vehicle_id: t.vehicle_id ?? '', position: '', odometer: '', cost: '', date: today() }); }}><td className="mono">{t.serial_no}</td><td>{t.make ?? ''}<small>{t.size ?? ''}</small></td>
        <td className="mono">{t.reg ? `${t.reg} ${t.position}` : ''}</td><td className="num">{km(t.km)}</td><td className="num">{t.retreads || ''}</td><td className="num">{t.cost_per_km ?? ''}</td><td><Pill s={t.status} /></td></tr>) : <tr><td colSpan={7} className="empty">{ts ? 'No tyres yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">New Tyre</h2><div className="fg">
        <label className="fld"><span>Serial No.</span><input className="in mono" autoFocus value={f.serial_no} onChange={e => setF({ ...f, serial_no: e.target.value })} /></label>
        <label className="fld"><span>Make</span><input className="in" value={f.make} onChange={e => setF({ ...f, make: e.target.value })} /></label>
        <label className="fld"><span>Size</span><input className="in" value={f.size} placeholder="10.00R20" onChange={e => setF({ ...f, size: e.target.value })} /></label>
        <label className="fld"><span>Cost ₹</span><input className="in" value={f.cost} onChange={e => setF({ ...f, cost: e.target.value })} /></label>
        <label className="fld"><span>Bought On</span><DateInput className="in" value={f.bought_on} onChange={e => setF({ ...f, bought_on: e.target.value })} /></label></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/fleet/tyres', f), 'Tyre added')}>Save</button></div></div></div>}
      {m && <div className="col view"><div className="cd"><h2 data-sn="3">Tyre {m.serial_no}</h2>
        {acts(m).length ? <div className="fg"><label className="fld"><span>Action</span><select className="in" autoFocus value={m.action} onChange={e => setM({ ...m, action: e.target.value })}>{acts(m).map(a => <option key={a} value={a}>{a[0].toUpperCase() + a.slice(1)}</option>)}</select></label>
          {m.action === 'fit' && <label className="fld"><span>Vehicle</span><select className="in" value={m.vehicle_id} onChange={e => setM({ ...m, vehicle_id: e.target.value })}><Opt list={L?.vehicles} none="Choose…" /></select></label>}
          {['fit', 'rotate'].includes(m.action) && <label className="fld"><span>Position</span><input className="in" value={m.position} placeholder="FL, FR, RLO, RLI, RRI, RRO, SPARE" onChange={e => setM({ ...m, position: e.target.value })} /></label>}
          {['fit', 'rotate', 'remove'].includes(m.action) && <label className="fld"><span>Odometer</span><input className="in" value={m.odometer} placeholder="vehicle's reading" onChange={e => setM({ ...m, odometer: e.target.value })} /></label>}
          {m.action === 'retread' && <label className="fld"><span>Retread Cost ₹</span><input className="in" value={m.cost} onChange={e => setM({ ...m, cost: e.target.value })} /></label>}
          <label className="fld"><span>Date</span><DateInput className="in" value={m.date} onChange={e => setM({ ...m, date: e.target.value })} /></label></div> : null}
        <div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Action</th><th>Vehicle</th><th className="num">Km</th><th className="num">Cost</th></tr></thead><tbody>{(hist ?? []).map((h: any, i: number) => <tr key={i}><td>{ddmmyyyy(h.date)}</td><td>{h.action}</td><td className="mono">{h.reg_no ?? ''} {h.position ?? ''}</td><td className="num">{h.km || ''}</td><td className="num">{amt(h.cost)}</td></tr>)}</tbody></table></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setM(null)}>Close</button>{acts(m).length ? <button className="btn p" onClick={() => run(() => send('POST', `/api/fleet/tyres/${m.id}/move`, m), 'Saved')}>Save</button> : null}</div></div></div>}</div>
  </>;
}

// ---------- FCS1 ----------
function Costs(_: Ctx) {
  const [p, setP] = useState({ from: today().slice(0, 8) + '01', to: today() }); const { data } = useLoad<any>(`/api/fleet/costs?from=${p.from}&to=${p.to}`);
  const H: [string, string][] = data ? Object.entries(data.heads) as any : [];
  const exp = () => data && csv('Fleet Cost per Km', [['Vehicle', ...H.map(h => h[1]), 'Total', 'Km', 'Per Km', 'Days Used', 'Utilisation %'], ...data.rows.map((r: any) => [r.reg, ...H.map(h => r.heads[h[0]]), r.total, r.km, r.per_km ?? '', r.days_used, r.utilisation])]);
  return <>
    <Head title="Cost per Km" text="Running cost of each vehicle: fuel, service, tyres, insurance and taxes (spread over their validity), fines not recovered, trip expenses and depreciation from the fixed asset register, divided by km run. Utilisation is the share of days the vehicle ran.">
      <label className="fld"><span>From</span><DateInput className="in" value={p.from} onChange={e => setP({ ...p, from: e.target.value })} /></label><label className="fld"><span>To</span><DateInput className="in" value={p.to} onChange={e => setP({ ...p, to: e.target.value })} /></label>
      <button className="btn" onClick={exp} disabled={!data}>Export</button></Head>
    <div className="cd"><h2 data-sn="1">By Vehicle</h2><div className="tw"><table className="rp"><thead><tr><th>Vehicle</th>{H.map(([k, n]) => <th key={k} className="num">{n}</th>)}<th className="num">Total</th><th className="num">Km</th><th className="num">₹ per Km</th><th className="num">Used</th></tr></thead>
      <tbody>{data?.rows.length ? data.rows.map((r: any) => <tr key={r.vehicle_id}><td className="mono">{r.reg}<small>{KIND[r.kind]}</small></td>{H.map(([k]) => <td key={k} className="num">{amt(r.heads[k])}</td>)}<td className="num">{amt(r.total)}</td><td className="num">{km(r.km)}</td><td className="num">{r.per_km ?? ''}</td>
        <td className={'num' + (r.utilisation < 40 ? ' neg-t' : '')}>{r.utilisation}%</td></tr>) : <tr><td colSpan={H.length + 5} className="empty">{data ? 'No vehicles.' : 'Loading…'}</td></tr>}
        {data && <tr className="tot"><td>Total</td>{H.map(([k]) => <td key={k} className="num">{amt(data.totals.heads[k])}</td>)}<td className="num">{amt(data.totals.total)}</td><td className="num">{km(data.totals.km)}</td><td className="num">{data.totals.per_km ?? ''}</td><td></td></tr>}</tbody></table></div></div>
  </>;
}

// ---------- FPB1 ----------
function Post({ toast, go }: Ctx) {
  const L = useLists(); const { data: un, reload } = useLoad<any[]>('/api/fleet/unposted'); const { data: ps, reload: rp } = useLoad<any[]>('/api/fleet/postings');
  const [pickd, setPick] = useState<string[]>([]); const [x, setX] = useState({ date: today(), credit_ledger_id: '' }); const [msg, setMsg] = useState('');
  const key = (i: any) => `${i.kind}:${i.id}`; const chosen = (un ?? []).filter(i => pickd.includes(key(i))); const total = chosen.reduce((s, i) => s + i.amount, 0);
  const post = async () => { setMsg(''); try { const r = await send('POST', '/api/fleet/post', { ...x, items: chosen.map(i => ({ kind: i.kind, id: i.id })) }); toast(`Posted: ${r.vouchers.map((v: any) => v.number + (v.approval ? ' (waits for approval)' : '')).join(', ')}`); setPick([]); reload(); rp(); } catch (e: any) { setMsg(e.message); } };
  const gstJob = chosen.find(i => i.note === 'gst_credit');
  return <>
    <Head title="Post to Books" text="Fleet costs not yet in the accounts. Each goes to its expense ledger with the vehicle's cost centre; one voucher per paying account: cash or bank as a payment, a supplier or the driver's advance account as a journal. Advances and cash returned by drivers are posted too.">
      <button className="btn" onClick={() => setPick(pickd.length ? [] : (un ?? []).map(key))} disabled={!un?.length}>{pickd.length ? 'Clear' : 'Tick All'}</button>
      <button className="btn p" onClick={post} disabled={!chosen.length}>Post {chosen.length || ''}</button></Head>
    <div className="cd"><div className="fg"><label className="fld"><span>Voucher Date</span><DateInput className="in" value={x.date} onChange={e => setX({ ...x, date: e.target.value })} /></label>
      <label className="fld"><span>Paid From (Where Not Given)</span><select className="in" value={x.credit_ledger_id} onChange={e => setX({ ...x, credit_ledger_id: e.target.value })}><option value="">Choose…</option>{[...(L?.money ?? []), ...(L?.suppliers ?? [])].map((l: any) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label></div>
      <p className="note">Chosen: {chosen.length}, ₹{amt(total) || '0'}.{gstJob ? ` ${gstJob.what} has GST you can claim: book the workshop's bill in Purchase Bill (PI01) instead.` : ''}</p><Err msg={msg} /></div>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Not Yet in Books</h2><div className="tw"><table className="rp"><thead><tr><th></th><th>Date</th><th>Vehicle</th><th>What</th><th>Paid Through</th><th className="num">Amount</th></tr></thead>
      <tbody>{un?.length ? un.map(i => <tr key={key(i)} className="click" onClick={() => setPick(pickd.includes(key(i)) ? pickd.filter(y => y !== key(i)) : [...pickd, key(i)])}><td><input type="checkbox" aria-label={'post ' + i.what} checked={pickd.includes(key(i))} readOnly /></td>
        <td>{ddmmyyyy(i.date)}</td><td className="mono">{i.reg ?? ''}</td><td>{i.what}{i.note === 'gst_credit' ? <small className="neg-t">book as Purchase Bill</small> : null}</td><td>{i.ledger ?? <small>as chosen above</small>}</td><td className="num">{amt(i.amount)}</td></tr>)
        : <tr><td colSpan={6} className="empty">{un ? 'Everything is in the books.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="2">Posted</h2><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Voucher</th><th className="num">Entries</th><th className="num">Amount</th></tr></thead>
        <tbody>{ps?.length ? ps.map(p => <tr key={p.id}><td>{ddmmyyyy(p.date)}</td><td className="mono">{p.voucher ?? ''}<small>{p.status ?? ''}</small></td><td className="num">{p.items}</td><td className="num">{amt(p.amount)}</td></tr>) : <tr><td colSpan={4} className="empty">{ps ? 'Nothing posted yet.' : 'Loading…'}</td></tr>}</tbody></table></div>
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => go('CR01')}>Cost Centre Report</button></div></div></div></div>
  </>;
}
