// FLT-06 service and repairs: service plans by km and/or days with a due list, job cards (parts from Numera stock, labour, workshop bill,
// downtime), defects reported by drivers and daily inspection checklists. FLT-07 tyres: register, fit, rotate, remove, retread, scrap,
// km run and cost per km.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import type { Books } from './books.ts';
import { fleetDb, upload } from './common.ts';
import { daysBetween, isDate, itcBlocked, r1, r2, serviceDue, showReg, tyreKm } from './core.ts';

export const CHECKLIST = ['Tyres and air pressure', 'Lights and indicators', 'Brakes', 'Horn', 'Mirrors and wipers', 'Engine oil and coolant', 'No leaks under the vehicle', 'Documents in the vehicle', 'First-aid kit and fire extinguisher', 'Body damage'];
/** Usual service intervals, offered when a vehicle has no plans yet. */
const STANDARD: Record<string, [string, number | null, number | null][]> = {
  heavy: [['Engine oil and filter', 20000, 180], ['Air filter', 40000, 365], ['Fuel filter', 40000, null], ['Brakes and clutch check', 20000, 180], ['Greasing', 5000, 30], ['Wheel alignment and balancing', 20000, null]],
  light: [['Engine oil and filter', 10000, 365], ['Air filter', 20000, null], ['Brakes check', 10000, 365], ['Wheel alignment and balancing', 10000, null], ['Coolant and battery check', null, 180]],
};
const money = (v: any) => { const x = v === '' || v == null ? 0 : Number(v); if (!(x >= 0) || !Number.isFinite(x)) throw new Bad('Amounts must be 0 or more'); return r2(x); };

export function registerFleetService(app: FastifyInstance, db: pg.Pool, B: Books) {
  const F = fleetDb(db);
  // ---------- service plans ----------
  const plans = async (c: string, vehicle?: string) => { const on = todayIst();
    const rows = (await db.query(`select p.id, p.vehicle_id, v.reg_no, v.odometer::float odometer, p.name, p.every_km::float every_km, p.every_days, p.last_km::float last_km, to_char(p.last_on,'YYYY-MM-DD') last_on, p.active
      from fleet_service_plan p join fleet_vehicle v on v.id = p.vehicle_id where p.company_id = $1 and v.status <> 'sold' ${vehicle ? 'and p.vehicle_id = $2' : ''} order by v.reg_no, p.name`, vehicle ? [c, vehicle] : [c])).rows;
    return rows.map((p: any) => ({ ...p, reg: showReg(p.reg_no), ...serviceDue(p, p.odometer, on) })); };
  app.get('/api/fleet/service-plans', h(async (req) => plans(companyOf(req), (req.query as any)?.vehicle_id)));
  app.get('/api/fleet/service-due', h(async (req) => (await plans(companyOf(req))).filter(p => p.active && p.status !== 'ok').sort((a, b) => (a.status === 'overdue' ? 0 : 1) - (b.status === 'overdue' ? 0 : 1) || (a.km_left ?? 1e9) - (b.km_left ?? 1e9))));
  const cleanP = (b: any) => { const name = str(b.name); if (!name) throw new Bad('Name the service, like Engine oil change');
    const km = b.every_km === '' || b.every_km == null ? null : Number(b.every_km), dd = b.every_days === '' || b.every_days == null ? null : Number(b.every_days);
    if (km == null && dd == null) throw new Bad('Give every how many km or days'); if (km != null && !(km > 0)) throw new Bad('Km must be more than 0'); if (dd != null && !(Number.isInteger(dd) && dd > 0)) throw new Bad('Days must be a whole number');
    const lk = b.last_km === '' || b.last_km == null ? null : Number(b.last_km); if (lk != null && !(lk >= 0)) throw new Bad('Last service km is not right'); if (b.last_on && !isDate(b.last_on)) throw new Bad('Last service date is not right');
    return [name, km, dd, lk, b.last_on || null, b.active !== false]; };
  app.post('/api/fleet/service-plans', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {}; const v = await F.vehicle(c, b.vehicle_id);
    if (b.standard) { const set = STANDARD[['truck', 'bus', 'tractor'].includes(v.kind) ? 'heavy' : 'light']; let n = 0;
      for (const [name, km, dd] of set) if (!(await db.query(`select 1 from fleet_service_plan where vehicle_id = $1 and lower(name) = lower($2)`, [v.id, name])).rowCount) {
        await db.query(`insert into fleet_service_plan (company_id, vehicle_id, name, every_km, every_days, last_km, last_on) values ($1,$2,$3,$4,$5,$6,$7)`, [c, v.id, name, km, dd, v.odometer, todayIst()]); n++; }
      await audit(db, req, 'fleet_vehicle', v.id, 'insert', null, { added: n }); return { added: n }; }
    const x = cleanP(b); if (x[3] == null) x[3] = v.odometer; if (x[4] == null) x[4] = todayIst();
    const id = (await db.query(`insert into fleet_service_plan (company_id, vehicle_id, name, every_km, every_days, last_km, last_on, active) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`, [c, v.id, ...x])).rows[0].id;
    await audit(db, req, 'fleet_service_plan', id, 'insert', null, { name: x[0] }); return { id }; }));
  app.put('/api/fleet/service-plans/:id', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const x = cleanP(req.body || {});
    const r = await db.query(`update fleet_service_plan set name=$3, every_km=$4, every_days=$5, last_km=$6, last_on=$7, active=$8 where id = $1 and company_id = $2`, [req.params.id, c, ...x]).catch(() => ({ rowCount: 0 }));
    if (!r.rowCount) throw new Bad('No plan like that', 404); await audit(db, req, 'fleet_service_plan', req.params.id, 'update', null, { name: x[0] }); return { ok: true }; }));

  // ---------- job cards ----------
  const jobs = async (c: string, f: { id?: string; status?: string; vehicle?: string } = {}) => { const args: any[] = [c]; let w = '';
    if (f.id) { args.push(f.id); w += ` and j.id = $${args.length}`; } if (f.status) { args.push(f.status); w += ` and j.status = $${args.length}`; } if (f.vehicle) { args.push(f.vehicle); w += ` and j.vehicle_id = $${args.length}`; }
    const rows = (await db.query(`select j.id, j.number, j.vehicle_id, v.reg_no, v.kind vehicle_kind, v.seats, j.kind, to_char(j.opened_on,'YYYY-MM-DD') opened_on, to_char(j.closed_on,'YYYY-MM-DD') closed_on, j.odometer::float odometer,
        j.workshop, j.supplier_ledger_id, s.name supplier, j.bill_no, j.complaint, j.work_done, j.plan_ids, j.parts, j.parts_cost::float parts_cost, j.labour_cost::float labour_cost, j.outside_cost::float outside_cost, j.gst::float gst,
        j.status, j.voucher_id, vo.number voucher, (select array_agg(p.name) from fleet_service_plan p where p.id = any(j.plan_ids)) plan_names
      from fleet_job j join fleet_vehicle v on v.id = j.vehicle_id left join ledger s on s.id = j.supplier_ledger_id left join voucher vo on vo.id = j.voucher_id where j.company_id = $1 ${w} order by j.status = 'open' desc, j.opened_on desc limit 500`, args)).rows;
    const on = todayIst();
    return rows.map((j: any) => ({ ...j, reg: showReg(j.reg_no), total: r2(j.parts_cost + j.labour_cost + j.outside_cost), days_off_road: daysBetween(j.opened_on, j.closed_on ?? on),
      itc_blocked: itcBlocked(j.vehicle_kind, j.seats) })); };
  const jobOf = async (c: string, id: string) => { const j = (await jobs(c, { id }).catch(() => []))[0]; if (!j) throw new Bad('No job card like that', 404); return j; };
  app.get('/api/fleet/jobs', h(async (req) => { const q: any = req.query || {}; return jobs(companyOf(req), { status: ['open', 'closed', 'cancelled'].includes(q.status) ? q.status : undefined, vehicle: q.vehicle_id }); }));
  app.get('/api/fleet/jobs/:id', h(async (req) => jobOf(companyOf(req), req.params.id)));
  app.post('/api/fleet/jobs', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {}; const v = await F.vehicle(c, b.vehicle_id);
    const kind = ['service', 'repair', 'breakdown', 'accident', 'tyre'].includes(b.kind) ? b.kind : 'service'; const on = isDate(b.opened_on) ? b.opened_on : todayIst(); if (on > todayIst()) throw new Bad('The date is in the future');
    const complaint = str(b.complaint, 2000); const plansIn: string[] = Array.isArray(b.plan_ids) ? b.plan_ids : [];
    const ps = plansIn.length ? (await db.query(`select id, name from fleet_service_plan where id = any($1::uuid[]) and vehicle_id = $2`, [plansIn, v.id]).catch(() => ({ rows: [] }))).rows : [];
    if (ps.length !== plansIn.length) throw new Bad('A service plan chosen is not for this vehicle');
    if (!complaint && !ps.length) throw new Bad('Say what is to be done, or choose the services due');
    const sup = await F.ledger(c, b.supplier_ledger_id, 'workshop'); const odo = b.odometer === '' || b.odometer == null ? v.odometer : Number(b.odometer); if (!(odo >= 0)) throw new Bad('Odometer is not right');
    const defects: string[] = Array.isArray(b.defect_ids) ? b.defect_ids : [];
    const r = await F.numbered(c, 'fleet_job', 'FJ', async n => (await db.query(`insert into fleet_job (company_id, number, vehicle_id, kind, opened_on, odometer, workshop, supplier_ledger_id, complaint, plan_ids, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id, number`, [c, n, v.id, kind, on, odo, str(b.workshop) || sup?.name || null, sup?.id ?? null, complaint || ps.map((p: any) => p.name).join(', '), ps.map((p: any) => p.id), (req as any).user?.id ?? null])).rows[0]);
    if (defects.length) await db.query(`update fleet_defect set status = 'job', job_id = $3 where id = any($1::uuid[]) and vehicle_id = $2 and status = 'open'`, [defects, v.id, r.id]);
    if (kind !== 'service' || b.off_road) await db.query(`update fleet_vehicle set status = 'in_shop' where id = $1 and status = 'active'`, [v.id]);
    if (odo > 0) await F.reading(c, v.id, on, odo, 'service', r.id);
    await audit(db, req, 'fleet_job', r.id, 'insert', null, { number: r.number, vehicle: v.reg_no }); return r; }));
  app.post('/api/fleet/jobs/:id/parts', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const j = await jobOf(c, req.params.id); if (j.status !== 'open') throw new Bad('The job card is closed');
    const b: any = req.body || {}; const lines = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l?.item_id && Number(l.qty) > 0); if (!lines.length) throw new Bad('Choose the parts and quantities');
    const date = isDate(b.date) ? b.date : todayIst();
    const sj = await B.issueParts(req, { date, narration: `Parts for ${j.number} on ${showReg(j.reg_no)}`, lines: lines.map((l: any) => ({ item_id: l.item_id, qty: Number(l.qty), godown_id: l.godown_id || undefined })) });
    const names = new Map((await db.query(`select id, name from item where id = any($1::uuid[])`, [lines.map((l: any) => l.item_id)])).rows.map((i: any) => [i.id, i.name]));
    const add = lines.map((l: any) => ({ item_id: l.item_id, name: names.get(l.item_id), qty: Number(l.qty), doc_id: sj.id }));
    await db.query(`update fleet_job set parts = parts || $2::jsonb, stock_doc_ids = array_append(stock_doc_ids, $3::uuid), parts_cost = parts_cost + $4 where id = $1`, [j.id, JSON.stringify(add), sj.id, r2(sj.value)]);
    await audit(db, req, 'fleet_job', j.id, 'update', null, { value: sj.value }); return { value: r2(sj.value), doc_id: sj.id }; }));
  app.post('/api/fleet/jobs/:id/close', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const j = await jobOf(c, req.params.id); if (j.status !== 'open') throw new Bad('The job card is not open');
    const b: any = req.body || {}; const on = isDate(b.closed_on) ? b.closed_on : todayIst(); if (on < j.opened_on) throw new Bad('Closed before it was opened'); if (on > todayIst()) throw new Bad('The date is in the future');
    const lab = money(b.labour_cost), out = money(b.outside_cost), gst = money(b.gst); const sup = b.supplier_ledger_id ? await F.ledger(c, b.supplier_ledger_id, 'workshop') : null;
    if (out > 0 && !sup && !j.supplier_ledger_id && !str(b.bill_no) && !b.paid_cash) throw new Bad('A workshop bill needs the workshop (supplier) or a bill number');
    if (lab + out + j.parts_cost === 0 && !str(b.work_done)) throw new Bad('Say what was done, or give the cost');
    const odo = b.odometer === '' || b.odometer == null ? j.odometer : Number(b.odometer);
    await db.query(`update fleet_job set status = 'closed', closed_on = $2, work_done = $3, labour_cost = $4, outside_cost = $5, gst = $6, bill_no = coalesce($7, bill_no), supplier_ledger_id = coalesce($8, supplier_ledger_id), odometer = coalesce($9, odometer) where id = $1`,
      [j.id, on, str(b.work_done, 2000) || null, lab, out, gst, str(b.bill_no) || null, sup?.id ?? null, odo]);
    if (j.plan_ids?.length) await db.query(`update fleet_service_plan set last_km = $2, last_on = $3 where id = any($1::uuid[])`, [j.plan_ids, odo, on]);
    await db.query(`update fleet_defect set status = 'fixed' where job_id = $1 and status = 'job'`, [j.id]);
    if (!(await db.query(`select 1 from fleet_job where vehicle_id = $1 and status = 'open'`, [j.vehicle_id])).rowCount) await db.query(`update fleet_vehicle set status = 'active' where id = $1 and status = 'in_shop'`, [j.vehicle_id]);
    if (odo) await F.reading(c, j.vehicle_id, on, odo, 'service', j.id);
    await audit(db, req, 'fleet_job', j.id, 'close', null, { total: r2(j.parts_cost + lab + out) });
    return { total: r2(j.parts_cost + lab + out), gst_note: j.itc_blocked && gst > 0 ? 'GST on this bill is not claimable as input credit (CGST Act s.17(5)): it is added to the cost when posted' : null }; }));
  app.post('/api/fleet/jobs/:id/cancel', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const j = await jobOf(c, req.params.id);
    if (j.status !== 'open') throw new Bad('Only an open job card can be cancelled'); if (j.parts.length) throw new Bad('Parts were issued to this job: close it instead, or cancel those stock journals first');
    await db.query(`update fleet_job set status = 'cancelled' where id = $1`, [j.id]); await db.query(`update fleet_defect set status = 'open', job_id = null where job_id = $1`, [j.id]);
    if (!(await db.query(`select 1 from fleet_job where vehicle_id = $1 and status = 'open'`, [j.vehicle_id])).rowCount) await db.query(`update fleet_vehicle set status = 'active' where id = $1 and status = 'in_shop'`, [j.vehicle_id]);
    await audit(db, req, 'fleet_job', j.id, 'cancel', null, null); return { ok: true }; }));

  // ---------- defects and inspections ----------
  app.get('/api/fleet/defects', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    return (await db.query(`select x.id, x.vehicle_id, v.reg_no, x.driver_id, d.name driver, to_char(x.reported_at,'YYYY-MM-DD"T"HH24:MI') reported_at, x.description, x.severity, x.photo is not null has_photo, x.status, x.job_id, j.number job
      from fleet_defect x join fleet_vehicle v on v.id = x.vehicle_id left join fleet_driver d on d.id = x.driver_id left join fleet_job j on j.id = x.job_id
      where x.company_id = $1 ${q.all === '1' ? '' : "and x.status in ('open','job')"} order by x.severity = 'unsafe' desc, x.reported_at desc limit 500`, [c])).rows.map((x: any) => ({ ...x, reg: showReg(x.reg_no) })); }));
  app.get('/api/fleet/defects/:id/photo', async (req: any, reply) => { let c: string; try { c = companyOf(req); } catch { return reply.code(403).send({ error: 'Sign in' }); }
    const r = (await db.query(`select photo, photo_mime from fleet_defect where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!r?.photo) return reply.code(404).send({ error: 'No photo' }); return reply.header('content-type', r.photo_mime).header('x-content-type-options', 'nosniff').send(r.photo); });
  app.post('/api/fleet/defects', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const id = await saveDefect(db, c, req.body || {}); await audit(db, req, 'fleet_defect', id, 'insert', null, null); return { id }; }));
  app.post('/api/fleet/defects/:id/dismiss', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req);
    const r = await db.query(`update fleet_defect set status = 'dismissed' where id = $1 and company_id = $2 and status = 'open'`, [req.params.id, c]).catch(() => ({ rowCount: 0 })); if (!r.rowCount) throw new Bad('Only an open defect can be dismissed');
    await audit(db, req, 'fleet_defect', req.params.id, 'update', null, { reason: str(req.body?.reason) }); return { ok: true }; }));
  app.get('/api/fleet/inspections', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select i.id, i.vehicle_id, v.reg_no, d.name driver, to_char(i.at,'YYYY-MM-DD"T"HH24:MI') at, i.odometer::float odometer, i.items, i.all_ok from fleet_inspection i join fleet_vehicle v on v.id = i.vehicle_id left join fleet_driver d on d.id = i.driver_id
      where i.company_id = $1 order by i.at desc limit 300`, [c])).rows.map((x: any) => ({ ...x, reg: showReg(x.reg_no) })); }));
  app.get('/api/fleet/checklist', h(async () => CHECKLIST));

  // ---------- FLT-07 tyres ----------
  const tyres = async (c: string) => (await db.query(`select t.id, t.serial_no, t.make, t.size, t.cost::float cost, to_char(t.bought_on,'YYYY-MM-DD') bought_on, t.status, t.vehicle_id, v.reg_no, v.odometer::float odometer, t.position, t.fitted_odo::float fitted_odo,
      t.km_run::float km_run, t.retreads, t.retread_cost::float retread_cost, to_char(t.scrapped_on,'YYYY-MM-DD') scrapped_on, t.note from fleet_tyre t left join fleet_vehicle v on v.id = t.vehicle_id where t.company_id = $1 order by t.status = 'scrapped', v.reg_no nulls last, t.position, t.serial_no`, [c])).rows
    .map((t: any) => { const km = tyreKm(t, t.odometer ?? 0); const spend = r2(t.cost + t.retread_cost); return { ...t, reg: t.reg_no ? showReg(t.reg_no) : null, km, cost_per_km: km > 0 ? Math.round(spend / km * 1000) / 1000 : null }; });
  app.get('/api/fleet/tyres', h(async (req) => tyres(companyOf(req))));
  app.get('/api/fleet/tyres/:id/history', h(async (req) => (await db.query(`select to_char(m.date,'YYYY-MM-DD') date, m.action, v.reg_no, m.position, m.odometer::float odometer, m.km::float km, m.cost::float cost, m.note
      from fleet_tyre_move m left join fleet_vehicle v on v.id = m.vehicle_id where m.tyre_id = $1 and m.company_id = $2 order by m.date, m.created_at`, [req.params.id, companyOf(req)])).rows));
  app.post('/api/fleet/tyres', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {}; const sn = str(b.serial_no).toUpperCase(); if (!sn) throw new Bad('Give the tyre serial number');
    if (b.bought_on && !isDate(b.bought_on)) throw new Bad('Date bought is not right');
    const id = (await db.query(`insert into fleet_tyre (company_id, serial_no, make, size, cost, bought_on, note) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, sn, str(b.make) || null, str(b.size) || null, money(b.cost), b.bought_on || null, str(b.note) || null])
      .catch(e => { if (e.code === '23505') throw new Bad(`Tyre ${sn} is already in the register`, 409); throw e; })).rows[0].id;
    await audit(db, req, 'fleet_tyre', id, 'insert', null, { serial_no: sn }); return { id }; }));
  app.post('/api/fleet/tyres/:id/move', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {};
    const t = (await db.query(`select * from fleet_tyre where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!t) throw new Bad('No tyre like that', 404);
    const date = isDate(b.date) ? b.date : todayIst(); const act = b.action; const pos = str(b.position, 10).toUpperCase() || null;
    const taken = async (vid: string, p: string) => { const o = (await db.query(`select serial_no from fleet_tyre where vehicle_id = $1 and position = $2 and status = 'fitted' and id <> $3`, [vid, p, t.id])).rows[0]; if (o) throw new Bad(`Tyre ${o.serial_no} is at ${p}: remove it first`); };
    let km = 0, cost = 0, vid: string | null = t.vehicle_id, odo: number | null = null;
    if (act === 'fit') { if (!['stock', 'retread'].includes(t.status)) throw new Bad('Only a tyre in stock can be fitted'); const v = await F.vehicle(c, b.vehicle_id); if (!pos) throw new Bad('Give the position, like FL or RRO');
      await taken(v.id, pos); vid = v.id; odo = b.odometer === '' || b.odometer == null ? v.odometer : Number(b.odometer);
      await db.query(`update fleet_tyre set status = 'fitted', vehicle_id = $2, position = $3, fitted_odo = $4 where id = $1`, [t.id, v.id, pos, odo]);
      // The vehicle bears the tyre's price on its first fitting and a retread's cost on the fitting after it (fleet costs, FLT-08).
      const prev = (await db.query(`select max(created_at) at from fleet_tyre_move where tyre_id = $1 and action = 'fit'`, [t.id])).rows[0].at;
      cost = r2((prev ? 0 : Number(t.cost)) + Number((await db.query(`select coalesce(sum(cost),0) s from fleet_tyre_move where tyre_id = $1 and action = 'retread' and ($2::timestamptz is null or created_at > $2)`, [t.id, prev])).rows[0].s)); }
    else if (act === 'remove' || act === 'rotate') { if (t.status !== 'fitted') throw new Bad('The tyre is not fitted'); const v = await F.vehicle(c, t.vehicle_id);
      odo = b.odometer === '' || b.odometer == null ? v.odometer : Number(b.odometer); if (odo! < Number(t.fitted_odo)) throw new Bad(`Odometer is below the fitting reading ${t.fitted_odo}`);
      km = r1(odo! - Number(t.fitted_odo));
      if (act === 'remove') await db.query(`update fleet_tyre set status = 'stock', km_run = km_run + $2, vehicle_id = null, position = null, fitted_odo = null where id = $1`, [t.id, km]);
      else { if (!pos || pos === t.position) throw new Bad('Give the new position'); await taken(v.id, pos); await db.query(`update fleet_tyre set position = $2, km_run = km_run + $3, fitted_odo = $4 where id = $1`, [t.id, pos, km, odo]); } }
    else if (act === 'retread') { if (t.status !== 'stock') throw new Bad('Remove the tyre before sending it for retreading'); cost = money(b.cost);
      await db.query(`update fleet_tyre set status = 'retread', retreads = retreads + 1, retread_cost = retread_cost + $2 where id = $1`, [t.id, cost]); vid = null; }
    else if (act === 'scrap') { if (t.status === 'fitted') throw new Bad('Remove the tyre before scrapping it'); if (t.status === 'scrapped') throw new Bad('Already scrapped');
      await db.query(`update fleet_tyre set status = 'scrapped', scrapped_on = $2 where id = $1`, [t.id, date]); vid = null; }
    else throw new Bad('Choose fit, rotate, remove, retread or scrap');
    await db.query(`insert into fleet_tyre_move (company_id, tyre_id, date, action, vehicle_id, position, odometer, km, cost, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [c, t.id, date, act, vid, act === 'remove' ? t.position : pos, odo, km, cost, str(b.note) || null]);
    await audit(db, req, 'fleet_tyre', t.id, 'update', { status: t.status }, { vehicle_id: vid, position: pos, km }); return { ok: true, km }; }));
}

/** A defect from the office or the driver's phone. */
export async function saveDefect(db: pg.Pool, c: string, b: any, driver?: string | null) {
  const F = fleetDb(db); const v = await F.vehicle(c, b.vehicle_id); const desc = str(b.description, 1000); if (!desc) throw new Bad('Say what is wrong');
  const sev = ['low', 'high', 'unsafe'].includes(b.severity) ? b.severity : 'low'; const photo = upload(b.photo);
  const id = (await db.query(`insert into fleet_defect (company_id, vehicle_id, driver_id, description, severity, photo, photo_mime) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
    [c, v.id, driver ?? (b.driver_id ? (await F.driver(c, b.driver_id))?.id : null) ?? null, desc, sev, photo?.data ?? null, photo?.mime ?? null])).rows[0].id;
  if (sev === 'unsafe') await db.query(`update fleet_vehicle set status = 'in_shop' where id = $1 and status = 'active'`, [v.id]);
  return id as string;
}
/** A daily inspection (DVIR): every checklist line OK or not with a note; a line not OK raises a defect. */
export async function saveInspection(db: pg.Pool, c: string, b: any, driver: string | null) {
  const F = fleetDb(db); const v = await F.vehicle(c, b.vehicle_id); const items = Array.isArray(b.items) ? b.items : [];
  const clean = CHECKLIST.map(name => { const x = items.find((i: any) => i?.item === name); if (!x || typeof x.ok !== 'boolean') throw new Bad(`Mark "${name}" OK or not`); if (!x.ok && !str(x.note)) throw new Bad(`Say what is wrong with "${name}"`); return { item: name, ok: x.ok, note: str(x.note) || null }; });
  const odo = b.odometer === '' || b.odometer == null ? null : Number(b.odometer); if (odo != null && !(odo >= 0)) throw new Bad('Odometer is not right');
  const ok = clean.every(x => x.ok);
  const id = (await db.query(`insert into fleet_inspection (company_id, vehicle_id, driver_id, odometer, items, all_ok) values ($1,$2,$3,$4,$5,$6) returning id`, [c, v.id, driver, odo, JSON.stringify(clean), ok])).rows[0].id;
  for (const x of clean.filter(x => !x.ok)) await saveDefect(db, c, { vehicle_id: v.id, description: `${x.item}: ${x.note}`, severity: /brake|tyre|light/i.test(x.item) ? 'high' : 'low' }, driver);
  if (odo) await F.reading(c, v.id, todayIst(), odo, 'inspection', id);
  return { id: id as string, all_ok: ok, defects: clean.filter(x => !x.ok).length };
}
