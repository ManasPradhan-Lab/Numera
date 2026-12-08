// TSH-01 My Week (TSG1): a person's weekly timesheet grid across projects (and task), helpdesk tickets and activities, with a
// running timer. TSH-02 Timesheet Approvals (TSA1): submit a week, the owner / accountant / named approver approves or sends it
// back with a note; a submitted or approved week is locked; who has not filled or submitted last week.
// TSH-03 Utilisation (TSU1): per person available, logged, billable and non-billable hours, utilisation %, cost of time.
// Time lives in the shared timesheet table (one row per person, line and day when saved from the grid).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str, todayIst } from '../routes/common.ts';
import { moduleOn } from '../lib/console.ts';
import { mondayOf, mustBeOpenWeek, weekLocked } from '../lib/timelock.ts';

const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const uuidOk = (v: any) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
const r2 = (n: number) => Math.round(n * 100) / 100;
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const dmy = (d: string) => d.split('-').reverse().join('-');
const UNBILLED = (col: string) => `(${col} is null or exists (select 1 from voucher bv where bv.id = ${col} and bv.status = 'cancelled'))`;
const ADMIN = ['owner', 'accountant'];

export type Line = { kind: 'project' | 'ticket' | 'activity'; id?: string | null; task_id?: string | null; activity?: string | null };
/** A grid line's key: project:<id>:<task or ''>, ticket:<id> or activity:<name>. */
export const lineKey = (l: Line) => l.kind === 'project' ? `project:${l.id}:${l.task_id || ''}` : l.kind === 'ticket' ? `ticket:${l.id}` : `activity:${l.activity}`;
/** Timer time in hours, to 0.05 h (3 minutes), at least 0.05 and at most 24. */
export const timerHours = (ms: number) => Math.min(24, Math.max(5, Math.round(ms / 180000) * 5) / 100);
/** Checks a week's cells: hours 0-24 in steps of 0.05 (= 3 minutes), no day above 24 in all, nothing on days after today. */
export function checkWeek(cells: number[][], start: string, today: string) {
  for (let d = 0; d < 7; d++) {
    let day = 0; for (const row of cells) { const v = row[d] || 0;
      if (!(v >= 0 && v <= 24) || Math.abs(Math.round(v * 20) - v * 20) > 1e-6) throw new Bad(`Hours on ${dmy(addDays(start, d))} must be 0 to 24, in steps of 0.05`);
      if (v > 0 && addDays(start, d) > today) throw new Bad(`${dmy(addDays(start, d))} is in the future`); day += v; }
    if (day > 24) throw new Bad(`More than 24 hours on ${dmy(addDays(start, d))}`);
  }
}

/** Utilisation for one person: available hours pro rata to the days in the range, and the shares logged and billable. */
export function utilisation(x: { project: number; ticket: number; activity: number; billable: number }, weekHours: number, days: number) {
  const available = Math.round(weekHours * days / 7 * 100) / 100; const logged = r2(x.project + x.ticket + x.activity);
  const pct = (a: number) => available ? Math.round(1000 * a / available) / 10 : null;
  return { available, logged, billable: r2(x.billable), non_billable: r2(logged - x.billable), logged_pct: pct(logged), utilisation_pct: pct(x.billable) };
}

export function registerTimesheets(app: FastifyInstance, db: pg.Pool) {
  const settingsOf = async (c: string) => { await db.query(`insert into tsx_setting (company_id) values ($1) on conflict do nothing`, [c]);
    return (await db.query(`select s.activities, s.week_hours::float week_hours, s.approvals, s.approver_id, u.name approver from tsx_setting s left join app_user u on u.id = s.approver_id where s.company_id = $1`, [c])).rows[0]; };
  const isApprover = async (req: any, c: string) => ADMIN.includes(req.user?.role) || (await settingsOf(c)).approver_id === req.user?.id;
  const people = async (c: string) => (await db.query(`select u.id, u.name from user_company uc join app_user u on u.id = uc.user_id where uc.company_id = $1 and u.status = 'active' order by u.name`, [c])).rows;
  const whoFor = async (req: any, c: string) => { const q = req.query?.user || req.body?.user;
    if (!q || q === req.user.id) return req.user.id; if (!(await isApprover(req, c))) throw new Bad('Only the approver sees other people\'s time', 403);
    if (!(await people(c)).some((p: any) => p.id === q)) throw new Bad('No such person', 404); return q; };
  const weekOf = (v: any) => mondayOf(isDate(v) ? v : todayIst());

  /** Choices for a line: open projects with tasks (projects module on), my or unassigned open tickets (helpdesk on), activities. */
  const options = async (c: string, user: string) => {
    const s = await settingsOf(c);
    const projects = (await moduleOn(db, c, 'projects')) ? (await db.query(`select p.id, p.name, coalesce((select json_agg(json_build_object('id', t.id, 'name', t.name) order by t.name) from project_task t where t.project_id = p.id), '[]') tasks
      from project p where p.company_id = $1 and p.status <> 'closed' order by p.name`, [c]).catch(() => ({ rows: [] as any[] }))).rows : [];
    const tickets = (await moduleOn(db, c, 'helpdesk')) ? (await db.query(`select id, number, subject from hd_ticket where company_id = $1 and status in ('new','open','pending','on_hold','resolved') and (agent_id = $2 or agent_id is null) order by updated_at desc limit 100`, [c, user])).rows : [];
    return { projects, tickets, activities: s.activities };
  };
  /** Checks a line belongs to the company and can take time; returns the columns to store. */
  const lineCols = async (c: string, l: any) => {
    if (l.kind === 'project') { if (!(await moduleOn(db, c, 'projects'))) throw new Bad('Projects are switched off for this company', 403);
      const p = uuidOk(l.id) ? (await db.query(`select id, name, status from project where id = $1 and company_id = $2`, [l.id, c])).rows[0] : null; if (!p) throw new Bad('No such project');
      if (p.status === 'closed') throw new Bad(`${p.name} is closed`);
      const task = l.task_id ? (await db.query(`select id from project_task where id = $1 and project_id = $2`, [uuidOk(l.task_id) ? l.task_id : null, p.id])).rows[0] : null; if (l.task_id && !task) throw new Bad(`Choose a task of ${p.name}`);
      return { project_id: p.id, task_id: task?.id ?? null, ticket_id: null, activity: null, label: p.name }; }
    if (l.kind === 'ticket') { if (!(await moduleOn(db, c, 'helpdesk'))) throw new Bad('Helpdesk is switched off for this company', 403);
      const t = uuidOk(l.id) ? (await db.query(`select id, number, status from hd_ticket where id = $1 and company_id = $2`, [l.id, c])).rows[0] : null; if (!t) throw new Bad('No such ticket');
      if (t.status === 'merged') throw new Bad(`${t.number} is merged: log time on the ticket it went into`);
      return { project_id: null, task_id: null, ticket_id: t.id, activity: null, label: t.number }; }
    if (l.kind === 'activity') { const a = str(l.activity, 60); const s = await settingsOf(c); if (!s.activities.includes(a)) throw new Bad('Choose one of the activities in Timesheet Approvals › Settings');
      return { project_id: null, task_id: null, ticket_id: null, activity: a, label: a }; }
    throw new Bad('Choose a project, ticket or activity');
  };
  const rateOf = async (c: string, u: string) => (await db.query('select cost_rate::float r from staff_rate where company_id = $1 and user_id = $2', [c, u]).catch(() => ({ rows: [] as any[] }))).rows[0]?.r || 0;

  // ---------- TSH-01 week ----------
  const week = async (c: string, user: string, start: string) => {
    const end = addDays(start, 6);
    const rows = (await db.query(`select s.id, s.project_id, s.task_id, s.ticket_id, s.activity, to_char(s.date,'YYYY-MM-DD') date, s.hours::float hours, s.billable, s.note, ${UNBILLED('s.billed_voucher_id')} open,
        p.name project, k.name task, t.number, t.subject from timesheet s left join project p on p.id = s.project_id left join project_task k on k.id = s.task_id left join hd_ticket t on t.id = s.ticket_id
        where s.company_id = $1 and s.user_id = $2 and s.date between $3 and $4 order by s.created_at`, [c, user, start, end])).rows;
    const lines = new Map<string, any>();
    for (const r of rows) {
      const l: Line = r.project_id ? { kind: 'project', id: r.project_id, task_id: r.task_id } : r.ticket_id ? { kind: 'ticket', id: r.ticket_id } : { kind: 'activity', activity: r.activity };
      const k = lineKey(l); if (!lines.has(k)) lines.set(k, { key: k, ...l, label: r.project ? r.project : r.ticket_id ? `${r.number} ${r.subject}` : r.activity, sub: r.task || null, billable: r.billable, cells: [0, 0, 0, 0, 0, 0, 0], locked: [false, false, false, false, false, false, false], notes: [] as string[] });
      const x = lines.get(k); const d = Math.round((Date.parse(r.date) - Date.parse(start)) / 86400000);
      x.cells[d] = r2(x.cells[d] + r.hours); if (!r.open) x.locked[d] = true; if (r.note && !x.notes.includes(r.note)) x.notes.push(r.note); x.billable = x.billable && r.billable;
    }
    const lst = [...lines.values()]; const totals = [0, 1, 2, 3, 4, 5, 6].map(d => r2(lst.reduce((s, l) => s + l.cells[d], 0)));
    const wk = (await db.query(`select w.id, w.status, w.hours::float hours, w.note, to_char(w.submitted_at at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') submitted, u.name decided_by, to_char(w.decided_at at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') decided
      from tsx_week w left join app_user u on u.id = w.decided_by where w.company_id = $1 and w.user_id = $2 and w.week_start = $3`, [c, user, start])).rows[0] || null;
    return { start, days: [0, 1, 2, 3, 4, 5, 6].map(d => addDays(start, d)), lines: lst, totals, total: r2(totals.reduce((a, b) => a + b, 0)), week: wk };
  };
  app.get('/api/tsx/week', h(async (req) => { const c = companyOf(req); const user = await whoFor(req, c); const start = weekOf(req.query?.start); const s = await settingsOf(c);
    const timer = (await db.query(`select m.*, to_char(m.started_at,'YYYY-MM-DD"T"HH24:MI:SS"Z"') started, p.name project, t.number, t.subject from tsx_timer m left join project p on p.id = m.project_id left join hd_ticket t on t.id = m.ticket_id where m.company_id = $1 and m.user_id = $2`, [c, user])).rows[0] || null;
    return { ...(await week(c, user, start)), today: todayIst(), target: s.week_hours, approvals: s.approvals, options: await options(c, user),
      timer: timer && { kind: timer.project_id ? 'project' : timer.ticket_id ? 'ticket' : 'activity', label: timer.project || (timer.number ? `${timer.number} ${timer.subject}` : timer.activity), note: timer.note, started: timer.started },
      people: (await isApprover(req, c)) ? await people(c) : null, me: req.user.id }; }));
  /** Saves the grid: each changed cell replaces that person's unbilled entries for the line and day with one entry. */
  app.put('/api/tsx/week', h(async (req) => { const c = companyOf(req); if (req.user.role === 'viewer') throw new Bad('Your role can view but not change this', 403);
    const user = req.user.id; const b: any = req.body || {}; const start = weekOf(b.start); if (b.start && b.start !== start) throw new Bad('The week starts on a Monday');
    await mustBeOpenWeek(db, c, user, start);
    const lines: any[] = Array.isArray(b.lines) ? b.lines.slice(0, 60) : []; const cells = lines.map(l => (Array.isArray(l.cells) ? l.cells : []).slice(0, 7).map((v: any) => Number(v) || 0).concat([0, 0, 0, 0, 0, 0, 0]).slice(0, 7));
    const keys = lines.map(l => lineKey(l)); if (new Set(keys).size !== keys.length) throw new Bad('The same line is in the week twice');
    const cur = await week(c, user, start); const curBy = new Map(cur.lines.map((l: any) => [l.key, l]));
    // lines left out of the request keep their hours only if they cannot change (billed); others are cleared
    const all = [...lines.map((l, i) => ({ l, cells: cells[i] })), ...cur.lines.filter((x: any) => !keys.includes(x.key)).map((x: any) => ({ l: x, cells: [0, 0, 0, 0, 0, 0, 0] }))];
    checkWeek(all.map(a => a.cells), start, todayIst());
    const rate = await rateOf(c, user); let changed = 0;
    const cl = await db.connect();
    try { await cl.query('begin');
      for (const { l, cells: cs } of all) { const was: any = curBy.get(lineKey(l)); const billable = l.kind === 'activity' ? false : l.billable !== false;
        const note = str(l.note, 300) || (was?.notes.join('; ').slice(0, 300)) || null; let cols: any = null;
        for (let d = 0; d < 7; d++) { const before = was?.cells[d] || 0; if (r2(before) === r2(cs[d]) && (!was || was.billable === billable || !cs[d])) continue;
          cols = cols || await lineCols(c, l);
          if (was?.locked[d]) throw new Bad(`${cols.label} on ${dmy(addDays(start, d))} is billed: cancel the invoice to change it`, 409);
          const day = addDays(start, d);
          await cl.query(`delete from timesheet where company_id = $1 and user_id = $2 and date = $3 and project_id is not distinct from $4 and task_id is not distinct from $5 and ticket_id is not distinct from $6 and activity is not distinct from $7`,
            [c, user, day, cols.project_id, cols.task_id, cols.ticket_id, cols.activity]);
          if (cs[d] > 0) await cl.query(`insert into timesheet (company_id, project_id, task_id, ticket_id, activity, user_id, date, hours, note, billable, cost_rate) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
            [c, cols.project_id, cols.task_id, cols.ticket_id, cols.activity, user, day, r2(cs[d]), note, billable, rate]);
          changed++; } }
      await cl.query('commit');
    } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    return { changed, ...(await week(c, user, start)) }; }));

  // ---------- TSH-01 timer ----------
  const stopTimer = async (c: string, user: string) => {
    const m = (await db.query(`delete from tsx_timer where company_id = $1 and user_id = $2 returning *`, [c, user])).rows[0]; if (!m) return null;
    const hours = timerHours(Date.now() - new Date(m.started_at).getTime());
    const date = new Date(new Date(m.started_at).getTime() + 330 * 60000).toISOString().slice(0, 10);
    if (await weekLocked(db, c, user, date)) return { hours, date, skipped: 'the week is submitted' };
    const day = (await db.query(`select coalesce(sum(hours),0)::float h from timesheet where user_id = $1 and date = $2`, [user, date])).rows[0].h;
    const h2 = r2(Math.min(hours, 24 - day)); if (h2 < 0.05) return { hours, date, skipped: 'the day already has 24 hours' };
    const id = (await db.query(`insert into timesheet (company_id, project_id, task_id, ticket_id, activity, user_id, date, hours, note, billable, cost_rate) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [c, m.project_id, m.task_id, m.ticket_id, m.activity, user, date, h2, m.note, m.activity ? false : m.billable, await rateOf(c, user)])).rows[0].id;
    return { id, hours: h2, date };
  };
  app.post('/api/tsx/timer/start', h(async (req) => { const c = companyOf(req); if (req.user.role === 'viewer') throw new Bad('Your role can view but not change this', 403); const b: any = req.body || {};
    const cols = await lineCols(c, b); const stopped = await stopTimer(c, req.user.id);
    await db.query(`insert into tsx_timer (company_id, user_id, project_id, task_id, ticket_id, activity, note, billable) values ($1,$2,$3,$4,$5,$6,$7,$8)`, [c, req.user.id, cols.project_id, cols.task_id, cols.ticket_id, cols.activity, str(b.note, 300) || null, b.billable !== false]);
    return { started: cols.label, stopped }; }));
  app.post('/api/tsx/timer/stop', h(async (req) => { const c = companyOf(req); const r = await stopTimer(c, req.user.id); if (!r) throw new Bad('No timer is running', 409); return r; }));
  app.delete('/api/tsx/timer', h(async (req) => { await db.query(`delete from tsx_timer where company_id = $1 and user_id = $2`, [companyOf(req), req.user.id]); return { ok: true }; }));

  // ---------- TSH-02 submit and approve ----------
  app.post('/api/tsx/week/submit', h(async (req) => { const c = companyOf(req); const start = weekOf(req.body?.start); const s = await settingsOf(c);
    if (addDays(start, 4) > todayIst()) throw new Bad('Submit a week from its Friday on');
    const w = await week(c, req.user.id, start); if (!w.total) throw new Bad('The week has no time');
    const old = (await db.query(`select status from tsx_week where company_id = $1 and user_id = $2 and week_start = $3`, [c, req.user.id, start])).rows[0];
    if (old && old.status !== 'rejected') throw new Bad(`The week is already ${old.status}`, 409);
    const status = s.approvals ? 'submitted' : 'approved';
    await db.query(`insert into tsx_week (company_id, user_id, week_start, status, hours, decided_by, decided_at) values ($1,$2,$3,$4,$5,$6,$7)
      on conflict (company_id, user_id, week_start) do update set status = excluded.status, hours = excluded.hours, submitted_at = now(), decided_by = excluded.decided_by, decided_at = excluded.decided_at, note = null`,
      [c, req.user.id, start, status, w.total, status === 'approved' ? req.user.id : null, status === 'approved' ? new Date() : null]);
    return { status, hours: w.total }; }));
  app.get('/api/tsx/approvals', h(async (req) => { const c = companyOf(req); if (!(await isApprover(req, c))) throw new Bad('Only the approver sees this', 403); const s = await settingsOf(c);
    const weeks = (await db.query(`select w.id, w.user_id, u.name person, to_char(w.week_start,'YYYY-MM-DD') week_start, w.status, w.hours::float hours, w.note, to_char(w.submitted_at at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') submitted, d.name decided_by,
        (select json_agg(x) from (select coalesce(p.name, t.number, s.activity) label, sum(s.hours)::float hours, bool_and(s.billable) billable from timesheet s left join project p on p.id = s.project_id left join hd_ticket t on t.id = s.ticket_id
          where s.company_id = w.company_id and s.user_id = w.user_id and s.date between w.week_start and w.week_start + 6 group by 1 order by 2 desc) x) lines
      from tsx_week w join app_user u on u.id = w.user_id left join app_user d on d.id = w.decided_by where w.company_id = $1 order by (w.status = 'submitted') desc, w.week_start desc, u.name limit 200`, [c])).rows;
    // who has not submitted last week (or has fewer hours than expected)
    const last = addDays(mondayOf(todayIst()), -7);
    const missing = (await db.query(`select u.id, u.name, (select coalesce(sum(hours),0)::float from timesheet s where s.company_id = $1 and s.user_id = u.id and s.date between $2::date and $2::date + 6) hours,
        (select status from tsx_week w where w.company_id = $1 and w.user_id = u.id and w.week_start = $2) status
      from user_company uc join app_user u on u.id = uc.user_id where uc.company_id = $1 and u.status = 'active'
        and exists (select 1 from timesheet s where s.company_id = $1 and s.user_id = u.id and s.date > $2::date - 56) order by u.name`, [c, last])).rows.filter((r: any) => !r.status || r.status === 'rejected' || r.hours < s.week_hours);
    return { settings: s, weeks, last_week: last, missing, people: await people(c) }; }));
  const decide = async (req: any, to: 'approved' | 'rejected') => { const c = companyOf(req); if (!(await isApprover(req, c))) throw new Bad('Only the approver can do this', 403);
    const w = uuidOk(req.params.id) ? (await db.query(`select * from tsx_week where id = $1 and company_id = $2`, [req.params.id, c])).rows[0] : null; if (!w) throw new Bad('No such week', 404);
    if (w.user_id === req.user.id && req.user.role !== 'owner') throw new Bad('Someone else must approve your own week', 403);
    if (to === 'approved' && w.status !== 'submitted') throw new Bad(`The week is ${w.status}`, 409);
    if (to === 'rejected' && w.status === 'rejected') throw new Bad('The week is already sent back', 409);
    const note = str(req.body?.note, 300) || null; if (to === 'rejected' && !note) throw new Bad('Say what to correct');
    await db.query(`update tsx_week set status = $2, decided_by = $3, decided_at = now(), note = $4 where id = $1`, [w.id, to, req.user.id, note]);
    await audit(db, req, 'tsx_week', w.id, to === 'approved' ? 'approve' : 'update', { status: w.status }, { status: to, note }); return { ok: true }; };
  app.post('/api/tsx/approvals/:id/approve', h(async (req) => decide(req, 'approved')));
  app.post('/api/tsx/approvals/:id/reject', h(async (req) => decide(req, 'rejected')));
  // ---------- TSH-03 utilisation ----------
  app.get('/api/tsx/utilisation', h(async (req) => { const c = companyOf(req); if (!(await isApprover(req, c))) throw new Bad('Only the owner, accountant or timesheet approver sees this', 403);
    const q: any = req.query || {}; const to = isDate(q.to) ? q.to : todayIst(); const from = isDate(q.from) ? q.from : addDays(mondayOf(to), -28);
    if (from > to) throw new Bad('From date is after the To date'); const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1; if (days > 366) throw new Bad('Pick a range of a year or less');
    const s = await settingsOf(c); const cost = ADMIN.includes(req.user.role);
    const rows = (await db.query(`select u.id, u.name, coalesce(sum(t.hours) filter (where t.project_id is not null),0)::float project, coalesce(sum(t.hours) filter (where t.ticket_id is not null),0)::float ticket,
        coalesce(sum(t.hours) filter (where t.activity is not null),0)::float activity, coalesce(sum(t.hours) filter (where t.billable and t.activity is null),0)::float billable, coalesce(sum(t.hours * t.cost_rate),0)::float cost
      from user_company uc join app_user u on u.id = uc.user_id left join timesheet t on t.user_id = u.id and t.company_id = $1 and t.date between $2 and $3
      where uc.company_id = $1 and u.status = 'active' group by u.id, u.name having count(t.id) > 0 order by u.name`, [c, from, to])).rows;
    const people = rows.map((r: any) => ({ id: r.id, name: r.name, project: r.project, ticket: r.ticket, activity: r.activity, ...utilisation(r, s.week_hours, days), cost: cost ? r2(r.cost) : null }));
    const by = (await db.query(`select coalesce(p.name, l.name, 'Activity: ' || t.activity, 'Ticket without customer') label, case when t.project_id is not null then 'project' when t.ticket_id is not null then 'ticket' else 'activity' end kind,
        sum(t.hours)::float hours, coalesce(sum(t.hours) filter (where t.billable and t.activity is null),0)::float billable, count(distinct t.user_id)::int people
      from timesheet t left join project p on p.id = t.project_id left join hd_ticket k on k.id = t.ticket_id left join ledger l on l.id = k.customer_id
      where t.company_id = $1 and t.date between $2 and $3 group by 1, 2 order by 3 desc limit 100`, [c, from, to])).rows;
    const sum = (k: string) => r2(people.reduce((a: number, p: any) => a + (p[k] || 0), 0));
    const total = { ...utilisation({ project: sum('project'), ticket: sum('ticket'), activity: sum('activity'), billable: sum('billable') }, s.week_hours * people.length, days), cost: cost ? sum('cost') : null };
    return { from, to, days, week_hours: s.week_hours, people, by, total }; }));
  app.get('/api/tsx/settings', h(async (req) => settingsOf(companyOf(req))));
  app.put('/api/tsx/settings', h(async (req) => { if (!ADMIN.includes(req.user?.role)) throw new Bad('Only the owner or accountant can change this', 403); const c = companyOf(req); const b: any = req.body || {}; await settingsOf(c);
    const acts = [...new Set((Array.isArray(b.activities) ? b.activities : String(b.activities || '').split(',')).map((x: any) => str(x, 60)).filter(Boolean))].slice(0, 30); if (!acts.length) throw new Bad('Give at least one activity');
    const hrs = Number(b.week_hours); if (!(hrs >= 1 && hrs <= 100)) throw new Bad('Expected hours a week are 1 to 100');
    const appr = b.approver_id ? (await people(c)).find((p: any) => p.id === b.approver_id) : null; if (b.approver_id && !appr) throw new Bad('No such person');
    await db.query(`update tsx_setting set activities = $2, week_hours = $3, approvals = $4, approver_id = $5, updated_at = now() where company_id = $1`, [c, acts, hrs, b.approvals !== false, appr?.id ?? null]);
    await audit(db, req, 'tsx_setting', c, 'update', null, { week_hours: hrs, approvals: b.approvals !== false }); return { ok: true }; }));
}
