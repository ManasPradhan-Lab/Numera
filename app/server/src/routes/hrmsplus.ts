// HR-12..17 HRMS, deeper (kept apart from hr.ts and hrms.ts):
// HR-12 organisation: departments (with head and cost centre), grades (pay band, notice period), designations, sanctioned
//       positions against people in place (vacancies), org chart from managers.
// HR-13 attendance regularisation: the employee asks (missed punch, on duty, work from home); the manager or the office
//       approves; the day becomes present. Not for a month already paid, nor more than 30 days back.
// HR-14 training and skills: programmes with seats, attendance, score and feedback; mandatory training compliance with
//       re-certification; skills matrix, raised by passing a training.
// HR-15 HR letters from templates with merge fields, numbered; company assets with employees, returned or recovered.
// HR-16 exit: resignation (self or office), notice from the grade, last day, buy-out, clearance by area (assets, loans,
//       claims), exit interview; cleared sets the leaving date, ready for full and final.
// HR-17 HR analytics: headcount, joiners, leavers, attrition, tenure, age, gender, cost by department, leave and attendance.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from './common.ts';

const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const isMonth = (v: any): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const r1 = (n: number) => Math.round(n * 10) / 10, r2 = (n: number) => Math.round(n * 100) / 100;
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const addMonths = (d: string, n: number) => { const x = new Date(Date.parse(d + 'T00:00:00Z')); const day = x.getUTCDate(); x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + n); const last = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate(); x.setUTCDate(Math.min(day, last)); return x.toISOString().slice(0, 10); };
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const OFFICE = ['owner', 'accountant', 'ca_reviewer'];
const AREAS: Record<string, string> = { manager: 'Reporting manager', it: 'IT', admin: 'Admin', accounts: 'Accounts', hr: 'HR', store: 'Stores' };
const STD_CLEARANCE: [string, string][] = [['manager', 'Work handed over'], ['it', 'E-mail and system logins closed'], ['admin', 'ID card and access card back'], ['accounts', 'Advances, claims and loans settled'], ['hr', 'Exit interview done'], ['hr', 'Documents returned / relieving letter ready']];
const ATT_KIND: Record<string, string> = { missed_punch: 'Missed punch', on_duty: 'On duty (outside work)', wfh: 'Work from home' };

/** Fill {{field}} in a letter; any field left without a value is reported. */
export function mergeLetter(body: string, vals: Record<string, string | number | null | undefined>) {
  const missing = new Set<string>();
  const out = body.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, k) => { const v = vals[k]; if (v == null || v === '') { missing.add(k); return `{{${k}}}`; } return String(v); });
  return { text: out, missing: [...missing] };
}
/** Last working day: notice counted from the day after resignation, less days bought out. */
export function lastDay(resignOn: string, noticeDays: number, buyout = 0) { return addDays(resignOn, Math.max(0, noticeDays - buyout)); }
/** Annualised attrition %: leavers over average headcount, scaled to a year. */
export function attrition(leavers: number, openHc: number, closeHc: number, periodDays: number) { const avg = (openHc + closeHc) / 2; return avg > 0 && periodDays > 0 ? r1(leavers / avg * 100 * 365 / periodDays) : null; }
/** Training is valid on a date when attended and, if it has a validity, not yet run out. */
export function trainingValid(attendedOn: string | null, validMonths: number | null, on: string) { if (!attendedOn) return false; return !validMonths || addMonths(attendedOn, validMonths) > on; }

const DEFAULT_TEMPLATES: [string, string, string, string][] = [
  ['OFFER', 'offer', 'Offer Letter', `Date: {{date}}\n\nDear {{name}},\n\nWe are pleased to offer you the position of {{designation}} in our {{department}} department at {{company}}, at a cost to company of ₹{{ctc}} a year. Your date of joining will be {{doj}}.\n\nThis offer is subject to the verification of your documents and references. Please sign and return a copy as your acceptance.\n\nFor {{company}}\n\nAuthorised Signatory`],
  ['APPT', 'appointment', 'Appointment Letter', `Date: {{date}}\n\nDear {{name}} ({{code}}),\n\nFurther to your acceptance of our offer, you are appointed as {{designation}} in the {{department}} department with effect from {{doj}}, at a cost to company of ₹{{ctc}} a year. You will be on probation for six months. Your notice period is {{notice_days}} days.\n\nYou will follow the rules and policies of the company as in force from time to time.\n\nFor {{company}}\n\nAuthorised Signatory`],
  ['CONF', 'confirmation', 'Confirmation Letter', `Date: {{date}}\n\nDear {{name}} ({{code}}),\n\nWe are happy to confirm your services as {{designation}} with effect from {{effective}}. All other terms of your appointment remain the same.\n\nFor {{company}}\n\nAuthorised Signatory`],
  ['INCR', 'increment', 'Increment Letter', `Date: {{date}}\n\nDear {{name}} ({{code}}),\n\nIn recognition of your work, your cost to company is revised to ₹{{ctc}} a year with effect from {{effective}}.\n\nWe look forward to your continued contribution.\n\nFor {{company}}\n\nAuthorised Signatory`],
  ['WARN', 'warning', 'Warning Letter', `Date: {{date}}\n\nDear {{name}} ({{code}}),\n\nIt has come to our notice that {{matter}}. This is not acceptable. You are warned to not repeat it; a repeat may lead to disciplinary action.\n\nFor {{company}}\n\nAuthorised Signatory`],
  ['EXPR', 'experience', 'Experience Certificate', `Date: {{date}}\n\nTO WHOM IT MAY CONCERN\n\nThis is to certify that {{name}} worked with {{company}} as {{designation}} in the {{department}} department from {{doj}} to {{dol}}.\n\nWe wish {{name}} success in the future.\n\nFor {{company}}\n\nAuthorised Signatory`],
  ['RELV', 'relieving', 'Relieving Letter', `Date: {{date}}\n\nDear {{name}} ({{code}}),\n\nFurther to your resignation, you are relieved from the services of {{company}} at the close of business on {{dol}}, after the handing over of charge and the clearance of dues.\n\nFor {{company}}\n\nAuthorised Signatory`],
];

export function registerHrmsMore(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: FastifyRequest, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j; };
  const nextNo = async (c: string, table: string, pre: string) => `${pre}/${String(+(await db.query(`select coalesce(max((regexp_match(number, '(\\d+)$'))[1]::int), 0) n from ${table} where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0')}`;
  const numbered = async (c: string, table: string, pre: string, sql: (n: string) => Promise<any>) => { for (let k = 0; k < 5; k++) { const n = await nextNo(c, table, pre); try { return { number: n, row: await sql(n) }; } catch (e: any) { if (e.code !== '23505' || !/number/.test(e.constraint || e.detail || '')) throw e; } } throw new Bad('Could not number it', 409); };
  const empOf = async (c: string, id: any) => { const e = (await db.query(`select e.id, e.code, e.name, e.department, e.designation, e.manager_id, e.user_id, e.grade_id, g.notice_days, g.name grade, to_char(e.doj,'YYYY-MM-DD') doj, to_char(e.dol,'YYYY-MM-DD') dol
      from employee e left join org_grade g on g.id = e.grade_id where e.id = $1 and e.company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!e) throw new Bad('No such employee', 404); return e; };
  const selfOf = async (req: any) => { const c = companyOf(req); const e = (await db.query(`select id from employee where company_id = $1 and user_id = $2`, [c, req.user?.id])).rows[0]; if (!e) throw new Bad('Your login is not linked to an employee record: ask HR', 404); return empOf(c, e.id); };
  const isOffice = (req: any) => OFFICE.includes(req.user?.role);

  // ---------- HR-12 organisation ----------
  const depts = async (c: string) => (await db.query(`select d.id, d.code, d.name, d.parent_id, p.name parent, d.head_id, e.name head, d.cost_centre_id, cc.name cost_centre,
      (select count(*)::int from employee x where x.company_id = d.company_id and lower(coalesce(x.department,'')) = lower(d.name) and (x.dol is null or x.dol >= $2)) people
    from org_department d left join org_department p on p.id = d.parent_id left join employee e on e.id = d.head_id left join cost_centre cc on cc.id = d.cost_centre_id where d.company_id = $1 order by d.code`, [c, todayIst()])).rows;
  app.get('/api/hrms/org/departments', h(async (req) => depts(companyOf(req))));
  const cleanDept = async (c: string, b: any, id?: string) => { const code = str(b.code, 20).toUpperCase(), name = str(b.name, 80); if (!code || !name) throw new Bad('Give the code and name');
    const parent = b.parent_id || null; if (parent) { if (parent === id) throw new Bad('A department cannot sit under itself');
      if (id) { let up: string | null = parent; for (let k = 0; up && k < 50; k++) { up = (await db.query(`select parent_id from org_department where id = $1 and company_id = $2`, [up, c]).catch(() => ({ rows: [] }))).rows[0]?.parent_id ?? null; if (up === id) throw new Bad('That department sits under this one: it cannot also be above it'); } } if (!(await db.query(`select 1 from org_department where id = $1 and company_id = $2`, [parent, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('Choose the department above it'); }
    const head = b.head_id || null; if (head) await empOf(c, head);
    const cc = b.cost_centre_id || null; if (cc && !(await db.query(`select 1 from cost_centre where id = $1 and company_id = $2`, [cc, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('Choose a cost centre of this company');
    return { code, name, parent, head, cc }; };
  const dup = (e: any, what: string) => { if (e.code === '23505') throw new Bad(`That ${what} is already there`, 409); throw e; };
  app.post('/api/hrms/org/departments', h(async (req) => { mustEdit(req); const c = companyOf(req); const v = await cleanDept(c, req.body || {});
    const r = (await db.query(`insert into org_department (company_id, code, name, parent_id, head_id, cost_centre_id) values ($1,$2,$3,$4,$5,$6) returning id`, [c, v.code, v.name, v.parent, v.head, v.cc]).catch(e => dup(e, 'code or name'))).rows[0];
    await audit(db, req, 'org_department', r.id, 'insert', null, v); return { id: r.id }; }));
  app.put('/api/hrms/org/departments/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const old = (await depts(c)).find((d: any) => d.id === req.params.id); if (!old) throw new Bad('No department like that', 404);
    const v = await cleanDept(c, { ...old, ...(req.body || {}) }, old.id);
    await db.query(`update org_department set code=$2, name=$3, parent_id=$4, head_id=$5, cost_centre_id=$6 where id = $1`, [old.id, v.code, v.name, v.parent, v.head, v.cc]).catch(e => dup(e, 'code or name'));
    if (v.name !== old.name) await db.query(`update employee set department = $3 where company_id = $1 and lower(department) = lower($2)`, [c, old.name, v.name]);
    await audit(db, req, 'org_department', old.id, 'update', old, v); return { ok: true }; }));
  app.delete('/api/hrms/org/departments/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const old = (await depts(c)).find((d: any) => d.id === req.params.id); if (!old) throw new Bad('No department like that', 404);
    if (old.people) throw new Bad(`${old.people} people are in ${old.name}`, 409); if ((await db.query(`select 1 from org_department where parent_id = $1`, [old.id])).rowCount) throw new Bad('Departments sit under it', 409);
    await db.query(`delete from org_department where id = $1`, [old.id]); await audit(db, req, 'org_department', old.id, 'delete', old, null); return { ok: true }; }));
  const grades = async (c: string) => (await db.query(`select g.id, g.code, g.name, g.rank, g.min_ctc::float min_ctc, g.max_ctc::float max_ctc, g.notice_days, (select count(*)::int from employee e where e.grade_id = g.id and e.dol is null) people from org_grade g where g.company_id = $1 order by g.rank, g.code`, [c])).rows;
  app.get('/api/hrms/org/grades', h(async (req) => grades(companyOf(req))));
  const cleanGrade = (b: any) => { const code = str(b.code, 10).toUpperCase(), name = str(b.name, 60); if (!code || !name) throw new Bad('Give the code and name');
    const min = b.min_ctc === '' || b.min_ctc == null ? null : +b.min_ctc, max = b.max_ctc === '' || b.max_ctc == null ? null : +b.max_ctc; if ((min != null && !(min >= 0)) || (max != null && !(max >= 0))) throw new Bad('Pay band cannot be negative'); if (min != null && max != null && max < min) throw new Bad('The top of the band is below the bottom');
    const nd = b.notice_days === '' || b.notice_days == null ? 30 : Math.round(+b.notice_days); if (!(nd >= 0 && nd <= 180)) throw new Bad('Notice is 0 to 180 days');
    return { code, name, rank: Math.round(+b.rank || 0), min, max, nd }; };
  app.post('/api/hrms/org/grades', h(async (req) => { mustEdit(req); const c = companyOf(req); const v = cleanGrade(req.body || {});
    const r = (await db.query(`insert into org_grade (company_id, code, name, rank, min_ctc, max_ctc, notice_days) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, v.code, v.name, v.rank, v.min, v.max, v.nd]).catch(e => dup(e, 'code'))).rows[0];
    await audit(db, req, 'org_grade', r.id, 'insert', null, v); return { id: r.id }; }));
  app.put('/api/hrms/org/grades/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const old = (await grades(c)).find((g: any) => g.id === req.params.id); if (!old) throw new Bad('No grade like that', 404);
    const v = cleanGrade({ ...old, notice_days: old.notice_days, ...(req.body || {}) });
    await db.query(`update org_grade set code=$2, name=$3, rank=$4, min_ctc=$5, max_ctc=$6, notice_days=$7 where id = $1`, [old.id, v.code, v.name, v.rank, v.min, v.max, v.nd]).catch(e => dup(e, 'code'));
    await audit(db, req, 'org_grade', old.id, 'update', old, v); return { ok: true }; }));
  const desigs = async (c: string) => (await db.query(`select d.id, d.name, d.grade_id, g.name grade, (select count(*)::int from employee e where e.company_id = d.company_id and lower(coalesce(e.designation,'')) = lower(d.name) and e.dol is null) people
    from org_designation d left join org_grade g on g.id = d.grade_id where d.company_id = $1 order by g.rank nulls last, d.name`, [c])).rows;
  app.get('/api/hrms/org/designations', h(async (req) => desigs(companyOf(req))));
  app.post('/api/hrms/org/designations', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const name = str(b.name, 80); if (!name) throw new Bad('Give the designation');
    const g = b.grade_id || null; if (g && !(await grades(c)).some((x: any) => x.id === g)) throw new Bad('Choose a grade');
    const r = (await db.query(`insert into org_designation (company_id, name, grade_id) values ($1,$2,$3) returning id`, [c, name, g]).catch(e => dup(e, 'designation'))).rows[0];
    await audit(db, req, 'org_designation', r.id, 'insert', null, { name }); return { id: r.id }; }));
  app.put('/api/hrms/org/designations/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const old = (await desigs(c)).find((d: any) => d.id === req.params.id); if (!old) throw new Bad('No designation like that', 404);
    const b: any = { ...old, ...(req.body || {}) }; const name = str(b.name, 80); if (!name) throw new Bad('Give the designation'); const g = b.grade_id || null; if (g && !(await grades(c)).some((x: any) => x.id === g)) throw new Bad('Choose a grade');
    await db.query(`update org_designation set name = $2, grade_id = $3 where id = $1`, [old.id, name, g]).catch(e => dup(e, 'designation'));
    if (name !== old.name) await db.query(`update employee set designation = $3 where company_id = $1 and lower(designation) = lower($2)`, [c, old.name, name]);
    if (b.apply_grade && g) await db.query(`update employee set grade_id = $3 where company_id = $1 and lower(designation) = lower($2) and dol is null`, [c, name, g]);
    await audit(db, req, 'org_designation', old.id, 'update', old, { name, grade_id: g }); return { ok: true }; }));
  app.put('/api/hrms/org/employee', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const e = await empOf(c, b.employee_id);
    const g = b.grade_id || null; if (g && !(await grades(c)).some((x: any) => x.id === g)) throw new Bad('Choose a grade');
    const dep = b.department_id ? (await depts(c)).find((d: any) => d.id === b.department_id) : null; if (b.department_id && !dep) throw new Bad('Choose a department');
    const des = b.designation_id ? (await desigs(c)).find((d: any) => d.id === b.designation_id) : null; if (b.designation_id && !des) throw new Bad('Choose a designation');
    await db.query(`update employee set grade_id = coalesce($2, grade_id), department = coalesce($3, department), designation = coalesce($4, designation) where id = $1`, [e.id, g, dep?.name ?? null, des?.name ?? null]);
    await audit(db, req, 'employee', e.id, 'update', { department: e.department, designation: e.designation, grade: e.grade }, { department: dep?.name, designation: des?.name, grade_id: g }); return { ok: true }; }));
  app.get('/api/hrms/org/positions', h(async (req) => { const c = companyOf(req); const on = todayIst();
    const pos = (await db.query(`select p.id, p.department_id, d.name department, p.designation_id, g.name designation, p.sanctioned,
        (select count(*)::int from employee e where e.company_id = p.company_id and lower(coalesce(e.department,'')) = lower(d.name) and lower(coalesce(e.designation,'')) = lower(g.name) and (e.dol is null or e.dol >= $2)) filled,
        (select coalesce(sum(j.openings),0)::int from job_opening j where j.company_id = p.company_id and j.status = 'open' and lower(coalesce(j.department,'')) = lower(d.name) and lower(j.title) = lower(g.name)) openings
      from org_position p join org_department d on d.id = p.department_id join org_designation g on g.id = p.designation_id where p.company_id = $1 order by d.name, g.name`, [c, on]).catch(async () =>
      (await db.query(`select p.id, p.department_id, d.name department, p.designation_id, g.name designation, p.sanctioned,
        (select count(*)::int from employee e where e.company_id = p.company_id and lower(coalesce(e.department,'')) = lower(d.name) and lower(coalesce(e.designation,'')) = lower(g.name) and (e.dol is null or e.dol >= $2)) filled, 0 openings
      from org_position p join org_department d on d.id = p.department_id join org_designation g on g.id = p.designation_id where p.company_id = $1 order by d.name, g.name`, [c, on])))).rows;
    const unplaced = (await db.query(`select e.id, e.code, e.name, e.department, e.designation from employee e where e.company_id = $1 and e.dol is null and (
        not exists (select 1 from org_department d where d.company_id = e.company_id and lower(d.name) = lower(coalesce(e.department,'')))
        or not exists (select 1 from org_designation g where g.company_id = e.company_id and lower(g.name) = lower(coalesce(e.designation,'')))) order by e.code`, [c])).rows;
    return { positions: pos.map((p: any) => ({ ...p, vacant: Math.max(0, p.sanctioned - p.filled), over: Math.max(0, p.filled - p.sanctioned) })), unplaced }; }));
  app.put('/api/hrms/org/positions', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const n = Math.round(+b.sanctioned); if (!(n >= 0)) throw new Bad('Sanctioned count is 0 or more');
    if (!(await depts(c)).some((d: any) => d.id === b.department_id)) throw new Bad('Choose the department'); if (!(await desigs(c)).some((d: any) => d.id === b.designation_id)) throw new Bad('Choose the designation');
    await db.query(`insert into org_position (company_id, department_id, designation_id, sanctioned) values ($1,$2,$3,$4) on conflict (department_id, designation_id) do update set sanctioned = excluded.sanctioned`, [c, b.department_id, b.designation_id, n]);
    await audit(db, req, 'org_position', b.department_id, 'update', null, { designation_id: b.designation_id, sanctioned: n }); return { ok: true }; }));
  app.get('/api/hrms/org/chart', h(async (req) => { const c = companyOf(req); const on = todayIst();
    const es = (await db.query(`select e.id, e.code, e.name, e.designation, e.department, e.manager_id, g.name grade from employee e left join org_grade g on g.id = e.grade_id where e.company_id = $1 and (e.dol is null or e.dol >= $2) order by e.name`, [c, on])).rows;
    const ids = new Set(es.map((e: any) => e.id)); const kids = new Map<string, any[]>(); for (const e of es) { const p = e.manager_id && ids.has(e.manager_id) ? e.manager_id : ''; kids.set(p, [...(kids.get(p) ?? []), e]); }
    const out: any[] = []; const seen = new Set<string>(); const walk = (p: string, depth: number) => { for (const e of kids.get(p) ?? []) { if (seen.has(e.id)) continue; seen.add(e.id); out.push({ ...e, depth, reports: (kids.get(e.id) ?? []).length }); walk(e.id, depth + 1); } };
    walk('', 0); for (const e of es) if (!seen.has(e.id)) out.push({ ...e, depth: 0, reports: 0, loop: true }); return out; }));

  // ---------- HR-13 attendance regularisation ----------
  const attReqs = async (c: string, o: { id?: string; emp?: string; manager?: string; status?: string }) => (await db.query(`select r.id, r.employee_id, e.code, e.name, e.manager_id, to_char(r.date,'YYYY-MM-DD') date, r.kind, to_char(r.in_time,'HH24:MI') in_time, to_char(r.out_time,'HH24:MI') out_time, r.reason, r.status, r.note, u.name decided_by,
      (select a.status from attendance a where a.employee_id = r.employee_id and a.date = r.date) marked
    from att_request r join employee e on e.id = r.employee_id left join app_user u on u.id = r.decided_by where r.company_id = $1 ${o.id ? 'and r.id = $2' : `and ($2::uuid is null or r.employee_id = $2) and ($3::uuid is null or e.manager_id = $3) and ($4::text is null or r.status = $4)`}
    order by r.status = 'pending' desc, r.date desc limit 300`, o.id ? [c, o.id] : [c, o.emp ?? null, o.manager ?? null, o.status ?? null])).rows;
  const askAtt = async (c: string, e: any, b: any) => { if (!isDate(b.date)) throw new Bad('Give the date'); const on = todayIst(); if (b.date > on) throw new Bad('The date is still ahead'); if (days(b.date, on) > 30) throw new Bad('Only the last 30 days can be corrected: ask HR');
    if (b.date < (e.doj ?? '0000')) throw new Bad('The date is before your joining');
    if (!ATT_KIND[b.kind]) throw new Bad('Choose what happened'); const reason = str(b.reason, 300); if (!reason) throw new Bad('Give the reason');
    const t = (v: any) => v ? String(v).slice(0, 5) : null; const tin = t(b.in_time), tout = t(b.out_time); for (const x of [tin, tout]) if (x && !/^([01]\d|2[0-3]):[0-5]\d$/.test(x)) throw new Bad('Time looks like 09:30');
    if (b.kind === 'missed_punch' && !tin && !tout) throw new Bad('Give the in or out time you missed'); if (tin && tout && tout <= tin) throw new Bad('Out time is before in time');
    if ((await db.query(`select 1 from payslip s join payroll_run p on p.id = s.run_id where s.employee_id = $1 and p.month = $2 and p.status = 'posted'`, [e.id, b.date.slice(0, 7)])).rowCount) throw new Bad('Salary for that month is already paid: ask HR');
    const r = (await db.query(`insert into att_request (company_id, employee_id, date, kind, in_time, out_time, reason) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, e.id, b.date, b.kind, tin, tout, reason])
      .catch(x => { if (x.code === '23505') throw new Bad('A request for that day is already there', 409); throw x; })).rows[0]; return { id: r.id }; };
  const decideAtt = async (req: any, c: string, r: any, act: string, note: string) => { if (r.status !== 'pending') throw new Bad(`Already ${r.status}`, 409);
    if (act === 'reject' && !note) throw new Bad('Give the reason');
    if (act === 'approve') { if ((await db.query(`select 1 from payslip s join payroll_run p on p.id = s.run_id where s.employee_id = $1 and p.month = $2 and p.status = 'posted'`, [r.employee_id, r.date.slice(0, 7)])).rowCount) throw new Bad('Salary for that month is already paid', 409);
      await db.query(`insert into attendance (company_id, employee_id, date, status, in_time, out_time, note, marked_by, source) values ($1,$2,$3,'P',$4,$5,$6,$7,'manual')
        on conflict (employee_id, date) do update set status = 'P', in_time = coalesce(excluded.in_time, attendance.in_time), out_time = coalesce(excluded.out_time, attendance.out_time), note = excluded.note, marked_by = excluded.marked_by`,
        [c, r.employee_id, r.date, r.in_time, r.out_time, `${ATT_KIND[r.kind]}: ${r.reason}`.slice(0, 200), req.user?.id ?? null]); }
    await db.query(`update att_request set status = $2, note = $3, decided_by = $4, decided_at = now() where id = $1`, [r.id, act === 'approve' ? 'approved' : 'rejected', note || null, req.user?.id ?? null]);
    await audit(db, req, 'att_request', r.id, 'update', { status: 'pending' }, { status: act === 'approve' ? 'approved' : 'rejected', date: r.date, employee: r.code }); return { ok: true }; };
  app.get('/api/me/att-requests', h(async (req) => { const c = companyOf(req); const e = await selfOf(req); return { mine: await attReqs(c, { emp: e.id }), team: await attReqs(c, { manager: e.id, status: 'pending' }) }; }));
  app.post('/api/me/att-requests', h(async (req) => { const c = companyOf(req); const e = await selfOf(req); const r = await askAtt(c, e, req.body || {}); await audit(db, req, 'att_request', r.id, 'insert', null, { employee: e.code, date: req.body?.date }); return r; }));
  app.post('/api/me/att-requests/:id/:act', h(async (req) => { const c = companyOf(req); const e = await selfOf(req); const r = (await attReqs(c, { id: req.params.id }).catch(() => []))[0]; if (!r) throw new Bad('No request like that', 404);
    if (!['approve', 'reject'].includes(req.params.act)) throw new Bad('Unknown action', 404); if (r.employee_id === e.id) throw new Bad('Your own request goes to your manager', 403); if (r.manager_id !== e.id) throw new Bad('Only the manager decides this', 403);
    return decideAtt(req, c, r, req.params.act, str(req.body?.note, 200)); }));
  app.get('/api/hrms/att-requests', h(async (req) => attReqs(companyOf(req), { status: ['pending', 'approved', 'rejected'].includes(req.query?.status) ? req.query.status : undefined })));
  app.post('/api/hrms/att-requests', h(async (req) => { mustEdit(req); const c = companyOf(req); const e = await empOf(c, req.body?.employee_id); const r = await askAtt(c, e, req.body || {}); await audit(db, req, 'att_request', r.id, 'insert', null, { employee: e.code, date: req.body?.date, by: 'office' }); return r; }));
  app.post('/api/hrms/att-requests/:id/:act', h(async (req) => { mustEdit(req); const c = companyOf(req); const r = (await attReqs(c, { id: req.params.id }).catch(() => []))[0]; if (!r) throw new Bad('No request like that', 404);
    if (!['approve', 'reject'].includes(req.params.act)) throw new Bad('Unknown action', 404); return decideAtt(req, c, r, req.params.act, str(req.body?.note, 200)); }));

  // ---------- HR-14 training and skills ----------
  const trainings = async (c: string, id?: string) => (await db.query(`select t.id, t.number, t.title, t.kind, t.trainer, to_char(t.starts_on,'YYYY-MM-DD') starts_on, t.hours::float hours, t.cost::float cost, t.mandatory, t.departments, t.valid_months, t.skill_id, s.name skill, t.skill_level, t.status,
      (select coalesce(json_agg(json_build_object('employee_id', x.employee_id, 'code', e.code, 'name', e.name, 'department', e.department, 'attended', x.attended, 'score', x.score::float, 'feedback', x.feedback) order by e.code), '[]') from training_seat x join employee e on e.id = x.employee_id where x.training_id = t.id) seats
    from training t left join skill s on s.id = t.skill_id where t.company_id = $1 ${id ? 'and t.id = $2' : ''} order by t.starts_on desc limit 300`, id ? [c, id] : [c])).rows
    .map((t: any) => { const att = t.seats.filter((s: any) => s.attended); const fb = att.filter((s: any) => s.feedback); return { ...t, invited: t.seats.length, attended: att.length, avg_feedback: fb.length ? r1(fb.reduce((a: number, s: any) => a + s.feedback, 0) / fb.length) : null, cost_per_head: att.length ? r2(t.cost / att.length) : null }; });
  const trOf = async (c: string, id: string) => { const t = (await trainings(c, id).catch(() => []))[0]; if (!t) throw new Bad('No training like that', 404); return t; };
  const cleanTr = async (c: string, b: any) => { const title = str(b.title, 160); if (!title) throw new Bad('Give the title'); if (!['induction', 'safety', 'technical', 'soft', 'compliance'].includes(b.kind)) throw new Bad('Choose the kind'); if (!isDate(b.starts_on)) throw new Bad('Give the date');
    const hours = r2(+b.hours || 0), cost = r2(+b.cost || 0); if (hours < 0 || cost < 0) throw new Bad('Hours and cost cannot be negative');
    const vm = b.valid_months === '' || b.valid_months == null ? null : Math.round(+b.valid_months); if (vm != null && !(vm > 0)) throw new Bad('Validity is in months, more than 0');
    const sk = b.skill_id || null; if (sk && !(await db.query(`select 1 from skill where id = $1 and company_id = $2`, [sk, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('Choose a skill');
    const sl = sk ? Math.min(4, Math.max(1, Math.round(+b.skill_level || 2))) : null;
    return { title, kind: b.kind, trainer: str(b.trainer, 120) || null, starts: b.starts_on, hours, cost, mandatory: !!b.mandatory, deps: (Array.isArray(b.departments) ? b.departments : []).map((x: any) => str(x, 80)).filter(Boolean), vm, sk, sl }; };
  app.get('/api/hrms/trainings', h(async (req) => trainings(companyOf(req))));
  app.post('/api/hrms/trainings', h(async (req) => { mustEdit(req); const c = companyOf(req); const v = await cleanTr(c, req.body || {});
    const r = await numbered(c, 'training', 'TR', n => db.query(`insert into training (company_id, number, title, kind, trainer, starts_on, hours, cost, mandatory, departments, valid_months, skill_id, skill_level) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
      [c, n, v.title, v.kind, v.trainer, v.starts, v.hours, v.cost, v.mandatory, v.deps, v.vm, v.sk, v.sl]).then(x => x.rows[0]));
    await audit(db, req, 'training', r.row.id, 'insert', null, { number: r.number, title: v.title }); return { id: r.row.id, number: r.number }; }));
  app.put('/api/hrms/trainings/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const t = await trOf(c, req.params.id); if (t.status !== 'planned') throw new Bad('Only a planned training can be changed', 409);
    const v = await cleanTr(c, { ...t, ...(req.body || {}) });
    await db.query(`update training set title=$2, kind=$3, trainer=$4, starts_on=$5, hours=$6, cost=$7, mandatory=$8, departments=$9, valid_months=$10, skill_id=$11, skill_level=$12 where id = $1`, [t.id, v.title, v.kind, v.trainer, v.starts, v.hours, v.cost, v.mandatory, v.deps, v.vm, v.sk, v.sl]);
    if (Array.isArray(req.body?.employee_ids)) { const ids = [...new Set(req.body.employee_ids as string[])];
      const ok = (await db.query(`select id from employee where company_id = $1 and id = any($2::uuid[])`, [c, ids.filter(x => /^[0-9a-f-]{36}$/.test(String(x)))])).rows.map((r: any) => r.id); if (ok.length !== ids.length) throw new Bad('Choose employees of this company');
      await db.query(`delete from training_seat where training_id = $1 and not (employee_id = any($2::uuid[]))`, [t.id, ok]);
      for (const e of ok) await db.query(`insert into training_seat (training_id, employee_id) values ($1,$2) on conflict do nothing`, [t.id, e]); }
    await audit(db, req, 'training', t.id, 'update', null, { title: v.title }); return { ok: true }; }));
  app.post('/api/hrms/trainings/:id/:act', h(async (req) => { mustEdit(req); const c = companyOf(req); const t = await trOf(c, req.params.id); const b: any = req.body || {};
    if (t.status !== 'planned') throw new Bad(`The training is already ${t.status}`, 409);
    if (req.params.act === 'cancel') { await db.query(`update training set status = 'cancelled' where id = $1`, [t.id]); await audit(db, req, 'training', t.id, 'update', { status: 'planned' }, { status: 'cancelled' }); return { ok: true }; }
    if (req.params.act !== 'done') throw new Bad('Unknown action', 404); if (t.starts_on > todayIst()) throw new Bad('The training is still ahead');
    const res = new Map<string, any>((Array.isArray(b.results) ? b.results : []).map((x: any) => [x.employee_id, x])); if (!t.seats.length) throw new Bad('Nobody was invited');
    const pass = b.pass_score === '' || b.pass_score == null ? 50 : Number(b.pass_score); if (!(pass >= 0 && pass <= 100)) throw new Bad('Pass score is 0 to 100');
    // check every seat first, then save them together: a bad row saves nothing and raises no skill
    const rows = t.seats.map((s: any) => { const x: any = res.get(s.employee_id) ?? {}; const att = x.attended !== false; const score = x.score === '' || x.score == null ? null : Number(x.score); if (score != null && !(score >= 0 && score <= 100)) throw new Bad(`Score is 0 to 100 (${s.name})`);
      const fb = x.feedback ? Math.round(Number(x.feedback)) : null; if (fb != null && !(fb >= 1 && fb <= 5)) throw new Bad(`Feedback is 1 to 5 (${s.name})`); return { s, att, score, fb }; });
    let passed = 0; const cl = await db.connect();
    try { await cl.query('begin');
    for (const { s, att, score, fb } of rows) {
      await cl.query(`update training_seat set attended = $3, score = $4, feedback = $5 where training_id = $1 and employee_id = $2`, [t.id, s.employee_id, att, att ? score : null, att ? fb : null]);
      if (att && t.skill_id && (score == null || score >= pass)) { passed++;
        await cl.query(`insert into employee_skill (employee_id, skill_id, level, certified_till) values ($1,$2,$3,$4) on conflict (employee_id, skill_id) do update set level = greatest(employee_skill.level, excluded.level), certified_till = coalesce(excluded.certified_till, employee_skill.certified_till)`,
          [s.employee_id, t.skill_id, t.skill_level, t.valid_months ? addMonths(t.starts_on, t.valid_months) : null]); } }
    await cl.query(`update training set status = 'done' where id = $1`, [t.id]); await cl.query('commit'); } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); } await audit(db, req, 'training', t.id, 'update', { status: 'planned' }, { status: 'done', skills_raised: passed }); return { skills_raised: passed }; }));
  app.get('/api/hrms/training-compliance', h(async (req) => { const c = companyOf(req); const on = isDate(req.query?.on) ? req.query.on : todayIst();
    const mand = (await db.query(`select distinct on (lower(title)) title, departments, valid_months from training where company_id = $1 and mandatory and status <> 'cancelled' order by lower(title), starts_on desc`, [c])).rows;
    const es = (await db.query(`select id, code, name, department from employee where company_id = $1 and (dol is null or dol >= $2) and doj <= $2 order by code`, [c, on])).rows; const out: any[] = [];
    for (const m of mand) { const last = new Map((await db.query(`select x.employee_id, to_char(max(t.starts_on),'YYYY-MM-DD') d from training_seat x join training t on t.id = x.training_id where t.company_id = $1 and lower(t.title) = lower($2) and t.status = 'done' and x.attended group by 1`, [c, m.title])).rows.map((r: any) => [r.employee_id, r.d]));
      for (const e of es.filter((e: any) => !m.departments.length || m.departments.some((d: string) => d.toLowerCase() === (e.department || '').toLowerCase()))) { const d = (last.get(e.id) as string) ?? null; const ok = trainingValid(d, m.valid_months, on);
        out.push({ training: m.title, employee_id: e.id, code: e.code, name: e.name, department: e.department, last: d, due: d && m.valid_months ? addMonths(d, m.valid_months) : null, ok }); } }
    return { on, rows: out, due: out.filter(r => !r.ok).length, total: out.length }; }));
  app.get('/api/hrms/skills', h(async (req) => (await db.query(`select s.id, s.name, (select count(*)::int from employee_skill x where x.skill_id = s.id) people from skill s where s.company_id = $1 order by s.name`, [companyOf(req)])).rows));
  app.post('/api/hrms/skills', h(async (req) => { mustEdit(req); const c = companyOf(req); const name = str(req.body?.name, 80); if (!name) throw new Bad('Give the skill');
    const r = (await db.query(`insert into skill (company_id, name) values ($1,$2) returning id`, [c, name]).catch(e => dup(e, 'skill'))).rows[0]; return { id: r.id }; }));
  app.get('/api/hrms/skill-matrix', h(async (req) => { const c = companyOf(req); const on = todayIst();
    const skills = (await db.query(`select id, name from skill where company_id = $1 order by name`, [c])).rows;
    const es = (await db.query(`select id, code, name, department, designation from employee where company_id = $1 and dol is null order by department nulls last, code`, [c])).rows;
    const cells = (await db.query(`select x.employee_id, x.skill_id, x.level, to_char(x.certified_till,'YYYY-MM-DD') certified_till from employee_skill x join skill s on s.id = x.skill_id where s.company_id = $1`, [c])).rows;
    return { skills, employees: es, cells: cells.map((x: any) => ({ ...x, lapsed: !!x.certified_till && x.certified_till < on })) }; }));
  app.put('/api/hrms/employee-skills', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const e = await empOf(c, b.employee_id);
    if (!(await db.query(`select 1 from skill where id = $1 and company_id = $2`, [b.skill_id, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('Choose a skill');
    const lv = b.level === '' || b.level == null || +b.level === 0 ? 0 : Math.round(+b.level); if (!(lv >= 0 && lv <= 4)) throw new Bad('Level is 1 to 4');
    if (!lv) await db.query(`delete from employee_skill where employee_id = $1 and skill_id = $2`, [e.id, b.skill_id]);
    else await db.query(`insert into employee_skill (employee_id, skill_id, level, certified_till) values ($1,$2,$3,$4) on conflict (employee_id, skill_id) do update set level = excluded.level, certified_till = excluded.certified_till`, [e.id, b.skill_id, lv, isDate(b.certified_till) ? b.certified_till : null]);
    return { ok: true }; }));
  app.get('/api/me/trainings', h(async (req) => { const c = companyOf(req); const e = await selfOf(req);
    return { trainings: (await db.query(`select t.number, t.title, t.kind, to_char(t.starts_on,'YYYY-MM-DD') starts_on, t.hours::float hours, t.status, x.attended, x.score::float score from training_seat x join training t on t.id = x.training_id where x.employee_id = $1 and t.status <> 'cancelled' order by t.starts_on desc`, [e.id])).rows,
      skills: (await db.query(`select s.name, x.level, to_char(x.certified_till,'YYYY-MM-DD') certified_till from employee_skill x join skill s on s.id = x.skill_id where x.employee_id = $1 order by s.name`, [e.id])).rows }; }));

  // ---------- HR-15 letters and assets ----------
  const templates = async (c: string) => { if (!(await db.query(`select 1 from hr_letter_template where company_id = $1 limit 1`, [c])).rowCount)
      for (const [code, kind, title, body] of DEFAULT_TEMPLATES) await db.query(`insert into hr_letter_template (company_id, code, kind, title, body) values ($1,$2,$3,$4,$5) on conflict do nothing`, [c, code, kind, title, body]);
    return (await db.query(`select id, code, kind, title, body from hr_letter_template where company_id = $1 order by code`, [c])).rows; };
  app.get('/api/hrms/letter-templates', h(async (req) => templates(companyOf(req))));
  app.put('/api/hrms/letter-templates', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const code = str(b.code, 10).toUpperCase(), title = str(b.title, 120), body = String(b.body ?? '').slice(0, 20000).trim();
    if (!code || !title || !body) throw new Bad('Give the code, title and text'); const kind = ['offer', 'appointment', 'confirmation', 'increment', 'transfer', 'warning', 'experience', 'relieving', 'other'].includes(b.kind) ? b.kind : 'other';
    await db.query(`insert into hr_letter_template (company_id, code, kind, title, body) values ($1,$2,$3,$4,$5) on conflict (company_id, code) do update set kind = excluded.kind, title = excluded.title, body = excluded.body`, [c, code, kind, title, body]);
    await audit(db, req, 'hr_letter_template', c, 'update', null, { code, title }); return { ok: true }; }));
  const valsFor = async (c: string, e: any, extra: Record<string, any>) => { const co = (await db.query(`select name from company where id = $1`, [c])).rows[0];
    const dmy = (d: string | null) => d ? d.split('-').reverse().join('-') : null;
    return { name: e.name, code: e.code, designation: e.designation, department: e.department, grade: e.grade, doj: dmy(e.doj), dol: dmy(e.dol), notice_days: e.notice_days ?? 30, company: co.name, date: dmy(todayIst()),
      ...Object.fromEntries(Object.entries(extra || {}).map(([k, v]) => [k.toLowerCase().replace(/[^a-z_]/g, ''), typeof v === 'string' ? v.slice(0, 300) : v])) }; };
  app.post('/api/hrms/letters/preview', h(async (req) => { const c = companyOf(req); const b: any = req.body || {}; const e = await empOf(c, b.employee_id); const t = (await templates(c)).find((x: any) => x.id === b.template_id); if (!t) throw new Bad('Choose the letter');
    const m = mergeLetter(t.body, await valsFor(c, e, b.fields)); return { title: t.title, body: m.text, missing: m.missing }; }));
  app.post('/api/hrms/letters', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const e = await empOf(c, b.employee_id); const t = (await templates(c)).find((x: any) => x.id === b.template_id); if (!t) throw new Bad('Choose the letter');
    const m = mergeLetter(t.body, await valsFor(c, e, b.fields)); if (m.missing.length) throw new Bad('Fill in: ' + m.missing.join(', '));
    const r = await numbered(c, 'hr_letter', 'HL', n => db.query(`insert into hr_letter (company_id, number, employee_id, template_id, kind, title, body, issued_on, issued_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`, [c, n, e.id, t.id, t.kind, t.title, m.text, todayIst(), req.user?.id ?? null]).then(x => x.rows[0]));
    await audit(db, req, 'hr_letter', r.row.id, 'insert', null, { number: r.number, employee: e.code, kind: t.kind }); return { id: r.row.id, number: r.number }; }));
  const letters = async (c: string, o: { id?: string; emp?: string }) => (await db.query(`select l.id, l.number, l.employee_id, e.code, e.name, l.kind, l.title, l.body, to_char(l.issued_on,'YYYY-MM-DD') issued_on, u.name issued_by, co.name company, co.address co_address, co.phone co_phone, co.email co_email, co.cin co_cin
    from hr_letter l join employee e on e.id = l.employee_id join company co on co.id = l.company_id left join app_user u on u.id = l.issued_by where l.company_id = $1 ${o.id ? 'and l.id = $2' : o.emp ? 'and l.employee_id = $2' : ''} order by l.created_at desc limit 300`, o.id ? [c, o.id] : o.emp ? [c, o.emp] : [c])).rows;
  app.get('/api/hrms/letters', h(async (req) => (await letters(companyOf(req), { emp: req.query?.employee_id || undefined })).map((l: any) => ({ ...l, body: undefined }))));
  app.get('/api/hrms/letters/:id', h(async (req) => { const l = (await letters(companyOf(req), { id: req.params.id }).catch(() => []))[0]; if (!l) throw new Bad('No letter like that', 404); return l; }));
  app.get('/api/me/letters', h(async (req) => { const e = await selfOf(req); return letters(companyOf(req), { emp: e.id }); }));
  const assets = async (c: string, emp?: string) => (await db.query(`select a.id, a.employee_id, e.code, e.name, a.kind, a.description, a.serial_no, to_char(a.issued_on,'YYYY-MM-DD') issued_on, a.value::float value, to_char(a.returned_on,'YYYY-MM-DD') returned_on, a.condition, a.recover::float recover, a.note
    from emp_asset a join employee e on e.id = a.employee_id where a.company_id = $1 and ($2::uuid is null or a.employee_id = $2) order by a.returned_on nulls first, e.code, a.issued_on`, [c, emp ?? null])).rows;
  app.get('/api/hrms/emp-assets', h(async (req) => assets(companyOf(req), req.query?.employee_id || undefined)));
  app.post('/api/hrms/emp-assets', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const e = await empOf(c, b.employee_id);
    if (!['laptop', 'phone', 'sim', 'id_card', 'vehicle', 'tools', 'uniform', 'other'].includes(b.kind)) throw new Bad('Choose what is given'); const d = str(b.description, 160); if (!d) throw new Bad('Describe it (make and model)');
    const on = isDate(b.issued_on) ? b.issued_on : todayIst(); const v = r2(+b.value || 0); if (v < 0) throw new Bad('Value cannot be negative');
    const r = (await db.query(`insert into emp_asset (company_id, employee_id, kind, description, serial_no, issued_on, value, note) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`, [c, e.id, b.kind, d, str(b.serial_no, 60) || null, on, v, str(b.note, 200) || null])).rows[0];
    await audit(db, req, 'emp_asset', r.id, 'insert', null, { employee: e.code, kind: b.kind, description: d }); return { id: r.id }; }));
  app.post('/api/hrms/emp-assets/:id/return', h(async (req) => { mustEdit(req); const c = companyOf(req); const a = (await assets(c)).find((x: any) => x.id === req.params.id); if (!a) throw new Bad('No asset like that', 404); if (a.returned_on) throw new Bad('Already returned', 409);
    const b: any = req.body || {}; const on = isDate(b.returned_on) ? b.returned_on : todayIst(); if (on < a.issued_on) throw new Bad('Returned before it was given?'); const cond = ['good', 'damaged', 'lost'].includes(b.condition) ? b.condition : 'good';
    const rec = cond === 'good' ? 0 : r2(b.recover === '' || b.recover == null ? a.value : Number(b.recover)); if (!(rec >= 0)) throw new Bad('Recovery is an amount, not negative');
    await db.query(`update emp_asset set returned_on = $2, condition = $3, recover = $4, note = coalesce($5, note) where id = $1`, [a.id, on, cond, rec, str(b.note, 200) || null]);
    await db.query(`update exit_clearance set status = 'cleared', at = now(), by_user = $2, note = $3 where asset_id = $1 and status = 'pending'`, [a.id, req.user?.id ?? null, cond === 'good' ? 'Returned' : `${cond === 'lost' ? 'Lost' : 'Damaged'}: recover ₹${rec}`]);
    await audit(db, req, 'emp_asset', a.id, 'update', null, { returned_on: on, condition: cond, recover: rec }); return { ok: true }; }));
  app.get('/api/me/assets', h(async (req) => { const e = await selfOf(req); return (await assets(companyOf(req), e.id)).map((a: any) => ({ kind: a.kind, description: a.description, serial_no: a.serial_no, issued_on: a.issued_on, returned_on: a.returned_on })); }));

  // ---------- HR-16 exit ----------
  const exits = async (c: string, o: { id?: string; emp?: string }) => (await db.query(`select x.id, x.number, x.employee_id, e.code, e.name, e.department, e.designation, x.kind, to_char(x.resign_on,'YYYY-MM-DD') resign_on, x.reason, x.notice_days, to_char(x.last_day,'YYYY-MM-DD') last_day, x.buyout_days, x.status, x.interview, x.source,
      u.name decided_by, (select count(*)::int from exit_clearance k where k.exit_id = x.id and k.status = 'pending') pending, (select count(*)::int from exit_clearance k where k.exit_id = x.id) items,
      (select s.status from exit_settlement s where s.employee_id = x.employee_id and s.status <> 'cancelled' limit 1) fnf
    from exit_case x join employee e on e.id = x.employee_id left join app_user u on u.id = x.decided_by where x.company_id = $1 ${o.id ? 'and x.id = $2' : o.emp ? 'and x.employee_id = $2' : ''} order by x.status in ('raised','accepted') desc, x.last_day desc limit 300`, o.id ? [c, o.id] : o.emp ? [c, o.emp] : [c])).rows;
  const exitOf = async (c: string, id: string) => { const x = (await exits(c, { id }).catch(() => []))[0]; if (!x) throw new Bad('No exit like that', 404); return x; };
  const raise = async (c: string, e: any, b: any, source: string) => { if (e.dol) throw new Bad(`${e.name} has already left`, 409);
    const kind = ['resignation', 'termination', 'retirement', 'contract_end', 'absconding'].includes(b.kind) ? b.kind : 'resignation';
    const on = isDate(b.resign_on) ? b.resign_on : todayIst(); if (on > addDays(todayIst(), 31)) throw new Bad('The date is too far ahead'); if (source === 'self' && on < todayIst()) throw new Bad('A resignation cannot be dated back: ask HR'); if (on < e.doj) throw new Bad('The date is before joining');
    const nd = b.notice_days === '' || b.notice_days == null || source === 'self' ? (kind === 'resignation' ? e.notice_days ?? 30 : 0) : Math.round(+b.notice_days); if (!(nd >= 0 && nd <= 180)) throw new Bad('Notice is 0 to 180 days');
    const reason = str(b.reason, 500); if (!reason && kind !== 'contract_end' && kind !== 'retirement') throw new Bad('Give the reason');
    const ld = lastDay(on, nd);
    const r = await numbered(c, 'exit_case', 'EXT', n => db.query(`insert into exit_case (company_id, number, employee_id, kind, resign_on, reason, notice_days, last_day, source) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`, [c, n, e.id, kind, on, reason || null, nd, ld, source]).then(x => x.rows[0])
      .catch(x => { if (x.code === '23505' && /live/.test(x.constraint || '')) throw new Bad(`An exit for ${e.name} is already open`, 409); throw x; }));
    return { id: r.row.id, number: r.number, last_day: ld }; };
  app.post('/api/me/resign', h(async (req) => { const c = companyOf(req); const e = await selfOf(req); const r = await raise(c, e, { ...(req.body || {}), kind: 'resignation' }, 'self');
    await audit(db, req, 'exit_case', r.id, 'insert', null, { number: r.number, employee: e.code, source: 'self' }); return r; }));
  app.get('/api/me/exit', h(async (req) => { const c = companyOf(req); const e = await selfOf(req); const all = await exits(c, { emp: e.id }); const x = all.find((k: any) => k.status !== 'withdrawn') ?? all[0] ?? null;
    return x ? { ...x, clearance: (await db.query(`select area, item, status from exit_clearance where exit_id = $1 order by area, item`, [x.id])).rows } : null; }));
  app.post('/api/me/exit/withdraw', h(async (req) => { const c = companyOf(req); const e = await selfOf(req); const x = (await exits(c, { emp: e.id })).find((x: any) => x.status === 'raised'); if (!x) throw new Bad('No resignation waiting to be accepted', 409);
    await db.query(`update exit_case set status = 'withdrawn' where id = $1`, [x.id]); await audit(db, req, 'exit_case', x.id, 'update', { status: 'raised' }, { status: 'withdrawn', by: 'self' }); return { ok: true }; }));
  app.get('/api/hrms/exit-cases', h(async (req) => exits(companyOf(req), {})));
  app.post('/api/hrms/exit-cases', h(async (req) => { mustEdit(req); const c = companyOf(req); const e = await empOf(c, req.body?.employee_id); const r = await raise(c, e, req.body || {}, 'office');
    await audit(db, req, 'exit_case', r.id, 'insert', null, { number: r.number, employee: e.code }); return r; }));
  app.get('/api/hrms/exit-cases/:id', h(async (req) => { const c = companyOf(req); const x = await exitOf(c, req.params.id);
    const clearance = (await db.query(`select k.id, k.area, k.item, k.asset_id, k.status, k.note, u.name by_name, to_char(k.at at time zone 'Asia/Kolkata','YYYY-MM-DD') at from exit_clearance k left join app_user u on u.id = k.by_user where k.exit_id = $1 order by k.area, k.item`, [x.id])).rows;
    const loans = (await call(req, 'GET', `/api/payroll/loans?employee_id=${x.employee_id}`).catch(() => [])).filter((l: any) => l.status === 'active' || l.balance > 0.5).map((l: any) => ({ kind: l.kind, balance: l.balance }));
    const claims = (await db.query(`select count(*)::int n, coalesce(sum(l.amount), 0)::float v from expense_claim k join expense_claim_line l on l.claim_id = k.id where k.employee_id = $1 and k.status in ('submitted','approved')`, [x.employee_id]).catch(() => ({ rows: [{ n: 0, v: 0 }] }))).rows[0];
    const assetsOut = (await assets(c, x.employee_id)).filter((a: any) => !a.returned_on); const recover = (await assets(c, x.employee_id)).reduce((s: number, a: any) => s + a.recover, 0);
    return { ...x, clearance, loans, claims, assets_out: assetsOut, recover: r2(recover), areas: AREAS }; }));
  app.post('/api/hrms/exit-cases/:id/:act', h(async (req) => { mustEdit(req); const c = companyOf(req); const x = await exitOf(c, req.params.id); const b: any = req.body || {}; const act = req.params.act;
    if (act === 'accept') { if (x.status !== 'raised') throw new Bad(`The exit is ${x.status}`, 409);
      const buy = Math.max(0, Math.round(+b.buyout_days || 0)); if (buy > x.notice_days) throw new Bad('Cannot buy out more than the notice');
      const ld = isDate(b.last_day) ? b.last_day : lastDay(x.resign_on, x.notice_days, buy); if (ld < x.resign_on) throw new Bad('The last day is before the resignation');
      const cl = await db.connect();
      try { await cl.query('begin');
        await cl.query(`update exit_case set status = 'accepted', last_day = $2, buyout_days = $3, decided_by = $4 where id = $1`, [x.id, ld, buy, req.user?.id ?? null]);
        for (const [area, item] of STD_CLEARANCE) await cl.query(`insert into exit_clearance (exit_id, area, item) values ($1,$2,$3)`, [x.id, area, item]);
        for (const a of (await assets(c, x.employee_id)).filter((a: any) => !a.returned_on)) await cl.query(`insert into exit_clearance (exit_id, area, item, asset_id) values ($1,$2,$3,$4)`, [x.id, a.kind === 'laptop' || a.kind === 'phone' || a.kind === 'sim' ? 'it' : 'admin', `Return ${a.description}${a.serial_no ? ' (' + a.serial_no + ')' : ''}`, a.id]);
        await cl.query('commit'); } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
      await audit(db, req, 'exit_case', x.id, 'update', { status: 'raised' }, { status: 'accepted', last_day: ld, buyout_days: buy }); return { last_day: ld }; }
    if (act === 'withdraw') { if (!['raised', 'accepted'].includes(x.status)) throw new Bad(`The exit is ${x.status}`, 409); await db.query(`update exit_case set status = 'withdrawn' where id = $1`, [x.id]); await db.query(`delete from exit_clearance where exit_id = $1`, [x.id]);
      await audit(db, req, 'exit_case', x.id, 'update', { status: x.status }, { status: 'withdrawn' }); return { ok: true }; }
    if (act === 'interview') { if (x.status === 'withdrawn') throw new Bad('The exit is withdrawn', 409); const ans = b.answers && typeof b.answers === 'object' ? Object.fromEntries(Object.entries(b.answers).slice(0, 20).map(([k, v]) => [str(k, 60), str(v, 1000)])) : null; if (!ans) throw new Bad('Write the answers');
      await db.query(`update exit_case set interview = $2 where id = $1`, [x.id, JSON.stringify({ ...ans, on: todayIst() })]);
      await db.query(`update exit_clearance set status = 'cleared', at = now(), by_user = $2 where exit_id = $1 and area = 'hr' and item = 'Exit interview done' and status = 'pending'`, [x.id, req.user?.id ?? null]); return { ok: true }; }
    if (act === 'clear') { if (x.status !== 'accepted') throw new Bad(x.status === 'raised' ? 'Accept the exit first' : `The exit is ${x.status}`, 409);
      const left = (await db.query(`select item from exit_clearance where exit_id = $1 and status = 'pending'`, [x.id])).rows; if (left.length) throw new Bad('Still pending: ' + left.map((r: any) => r.item).join('; '), 409);
      await db.query(`update exit_case set status = 'cleared' where id = $1`, [x.id]); await db.query(`update employee set dol = $2 where id = $1`, [x.employee_id, x.last_day]);
      await audit(db, req, 'exit_case', x.id, 'update', { status: 'accepted' }, { status: 'cleared', dol: x.last_day }); return { dol: x.last_day }; }
    throw new Bad('Unknown action', 404); }));
  app.put('/api/hrms/exit-cases/:id/clearance/:item', h(async (req) => { mustEdit(req); const c = companyOf(req); const x = await exitOf(c, req.params.id); if (x.status !== 'accepted') throw new Bad('Only an accepted exit is cleared', 409);
    const b: any = req.body || {}; const st = ['pending', 'cleared', 'waived'].includes(b.status) ? b.status : null; if (!st) throw new Bad('Choose cleared, waived or pending');
    const k = (await db.query(`select id, asset_id from exit_clearance where id = $1 and exit_id = $2`, [req.params.item, x.id]).catch(() => ({ rows: [] }))).rows[0]; if (!k) throw new Bad('No item like that', 404);
    if (k.asset_id && st === 'cleared' && !(await db.query(`select 1 from emp_asset where id = $1 and returned_on is not null`, [k.asset_id])).rowCount) throw new Bad('Take the asset back first (Assets with People), or waive it with a note');
    if (st === 'waived' && !str(b.note, 200)) throw new Bad('Say why it is waived');
    await db.query(`update exit_clearance set status = $2, note = $3, by_user = $4, at = now() where id = $1`, [k.id, st, str(b.note, 200) || null, req.user?.id ?? null]); return { ok: true }; }));

  // ---------- HR-17 analytics ----------
  app.get('/api/hrms/analytics', h(async (req) => { const c = companyOf(req); const to = isDate(req.query?.to) ? req.query.to : todayIst(); const from = isDate(req.query?.from) ? req.query.from : addDays(addMonths(to, -12), 1); if (from > to) throw new Bad('From is after to');
    const es = (await db.query(`select e.id, e.gender, to_char(e.dob,'YYYY-MM-DD') dob, to_char(e.doj,'YYYY-MM-DD') doj, to_char(e.dol,'YYYY-MM-DD') dol, coalesce(nullif(e.department,''),'Not given') department, x.kind exit_kind, x.reason exit_reason
      from employee e left join lateral (select kind, reason from exit_case k where k.employee_id = e.id and k.status = 'cleared' order by k.last_day desc limit 1) x on true where e.company_id = $1`, [c])).rows;
    const on = (d: string) => es.filter((e: any) => e.doj && e.doj <= d && (!e.dol || e.dol >= d));
    const open = on(addDays(from, -1)).length, now = on(to); const joiners = es.filter((e: any) => e.doj >= from && e.doj <= to), leavers = es.filter((e: any) => e.dol && e.dol >= from && e.dol <= to);
    const yrs = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / (365.25 * 864e5);
    const band = (list: any[], f: (e: any) => number | null, cuts: [string, number][]) => cuts.map(([label, max], i) => ({ label, n: list.filter(e => { const v = f(e); return v != null && v < max && (i === 0 || v >= cuts[i - 1][1]); }).length }));
    const months: any[] = []; for (let k = 11; k >= 0; k--) { const end = addDays(addMonths(to.slice(0, 7) + '-01', -k + 1), -1); const m = end.slice(0, 7); months.push({ month: m, headcount: on(end > to ? to : end).length, joined: es.filter((e: any) => e.doj?.slice(0, 7) === m).length, left: es.filter((e: any) => e.dol?.slice(0, 7) === m).length }); }
    const byDept = new Map<string, any>(); for (const e of now) { const x = byDept.get(e.department) ?? { department: e.department, headcount: 0, left: 0, cost: 0 }; x.headcount++; byDept.set(e.department, x); }
    for (const e of leavers) { const x = byDept.get(e.department) ?? { department: e.department, headcount: 0, left: 0, cost: 0 }; x.left++; byDept.set(e.department, x); }
    const cost = (await db.query(`select coalesce(nullif(e.department,''),'Not given') department, sum(s.gross)::float gross from payslip s join payroll_run p on p.id = s.run_id join employee e on e.id = s.employee_id where s.company_id = $1 and p.status = 'posted' and p.month between $2 and $3 group by 1`, [c, from.slice(0, 7), to.slice(0, 7)])).rows;
    for (const r of cost) { const x = byDept.get(r.department) ?? { department: r.department, headcount: 0, left: 0, cost: 0 }; x.cost = r2(r.gross); byDept.set(r.department, x); }
    const leave = (await db.query(`select t.name, sum(r.days)::float days from leave_request r join leave_type t on t.id = r.leave_type_id where r.company_id = $1 and r.status = 'approved' and r.from_date between $2 and $3 group by t.name order by 2 desc`, [c, from, to])).rows;
    const lm = addMonths(to.slice(0, 7) + '-01', -1).slice(0, 7);
    const att = (await db.query(`select count(*) filter (where status in ('P','H'))::int present, count(*) filter (where status = 'A')::int absent, count(*) filter (where late_min > 0)::int late from attendance where company_id = $1 and to_char(date,'YYYY-MM') = $2`, [c, lm])).rows[0];
    const reasons = new Map<string, number>(); for (const e of leavers) { const k = e.exit_kind ? e.exit_kind.replace('_', ' ') : 'not recorded'; reasons.set(k, (reasons.get(k) ?? 0) + 1); }
    return { from, to, headcount: now.length, opening: open, joiners: joiners.length, leavers: leavers.length, attrition_pct: attrition(leavers.length, open, now.length, days(from, to) + 1),
      early_leavers: leavers.filter((e: any) => yrs(e.doj, e.dol) < 1).length, avg_tenure: now.length ? r1(now.reduce((a: number, e: any) => a + yrs(e.doj, to), 0) / now.length) : null,
      gender: ['male', 'female', 'other'].map(g => ({ gender: g[0].toUpperCase() + g.slice(1), n: now.filter((e: any) => e.gender === g).length })).concat([{ gender: 'Not given', n: now.filter((e: any) => !e.gender).length }]),
      age: band(now, e => e.dob ? yrs(e.dob, to) : null, [['Under 25', 25], ['25 to 34', 35], ['35 to 44', 45], ['45 to 54', 55], ['55 and over', 200]]), age_unknown: now.filter((e: any) => !e.dob).length,
      tenure: band(now, e => yrs(e.doj, to), [['Under 1 year', 1], ['1 to 3 years', 3], ['3 to 5 years', 5], ['5 to 10 years', 10], ['10 years and more', 100]]),
      months, departments: [...byDept.values()].sort((a, b) => b.headcount - a.headcount).map(d => ({ ...d, attrition_pct: attrition(d.left, d.headcount + d.left, d.headcount, days(from, to) + 1) })), leave, attendance: { month: lm, ...att, pct: att.present + att.absent ? r1(att.present / (att.present + att.absent) * 100) : null },
      exit_reasons: [...reasons].map(([reason, n]) => ({ reason, n })).sort((a, b) => b.n - a.n) }; }));
}
