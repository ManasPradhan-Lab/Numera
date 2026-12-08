// FLT-04 fuel: fill log with odometer, litres, rate, payment mode and bill photo; mileage by the full-tank method against the vehicle's
// expected km per litre; checks on every fill (odometer going back, more than the tank, two fills a day, low mileage, odd rate);
// pump or fuel-card statement import matched to the log.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { fleetDb, upload } from './common.ts';
import { RATE_BAND, addDays, daysBetween, fuelFlags, isDate, mileage, r1, r2, regNo, showReg, type Fill } from './core.ts';

const MODES = ['cash', 'card', 'credit', 'fastag', 'company_pump', 'driver'];

/** Checks and saves one fill (office, driver's phone or statement import). Returns its id and the checks it raised. */
export async function saveFill(db: pg.Pool, c: string, user: string | null, b: any, source: 'office' | 'driver' | 'import') {
  const F = fleetDb(db); const v = await F.vehicle(c, b.vehicle_id); if (v.status === 'sold') throw new Bad(`${showReg(v.reg_no)} is sold`);
  const d = await F.driver(c, b.driver_id ?? v.driver_id);
  const date = isDate(b.date) ? b.date : todayIst(); if (date > todayIst()) throw new Bad('The date is in the future');
  const odo = Number(b.odometer); if (!(odo > 0)) throw new Bad('Give the odometer reading at the pump');
  const litres = Number(b.litres); if (!(litres > 0) || litres > 2000) throw new Bad('Give the litres (or kg for CNG)');
  let rate = b.rate === '' || b.rate == null ? NaN : Number(b.rate), amount = b.amount === '' || b.amount == null ? NaN : Number(b.amount);
  if (isNaN(rate) && isNaN(amount)) throw new Bad('Give the rate or the amount');
  if (isNaN(amount)) amount = r2(litres * rate); if (isNaN(rate)) rate = r2(amount / litres);
  if (!(amount >= 0) || !(rate >= 0)) throw new Bad('Amount cannot be below 0');
  if (Math.abs(r2(litres * rate) - amount) > Math.max(2, amount * 0.01)) throw new Bad(`Litres × rate is ₹${r2(litres * rate)}, not ₹${amount}`);
  const mode = MODES.includes(b.pay_mode) ? b.pay_mode : (source === 'driver' ? 'driver' : 'cash');
  const photo = upload(b.photo);
  const earlier: Fill[] = (await db.query(`select id, to_char(date,'YYYY-MM-DD') date, odometer::float odometer, litres::float litres, amount::float amount, full_tank from fleet_fuel where vehicle_id = $1 order by odometer`, [v.id])).rows;
  const full = b.full_tank !== false;
  const kmpl = full ? (mileage([...earlier.filter(e => e.odometer <= odo), { id: 'new', date, odometer: odo, litres, amount, full_tank: true }]).filter(m => m.id === 'new')[0]?.kmpl ?? null) : null;
  const flags = fuelFlags({ date, odometer: odo, litres, rate }, v, earlier, kmpl, RATE_BAND[v.fuel]);
  const id = (await db.query(`insert into fleet_fuel (company_id, vehicle_id, driver_id, date, odometer, litres, rate, amount, full_tank, station, pay_mode, bill_no, photo, photo_mime, source, flags, created_by)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) returning id`, [c, v.id, d?.id ?? null, date, odo, litres, rate, amount, full, str(b.station) || null, mode, str(b.bill_no) || null,
    photo?.data ?? null, photo?.mime ?? null, source, flags, user])).rows[0].id;
  if (!flags.some(f => /below the last fill/.test(f))) await F.reading(c, v.id, date, odo, 'fuel', id);
  return { id, flags, kmpl, amount };
}

export function registerFleetFuel(app: FastifyInstance, db: pg.Pool) {
  const range = (q: any) => { const to = isDate(q?.to) ? q.to : todayIst(); const from = isDate(q?.from) ? q.from : addDays(to, -30); return { from, to }; };
  app.get('/api/fleet/fuel', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const { from, to } = range(q); const args: any[] = [c, from, to];
    if (q.vehicle_id) args.push(q.vehicle_id);
    return (await db.query(`select f.id, f.vehicle_id, v.reg_no, f.driver_id, d.name driver, to_char(f.date,'YYYY-MM-DD') date, f.odometer::float odometer, f.litres::float litres, f.rate::float rate, f.amount::float amount,
        f.full_tank, f.station, f.pay_mode, f.bill_no, f.photo is not null has_photo, f.source, f.flags, f.voucher_id, vo.number voucher
      from fleet_fuel f join fleet_vehicle v on v.id = f.vehicle_id left join fleet_driver d on d.id = f.driver_id left join voucher vo on vo.id = f.voucher_id
      where f.company_id = $1 and f.date between $2 and $3 ${q.vehicle_id ? 'and f.vehicle_id = $4' : ''} order by f.date desc, f.odometer desc limit 1000`, args)).rows.map((x: any) => ({ ...x, reg: showReg(x.reg_no) })); }));
  app.post('/api/fleet/fuel', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const r = await saveFill(db, c, (req as any).user?.id ?? null, req.body || {}, 'office');
    await audit(db, req, 'fleet_fuel', r.id, 'insert', null, { amount: r.amount, flags: r.flags }); return r; }));
  app.delete('/api/fleet/fuel/:id', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req);
    const x = (await db.query(`select id, voucher_id, vehicle_id from fleet_fuel where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!x) throw new Bad('No fill like that', 404);
    if (x.voucher_id) throw new Bad('This fill is in the books: cancel that voucher first');
    await db.query(`delete from fleet_odometer where ref_id = $1`, [x.id]); await db.query(`delete from fleet_fuel where id = $1`, [x.id]);
    await db.query(`update fleet_vehicle set odometer = coalesce((select max(reading) from fleet_odometer where vehicle_id = $1), 0) where id = $1`, [x.vehicle_id]);
    await audit(db, req, 'fleet_fuel', x.id, 'delete', null, null); return { ok: true }; }));
  app.get('/api/fleet/fuel/:id/photo', async (req: any, reply) => { let c: string; try { c = companyOf(req); } catch { return reply.code(403).send({ error: 'Sign in' }); }
    const r = (await db.query(`select photo, photo_mime from fleet_fuel where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!r?.photo) return reply.code(404).send({ error: 'No photo' }); return reply.header('content-type', r.photo_mime).header('x-content-type-options', 'nosniff').send(r.photo); });

  /** Mileage by vehicle for a period: stretches between full fills that end inside it. */
  app.get('/api/fleet/mileage', h(async (req) => { const c = companyOf(req); const { from, to } = range(req.query); const q: any = req.query || {};
    const vs = (await db.query(`select id, reg_no, kind, fuel, expected_kmpl::float expected_kmpl from fleet_vehicle where company_id = $1 and status <> 'sold' and fuel <> 'electric' order by reg_no`, [c])).rows;
    const fills = (await db.query(`select id, vehicle_id, to_char(date,'YYYY-MM-DD') date, odometer::float odometer, litres::float litres, amount::float amount, full_tank, cardinality(flags) nflags from fleet_fuel where company_id = $1 and date <= $2 order by odometer`, [c, to])).rows;
    const rows = vs.map((v: any) => { const mine = fills.filter((f: any) => f.vehicle_id === v.id); const st = mileage(mine).filter(m => m.date >= from && m.date <= to);
      const km = r1(st.reduce((s, m) => s + m.km, 0)), lit = r2(st.reduce((s, m) => s + m.litres, 0)), cost = r2(st.reduce((s, m) => s + m.cost_per_km * m.km, 0));
      const inP = mine.filter((f: any) => f.date >= from && f.date <= to); const kmpl = lit > 0 ? r2(km / lit) : null;
      return { vehicle_id: v.id, reg: showReg(v.reg_no), kind: v.kind, fuel: v.fuel, expected_kmpl: v.expected_kmpl, km, litres: lit, kmpl, fuel_per_km: km > 0 ? r2(cost / km) : null,
        variance_pct: kmpl != null && v.expected_kmpl ? Math.round((kmpl / v.expected_kmpl - 1) * 100) : null, fills: inP.length, spent: r2(inP.reduce((s: number, f: any) => s + f.amount, 0)),
        flagged: inP.filter((f: any) => f.nflags > 0).length, stretches: q.vehicle_id === v.id ? st : undefined }; });
    return { from, to, rows }; }));

  /** Pump or fuel-card statement: each line matched to a fill of the same vehicle within a day and 2% of the litres; lines with an
   *  odometer and no match are added as fills; fills paid by card or on credit that the statement does not show are listed. */
  app.post('/api/fleet/fuel/import', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {};
    const lines = Array.isArray(b.rows) ? b.rows.slice(0, 2000) : []; if (!lines.length) throw new Bad('No statement lines');
    const vs = new Map((await db.query(`select id, reg_no from fleet_vehicle where company_id = $1`, [c])).rows.map((v: any) => [v.reg_no, v.id]));
    let from = '9999-12-31', to = '0000-01-01'; const matched: any[] = [], added: any[] = [], unmatched: any[] = []; const used = new Set<string>();
    for (const [i, l] of lines.entries()) { const reg = regNo(l.reg_no); const vid = reg ? vs.get(reg) : undefined; const date = isDate(l.date) ? l.date : null; const lit = Number(l.litres), amt = Number(l.amount);
      if (!vid || !date || !(lit > 0)) { unmatched.push({ line: i + 1, ...l, why: !vid ? 'Vehicle not in the fleet' : !date ? 'Date not right' : 'Litres missing' }); continue; }
      if (date < from) from = date; if (date > to) to = date;
      const m = (await db.query(`select id from fleet_fuel where vehicle_id = $1 and date between $2::date - 1 and $2::date + 1 and abs(litres - $3) <= $3 * 0.02 and not (id = any($4::uuid[])) order by abs(date - $2::date), abs(litres - $3) limit 1`, [vid, date, lit, [...used]])).rows[0];
      if (m) { used.add(m.id); if (str(l.bill_no)) await db.query(`update fleet_fuel set bill_no = coalesce(bill_no, $2) where id = $1`, [m.id, str(l.bill_no)]); matched.push({ line: i + 1, fill_id: m.id }); continue; }
      if (Number(l.odometer) > 0) { try { const r = await saveFill(db, c, (req as any).user?.id ?? null, { vehicle_id: vid, date, odometer: l.odometer, litres: lit, amount: amt > 0 ? amt : undefined, rate: amt > 0 ? undefined : l.rate,
          station: l.station, bill_no: l.bill_no, pay_mode: MODES.includes(b.pay_mode) ? b.pay_mode : 'card', full_tank: l.full_tank !== false }, 'import'); used.add(r.id); added.push({ line: i + 1, fill_id: r.id, flags: r.flags }); }
        catch (e: any) { unmatched.push({ line: i + 1, ...l, why: e.message }); } continue; }
      unmatched.push({ line: i + 1, ...l, why: 'No fill in the log and no odometer to add one' }); }
    const missing = from <= to ? (await db.query(`select f.id, v.reg_no, to_char(f.date,'YYYY-MM-DD') date, f.litres::float litres, f.amount::float amount from fleet_fuel f join fleet_vehicle v on v.id = f.vehicle_id
      where f.company_id = $1 and f.date between $2 and $3 and f.pay_mode = $4 and not (f.id = any($5::uuid[])) order by f.date`, [c, from, to, MODES.includes(b.pay_mode) ? b.pay_mode : 'card', [...used]])).rows.map((x: any) => ({ ...x, reg: showReg(x.reg_no) })) : [];
    await audit(db, req, 'fleet_fuel', c, 'insert', null, { lines: lines.length, matched: matched.length, added: added.length });
    return { matched: matched.length, added, unmatched, missing, days: from <= to ? daysBetween(from, to) + 1 : 0 }; }));
}
