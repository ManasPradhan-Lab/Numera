// PM-01..03 Plant maintenance: machine register with specs, warranty and history (PM-01), preventive maintenance plans by days or running hours
// with checklists and due list (PM-02), breakdown jobs with spares issued from stock, repair cost and downtime analysis: MTBF, MTTR, availability (PM-03).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from './common.ts';

const r1 = (n: number) => Math.round(n * 10) / 10, r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const isStamp = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?$/.test(v) && !isNaN(Date.parse(v.replace(' ', 'T') + 'Z'));
const stamp = (v: string) => v.replace(' ', 'T').slice(0, 16);
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const nowIst = () => new Date(Date.now() + 330 * 6e4).toISOString().slice(0, 16);
const mins = (a: string, b: string) => Math.max(0, Math.round((Date.parse(b + 'Z') - Date.parse(a + 'Z')) / 6e4));

/** When a preventive plan falls due: by days from the last time it was done, or by running hours from the meter then. */
export function planDue(p: { every_days: number | null; every_hours: number | null; last_done_on: string | null; last_done_hours: number | null }, meter: number, on: string, start: string) {
  const byDate = p.every_days ? addDays(p.last_done_on ?? start, p.every_days) : null;
  const byHours = p.every_hours ? r1((p.last_done_hours ?? 0) + p.every_hours) : null;
  const daysLeft = byDate ? days(on, byDate) : null, hoursLeft = byHours != null ? r1(byHours - meter) : null;
  const over = (daysLeft != null && daysLeft < 0) || (hoursLeft != null && hoursLeft < 0);
  const soon = (daysLeft != null && daysLeft <= 7) || (hoursLeft != null && p.every_hours != null && hoursLeft <= Math.max(8, p.every_hours * 0.1));
  return { due_on: byDate, due_hours: byHours, days_left: daysLeft, hours_left: hoursLeft, state: over ? 'overdue' : soon ? 'due' : 'ok' };
}
/** Minutes a breakdown stopped the machine inside the period [from, to], each day counted up to the machine's working hours a day. */
export function downIn(j: { reported_at: string; finished_at: string | null }, from: string, to: string, hoursPerDay: number, now = nowIst()) {
  const a = Math.max(Date.parse(j.reported_at + 'Z'), Date.parse(from + 'T00:00Z')), b = Math.min(Date.parse((j.finished_at ?? now) + 'Z'), Date.parse(addDays(to, 1) + 'T00:00Z'));
  let total = 0; for (let d = Math.floor(a / 864e5) * 864e5; d < b; d += 864e5) total += Math.min(hoursPerDay * 60, Math.max(0, (Math.min(b, d + 864e5) - Math.max(a, d)) / 6e4));
  return Math.round(total);
}
/** Breakdown figures for a machine over a period: MTBF = running hours / breakdowns, MTTR = downtime / breakdowns, availability = (planned - down) / planned. */
export function reliability(plannedHours: number, downMinutes: number, breakdowns: number) {
  const down = r1(downMinutes / 60), run = Math.max(0, r1(plannedHours - down));
  return { planned_hours: r1(plannedHours), downtime_hours: down, breakdowns, mtbf: breakdowns ? r1(run / breakdowns) : null, mttr: breakdowns ? r1(down / breakdowns) : null,
    availability: plannedHours > 0 ? Math.round(run / plannedHours * 1000) / 10 : null };
}

export function registerMaintenance(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: any, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j; };

  // ---------- PM-01 machines ----------
  const machines = async (c: string, one?: string) => (await db.query(`select m.id, m.code, m.name, m.asset_id, a.code asset_code, m.category, m.make, m.model, m.serial_no, m.location, to_char(m.installed_on,'YYYY-MM-DD') installed_on,
      to_char(m.warranty_until,'YYYY-MM-DD') warranty_until, m.criticality, m.hours_per_day::float hours_per_day, m.meter::float meter, to_char(m.meter_on,'YYYY-MM-DD') meter_on, m.specs, m.status, m.note,
      (select count(*)::int from maint_job j where j.machine_id = m.id and j.status = 'open') open_jobs,
      (select count(*)::int from maint_job j where j.machine_id = m.id and j.kind = 'breakdown' and j.status <> 'cancelled' and j.reported_at >= now() - interval '365 days') breakdowns_year,
      (select coalesce(sum(j.spares_cost + j.labour_cost + j.outside_cost),0)::float from maint_job j where j.machine_id = m.id and j.status = 'done' and j.reported_at >= now() - interval '365 days') cost_year
    from machine m left join asset a on a.id = m.asset_id where m.company_id = $1 ${one ? 'and m.id = $2' : ''} order by m.code`, one ? [c, one] : [c])).rows
    .map((r: any) => ({ ...r, warranty_days: r.warranty_until ? days(todayIst(), r.warranty_until) : null }));
  const machineOf = async (c: string, id: string) => { const r = (await machines(c, id).catch(() => []))[0]; if (!r) throw new Bad('No machine like that', 404); return r; };
  const cleanMachine = async (c: string, b: any) => {
    const name = str(b.name); if (!name) throw new Bad('Give the machine name');
    const asset = b.asset_id || null; if (asset && !(await db.query(`select 1 from asset where id = $1 and company_id = $2`, [asset, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('No fixed asset like that');
    for (const k of ['installed_on', 'warranty_until']) if (b[k] && !isDate(b[k])) throw new Bad('Give dates as YYYY-MM-DD');
    const hpd = b.hours_per_day === '' || b.hours_per_day == null ? 8 : +b.hours_per_day; if (!(hpd > 0 && hpd <= 24)) throw new Bad('Working hours a day must be 1 to 24');
    const specs = (Array.isArray(b.specs) ? b.specs : []).filter((s: any) => s && str(s.name)).map((s: any) => ({ name: str(s.name), value: str(s.value) || '' }));
    return { name, asset, category: str(b.category) || null, make: str(b.make) || null, model: str(b.model) || null, serial_no: str(b.serial_no) || null, location: str(b.location) || null,
      installed_on: b.installed_on || null, warranty_until: b.warranty_until || null, criticality: ['A', 'B', 'C'].includes(b.criticality) ? b.criticality : 'B', hpd, specs: JSON.stringify(specs),
      status: ['active', 'idle', 'scrapped'].includes(b.status) ? b.status : 'active', note: str(b.note) || null };
  };
  app.get('/api/maintenance/machines', h(async (req) => machines(companyOf(req))));
  app.get('/api/maintenance/machines/:id', h(async (req) => { const c = companyOf(req); const m = await machineOf(c, req.params.id);
    const readings = (await db.query(`select to_char(on_date,'YYYY-MM-DD') on_date, reading::float reading from machine_reading where machine_id = $1 order by on_date desc limit 30`, [m.id])).rows;
    return { ...m, readings, history: await jobs(c, { machine: m.id }), plans: (await plans(c)).filter((p: any) => p.machine_id === m.id) }; }));
  app.post('/api/maintenance/machines', h(async (req) => { mustEdit(req); const c = companyOf(req); const x = await cleanMachine(c, req.body || {});
    let code = str(req.body?.code)?.toUpperCase(); if (!code) { const n = +(await db.query(`select coalesce(max(substring(code from '^M([0-9]+)$')::int),0) n from machine where company_id = $1`, [c])).rows[0].n; code = 'M' + String(n + 1).padStart(4, '0'); }
    const r = (await db.query(`insert into machine (company_id, code, name, asset_id, category, make, model, serial_no, location, installed_on, warranty_until, criticality, hours_per_day, specs, status, note)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning id`, [c, code, x.name, x.asset, x.category, x.make, x.model, x.serial_no, x.location, x.installed_on, x.warranty_until, x.criticality, x.hpd, x.specs, x.status, x.note])
      .catch(e => { if (e.code === '23505') throw new Bad(`Code ${code} is already used`, 409); throw e; })).rows[0];
    await audit(db, req, 'machine', r.id, 'insert', null, { code, name: x.name }); return { id: r.id, code }; }));
  app.put('/api/maintenance/machines/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const old = await machineOf(c, req.params.id); const x = await cleanMachine(c, req.body || {});
    await db.query(`update machine set name=$2, asset_id=$3, category=$4, make=$5, model=$6, serial_no=$7, location=$8, installed_on=$9, warranty_until=$10, criticality=$11, hours_per_day=$12, specs=$13, status=$14, note=$15 where id = $1`,
      [old.id, x.name, x.asset, x.category, x.make, x.model, x.serial_no, x.location, x.installed_on, x.warranty_until, x.criticality, x.hpd, x.specs, x.status, x.note]);
    await audit(db, req, 'machine', old.id, 'update', { name: old.name, status: old.status }, { name: x.name, status: x.status }); return { ok: true }; }));
  // Hour meter reading: never below the last one.
  app.post('/api/maintenance/machines/:id/reading', h(async (req) => { mustEdit(req); const c = companyOf(req); const m = await machineOf(c, req.params.id);
    const on = isDate(req.body?.date) ? req.body.date : todayIst(); const v = +req.body?.reading; if (!(v >= 0)) throw new Bad('Give the hour meter reading');
    if (on > todayIst()) throw new Bad('A meter reading cannot be dated in the future'); if (m.installed_on && on < m.installed_on) throw new Bad(`The machine was installed on ${m.installed_on}: a reading cannot be before that`);
    const prev = (await db.query(`select reading::float r, to_char(on_date,'YYYY-MM-DD') d from machine_reading where machine_id = $1 and on_date < $2 order by on_date desc limit 1`, [m.id, on])).rows[0];
    const next = (await db.query(`select reading::float r from machine_reading where machine_id = $1 and on_date > $2 order by on_date limit 1`, [m.id, on])).rows[0];
    if (prev && v < prev.r) throw new Bad(`The meter read ${prev.r} on ${prev.d}: a reading cannot go back`); if (next && v > next.r) throw new Bad('A later reading is lower than this');
    await db.query(`insert into machine_reading (company_id, machine_id, on_date, reading) values ($1,$2,$3,$4) on conflict (machine_id, on_date) do update set reading = excluded.reading`, [c, m.id, on, v]);
    await db.query(`update machine set (meter, meter_on) = (select reading, on_date from machine_reading where machine_id = $1 order by on_date desc limit 1) where id = $1`, [m.id]);
    return { ok: true }; }));

  // ---------- PM-02 preventive plans ----------
  const plans = async (c: string) => { const on = todayIst();
    return (await db.query(`select p.id, p.machine_id, m.code machine_code, m.name machine, m.meter::float meter, p.title, p.every_days, p.every_hours::float every_hours, p.checklist, to_char(p.last_done_on,'YYYY-MM-DD') last_done_on,
        p.last_done_hours::float last_done_hours, p.active, to_char(coalesce(m.installed_on, p.created_at::date),'YYYY-MM-DD') start,
        (select j.id from maint_job j where j.plan_id = p.id and j.status = 'open' limit 1) open_job
      from pm_plan p join machine m on m.id = p.machine_id where p.company_id = $1 and m.status <> 'scrapped' order by m.code, p.title`, [c])).rows
      .map((p: any) => ({ ...p, ...(p.active ? planDue(p, p.meter, on, p.start) : { state: 'paused' }) })); };
  const cleanPlan = (b: any) => { const title = str(b.title); if (!title) throw new Bad('Give what is done, like "Monthly lubrication"');
    const d = b.every_days === '' || b.every_days == null ? null : Math.round(+b.every_days), hr = b.every_hours === '' || b.every_hours == null ? null : r1(+b.every_hours);
    if (d == null && hr == null) throw new Bad('Give how often: every so many days, or every so many running hours'); if ((d != null && !(d > 0)) || (hr != null && !(hr > 0))) throw new Bad('How often must be more than nil');
    const checklist = (Array.isArray(b.checklist) ? b.checklist : String(b.checklist || '').split('\n')).map((s: any) => String(s).trim()).filter(Boolean).slice(0, 50);
    return { title, d, hr, checklist: JSON.stringify(checklist), active: b.active !== false, last_on: isDate(b.last_done_on) ? b.last_done_on : null, last_hours: b.last_done_hours === '' || b.last_done_hours == null ? null : +b.last_done_hours }; };
  app.get('/api/maintenance/plans', h(async (req) => plans(companyOf(req))));
  app.post('/api/maintenance/plans', h(async (req) => { mustEdit(req); const c = companyOf(req); const m = await machineOf(c, req.body?.machine_id); const x = cleanPlan(req.body || {});
    const r = (await db.query(`insert into pm_plan (company_id, machine_id, title, every_days, every_hours, checklist, last_done_on, last_done_hours, active) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [c, m.id, x.title, x.d, x.hr, x.checklist, x.last_on, x.last_hours, x.active])).rows[0];
    await audit(db, req, 'pm_plan', r.id, 'insert', null, { machine: m.code, title: x.title }); return { id: r.id }; }));
  app.put('/api/maintenance/plans/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const x = cleanPlan(req.body || {});
    const r = await db.query(`update pm_plan set title=$3, every_days=$4, every_hours=$5, checklist=$6, active=$7, last_done_on=coalesce($8, last_done_on), last_done_hours=coalesce($9, last_done_hours) where id = $1 and company_id = $2`,
      [req.params.id, c, x.title, x.d, x.hr, x.checklist, x.active, x.last_on, x.last_hours]).catch(() => ({ rowCount: 0 }));
    if (!r.rowCount) throw new Bad('No plan like that', 404); await audit(db, req, 'pm_plan', req.params.id, 'update', null, { title: x.title, active: x.active }); return { ok: true }; }));

  // ---------- jobs (PM-02 preventive, PM-03 breakdown) ----------
  const jobs = async (c: string, f: { machine?: string; id?: string; from?: string; to?: string; status?: string } = {}) => {
    const w: string[] = ['j.company_id = $1'], a: any[] = [c]; const p = (v: any) => { a.push(v); return '$' + a.length; };
    if (f.machine) w.push('j.machine_id = ' + p(f.machine)); if (f.id) w.push('j.id = ' + p(f.id)); if (f.from) w.push('j.reported_at >= ' + p(f.from)); if (f.to) w.push(`j.reported_at < ${p(f.to)}::date + 1`); if (f.status) w.push('j.status = ' + p(f.status));
    return (await db.query(`select j.id, j.number, j.machine_id, m.code machine_code, m.name machine, j.plan_id, p.title plan, j.kind, to_char(j.reported_at,'YYYY-MM-DD"T"HH24:MI') reported_at, j.problem, j.cause, j.action, j.technician,
        to_char(j.started_at,'YYYY-MM-DD"T"HH24:MI') started_at, to_char(j.finished_at,'YYYY-MM-DD"T"HH24:MI') finished_at, j.status, j.checklist, j.spares, j.spares_cost::float spares_cost, j.labour_cost::float labour_cost,
        j.outside_cost::float outside_cost, j.meter_at::float meter_at
      from maint_job j join machine m on m.id = j.machine_id left join pm_plan p on p.id = j.plan_id where ${w.join(' and ')} order by j.reported_at desc limit 500`, a)).rows
      .map((j: any) => ({ ...j, downtime_min: j.kind === 'breakdown' ? mins(j.reported_at, j.finished_at ?? nowIst()) : j.started_at && j.finished_at ? mins(j.started_at, j.finished_at) : 0,
        total_cost: r2(j.spares_cost + j.labour_cost + j.outside_cost) })); };
  const jobOf = async (c: string, id: string) => { const r = (await jobs(c, { id }).catch(() => []))[0]; if (!r) throw new Bad('No job like that', 404); return r; };
  const nextNo = async (c: string) => 'MJ/' + String(+(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from maint_job where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0');
  app.get('/api/maintenance/jobs', h(async (req) => { const q: any = req.query || {};
    return jobs(companyOf(req), { machine: q.machine_id || undefined, status: ['open', 'done', 'cancelled'].includes(q.status) ? q.status : undefined, from: isDate(q.from) ? q.from : undefined, to: isDate(q.to) ? q.to : undefined }); }));
  app.get('/api/maintenance/jobs/:id', h(async (req) => jobOf(companyOf(req), req.params.id)));
  // Report a breakdown, or start a preventive job from its plan (the checklist is copied in).
  app.post('/api/maintenance/jobs', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    let plan: any = null; if (b.plan_id) { plan = (await plans(c)).find((p: any) => p.id === b.plan_id); if (!plan) throw new Bad('No plan like that'); if (plan.open_job) throw new Bad('A job for this plan is already open', 409); if (!plan.active) throw new Bad('This plan is paused: start it again first'); }
    const m = await machineOf(c, plan?.machine_id ?? b.machine_id); if (m.status === 'scrapped') throw new Bad('This machine is scrapped');
    const kind = plan ? 'preventive' : b.kind === 'preventive' ? 'preventive' : 'breakdown'; const at = isStamp(b.reported_at) ? stamp(b.reported_at) : nowIst();
    if (at > nowIst()) throw new Bad('The job cannot be reported for a time still to come');
    if (kind === 'breakdown' && !str(b.problem)) throw new Bad('Say what went wrong');
    let number = '', r: any;
    for (let k = 0; !r; k++) { number = await nextNo(c); r = (await db.query(`insert into maint_job (company_id, number, machine_id, plan_id, kind, reported_at, problem, technician, checklist, meter_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [c, number, m.id, plan?.id ?? null, kind, at, str(b.problem) || (plan ? plan.title : null), str(b.technician) || null, JSON.stringify((plan?.checklist ?? []).map((item: string) => ({ item, ok: null, note: '' }))), m.meter])
      .catch(e => { if (e.code === '23505' && k < 3) return { rows: [null] }; throw e; })).rows[0]; }
    await audit(db, req, 'maint_job', r.id, 'insert', null, { number, machine: m.code, kind }); return { id: r.id, number }; }));
  // Issue spares from stock to the job: a stock journal (consumption) through Inventory, its value added to the job.
  app.post('/api/maintenance/jobs/:id/spares', h(async (req) => { mustEdit(req); const c = companyOf(req); const j = await jobOf(c, req.params.id); if (j.status !== 'open') throw new Bad('The job is closed');
    const lines = (Array.isArray(req.body?.lines) ? req.body.lines : []).filter((l: any) => l?.item_id); if (!lines.length) throw new Bad('Choose the spares and quantities');
    const date = isDate(req.body?.date) ? req.body.date : todayIst(); if (date < j.reported_at.slice(0, 10)) throw new Bad('Spares cannot be issued before the job was reported');
    const sj = await call(req, 'POST', '/api/stock/journals', { date, narration: `Spares for ${j.number} ${j.kind} on ${j.machine_code} ${j.machine}`, consume: lines.map((l: any) => ({ item_id: l.item_id, qty: l.qty, godown_id: l.godown_id || undefined })) });
    const add = sj.lines.filter((l: any) => l.side === 'consume').map((l: any) => ({ item_id: l.item_id, item: l.item, qty: l.qty, uqc: l.uqc, value: l.value, journal: sj.number }));
    await db.query(`update maint_job set spares = spares || $2::jsonb, stock_doc_ids = array_append(stock_doc_ids, $3::uuid), spares_cost = spares_cost + $4 where id = $1`, [j.id, JSON.stringify(add), sj.id, sj.consumed]);
    await audit(db, req, 'maint_job', j.id, 'update', null, { spares: sj.consumed, journal: sj.number }); return { journal: sj.number, value: sj.consumed }; }));
  // Close a job: what was found and done, times, cost. A preventive job moves its plan's next due date and hours on.
  app.post('/api/maintenance/jobs/:id/close', h(async (req) => { mustEdit(req); const c = companyOf(req); const j = await jobOf(c, req.params.id); const b: any = req.body || {};
    if (j.status !== 'open') throw new Bad('The job is already closed'); const fin = isStamp(b.finished_at) ? stamp(b.finished_at) : nowIst(); const st = isStamp(b.started_at) ? stamp(b.started_at) : j.started_at ?? j.reported_at;
    if (fin < j.reported_at) throw new Bad('The job cannot finish before it was reported'); if (st < j.reported_at || st > fin) throw new Bad('Work must start between the report and the finish');
    if (j.kind === 'breakdown' && (!str(b.cause) || !str(b.action))) throw new Bad('Give the cause found and the action taken');
    const list = Array.isArray(b.checklist) ? j.checklist.map((x: any, i: number) => ({ ...x, ok: b.checklist[i]?.ok ?? x.ok, note: str(b.checklist[i]?.note) || x.note || '' })) : j.checklist;
    if (list.some((x: any) => x.ok == null)) throw new Bad('Tick every checklist point as done or not OK');
    const lab = r2(+b.labour_cost || 0), out = r2(+b.outside_cost || 0); if (lab < 0 || out < 0) throw new Bad('Costs cannot be below nil');
    const meter = b.meter_at === '' || b.meter_at == null ? j.meter_at : +b.meter_at;
    await db.query(`update maint_job set status = 'done', started_at = $2, finished_at = $3, cause = $4, action = $5, technician = coalesce($6, technician), checklist = $7, labour_cost = $8, outside_cost = $9, meter_at = $10 where id = $1`,
      [j.id, st, fin, str(b.cause) || null, str(b.action) || null, str(b.technician) || null, JSON.stringify(list), lab, out, meter]);
    if (j.plan_id) await db.query(`update pm_plan set last_done_on = $2, last_done_hours = $3 where id = $1`, [j.plan_id, fin.slice(0, 10), meter]);
    await audit(db, req, 'maint_job', j.id, 'update', { status: 'open' }, { status: 'done', downtime_min: j.kind === 'breakdown' ? mins(j.reported_at, fin) : mins(st, fin) });
    return { ok: true, downtime_min: j.kind === 'breakdown' ? mins(j.reported_at, fin) : mins(st, fin) }; }));
  app.post('/api/maintenance/jobs/:id/cancel', h(async (req) => { mustEdit(req); const c = companyOf(req); const j = await jobOf(c, req.params.id);
    if (j.status !== 'open') throw new Bad('Only an open job can be cancelled'); if (j.spares.length) throw new Bad('Spares were issued to this job: cancel those stock journals first, or close the job');
    await db.query(`update maint_job set status = 'cancelled' where id = $1`, [j.id]); await audit(db, req, 'maint_job', j.id, 'update', { status: 'open' }, { status: 'cancelled' }); return { ok: true }; }));

  // ---------- PM-03 downtime and cost analysis ----------
  app.get('/api/maintenance/analysis', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const to = isDate(q.to) ? q.to : todayIst(); const from = isDate(q.from) ? q.from : addDays(to, -89);
    if (from > to) throw new Bad('The period ends before it starts'); const span = days(from, to) + 1;
    const [ms, js] = await Promise.all([machines(c), jobs(c, { from, to })]); const live = js.filter((j: any) => j.status !== 'cancelled');
    const rows = ms.filter((m: any) => m.status !== 'scrapped').map((m: any) => { const mj = live.filter((j: any) => j.machine_id === m.id), bd = mj.filter((j: any) => j.kind === 'breakdown');
      const sum = (k: string) => r2(mj.reduce((a: number, j: any) => a + j[k], 0));
      return { machine_id: m.id, code: m.code, name: m.name, criticality: m.criticality, ...reliability(span * m.hours_per_day, bd.reduce((a: number, j: any) => a + downIn(j, from, to, m.hours_per_day), 0), bd.length),
        preventive_done: mj.filter((j: any) => j.kind === 'preventive' && j.status === 'done').length, spares_cost: sum('spares_cost'), labour_cost: sum('labour_cost'), outside_cost: sum('outside_cost'), total_cost: sum('total_cost') }; })
      .sort((a: any, b: any) => b.downtime_hours - a.downtime_hours || b.total_cost - a.total_cost);
    const causes = new Map<string, { cause: string; count: number; hours: number }>();
    for (const j of live.filter((j: any) => j.kind === 'breakdown' && j.cause).reverse()) { const k = j.cause.toLowerCase(); const x = causes.get(k) ?? { cause: j.cause, count: 0, hours: 0 }; x.count++; x.hours = r1(x.hours + j.downtime_min / 60); causes.set(k, x); }
    const spares = new Map<string, { item: string; qty: number; value: number }>();
    for (const j of live) for (const s of j.spares) { const x = spares.get(s.item_id) ?? { item: s.item, qty: 0, value: 0 }; x.qty = r2(x.qty + s.qty); x.value = r2(x.value + s.value); spares.set(s.item_id, x); }
    const t = (k: string) => r2(rows.reduce((a: number, r: any) => a + (r[k] || 0), 0));
    return { from, to, rows, causes: [...causes.values()].sort((a, b) => b.hours - a.hours), spares: [...spares.values()].sort((a, b) => b.value - a.value),
      totals: { breakdowns: t('breakdowns'), downtime_hours: r1(t('downtime_hours')), total_cost: t('total_cost'), spares_cost: t('spares_cost') } }; }));
  app.get('/api/maintenance/summary', h(async (req) => { const c = companyOf(req); const [ps, open] = await Promise.all([plans(c), jobs(c, { status: 'open' })]);
    return { overdue: ps.filter((p: any) => p.state === 'overdue').length, due: ps.filter((p: any) => p.state === 'due').length, open_breakdowns: open.filter((j: any) => j.kind === 'breakdown').length, open_jobs: open.length }; }));
}
