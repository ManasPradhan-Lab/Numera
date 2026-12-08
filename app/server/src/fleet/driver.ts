// FLT-09 the driver's phone (Drive tab of the phone app): the driver's vehicle, documents to carry, today's inspection, start and end a
// trip, add trip expenses, fuel with a bill photo, report a defect, and the running advance account. Any login linked to a driver
// (directly, or through the employee record) may use it, for the vehicle assigned to that driver only.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, todayIst } from '../routes/common.ts';
import type { Books } from './books.ts';
import { saveFill } from './fuel.ts';
import { CHECKLIST, saveDefect, saveInspection } from './service.ts';
import { docStatus, DOC_KINDS, r2, showReg } from './core.ts';
import { TRIP_HEADS } from './trips.ts';

type TripApi = { open: (req: any, c: string, b: any) => Promise<any>; close: (req: any, c: string, t: any, b: any) => Promise<any>; addExpense: (c: string, t: any, b: any) => Promise<string>; tripOf: (c: string, id: string) => Promise<any> };

export function registerFleetDriver(app: FastifyInstance, db: pg.Pool, B: Books, T: TripApi) {
  /** The signed-in user's driver record and vehicle; 403 when fleet is off or the login is not a driver. */
  const me = async (req: any, quiet = false) => { const c = companyOf(req);
    // Switched off: the phone's own check answers "no driver" (the Drive tab hides); every action is refused.
    if (!(await B.moduleOn(c, 'fleet'))) { if (quiet) return { c, d: null, v: null }; throw new Bad('Fleet is not switched on for this company', 403); }
    const emp = await B.employeeOfUser(c, req.user.id);
    const d = (await db.query(`select id, name, advance_ledger_id, to_char(licence_expiry,'YYYY-MM-DD') licence_expiry, to_char(medical_expiry,'YYYY-MM-DD') medical_expiry from fleet_driver
      where company_id = $1 and active and (user_id = $2 or ($3::uuid is not null and employee_id = $3)) order by user_id = $2 desc limit 1`, [c, req.user.id, emp ?? null])).rows[0];
    if (!d) return { c, d: null, v: null };
    const v = (await db.query(`select id, reg_no, kind, fuel, odometer::float odometer, status from fleet_vehicle where driver_id = $1 and company_id = $2`, [d.id, c])).rows[0] ?? null;
    return { c, d, v }; };
  const need = async (req: any) => { const m = await me(req); if (!m.d) throw new Bad('Your login is not linked to a driver: the office links it in Fleet › Drivers (FDV1)', 403); if (!m.v) throw new Bad('No vehicle is given to you now: ask the office', 400); return m as { c: string; d: any; v: any }; };
  // Driver actions are written with the driver's login; mustEdit is not asked because a driver usually has the Employee role.
  app.get('/api/fleet-driver/me', h(async (req) => { const { c, d, v } = await me(req, true); if (!d) return { driver: null };
    const on = todayIst();
    const [trip, docs, insp, bal, fills, defects] = await Promise.all([
      v ? db.query(`select id, number, from_place, to_place, purpose, to_char(start_on,'YYYY-MM-DD') start_on, start_odo::float start_odo, coalesce((select sum(amount) from fleet_trip_expense e where e.trip_id = t.id and e.paid_by = 'driver'),0)::float spent
        from fleet_trip t where vehicle_id = $1 and status = 'open'`, [v.id]) : { rows: [] },
      v ? db.query(`select kind, number, to_char(valid_to,'YYYY-MM-DD') valid_to from fleet_document where vehicle_id = $1 and renewed_by is null order by valid_to nulls last`, [v.id]) : { rows: [] },
      v ? db.query(`select all_ok from fleet_inspection where vehicle_id = $1 and at::date = $2 order by at desc limit 1`, [v.id, on]) : { rows: [] },
      db.query(`select coalesce(sum(case when kind in ('advance','recovery','paid_out') then amount else -amount end),0)::float b from fleet_driver_txn where driver_id = $1`, [d.id]),
      v ? db.query(`select to_char(date,'YYYY-MM-DD') date, litres::float litres, amount::float amount, flags from fleet_fuel where vehicle_id = $1 order by date desc, odometer desc limit 5`, [v.id]) : { rows: [] },
      v ? db.query(`select description, severity, status from fleet_defect where vehicle_id = $1 and status in ('open','job') order by reported_at desc`, [v.id]) : { rows: [] }]);
    // What the driver has spent on the open trip is on his account only when the trip closes; show it as pending.
    const open = trip.rows[0] ?? null;
    return { driver: { id: d.id, name: d.name, licence: docStatus(d.licence_expiry, on, false), licence_expiry: d.licence_expiry, medical_expiry: d.medical_expiry },
      vehicle: v ? { ...v, reg: showReg(v.reg_no) } : null, trip: open, docs: docs.rows.map((x: any) => ({ ...x, name: DOC_KINDS[x.kind], ...docStatus(x.valid_to, on, false) })),
      inspected_today: insp.rows[0] ? (insp.rows[0].all_ok ? 'ok' : 'issues') : null, checklist: CHECKLIST, heads: TRIP_HEADS,
      balance: r2(bal.rows[0].b - (open?.spent ?? 0)), fills: fills.rows, defects: defects.rows }; }));
  app.post('/api/fleet-driver/inspection', h(async (req) => { const { c, d, v } = await need(req); const r = await saveInspection(db, c, { ...(req.body || {}), vehicle_id: v.id }, d.id);
    await audit(db, req, 'fleet_inspection', r.id, 'insert', null, { all_ok: r.all_ok }); return r; }));
  app.post('/api/fleet-driver/defect', h(async (req) => { const { c, d, v } = await need(req); const id = await saveDefect(db, c, { ...(req.body || {}), vehicle_id: v.id }, d.id);
    await audit(db, req, 'fleet_defect', id, 'insert', null, { by: 'driver' }); return { id }; }));
  app.post('/api/fleet-driver/fuel', h(async (req) => { const { c, d, v } = await need(req); const b: any = req.body || {};
    const r = await saveFill(db, c, (req as any).user.id, { ...b, vehicle_id: v.id, driver_id: d.id, pay_mode: ['driver', 'card', 'credit', 'fastag'].includes(b.pay_mode) ? b.pay_mode : 'driver', date: todayIst() }, 'driver');
    const t = (await db.query(`select id from fleet_trip where vehicle_id = $1 and status = 'open'`, [v.id])).rows[0]; if (t) await db.query(`update fleet_fuel set trip_id = $2 where id = $1`, [r.id, t.id]);
    await audit(db, req, 'fleet_fuel', r.id, 'insert', null, { by: 'driver', flags: r.flags }); return r; }));
  app.post('/api/fleet-driver/trip/start', h(async (req) => { const { c, d, v } = await need(req); const b: any = req.body || {};
    return T.open(req, c, { vehicle_id: v.id, driver_id: d.id, start_on: todayIst(), start_odo: b.start_odo, from_place: b.from_place, to_place: b.to_place, purpose: b.purpose }); }));
  const myTrip = async (req: any) => { const m = await need(req); const t = (await db.query(`select id from fleet_trip where vehicle_id = $1 and status = 'open'`, [m.v.id])).rows[0]; if (!t) throw new Bad('No trip is open'); return { ...m, t: await T.tripOf(m.c, t.id) }; };
  app.post('/api/fleet-driver/trip/expense', h(async (req) => { const { c, t } = await myTrip(req); const b: any = req.body || {};
    const id = await T.addExpense(c, t, { head: b.head, amount: b.amount, note: b.note, paid_by: 'driver' }); await audit(db, req, 'fleet_trip', t.id, 'update', null, { by: 'driver', head: b.head, amount: b.amount }); return { id }; }));
  app.post('/api/fleet-driver/trip/end', h(async (req) => { const { c, t } = await myTrip(req); const b: any = req.body || {};
    return T.close(req, c, t, { end_on: todayIst(), end_odo: b.end_odo, note: b.note }); }));
}
