// LOG-01..03 Logistics: transporters with freight rates by destination and vehicle, freight bills checked against trips and short-delivery
// claims (LOG-01); dispatch planning: invoices and challans not yet sent, grouped by place, loaded onto a vehicle within its capacity,
// with the expected freight and e-way bill gaps (LOG-02); proof of delivery per drop with receiver, time and photo, and shortage claims (LOG-03).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from './common.ts';
import { setting } from './settings.ts';

const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const isStamp = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?$/.test(v) && !isNaN(Date.parse(v.replace(' ', 'T') + 'Z'));
const stamp = (v: string) => v.replace(' ', 'T').slice(0, 16);
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const nowIst = () => new Date(Date.now() + 330 * 6e4).toISOString().slice(0, 16);
const kg = (n: number) => `${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })} kg`;
const PHOTO_MAX = 2 * 1024 * 1024;

export type Rate = { transporter_id: string; to_place: string; vehicle_type: string; basis: string; rate: number; min_charge: number; valid_from: string; valid_to: string | null };
/** Freight for a trip: the transporter's rate to the place on the date, the exact vehicle type before a rate for any vehicle; per kg has a minimum. */
export function freightFor(rates: Rate[], transporter: string, place: string, vehicle: string, weight: number, on: string) {
  const ok = rates.filter(r => r.transporter_id === transporter && r.to_place.trim().toLowerCase() === (place || '').trim().toLowerCase() && r.valid_from <= on && (!r.valid_to || r.valid_to >= on) && (r.vehicle_type === vehicle || r.vehicle_type === ''));
  const r = ok.sort((a, b) => (b.vehicle_type === vehicle ? 1 : 0) - (a.vehicle_type === vehicle ? 1 : 0) || b.valid_from.localeCompare(a.valid_from))[0]; if (!r) return null;
  return { amount: r.basis === 'per_trip' ? r2(r.rate) : r2(Math.max(r.min_charge, r.rate * weight)), basis: r.basis, rate: r.rate };
}

export function registerLogistics(app: FastifyInstance, db: pg.Pool) {
  const next = async (c: string, insert: (n: string) => Promise<string>) => {
    for (let k = 0; k < 5; k++) { const n = 'DL/' + String(+(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from dispatch where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0');
      try { return { id: await insert(n), number: n }; } catch (e: any) { if (e.code !== '23505') throw e; } }
    throw new Bad('Could not number the trip: try again', 409); };

  // ---------- LOG-01 transporters, rates, weights ----------
  const transporters = async (c: string) => (await db.query(`select t.id, t.name, t.ledger_id, l.name ledger, t.trans_id, t.contact, t.phone, t.active,
      (select count(*)::int from freight_rate r where r.transporter_id = t.id and (r.valid_to is null or r.valid_to >= current_date)) rates,
      (select count(*)::int from dispatch d where d.transporter_id = t.id and d.status <> 'cancelled' and d.date > current_date - 90) trips
    from transporter t left join ledger l on l.id = t.ledger_id where t.company_id = $1 order by t.active desc, t.name`, [c])).rows;
  const tOf = async (c: string, id: any) => { const t = id ? (await db.query(`select id, name, ledger_id, active from transporter where id = $1 and company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0] : null; if (!t) throw new Bad('Choose the transporter'); return t; };
  app.get('/api/logistics/transporters', h(async (req) => transporters(companyOf(req))));
  const cleanT = async (c: string, b: any) => { const name = str(b.name); if (!name) throw new Bad('Give the transporter name');
    if (b.ledger_id && !(await db.query(`select 1 from ledger where id = $1 and company_id = $2`, [b.ledger_id, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('No ledger like that');
    const tid = str(b.trans_id)?.toUpperCase() || null; if (tid && !/^[0-9]{2}[A-Z0-9]{13}$/.test(tid)) throw new Bad('Transporter id is the 15-character GSTIN or e-way bill enrolment number');
    return [name, b.ledger_id || null, tid, str(b.contact) || null, str(b.phone) || null, b.active !== false]; };
  app.post('/api/logistics/transporters', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const v = await cleanT(c, req.body || {});
    const r = (await db.query(`insert into transporter (company_id, name, ledger_id, trans_id, contact, phone, active) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, ...v]).catch(e => { if (e.code === '23505') throw new Bad(`${v[0]} is already a transporter`, 409); throw e; })).rows[0];
    await audit(db, req, 'transporter', r.id, 'insert', null, { name: v[0] }); return { id: r.id }; }));
  app.put('/api/logistics/transporters/:id', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const t = await tOf(c, req.params.id); const v = await cleanT(c, req.body || {});
    await db.query(`update transporter set name=$3, ledger_id=$4, trans_id=$5, contact=$6, phone=$7, active=$8 where id = $1 and company_id = $2`, [t.id, c, ...v]).catch(e => { if (e.code === '23505') throw new Bad(`${v[0]} is already a transporter`, 409); throw e; });
    await audit(db, req, 'transporter', t.id, 'update', null, { name: v[0] }); return { ok: true }; }));
  const rates = async (c: string): Promise<(Rate & { id: string; transporter: string; from_place: string })[]> => (await db.query(`select r.id, r.transporter_id, t.name transporter, r.from_place, r.to_place, r.vehicle_type, r.basis, r.rate::float rate, r.min_charge::float min_charge,
      to_char(r.valid_from,'YYYY-MM-DD') valid_from, to_char(r.valid_to,'YYYY-MM-DD') valid_to from freight_rate r join transporter t on t.id = r.transporter_id where r.company_id = $1 order by t.name, r.to_place, r.vehicle_type, r.valid_from desc`, [c])).rows;
  app.get('/api/logistics/rates', h(async (req) => rates(companyOf(req))));
  app.post('/api/logistics/rates', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {}; const t = await tOf(c, b.transporter_id);
    const from = str(b.from_place), to = str(b.to_place); if (!from || !to) throw new Bad('Give the from and to places'); const rate = +b.rate; if (!(rate > 0)) throw new Bad('Give the rate');
    const vf = isDate(b.valid_from) ? b.valid_from : todayIst(); if (b.valid_to && (!isDate(b.valid_to) || b.valid_to < vf)) throw new Bad('Valid-to must be on or after valid-from');
    const r = (await db.query(`insert into freight_rate (company_id, transporter_id, from_place, to_place, vehicle_type, basis, rate, min_charge, valid_from, valid_to) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [c, t.id, from, to, str(b.vehicle_type) || '', b.basis === 'per_kg' ? 'per_kg' : 'per_trip', rate, Math.max(0, +b.min_charge || 0), vf, b.valid_to || null])).rows[0];
    await audit(db, req, 'freight_rate', r.id, 'insert', null, { transporter: t.name, to, rate }); return { id: r.id }; }));
  app.delete('/api/logistics/rates/:id', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req);
    const r = await db.query(`delete from freight_rate where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rowCount: 0 })); if (!r.rowCount) throw new Bad('No rate like that', 404);
    await audit(db, req, 'freight_rate', req.params.id, 'delete', null, null); return { ok: true }; }));
  app.get('/api/logistics/item-weights', h(async (req) => (await db.query(`select i.id item_id, i.name, i.uqc, w.kg::float kg from item i left join item_weight w on w.item_id = i.id where i.company_id = $1 and not i.is_service order by i.name`, [companyOf(req)])).rows));
  app.put('/api/logistics/item-weights', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const list = Array.isArray(req.body) ? req.body : [req.body || {}]; let n = 0;
    for (const w of list) { if (!w?.item_id) continue; if (!(await db.query(`select 1 from item where id = $1 and company_id = $2`, [w.item_id, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('No item like that');
      if (w.kg === '' || w.kg == null || +w.kg === 0) await db.query(`delete from item_weight where item_id = $1`, [w.item_id]);
      else { if (!(+w.kg > 0)) throw new Bad('Weight must be more than 0'); await db.query(`insert into item_weight (item_id, company_id, kg) values ($1,$2,$3) on conflict (item_id) do update set kg = excluded.kg`, [w.item_id, c, +w.kg]); } n++; }
    return { saved: n }; }));

  // ---------- LOG-02 dispatch planning ----------
  /** Documents that leave with goods: posted sales invoices and open delivery challans, with weight from item weights, place and value. */
  const docs = async (c: string, from: string, to: string, ids?: { v: string[]; d: string[] }) => {
    const filt = ids ? `and v.id = any($2::uuid[])` : `and v.date between $2 and $3 and not exists (select 1 from dispatch_stop s join dispatch d on d.id = s.dispatch_id where s.voucher_id = v.id and d.status <> 'cancelled')`;
    const filtD = ids ? `and t.id = any($2::uuid[])` : `and t.date between $2 and $3 and not exists (select 1 from dispatch_stop s join dispatch d on d.id = s.dispatch_id where s.trade_doc_id = t.id and d.status <> 'cancelled')`;
    const args = ids ? [c, ids.v] : [c, from, to]; const argsD = ids ? [c, ids.d] : [c, from, to];
    const v = (await db.query(`select 'invoice' kind, v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, v.party_ledger_id party_id, l.name party, coalesce(nullif(l.contact->>'city',''), st.name) place,
        coalesce((select sum(vi.qty * vi.factor * w.kg) from voucher_item vi join item_weight w on w.item_id = vi.item_id where vi.voucher_id = v.id),0)::float weight,
        coalesce((select count(*) from voucher_item vi left join item_weight w on w.item_id = vi.item_id join item i on i.id = vi.item_id where vi.voucher_id = v.id and w.item_id is null and not i.is_service),0)::int unweighed,
        coalesce((select sum(vl.dr) from voucher_line vl where vl.voucher_id = v.id and vl.ledger_id = v.party_ledger_id),0)::float value,
        exists (select 1 from ewaybill e where e.voucher_id = v.id and e.status = 'active') ewb
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id and vt.base_type = 'sales' join ledger l on l.id = v.party_ledger_id left join state st on st.code = l.state_code
      where v.company_id = $1 and v.status = 'posted' and exists (select 1 from voucher_item vi join item i on i.id = vi.item_id where vi.voucher_id = v.id and not i.is_service) ${filt}`, args)).rows;
    const d = (await db.query(`select 'challan' kind, t.id, t.number, to_char(t.date,'YYYY-MM-DD') date, t.party_ledger_id party_id, l.name party, coalesce(nullif(l.contact->>'city',''), st.name) place,
        coalesce((select sum(tl.qty * tl.factor * w.kg) from trade_doc_line tl join item_weight w on w.item_id = tl.item_id where tl.doc_id = t.id),0)::float weight,
        coalesce((select count(*) from trade_doc_line tl left join item_weight w on w.item_id = tl.item_id where tl.doc_id = t.id and w.item_id is null),0)::int unweighed,
        coalesce((t.doc->>'total')::numeric, (select sum(tl.taxable) from trade_doc_line tl where tl.doc_id = t.id), 0)::float value,
        exists (select 1 from ewaybill e where e.trade_doc_id = t.id and e.status = 'active') ewb
      from trade_doc t join ledger l on l.id = t.party_ledger_id left join state st on st.code = l.state_code
      where t.company_id = $1 and t.kind = 'delivery_challan' and t.status <> 'cancelled' ${filtD}`, argsD)).rows;
    return [...v, ...d].map((x: any) => ({ ...x, weight: r2(x.weight) })).sort((a, b) => (a.place || '').localeCompare(b.place || '') || a.date.localeCompare(b.date)); };
  app.get('/api/logistics/pending', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const to = isDate(q.to) ? q.to : todayIst(); const from = isDate(q.from) ? q.from : addDays(to, -30);
    const list = await docs(c, from, to); const by = new Map<string, any>();
    for (const x of list) { const k = x.place || 'Place not known'; const g = by.get(k) ?? { place: k, docs: 0, weight: 0, value: 0 }; g.docs++; g.weight = r2(g.weight + x.weight); g.value = r2(g.value + x.value); by.set(k, g); }
    return { from, to, docs: list, places: [...by.values()].sort((a, b) => b.weight - a.weight) }; }));

  const dispatches = async (c: string, id?: string) => {
    const ds = (await db.query(`select d.id, d.number, to_char(d.date,'YYYY-MM-DD') date, d.from_place, d.route, d.transporter_id, t.name transporter, d.vehicle_type, d.vehicle_no, d.driver, d.capacity_kg::float capacity_kg, d.lr_no,
        d.freight_expected::float freight_expected, d.status, to_char(d.dispatched_at,'YYYY-MM-DD"T"HH24:MI') dispatched_at, d.cancel_reason,
        (select b.bill_no from freight_bill b where d.id = any(b.dispatch_ids)) freight_bill
      from dispatch d left join transporter t on t.id = d.transporter_id where d.company_id = $1 ${id ? 'and d.id = $2' : ''} order by d.date desc, d.number desc limit 300`, id ? [c, id] : [c])).rows;
    if (!ds.length) return [];
    const stops = (await db.query(`select s.id, s.dispatch_id, s.seq, s.voucher_id, s.trade_doc_id, coalesce(v.number, t.number) doc, case when s.voucher_id is not null then 'invoice' else 'challan' end kind, s.party_id, l.name party, s.place,
        s.weight_kg::float weight_kg, s.packages, s.value::float value, s.pod_status, to_char(s.pod_at,'YYYY-MM-DD"T"HH24:MI') pod_at, s.received_by, s.pod_note, s.short_value::float short_value, s.pod_photo is not null has_photo
      from dispatch_stop s left join voucher v on v.id = s.voucher_id left join trade_doc t on t.id = s.trade_doc_id left join ledger l on l.id = s.party_id where s.dispatch_id = any($1::uuid[]) order by s.seq`, [ds.map((d: any) => d.id)])).rows;
    return ds.map((d: any) => { const st = stops.filter((s: any) => s.dispatch_id === d.id); const w = r2(st.reduce((a: number, s: any) => a + s.weight_kg, 0));
      return { ...d, stops: st, weight: w, value: r2(st.reduce((a: number, s: any) => a + s.value, 0)), load_pct: d.capacity_kg ? Math.round(w / d.capacity_kg * 100) : null,
        pods_pending: st.filter((s: any) => s.pod_status === 'pending').length, short_value: r2(st.reduce((a: number, s: any) => a + s.short_value, 0)) }; }); };
  const dOf = async (c: string, id: string) => { const d = (await dispatches(c, id).catch(() => []))[0]; if (!d) throw new Bad('No trip like that', 404); return d; };
  app.get('/api/logistics/dispatches', h(async (req) => dispatches(companyOf(req))));
  app.get('/api/logistics/dispatches/:id', h(async (req) => dOf(companyOf(req), req.params.id)));
  /** Check and price a load: documents free to go, weights, capacity, freight expected to the last drop. */
  const plan = async (c: string, b: any, self?: string) => {
    const date = isDate(b.date) ? b.date : todayIst(); const t = b.transporter_id ? await tOf(c, b.transporter_id) : null; if (t && !t.active) throw new Bad(`${t.name} is not in use`);
    const list = (Array.isArray(b.stops) ? b.stops : []).filter((s: any) => s?.voucher_id || s?.trade_doc_id); if (!list.length) throw new Bad('Choose the invoices or challans to load');
    const found = await docs(c, '1900-01-01', '2999-12-31', { v: list.filter((s: any) => s.voucher_id).map((s: any) => s.voucher_id), d: list.filter((s: any) => s.trade_doc_id).map((s: any) => s.trade_doc_id) });
    const stops: any[] = [];
    for (const [i, s] of list.entries()) { const x = found.find((f: any) => f.id === (s.voucher_id || s.trade_doc_id)); if (!x) throw new Bad('One of the documents is not a posted sales invoice or delivery challan');
      const on = (await db.query(`select d.number from dispatch_stop s join dispatch d on d.id = s.dispatch_id where (s.voucher_id = $1 or s.trade_doc_id = $1) and d.status <> 'cancelled' and d.id <> coalesce($2::uuid, '00000000-0000-0000-0000-000000000000')`, [x.id, self ?? null])).rows[0];
      if (on) throw new Bad(`${x.number} is already on trip ${on.number}`); if (stops.some(y => y.id === x.id)) throw new Bad(`${x.number} is chosen twice`);
      const w = s.weight_kg === '' || s.weight_kg == null ? x.weight : +s.weight_kg; if (!(w >= 0)) throw new Bad(`Give the weight of ${x.number}`);
      if (x.date > date) throw new Bad(`${x.number} is dated ${x.date}, after the trip date ${date}`);
      stops.push({ ...x, seq: i + 1, weight_kg: r2(w), packages: +s.packages > 0 ? Math.round(+s.packages) : null, place: str(s.place) || x.place }); }
    const weight = r2(stops.reduce((a, s) => a + s.weight_kg, 0)); const cap = +b.capacity_kg > 0 ? +b.capacity_kg : null;
    if (cap && weight > cap) throw new Bad(`Load ${kg(weight)} is over the vehicle's ${kg(cap)}: take some documents off or use a bigger vehicle`);
    const last = stops[stops.length - 1].place; const fr = t ? freightFor(await rates(c), t.id, last, str(b.vehicle_type) || '', weight, date) : null;
    const limit = Number(await setting(db, c, 'gst.eway_limit') ?? 50000) || 50000;
    const warnings = [...stops.filter(s => s.value > limit && !s.ewb).map(s => `${s.number} (₹${s.value.toLocaleString('en-IN')}) has no e-way bill`), ...stops.filter(s => s.unweighed && s.weight_kg === 0).map(s => `${s.number} has items with no weight set`),
      ...(t && !fr ? [`No freight rate from ${t.name} to ${last}${str(b.vehicle_type) ? ` for ${b.vehicle_type}` : ''}`] : [])];
    const fromPlace = str(b.from_place) || (await db.query(`select coalesce(nullif(address->>'city',''), st.name) p from company co left join state st on st.code = co.state_code where co.id = $1`, [c]).catch(() => ({ rows: [{ p: null }] }))).rows[0]?.p || 'Works';
    return { date, t, stops, weight, cap, freight: fr?.amount ?? null, warnings, from_place: fromPlace, route: str(b.route) || [...new Set(stops.map(s => s.place).filter(Boolean))].join(' - ') }; };
  app.post('/api/logistics/plan', h(async (req) => { const c = companyOf(req); const p = await plan(c, req.body || {}); return { weight: p.weight, freight: p.freight, warnings: p.warnings, route: p.route, stops: p.stops.length }; }));
  const saveStops = async (id: string, stops: any[]) => { await db.query(`delete from dispatch_stop where dispatch_id = $1`, [id]);
    for (const s of stops) await db.query(`insert into dispatch_stop (dispatch_id, seq, voucher_id, trade_doc_id, party_id, place, weight_kg, packages, value) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [id, s.seq, s.kind === 'invoice' ? s.id : null, s.kind === 'challan' ? s.id : null, s.party_id, s.place, s.weight_kg, s.packages, s.value]); };
  app.post('/api/logistics/dispatches', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {}; const p = await plan(c, b);
    const r = await next(c, async n => (await db.query(`insert into dispatch (company_id, number, date, from_place, route, transporter_id, vehicle_type, vehicle_no, driver, capacity_kg, lr_no, freight_expected, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`, [c, n, p.date, p.from_place, p.route, p.t?.id ?? null, str(b.vehicle_type) || '', str(b.vehicle_no)?.toUpperCase().replace(/\s+/g, '') || null, str(b.driver) || null, p.cap, str(b.lr_no) || null, p.freight, req.user?.id])).rows[0].id);
    await saveStops(r.id, p.stops); await audit(db, req, 'dispatch', r.id, 'insert', null, { number: r.number, stops: p.stops.length, weight: p.weight });
    return { ...r, weight: p.weight, freight: p.freight, warnings: p.warnings }; }));
  app.put('/api/logistics/dispatches/:id', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const d = await dOf(c, req.params.id); if (d.status !== 'planned') throw new Bad('Only a planned trip can be changed');
    const b: any = { ...d, ...(req.body || {}) }; const p = await plan(c, b, d.id);
    await db.query(`update dispatch set date=$2, from_place=$3, route=$4, transporter_id=$5, vehicle_type=$6, vehicle_no=$7, driver=$8, capacity_kg=$9, lr_no=$10, freight_expected=$11 where id = $1`,
      [d.id, p.date, p.from_place, p.route, p.t?.id ?? null, str(b.vehicle_type) || '', str(b.vehicle_no)?.toUpperCase().replace(/\s+/g, '') || null, str(b.driver) || null, p.cap, str(b.lr_no) || null, p.freight]);
    await saveStops(d.id, p.stops); await audit(db, req, 'dispatch', d.id, 'update', null, { stops: p.stops.length }); return { weight: p.weight, freight: p.freight, warnings: p.warnings }; }));
  // Vehicle leaves: transporter, vehicle number and LR needed; e-way bills must be in place for consignments over the limit.
  app.post('/api/logistics/dispatches/:id/dispatch', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const d = await dOf(c, req.params.id); const b: any = req.body || {};
    if (d.status !== 'planned') throw new Bad(`The trip is ${d.status}`); const veh = str(b.vehicle_no ?? d.vehicle_no)?.toUpperCase().replace(/\s+/g, ''); if (!d.transporter_id) throw new Bad('Choose the transporter first');
    if (!veh || !/^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$/.test(veh)) throw new Bad('Give the vehicle number, like MH12AB1234'); const lr = str(b.lr_no ?? d.lr_no); if (!lr) throw new Bad('Give the LR (consignment note) number');
    const p = await plan(c, d, d.id); const ewb = p.warnings.filter(w => w.includes('e-way bill')); if (ewb.length && !b.override) throw new Bad(`Make the e-way bills first: ${ewb.join('; ')}`);
    const why = ewb.length ? str(b.override_reason) : ''; if (ewb.length && !why) throw new Bad('Give the reason for sending without e-way bills');
    const at = isStamp(b.at) ? stamp(b.at) : nowIst(); if (at > nowIst()) throw new Bad('The vehicle cannot leave in the future'); if (at.slice(0, 10) < String(d.date).slice(0, 10)) throw new Bad('The vehicle cannot leave before the trip date');
    await db.query(`update dispatch set status = 'dispatched', vehicle_no = $2, lr_no = $3, dispatched_at = $4, driver = coalesce($5, driver) where id = $1`, [d.id, veh, lr, at, str(b.driver) || null]);
    await audit(db, req, 'dispatch', d.id, 'update', { status: 'planned' }, { status: 'dispatched', vehicle: veh, ...(why ? { without_eway_bill: ewb, override_reason: why } : {}) }); return { ok: true }; }));
  app.post('/api/logistics/dispatches/:id/cancel', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const d = await dOf(c, req.params.id); const why = str(req.body?.reason);
    if (['delivered', 'cancelled'].includes(d.status)) throw new Bad(`The trip is ${d.status}`); if (!why) throw new Bad('Give the reason'); if (d.stops.some((s: any) => s.pod_status !== 'pending')) throw new Bad('Deliveries are already confirmed on this trip');
    if (d.freight_bill) throw new Bad(`The trip is on freight bill ${d.freight_bill}`);
    await db.query(`update dispatch set status = 'cancelled', cancel_reason = $2 where id = $1`, [d.id, why]); await audit(db, req, 'dispatch', d.id, 'cancel', null, { reason: why }); return { ok: true }; }));

  // ---------- LOG-03 proof of delivery ----------
  app.post('/api/logistics/stops/:id/pod', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {};
    const s = (await db.query(`select s.*, d.status dstatus, d.id did, to_char(d.dispatched_at,'YYYY-MM-DD"T"HH24:MI') dispatched_at from dispatch_stop s join dispatch d on d.id = s.dispatch_id where s.id = $1 and d.company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!s) throw new Bad('No delivery like that', 404); if (s.dstatus !== 'dispatched') throw new Bad(s.dstatus === 'planned' ? 'The vehicle has not left yet' : `The trip is ${s.dstatus}`);
    const status = ['delivered', 'short', 'refused'].includes(b.status) ? b.status : null; if (!status) throw new Bad('Choose delivered, short or refused');
    const by = str(b.received_by); if (status !== 'refused' && !by) throw new Bad('Give the name of the person who received the goods');
    const at = isStamp(b.at) ? stamp(b.at) : nowIst(); if (s.dispatched_at && at < s.dispatched_at) throw new Bad('Delivery cannot be before the vehicle left'); if (at > nowIst()) throw new Bad('Delivery cannot be in the future');
    const note = str(b.note); if (status !== 'delivered' && !note) throw new Bad(status === 'short' ? 'Say what was short or damaged' : 'Say why the goods were refused');
    const short = status === 'short' ? r2(+b.short_value || 0) : 0; if (status === 'short' && !(short > 0)) throw new Bad('Give the value short or damaged, to claim from the transporter'); if (short > +s.value) throw new Bad('The claim cannot be more than the consignment value');
    let photo: Buffer | null = null, mime: string | null = null;
    if (b.photo) { const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(b.photo)); if (!m) throw new Bad('The photo must be a JPEG, PNG or WebP image'); photo = Buffer.from(m[2], 'base64'); mime = m[1]; if (photo.length > PHOTO_MAX) throw new Bad('The photo is over 2 MB'); }
    await db.query(`update dispatch_stop set pod_status = $2, received_by = $3, pod_at = $4, pod_note = $5, short_value = $6, pod_photo = coalesce($7, pod_photo), pod_mime = coalesce($8, pod_mime) where id = $1`, [s.id, status, by || null, at, note || null, short, photo, mime]);
    const left = +(await db.query(`select count(*)::int n from dispatch_stop where dispatch_id = $1 and pod_status = 'pending'`, [s.did])).rows[0].n;
    if (!left) await db.query(`update dispatch set status = 'delivered' where id = $1`, [s.did]);
    await audit(db, req, 'dispatch_stop', s.id, 'update', null, { pod: status, short }); return { ok: true, trip_delivered: !left }; }));
  app.get('/api/logistics/stops/:id/photo', async (req: any, reply) => { const c = companyOf(req);
    const r = (await db.query(`select s.pod_photo, s.pod_mime from dispatch_stop s join dispatch d on d.id = s.dispatch_id where s.id = $1 and d.company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!r?.pod_photo) return reply.code(404).send({ error: 'No photo' }); return reply.header('content-type', r.pod_mime).header('x-content-type-options', 'nosniff').send(r.pod_photo); });

  // ---------- LOG-01 freight bills ----------
  const bills = async (c: string) => (await db.query(`select b.id, b.transporter_id, t.name transporter, b.bill_no, to_char(b.bill_date,'YYYY-MM-DD') bill_date, b.amount::float amount, b.expected::float expected, b.claims::float claims, b.status, b.note, b.decided_by,
      (select array_agg(d.number order by d.number) from dispatch d where d.id = any(b.dispatch_ids)) trips,
      coalesce(b.voucher_id, (select v.id from voucher v where v.company_id = b.company_id and v.party_ledger_id = t.ledger_id and lower(v.ref_no) = lower(b.bill_no) and v.status = 'posted' limit 1)) voucher_id,
      (select v.number from voucher v where v.id = coalesce(b.voucher_id, (select v2.id from voucher v2 where v2.company_id = b.company_id and v2.party_ledger_id = t.ledger_id and lower(v2.ref_no) = lower(b.bill_no) and v2.status = 'posted' limit 1))) booked_as
    from freight_bill b join transporter t on t.id = b.transporter_id where b.company_id = $1 order by b.bill_date desc, b.bill_no`, [c])).rows
    .map((b: any) => ({ ...b, difference: r2(b.amount - b.expected), payable: r2(b.amount - b.claims) }));
  app.get('/api/logistics/freight-bills', h(async (req) => bills(companyOf(req))));
  app.post('/api/logistics/freight-bills', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {}; const t = await tOf(c, b.transporter_id);
    const no = str(b.bill_no); if (!no) throw new Bad('Give the bill number'); if (!isDate(b.bill_date)) throw new Bad('Give the bill date'); const amount = r2(+b.amount); if (!(amount > 0)) throw new Bad('Give the bill amount');
    const ids: string[] = Array.isArray(b.dispatch_ids) ? [...new Set<string>(b.dispatch_ids)] : []; if (!ids.length) throw new Bad('Choose the trips the bill is for');
    const ds = (await dispatches(c)).filter((d: any) => ids.includes(d.id)); if (ds.length !== ids.length) throw new Bad('One of the trips was not found');
    for (const d of ds) { if (d.transporter_id !== t.id) throw new Bad(`${d.number} went with ${d.transporter ?? 'no transporter'}, not ${t.name}`); if (!['dispatched', 'delivered'].includes(d.status)) throw new Bad(`${d.number} has not left`);
      if (d.freight_bill) throw new Bad(`${d.number} is already on bill ${d.freight_bill}`); }
    const expected = r2(ds.reduce((a: number, d: any) => a + (d.freight_expected ?? 0), 0)); const claims = r2(ds.reduce((a: number, d: any) => a + d.short_value, 0));
    const r = (await db.query(`insert into freight_bill (company_id, transporter_id, bill_no, bill_date, amount, dispatch_ids, expected, claims, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [c, t.id, no, b.bill_date, amount, ids, expected, claims, str(b.note) || null]).catch(e => { if (e.code === '23505') throw new Bad(`Bill ${no} of ${t.name} is already entered`, 409); throw e; })).rows[0];
    await audit(db, req, 'freight_bill', r.id, 'insert', null, { transporter: t.name, bill_no: no, amount, expected }); return { id: r.id, expected, claims, difference: r2(amount - expected), payable: r2(amount - claims) }; }));
  // Approve when the bill matches the rates (within 1%), or with a note; dispute otherwise.
  app.post('/api/logistics/freight-bills/:id/:act', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const act = req.params.act; if (!['approve', 'dispute'].includes(act)) throw new Bad('No action like that', 404);
    const b = (await bills(c)).find((x: any) => x.id === req.params.id); if (!b) throw new Bad('No freight bill like that', 404); if (b.status === 'approved') throw new Bad('Already approved');
    const note = str(req.body?.note); const off = Math.abs(b.difference) > Math.max(1, b.expected * 0.01);
    if (act === 'dispute' && !note) throw new Bad('Say what is disputed'); if (act === 'approve' && off && !note) throw new Bad(`The bill is ₹${b.difference.toLocaleString('en-IN')} ${b.difference > 0 ? 'over' : 'under'} the agreed rates: give a note to approve it anyway`);
    await db.query(`update freight_bill set status = $2, note = coalesce($3, note), decided_by = $4, voucher_id = coalesce(voucher_id, $5) where id = $1`, [b.id, act === 'approve' ? 'approved' : 'disputed', note || null, req.user?.name || req.user?.email || 'User', b.voucher_id]);
    await audit(db, req, 'freight_bill', b.id, 'update', { status: b.status }, { status: act === 'approve' ? 'approved' : 'disputed' }); return { ok: true }; }));

  app.get('/api/logistics/summary', h(async (req) => { const c = companyOf(req); const ds = await dispatches(c); const p = await docs(c, addDays(todayIst(), -30), todayIst()); const bs = await bills(c);
    const stale = addDays(todayIst(), -3);
    return { pending_docs: p.length, planned: ds.filter((d: any) => d.status === 'planned').length, in_transit: ds.filter((d: any) => d.status === 'dispatched').length,
      pods_overdue: ds.filter((d: any) => d.status === 'dispatched' && (d.dispatched_at ?? d.date) < stale).reduce((a: number, d: any) => a + d.pods_pending, 0),
      claims_open: r2(ds.filter((d: any) => !d.freight_bill).reduce((a: number, d: any) => a + d.short_value, 0)), bills_disputed: bs.filter((b: any) => b.status === 'disputed').length, bills_to_check: bs.filter((b: any) => b.status === 'checked').length }; }));
}
