// HDK-07 Support plans and billable ticket time (Helpdesk › Billing: HPL1 Support Plans, HTB1 Time Billing).
// Agents log time on a ticket into the shared timesheet table (ticket_id set, no project). A support plan gives a customer an
// allowance of hours (time logged on the plan's tickets) or tickets (raised) each month, quarter, year or for the term; use
// above it is billed at the plan's overage rate. Customers without a plan are billed their billable ticket hours at the
// helpdesk hourly rate. Bills are ordinary sales invoices made through the invoices API with the helpdesk service item.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str, todayIst } from '../routes/common.ts';
import { mustBeOpenWeek } from '../lib/timelock.ts';

const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const uuidOk = (v: any) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
const r2 = (n: number) => Math.round(n * 100) / 100;
const dmy = (d: string) => d.split('-').reverse().join('-');
export const PERIOD_MONTHS: Record<string, number> = { month: 1, quarter: 3, year: 12 };
const UNBILLED = (col: string) => `(${col} is null or exists (select 1 from voucher bv where bv.id = ${col} and bv.status = 'cancelled'))`;
const LIVE_BILL = `(b.voucher_id is null or not exists (select 1 from voucher bv where bv.id = b.voucher_id and bv.status = 'cancelled'))`;

/** yyyy-mm-dd plus n months (day kept, clipped to the month's end). */
export function addMonths(d: string, n: number) {
  const [y, m, day] = d.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), Math.min(day, last))).toISOString().slice(0, 10);
}
const dayBefore = (d: string) => new Date(Date.parse(d) - 86400000).toISOString().slice(0, 10);
/** The plan's periods that have started by `upto`: [{from, to}], the last one cut at the plan's end. */
export function periodsOf(p: { from_date: string; to_date: string; period: string }, upto: string) {
  if (p.period === 'term') return p.from_date <= upto ? [{ from: p.from_date, to: p.to_date }] : [];
  const out: { from: string; to: string }[] = []; const n = PERIOD_MONTHS[p.period] || 1;
  for (let i = 0; i < 600; i++) { const from = addMonths(p.from_date, i * n); if (from > upto || from > p.to_date) break;
    const end = dayBefore(addMonths(p.from_date, (i + 1) * n)); out.push({ from, to: end < p.to_date ? end : p.to_date }); }
  return out;
}
/** Use above the allowance in each period, less what was billed already: the quantities still to bill. */
export function overage(allowance: number, periods: { from: string; to: string; used: number; billed: number }[]) {
  return periods.map(p => { const over = r2(Math.max(0, p.used - allowance)); return { ...p, allowance, over, due: r2(Math.max(0, over - p.billed)) }; });
}

export function registerHelpdeskPlans(app: FastifyInstance, db: pg.Pool) {
  const ADMIN = ['owner', 'accountant'];
  const mustAgent = async (req: any) => { const c = companyOf(req); if (['owner', 'accountant', 'sales'].includes(req.user?.role)) return;
    if (!(await db.query(`select 1 from hd_team_member m join hd_team t on t.id = m.team_id where t.company_id = $1 and m.user_id = $2`, [c, req.user?.id])).rowCount) throw new Bad('Only helpdesk agents can do this', 403); };
  const mustAdmin = (req: any) => { if (!ADMIN.includes(req.user?.role)) throw new Bad('Only the owner or accountant can do this', 403); };

  // ---------- plans ----------
  const planRows = async (c: string, where = '', args: any[] = []) => (await db.query(`select p.*, to_char(p.from_date,'YYYY-MM-DD') from_date, to_char(p.to_date,'YYYY-MM-DD') to_date, p.quantity::float quantity,
      p.overage_rate::float overage_rate, l.name customer, s.name sla, k.number contract from hd_plan p join ledger l on l.id = p.customer_id left join hd_sla s on s.id = p.sla_id left join service_contract k on k.id = p.contract_id
      where p.company_id = $1 ${where} order by p.status, l.name, p.from_date desc`, [c, ...args])).rows;
  /** Each started period of a plan with use (hours logged on its tickets, or tickets raised) and quantity billed. */
  const usageOf = async (p: any, upto: string) => {
    const ps = periodsOf(p, upto); if (!ps.length) return [];
    const used = p.kind === 'hours'
      ? (await db.query(`select to_char(s.date,'YYYY-MM-DD') d, s.hours::float h from timesheet s join hd_ticket t on t.id = s.ticket_id where t.plan_id = $1 and s.billable and s.date between $2 and $3`, [p.id, ps[0].from, upto])).rows
      : (await db.query(`select to_char((created_at at time zone 'Asia/Kolkata')::date,'YYYY-MM-DD') d, 1 h from hd_ticket where plan_id = $1 and status <> 'merged' and (created_at at time zone 'Asia/Kolkata')::date between $2 and $3`, [p.id, ps[0].from, upto])).rows;
    const billed = (await db.query(`select to_char(b.period_from,'YYYY-MM-DD') d, sum(b.qty)::float q from hd_plan_bill b where b.plan_id = $1 and ${LIVE_BILL} group by 1`, [p.id])).rows;
    return overage(p.quantity, ps.map(x => ({ ...x, used: r2(used.filter((u: any) => u.d >= x.from && u.d <= x.to).reduce((s: number, u: any) => s + u.h, 0)), billed: billed.find((b: any) => b.d === x.from)?.q || 0 })));
  };
  const current = (us: any[], day: string) => us.find(u => u.from <= day && day <= u.to) || us[us.length - 1] || null;
  /** The customer's live plan on a day (newest first), for new tickets. */
  (app as any).hdPlanFor = async (c: string, customerId: string, day = todayIst()) =>
    (await db.query(`select id, name, sla_id, kind, quantity::float quantity from hd_plan where company_id = $1 and customer_id = $2 and status = 'active' and $3::date between from_date and to_date order by from_date desc limit 1`, [c, customerId, day])).rows[0] || null;

  app.get('/api/hd/plans', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const day = todayIst();
    const rows = await planRows(c, uuidOk(q.customer_id) ? 'and p.customer_id = $2' : '', uuidOk(q.customer_id) ? [q.customer_id] : []);
    const out = []; for (const p of rows) { const cur = current(await usageOf(p, day), day); out.push({ ...p, now: cur }); } return out; }));
  app.get('/api/hd/plans/:id', h(async (req) => { const c = companyOf(req); if (!uuidOk(req.params.id)) throw new Bad('No such plan', 404);
    const p = (await planRows(c, 'and p.id = $2', [req.params.id]))[0]; if (!p) throw new Bad('No such plan', 404);
    const bills = (await db.query(`select b.id, to_char(b.period_from,'YYYY-MM-DD') period_from, b.qty::float qty, b.amount::float amount, v.number invoice, v.status from hd_plan_bill b left join voucher v on v.id = b.voucher_id where b.plan_id = $1 order by b.created_at`, [p.id])).rows;
    const tickets = (await db.query(`select id, number, subject, status, to_char(created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') opened, (select coalesce(sum(hours),0)::float from timesheet s where s.ticket_id = t.id and s.billable) hours from hd_ticket t where plan_id = $1 order by created_at desc limit 200`, [p.id])).rows;
    return { ...p, periods: await usageOf(p, todayIst()), bills, tickets }; }));
  const savePlan = async (req: any, id: string | null) => { mustAdmin(req); const c = companyOf(req); const b: any = req.body || {};
    const name = str(b.name, 80); if (!name) throw new Bad('Name the plan');
    const cust = (await db.query(`select id from ledger where id = $1 and company_id = $2`, [uuidOk(b.customer_id) ? b.customer_id : null, c])).rows[0]; if (!cust) throw new Bad('Choose the customer');
    const kind = b.kind === 'tickets' ? 'tickets' : 'hours'; const period = ['month', 'quarter', 'year', 'term'].includes(b.period) ? b.period : 'month';
    const qty = Number(b.quantity); if (!(qty >= 0 && qty <= 100000)) throw new Bad(`Give the ${kind} allowed each period`);
    if (!isDate(b.from_date) || !isDate(b.to_date)) throw new Bad('Give the from and to dates'); if (b.to_date < b.from_date) throw new Bad('The plan ends before it starts');
    const rate = Number(b.overage_rate || 0); if (!(rate >= 0)) throw new Bad('The rate above the allowance cannot be negative');
    const sla = b.sla_id ? (await db.query(`select id from hd_sla where id = $1 and company_id = $2`, [uuidOk(b.sla_id) ? b.sla_id : null, c])).rows[0] : null; if (b.sla_id && !sla) throw new Bad('No such SLA');
    const k = b.contract_id ? (await db.query(`select id, customer_id from service_contract where id = $1 and company_id = $2`, [uuidOk(b.contract_id) ? b.contract_id : null, c])).rows[0] : null;
    if (b.contract_id && !k) throw new Bad('No such AMC'); if (k && k.customer_id !== cust.id) throw new Bad('That AMC is for another customer');
    const status = b.status === 'ended' ? 'ended' : 'active';
    if (status === 'active') { const clash = (await db.query(`select name from hd_plan where company_id = $1 and customer_id = $2 and status = 'active' and id::text is distinct from $3 and from_date <= $5 and to_date >= $4`, [c, cust.id, id, b.from_date, b.to_date])).rows[0];
      if (clash) throw new Bad(`The customer already has the plan "${clash.name}" in those dates`, 409); }
    const vals = [name, cust.id, kind, qty, period, b.from_date, b.to_date, sla?.id ?? null, k?.id ?? null, rate, status, str(b.note, 500) || null];
    if (id) { const old = (await db.query(`select * from hd_plan where id = $1 and company_id = $2`, [id, c])).rows[0]; if (!old) throw new Bad('No such plan', 404);
      if ((old.kind !== kind || old.period !== period || old.customer_id !== cust.id) && (await db.query(`select 1 from hd_plan_bill b where plan_id = $1 and ${LIVE_BILL}`, [id])).rowCount) throw new Bad('The plan has bills: its customer, kind and period cannot change. End it and start a new one.', 409);
      await db.query(`update hd_plan set name=$3, customer_id=$4, kind=$5, quantity=$6, period=$7, from_date=$8, to_date=$9, sla_id=$10, contract_id=$11, overage_rate=$12, status=$13, note=$14 where id=$1 and company_id=$2`, [id, c, ...vals]);
      await audit(db, req, 'hd_plan', id, 'update', null, { name, quantity: qty, status }); return { id }; }
    const nid = (await db.query(`insert into hd_plan (company_id, name, customer_id, kind, quantity, period, from_date, to_date, sla_id, contract_id, overage_rate, status, note, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`, [c, ...vals, req.user.id])).rows[0].id;
    // open tickets of the customer in the plan's dates join it
    await db.query(`update hd_ticket set plan_id = $1 where company_id = $2 and customer_id = $3 and plan_id is null and status in ('new','open','pending','on_hold') and (created_at at time zone 'Asia/Kolkata')::date between $4 and $5`, [nid, c, cust.id, b.from_date, b.to_date]);
    await audit(db, req, 'hd_plan', nid, 'insert', null, { name, quantity: qty }); return { id: nid }; };
  app.post('/api/hd/plans', h(async (req) => savePlan(req, null)));
  app.put('/api/hd/plans/:id', h(async (req) => savePlan(req, uuidOk(req.params.id) ? req.params.id : '00000000-0000-0000-0000-000000000000')));

  // ---------- time on tickets ----------
  const ticketOf = async (c: string, id: string) => { const t = uuidOk(id) ? (await db.query(`select t.*, p.name plan, p.kind plan_kind from hd_ticket t left join hd_plan p on p.id = t.plan_id where t.id = $1 and t.company_id = $2`, [id, c])).rows[0] : null; if (!t) throw new Bad('No such ticket', 404); return t; };
  app.get('/api/hd/tickets/:id/time', h(async (req) => { const c = companyOf(req); const t = await ticketOf(c, req.params.id);
    const entries = (await db.query(`select s.id, to_char(s.date,'YYYY-MM-DD') date, s.hours::float hours, s.note, s.billable, s.user_id, u.name person, v.number invoice, ${UNBILLED('s.billed_voucher_id')} open
      from timesheet s left join app_user u on u.id = s.user_id left join voucher v on v.id = s.billed_voucher_id where s.ticket_id = $1 order by s.date desc, s.created_at desc`, [t.id])).rows;
    let plan: any = null; if (t.plan_id) { const p = (await planRows(c, 'and p.id = $2', [t.plan_id]))[0]; const day = todayIst(); plan = p && { id: p.id, name: p.name, kind: p.kind, period: p.period, now: current(await usageOf(p, day), day) }; }
    return { entries, total: r2(entries.reduce((s: number, e: any) => s + e.hours, 0)), billable: r2(entries.filter((e: any) => e.billable).reduce((s: number, e: any) => s + e.hours, 0)), plan }; }));
  app.post('/api/hd/tickets/:id/time', h(async (req) => { await mustAgent(req); const c = companyOf(req); const t = await ticketOf(c, req.params.id); const b: any = req.body || {};
    if (t.status === 'merged') throw new Bad('Log time on the ticket it was merged into', 409);
    const date = isDate(b.date) ? b.date : todayIst(); if (date > todayIst()) throw new Bad('Time cannot be logged for a future date');
    const hours = r2(Number(b.hours)); if (!(hours >= 0.05 && hours <= 24)) throw new Bad('Hours are from 0.05 (3 minutes) to 24');
    await mustBeOpenWeek(db, c, req.user.id, date);
    const day = (await db.query(`select coalesce(sum(hours),0)::float h from timesheet where user_id = $1 and date = $2`, [req.user.id, date])).rows[0].h;
    if (day + hours > 24) throw new Bad(`That makes more than 24 hours on ${dmy(date)}`);
    const rate = (await db.query('select cost_rate::float r from staff_rate where company_id = $1 and user_id = $2', [c, req.user.id]).catch(() => ({ rows: [] as any[] }))).rows[0]?.r || 0;
    const id = (await db.query(`insert into timesheet (company_id, ticket_id, user_id, date, hours, note, billable, cost_rate) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`, [c, t.id, req.user.id, date, hours, str(b.note, 300) || null, b.billable !== false, rate])).rows[0].id;
    await db.query(`update hd_ticket set updated_at = now() where id = $1`, [t.id]); return { id }; }));
  app.delete('/api/hd/time/:id', h(async (req) => { await mustAgent(req); const c = companyOf(req);
    const old = uuidOk(req.params.id) ? (await db.query(`select s.*, ${UNBILLED('s.billed_voucher_id')} open from timesheet s where s.id = $1 and s.company_id = $2 and s.ticket_id is not null`, [req.params.id, c])).rows[0] : null; if (!old) throw new Bad('No such entry', 404);
    if (old.user_id !== req.user.id && !ADMIN.includes(req.user.role)) throw new Bad('Only the owner or accountant can remove someone else\'s time', 403);
    if (!old.open) throw new Bad('This time is billed: cancel the invoice to change it', 409);
    await mustBeOpenWeek(db, c, old.user_id, old.date.toLocaleDateString('en-CA'));
    await db.query(`delete from timesheet where id = $1`, [old.id]); return { ok: true }; }));

  // ---------- billing ----------
  const settingsOf = async (c: string) => { await db.query(`insert into hd_setting (company_id) values ($1) on conflict do nothing`, [c]);
    return (await db.query(`select s.hour_rate::float hour_rate, s.bill_item_id, i.name bill_item from hd_setting s left join item i on i.id = s.bill_item_id where s.company_id = $1`, [c])).rows[0]; };
  /** What is still to bill up to a date, customer by customer: plan use above the allowance, and time on tickets with no plan. */
  const due = async (c: string, upto: string, customer?: string) => {
    const s = await settingsOf(c); const by = new Map<string, any>();
    const add = (id: string, name: string) => { if (!by.has(id)) by.set(id, { customer_id: id, customer: name, lines: [] as any[], time: [] as string[], plan_bills: [] as any[], total: 0 }); return by.get(id); };
    for (const p of await planRows(c, customer ? 'and p.customer_id = $2' : '', customer ? [customer] : [])) {
      for (const u of await usageOf(p, upto)) if (u.due > 0 && p.overage_rate > 0) { const x = add(p.customer_id, p.customer); const amount = r2(u.due * p.overage_rate);
        x.lines.push({ kind: 'plan', description: `${p.name}: ${u.due} ${p.kind === 'hours' ? 'hours' : 'tickets'} above the ${u.allowance} allowed, ${dmy(u.from)} to ${dmy(u.to)}`, qty: u.due, rate: p.overage_rate, amount });
        x.plan_bills.push({ plan_id: p.id, period_from: u.from, qty: u.due, amount }); }
    }
    const tm = (await db.query(`select t.customer_id, l.name customer, t.id ticket_id, t.number, t.subject, array_agg(s.id) ids, sum(s.hours)::float hours from timesheet s join hd_ticket t on t.id = s.ticket_id join ledger l on l.id = t.customer_id
        where s.company_id = $1 and t.plan_id is null and s.billable and s.date <= $2 and ${UNBILLED('s.billed_voucher_id')} ${customer ? 'and t.customer_id = $3' : ''} group by 1,2,3,4,5 order by l.name, t.number`, customer ? [c, upto, customer] : [c, upto])).rows;
    for (const r of tm) { const x = add(r.customer_id, r.customer); const amount = r2(r.hours * s.hour_rate);
      x.lines.push({ kind: 'time', description: `${r.number} ${r.subject}: support time`, qty: r2(r.hours), rate: s.hour_rate, amount, ticket_id: r.ticket_id }); x.time.push(...r.ids); }
    const out = [...by.values()].map(x => ({ ...x, total: r2(x.lines.reduce((t: number, l: any) => t + l.amount, 0)) }));
    return { setting: s, customers: out };
  };
  app.get('/api/hd/billing', h(async (req) => { const c = companyOf(req); const upto = isDate(req.query?.upto) ? req.query.upto : todayIst(); const d = await due(c, upto);
    const unpriced = (await db.query(`select count(*)::int n from timesheet s join hd_ticket t on t.id = s.ticket_id where s.company_id = $1 and t.plan_id is null and t.customer_id is null and s.billable and ${UNBILLED('s.billed_voucher_id')}`, [c])).rows[0].n;
    return { upto, ...d, customers: d.customers.map(({ time, plan_bills, ...x }) => ({ ...x, entries: time.length })), no_customer_entries: unpriced }; }));
  app.put('/api/hd/billing/settings', h(async (req) => { mustAdmin(req); const c = companyOf(req); const b: any = req.body || {}; await settingsOf(c);
    const rate = Number(b.hour_rate || 0); if (!(rate >= 0 && rate < 1e7)) throw new Bad('Give the hourly rate');
    const item = b.bill_item_id ? (await db.query(`select id from item where id = $1 and company_id = $2`, [uuidOk(b.bill_item_id) ? b.bill_item_id : null, c])).rows[0] : null; if (b.bill_item_id && !item) throw new Bad('No such item');
    await db.query(`update hd_setting set hour_rate = $2, bill_item_id = $3, updated_at = now() where company_id = $1`, [c, rate, item?.id ?? null]);
    await audit(db, req, 'hd_setting', c, 'update', null, { hour_rate: rate }); return { ok: true }; }));
  app.post('/api/hd/billing/invoice', h(async (req) => { mustAdmin(req); const c = companyOf(req); const b: any = req.body || {};
    if (!uuidOk(b.customer_id)) throw new Bad('Choose the customer'); const upto = isDate(b.upto) ? b.upto : todayIst(); const date = isDate(b.date) ? b.date : todayIst();
    const d = await due(c, upto, b.customer_id); const x = d.customers[0]; if (!x || !x.lines.length) throw new Bad(`Nothing to bill up to ${dmy(upto)}`);
    if (!d.setting.bill_item_id) throw new Bad('Choose the service item for helpdesk bills first (Time Billing › Billing Settings)');
    if (x.total <= 0) throw new Bad('Nothing has a rate: set the hourly rate or the plan\'s rate above the allowance');
    const r = await app.inject({ method: 'POST', url: '/api/invoices', headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' },
      payload: { kind: 'sales', date, party_id: x.customer_id, narration: `Helpdesk support up to ${dmy(upto)}`, lines: x.lines.filter((l: any) => l.amount > 0).map((l: any) => ({ item_id: d.setting.bill_item_id, qty: l.qty, rate: l.rate, description: l.description })) } });
    const inv = r.body ? JSON.parse(r.body) : null; if (r.statusCode !== 200) throw new Bad(inv?.error || `The invoice could not be made (${r.statusCode})`, r.statusCode);
    for (const pb of x.plan_bills) await db.query(`insert into hd_plan_bill (plan_id, period_from, qty, amount, voucher_id) values ($1,$2,$3,$4,$5)`, [pb.plan_id, pb.period_from, pb.qty, pb.amount, inv.id]);
    if (x.time.length) await db.query(`update timesheet set billed_voucher_id = $1 where id = any($2::uuid[])`, [inv.id, x.time]);
    await audit(db, req, 'hd_setting', c, 'update', null, { billed: x.customer, invoice: inv.number, total: x.total }); return { id: inv.id, number: inv.number, total: inv.total ?? x.total }; }));
}
