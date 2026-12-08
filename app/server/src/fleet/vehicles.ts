// FLT-01 vehicles: register with ownership, capacity, fuel, expected mileage, links to cost centre, fixed asset, vehicle loan and van godown;
// odometer history; driver assignment history. FLT-02 drivers: licence and medical validity, employee and login link, scorecard.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import type { Books } from './books.ts';
import { fleetDb } from './common.ts';
import { addDays, docStatus, isDate, r1, r2, regNo, showReg } from './core.ts';

const KINDS = ['truck', 'lcv', 'van', 'car', 'two_wheeler', 'bus', 'tractor', 'forklift', 'other'], FUELS = ['diesel', 'petrol', 'cng', 'electric', 'lpg', 'hybrid'];
const n = (v: any) => v === '' || v == null ? null : Number(v);

export function registerFleetVehicles(app: FastifyInstance, db: pg.Pool, B: Books) {
  const F = fleetDb(db);
  const vehicles = async (c: string, id?: string) => {
    const on = todayIst(), m0 = on.slice(0, 8) + '01';
    const rows = (await db.query(`select v.id, v.reg_no, v.kind, v.make, v.model, v.year, v.fuel, v.seats, v.tank_litres::float tank_litres, v.expected_kmpl::float expected_kmpl, v.capacity_kg::float capacity_kg,
        v.ownership, v.owner_name, v.chassis_no, v.engine_no, v.branch_id, v.cost_centre_id, cc.name cost_centre, v.asset_id, a.code asset_code, v.borrowing_id, b.lender loan, v.van_godown_id, g.name van_godown,
        v.driver_id, d.name driver, v.odometer::float odometer, to_char(v.odometer_on,'YYYY-MM-DD') odometer_on, v.status, to_char(v.sold_on,'YYYY-MM-DD') sold_on, v.note,
        coalesce((select max(o.reading) - min(o.reading) from fleet_odometer o where o.vehicle_id = v.id and o.on_date >= $3),0)::float km_month,
        (select count(*)::int from fleet_document x where x.vehicle_id = v.id and x.renewed_by is null and x.valid_to is not null and x.valid_to <= $2::date + 30) docs_due,
        (select count(*)::int from fleet_document x where x.vehicle_id = v.id and x.renewed_by is null and x.valid_to < $2::date) docs_expired,
        (select count(*)::int from fleet_job j where j.vehicle_id = v.id and j.status = 'open') open_jobs,
        (select count(*)::int from fleet_defect x where x.vehicle_id = v.id and x.status = 'open') open_defects
      from fleet_vehicle v left join fleet_driver d on d.id = v.driver_id left join cost_centre cc on cc.id = v.cost_centre_id left join asset a on a.id = v.asset_id
        left join borrowing b on b.id = v.borrowing_id left join godown g on g.id = v.van_godown_id
      where v.company_id = $1 ${id ? 'and v.id = $4' : ''} order by v.status = 'sold', v.reg_no`, id ? [c, on, m0, id] : [c, on, m0])).rows;
    return rows.map((v: any) => ({ ...v, reg: showReg(v.reg_no) }));
  };
  app.get('/api/fleet/vehicles', h(async (req) => vehicles(companyOf(req))));
  app.get('/api/fleet/vehicles/:id', h(async (req) => { const c = companyOf(req); const v = (await vehicles(c, req.params.id).catch(() => []))[0]; if (!v) throw new Bad('No vehicle like that', 404);
    const [odo, asg] = await Promise.all([
      db.query(`select to_char(on_date,'YYYY-MM-DD') date, reading::float reading, source from fleet_odometer where vehicle_id = $1 order by on_date desc, reading desc limit 30`, [v.id]),
      db.query(`select a.id, d.name driver, to_char(a.from_date,'YYYY-MM-DD') from_date, to_char(a.to_date,'YYYY-MM-DD') to_date from fleet_assignment a left join fleet_driver d on d.id = a.driver_id where a.vehicle_id = $1 order by a.from_date desc`, [v.id])]);
    return { ...v, readings: odo.rows, assignments: asg.rows, dispatches: await B.dispatchesFor(c, v.reg_no), van_days: await B.vanDaysFor(c, v.van_godown_id) }; }));
  app.get('/api/fleet/lists', h(async (req) => { const c = companyOf(req);
    const [l, vs, ds] = await Promise.all([B.lists(c), db.query(`select id, reg_no, kind, status, driver_id, odometer::float odometer from fleet_vehicle where company_id = $1 and status <> 'sold' order by reg_no`, [c]),
      db.query(`select id, name from fleet_driver where company_id = $1 and active order by name`, [c])]);
    return { ...l, vehicles: vs.rows.map((v: any) => ({ ...v, reg: showReg(v.reg_no) })), drivers: ds.rows }; }));

  const clean = async (req: any, c: string, b: any, old?: any) => {
    const reg = regNo(b.reg_no); if (!reg) throw new Bad('Give the registration number like MH 15 AB 1234');
    const kind = KINDS.includes(b.kind) ? b.kind : 'truck', fuel = FUELS.includes(b.fuel) ? b.fuel : 'diesel';
    const year = n(b.year); if (year != null && !(Number.isInteger(year) && year >= 1950 && year <= 2100)) throw new Bad('Year of make looks wrong');
    const seats = n(b.seats); if (seats != null && !(Number.isInteger(seats) && seats >= 1 && seats <= 100)) throw new Bad('Seats must be a whole number');
    for (const [k, w] of [['tank_litres', 'Tank size'], ['expected_kmpl', 'Expected mileage'], ['capacity_kg', 'Capacity']] as const) { const x = n(b[k]); if (x != null && !(x > 0)) throw new Bad(`${w} must be more than 0`); }
    const own = ['owned', 'leased', 'hired'].includes(b.ownership) ? b.ownership : 'owned'; if (own !== 'owned' && !str(b.owner_name)) throw new Bad(`Give the ${own === 'leased' ? 'lessor' : "vehicle owner's"} name`);
    const chk = async (table: string, id: any, what: string) => { if (id && !(await db.query(`select 1 from ${table} where id = $1 and company_id = $2`, [id, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad(`No ${what} like that`); return id || null; };
    const branch = await chk('branch', b.branch_id, 'branch'), asset = await chk('asset', b.asset_id, 'fixed asset'), loan = await chk('borrowing', b.borrowing_id, 'loan'), god = await chk('godown', b.van_godown_id, 'godown');
    let cc = await chk('cost_centre', b.cost_centre_id, 'cost centre');
    if (!cc && b.make_cost_centre !== false && !old?.cost_centre_id) cc = await B.vehicleCostCentre(req, c, showReg(reg));
    else if (!cc && old?.cost_centre_id && b.cost_centre_id === undefined) cc = old.cost_centre_id;
    const status = ['active', 'in_shop', 'idle', 'sold'].includes(b.status) ? b.status : 'active'; const sold = status === 'sold' ? (isDate(b.sold_on) ? b.sold_on : todayIst()) : null;
    return { reg, vals: [reg, kind, str(b.make) || null, str(b.model) || null, year, fuel, seats, n(b.tank_litres), n(b.expected_kmpl), n(b.capacity_kg), own, str(b.owner_name) || null, str(b.chassis_no) || null, str(b.engine_no) || null,
      branch, cc, asset, loan, god, status, sold, str(b.note, 1000) || null] };
  };
  const dup = (reg: string) => (e: any) => { if (e.code === '23505') throw new Bad(`${showReg(reg)} is already in the fleet`, 409); throw e; };
  app.post('/api/fleet/vehicles', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {}; const x = await clean(req, c, b);
    const odo = n(b.odometer) ?? 0; if (!(odo >= 0)) throw new Bad('Odometer cannot be below 0');
    const id = (await db.query(`insert into fleet_vehicle (company_id, reg_no, kind, make, model, year, fuel, seats, tank_litres, expected_kmpl, capacity_kg, ownership, owner_name, chassis_no, engine_no,
        branch_id, cost_centre_id, asset_id, borrowing_id, van_godown_id, status, sold_on, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23) returning id`, [c, ...x.vals]).catch(dup(x.reg))).rows[0].id;
    if (odo > 0) await F.reading(c, id, isDate(b.odometer_on) ? b.odometer_on : todayIst(), odo, 'manual');
    if (b.driver_id) { const d = await F.driver(c, b.driver_id); await db.query(`update fleet_vehicle set driver_id = $2 where id = $1`, [id, d!.id]); await db.query(`insert into fleet_assignment (company_id, vehicle_id, driver_id, from_date) values ($1,$2,$3,$4)`, [c, id, d!.id, todayIst()]); }
    await audit(db, req, 'fleet_vehicle', id, 'insert', null, { reg_no: x.reg }); return { id, reg: showReg(x.reg) }; }));
  app.put('/api/fleet/vehicles/:id', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const old = await F.vehicle(c, req.params.id); const x = await clean(req, c, req.body || {}, old);
    await db.query(`update fleet_vehicle set reg_no=$3, kind=$4, make=$5, model=$6, year=$7, fuel=$8, seats=$9, tank_litres=$10, expected_kmpl=$11, capacity_kg=$12, ownership=$13, owner_name=$14, chassis_no=$15, engine_no=$16,
        branch_id=$17, cost_centre_id=$18, asset_id=$19, borrowing_id=$20, van_godown_id=$21, status=$22, sold_on=$23, note=$24 where id = $1 and company_id = $2`, [old.id, c, ...x.vals]).catch(dup(x.reg));
    await audit(db, req, 'fleet_vehicle', old.id, 'update', { reg_no: old.reg_no, status: old.status }, { reg_no: x.reg, status: x.vals[19] }); return { ok: true }; }));
  app.post('/api/fleet/vehicles/:id/odometer', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const v = await F.vehicle(c, req.params.id); const b: any = req.body || {};
    const date = isDate(b.date) ? b.date : todayIst(); if (date > todayIst()) throw new Bad('The date is in the future'); const r = Number(b.reading); if (!(r >= 0)) throw new Bad('Give the reading');
    const prev = (await db.query(`select max(reading)::float m from fleet_odometer where vehicle_id = $1 and on_date <= $2`, [v.id, date])).rows[0].m;
    if (prev != null && r < prev && !b.reset) throw new Bad(`${r} is below the earlier reading ${prev}. If the meter was replaced, tick "Meter changed"`);
    if (b.reset) await db.query(`update fleet_vehicle set odometer = $2, odometer_on = $3 where id = $1`, [v.id, r, date]);
    await F.reading(c, v.id, date, r, 'manual'); await audit(db, req, 'fleet_vehicle', v.id, 'update', { odometer: v.odometer }, { odometer: r, date, reset: !!b.reset }); return { ok: true }; }));
  app.post('/api/fleet/vehicles/:id/assign', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const v = await F.vehicle(c, req.params.id); const b: any = req.body || {};
    const d = await F.driver(c, b.driver_id); if (d && !d.active) throw new Bad(`${d.name} is not active`); const from = isDate(b.from_date) ? b.from_date : todayIst();
    if (d?.id === v.driver_id) throw new Bad('That driver already has this vehicle');
    const last = (await db.query(`select to_char(from_date,'YYYY-MM-DD') f from fleet_assignment where vehicle_id = $1 and to_date is null`, [v.id])).rows[0]; if (last && last.f > from) throw new Bad(`The present driver has it from ${last.f}`);
    await db.query(`update fleet_assignment set to_date = greatest(from_date, $2::date - 1) where vehicle_id = $1 and to_date is null`, [v.id, from]);
    if (d) { await db.query(`update fleet_assignment set to_date = greatest(from_date, $3::date - 1) where driver_id = $1 and company_id = $2 and to_date is null`, [d.id, c, from]); await db.query(`update fleet_vehicle set driver_id = null where driver_id = $1 and company_id = $2`, [d.id, c]);
      await db.query(`insert into fleet_assignment (company_id, vehicle_id, driver_id, from_date) values ($1,$2,$3,$4)`, [c, v.id, d.id, from]); }
    await db.query(`update fleet_vehicle set driver_id = $2 where id = $1`, [v.id, d?.id ?? null]);
    await audit(db, req, 'fleet_vehicle', v.id, 'update', { driver_id: v.driver_id }, { driver_id: d?.id ?? null, from }); return { ok: true }; }));

  // ---------- FLT-02 drivers ----------
  const drivers = async (c: string) => { const on = todayIst(), y = addDays(on, -365);
    const rows = (await db.query(`select d.id, d.name, d.employee_id, e.code employee_code, d.user_id, u.email login, d.phone, d.licence_no, d.licence_class, to_char(d.licence_expiry,'YYYY-MM-DD') licence_expiry, d.hazardous, d.badge_no,
        to_char(d.medical_expiry,'YYYY-MM-DD') medical_expiry, to_char(d.joined_on,'YYYY-MM-DD') joined_on, d.advance_ledger_id, d.active, d.note,
        (select v.reg_no from fleet_vehicle v where v.driver_id = d.id limit 1) vehicle,
        coalesce((select sum(case when t.kind in ('advance','recovery','paid_out') then t.amount else -t.amount end) from fleet_driver_txn t where t.driver_id = d.id),0)::float balance,
        (select count(*)::int from fleet_trip t where t.driver_id = d.id and t.status = 'closed' and t.start_on >= $2) trips,
        coalesce((select sum(t.end_odo - t.start_odo) from fleet_trip t where t.driver_id = d.id and t.status = 'closed' and t.start_on >= $2),0)::float km,
        (select count(*)::int from fleet_challan x where x.driver_id = d.id and x.date >= $2) challans,
        (select count(*)::int from fleet_incident x where x.driver_id = d.id and x.date >= $2) incidents,
        (select count(*)::int from fleet_fuel f where f.driver_id = d.id and f.date >= $2 and cardinality(f.flags) > 0) fuel_flags,
        (select count(*)::int from fleet_inspection i where i.driver_id = d.id and i.at >= $2) inspections
      from fleet_driver d left join employee e on e.id = d.employee_id left join app_user u on u.id = d.user_id where d.company_id = $1 order by d.active desc, d.name`, [c, y])).rows;
    return rows.map((d: any) => { const lic = docStatus(d.licence_expiry, on, false), med = docStatus(d.medical_expiry, on, false);
      // Score out of 100: starts at 100; each challan -5, each incident -15, each fuel flag -3; floor 0.
      const score = Math.max(0, 100 - d.challans * 5 - d.incidents * 15 - d.fuel_flags * 3);
      return { ...d, vehicle: d.vehicle ? showReg(d.vehicle) : null, balance: r2(d.balance), km: r1(d.km), licence: lic, medical: med, score }; }); };
  app.get('/api/fleet/drivers', h(async (req) => drivers(companyOf(req))));
  const cleanD = async (c: string, b: any) => { const name = str(b.name); if (!name) throw new Bad("Give the driver's name");
    const emp = b.employee_id ? (await db.query(`select id from employee where id = $1 and company_id = $2`, [b.employee_id, c]).catch(() => ({ rows: [] }))).rows[0]?.id : null; if (b.employee_id && !emp) throw new Bad('No employee like that');
    let user: string | null = null; if (b.login) { user = (await db.query(`select u.id from app_user u join user_company uc on uc.user_id = u.id where uc.company_id = $1 and lower(u.email) = lower($2)`, [c, str(b.login)])).rows[0]?.id ?? null; if (!user) throw new Bad(`No login ${str(b.login)} in this company: add the user first (Settings › Users)`); }
    for (const k of ['licence_expiry', 'medical_expiry', 'joined_on']) if (b[k] && !isDate(b[k])) throw new Bad('A date is not right');
    const lic = str(b.licence_no).toUpperCase().replace(/\s+/g, '') || null; if (lic && !/^[A-Z]{2}[0-9A-Z\-]{6,18}$/.test(lic)) throw new Bad('Licence number looks wrong (like MH1420110012345)');
    return [name, emp, user, str(b.phone) || null, lic, str(b.licence_class) || null, b.licence_expiry || null, !!b.hazardous, str(b.badge_no) || null, b.medical_expiry || null, b.joined_on || null, b.active !== false, str(b.note, 1000) || null]; };
  const dupD = (e: any) => { if (e.code === '23505') throw new Bad(/user/.test(e.constraint || '') ? 'That login is already linked to another driver' : 'There is already a driver with that name', 409); throw e; };
  app.post('/api/fleet/drivers', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const v = await cleanD(c, req.body || {});
    const id = (await db.query(`insert into fleet_driver (company_id, name, employee_id, user_id, phone, licence_no, licence_class, licence_expiry, hazardous, badge_no, medical_expiry, joined_on, active, note)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`, [c, ...v]).catch(dupD)).rows[0].id;
    await audit(db, req, 'fleet_driver', id, 'insert', null, { name: v[0] }); return { id }; }));
  app.put('/api/fleet/drivers/:id', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const d = await F.driver(c, req.params.id, true); const v = await cleanD(c, req.body || {});
    await db.query(`update fleet_driver set name=$3, employee_id=$4, user_id=$5, phone=$6, licence_no=$7, licence_class=$8, licence_expiry=$9, hazardous=$10, badge_no=$11, medical_expiry=$12, joined_on=$13, active=$14, note=$15 where id = $1 and company_id = $2`, [d!.id, c, ...v]).catch(dupD);
    if (v[11] === false) { await db.query(`update fleet_assignment set to_date = $2 where driver_id = $1 and to_date is null`, [d!.id, todayIst()]); await db.query(`update fleet_vehicle set driver_id = null where driver_id = $1`, [d!.id]); }
    await audit(db, req, 'fleet_driver', d!.id, 'update', { name: d!.name }, { name: v[0], active: v[11] }); return { ok: true }; }));
}
