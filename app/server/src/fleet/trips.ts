// FLT-05 trips: trip sheets (start and end odometer, route, driver, purpose), made by hand or from a logistics dispatch or a van sales day;
// trip expenses (toll, parking, loading, allowance, police/RTO...) paid by the driver, the company or FASTag; FASTag statement import matched
// to trips; the driver's running account (advances, expenses, cash returned, fines recovered) and profit on hired-out trips.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import type { Books } from './books.ts';
import { fleetDb } from './common.ts';
import { addDays, isDate, r1, r2, regNo, showReg } from './core.ts';

export const TRIP_HEADS: Record<string, string> = { toll: 'Toll', parking: 'Parking', loading: 'Loading / Unloading', driver_allowance: 'Driver Allowance (Bhatta)', police_rto: 'Police / RTO', repair: 'Road Repair', food: 'Food and Stay', other: 'Other' };
const money = (v: any, what = 'Amount') => { const x = Number(v); if (!(x > 0) || !Number.isFinite(x)) throw new Bad(`Give the ${what.toLowerCase()}`); return r2(x); };
const balanceSql = `coalesce(sum(case when kind in ('advance','recovery','paid_out') then amount else -amount end),0)::float`;

export function registerFleetTrips(app: FastifyInstance, db: pg.Pool, B: Books) {
  const F = fleetDb(db);
  const trips = async (c: string, f: { id?: string; status?: string; vehicle?: string; driver?: string } = {}) => {
    const args: any[] = [c]; let w = '';
    if (f.id) { args.push(f.id); w += ` and t.id = $${args.length}`; } if (f.status) { args.push(f.status); w += ` and t.status = $${args.length}`; }
    if (f.vehicle) { args.push(f.vehicle); w += ` and t.vehicle_id = $${args.length}`; } if (f.driver) { args.push(f.driver); w += ` and t.driver_id = $${args.length}`; }
    const rows = (await db.query(`select t.id, t.number, t.vehicle_id, v.reg_no, t.driver_id, d.name driver, to_char(t.start_on,'YYYY-MM-DD') start_on, to_char(t.end_on,'YYYY-MM-DD') end_on, t.start_odo::float start_odo, t.end_odo::float end_odo,
        t.from_place, t.to_place, t.purpose, t.kind, t.dispatch_id, dp.number dispatch, t.van_day_id, vd.number van_day, t.customer_ledger_id, cl.name customer, t.freight::float freight, t.status, t.note,
        coalesce((select sum(e.amount) from fleet_trip_expense e where e.trip_id = t.id),0)::float expenses,
        coalesce((select sum(e.amount) from fleet_trip_expense e where e.trip_id = t.id and e.paid_by = 'driver'),0)::float by_driver,
        coalesce((select sum(x.amount) from fleet_driver_txn x where x.trip_id = t.id and x.kind = 'advance'),0)::float advance,
        coalesce((select sum(f.amount) from fleet_fuel f where f.trip_id = t.id or (f.vehicle_id = t.vehicle_id and f.trip_id is null and f.date between t.start_on and coalesce(t.end_on, t.start_on) and f.odometer between t.start_odo and coalesce(t.end_odo, t.start_odo + 100000))),0)::float fuel
      from fleet_trip t join fleet_vehicle v on v.id = t.vehicle_id left join fleet_driver d on d.id = t.driver_id left join dispatch dp on dp.id = t.dispatch_id left join van_day vd on vd.id = t.van_day_id left join ledger cl on cl.id = t.customer_ledger_id
      where t.company_id = $1 ${w} order by t.status = 'open' desc, t.start_on desc, t.number desc limit 500`, args)).rows;
    return rows.map((t: any) => { const km = t.end_odo != null ? r1(t.end_odo - t.start_odo) : null; const cost = r2(t.expenses + t.fuel);
      return { ...t, reg: showReg(t.reg_no), km, cost, cost_per_km: km ? r2(cost / km) : null, profit: t.kind === 'hired_out' ? r2(t.freight - cost) : null }; });
  };
  const tripOf = async (c: string, id: string) => { const t = (await trips(c, { id }).catch(() => []))[0]; if (!t) throw new Bad('No trip like that', 404); return t; };
  app.get('/api/fleet/trips', h(async (req) => { const q: any = req.query || {}; return trips(companyOf(req), { status: ['open', 'closed', 'cancelled'].includes(q.status) ? q.status : undefined, vehicle: q.vehicle_id, driver: q.driver_id }); }));
  app.get('/api/fleet/trips/:id', h(async (req) => { const c = companyOf(req); const t = await tripOf(c, req.params.id);
    const [ex, tx] = await Promise.all([db.query(`select e.id, e.head, e.amount::float amount, e.paid_by, e.note, e.toll_id, e.voucher_id from fleet_trip_expense e where e.trip_id = $1 order by e.created_at`, [t.id]),
      db.query(`select id, to_char(date,'YYYY-MM-DD') date, kind, amount::float amount, note, voucher_id from fleet_driver_txn where trip_id = $1 order by date, created_at`, [t.id])]);
    return { ...t, expense_lines: ex.rows, driver_txns: tx.rows }; }));
  /** Logistics dispatches and van sales days that can start a trip sheet for this vehicle. */
  app.get('/api/fleet/trip-sources/:vehicle', h(async (req) => { const c = companyOf(req); const v = await F.vehicle(c, req.params.vehicle);
    return { dispatches: await B.dispatchesFor(c, v.reg_no), van_days: await B.vanDaysFor(c, v.van_godown_id), odometer: v.odometer, driver_id: v.driver_id }; }));

  /** Opens a trip; used by the office and by the driver's phone. */
  const open = async (req: any, c: string, b: any) => {
    const v = await F.vehicle(c, b.vehicle_id); if (v.status === 'sold') throw new Bad(`${showReg(v.reg_no)} is sold`);
    if ((await db.query(`select number from fleet_trip where vehicle_id = $1 and status = 'open'`, [v.id])).rows[0]) throw new Bad(`${showReg(v.reg_no)} is already on an open trip: close it first`);
    const d = await F.driver(c, b.driver_id ?? v.driver_id); if (d && !d.active) throw new Bad(`${d.name} is not active`);
    const on = isDate(b.start_on) ? b.start_on : todayIst(); if (on > todayIst()) throw new Bad('The start date is in the future');
    const odo = b.start_odo === '' || b.start_odo == null ? v.odometer : Number(b.start_odo); if (!(odo >= 0)) throw new Bad('Give the odometer at the start');
    if (odo < v.odometer - 1 && (v.odometer_on ?? '') <= on) throw new Bad(`Start odometer ${odo} is below the vehicle's last reading ${v.odometer}`);
    let from = str(b.from_place), to = str(b.to_place) || null, purpose = str(b.purpose, 300) || null; let dispatch: string | null = null, vanDay: string | null = null;
    if (b.dispatch_id) { const x = (await B.dispatchesFor(c, v.reg_no)).find((y: any) => y.id === b.dispatch_id); if (!x) throw new Bad(`That dispatch is not on ${showReg(v.reg_no)} or already has a trip sheet`); dispatch = x.id; to = to || x.route; purpose = purpose || `Dispatch ${x.number}`; }
    if (b.van_day_id) { const x = (await B.vanDaysFor(c, v.van_godown_id)).find((y: any) => y.id === b.van_day_id); if (!x) throw new Bad('That van day is not for this vehicle or already has a trip sheet'); vanDay = x.id; purpose = purpose || `Van sales ${x.number} (${x.salesman})`; }
    if (!from) throw new Bad('Give the place the trip starts from');
    const kind = b.kind === 'hired_out' ? 'hired_out' : 'own'; const cust = kind === 'hired_out' ? await F.ledger(c, b.customer_ledger_id, 'customer') : null;
    const freight = kind === 'hired_out' ? r2(Number(b.freight) || 0) : 0; if (freight < 0) throw new Bad('Freight cannot be below 0');
    const t = await F.numbered(c, 'fleet_trip', 'FT', async n => (await db.query(`insert into fleet_trip (company_id, number, vehicle_id, driver_id, start_on, start_odo, from_place, to_place, purpose, kind, dispatch_id, van_day_id, customer_ledger_id, freight, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning id, number`, [c, n, v.id, d?.id ?? null, on, odo, from, to, purpose, kind, dispatch, vanDay, cust?.id ?? null, freight, req.user?.id ?? null])).rows[0]);
    if (Number(b.advance) > 0) { if (!d) throw new Bad('An advance needs a driver'); const led = await F.ledger(c, b.advance_ledger_id, 'cash or bank the advance is paid from'); if (!led) throw new Bad('Choose the cash or bank the advance is paid from');
      await db.query(`insert into fleet_driver_txn (company_id, driver_id, date, kind, amount, trip_id, ledger_id, note) values ($1,$2,$3,'advance',$4,$5,$6,$7)`, [c, d.id, on, money(b.advance, 'advance'), t.id, led.id, `Advance for ${t.number}`]); }
    await F.reading(c, v.id, on, odo, 'trip', t.id);
    await audit(db, req, 'fleet_trip', t.id, 'insert', null, { number: t.number, vehicle: v.reg_no }); return t;
  };
  const addExpense = async (c: string, t: any, b: any) => { if (t.status === 'cancelled') throw new Bad('The trip is cancelled');
    if (!TRIP_HEADS[b.head]) throw new Bad('Choose the expense head'); const amt = money(b.amount); const by = ['driver', 'company', 'fastag'].includes(b.paid_by) ? b.paid_by : 'driver';
    if (t.status === 'closed' && by === 'driver') throw new Bad('The trip is settled: add the driver\'s expense before closing it');
    return (await db.query(`insert into fleet_trip_expense (company_id, trip_id, head, amount, paid_by, note) values ($1,$2,$3,$4,$5,$6) returning id`, [c, t.id, b.head, amt, by, str(b.note) || null])).rows[0].id as string; };
  /** Closes a trip: end odometer, the driver's expenses go on his account, cash he returns comes off it. */
  const close = async (req: any, c: string, t: any, b: any) => { if (t.status !== 'open') throw new Bad('Only an open trip can be closed');
    const end = isDate(b.end_on) ? b.end_on : todayIst(); if (end < t.start_on) throw new Bad('The end date is before the start'); if (end > todayIst()) throw new Bad('The end date is in the future');
    const odo = Number(b.end_odo); if (!(odo >= t.start_odo)) throw new Bad(`End odometer must be at least the start (${t.start_odo})`);
    if (odo - t.start_odo > 3000 * (1 + (Date.parse(end) - Date.parse(t.start_on)) / 864e5)) throw new Bad(`${r1(odo - t.start_odo)} km is too much for the days of the trip: check the reading`);
    const ret = b.returned === '' || b.returned == null ? 0 : Number(b.returned); if (!(ret >= 0)) throw new Bad('Cash returned cannot be below 0');
    const retLed = ret > 0 ? await F.ledger(c, b.returned_ledger_id, 'cash or bank the driver returned money to') : null; if (ret > 0 && !retLed) throw new Bad('Choose the cash or bank the driver returned money to');
    const cl = await db.connect();
    try { await cl.query('begin');
      await cl.query(`update fleet_trip set status = 'closed', end_on = $2, end_odo = $3, note = coalesce($4, note) where id = $1 and status = 'open'`, [t.id, end, odo, str(b.note, 500) || null]);
      if (t.driver_id && t.by_driver > 0) await cl.query(`insert into fleet_driver_txn (company_id, driver_id, date, kind, amount, trip_id, note) values ($1,$2,$3,'expense',$4,$5,$6)`, [c, t.driver_id, end, t.by_driver, t.id, `Expenses on ${t.number}`]);
      if (t.driver_id && ret > 0) await cl.query(`insert into fleet_driver_txn (company_id, driver_id, date, kind, amount, trip_id, ledger_id, note) values ($1,$2,$3,'returned',$4,$5,$6,$7)`, [c, t.driver_id, end, r2(ret), t.id, retLed!.id, `Cash returned after ${t.number}`]);
      await cl.query('commit'); } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    await F.reading(c, t.vehicle_id, end, odo, 'trip', t.id);
    await audit(db, req, 'fleet_trip', t.id, 'close', null, { end_odo: odo, km: r1(odo - t.start_odo) });
    const bal = t.driver_id ? (await db.query(`select ${balanceSql} b from fleet_driver_txn where driver_id = $1`, [t.driver_id])).rows[0].b : 0;
    return { km: r1(odo - t.start_odo), driver_balance: r2(bal) }; };
  app.post('/api/fleet/trips', h(async (req) => { mustEdit(req, 'inv'); return open(req, companyOf(req), req.body || {}); }));
  app.post('/api/fleet/trips/:id/expenses', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const t = await tripOf(c, req.params.id); const id = await addExpense(c, t, req.body || {});
    await audit(db, req, 'fleet_trip', t.id, 'update', null, req.body); return { id }; }));
  app.delete('/api/fleet/trips/:id/expenses/:eid', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const t = await tripOf(c, req.params.id);
    const e = (await db.query(`select id, paid_by, voucher_id, toll_id from fleet_trip_expense where id = $1 and trip_id = $2`, [req.params.eid, t.id]).catch(() => ({ rows: [] }))).rows[0]; if (!e) throw new Bad('No expense like that', 404);
    if (e.voucher_id) throw new Bad('This expense is in the books'); if (t.status === 'closed' && e.paid_by === 'driver') throw new Bad('The trip is settled with the driver');
    if (e.toll_id) await db.query(`update fleet_toll set trip_id = null where id = $1`, [e.toll_id]);
    await db.query(`delete from fleet_trip_expense where id = $1`, [e.id]); await audit(db, req, 'fleet_trip', t.id, 'delete', null, { id: e.id }); return { ok: true }; }));
  app.post('/api/fleet/trips/:id/close', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); return close(req, c, await tripOf(c, req.params.id), req.body || {}); }));
  app.post('/api/fleet/trips/:id/cancel', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const t = await tripOf(c, req.params.id);
    if (t.status !== 'open') throw new Bad('Only an open trip can be cancelled');
    if ((await db.query(`select 1 from fleet_trip_expense where trip_id = $1 union all select 1 from fleet_driver_txn where trip_id = $1 and voucher_id is not null`, [t.id])).rowCount) throw new Bad('The trip has expenses or a posted advance: remove them first, or close the trip');
    await db.query(`delete from fleet_driver_txn where trip_id = $1`, [t.id]); await db.query(`update fleet_toll set trip_id = null where trip_id = $1`, [t.id]);
    await db.query(`update fleet_trip set status = 'cancelled', note = coalesce($2, note) where id = $1`, [t.id, str(req.body?.reason, 300) || null]);
    await audit(db, req, 'fleet_trip', t.id, 'cancel', null, null); return { ok: true }; }));

  // ---------- FASTag / toll statement ----------
  app.get('/api/fleet/tolls', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const to = isDate(q.to) ? q.to : todayIst(), from = isDate(q.from) ? q.from : addDays(to, -30);
    return (await db.query(`select x.id, x.reg_no, to_char(x.at,'YYYY-MM-DD"T"HH24:MI') at, x.plaza, x.amount::float amount, x.txn_id, x.trip_id, t.number trip from fleet_toll x left join fleet_trip t on t.id = x.trip_id
      where x.company_id = $1 and x.at::date between $2 and $3 order by x.at desc`, [c, from, to])).rows.map((x: any) => ({ ...x, reg: showReg(x.reg_no) })); }));
  app.post('/api/fleet/tolls/import', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, 5000) : []; if (!rows.length) throw new Bad('No statement lines');
    const vs = new Map((await db.query(`select id, reg_no from fleet_vehicle where company_id = $1`, [c])).rows.map((v: any) => [v.reg_no, v.id]));
    let added = 0, dup = 0, matched = 0; const bad: any[] = [];
    for (const [i, l] of rows.entries()) { const reg = regNo(l.reg_no); const at = String(l.at ?? '').replace(' ', 'T').slice(0, 16); const amt = Number(l.amount); const txn = str(l.txn_id, 60);
      if (!reg || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at) || !(amt > 0) || !txn) { bad.push({ line: i + 1, why: 'Needs vehicle number, date-time, amount and transaction id' }); continue; }
      const vid = vs.get(reg) ?? null;
      const ins = (await db.query(`insert into fleet_toll (company_id, vehicle_id, reg_no, at, plaza, amount, txn_id) values ($1,$2,$3,$4,$5,$6,$7) on conflict (company_id, txn_id) do nothing returning id`, [c, vid, reg, at, str(l.plaza) || null, r2(amt), txn])).rows[0];
      if (!ins) { dup++; continue; } added++;
      if (!vid) continue;
      const t = (await db.query(`select id from fleet_trip where vehicle_id = $1 and status <> 'cancelled' and start_on <= $2::date and coalesce(end_on, $2::date) >= $2::date order by start_on desc limit 1`, [vid, at.slice(0, 10)])).rows[0];
      if (t) { const e = (await db.query(`insert into fleet_trip_expense (company_id, trip_id, head, amount, paid_by, note, toll_id) values ($1,$2,'toll',$3,'fastag',$4,$5) returning id`, [c, t.id, r2(amt), str(l.plaza) || 'FASTag', ins.id])).rows[0];
        await db.query(`update fleet_toll set trip_id = $2 where id = $1`, [ins.id, t.id]); matched++; void e; } }
    await audit(db, req, 'fleet_toll', c, 'insert', null, { added, matched, dup }); return { added, matched, duplicates: dup, bad }; }));

  // ---------- driver accounts ----------
  app.get('/api/fleet/driver-accounts', h(async (req) => { const c = companyOf(req);
    const rows = (await db.query(`select d.id, d.name, d.active, ${balanceSql.replace(/kind/g, 't.kind').replace(/amount/g, 't.amount')} balance, to_char(max(t.date),'YYYY-MM-DD') last
      from fleet_driver d left join fleet_driver_txn t on t.driver_id = d.id where d.company_id = $1 group by d.id order by d.name`, [c])).rows;
    return rows.map((r: any) => ({ ...r, balance: r2(r.balance) })); }));
  app.get('/api/fleet/drivers/:id/account', h(async (req) => { const c = companyOf(req); const d = await F.driver(c, req.params.id, true);
    const tx = (await db.query(`select x.id, to_char(x.date,'YYYY-MM-DD') date, x.kind, x.amount::float amount, x.trip_id, t.number trip, x.note, x.voucher_id, v.number voucher from fleet_driver_txn x left join fleet_trip t on t.id = x.trip_id left join voucher v on v.id = x.voucher_id
      where x.driver_id = $1 order by x.date, x.created_at`, [d!.id])).rows;
    let bal = 0; for (const x of tx) { bal = r2(bal + (['advance', 'recovery', 'paid_out'].includes(x.kind) ? x.amount : -x.amount)); x.balance = bal; }
    return { driver: d!.name, balance: bal, txns: tx }; }));
  app.post('/api/fleet/drivers/:id/txn', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const d = await F.driver(c, req.params.id, true); const b: any = req.body || {};
    if (!['advance', 'returned', 'paid_out'].includes(b.kind)) throw new Bad('Choose advance given, cash returned or paid to the driver');
    const date = isDate(b.date) ? b.date : todayIst(); const amt = money(b.amount); const led = await F.ledger(c, b.ledger_id, 'cash or bank'); if (!led) throw new Bad('Choose the cash or bank');
    const k = await B.ledgerKind(c, led.id); if (k !== 'cash' && k !== 'bank') throw new Bad('Choose a cash or bank account');
    const id = (await db.query(`insert into fleet_driver_txn (company_id, driver_id, date, kind, amount, ledger_id, note) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, d!.id, date, b.kind, amt, led.id, str(b.note) || null])).rows[0].id;
    await audit(db, req, 'fleet_driver_txn', id, 'insert', null, { driver: d!.name, kind: b.kind, amount: amt }); return { id }; }));

  return { open, close, addExpense, tripOf, trips };
}
