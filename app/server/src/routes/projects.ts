// PRJ-01 Projects and tasks, PRJ-02 Timesheets, PRJ-03 Billing (hourly, milestone, monthly retainer), PRJ-04 Profitability.
// Each project gets a job cost centre (ACC-19), so its invoices and any costs booked to it land in its profit. Time logged
// is costed at each person's hourly cost (Staff Rates); it is not an entry in the books, but counts in the project's profit.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str, todayIst } from './common.ts';
import { costByCentre } from './jobcosting.ts';
import { mustBeOpenWeek } from '../lib/timelock.ts';

const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const today = () => todayIst();
const nn = (v: unknown) => v === '' || v == null ? null : r2(Number(v));
// a billed line whose invoice was cancelled is unbilled again
const UNBILLED = (col: string) => `(${col} is null or exists (select 1 from voucher bv where bv.id = ${col} and bv.status = 'cancelled'))`;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function registerProjects(app: FastifyInstance, db: pg.Pool) {
  const proj = async (c: string, id: string) => {
    const p = (await db.query(`select p.*, p.hourly_rate::float hourly_rate, p.retainer_amount::float retainer_amount, p.budget_hours::float budget_hours, to_char(p.starts_on,'YYYY-MM-DD') starts_on, to_char(p.ends_on,'YYYY-MM-DD') ends_on,
      l.name customer, i.name item from project p left join ledger l on l.id = p.customer_ledger_id left join item i on i.id = p.item_id where p.id = $1 and p.company_id = $2`, [id, c])).rows[0];
    if (!p) throw new Bad('No such project', 404); return p;
  };
  const inject = async (req: any, url: string, payload: any) => { const x = await app.inject({ method: 'POST', url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(body.error || 'Could not save', x.statusCode); return body; };

  /** Figures for each project: hours, cost of time, billed, unbilled, booked costs, profit. */
  const figures = async (c: string, ids: string[]) => {
    if (!ids.length) return new Map();
    const t = (await db.query(`select t.project_id, sum(t.hours)::float hours, sum(t.hours * t.cost_rate)::float cost, sum(t.hours) filter (where t.billable and ${UNBILLED('t.billed_voucher_id')})::float unbilled
      from timesheet t where t.project_id = any($1::uuid[]) group by 1`, [ids])).rows;
    const pr = (await db.query(`select id, cost_centre_id, hourly_rate::float rate, budget_hours::float budget from project where id = any($1::uuid[])`, [ids])).rows;
    const booked = await costByCentre(db, c, '1900-01-01', '2999-12-31');
    const ms = (await db.query(`select project_id, coalesce(sum(milestone_amount) filter (where status = 'done' and ${UNBILLED('billed_voucher_id')}), 0)::float due from project_task where project_id = any($1::uuid[]) and is_milestone group by 1`, [ids])).rows;
    return new Map(pr.map((p: any) => {
      const x = t.find((y: any) => y.project_id === p.id) || { hours: 0, cost: 0, unbilled: 0 }; const b = (p.cost_centre_id && booked.get(p.cost_centre_id)) || { income: 0, expense: 0, other: 0 };
      const timeCost = r2(x.cost || 0); const cost = r2(timeCost + b.expense + b.other); const profit = r2(b.income - cost);
      return [p.id, { hours: r2(x.hours || 0), budget_hours: p.budget, hours_used: p.budget ? Math.round((x.hours || 0) / p.budget * 1000) / 10 : null, time_cost: timeCost, other_cost: r2(b.expense + b.other),
        billed: b.income, unbilled_hours: r2(x.unbilled || 0), unbilled_value: r2((x.unbilled || 0) * (p.rate || 0) + (ms.find((m: any) => m.project_id === p.id)?.due || 0)), profit, margin: b.income ? Math.round(profit / b.income * 1000) / 10 : null }];
    }));
  };

  // ---------- people and their hourly cost ----------
  // BUG-30: the cost of an hour is pay data: only the owner, accountant and CA reviewer see it (others get the names for timesheets).
  app.get('/api/people', h(async (req) => { const pay = ['owner', 'accountant', 'ca_reviewer'].includes(req.user?.role);
    return (await db.query(`select u.id, u.name, ro.code role, case when $2 then sr.cost_rate::float end cost_rate from user_company uc join app_user u on u.id = uc.user_id join role ro on ro.id = uc.role_id
    left join staff_rate sr on sr.user_id = u.id and sr.company_id = uc.company_id where uc.company_id = $1 order by u.name`, [companyOf(req), pay])).rows; }));
  app.put('/api/people/:id/rate', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const rate = r2(Number(req.body?.cost_rate)); if (!(rate >= 0)) throw new Bad('Give the cost of an hour');
    if (!(await db.query('select 1 from user_company where user_id = $1 and company_id = $2', [req.params.id, c])).rowCount) throw new Bad('No such person', 404);
    await db.query(`insert into staff_rate (company_id, user_id, cost_rate) values ($1,$2,$3) on conflict (company_id, user_id) do update set cost_rate = excluded.cost_rate`, [c, req.params.id, rate]);
    return { ok: true };
  }));

  // ---------- projects ----------
  app.get('/api/projects', h(async (req) => {
    const c = companyOf(req);
    const rows = (await db.query(`select p.id, p.name, p.status, p.billing, l.name customer, to_char(p.ends_on,'YYYY-MM-DD') ends_on,
        (select count(*)::int from project_task t where t.project_id = p.id) tasks, (select count(*)::int from project_task t where t.project_id = p.id and t.status = 'done') done
      from project p left join ledger l on l.id = p.customer_ledger_id where p.company_id = $1 order by p.status = 'closed', p.name`, [c])).rows;
    const f = await figures(c, rows.map((r: any) => r.id));
    return rows.map((r: any) => ({ ...r, ...f.get(r.id) }));
  }));

  app.get('/api/projects/:id', h(async (req) => {
    const c = companyOf(req); const p = await proj(c, req.params.id);
    const tasks = (await db.query(`select t.id, t.name, t.owner_id, u.name owner, t.status, to_char(t.due_on,'YYYY-MM-DD') due_on, t.est_hours::float est_hours, t.is_milestone, t.milestone_amount::float milestone_amount,
        case when ${UNBILLED('t.billed_voucher_id')} then null else (select number from voucher where id = t.billed_voucher_id) end billed,
        (select coalesce(sum(hours), 0)::float from timesheet s where s.task_id = t.id) hours
      from project_task t left join app_user u on u.id = t.owner_id where t.project_id = $1 order by t.sort, t.due_on nulls last, t.name`, [p.id])).rows;
    const time = (await db.query(`select s.id, to_char(s.date,'YYYY-MM-DD') date, s.hours::float hours, s.note, s.billable, u.name person, s.user_id, t.name task,
        case when ${UNBILLED('s.billed_voucher_id')} then null else (select number from voucher where id = s.billed_voucher_id) end billed
      from timesheet s left join app_user u on u.id = s.user_id left join project_task t on t.id = s.task_id where s.project_id = $1 order by s.date desc, s.created_at desc limit 300`, [p.id])).rows;
    const bills = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, (v.doc->'totals'->>'total')::float total, v.status from voucher v join voucher_type vt on vt.id = v.voucher_type_id
      where v.company_id = $1 and vt.base_type = 'sales' and v.doc->'cost_centre'->>'id' = $2 order by v.date desc`, [c, String(p.cost_centre_id)])).rows;
    return { ...p, tasks, time, bills, figures: (await figures(c, [p.id])).get(p.id) };
  }));

  app.post('/api/projects', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const b = req.body || {};
    const name = str(b.name, 80); if (!name) throw new Bad('Give the project a name');
    const billing = ['hourly', 'milestone', 'retainer', 'none'].includes(b.billing) ? b.billing : 'hourly';
    const cust = b.customer_ledger_id ? (await db.query('select id from ledger where id = $1 and company_id = $2', [b.customer_ledger_id, c])).rows[0]?.id : null;
    if (b.customer_ledger_id && !cust) throw new Bad('Choose a customer of this company');
    const item = b.item_id ? (await db.query('select id, is_service from item where id = $1 and company_id = $2', [b.item_id, c])).rows[0] : null;
    if (b.item_id && !item) throw new Bad('Choose an item of this company');
    if (billing !== 'none' && (!cust || !item)) throw new Bad('A billed project needs the customer and the service item to bill');
    const rate = nn(b.hourly_rate), ret = nn(b.retainer_amount), bh = nn(b.budget_hours);
    if (billing === 'hourly' && !(rate! > 0)) throw new Bad('Give the rate for an hour');
    if (billing === 'retainer' && !(ret! > 0)) throw new Bad('Give the monthly retainer amount');
    if ((await db.query('select 1 from project where company_id = $1 and lower(name) = lower($2) and id::text is distinct from $3', [c, name, b.id || null])).rowCount) throw new Bad(`There is already a project called ${name}`, 409);
    const vals = [name, cust, billing, item?.id || null, rate, ret, bh, isDate(b.starts_on) ? b.starts_on : null, isDate(b.ends_on) ? b.ends_on : null, ['open', 'on_hold', 'closed'].includes(b.status) ? b.status : 'open', str(b.notes, 500) || null];
    let r: any;
    if (b.id) {
      r = (await db.query(`update project set name = $3, customer_ledger_id = $4, billing = $5, item_id = $6, hourly_rate = $7, retainer_amount = $8, budget_hours = $9, starts_on = $10, ends_on = $11, status = $12, notes = $13
        where id = $1 and company_id = $2 returning *`, [b.id, c, ...vals])).rows[0];
      if (!r) throw new Bad('No such project', 404);
      if (r.cost_centre_id) await db.query(`update cost_centre set name = $2, customer_ledger_id = $3, job_status = case when $4 = 'closed' then 'closed' else 'open' end, closed_on = case when $4 = 'closed' then coalesce(closed_on, current_date) else null end where id = $1`, [r.cost_centre_id, 'Project: ' + name, cust, r.status]);
    } else {
      // its job cost centre, in a "Projects" category that also takes work-in-progress lines
      const cat = (await db.query(`insert into cost_category (company_id, name, for_revenue, for_other) values ($1, 'Projects', true, true) on conflict (company_id, name) do update set name = excluded.name returning id`, [c])).rows[0].id;
      const cc = (await db.query(`insert into cost_centre (company_id, category_id, name, is_job, customer_ledger_id, starts_on) values ($1,$2,$3,true,$4,$5)
        on conflict (company_id, name) do update set is_job = true returning id`, [c, cat, 'Project: ' + name, cust, vals[7]])).rows[0].id;
      r = (await db.query(`insert into project (company_id, name, customer_ledger_id, billing, item_id, hourly_rate, retainer_amount, budget_hours, starts_on, ends_on, status, notes, cost_centre_id)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning *`, [c, ...vals, cc])).rows[0];
    }
    await audit(db, req, 'project', r.id, b.id ? 'update' : 'insert', null, { name, billing });
    // UX-20: a retainer and a recurring invoice schedule for the same customer would bill twice.
    const dup = billing === 'retainer' && cust ? (await db.query(`select name from recurring_invoice where company_id = $1 and party_ledger_id = $2 and status = 'active' limit 1`, [c, cust])).rows[0] : null;
    return { ...(await proj(c, r.id)), warning: dup ? `This customer also has the recurring invoice schedule "${dup.name}": check you are not billing twice` : null };
  }));

  // ---------- tasks ----------
  app.post('/api/projects/:id/tasks', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const p = await proj(c, req.params.id); const b = req.body || {};
    const name = str(b.name, 120); if (!name) throw new Bad('Give the task a name');
    const owner = b.owner_id ? (await db.query('select user_id from user_company where user_id = $1 and company_id = $2', [b.owner_id, c])).rows[0]?.user_id : null;
    if (b.owner_id && !owner) throw new Bad('Choose a person of this company');
    const ms = !!b.is_milestone; const amt = nn(b.milestone_amount);
    if (ms && p.billing === 'milestone' && !(amt! > 0)) throw new Bad('Give the amount billed when this milestone is done');
    const status = ['todo', 'doing', 'done'].includes(b.status) ? b.status : 'todo';
    if (b.id) {
      const old = (await db.query('select * from project_task where id = $1 and project_id = $2', [b.id, p.id])).rows[0]; if (!old) throw new Bad('No such task', 404);
      const billed = old.billed_voucher_id && !(await db.query(`select 1 from voucher where id = $1 and status = 'cancelled'`, [old.billed_voucher_id])).rowCount;
      if (billed && (Number(old.milestone_amount) !== amt || status !== 'done')) throw new Bad('This milestone is billed; cancel the invoice to change it', 409);
      await db.query(`update project_task set name = $2, owner_id = $3, status = $4, due_on = $5, est_hours = $6, is_milestone = $7, milestone_amount = $8 where id = $1`,
        [old.id, name, owner, status, isDate(b.due_on) ? b.due_on : null, nn(b.est_hours), ms, ms ? amt : null]);
    } else await db.query(`insert into project_task (project_id, name, owner_id, status, due_on, est_hours, is_milestone, milestone_amount, sort) values ($1,$2,$3,$4,$5,$6,$7,$8,(select coalesce(max(sort),0)+1 from project_task where project_id = $1))`,
      [p.id, name, owner, status, isDate(b.due_on) ? b.due_on : null, nn(b.est_hours), ms, ms ? amt : null]);
    return { ok: true };
  }));

  app.delete('/api/projects/:id/tasks/:task', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const p = await proj(c, req.params.id);
    const t = (await db.query(`select * from project_task where id = $1 and project_id = $2`, [req.params.task, p.id])).rows[0]; if (!t) throw new Bad('No such task', 404);
    if (t.billed_voucher_id && !(await db.query(`select 1 from voucher where id = $1 and status = 'cancelled'`, [t.billed_voucher_id])).rowCount) throw new Bad('This milestone is billed', 409);
    await db.query('delete from project_task where id = $1', [t.id]); return { ok: true };
  }));

  // ---------- timesheets ----------
  app.get('/api/timesheets', h(async (req) => {
    const c = companyOf(req); const from = isDate(req.query?.from) ? req.query.from : today(); const to = isDate(req.query?.to) ? req.query.to : from;
    const who = req.query?.user === 'all' ? null : req.user.id;
    return (await db.query(`select s.id, to_char(s.date,'YYYY-MM-DD') date, s.hours::float hours, s.note, s.billable, s.project_id, p.name project, s.task_id, t.name task, u.name person,
        not ${UNBILLED('s.billed_voucher_id')} billed
      from timesheet s join project p on p.id = s.project_id left join project_task t on t.id = s.task_id left join app_user u on u.id = s.user_id
      where s.company_id = $1 and s.date between $2 and $3 and ($4::uuid is null or s.user_id = $4) order by s.date, p.name`, [c, from, to, who])).rows;
  }));

  app.post('/api/timesheets', h(async (req) => {
    const c = companyOf(req); const b = req.body || {};
    if (req.user.role === 'viewer') throw new Bad('Your role can view but not change this', 403);
    if (!isDate(b.date)) throw new Bad('Give the date'); if (b.date > today()) throw new Bad('Time cannot be logged for a future date');
    const hours = r2(Number(b.hours)); if (!(hours > 0 && hours <= 24)) throw new Bad('Hours are from 0.25 to 24');
    const p = await proj(c, b.project_id); if (p.status === 'closed') throw new Bad(`${p.name} is closed`);
    const task = b.task_id ? (await db.query('select id from project_task where id = $1 and project_id = $2', [b.task_id, p.id])).rows[0]?.id : null;
    if (b.task_id && !task) throw new Bad('Choose a task of this project');
    const day = (await db.query(`select coalesce(sum(hours),0)::float h from timesheet where user_id = $1 and date = $2 and id::text is distinct from $3`, [req.user.id, b.date, b.id || null])).rows[0].h;
    if (day + hours > 24) throw new Bad(`That makes more than 24 hours on ${b.date.split('-').reverse().join('-')}`);
    await mustBeOpenWeek(db, c, req.user.id, b.date);   // TSH-02
    const rate = (await db.query('select cost_rate::float r from staff_rate where company_id = $1 and user_id = $2', [c, req.user.id])).rows[0]?.r || 0;
    if (b.id) {
      const old = (await db.query('select * from timesheet where id = $1 and company_id = $2', [b.id, c])).rows[0]; if (!old) throw new Bad('No such entry', 404);
      if (!old.project_id) throw new Bad('This time is not on a project: change it where it was logged (ticket or timesheet)', 409);
      if (old.user_id !== req.user.id && req.user.role !== 'owner') throw new Bad('Only the owner can change someone else\'s time', 403);
      if (old.billed_voucher_id && !(await db.query(`select 1 from voucher where id = $1 and status = 'cancelled'`, [old.billed_voucher_id])).rowCount) throw new Bad('This time is billed; cancel the invoice to change it', 409);
      await db.query('update timesheet set project_id = $2, task_id = $3, date = $4, hours = $5, note = $6, billable = $7 where id = $1', [old.id, p.id, task, b.date, hours, str(b.note, 300) || null, b.billable !== false]);
      return { id: old.id };
    }
    return (await db.query(`insert into timesheet (company_id, project_id, task_id, user_id, date, hours, note, billable, cost_rate) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [c, p.id, task, req.user.id, b.date, hours, str(b.note, 300) || null, b.billable !== false, rate])).rows[0];
  }));

  app.delete('/api/timesheets/:id', h(async (req) => {
    const c = companyOf(req); const old = (await db.query('select * from timesheet where id = $1 and company_id = $2', [req.params.id, c])).rows[0]; if (!old) throw new Bad('No such entry', 404);
    if (!old.project_id) throw new Bad('This time is not on a project: remove it where it was logged (ticket or timesheet)', 409);
    if (old.user_id !== req.user.id && req.user.role !== 'owner') throw new Bad('Only the owner can remove someone else\'s time', 403);
    if (old.billed_voucher_id && !(await db.query(`select 1 from voucher where id = $1 and status = 'cancelled'`, [old.billed_voucher_id])).rowCount) throw new Bad('This time is billed', 409);
    await mustBeOpenWeek(db, c, old.user_id, old.date.toLocaleDateString('en-CA'));
    await db.query('delete from timesheet where id = $1', [old.id]); return { ok: true };
  }));

  // ---------- billing ----------
  /** What would be billed up to a date: hours not yet billed, milestones done, retainer months. */
  const toBill = async (c: string, p: any, upto: string) => {
    const lines: any[] = []; const mark: { time: string[]; tasks: string[]; months: string[] } = { time: [], tasks: [], months: [] };
    if (p.billing === 'hourly') {
      const t = (await db.query(`select s.id, s.hours::float hours, coalesce(t.name, 'General') task from timesheet s left join project_task t on t.id = s.task_id
        where s.project_id = $1 and s.billable and s.date <= $2 and ${UNBILLED('s.billed_voucher_id')} order by t.name`, [p.id, upto])).rows;
      const by = new Map<string, number>(); for (const x of t) { by.set(x.task, r2((by.get(x.task) || 0) + x.hours)); mark.time.push(x.id); }
      for (const [task, hours] of by) lines.push({ item_id: p.item_id, qty: hours, rate: p.hourly_rate, description: `${p.name}: ${task}, ${hours} hours` });
    }
    if (p.billing === 'milestone') for (const m of (await db.query(`select id, name, milestone_amount::float amt from project_task where project_id = $1 and is_milestone and status = 'done' and milestone_amount > 0 and ${UNBILLED('billed_voucher_id')} order by sort`, [p.id])).rows) {
      lines.push({ item_id: p.item_id, qty: 1, rate: m.amt, description: `${p.name}: milestone ${m.name}` }); mark.tasks.push(m.id); }
    if (p.billing === 'retainer') {
      const done = new Set((await db.query(`select b.month from project_bill b join voucher v on v.id = b.voucher_id where b.project_id = $1 and v.status <> 'cancelled'`, [p.id])).rows.map((x: any) => x.month));
      const start = (p.starts_on || upto).slice(0, 7); const end = (p.ends_on && p.ends_on < upto ? p.ends_on : upto).slice(0, 7);
      for (let m = start; m <= end;) { if (!done.has(m)) { lines.push({ item_id: p.item_id, qty: 1, rate: p.retainer_amount, description: `${p.name}: retainer for ${MON[+m.slice(5) - 1]} ${m.slice(0, 4)}` }); mark.months.push(m); }
        const [y, mo] = m.split('-').map(Number); m = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; }
    }
    return { lines, mark };
  };

  app.get('/api/projects/:id/to-bill', h(async (req) => {
    const c = companyOf(req); const p = await proj(c, req.params.id); const upto = isDate(req.query?.upto) ? req.query.upto : today();
    const { lines } = await toBill(c, p, upto); return { upto, lines, total: r2(lines.reduce((a, l) => a + l.qty * l.rate, 0)) };
  }));

  app.post('/api/projects/:id/bill', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const p = await proj(c, req.params.id);
    const date = isDate(req.body?.date) ? req.body.date : today(); const upto = isDate(req.body?.upto) ? req.body.upto : date;
    if (p.billing === 'none') throw new Bad(`${p.name} is not billed`);
    const { lines, mark } = await toBill(c, p, upto); if (!lines.length) throw new Bad(`Nothing to bill on ${p.name} up to ${upto.split('-').reverse().join('-')}`);
    const inv = await inject(req, '/api/invoices', { kind: 'sales', date, party_id: p.customer_ledger_id, cost_centre_id: p.cost_centre_id, lines, narration: `${p.name}: ${p.billing === 'hourly' ? 'time' : p.billing === 'milestone' ? 'milestones' : 'retainer'} up to ${upto.split('-').reverse().join('-')}` });
    if (mark.time.length) await db.query('update timesheet set billed_voucher_id = $1 where id = any($2::uuid[])', [inv.id, mark.time]);
    if (mark.tasks.length) await db.query('update project_task set billed_voucher_id = $1 where id = any($2::uuid[])', [inv.id, mark.tasks]);
    for (const m of mark.months) await db.query('insert into project_bill (project_id, month, voucher_id) values ($1,$2,$3) on conflict (project_id, month) do update set voucher_id = excluded.voucher_id', [p.id, m, inv.id]);
    return { id: inv.id, number: inv.number, lines: lines.length, total: inv.total };
  }));
}
