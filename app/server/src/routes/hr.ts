// HR-01 Employees, attendance and leave. The month's attendance summary (paid days, loss of pay, overtime) feeds payroll.
// Attendance for a day is what was marked; when nothing was marked it is worked out: weekly off, holiday, approved leave,
// or "not marked". Leave days skip weekly offs and holidays. Leave year = the financial year (April to March).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str, PAN, todayIst } from './common.ts';
import { setting } from './settings.ts';

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const day = (d: string) => new Date(d + 'T00:00:00Z');
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: string, n: number) => { const x = day(d); x.setUTCDate(x.getUTCDate() + n); return iso(x); };
export const yearStart = (d: string) => { const y = +d.slice(0, 4), m = +d.slice(5, 7); return `${m >= 4 ? y : y - 1}-04-01`; };
const monthDays = (ym: string) => { const [y, m] = ym.split('-').map(Number); const n = new Date(Date.UTC(y, m, 0)).getUTCDate(); return Array.from({ length: n }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`); };
export const STATUS: Record<string, string> = { P: 'Present', A: 'Absent', H: 'Half day', WO: 'Weekly off', HO: 'Holiday', L: 'On leave' };

const DEFAULT_TYPES = [
  { code: 'CL', name: 'Casual Leave', paid: true, yearly_days: 12, carry_max: 0 },
  { code: 'SL', name: 'Sick Leave', paid: true, yearly_days: 7, carry_max: 0 },
  { code: 'EL', name: 'Earned Leave', paid: true, yearly_days: 15, carry_max: 45 },
  { code: 'LOP', name: 'Leave Without Pay', paid: false, yearly_days: 0, carry_max: 0 },
];

export async function ensureLeaveTypes(db: pg.Pool | pg.PoolClient, c: string) {
  if ((await db.query('select 1 from leave_type where company_id = $1 limit 1', [c])).rowCount) return;
  for (const t of DEFAULT_TYPES) await db.query(`insert into leave_type (company_id, code, name, paid, yearly_days, carry_max) values ($1,$2,$3,$4,$5,$6) on conflict do nothing`, [c, t.code, t.name, t.paid, t.yearly_days, t.carry_max]);
}

/** Working days between two dates for an employee: weekly offs and holidays are not counted. */
async function leaveDays(db: pg.Pool | pg.PoolClient, c: string, emp: any, from: string, to: string, half: boolean) {
  const hol = new Set((await db.query(`select to_char(date,'YYYY-MM-DD') d from holiday where company_id = $1 and date between $2 and $3`, [c, from, to])).rows.map((r: any) => r.d));
  let n = 0; for (let d = from; d <= to; d = addDays(d, 1)) if (!emp.weekly_off.includes(day(d).getUTCDay()) && !hol.has(d)) n++;
  return half ? (n ? 0.5 : 0) : n;
}

/** Leave balance for a leave year: opening (carried) + entitlement for the months in service − approved leave. */
/** `leaving`: a last day not yet saved as the leaving date (full and final): leave is earned only up to it. */
export async function leaveBalance(db: pg.Pool | pg.PoolClient, c: string, empId: string, asOn: string, leaving?: string) {
  await ensureLeaveTypes(db, c);
  const ys = yearStart(asOn), ye = `${+ys.slice(0, 4) + 1}-03-31`;
  const e = (await db.query(`select to_char(doj,'YYYY-MM-DD') doj, to_char(dol,'YYYY-MM-DD') dol from employee where id = $1 and company_id = $2`, [empId, c])).rows[0];
  if (!e) throw new Bad('No such employee', 404);
  const dol = leaving && (!e.dol || leaving < e.dol) ? leaving : e.dol;
  const from = e.doj > ys ? e.doj : ys, to = dol && dol < ye ? dol : ye;
  const months = from > to ? 0 : (+to.slice(0, 4) - +from.slice(0, 4)) * 12 + (+to.slice(5, 7) - +from.slice(5, 7)) + 1;
  const types = (await db.query(`select t.id, t.code, t.name, t.paid, t.yearly_days::float yearly, t.carry_max::float carry,
      coalesce((select days::float from leave_opening o where o.employee_id = $2 and o.leave_type_id = t.id and o.year_start = $3), 0) opening,
      coalesce((select sum(days)::float from leave_request r where r.employee_id = $2 and r.leave_type_id = t.id and r.status = 'approved' and r.from_date between $3 and $4), 0) taken,
      coalesce((select sum(days)::float from leave_request r where r.employee_id = $2 and r.leave_type_id = t.id and r.status = 'pending' and r.from_date between $3 and $4), 0) pending
    from leave_type t where t.company_id = $1 and t.is_active order by t.paid desc, t.code`, [c, empId, ys, ye])).rows;
  return types.map((t: any) => { const earned = Math.round(t.yearly * months / 12 * 2) / 2; return { ...t, year_start: ys, earned, balance: t.paid ? Math.round((t.opening + earned - t.taken) * 10) / 10 : null }; });
}

/** Attendance for a month: every employee in service, every day, marked or worked out; with totals for payroll. */
export async function monthAttendance(db: pg.Pool | pg.PoolClient, c: string, ym: string, empId?: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) throw new Bad('Month as YYYY-MM');
  const days = monthDays(ym); const first = days[0], last = days[days.length - 1];
  const emps = (await db.query(`select id, code, name, department, designation, weekly_off, to_char(doj,'YYYY-MM-DD') doj, to_char(dol,'YYYY-MM-DD') dol from employee
    where company_id = $1 and doj <= $3 and (dol is null or dol >= $2) and ($4::uuid is null or id = $4) order by name`, [c, first, last, empId ?? null])).rows;
  const hol = new Map((await db.query(`select to_char(date,'YYYY-MM-DD') d, name from holiday where company_id = $1 and date between $2 and $3`, [c, first, last])).rows.map((r: any) => [r.d, r.name]));
  const marks = (await db.query(`select employee_id, to_char(date,'YYYY-MM-DD') d, status, to_char(in_time,'HH24:MI') in_time, to_char(out_time,'HH24:MI') out_time, ot_hours::float ot, note, late_min from attendance where company_id = $1 and date between $2 and $3`, [c, first, last])).rows;
  const leaves = (await db.query(`select r.employee_id, to_char(r.from_date,'YYYY-MM-DD') f, to_char(r.to_date,'YYYY-MM-DD') t, r.half_day, t.paid, t.code from leave_request r join leave_type t on t.id = r.leave_type_id
    where r.company_id = $1 and r.status = 'approved' and r.from_date <= $3 and r.to_date >= $2`, [c, first, last])).rows;
  const mk = new Map(marks.map((m: any) => [m.employee_id + m.d, m]));
  // UX-39: every N late days (late beyond the shift's grace) cut so many days' pay; off when N is 0.
  const lateEvery = Math.max(0, Math.round(Number(await setting(db, c, 'hr.late_every')) || 0)), lateCut = Math.max(0, Number(await setting(db, c, 'hr.late_cut_days')) || 0);
  return { month: ym, days, holidays: Object.fromEntries(hol), rows: emps.map((e: any) => {
    const cells: any[] = []; const t = { present: 0, half: 0, absent: 0, weekly_off: 0, holiday: 0, paid_leave: 0, unpaid_leave: 0, not_marked: 0, not_in_service: 0, ot_hours: 0, late_days: 0 };
    for (const d of days) {
      if (d < e.doj || (e.dol && d > e.dol)) { cells.push({ d, s: null }); t.not_in_service++; continue; }
      const m = mk.get(e.id + d); const lv = leaves.find((l: any) => l.employee_id === e.id && d >= l.f && d <= l.t);
      const wo = e.weekly_off.includes(day(d).getUTCDay()); const ho = hol.has(d);
      let s: string, src = 'marked', leave: string | null = null;
      if (m) { s = m.status; if (s === 'L' && lv) leave = lv.code; t.ot_hours += m.ot || 0; }
      else if (lv && !wo && !ho) { s = lv.half_day ? 'H' : 'L'; leave = lv.code; src = 'leave'; }
      else if (wo) { s = 'WO'; src = 'auto'; } else if (ho) { s = 'HO'; src = 'auto'; } else { s = ''; src = 'none'; }
      const paidLeave = lv ? lv.paid : true;
      if (m && (s === 'P' || s === 'H') && m.late_min > 0) t.late_days++;
      if (s === 'P') t.present++; else if (s === 'H') { t.half++; if (lv) { if (paidLeave) t.paid_leave += 0.5; else t.unpaid_leave += 0.5; } else t.absent += 0.5; }
      else if (s === 'A') t.absent++; else if (s === 'WO') t.weekly_off++; else if (s === 'HO') t.holiday++;
      else if (s === 'L') { if (!lv || paidLeave) t.paid_leave++; else t.unpaid_leave++; } else t.not_marked++;
      cells.push({ d, s, src, leave, in_time: m?.in_time ?? null, out_time: m?.out_time ?? null, ot: m?.ot ?? 0, note: m?.note ?? null });
    }
    const late_cut = lateEvery ? Math.floor(t.late_days / lateEvery) * lateCut : 0;
    const lop = t.absent + t.unpaid_leave + late_cut;
    const paid_days = days.length - t.not_in_service - lop;
    return { ...e, cells, totals: { ...t, present: t.present + t.half / 2, late_cut, lop, paid_days, month_days: days.length } };
  }) };
}

export function registerHr(app: FastifyInstance, db: pg.Pool) {
  const empOut = (c: string, id: string) => db.query(`select e.*, to_char(e.dob,'YYYY-MM-DD') dob, to_char(e.doj,'YYYY-MM-DD') doj, to_char(e.dol,'YYYY-MM-DD') dol, m.name manager, u.email user_email
    from employee e left join employee m on m.id = e.manager_id left join app_user u on u.id = e.user_id where e.id = $1 and e.company_id = $2`, [id, c]).then(r => r.rows[0]);
  const clean = async (c: string, b: any, id: string | null) => {
    const x: any = { name: str(b.name, 120), code: str(b.code, 20).toUpperCase(), gender: ['male', 'female', 'other'].includes(b.gender) ? b.gender : null,
      dob: isDate(b.dob) ? b.dob : null, doj: isDate(b.doj) ? b.doj : null, dol: isDate(b.dol) ? b.dol : null, department: str(b.department, 80) || null, designation: str(b.designation, 80) || null,
      branch_id: b.branch_id || null, manager_id: b.manager_id || null, user_id: b.user_id || null, email: str(b.email, 120) || null, phone: str(b.phone, 20) || null,
      pan: str(b.pan, 10).toUpperCase() || null, aadhaar_last4: String(b.aadhaar_last4 ?? '').replace(/\s/g, '') || null, uan: str(b.uan, 12) || null, esic_no: str(b.esic_no, 17) || null,
      pf_on: b.pf_on !== false, esi_on: b.esi_on !== false, pt_state: /^\d{2}$/.test(String(b.pt_state)) ? b.pt_state : null,
      bank: { acno: str(b.bank?.acno, 20) || null, ifsc: str(b.bank?.ifsc, 11).toUpperCase() || null, name: str(b.bank?.name, 80) || null },
      weekly_off: Array.isArray(b.weekly_off) ? [...new Set(b.weekly_off.map(Number).filter((n: number) => n >= 0 && n <= 6))] : [0], cost_centre_id: b.cost_centre_id || null, note: str(b.note, 300) || null,
      nps_pran: str(b.nps_pran, 12) || null, nps_er_pct: Number(b.nps_er_pct) || 0, nps_ee_pct: Number(b.nps_ee_pct) || 0, fixed_term: !!b.fixed_term, travel_grade: str(b.travel_grade, 40) || null };
    if (!x.name) throw new Bad('Enter the employee name'); if (!x.doj) throw new Bad('Enter the date of joining');
    if (x.dol && x.dol < x.doj) throw new Bad('Date of leaving is before date of joining');
    if (x.pan && !PAN.test(x.pan)) throw new Bad('PAN is not in the right format (e.g. ABCPK1234F)');
    if (x.uan && !/^\d{12}$/.test(x.uan)) throw new Bad('UAN has 12 digits');
    if (x.esic_no && !/^\d{10,17}$/.test(x.esic_no)) throw new Bad('ESIC number has 10 to 17 digits');
    if (x.aadhaar_last4 && !/^\d{4}$/.test(x.aadhaar_last4)) throw new Bad('Keep only the last 4 digits of Aadhaar');
    if (x.bank.ifsc && !IFSC.test(x.bank.ifsc)) throw new Bad('IFSC looks wrong (11 characters like HDFC0001234)');
    if (x.nps_pran && !/^\d{12}$/.test(x.nps_pran)) throw new Bad('PRAN has 12 digits');
    if (!(x.nps_er_pct >= 0 && x.nps_er_pct <= 14)) throw new Bad('Employer NPS is 0 to 14% of basic + DA');
    if (!(x.nps_ee_pct >= 0 && x.nps_ee_pct <= 20)) throw new Bad('Employee NPS is 0 to 20% of basic + DA');
    if ((x.nps_er_pct || x.nps_ee_pct) && !x.nps_pran) throw new Bad('Give the PRAN for NPS');
    if (x.weekly_off.length > 2) throw new Bad('At most 2 weekly offs');
    if (x.manager_id && x.manager_id === id) throw new Bad('An employee cannot be their own manager');
    if (!x.code) x.code = 'E' + String(Number((await db.query(`select count(*) n from employee where company_id = $1`, [c])).rows[0].n) + 1).padStart(4, '0');
    return x;
  };

  app.get('/api/hr/employees', h(async (req) => {
    const c = companyOf(req); const q = req.query || {}; const on = isDate(q.on) ? q.on : null;
    return (await db.query(`select e.id, e.code, e.name, e.department, e.designation, to_char(e.doj,'YYYY-MM-DD') doj, to_char(e.dol,'YYYY-MM-DD') dol, e.phone, e.pf_on, e.esi_on, m.name manager,
        (e.dol is null or e.dol >= coalesce($2::date, current_date)) active
      from employee e left join employee m on m.id = e.manager_id where e.company_id = $1 and ($3 = '' or e.name ilike '%'||$3||'%' or e.code ilike '%'||$3||'%' or coalesce(e.department,'') ilike '%'||$3||'%') order by e.name`, [c, on, str(q.q, 60)])).rows;
  }));
  app.get('/api/hr/employees/:id', h(async (req) => { const e = await empOut(companyOf(req), req.params.id); if (!e) throw new Bad('No such employee', 404); return e; }));
  app.post('/api/hr/employees', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const x = await clean(c, req.body || {}, null); const k = Object.keys(x);
    const r = (await db.query(`insert into employee (company_id, ${k.join(',')}) values ($1, ${k.map((_, i) => '$' + (i + 2)).join(',')}) returning id`, [c, ...k.map(f => f === 'bank' ? JSON.stringify(x[f]) : x[f])])).rows[0];
    await audit(db, req, 'employee', r.id, 'insert', null, { code: x.code, name: x.name }); return empOut(c, r.id);
  }));
  app.put('/api/hr/employees/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const old = await empOut(c, req.params.id); if (!old) throw new Bad('No such employee', 404);
    const x = await clean(c, { ...old, ...req.body }, old.id); const k = Object.keys(x);
    await db.query(`update employee set ${k.map((f, i) => `${f} = $${i + 3}`).join(', ')} where id = $1 and company_id = $2`, [old.id, c, ...k.map(f => f === 'bank' ? JSON.stringify(x[f]) : x[f])]);
    await audit(db, req, 'employee', old.id, 'update', { name: old.name, dol: old.dol }, { name: x.name, dol: x.dol }); return empOut(c, old.id);
  }));

  // ---- holidays ----
  app.get('/api/hr/holidays', h(async (req) => (await db.query(`select to_char(date,'YYYY-MM-DD') date, name from holiday where company_id = $1 and ($2::int is null or extract(year from date) = $2) order by date`, [companyOf(req), Number(req.query?.year) || null])).rows));
  app.put('/api/hr/holidays/:date', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const d = req.params.date; if (!isDate(d)) throw new Bad('Date as YYYY-MM-DD'); const name = str(req.body?.name, 80);
    if (!name) { await db.query('delete from holiday where company_id = $1 and date = $2', [c, d]); return { ok: true, removed: true }; }
    await db.query(`insert into holiday (company_id, date, name) values ($1,$2,$3) on conflict (company_id, date) do update set name = excluded.name`, [c, d, name]); return { ok: true };
  }));

  // ---- attendance ----
  app.get('/api/hr/attendance', h(async (req) => monthAttendance(db, companyOf(req), str(req.query?.month, 7) || new Date().toISOString().slice(0, 7), req.query?.employee_id || undefined)));
  const mark = async (cl: pg.Pool | pg.PoolClient, req: any, c: string, empId: string, d: string, b: any) => {
    if (!isDate(d)) throw new Bad('Date as YYYY-MM-DD');
    const e = (await cl.query(`select to_char(doj,'YYYY-MM-DD') doj, to_char(dol,'YYYY-MM-DD') dol, name from employee where id = $1 and company_id = $2`, [empId, c])).rows[0];
    if (!e) throw new Bad('No such employee', 404);
    if (d < e.doj || (e.dol && d > e.dol)) throw new Bad(`${e.name} was not in service on ${d}`);
    if (b.status === '' || b.status == null) { await cl.query('delete from attendance where employee_id = $1 and date = $2', [empId, d]); return; }
    if (!STATUS[b.status]) throw new Bad('Status is P, A, H, WO, HO or L');
    const tm = (v: unknown) => /^\d{2}:\d{2}$/.test(String(v)) ? String(v) : null; const ot = Number(b.ot_hours) || 0; if (ot < 0 || ot > 24) throw new Bad('Overtime hours 0 to 24');
    await cl.query(`insert into attendance (company_id, employee_id, date, status, in_time, out_time, ot_hours, note, marked_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      on conflict (employee_id, date) do update set status = excluded.status, in_time = excluded.in_time, out_time = excluded.out_time, ot_hours = excluded.ot_hours, note = excluded.note, marked_by = excluded.marked_by`,
      [c, empId, d, b.status, tm(b.in_time), tm(b.out_time), ot, str(b.note, 200) || null, req.user.id]);
  };
  app.put('/api/hr/attendance/:employee/:date', h(async (req) => { mustEdit(req); const c = companyOf(req); await mark(db, req, c, req.params.employee, req.params.date, req.body || {}); return { ok: true }; }));
  // Mark many at once: one day for several people, or several days for one person.
  app.post('/api/hr/attendance/bulk', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const list = Array.isArray(b.marks) ? b.marks : [];
    if (!list.length || list.length > 3000) throw new Bad('Nothing to mark');
    const cl = await db.connect(); let n = 0;
    try { await cl.query('begin'); for (const m of list) { await mark(cl, req, c, m.employee_id, m.date, m); n++; } await cl.query('commit'); }
    catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    await audit(db, req, 'attendance', String(list[0].date), 'update', null, { marked: n }); return { ok: true, marked: n };
  }));

  // ---- leave ----
  app.get('/api/hr/leave-types', h(async (req) => { const c = companyOf(req); await ensureLeaveTypes(db, c);
    return (await db.query(`select id, code, name, paid, yearly_days::float yearly_days, carry_max::float carry_max, is_active from leave_type where company_id = $1 order by paid desc, code`, [c])).rows; }));
  app.put('/api/hr/leave-types/:code', h(async (req) => {
    mustEdit(req); const c = companyOf(req); await ensureLeaveTypes(db, c); const b: any = req.body || {}; const code = str(req.params.code, 8).toUpperCase(); if (!/^[A-Z]{1,8}$/.test(code)) throw new Bad('Code: letters only');
    const y = Number(b.yearly_days ?? 0), cm = Number(b.carry_max ?? 0); if (!(y >= 0 && y <= 366) || !(cm >= 0 && cm <= 366)) throw new Bad('Days 0 to 366');
    await db.query(`insert into leave_type (company_id, code, name, paid, yearly_days, carry_max, is_active) values ($1,$2,$3,$4,$5,$6,$7)
      on conflict (company_id, code) do update set name = excluded.name, paid = excluded.paid, yearly_days = excluded.yearly_days, carry_max = excluded.carry_max, is_active = excluded.is_active`,
      [c, code, str(b.name, 60) || code, b.paid !== false, y, cm, b.is_active !== false]); return { ok: true };
  }));
  app.get('/api/hr/leave-balance/:employee', h(async (req) => leaveBalance(db, companyOf(req), req.params.employee, isDate(req.query?.on) ? req.query.on : todayIst())));
  app.put('/api/hr/leave-opening/:employee', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const ys = yearStart(isDate(b.on) ? b.on : todayIst());
    const t = (await db.query(`select id from leave_type where company_id = $1 and code = $2`, [c, str(b.code, 8).toUpperCase()])).rows[0]; if (!t) throw new Bad('No such leave type');
    if (!(await db.query('select 1 from employee where id = $1 and company_id = $2', [req.params.employee, c])).rowCount) throw new Bad('No such employee', 404);
    await db.query(`insert into leave_opening (employee_id, leave_type_id, year_start, days) values ($1,$2,$3,$4) on conflict (employee_id, leave_type_id, year_start) do update set days = excluded.days`, [req.params.employee, t.id, ys, Number(b.days) || 0]);
    return leaveBalance(db, c, req.params.employee, ys);
  }));
  app.get('/api/hr/leaves', h(async (req) => {
    const c = companyOf(req); const q = req.query || {};
    return (await db.query(`select r.id, r.employee_id, e.name employee, e.code, t.code type, t.name type_name, t.paid, to_char(r.from_date,'YYYY-MM-DD') from_date, to_char(r.to_date,'YYYY-MM-DD') to_date, r.half_day, r.days::float days, r.reason, r.status,
        u.name decided_by, to_char(r.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') applied
      from leave_request r join employee e on e.id = r.employee_id join leave_type t on t.id = r.leave_type_id left join app_user u on u.id = r.decided_by
      where r.company_id = $1 and ($2 = '' or r.status = $2) and ($3::uuid is null or r.employee_id = $3) order by r.from_date desc limit 500`, [c, str(q.status, 10), q.employee_id || null])).rows;
  }));
  // A request: the person's own (an employee linked to the signed-in user) or entered by the office.
  app.post('/api/hr/leaves', h(async (req) => {
    const c = companyOf(req); const b: any = req.body || {}; await ensureLeaveTypes(db, c);
    const self = (await db.query(`select id from employee where company_id = $1 and user_id = $2`, [c, req.user.id])).rows[0];
    const empId = b.employee_id || self?.id; if (!empId) throw new Bad('Choose the employee');
    if (empId !== self?.id) mustEdit(req);
    const emp = (await db.query(`select id, name, weekly_off, to_char(doj,'YYYY-MM-DD') doj, to_char(dol,'YYYY-MM-DD') dol from employee where id = $1 and company_id = $2`, [empId, c])).rows[0]; if (!emp) throw new Bad('No such employee', 404);
    const t = (await db.query(`select id, code, name, paid from leave_type where company_id = $1 and code = $2 and is_active`, [c, str(b.type, 8).toUpperCase()])).rows[0]; if (!t) throw new Bad('Choose the leave type');
    if (!isDate(b.from_date)) throw new Bad('Enter the first day'); const to = isDate(b.to_date) ? b.to_date : b.from_date; if (to < b.from_date) throw new Bad('Last day is before the first day');
    if (b.half_day && to !== b.from_date) throw new Bad('A half day is one day');
    if (b.from_date < emp.doj || (emp.dol && to > emp.dol)) throw new Bad(`${emp.name} is not in service for those dates`);
    if (yearStart(b.from_date) !== yearStart(to)) throw new Bad('Split leave that runs across 31 March into two requests');
    const clash = (await db.query(`select to_char(from_date,'DD-MM-YYYY') f from leave_request where employee_id = $1 and status in ('pending','approved') and from_date <= $3 and to_date >= $2 limit 1`, [empId, b.from_date, to])).rows[0];
    if (clash) throw new Bad(`There is already leave from ${clash.f} over these dates`, 409);
    const days = await leaveDays(db, c, emp, b.from_date, to, !!b.half_day); if (!days) throw new Bad('Those days are all weekly offs or holidays');
    if (t.paid) { const bal = (await leaveBalance(db, c, empId, b.from_date)).find((x: any) => x.id === t.id)!; if (bal.balance - bal.pending < days) throw new Bad(`Only ${Math.max(bal.balance - bal.pending, 0)} days of ${t.name} left${bal.pending ? ' (counting requests waiting)' : ''}; use Leave Without Pay for the rest`, 409); }
    const r = (await db.query(`insert into leave_request (company_id, employee_id, leave_type_id, from_date, to_date, half_day, days, reason, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [c, empId, t.id, b.from_date, to, !!b.half_day, days, str(b.reason, 300) || null, req.user.id])).rows[0];
    await audit(db, req, 'leave_request', r.id, 'insert', null, { employee: emp.name, type: t.code, from: b.from_date, to, days });
    return { id: r.id, days };
  }));
  // Approve or reject: owner/accountant, or the employee's manager (a user linked to the manager's employee record).
  app.post('/api/hr/leaves/:id/:action', h(async (req) => {
    const c = companyOf(req); const act = req.params.action; if (!['approve', 'reject', 'cancel'].includes(act)) throw new Bad('Approve, reject or cancel', 404);
    const r = (await db.query(`select r.*, e.manager_id, e.user_id emp_user, to_char(r.from_date,'YYYY-MM-DD') f from leave_request r join employee e on e.id = r.employee_id where r.id = $1 and r.company_id = $2`, [req.params.id, c])).rows[0];
    if (!r) throw new Bad('No such request', 404);
    const mgrUser = r.manager_id ? (await db.query('select user_id from employee where id = $1', [r.manager_id])).rows[0]?.user_id : null;
    const office = ['owner', 'accountant'].includes(req.user.role);
    if (act === 'cancel') { if (!(office || r.emp_user === req.user.id)) throw new Bad('Only the employee or the office can cancel', 403); if (!['pending', 'approved'].includes(r.status)) throw new Bad('This request is already ' + r.status, 409); }
    else { if (!(office || (mgrUser && mgrUser === req.user.id))) throw new Bad('Only the manager or the office can decide leave', 403); if (r.emp_user && r.emp_user === req.user.id) throw new Bad('You cannot approve your own leave', 403); if (r.status !== 'pending') throw new Bad('This request is already ' + r.status, 409); }
    const st = act === 'approve' ? 'approved' : act === 'reject' ? 'rejected' : 'cancelled';
    await db.query(`update leave_request set status = $2, decided_by = $3, decided_at = now() where id = $1`, [r.id, st, req.user.id]);
    await audit(db, req, 'leave_request', r.id, act === 'approve' ? 'post' : 'cancel', { status: r.status }, { status: st });
    return { ok: true, status: st };
  }));
}
