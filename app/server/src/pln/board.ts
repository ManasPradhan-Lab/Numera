// STP-01 roles and staff, STP-02 planning board with conflicts, STP-03 templates, copy week, auto-plan and publish,
// STP-05 analysis and push to the HRMS roster. Shifts can point at a project, helpdesk team, service ticket, rental booking
// or the appointment desk (a desk shift adds appointment time; any other shift blocks appointment slots).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { moduleOn } from '../lib/console.ts';
import { smtpSend } from '../routes/mail.ts';
import { waSend } from '../wa/service.ts';
import { addDays, at, isDate, isTime, istDate, weekStart } from '../apt/core.ts';
import { type Ctx, type Person, WORK_KINDS, autoPlan, conflicts, shiftHours, utilisation } from './core.ts';

const isUuid = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f-]{36}$/i.test(s);
const MS = (v: any) => +v;
type Db = pg.Pool | pg.PoolClient;

/** People who can be planned: employees still employed, with their planning roles and limits. */
export async function people(db: Db, c: string): Promise<(Person & { code: string; phone: string | null; email: string | null; cost_rate: number | null; department: string | null; user_id: string | null })[]> {
  return (await db.query(`select e.id, e.code, e.name, e.weekly_off, e.phone, e.email, e.department, e.user_id, e.doj::text doj, e.dol::text dol, coalesce(m.role_ids, '{}') roles, coalesce(m.max_week_hours, 48)::float max_week_hours,
      coalesce(m.cost_rate, sr.cost_rate)::float cost_rate from employee e left join pln_member m on m.employee_id = e.id left join staff_rate sr on sr.company_id = e.company_id and sr.user_id = e.user_id
    where e.company_id = $1 and (e.dol is null or e.dol >= current_date - 60) and coalesce(m.active, true) order by e.name`, [c])).rows;
}
/** Everything conflicts() needs for a span of days. */
export async function context(db: Db, c: string, from: string, to: string): Promise<Ctx> {
  const a = new Date(at(addDays(from, -7), '00:00')), z = new Date(at(addDays(to, 7), '00:00'));
  const shifts = (await db.query(`select id, employee_id, extract(epoch from starts)*1000 s, extract(epoch from ends)*1000 e, break_min from pln_shift where company_id = $1 and status <> 'cancelled' and starts < $3 and ends > $2`, [c, a, z])).rows
    .map((x: any) => ({ id: x.id, employee_id: x.employee_id, starts: MS(x.s), ends: MS(x.e), break_min: x.break_min }));
  const leave = (await db.query(`select employee_id, from_date::text f, to_date::text t, half_day from leave_request where company_id = $1 and status = 'approved' and to_date >= $2 and from_date <= $3`, [c, from, to])).rows.map((l: any) => ({ employee_id: l.employee_id, from: l.f, to: l.t, half: l.half_day }));
  const holidays = (await db.query(`select date::text d from holiday where company_id = $1 and date between $2 and $3`, [c, from, to])).rows.map((r: any) => r.d);
  const roster = (await db.query(`select employee_id, date::text date, shift_id is null off from roster where company_id = $1 and date between $2 and $3`, [c, from, to])).rows;
  const bookings = (await db.query(`select employee_id, extract(epoch from starts)*1000 s, extract(epoch from ends)*1000 e from apt_booking where company_id = $1 and status in ('booked','checked_in') and employee_id is not null and starts < $3 and ends > $2`, [c, new Date(at(from, '00:00')), new Date(at(addDays(to, 1), '00:00'))])).rows
    .map((b: any) => ({ employee_id: b.employee_id, starts: MS(b.s), ends: MS(b.e) }));
  return { shifts, leave, holidays, roster, bookings };
}
const HARD_OK_WITH_FORCE = ['leave', 'week_hours', 'appointment'];

export function registerPlnBoard(app: FastifyInstance, db: pg.Pool) {
  const edit = (req: any) => mustEdit(req);
  const role = async (c: string, id: unknown) => { if (!id) return null; const r = isUuid(id) ? (await db.query(`select id from pln_role where id = $1 and company_id = $2`, [id, c])).rows[0] : null; if (!r) throw new Bad('No role like that'); return r.id as string; };
  const emp = async (c: string, id: unknown) => { if (!id) return null; const r = isUuid(id) ? (await db.query(`select id from employee where id = $1 and company_id = $2`, [id, c])).rows[0] : null; if (!r) throw new Bad('No employee like that'); return r.id as string; };
  const work = async (c: string, kind: string, id: unknown) => {
    if (!WORK_KINDS[kind]) throw new Bad('Choose what the shift is for'); if (!id || kind === 'other' || kind === 'appointments') return null;
    const table = { project: 'project', helpdesk: 'hd_team', service: 'service_ticket', rental: 'rent_booking' }[kind]!;
    if (!isUuid(id) || !(await db.query(`select 1 from ${table} where id = $1 and company_id = $2`, [id, c])).rowCount) throw new Bad('That work is not in this company'); return id as string;
  };

  app.get('/api/pln/lists', h(async (req) => { const c = companyOf(req);
    const q = async (sql: string) => (await db.query(sql, [c]).catch(() => ({ rows: [] }))).rows;
    return {
      roles: await q(`select id, name, color, active from pln_role where company_id = $1 order by active desc, name`),
      people: (await people(db, c)).map(p => ({ id: p.id, code: p.code, name: p.name, roles: p.roles, max_week_hours: p.max_week_hours, cost_rate: p.cost_rate, department: p.department, dol: p.dol })),
      hr_shifts: await q(`select id, code, name, to_char(starts,'HH24:MI') starts, to_char(ends,'HH24:MI') ends, break_min from shift where company_id = $1 and is_active order by code`),
      work: {
        project: await q(`select id, name label from project where company_id = $1 and status = 'open' order by name`),
        helpdesk: await q(`select id, name label from hd_team where company_id = $1 and active order by name`),
        service: await q(`select t.id, t.number || ' · ' || l.name || ' · ' || left(t.problem, 40) label from service_ticket t join ledger l on l.id = t.customer_id where t.company_id = $1 and t.status in ('open','assigned') order by t.number`),
        rental: await q(`select b.id, b.number || ' · ' || l.name || coalesce(' · ' || b.site, '') label from rent_booking b join ledger l on l.id = b.ledger_id where b.company_id = $1 and b.status in ('confirmed','active') order by b.number`),
      },
      kinds: WORK_KINDS,
    }; }));

  // ---------- roles and staff ----------
  app.post('/api/pln/roles', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {}; const name = str(b.name, 60); if (!name) throw new Bad('Give the role name');
    const id = (await db.query(`insert into pln_role (company_id, name, color) values ($1,$2,$3) returning id`, [c, name, /^#[0-9A-Fa-f]{6}$/.test(b.color) ? b.color : '#2F5D8A']).catch(e => { if (e.code === '23505') throw new Bad('That role is already there', 409); throw e; })).rows[0].id;
    await audit(db, req, 'pln_role', id, 'insert', null, { name }); return { id }; }));
  app.put('/api/pln/roles/:id', h(async (req) => { edit(req); const c = companyOf(req); const id = await role(c, req.params.id); const b: any = req.body || {}; const name = str(b.name, 60); if (!name) throw new Bad('Give the role name');
    await db.query(`update pln_role set name = $3, color = $4, active = $5 where id = $1 and company_id = $2`, [id, c, name, /^#[0-9A-Fa-f]{6}$/.test(b.color) ? b.color : '#2F5D8A', b.active !== false]).catch(e => { if (e.code === '23505') throw new Bad('That role is already there', 409); throw e; });
    await audit(db, req, 'pln_role', id!, 'update', null, { name }); return { ok: true }; }));
  app.put('/api/pln/members/:emp', h(async (req) => { edit(req); const c = companyOf(req); const e = await emp(c, req.params.emp); const b: any = req.body || {};
    const roles = [...new Set((Array.isArray(b.role_ids) ? b.role_ids : []).filter(isUuid))] as string[];
    if (roles.length && (await db.query(`select count(*)::int n from pln_role where company_id = $1 and id = any($2)`, [c, roles])).rows[0].n !== roles.length) throw new Bad('A role is not in this company');
    const rate = b.cost_rate === '' || b.cost_rate == null ? null : Number(b.cost_rate); if (rate != null && !(rate >= 0 && rate <= 100000)) throw new Bad('Cost per hour must be 0 or more');
    const max = b.max_week_hours === '' || b.max_week_hours == null ? 48 : Number(b.max_week_hours); if (!(max >= 1 && max <= 84)) throw new Bad('Most hours a week: 1 to 84 (the labour codes allow 48 plus overtime)');
    await db.query(`insert into pln_member (employee_id, company_id, role_ids, cost_rate, max_week_hours, active) values ($1,$2,$3,$4,$5,$6)
      on conflict (employee_id) do update set role_ids = excluded.role_ids, cost_rate = excluded.cost_rate, max_week_hours = excluded.max_week_hours, active = excluded.active`, [e, c, roles, rate, max, b.active !== false]);
    await audit(db, req, 'pln_member', e!, 'update', null, { roles: roles.length, rate, max }); return { ok: true }; }));

  // ---------- board ----------
  const shiftRows = async (c: string, from: string, to: string, extra = '') => (await db.query(`select s.id, s.employee_id, e.name person, s.role_id, r.name role, r.color, s.status, s.break_min, s.work_kind, s.work_id, s.work_label, s.note, s.template_id, s.hr_shift_id,
      extract(epoch from s.starts)*1000 s_ms, extract(epoch from s.ends)*1000 e_ms, to_char(s.starts at time zone 'Asia/Kolkata','YYYY-MM-DD') date, to_char(s.starts at time zone 'Asia/Kolkata','HH24:MI') starts,
      to_char(s.ends at time zone 'Asia/Kolkata','HH24:MI') ends, (select count(*)::int from pln_request q where q.shift_id = s.id and q.status = 'pending') requests
    from pln_shift s left join employee e on e.id = s.employee_id left join pln_role r on r.id = s.role_id
    where s.company_id = $1 and s.starts >= $2 and s.starts < $3 and s.status <> 'cancelled' ${extra} order by s.starts, e.name`, [c, new Date(at(from, '00:00')), new Date(at(addDays(to, 1), '00:00'))])).rows
    .map((s: any) => ({ ...s, s_ms: MS(s.s_ms), e_ms: MS(s.e_ms), hours: shiftHours(MS(s.s_ms), MS(s.e_ms), s.break_min) }));

  app.get('/api/pln/board', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    const week = weekStart(isDate(q.week) ? q.week : todayIst()); const to = addDays(week, 6);
    const P = await people(db, c); const ctx = await context(db, c, week, to); const byId = new Map(P.map(p => [p.id, p]));
    const shifts = (await shiftRows(c, week, to)).map(s => {
      const p = s.employee_id ? byId.get(s.employee_id) : null;
      const cf = p ? conflicts(p, { id: s.id, starts: s.s_ms, ends: s.e_ms, break_min: s.break_min, role_id: s.role_id }, ctx) : [];
      return { ...s, conflicts: cf };
    });
    const roleF = isUuid(q.role) ? q.role : null;
    const rows = P.filter(p => !roleF || p.roles.includes(roleF) || shifts.some(s => s.employee_id === p.id && s.role_id === roleF)).map(p => {
      const mine = shifts.filter(s => s.employee_id === p.id); const hours = Math.round(mine.reduce((a, s) => a + s.hours, 0) * 100) / 100;
      const leave = ctx.leave.filter(l => l.employee_id === p.id).flatMap(l => Array.from({ length: 7 }, (_, i) => addDays(week, i)).filter(d => l.from <= d && l.to >= d));
      return { id: p.id, code: p.code, name: p.name, roles: p.roles, max_week_hours: p.max_week_hours, hours, cost: p.cost_rate != null ? Math.round(hours * p.cost_rate * 100) / 100 : null, leave, weekly_off: p.weekly_off };
    });
    const open = shifts.filter(s => !s.employee_id && (!roleF || s.role_id === roleF));
    return { week, days: Array.from({ length: 7 }, (_, i) => addDays(week, i)), holidays: ctx.holidays, rows, shifts: shifts.filter(s => s.employee_id && (!roleF || rows.some(r => r.id === s.employee_id))), open,
      drafts: shifts.filter(s => s.status === 'draft').length, problems: shifts.filter(s => s.conflicts.some((x: any) => x.hard)).length }; }));

  const cleanShift = async (c: string, b: any) => {
    if (!isDate(b.date) || !isTime(b.from) || !isTime(b.to)) throw new Bad('Give the date and the from and to times');
    const s = at(b.date, b.from); let e = at(b.date, b.to); if (e <= s) e = at(addDays(b.date, 1), b.to);   // night shift ends next day
    const br = b.break_min === '' || b.break_min == null ? 0 : Number(b.break_min); if (!Number.isInteger(br) || br < 0 || br > 240) throw new Bad('Break is 0 to 240 minutes');
    if ((e - s) / 60000 <= br) throw new Bad('The break is longer than the shift');
    const kind = b.work_kind || 'other'; const wid = await work(c, kind, b.work_id);
    const hr = b.hr_shift_id ? (isUuid(b.hr_shift_id) ? (await db.query(`select id from shift where id = $1 and company_id = $2`, [b.hr_shift_id, c])).rows[0]?.id : null) : null; if (b.hr_shift_id && !hr) throw new Bad('No HR shift like that');
    return { employee_id: await emp(c, b.employee_id), role_id: await role(c, b.role_id), starts: s, ends: e, break_min: br, work_kind: kind, work_id: wid, work_label: str(b.work_label, 120) || null, note: str(b.note, 300) || null, hr_shift_id: hr };
  };
  /** Refuses a hard conflict (overlap and not employed always; leave, the weekly limit and appointments unless forced). */
  const check = async (c: string, v: any, id: string | null, force: boolean) => {
    if (!v.employee_id) return [];
    const p = (await people(db, c)).find(x => x.id === v.employee_id); if (!p) throw new Bad('That person cannot be planned (left or switched off in Planning Staff)');
    const d = istDate(v.starts); const cf = conflicts(p, { id, starts: v.starts, ends: v.ends, break_min: v.break_min, role_id: v.role_id }, await context(db, c, d, d));
    const stop = cf.find(x => x.hard && (!force || !HARD_OK_WITH_FORCE.includes(x.kind))); if (stop) throw new Bad(stop.text + (HARD_OK_WITH_FORCE.includes(stop.kind) ? '. Tick "Plan anyway" to keep it' : ''), 409);
    return cf;
  };
  app.post('/api/pln/shifts', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {}; const v = await cleanShift(c, b);
    const copies = Math.min(Math.max(Number(b.copies) || 1, 1), 20); if (copies > 1 && v.employee_id) throw new Bad('Several copies are open shifts: leave the person blank');
    const cf = await check(c, v, null, !!b.force); const ids: string[] = [];
    for (let i = 0; i < copies; i++) ids.push((await db.query(`insert into pln_shift (company_id, employee_id, role_id, starts, ends, break_min, work_kind, work_id, work_label, note, hr_shift_id, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
      [c, v.employee_id, v.role_id, new Date(v.starts), new Date(v.ends), v.break_min, v.work_kind, v.work_id, v.work_label, v.note, v.hr_shift_id, req.user.id])).rows[0].id);
    await audit(db, req, 'pln_shift', ids[0], 'insert', null, { employee_id: v.employee_id, date: b.date, from: b.from, to: b.to, copies }); return { id: ids[0], ids, warnings: cf.filter(x => !x.hard || b.force).map(x => x.text) }; }));
  app.put('/api/pln/shifts/:id', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {};
    const old = isUuid(req.params.id) ? (await db.query(`select * from pln_shift where id = $1 and company_id = $2 and status <> 'cancelled'`, [req.params.id, c])).rows[0] : null; if (!old) throw new Bad('No shift like that', 404);
    const v = await cleanShift(c, b); const cf = await check(c, v, old.id, !!b.force);
    await db.query(`update pln_shift set employee_id=$2, role_id=$3, starts=$4, ends=$5, break_min=$6, work_kind=$7, work_id=$8, work_label=$9, note=$10, hr_shift_id=$11 where id = $1`,
      [old.id, v.employee_id, v.role_id, new Date(v.starts), new Date(v.ends), v.break_min, v.work_kind, v.work_id, v.work_label, v.note, v.hr_shift_id]);
    await audit(db, req, 'pln_shift', old.id, 'update', { employee_id: old.employee_id, starts: old.starts }, { employee_id: v.employee_id, date: b.date, from: b.from }); return { ok: true, warnings: cf.filter(x => !x.hard || b.force).map(x => x.text) }; }));
  app.delete('/api/pln/shifts/:id', h(async (req) => { edit(req); const c = companyOf(req);
    const old = isUuid(req.params.id) ? (await db.query(`select * from pln_shift where id = $1 and company_id = $2`, [req.params.id, c])).rows[0] : null; if (!old) throw new Bad('No shift like that', 404);
    if (old.status === 'draft') await db.query(`delete from pln_shift where id = $1`, [old.id]); else await db.query(`update pln_shift set status = 'cancelled' where id = $1`, [old.id]);
    await audit(db, req, 'pln_shift', old.id, 'delete', { employee_id: old.employee_id, starts: old.starts, status: old.status }, null); return { ok: true }; }));

  // ---------- copy week, templates, auto-plan ----------
  app.post('/api/pln/copy-week', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {};
    if (!isDate(b.from_week) || !isDate(b.to_week)) throw new Bad('Give both weeks'); const from = weekStart(b.from_week), to = weekStart(b.to_week); if (from === to) throw new Bad('Choose a different week to copy to');
    const shift = (Date.parse(to) - Date.parse(from)); const src = await shiftRows(c, from, addDays(from, 6));
    const P = new Map((await people(db, c)).map(p => [p.id, p])); const ctx = await context(db, c, to, addDays(to, 6)); let made = 0, opened = 0;
    for (const s of src) {
      const v = { starts: s.s_ms + shift, ends: s.e_ms + shift, break_min: s.break_min, role_id: s.role_id };
      let who = s.employee_id; const p = who ? P.get(who) : null;
      if (who && (!p || conflicts(p, v, ctx).some(x => x.hard))) { who = null; opened++; }
      const id = (await db.query(`insert into pln_shift (company_id, employee_id, role_id, starts, ends, break_min, work_kind, work_id, work_label, note, hr_shift_id, template_id, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
        [c, who, s.role_id, new Date(v.starts), new Date(v.ends), s.break_min, s.work_kind, s.work_id, s.work_label, s.note, s.hr_shift_id, s.template_id, req.user.id])).rows[0].id;
      ctx.shifts.push({ id, employee_id: who, starts: v.starts, ends: v.ends, break_min: s.break_min }); made++;
    }
    await audit(db, req, 'pln_shift', to, 'insert', null, { copied_from: from, made, opened }); return { made, opened }; }));

  app.get('/api/pln/templates', h(async (req) => (await db.query(`select t.id, t.name, t.role_id, r.name role, t.dows, to_char(t.starts,'HH24:MI') starts, to_char(t.ends,'HH24:MI') ends, t.break_min, t.need, t.work_kind, t.work_id, t.work_label, t.employee_id, e.name person, t.active
    from pln_template t left join pln_role r on r.id = t.role_id left join employee e on e.id = t.employee_id where t.company_id = $1 order by t.active desc, t.name`, [companyOf(req)])).rows));
  const cleanT = async (c: string, b: any) => { const name = str(b.name, 80); if (!name) throw new Bad('Give the template name');
    const dows = [...new Set((Array.isArray(b.dows) ? b.dows : []).map(Number))].filter((d: any) => Number.isInteger(d) && d >= 0 && d <= 6).sort() as number[]; if (!dows.length) throw new Bad('Tick the days of the week');
    if (!isTime(b.starts) || !isTime(b.ends) || b.starts === b.ends) throw new Bad('Give from and to times');
    const need = Number(b.need || 1); if (!Number.isInteger(need) || need < 1 || need > 50) throw new Bad('People needed: 1 to 50');
    const br = Number(b.break_min || 0); if (!Number.isInteger(br) || br < 0 || br > 240) throw new Bad('Break is 0 to 240 minutes');
    const kind = b.work_kind || 'other';
    return [name, await role(c, b.role_id), dows, b.starts, b.ends, br, need, kind, await work(c, kind, b.work_id), str(b.work_label, 120) || null, need === 1 ? await emp(c, b.employee_id) : null, b.active !== false]; };
  const dupT = (e: any) => { if (e.code === '23505') throw new Bad('There is already a template with that name', 409); throw e; };
  app.post('/api/pln/templates', h(async (req) => { edit(req); const c = companyOf(req); const v = await cleanT(c, req.body || {});
    const id = (await db.query(`insert into pln_template (company_id, name, role_id, dows, starts, ends, break_min, need, work_kind, work_id, work_label, employee_id, active) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`, [c, ...v]).catch(dupT)).rows[0].id;
    await audit(db, req, 'pln_template', id, 'insert', null, { name: v[0] }); return { id }; }));
  app.put('/api/pln/templates/:id', h(async (req) => { edit(req); const c = companyOf(req); const v = await cleanT(c, req.body || {});
    const r = await db.query(`update pln_template set name=$3, role_id=$4, dows=$5, starts=$6, ends=$7, break_min=$8, need=$9, work_kind=$10, work_id=$11, work_label=$12, employee_id=$13, active=$14 where id = $1 and company_id = $2`, [isUuid(req.params.id) ? req.params.id : null, c, ...v]).catch(dupT);
    if (!r.rowCount) throw new Bad('No template like that', 404); await audit(db, req, 'pln_template', req.params.id, 'update', null, { name: v[0] }); return { ok: true }; }));
  /** Shifts for a week from the active templates (skips a day a template has already made). The usual person gets it when free, else it is open. */
  app.post('/api/pln/templates/generate', h(async (req) => { edit(req); const c = companyOf(req); const week = weekStart(isDate(req.body?.week) ? req.body.week : todayIst());
    const T = (await db.query(`select *, to_char(starts,'HH24:MI') f, to_char(ends,'HH24:MI') t from pln_template where company_id = $1 and active`, [c])).rows;
    const P = new Map((await people(db, c)).map(p => [p.id, p])); const ctx = await context(db, c, week, addDays(week, 6)); let made = 0;
    for (const t of T) for (let i = 0; i < 7; i++) {
      const d = addDays(week, i); const dow = new Date(d + 'T12:00:00Z').getUTCDay(); if (!t.dows.includes(dow)) continue;
      const have = (await db.query(`select count(*)::int n from pln_shift where template_id = $1 and status <> 'cancelled' and starts >= $2 and starts < $3`, [t.id, new Date(at(d, '00:00')), new Date(at(addDays(d, 1), '00:00'))])).rows[0].n;
      const s = at(d, t.f); let e = at(d, t.t); if (e <= s) e = at(addDays(d, 1), t.t);
      for (let k = have; k < t.need; k++) {
        let who = t.employee_id; const p = who ? P.get(who) : null; if (who && (!p || conflicts(p, { starts: s, ends: e, break_min: t.break_min, role_id: t.role_id }, ctx).some(x => x.hard))) who = null;
        const id = (await db.query(`insert into pln_shift (company_id, employee_id, role_id, starts, ends, break_min, work_kind, work_id, work_label, template_id, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
          [c, who, t.role_id, new Date(s), new Date(e), t.break_min, t.work_kind, t.work_id, t.work_label ?? t.name, t.id, req.user.id])).rows[0].id;
        ctx.shifts.push({ id, employee_id: who, starts: s, ends: e, break_min: t.break_min }); made++;
      }
    }
    await audit(db, req, 'pln_template', week, 'insert', null, { generated: made }); return { made, week }; }));

  app.post('/api/pln/auto-plan', h(async (req) => { edit(req); const c = companyOf(req); const week = weekStart(isDate(req.body?.week) ? req.body.week : todayIst()); const to = addDays(week, 6);
    const roleF = isUuid(req.body?.role) ? req.body.role : null;
    const open = (await shiftRows(c, week, to, 'and s.employee_id is null')).filter(s => !roleF || s.role_id === roleF).map(s => ({ id: s.id, starts: s.s_ms, ends: s.e_ms, break_min: s.break_min, role_id: s.role_id }));
    const P = (await people(db, c)).filter(p => !p.dol || p.dol >= week);
    const plan = autoPlan(open, P, await context(db, c, week, to));
    for (const [sid, eid] of Object.entries(plan)) await db.query(`update pln_shift set employee_id = $2 where id = $1 and employee_id is null`, [sid, eid]);
    await audit(db, req, 'pln_shift', week, 'update', null, { auto_planned: Object.keys(plan).length, open: open.length }); return { filled: Object.keys(plan).length, still_open: open.length - Object.keys(plan).length }; }));

  // ---------- publish and tell people ----------
  app.post('/api/pln/publish', h(async (req) => { edit(req); const c = companyOf(req); const week = weekStart(isDate(req.body?.week) ? req.body.week : todayIst()); const to = addDays(week, 6);
    const rows = await shiftRows(c, week, to); const drafts = rows.filter(s => s.status === 'draft'); if (!drafts.length) throw new Bad('Nothing new to publish this week', 409);
    const P = new Map((await people(db, c)).map(p => [p.id, p])); const ctx = await context(db, c, week, to);
    const bad = drafts.filter(s => s.employee_id && P.get(s.employee_id) && conflicts(P.get(s.employee_id)!, { id: s.id, starts: s.s_ms, ends: s.e_ms, break_min: s.break_min }, ctx).some(x => x.hard && x.kind !== 'leave' && x.kind !== 'week_hours' && x.kind !== 'appointment'));
    if (bad.length && !req.body?.force) throw new Bad(`${bad.length} shift(s) clash (overlap or person not employed). Fix them first`, 409);
    await db.query(`update pln_shift set status = 'published', published_at = now() where id = any($1)`, [drafts.map(s => s.id)]);
    const tell = req.body?.notify !== false; const told = { whatsapp: 0, email: 0, none: 0 };
    if (tell) {
      const wa = await moduleOn(db, c, 'whatsapp'); const cfg = (await db.query('select * from mail_setting where company_id = $1', [c])).rows[0];
      const co = (await db.query(`select name from company where id = $1`, [c])).rows[0].name;
      for (const id of [...new Set(drafts.map(s => s.employee_id).filter(Boolean))] as string[]) {
        const p = P.get(id); if (!p) continue;
        const list = rows.filter(s => s.employee_id === id).map(s => `${s.date.slice(8, 10)}-${s.date.slice(5, 7)} ${s.starts}-${s.ends}${s.work_label ? ' ' + s.work_label : ''}`).join('; ');
        const text = `Hello ${p.name}, your work schedule for the week of ${week.split('-').reverse().join('-')}: ${list}. - ${co}`;
        let sent = false;
        if (wa && p.phone) try { const r = await waSend(db, { company: c, to: p.phone, name: p.name, purpose: 'shift', text, employee_id: id, by: req.user.id, values: { name: p.name, week: week.split('-').reverse().join('-'), shifts: list } }); sent = r.status === 'sent'; if (sent) told.whatsapp++; } catch { /* falls back to e-mail */ }
        if (!sent && cfg && p.email) try { await smtpSend(cfg, { to: [p.email], subject: `Your schedule for the week of ${week.split('-').reverse().join('-')}`, text } as any); sent = true; told.email++; } catch { /* counted below */ }
        if (!sent) told.none++;
      }
    }
    await audit(db, req, 'pln_shift', week, 'update', null, { published: drafts.length }); return { published: drafts.length, told }; }));

  // ---------- push to the HRMS roster ----------
  app.post('/api/pln/push-roster', h(async (req) => { edit(req); const c = companyOf(req); const week = weekStart(isDate(req.body?.week) ? req.body.week : todayIst());
    const rows = (await shiftRows(c, week, addDays(week, 6))).filter(s => s.status === 'published' && s.employee_id && s.hr_shift_id);
    let n = 0; for (const s of rows) { await db.query(`insert into roster (company_id, employee_id, date, shift_id) values ($1,$2,$3,$4) on conflict (employee_id, date) do update set shift_id = excluded.shift_id`, [c, s.employee_id, s.date, s.hr_shift_id]); n++; }
    const skipped = (await shiftRows(c, week, addDays(week, 6))).filter(s => s.status === 'published' && s.employee_id && !s.hr_shift_id).length;
    await audit(db, req, 'roster', week, 'update', null, { from_planning: n }); return { written: n, skipped }; }));

  // ---------- STP-05 analysis ----------
  app.get('/api/pln/analysis', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    const from = isDate(q.from) ? q.from : weekStart(todayIst()), to = isDate(q.to) ? q.to : addDays(from, 6); if (to < from) throw new Bad('The end is before the start');
    const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1; if (days > 93) throw new Bad('Look at up to three months at a time');
    const P = await people(db, c); const shifts = await shiftRows(c, from, to); const ctx = await context(db, c, from, to);
    const att = (await db.query(`select employee_id, date::text date, status from attendance where company_id = $1 and date between $2 and $3`, [c, from, to])).rows;
    const today = todayIst();
    const per = P.map(p => {
      const mine = shifts.filter(s => s.employee_id === p.id); const hours = mine.reduce((a, s) => a + s.hours, 0);
      const leaveDays = Array.from({ length: days }, (_, i) => addDays(from, i)).filter(d => ctx.leave.some(l => l.employee_id === p.id && l.from <= d && l.to >= d)).length;
      const capacity = Math.max(0, p.max_week_hours * days / 7 - leaveDays * 8);
      const past = mine.filter(s => s.status === 'published' && s.date < today);
      const absent = past.filter(s => { const a = att.find((x: any) => x.employee_id === p.id && x.date === s.date); return a && ['A', 'L'].includes(a.status); }).length;
      const unmarked = past.filter(s => !att.some((x: any) => x.employee_id === p.id && x.date === s.date)).length;
      return { id: p.id, name: p.name, shifts: mine.length, hours: Math.round(hours * 100) / 100, capacity: Math.round(capacity * 10) / 10, utilisation: utilisation(hours, capacity), cost: p.cost_rate != null ? Math.round(hours * p.cost_rate) : null,
        past: past.length, absent, unmarked };
    }).filter(x => x.shifts || x.capacity);
    const group = (key: (s: any) => string) => { const m = new Map<string, { name: string; shifts: number; hours: number; cost: number; open: number }>();
      for (const s of shifts) { const k = key(s); const g = m.get(k) ?? { name: k, shifts: 0, hours: 0, cost: 0, open: 0 }; g.shifts++; g.hours = Math.round((g.hours + s.hours) * 100) / 100; if (!s.employee_id) g.open++;
        const p = s.employee_id ? P.find(x => x.id === s.employee_id) : null; if (p?.cost_rate) g.cost = Math.round(g.cost + s.hours * p.cost_rate); m.set(k, g); }
      return [...m.values()].sort((a, b) => b.hours - a.hours); };
    return { from, to, people: per, byWork: group(s => `${WORK_KINDS[s.work_kind]}${s.work_label ? ': ' + s.work_label : ''}`), byRole: group(s => s.role ?? '(no role)'),
      totals: { shifts: shifts.length, open: shifts.filter(s => !s.employee_id).length, hours: Math.round(shifts.reduce((a, s) => a + s.hours, 0) * 100) / 100, cost: per.reduce((a, x) => a + (x.cost ?? 0), 0) } }; }));
}

