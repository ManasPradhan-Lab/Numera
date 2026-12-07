// CRM-04..07 Full CRM on top of leads and pipeline (crm.ts):
// CRM-04 customer 360: accounts list with health (active, slowing, dormant), contacts, account notes, one page per customer
//        with sales by month, top items, dues, open quotes and orders, leads, tasks and history.
// CRM-05 tasks and calendar: calls, visits, meetings and to-dos for a person, on a lead or a customer; done with an outcome
//        that goes into the lead's or the customer's history, and a next task.
// CRM-06 campaigns: channel, dates, budget and cost; a public enquiry form per campaign; bulk lead import; ROI.
// CRM-07 forecast and targets: expected close and probability on leads (stage default), weighted forecast by month and
//        salesman, monthly salesman targets against invoiced sales, win/loss by salesman.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from './common.ts';
import { pendingBills } from './vouchers.ts';
import { settleWon } from './crm.ts';

export const CRM_OPEN = ['/api/portal/enquiry/:token'];
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const isMonth = (v: any): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const r2 = (n: number) => Math.round(n * 100) / 100;
const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const addMonths = (m: string, n: number) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
const monthEnd = (m: string) => addDays(addMonths(m, 1) + '-01', -1);
const fyStart = (d: string) => { const y = +d.slice(0, 4), m = +d.slice(5, 7); return `${m >= 4 ? y : y - 1}-04-01`; };
const ymd = (v: any): string | null => v == null ? null : typeof v === 'string' ? v.slice(0, 10) : `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
const digits = (p: any) => String(p ?? '').replace(/\D/g, '').slice(-10);
export const STAGE_PCT: Record<string, number> = { new: 10, contacted: 20, qualified: 40, quoted: 60, won: 100, lost: 0 };
const KINDS = ['call', 'visit', 'email', 'whatsapp', 'meeting', 'todo'];
const CHANNELS = ['email', 'whatsapp', 'sms', 'exhibition', 'website', 'marketplace', 'ads', 'referral', 'other'];

/** Account health from days since the last invoice. */
export function health(daysSince: number | null) { return daysSince == null ? 'never' : daysSince <= 60 ? 'active' : daysSince <= 120 ? 'slowing' : 'dormant'; }
/** Weighted value of an open lead: its own probability, else the stage's. */
export function weighted(value: number | null, stage: string, probability: number | null) { return r2((value ?? 0) * (probability ?? STAGE_PCT[stage] ?? 0) / 100); }
/** Campaign return: leads, conversions, cost per lead and per win, ROI on won value. */
export function campaignRoi(cost: number, leads: number, won: number, wonValue: number) {
  return { cost_per_lead: leads ? r2(cost / leads) : null, cost_per_win: won ? r2(cost / won) : null, conversion: leads ? Math.round(won / leads * 1000) / 10 : null, roi_pct: cost > 0 ? Math.round((wonValue - cost) / cost * 1000) / 10 : null };
}

export function registerCrmMore(app: FastifyInstance, db: pg.Pool) {
  const ledgerOf = async (c: string, id: string) => { const l = (await db.query(`select l.id, l.name, l.gstin, l.state_code, l.contact, l.credit_limit::float credit_limit, l.credit_days, l.salesman_id, s.name salesman, g.code grp, l.party_type
      from ledger l join account_group g on g.id = l.group_id left join salesman s on s.id = l.salesman_id where l.id = $1 and l.company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!l) throw new Bad('No customer like that', 404); return l; };
  const leadOf = async (c: string, id: string) => { const l = (await db.query(`select id, name, firm, stage, ledger_id from lead where id = $1 and company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!l) throw new Bad('No lead like that', 404); return l; };
  const SALES = `vt.base_type in ('sales','creditnote') and v.status = 'posted' and not v.is_optional`;
  const SIGN = `case when vt.base_type = 'sales' then 1 else -1 end`;

  // ---------- CRM-04 customer 360 ----------
  app.get('/api/crm/accounts', h(async (req) => { const c = companyOf(req); const on = todayIst(); const fy = fyStart(on); const q = str(req.query?.q, 60);
    const rows = (await db.query(`select l.id, l.name, l.gstin, l.contact->>'city' city, s.name salesman, l.salesman_id,
        coalesce((select sum(${SIGN} * vi.taxable) from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_item vi on vi.voucher_id = v.id where v.party_ledger_id = l.id and ${SALES} and v.date between $2 and $3), 0)::float sales_fy,
        (select to_char(max(v.date),'YYYY-MM-DD') from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.party_ledger_id = l.id and vt.base_type = 'sales' and v.status = 'posted') last_invoice,
        (l.opening_balance + coalesce((select sum(dr - cr) from book_line b where b.ledger_id = l.id), 0))::float balance,
        (select count(*)::int from crm_contact x where x.ledger_id = l.id) contacts, (select count(*)::int from crm_task t where t.ledger_id = l.id and t.status = 'open') tasks,
        (select count(*)::int from trade_doc d where d.party_ledger_id = l.id and d.kind in ('quotation','sales_order') and d.status = 'open') open_docs
      from ledger l join account_group g on g.id = l.group_id left join salesman s on s.id = l.salesman_id
      where l.company_id = $1 and (g.code = 'sd' or l.party_type in ('customer','both')) and coalesce(l.is_active, true) and ($4 = '' or l.name ilike '%'||$4||'%' or coalesce(l.gstin,'') ilike '%'||$4||'%')
      order by l.name limit 1000`, [c, fy, on, q])).rows;
    return rows.map((r: any) => { const d = r.last_invoice ? Math.round((Date.parse(on) - Date.parse(r.last_invoice)) / 864e5) : null; return { ...r, sales_fy: r2(r.sales_fy), balance: r2(r.balance), days_since: d, health: health(d) }; }); }));
  app.get('/api/crm/accounts/:id', h(async (req) => { const c = companyOf(req); const l = await ledgerOf(c, req.params.id); const on = todayIst(); const from = addMonths(on.slice(0, 7), -11) + '-01';
    const months = (await db.query(`select to_char(v.date,'YYYY-MM') m, sum(${SIGN} * vi.taxable)::float v from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_item vi on vi.voucher_id = v.id
      where v.party_ledger_id = $1 and ${SALES} and v.date between $2 and $3 group by 1`, [l.id, from, on])).rows;
    const bym = Object.fromEntries(months.map((r: any) => [r.m, r2(r.v)]));
    const items = (await db.query(`select i.name, sum(${SIGN} * vi.qty)::float qty, sum(${SIGN} * vi.taxable)::float value from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_item vi on vi.voucher_id = v.id join item i on i.id = vi.item_id
      where v.party_ledger_id = $1 and ${SALES} and v.date between $2 and $3 group by i.name order by 3 desc limit 8`, [l.id, from, on])).rows.map((r: any) => ({ ...r, value: r2(r.value) }));
    const invoices = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, (v.doc->'totals'->>'total')::float total from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.party_ledger_id = $1 and vt.base_type = 'sales' and v.status = 'posted' order by v.date desc, v.number desc limit 8`, [l.id])).rows;
    const docs = (await db.query(`select id, kind, number, to_char(date,'YYYY-MM-DD') date, (doc->'totals'->>'taxable')::float value from trade_doc where party_ledger_id = $1 and kind in ('quotation','sales_order') and status = 'open' order by date desc limit 10`, [l.id])).rows;
    const bal = (await db.query(`select (l.opening_balance + coalesce((select sum(dr - cr) from book_line b where b.ledger_id = l.id), 0))::float v from ledger l where l.id = $1`, [l.id])).rows[0].v;
    const bills = (await pendingBills(db, l.id).catch(() => [] as any[])).filter((b: any) => b.pending > 0.004);
    const overdue = r2(bills.filter((b: any) => { const due = ymd(b.due_date) || (l.credit_days != null ? addDays(ymd(b.bill_date)!, l.credit_days) : null); return due && due < on; }).reduce((a: number, b: any) => a + b.pending, 0));
    const contacts = (await db.query(`select id, name, designation, phone, email, to_char(birthday,'YYYY-MM-DD') birthday, is_primary, note from crm_contact where ledger_id = $1 order by is_primary desc, name`, [l.id])).rows;
    const leads = (await db.query(`select id, name, stage, value::float value, to_char(created_at,'YYYY-MM-DD') created, to_char(closed_on,'YYYY-MM-DD') closed_on from lead where ledger_id = $1 order by created_at desc`, [l.id])).rows;
    const tasks = (await db.query(`select t.id, t.title, t.kind, to_char(t.due_on,'YYYY-MM-DD') due_on, t.priority, u.name assigned from crm_task t left join app_user u on u.id = t.assigned_to where t.ledger_id = $1 and t.status = 'open' order by t.due_on`, [l.id])).rows;
    const history = (await db.query(`select * from (select n.at, n.kind, n.text, u.name by_name, null lead from crm_note n left join app_user u on u.id = n.user_id where n.ledger_id = $1
        union all select a.at, a.kind, a.text, u.name, ld.name from lead_activity a join lead ld on ld.id = a.lead_id left join app_user u on u.id = a.user_id where ld.ledger_id = $1) x order by at desc limit 50`, [l.id])).rows;
    const last = invoices[0]?.date ?? null; const days = last ? Math.round((Date.parse(on) - Date.parse(last)) / 864e5) : null;
    const series = Array.from({ length: 12 }, (_, k) => { const m = addMonths(from.slice(0, 7), k); return { month: m, value: bym[m] ?? 0 }; });
    return { ...l, contact: l.contact ?? {}, months: series, total_12m: r2(series.reduce((a, s) => a + s.value, 0)), items, invoices, docs, balance: r2(bal), open_bills: bills.length, overdue, contacts, leads, tasks, history, last_invoice: last, days_since: days, health: health(days) }; }));
  const cleanC = async (c: string, b: any) => { const name = str(b.name, 80); if (!name) throw new Bad('Give the person\'s name');
    const phone = str(b.phone, 20) || null; if (phone && !/^[0-9+ -]{8,20}$/.test(phone)) throw new Bad('Phone number is not valid');
    const email = str(b.email, 120) || null; if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Bad('E-mail is not valid');
    let ledger = b.ledger_id || null, lead = b.lead_id || null; if (ledger) ledger = (await ledgerOf(c, ledger)).id; if (lead) lead = (await leadOf(c, lead)).id; if (!ledger && !lead) throw new Bad('Choose the customer or lead');
    return { name, designation: str(b.designation, 60) || null, phone, email, birthday: isDate(b.birthday) ? b.birthday : null, is_primary: !!b.is_primary, note: str(b.note, 300) || null, ledger, lead }; };
  app.post('/api/crm/contacts', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const v = await cleanC(c, req.body || {});
    if (v.is_primary) await db.query(`update crm_contact set is_primary = false where company_id = $1 and (ledger_id = $2 or lead_id = $3)`, [c, v.ledger, v.lead]);
    const r = (await db.query(`insert into crm_contact (company_id, ledger_id, lead_id, name, designation, phone, email, birthday, is_primary, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`, [c, v.ledger, v.lead, v.name, v.designation, v.phone, v.email, v.birthday, v.is_primary, v.note])).rows[0];
    await audit(db, req, 'crm_contact', r.id, 'insert', null, v); return { id: r.id }; }));
  app.put('/api/crm/contacts/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const old = (await db.query(`select * from crm_contact where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!old) throw new Bad('No contact like that', 404);
    const v = await cleanC(c, { ...old, ...(req.body || {}) });
    if (v.is_primary) await db.query(`update crm_contact set is_primary = false where company_id = $1 and id <> $2 and (ledger_id = $3 or lead_id = $4)`, [c, old.id, v.ledger, v.lead]);
    await db.query(`update crm_contact set name=$2, designation=$3, phone=$4, email=$5, birthday=$6, is_primary=$7, note=$8 where id = $1`, [old.id, v.name, v.designation, v.phone, v.email, v.birthday, v.is_primary, v.note]);
    await audit(db, req, 'crm_contact', old.id, 'update', old, v); return { ok: true }; }));
  app.delete('/api/crm/contacts/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const old = (await db.query(`delete from crm_contact where id = $1 and company_id = $2 returning *`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!old) throw new Bad('No contact like that', 404); await audit(db, req, 'crm_contact', old.id, 'delete', old, null); return { ok: true }; }));
  app.post('/api/crm/accounts/:id/note', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const l = await ledgerOf(c, req.params.id); const b: any = req.body || {};
    const text = str(b.text, 1000); if (!text) throw new Bad('Write what was discussed'); const kind = ['call', 'visit', 'email', 'whatsapp', 'meeting', 'note'].includes(b.kind) ? b.kind : 'note';
    const r = (await db.query(`insert into crm_note (company_id, ledger_id, kind, text, user_id) values ($1,$2,$3,$4,$5) returning id`, [c, l.id, kind, text, req.user?.id ?? null])).rows[0];
    return { id: r.id }; }));
  app.get('/api/crm/birthdays', h(async (req) => { const c = companyOf(req); const on = todayIst();
    return (await db.query(`select x.name, x.designation, x.phone, coalesce(l.name, ld.firm, ld.name) account, to_char(x.birthday,'DD-MM') as day,
        ((make_date(extract(year from $2::date)::int, extract(month from x.birthday)::int, least(extract(day from x.birthday)::int, 28)) - $2::date + 366) % 366) days_to
      from crm_contact x left join ledger l on l.id = x.ledger_id left join lead ld on ld.id = x.lead_id where x.company_id = $1 and x.birthday is not null order by days_to limit 20`, [c, on])).rows.filter((r: any) => r.days_to <= 14); }));

  // ---------- CRM-05 tasks and calendar ----------
  app.get('/api/crm/people', h(async (req) => (await db.query(`select u.id, u.name from user_company uc join app_user u on u.id = uc.user_id where uc.company_id = $1 order by u.name`, [companyOf(req)])).rows));
  const tasks = async (c: string, o: { id?: string; user?: string; from?: string; to?: string; status?: string }) => (await db.query(`select t.id, t.title, t.kind, to_char(t.due_on,'YYYY-MM-DD') due_on, to_char(t.due_time,'HH24:MI') due_time, t.priority, t.status, t.outcome,
      t.lead_id, ld.name lead, ld.firm lead_firm, ld.phone lead_phone, t.ledger_id, l.name customer, l.contact->>'phone' customer_phone, t.assigned_to, u.name assigned, cu.name created_by, to_char(t.done_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') done_at
    from crm_task t left join lead ld on ld.id = t.lead_id left join ledger l on l.id = t.ledger_id left join app_user u on u.id = t.assigned_to left join app_user cu on cu.id = t.created_by
    where t.company_id = $1 ${o.id ? 'and t.id = $2' : `and ($2::uuid is null or t.assigned_to = $2) and ($3::date is null or t.due_on >= $3) and ($4::date is null or t.due_on <= $4) and ($5::text is null or t.status = $5)`}
    order by t.status = 'open' desc, t.due_on, t.due_time nulls last, t.priority = 'high' desc limit 500`, o.id ? [c, o.id] : [c, o.user ?? null, o.from ?? null, o.to ?? null, o.status ?? null])).rows;
  const cleanTask = async (c: string, b: any) => { const title = str(b.title, 160); if (!title) throw new Bad('Say what is to be done'); if (!isDate(b.due_on)) throw new Bad('Give the date');
    const time = b.due_time ? String(b.due_time).slice(0, 5) : null; if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Bad('Time looks like 14:30');
    const lead = b.lead_id ? (await leadOf(c, b.lead_id)).id : null; const ledger = b.ledger_id ? (await ledgerOf(c, b.ledger_id)).id : null;
    const who = b.assigned_to || null; if (who && !(await db.query(`select 1 from user_company where user_id = $1 and company_id = $2`, [who, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('Choose a person of this company');
    return { title, kind: KINDS.includes(b.kind) ? b.kind : 'call', due_on: b.due_on, time, priority: ['low', 'normal', 'high'].includes(b.priority) ? b.priority : 'normal', lead, ledger, who }; };
  app.get('/api/crm/tasks', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    return tasks(c, { user: q.scope === 'all' ? undefined : q.user_id || req.user?.id, from: isDate(q.from) ? q.from : undefined, to: isDate(q.to) ? q.to : undefined, status: ['open', 'done', 'cancelled'].includes(q.status) ? q.status : undefined }); }));
  app.get('/api/crm/agenda', h(async (req) => { const c = companyOf(req); const on = todayIst(); const mine = req.query?.scope === 'all' ? null : req.user?.id ?? null;
    const n = (await db.query(`select count(*) filter (where due_on < $3)::int overdue, count(*) filter (where due_on = $3)::int today, count(*) filter (where due_on > $3 and due_on <= $4)::int week
      from crm_task where company_id = $1 and status = 'open' and ($2::uuid is null or assigned_to = $2)`, [c, mine, on, addDays(on, 7)])).rows[0];
    const leadsDue = (await db.query(`select count(*)::int n from lead where company_id = $1 and stage not in ('won','lost') and next_follow_up <= $2`, [c, on])).rows[0].n; return { ...n, lead_follow_ups: leadsDue }; }));
  app.post('/api/crm/tasks', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const v = await cleanTask(c, { assigned_to: req.user?.id, ...(req.body || {}) });
    const r = (await db.query(`insert into crm_task (company_id, title, kind, due_on, due_time, priority, lead_id, ledger_id, assigned_to, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`, [c, v.title, v.kind, v.due_on, v.time, v.priority, v.lead, v.ledger, v.who, req.user?.id ?? null])).rows[0];
    if (v.lead) await db.query(`update lead set next_follow_up = least(coalesce(next_follow_up, $2::date), $2::date), updated_at = now() where id = $1 and stage not in ('won','lost')`, [v.lead, v.due_on]);
    await audit(db, req, 'crm_task', r.id, 'insert', null, { title: v.title, due_on: v.due_on }); return { id: r.id }; }));
  const taskOf = async (c: string, id: string) => { const t = (await tasks(c, { id }).catch(() => []))[0]; if (!t) throw new Bad('No task like that', 404); return t; };
  app.put('/api/crm/tasks/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const t = await taskOf(c, req.params.id); if (t.status !== 'open') throw new Bad('Only an open task can be changed', 409);
    const v = await cleanTask(c, { ...t, assigned_to: t.assigned_to, ...(req.body || {}) });
    await db.query(`update crm_task set title=$2, kind=$3, due_on=$4, due_time=$5, priority=$6, lead_id=$7, ledger_id=$8, assigned_to=$9 where id = $1`, [t.id, v.title, v.kind, v.due_on, v.time, v.priority, v.lead, v.ledger, v.who]);
    await audit(db, req, 'crm_task', t.id, 'update', { due_on: t.due_on, assigned: t.assigned }, { due_on: v.due_on }); return { ok: true }; }));
  app.post('/api/crm/tasks/:id/:act', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const t = await taskOf(c, req.params.id); const b: any = req.body || {};
    if (t.status !== 'open') throw new Bad(`This task is already ${t.status}`, 409);
    if (req.params.act === 'cancel') { await db.query(`update crm_task set status = 'cancelled', outcome = $2, done_at = now() where id = $1`, [t.id, str(b.outcome, 300) || null]); await audit(db, req, 'crm_task', t.id, 'update', { status: 'open' }, { status: 'cancelled' }); return { ok: true }; }
    if (req.params.act !== 'done') throw new Bad('Unknown action', 404);
    const outcome = str(b.outcome, 1000); if (!outcome) throw new Bad('Write what happened');
    const next = b.next && str(b.next.title, 160) ? await cleanTask(c, { kind: t.kind, assigned_to: t.assigned_to, lead_id: t.lead_id, ledger_id: t.ledger_id, ...b.next }) : null;
    const cl = await db.connect();
    try { await cl.query('begin');
      await cl.query(`update crm_task set status = 'done', outcome = $2, done_at = now() where id = $1`, [t.id, outcome]);
      const text = `${t.title}: ${outcome}`; const kind = t.kind === 'todo' ? 'note' : t.kind;
      if (t.lead_id) { await cl.query(`insert into lead_activity (lead_id, kind, text, user_id) values ($1,$2,$3,$4)`, [t.lead_id, kind, text, req.user?.id ?? null]);
        await cl.query(`update lead set stage = case when stage = 'new' and $2 <> 'note' then 'contacted' else stage end, next_follow_up = coalesce($3::date, (select min(due_on) from crm_task o where o.lead_id = $1 and o.status = 'open' and o.id <> $4)), updated_at = now() where id = $1 and stage not in ('won','lost')`, [t.lead_id, kind, next?.due_on ?? null, t.id]); }
      else if (t.ledger_id) await cl.query(`insert into crm_note (company_id, ledger_id, kind, text, user_id) values ($1,$2,$3,$4,$5)`, [c, t.ledger_id, kind, text, req.user?.id ?? null]);
      let nid = null; if (next) nid = (await cl.query(`insert into crm_task (company_id, title, kind, due_on, due_time, priority, lead_id, ledger_id, assigned_to, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
        [c, next.title, next.kind, next.due_on, next.time, next.priority, next.lead, next.ledger, next.who, req.user?.id ?? null])).rows[0].id;
      await cl.query('commit'); await audit(db, req, 'crm_task', t.id, 'update', { status: 'open' }, { status: 'done', next: nid }); return { next_id: nid };
    } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); } }));

  // ---------- CRM-06 campaigns ----------
  const camps = async (c: string, id?: string) => (await db.query(`select k.id, k.code, k.name, k.channel, to_char(k.start_on,'YYYY-MM-DD') start_on, to_char(k.end_on,'YYYY-MM-DD') end_on, k.budget::float budget, k.cost::float cost, k.status, k.note, k.token_hash is not null form_live,
      count(l.id)::int leads, count(l.id) filter (where l.stage in ('qualified','quoted','won'))::int qualified, count(l.id) filter (where l.stage = 'won')::int won, coalesce(sum(l.value) filter (where l.stage = 'won'), 0)::float won_value,
      coalesce(sum(l.value) filter (where l.stage not in ('won','lost')), 0)::float open_value
    from crm_campaign k left join lead l on l.campaign_id = k.id where k.company_id = $1 ${id ? 'and k.id = $2' : ''} group by k.id order by k.status, k.start_on desc`, id ? [c, id] : [c])).rows
    .map((k: any) => ({ ...k, ...campaignRoi(k.cost, k.leads, k.won, k.won_value) }));
  const campOf = async (c: string, id: string) => { const k = (await camps(c, id).catch(() => []))[0]; if (!k) throw new Bad('No campaign like that', 404); return k; };
  const cleanK = (b: any) => { const code = str(b.code, 20).toUpperCase(), name = str(b.name, 120); if (!code || !name) throw new Bad('Give the code and name');
    if (!CHANNELS.includes(b.channel)) throw new Bad('Choose the channel'); if (!isDate(b.start_on)) throw new Bad('Give the start date'); const end = isDate(b.end_on) ? b.end_on : null; if (end && end < b.start_on) throw new Bad('The end is before the start');
    const budget = r2(+b.budget || 0), cost = r2(+b.cost || 0); if (budget < 0 || cost < 0) throw new Bad('Amounts cannot be negative');
    return { code, name, channel: b.channel, start: b.start_on, end, budget, cost, note: str(b.note, 300) || null }; };
  app.get('/api/crm/campaigns', h(async (req) => camps(companyOf(req))));
  app.post('/api/crm/campaigns', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const v = cleanK(req.body || {});
    const r = (await db.query(`insert into crm_campaign (company_id, code, name, channel, start_on, end_on, budget, cost, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`, [c, v.code, v.name, v.channel, v.start, v.end, v.budget, v.cost, v.note])
      .catch(e => { if (e.code === '23505') throw new Bad(`Code ${v.code} is already used`, 409); throw e; })).rows[0];
    await audit(db, req, 'crm_campaign', r.id, 'insert', null, v); return { id: r.id }; }));
  app.put('/api/crm/campaigns/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const k = await campOf(c, req.params.id); const v = cleanK({ ...k, ...(req.body || {}) });
    const st = ['active', 'closed'].includes(req.body?.status) ? req.body.status : k.status;
    await db.query(`update crm_campaign set code=$2, name=$3, channel=$4, start_on=$5, end_on=$6, budget=$7, cost=$8, note=$9, status=$10, token_hash = case when $10 = 'closed' then null else token_hash end where id = $1`, [k.id, v.code, v.name, v.channel, v.start, v.end, v.budget, v.cost, v.note, st])
      .catch(e => { if (e.code === '23505') throw new Bad(`Code ${v.code} is already used`, 409); throw e; });
    await audit(db, req, 'crm_campaign', k.id, 'update', { cost: k.cost, status: k.status }, { cost: v.cost, status: st }); return { ok: true }; }));
  app.post('/api/crm/campaigns/:id/form', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const k = await campOf(c, req.params.id); if (k.status !== 'active') throw new Bad('The campaign is closed', 409);
    const tok = randomBytes(24).toString('base64url'); await db.query(`update crm_campaign set token_hash = $2 where id = $1`, [k.id, hash(tok)]);
    await audit(db, req, 'crm_campaign', k.id, 'update', null, { form: 'new link' }); return { token: tok, path: `#/enquiry/${tok}` }; }));
  app.delete('/api/crm/campaigns/:id/form', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const k = await campOf(c, req.params.id); await db.query(`update crm_campaign set token_hash = null where id = $1`, [k.id]); return { ok: true }; }));
  /** Add a lead from a campaign; the same phone already open gets a note instead of a second lead. */
  const capture = async (c: string, k: any, b: any, user: string | null) => { const name = str(b.name, 80); if (!name) throw new Bad('Give your name');
    const phone = str(b.phone, 20) || null; if (!phone || digits(phone).length !== 10) throw new Bad('Give a 10-digit mobile number');
    const email = str(b.email, 120) || null; if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Bad('E-mail is not valid');
    const old = (await db.query(`select id, name from lead where company_id = $1 and stage not in ('won','lost') and right(regexp_replace(coalesce(phone,''), '\\D', '', 'g'), 10) = $2 limit 1`, [c, digits(phone)])).rows[0];
    const need = str(b.need, 500) || null;
    if (old) { await db.query(`insert into lead_activity (lead_id, kind, text, user_id) values ($1, 'note', $2, $3)`, [old.id, `Enquired again through ${k.name}${need ? ': ' + need : ''}`, user]); return { id: old.id, existing: true }; }
    const r = (await db.query(`insert into lead (company_id, name, firm, phone, email, city, source, need, value, campaign_id, next_follow_up, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
      [c, name, str(b.firm, 120) || null, phone, email, str(b.city, 60) || null, k.name.slice(0, 40), need, +b.value > 0 ? r2(+b.value) : null, k.id, todayIst(), user])).rows[0];
    return { id: r.id, existing: false }; };
  app.post('/api/crm/campaigns/:id/leads', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const k = await campOf(c, req.params.id); const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, 2000) : [];
    if (!rows.length) throw new Bad('Paste the list: name, phone and the rest'); let added = 0, again = 0; const bad: string[] = [];
    for (const [i, r] of rows.entries()) { try { const x = await capture(c, k, r, req.user?.id ?? null); x.existing ? again++ : added++; } catch (e: any) { bad.push(`Row ${i + 1}: ${e.message}`); } }
    await audit(db, req, 'crm_campaign', k.id, 'update', null, { imported: added, again }); return { added, again, bad: bad.slice(0, 50) }; }));
  const formOf = async (token: string) => { if (!/^[A-Za-z0-9_-]{30,40}$/.test(token || '')) throw new Bad('This form is not valid', 404);
    const k = (await db.query(`select k.id, k.company_id c, k.name, k.status, to_char(k.end_on,'YYYY-MM-DD') end_on, co.name company from crm_campaign k join company co on co.id = k.company_id where k.token_hash = $1`, [hash(token)])).rows[0];
    if (!k || k.status !== 'active') throw new Bad('This form is closed', 404); if (k.end_on && k.end_on < todayIst()) throw new Bad('This campaign is over', 410); return k; };
  app.get('/api/portal/enquiry/:token', h(async (req) => { const k = await formOf(req.params.token); return { company: k.company, campaign: k.name }; }));
  app.post('/api/portal/enquiry/:token', h(async (req) => { const k = await formOf(req.params.token);
    // new leads and repeat enquiries (notes on an open lead) both count against the hourly limit
    const n = (await db.query(`select (select count(*) from lead where campaign_id = $1 and created_at > now() - interval '1 hour')
        + (select count(*) from lead_activity a join lead l on l.id = a.lead_id where l.company_id = $2 and a.user_id is null and a.kind = 'note' and a.text like $3 and a.at > now() - interval '1 hour') n`, [k.id, k.c, `Enquired again through ${k.name.replace(/[\\%_]/g, '\\$&')}%`])).rows[0].n;
    if (+n >= 60) throw new Bad('Too many enquiries just now: try again later', 429);
    await capture(k.c, k, req.body || {}, null); return { ok: true }; }));

  // ---------- CRM-07 forecast, targets, win/loss ----------
  app.put('/api/leads/:id/forecast', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const l = await leadOf(c, req.params.id); const b: any = req.body || {};
    if (l.stage === 'won' || l.stage === 'lost') throw new Bad('The lead is closed', 409);
    const close = b.expected_close ? (isDate(b.expected_close) ? b.expected_close : (() => { throw new Bad('Give a valid close date'); })()) : null;
    const p = b.probability === '' || b.probability == null ? null : Math.round(+b.probability); if (p != null && !(p >= 0 && p <= 100)) throw new Bad('Chance is 0 to 100%');
    const val = b.value === '' || b.value == null ? null : r2(Number(b.value)); if (val != null && !(val >= 0)) throw new Bad('Deal value is a number, not negative');
    await db.query(`update lead set expected_close = $2, probability = $3, value = coalesce($4, value), updated_at = now() where id = $1`, [l.id, close, p, val]);
    return { ok: true }; }));
  app.get('/api/crm/forecast', h(async (req) => { const c = companyOf(req); await settleWon(db, c); const on = todayIst(); const start = isMonth(req.query?.from) ? req.query.from : on.slice(0, 7); const n = Math.min(12, Math.max(1, +req.query?.months || 6));
    const months = Array.from({ length: n }, (_, k) => addMonths(start, k)); const end = monthEnd(months[n - 1]);
    const open = (await db.query(`select l.id, l.name, l.firm, l.stage, l.value::float value, l.probability, to_char(l.expected_close,'YYYY-MM-DD') expected_close, l.salesman_id, s.name salesman
      from lead l left join salesman s on s.id = l.salesman_id where l.company_id = $1 and l.stage not in ('won','lost') order by l.expected_close nulls first, l.value desc nulls last`, [c])).rows
      .map((l: any) => ({ ...l, chance: l.probability ?? STAGE_PCT[l.stage], weighted: weighted(l.value, l.stage, l.probability) }));
    const won = (await db.query(`select to_char(closed_on,'YYYY-MM') m, salesman_id, sum(value)::float v from lead where company_id = $1 and stage = 'won' and closed_on between $2 and $3 group by 1, 2`, [c, start + '-01', end])).rows;
    const cols = months.map(m => { const ls = open.filter((l: any) => l.expected_close?.slice(0, 7) === m);
      return { month: m, leads: ls.length, best: r2(ls.reduce((a: number, l: any) => a + (l.value ?? 0), 0)), weighted: r2(ls.reduce((a: number, l: any) => a + l.weighted, 0)), commit: r2(ls.filter((l: any) => l.chance >= 70).reduce((a: number, l: any) => a + (l.value ?? 0), 0)),
        won: r2(won.filter((w: any) => w.m === m).reduce((a: number, w: any) => a + w.v, 0)) }; });
    const men = new Map<string, any>(); for (const l of open.filter((l: any) => l.expected_close && l.expected_close >= start + '-01' && l.expected_close <= end)) { const k = l.salesman_id ?? ''; const x = men.get(k) ?? { salesman_id: l.salesman_id, salesman: l.salesman ?? 'Not given', leads: 0, best: 0, weighted: 0 };
      x.leads++; x.best = r2(x.best + (l.value ?? 0)); x.weighted = r2(x.weighted + l.weighted); men.set(k, x); }
    return { months: cols, by_salesman: [...men.values()].sort((a, b) => b.weighted - a.weighted), no_date: open.filter((l: any) => !l.expected_close), slipped: open.filter((l: any) => l.expected_close && l.expected_close < on), open, stage_pct: STAGE_PCT }; }));
  app.get('/api/crm/targets', h(async (req) => { const c = companyOf(req); const m = isMonth(req.query?.month) ? req.query.month : todayIst().slice(0, 7); const from = m + '-01', to = monthEnd(m);
    const rows = (await db.query(`select s.id salesman_id, s.name, coalesce(t.value, 0)::float target,
        coalesce((select sum(${SIGN} * vi.taxable) from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_item vi on vi.voucher_id = v.id
          where v.company_id = s.company_id and ${SALES} and v.date between $2 and $3 and coalesce(v.salesman_id, (select p.salesman_id from ledger p where p.id = v.party_ledger_id)) = s.id), 0)::float invoiced,
        coalesce((select sum(value) from lead l where l.salesman_id = s.id and l.stage = 'won' and l.closed_on between $2 and $3), 0)::float won,
        (select count(*)::int from lead l where l.salesman_id = s.id and l.stage not in ('won','lost') and l.expected_close between $2 and $3) closing
      from salesman s left join crm_target t on t.salesman_id = s.id and t.company_id = s.company_id and t.month = $2 where s.company_id = $1 and coalesce(s.is_active, true) order by s.name`, [c, from, to])).rows;
    return { month: m, rows: rows.map((r: any) => ({ ...r, invoiced: r2(r.invoiced), pct: r.target > 0 ? Math.round(r.invoiced / r.target * 100) : null })) }; }));
  app.put('/api/crm/targets', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; if (!isMonth(b.month)) throw new Bad('Choose the month'); let n = 0;
    // check every row first, then save them together: a bad row saves nothing
    const rows: { s: string; v: number }[] = [];
    for (const r of Array.isArray(b.rows) ? b.rows : []) { const v = r.value === '' || r.value == null ? 0 : r2(Number(r.value)); if (!(v >= 0)) throw new Bad('Targets are numbers, not negative');
      if (!(await db.query(`select 1 from salesman where id = $1 and company_id = $2`, [r.salesman_id, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('Choose a salesman of this company');
      rows.push({ s: r.salesman_id, v }); }
    const cl = await db.connect();
    try { await cl.query('begin');
      for (const r of rows) { if (!r.v) await cl.query(`delete from crm_target where company_id = $1 and salesman_id = $2 and month = $3`, [c, r.s, b.month + '-01']);
        else await cl.query(`insert into crm_target (company_id, salesman_id, month, value) values ($1,$2,$3,$4) on conflict (company_id, salesman_id, month) do update set value = excluded.value`, [c, r.s, b.month + '-01', r.v]); n++; }
      await cl.query('commit'); } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    await audit(db, req, 'company', c, 'update', null, { crm_targets: b.month, rows: n }); return { rows: n }; }));
  app.get('/api/crm/winloss', h(async (req) => { const c = companyOf(req); await settleWon(db, c); const to = isDate(req.query?.to) ? req.query.to : todayIst(); const from = isDate(req.query?.from) ? req.query.from : fyStart(to);
    const rows = (await db.query(`select coalesce(s.name, 'Not given') salesman, count(*) filter (where l.stage = 'won')::int won, count(*) filter (where l.stage = 'lost')::int lost, coalesce(sum(l.value) filter (where l.stage = 'won'), 0)::float won_value,
        round(avg(l.closed_on - l.created_at::date) filter (where l.stage = 'won'))::int days_to_win, mode() within group (order by l.lost_reason) filter (where l.stage = 'lost') top_reason
      from lead l left join salesman s on s.id = l.salesman_id where l.company_id = $1 and l.stage in ('won','lost') and l.closed_on between $2 and $3 group by 1 order by won_value desc`, [c, from, to])).rows;
    return { from, to, rows: rows.map((r: any) => ({ ...r, win_rate: r.won + r.lost ? Math.round(r.won / (r.won + r.lost) * 1000) / 10 : null })) }; }));
}
