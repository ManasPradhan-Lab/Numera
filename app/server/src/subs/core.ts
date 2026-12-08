// SUB-01 price book (plans, add-ons, coupons), SUB-02 subscriptions (trial, active, paused, cancelled, expired; term, renewal,
// notice, escalation) and SUB-04 changes with proration (upgrade or more units now: a part-period invoice; downgrade or fewer
// units now: a GST credit note against the invoice that billed the period; or the change from the next period, no proration).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { books, type As } from './books.ts';
import { addDays, addMonths, daysIn, dmy, isDate, maxD, overlap, periodOf, perPeriod, r2, r3, type Plan, type Tier } from './calc.ts';

const isUuid = (v: any) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
const ymd = (d: any) => d == null ? null : d instanceof Date ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : String(d).slice(0, 10);
export const PERIODS: Record<number, string> = { 1: 'Monthly', 3: 'Quarterly', 6: 'Half-yearly', 12: 'Yearly', 24: 'Every 2 years', 36: 'Every 3 years' };

export async function event(db: pg.Pool | pg.PoolClient, sub: string, kind: string, detail: any, user?: string | null) {
  await db.query(`insert into sub_event (subscription_id, kind, detail, user_id) values ($1,$2,$3,$4)`, [sub, kind, JSON.stringify(detail ?? {}), user ?? null]);
}
/** Statuses follow the dates: trial ended, paused or cancelled from today, term over without renewal. */
export async function settle(db: pg.Pool, c: string, on = todayIst()) {
  await db.query(`update sub_subscription set status = 'cancelled' where company_id = $1 and cancel_at <= $2 and status in ('trial','active','paused')`, [c, on]);
  await db.query(`update sub_subscription set status = 'paused' where company_id = $1 and pause_from <= $2 and status in ('trial','active')`, [c, on]);
  await db.query(`update sub_subscription set status = 'active' where company_id = $1 and status = 'trial' and trial_end < $2`, [c, on]);
  await db.query(`update sub_subscription set status = 'expired' where company_id = $1 and not auto_renew and term_end < $2 and status in ('trial','active')`, [c, on]);
}

export const planCols = `p.id, p.code, p.name, p.kind, p.item_id, p.period_months, p.pricing, p.price::float price, p.tiers, p.setup_fee::float setup_fee, p.trial_days, p.unit_name, p.description, p.active, p.included_units::float included_units, p.min_charge::float min_charge, p.meter`;
export async function loadSub(db: pg.Pool | pg.PoolClient, c: string, id: string) {
  const s = isUuid(id) ? (await db.query(`select s.*, l.name customer, cp.code coupon_code, cp.kind coupon_kind, cp.value::float coupon_value, s.escalation_pct::float escalation_pct
    from sub_subscription s join ledger l on l.id = s.customer_id left join sub_coupon cp on cp.id = s.coupon_id where s.id = $1 and s.company_id = $2`, [id, c])).rows[0] : null;
  if (!s) throw new Bad('No subscription like that', 404);
  for (const k of ['start_date', 'trial_end', 'anchor_date', 'term_end', 'billed_until', 'pause_from', 'cancel_at']) s[k] = ymd(s[k]);
  s.lines = (await db.query(`select sl.id, sl.plan_id, sl.qty::float qty, sl.price::float price, to_char(sl.from_date,'YYYY-MM-DD') from_date, to_char(sl.to_date,'YYYY-MM-DD') to_date, p.code, p.name, p.kind, p.item_id, p.period_months, p.pricing, p.price::float plan_price, p.tiers, p.setup_fee::float setup_fee, p.trial_days, p.unit_name, p.included_units::float included_units, p.min_charge::float min_charge, p.meter
    from sub_line sl join sub_plan p on p.id = sl.plan_id where sl.subscription_id = $1 order by sl.from_date, p.kind, p.name`, [s.id])).rows;
  return s;
}
/** Lines running on day d. */
export const linesOn = (s: any, d: string) => s.lines.filter((l: any) => l.from_date <= d && (!l.to_date || l.to_date >= d));

export function registerSubsCore(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  const next = async (c: string, insert: (n: string) => Promise<string>) => {
    for (let k = 0; k < 5; k++) { const n = 'SUB/' + String(+(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from sub_subscription where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0');
      try { return { id: await insert(n), number: n }; } catch (e: any) { if (e.code !== '23505') throw e; } }
    throw new Bad('Could not number the subscription: try again', 409); };

  // ---------- SUB-01 plans and add-ons ----------
  const cleanPlan = async (c: string, b: any) => {
    const code = str(b.code, 30).toUpperCase(), name = str(b.name, 120); if (!code) throw new Bad('Give the plan a short code'); if (!name) throw new Bad('Give the plan a name');
    const kind = b.kind === 'addon' ? 'addon' : 'plan'; const period = Number(b.period_months); if (!PERIODS[period]) throw new Bad('Choose the billing period: monthly, quarterly, half-yearly, yearly, 2 or 3 years');
    const pricing = ['flat', 'per_unit', 'tiered', 'volume', 'metered'].includes(b.pricing) ? b.pricing : 'flat'; const price = Number(b.price || 0); if (!(price >= 0)) throw new Bad('The price cannot be negative');
    let tiers: Tier[] = [];
    if (pricing === 'tiered' || pricing === 'volume' || (pricing === 'metered' && Array.isArray(b.tiers) && b.tiers.some((t: any) => t && t.price !== '' && t.price != null))) {
      tiers = (Array.isArray(b.tiers) ? b.tiers : []).filter((t: any) => t && t.price !== '' && t.price != null).map((t: any) => ({ upto: t.upto === '' || t.upto == null ? null : Number(t.upto), price: Number(t.price) }));
      if (!tiers.length) throw new Bad('Give the price bands: up to how many units, at what price each');
      if (tiers.some(t => !(t.price >= 0) || (t.upto != null && !(t.upto > 0)))) throw new Bad('Each band needs a price (0 or more) and an upper limit above 0 (the last may be open)');
      tiers.sort((a, b) => (a.upto ?? Infinity) - (b.upto ?? Infinity)); if (tiers.slice(0, -1).some(t => t.upto == null)) throw new Bad('Only the last band can be open-ended');
      if (new Set(tiers.map(t => t.upto)).size !== tiers.length) throw new Bad('Two bands have the same upper limit');
    } else if (!(price > 0) && (pricing === 'per_unit' || pricing === 'metered')) throw new Bad('Give the price per unit');
    const included = pricing === 'metered' ? Number(b.included_units || 0) : 0, minCharge = pricing === 'metered' ? Number(b.min_charge || 0) : 0;
    if (!(included >= 0) || !(minCharge >= 0)) throw new Bad('Units included and the minimum charge cannot be negative');
    const setup = Number(b.setup_fee || 0); if (!(setup >= 0)) throw new Bad('The setup fee cannot be negative');
    const trial = Math.round(Number(b.trial_days || 0)); if (!(trial >= 0 && trial <= 365)) throw new Bad('Trial days are 0 to 365');
    const it = await B.serviceItem(c, b.item_id);
    if (it.gst == null) throw new Bad(`Set the GST rate of ${it.name} first (Items, IT01)`);
    return { code, name, kind, period, pricing, price, tiers, setup, trial, item: it.id, unit: str(b.unit_name, 30) || null, desc: str(b.description, 500) || null, active: b.active !== false, included, minCharge, meter: pricing === 'metered' && b.meter === true };
  };
  app.get('/api/subs/plans', h(async (req) => (await db.query(`select ${planCols}, i.name item, i.hsn sac,
      (select count(distinct sl.subscription_id)::int from sub_line sl join sub_subscription s on s.id = sl.subscription_id where sl.plan_id = p.id and s.status in ('trial','active','paused') and (sl.to_date is null or sl.to_date >= current_date)) subscribers
    from sub_plan p join item i on i.id = p.item_id where p.company_id = $1 order by p.kind, p.active desc, p.name`, [companyOf(req)])).rows));
  app.post('/api/subs/plans', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const x = await cleanPlan(c, req.body || {});
    const r = await db.query(`insert into sub_plan (company_id, code, name, kind, item_id, period_months, pricing, price, tiers, setup_fee, trial_days, unit_name, description, active, included_units, min_charge, meter) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) returning id`,
      [c, x.code, x.name, x.kind, x.item, x.period, x.pricing, x.price, JSON.stringify(x.tiers), x.setup, x.trial, x.unit, x.desc, x.active, x.included, x.minCharge, x.meter]).catch(e => { if (e.code === '23505') throw new Bad(`Code ${x.code} is already used`); throw e; });
    await audit(db, req, 'sub_plan', r.rows[0].id, 'insert', null, x); return { id: r.rows[0].id }; }));
  app.put('/api/subs/plans/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const x = await cleanPlan(c, req.body || {});
    const old = isUuid(req.params.id) ? (await db.query(`select * from sub_plan where id = $1 and company_id = $2`, [req.params.id, c])).rows[0] : null; if (!old) throw new Bad('No plan like that', 404);
    // Running subscriptions keep their period: the period cannot change once a plan is in use.
    if (old.period_months !== x.period && (await db.query(`select 1 from sub_line where plan_id = $1 limit 1`, [old.id])).rowCount) throw new Bad('The plan is in use: its billing period cannot change (make a new plan)');
    await db.query(`update sub_plan set code = $3, name = $4, kind = $5, item_id = $6, period_months = $7, pricing = $8, price = $9, tiers = $10, setup_fee = $11, trial_days = $12, unit_name = $13, description = $14, active = $15, included_units = $16, min_charge = $17, meter = $18 where id = $1 and company_id = $2`,
      [old.id, c, x.code, x.name, x.kind, x.item, x.period, x.pricing, x.price, JSON.stringify(x.tiers), x.setup, x.trial, x.unit, x.desc, x.active, x.included, x.minCharge, x.meter]).catch(e => { if (e.code === '23505') throw new Bad(`Code ${x.code} is already used`); throw e; });
    await audit(db, req, 'sub_plan', old.id, 'update', { price: +old.price, pricing: old.pricing }, { price: x.price, pricing: x.pricing }); return { ok: true }; }));

  // ---------- SUB-01 coupons ----------
  app.get('/api/subs/coupons', h(async (req) => (await db.query(`select cp.id, cp.code, cp.kind, cp.value::float value, cp.cycles, to_char(cp.valid_till,'YYYY-MM-DD') valid_till, cp.max_uses, cp.active,
      (select count(*)::int from sub_subscription s where s.coupon_id = cp.id) used from sub_coupon cp where cp.company_id = $1 order by cp.active desc, cp.code`, [companyOf(req)])).rows));
  const cleanCoupon = (b: any) => { const code = str(b.code, 30).toUpperCase().replace(/\s+/g, ''); if (!code) throw new Bad('Give the coupon code');
    const kind = b.kind === 'amount' ? 'amount' : 'percent'; const value = Number(b.value); if (!(value > 0)) throw new Bad('Give the discount'); if (kind === 'percent' && value > 100) throw new Bad('A percentage discount is at most 100');
    const cycles = b.cycles === '' || b.cycles == null ? null : Math.round(Number(b.cycles)); if (cycles != null && !(cycles > 0)) throw new Bad('Bills it applies to: 1 or more, or leave empty for all');
    const till = b.valid_till ? (isDate(b.valid_till) ? b.valid_till : (() => { throw new Bad('Valid till is not a date'); })()) : null;
    const max = b.max_uses === '' || b.max_uses == null ? null : Math.round(Number(b.max_uses)); if (max != null && !(max > 0)) throw new Bad('Most uses: 1 or more, or leave empty');
    return { code, kind, value, cycles, till, max, active: b.active !== false }; };
  app.post('/api/subs/coupons', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const x = cleanCoupon(req.body || {});
    const r = await db.query(`insert into sub_coupon (company_id, code, kind, value, cycles, valid_till, max_uses, active) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`, [c, x.code, x.kind, x.value, x.cycles, x.till, x.max, x.active])
      .catch(e => { if (e.code === '23505') throw new Bad(`Coupon ${x.code} already exists`); throw e; });
    await audit(db, req, 'sub_coupon', r.rows[0].id, 'insert', null, x); return { id: r.rows[0].id }; }));
  app.put('/api/subs/coupons/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const x = cleanCoupon(req.body || {});
    const r = isUuid(req.params.id) ? await db.query(`update sub_coupon set code = $3, kind = $4, value = $5, cycles = $6, valid_till = $7, max_uses = $8, active = $9 where id = $1 and company_id = $2 returning id`, [req.params.id, c, x.code, x.kind, x.value, x.cycles, x.till, x.max, x.active])
      .catch(e => { if (e.code === '23505') throw new Bad(`Coupon ${x.code} already exists`); throw e; }) : null;
    if (!r?.rowCount) throw new Bad('No coupon like that', 404); await audit(db, req, 'sub_coupon', req.params.id, 'update', null, x); return { ok: true }; }));
  const coupon = async (c: string, code: any, on: string) => { const k = str(code, 30).toUpperCase(); if (!k) return null;
    const cp = (await db.query(`select cp.*, cp.value::float value, to_char(cp.valid_till,'YYYY-MM-DD') valid_till, (select count(*)::int from sub_subscription s where s.coupon_id = cp.id) used from sub_coupon cp where cp.company_id = $1 and cp.code = $2`, [c, k])).rows[0];
    if (!cp || !cp.active) throw new Bad(`No coupon ${k}`); if (cp.valid_till && cp.valid_till < on) throw new Bad(`Coupon ${k} ended on ${dmy(cp.valid_till)}`);
    if (cp.max_uses != null && cp.used >= cp.max_uses) throw new Bad(`Coupon ${k} has been used ${cp.used} times, its limit`); return cp; };

  app.get('/api/subs/lookups', h(async (req) => { const c = companyOf(req);
    const customers = (await db.query(`with recursive g(id) as (select id from account_group where company_id = $1 and code = 'sd' union all select a.id from account_group a join g on a.parent_id = g.id)
      select id, name, gstin from ledger where company_id = $1 and group_id in (select id from g) order by name`, [c])).rows;
    const items = (await db.query(`select i.id, i.name, i.hsn, (select t.gst_rate::float from item_tax t where t.item_id = i.id order by t.valid_from desc limit 1) gst from item i where i.company_id = $1 and i.is_service and i.is_active order by i.name`, [c])).rows;
    const contracts = (await db.query(`select k.id, k.number, k.customer_id from service_contract k where k.company_id = $1 and k.status = 'active' order by k.number`, [c])).rows;
    return { customers, items, contracts, periods: PERIODS }; }));

  // ---------- SUB-02 subscriptions ----------
  const cleanLines = async (c: string, lines: any, months: number) => {
    const out: { plan: any; qty: number; price: number | null }[] = [];
    for (const [i, l] of (Array.isArray(lines) ? lines : []).filter((l: any) => l && l.plan_id).entries()) {
      const p = isUuid(l.plan_id) ? (await db.query(`select ${planCols} from sub_plan p where p.id = $1 and p.company_id = $2`, [l.plan_id, c])).rows[0] : null;
      if (!p) throw new Bad(`Line ${i + 1}: choose a plan`); if (!p.active) throw new Bad(`${p.name} is no longer sold`);
      const qty = r3(Number(l.qty ?? 1)); if (!(qty > 0)) throw new Bad(`${p.name}: give the quantity`); if (['flat', 'metered'].includes(p.pricing) && qty !== 1) throw new Bad(`${p.name} ${p.pricing === 'flat' ? 'has one flat price' : 'is charged on usage'}: quantity is 1`);
      const price = l.price === '' || l.price == null ? null : Number(l.price); if (price != null && !(price >= 0)) throw new Bad(`${p.name}: the agreed price cannot be negative`);
      if (price != null && (['tiered', 'volume'].includes(p.pricing) || (p.pricing === 'metered' && p.tiers.length))) throw new Bad(`${p.name} is priced by bands: change the bands, not the price`);
      if (p.period_months !== months) throw new Bad(`${p.name} is billed ${PERIODS[p.period_months].toLowerCase()}: it cannot go on a ${PERIODS[months].toLowerCase()} bill`);
      if (out.some(o => o.plan.id === p.id)) throw new Bad(`${p.name} is on the list twice: change its quantity instead`);
      out.push({ plan: p, qty, price });
    }
    if (!out.some(o => o.plan.kind === 'plan')) throw new Bad('Add at least one plan (add-ons go with a plan)');
    return out; };

  app.get('/api/subs', h(async (req) => { const c = companyOf(req); await settle(db, c);
    const rows = (await db.query(`select s.id, s.number, s.customer_id, l.name customer, s.status, to_char(s.start_date,'YYYY-MM-DD') start_date, to_char(s.trial_end,'YYYY-MM-DD') trial_end, s.period_months, s.bill_timing, s.align,
        to_char(s.term_end,'YYYY-MM-DD') term_end, s.auto_renew, to_char(s.billed_until,'YYYY-MM-DD') billed_until, to_char(s.cancel_at,'YYYY-MM-DD') cancel_at, to_char(s.pause_from,'YYYY-MM-DD') pause_from, s.ref_no, s.source,
        (select string_agg(p.name || case when sl.qty <> 1 then ' × ' || trim(to_char(sl.qty,'FM999999990.###')) else '' end, ', ' order by p.kind, p.name) from sub_line sl join sub_plan p on p.id = sl.plan_id where sl.subscription_id = s.id and sl.from_date <= greatest(current_date, s.start_date) and (sl.to_date is null or sl.to_date >= greatest(current_date, s.start_date))) plans,
        (select coalesce(sum(bl.amount),0)::float from sub_bill_line bl where bl.subscription_id = s.id) billed
      from sub_subscription s join ledger l on l.id = s.customer_id where s.company_id = $1 order by s.created_at desc`, [c])).rows;
    // Monthly value of each running subscription: its lines today, at the agreed prices, spread per month.
    const lines = (await db.query(`select sl.subscription_id, sl.qty::float qty, coalesce(sl.price, p.price)::float price, p.pricing, p.tiers, p.period_months from sub_line sl join sub_plan p on p.id = sl.plan_id join sub_subscription s on s.id = sl.subscription_id
      where s.company_id = $1 and sl.from_date <= greatest(current_date, s.start_date) and (sl.to_date is null or sl.to_date >= greatest(current_date, s.start_date))`, [c])).rows;
    const mrr = new Map<string, number>(); for (const l of lines) mrr.set(l.subscription_id, (mrr.get(l.subscription_id) ?? 0) + perPeriod(l as Plan, l.qty, 1, l.price));
    const out = rows.map((s: any) => ({ ...s, mrr: ['active', 'trial'].includes(s.status) || (s.status === 'paused' && false) ? r2(mrr.get(s.id) ?? 0) : 0 }));
    const on = todayIst(), soon = addDays(on, 30);
    return { list: out, summary: { active: out.filter(s => s.status === 'active').length, trial: out.filter(s => s.status === 'trial').length, paused: out.filter(s => s.status === 'paused').length,
      mrr: r2(out.filter(s => s.status === 'active').reduce((a, s) => a + s.mrr, 0)), renewing_30: out.filter(s => ['active', 'trial'].includes(s.status) && s.term_end && s.term_end >= on && s.term_end <= soon).length,
      due_now: out.filter(s => ['active', 'trial', 'paused', 'cancelled', 'expired'].includes(s.status) && s.billed_until <= on && (!s.cancel_at || s.billed_until < s.cancel_at) && (!s.pause_from || s.billed_until < s.pause_from) && (s.auto_renew || !s.term_end || s.billed_until <= s.term_end)).length } }; }));

  app.get('/api/subs/:id', h(async (req) => { const c = companyOf(req); await settle(db, c); const s = await loadSub(db, c, req.params.id);
    const events = (await db.query(`select e.at, e.kind, e.detail, u.name by from sub_event e left join app_user u on u.id = e.user_id where e.subscription_id = $1 order by e.at desc limit 100`, [s.id])).rows;
    const bills = (await db.query(`select b.id, b.voucher_id, b.number, b.kind, to_char(b.date,'YYYY-MM-DD') date, b.amount::float amount, b.total::float total,
        json_agg(json_build_object('what', bl.what, 'from', to_char(bl.period_from,'YYYY-MM-DD'), 'to', to_char(bl.period_to,'YYYY-MM-DD'), 'amount', bl.amount::float) order by bl.line_no) lines
      from sub_bill b join sub_bill_line bl on bl.bill_id = b.id where bl.subscription_id = $1 group by b.id order by b.date desc, b.created_at desc`, [s.id])).rows;
    const on = todayIst(); const cur = periodOf(maxD(on, s.start_date), s.anchor_date, s.period_months, s.align);
    return { ...s, events, bills, current_period: cur, notice_by: s.term_end ? addDays(s.term_end, -s.notice_days) : null }; }));

  app.post('/api/subs', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    const cu = await B.customer(c, b.customer_id); if (!isDate(b.start_date)) throw new Bad('Give the start date');
    const first = isUuid(b.lines?.[0]?.plan_id) ? (await db.query(`select period_months from sub_plan where id = $1 and company_id = $2`, [b.lines[0].plan_id, c])).rows[0] : null;
    const months = Number(b.period_months || first?.period_months); if (!PERIODS[months]) throw new Bad('Choose how often to bill');
    const lines = await cleanLines(c, b.lines, months);
    const align = b.align === 'calendar' ? 'calendar' : 'anniversary'; if (align === 'calendar' && ![1, 3, 6, 12].includes(months)) throw new Bad('Calendar billing is for monthly, quarterly, half-yearly or yearly bills');
    const timing = b.bill_timing === 'arrears' ? 'arrears' : 'advance';
    const term = b.term_months === '' || b.term_months == null ? null : Math.round(Number(b.term_months)); if (term != null && !(term > 0)) throw new Bad('The term is 1 month or more, or leave it empty to run till cancelled');
    if (term != null && term % months) throw new Bad(`The term should be a whole number of billing periods (${months} months each)`);
    const notice = Math.round(Number(b.notice_days ?? 30)); if (!(notice >= 0)) throw new Bad('Notice days cannot be negative');
    const esc = Number(b.escalation_pct || 0); if (!(esc >= 0 && esc <= 100)) throw new Bad('Price rise at renewal is 0 to 100%');
    const trialDays = b.trial === false ? 0 : b.trial_days != null && b.trial_days !== '' ? Math.round(Number(b.trial_days)) : Math.max(0, ...lines.filter(l => l.plan.kind === 'plan').map(l => l.plan.trial_days));
    if (!(trialDays >= 0 && trialDays <= 365)) throw new Bad('Trial days are 0 to 365');
    const trialEnd = trialDays ? addDays(b.start_date, trialDays - 1) : null; const billFrom = trialEnd ? addDays(trialEnd, 1) : b.start_date;
    const termEnd = term ? addDays(addMonths(billFrom, term), -1) : null;
    const cp = await coupon(c, b.coupon_code, b.start_date);
    const contract = b.contract_id ? (isUuid(b.contract_id) ? (await db.query(`select id from service_contract where id = $1 and company_id = $2 and customer_id = $3`, [b.contract_id, c, cu.id])).rows[0] : null) : null;
    if (b.contract_id && !contract) throw new Bad('That AMC contract is not this customer\'s');
    const cl = await db.connect();
    try { await cl.query('begin');
      const r = await next(c, async n => (await cl.query(`insert into sub_subscription (company_id, number, customer_id, status, start_date, trial_end, anchor_date, period_months, align, bill_timing, term_months, term_end, auto_renew, notice_days, escalation_pct, billed_until, coupon_id, coupon_left, contract_id, ref_no, note, source, created_by)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23) returning id`,
        [c, n, cu.id, trialEnd && trialEnd >= todayIst() ? 'trial' : 'active', b.start_date, trialEnd, billFrom, months, align, timing, term, termEnd, b.auto_renew !== false, notice, esc, billFrom, cp?.id ?? null, cp?.cycles ?? null, contract?.id ?? null, str(b.ref_no, 40) || null, str(b.note, 500) || null, ['portal', 'amc', 'import'].includes(b.source) ? b.source : 'manual', req.user?.id])).rows[0].id);
      for (const l of lines) await cl.query(`insert into sub_line (subscription_id, plan_id, qty, price, from_date) values ($1,$2,$3,$4,$5)`, [r.id, l.plan.id, l.qty, l.price, b.start_date]);
      await event(cl, r.id, 'created', { lines: lines.map(l => ({ plan: l.plan.name, qty: l.qty, price: l.price })), trial_end: trialEnd, term_end: termEnd, coupon: cp?.code ?? null }, req.user?.id);
      await cl.query('commit'); await audit(db, req, 'sub_subscription', r.id, 'insert', null, { number: r.number, customer: cu.name }); return { id: r.id, number: r.number, trial_end: trialEnd, term_end: termEnd, first_bill: billFrom };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); } }));

  app.put('/api/subs/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const s = await loadSub(db, c, req.params.id); const b: any = req.body || {};
    const notice = b.notice_days == null ? s.notice_days : Math.round(Number(b.notice_days)); if (!(notice >= 0)) throw new Bad('Notice days cannot be negative');
    const esc = b.escalation_pct == null ? s.escalation_pct : Number(b.escalation_pct); if (!(esc >= 0 && esc <= 100)) throw new Bad('Price rise at renewal is 0 to 100%');
    await db.query(`update sub_subscription set auto_renew = $2, notice_days = $3, escalation_pct = $4, ref_no = $5, note = $6 where id = $1`, [s.id, b.auto_renew == null ? s.auto_renew : b.auto_renew === true, notice, esc, b.ref_no === undefined ? s.ref_no : str(b.ref_no, 40) || null, b.note === undefined ? s.note : str(b.note, 500) || null]);
    await event(db, s.id, 'edited', { auto_renew: b.auto_renew, notice_days: notice, escalation_pct: esc }, req.user?.id); return { ok: true }; }));

  app.post('/api/subs/:id/convert', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const s = await loadSub(db, c, req.params.id); const on = todayIst();
    if (s.status !== 'trial') throw new Bad('Only a subscription on trial can be converted');
    if (s.billed_until > on) { // bill from today
      const termEnd = s.term_months ? addDays(addMonths(on, s.term_months), -1) : null;
      await db.query(`update sub_subscription set status = 'active', trial_end = $2, anchor_date = $3, billed_until = $3, term_end = $4 where id = $1`, [s.id, addDays(on, -1), on, termEnd]);
    } else await db.query(`update sub_subscription set status = 'active' where id = $1`, [s.id]);
    await event(db, s.id, 'trial_converted', { on }, req.user?.id); return { ok: true }; }));

  // Pause from a day (advance billing: by default when the period already billed ends); resume re-starts the periods.
  app.post('/api/subs/:id/pause', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const s = await loadSub(db, c, req.params.id); const on = todayIst();
    if (!['active', 'trial'].includes(s.status) || s.pause_from) throw new Bad(`The subscription is ${s.pause_from ? 'already set to pause' : s.status}`);
    const from = isDate(req.body?.from) ? req.body.from : s.bill_timing === 'advance' ? maxD(s.billed_until, on) : on;
    if (from < s.start_date) throw new Bad('It cannot pause before it starts'); if (s.cancel_at && from >= s.cancel_at) throw new Bad('It is cancelled from before then');
    if (from < s.billed_until) throw new Bad(`It is billed till ${dmy(addDays(s.billed_until, -1))}: pause from ${dmy(s.billed_until)}, or change it with a credit first`);
    await db.query(`update sub_subscription set pause_from = $2 where id = $1`, [s.id, from]); await event(db, s.id, 'paused', { from, reason: str(req.body?.reason, 200) || null }, req.user?.id); await settle(db, c); return { from }; }));
  app.post('/api/subs/:id/resume', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const s = await loadSub(db, c, req.params.id);
    if (!s.pause_from) throw new Bad('The subscription is not paused'); const on = isDate(req.body?.on) ? req.body.on : maxD(todayIst(), s.pause_from);
    if (on < s.pause_from) throw new Bad(`It pauses from ${dmy(s.pause_from)}: resume on or after that`);
    if (s.billed_until < s.pause_from) throw new Bad(`Bill the days before the pause first (to ${dmy(addDays(s.pause_from, -1))}): run billing, then resume`);
    const termEnd = s.term_end ? addDays(s.term_end, daysIn(s.pause_from, on) - 1) : null; // the term is extended by the days paused
    await db.query(`update sub_subscription set pause_from = null, status = case when status = 'paused' then 'active' else status end, anchor_date = case when align = 'anniversary' then $2::date else anchor_date end, billed_until = greatest(billed_until, $2::date), term_end = $3 where id = $1`, [s.id, on, termEnd]);
    // lines carry on from the resume day
    await event(db, s.id, 'resumed', { on, term_end: termEnd }, req.user?.id); return { on, term_end: termEnd }; }));

  /** Credit the part of already-billed periods from day `from`: for each plan a share (1 = all of it) of what is still billed
   *  and not yet credited for those days. One GST credit note per invoice. Returns the credit notes made. */
  const creditFrom = async (as: As, s: any, from: string, share: (planId: string) => number, reason: string) => {
    const rows = (await db.query(`select bl.id, bl.line_no, bl.sub_line_id, sl.plan_id, bl.qty::float qty, to_char(bl.period_from,'YYYY-MM-DD') pf, to_char(bl.period_to,'YYYY-MM-DD') pt, b.voucher_id, b.number,
        coalesce((select json_agg(json_build_object('qty', -x.qty::float, 'pf', to_char(x.period_from,'YYYY-MM-DD'), 'pt', to_char(x.period_to,'YYYY-MM-DD'))) from sub_bill_line x where x.against_id = bl.id), '[]') credits
      from sub_bill_line bl join sub_bill b on b.id = bl.bill_id join sub_line sl on sl.id = bl.sub_line_id
      where bl.subscription_id = $1 and bl.what in ('recurring','proration') and b.kind = 'invoice' and bl.period_to >= $2 and b.voucher_id is not null order by b.date, bl.line_no`, [s.id, from])).rows;
    const byVoucher = new Map<string, any[]>();
    for (const r of rows) { const k = share(r.plan_id); if (!(k > 0)) continue; const ov = overlap(r.pf, r.pt, from, null); if (!ov) continue;
      const left = r.qty * daysIn(ov.from, ov.to) / daysIn(r.pf, r.pt) - r.credits.reduce((a: number, x: any) => { const o = overlap(x.pf, x.pt, from, null); return a + (o ? x.qty * daysIn(o.from, o.to) / daysIn(x.pf, x.pt) : 0); }, 0);
      const q = r3(left * k); if (!(q > 0)) continue;
      const list = byVoucher.get(r.voucher_id) ?? []; list.push({ ...r, q, ov }); byVoucher.set(r.voucher_id, list); }
    const made: any[] = []; const on = todayIst();
    for (const [vid, list] of byVoucher) {
      if ((await B.voucherStatus(vid)) !== 'posted') throw new Bad(`${list[0].number} is not posted (waiting for approval or cancelled): sort it out first`);
      const inv = await B.invoiceLines(vid); const lines: any[] = [];
      for (const r of list) { const il = inv.find(x => x.line_no === r.line_no); if (!il) continue; const q = Math.min(r.q, r3(il.qty - il.credited)); if (q > 0) lines.push({ line_no: r.line_no, qty: q, r, il }); }
      if (!lines.length) continue;
      const cn = await B.creditNote(as, { date: on, against_id: vid, reason: `${s.number}: ${reason}`.slice(0, 300), lines: lines.map(l => ({ line_no: l.line_no, qty: l.qty })) });
      const amount = r2(lines.reduce((a, l) => a + r2(l.qty * l.il.rate), 0));
      const bill = (await db.query(`insert into sub_bill (company_id, voucher_id, number, kind, date, customer_id, amount, total) values ($1,$2,$3,'credit',$4,$5,$6,$7) returning id`, [s.company_id, cn.id, cn.number, on, s.customer_id, -amount, -cn.total])).rows[0];
      for (const [i, l] of lines.entries()) await db.query(`insert into sub_bill_line (bill_id, subscription_id, sub_line_id, against_id, line_no, what, period_from, period_to, qty, rate, amount) values ($1,$2,$3,$4,$5,'credit',$6,$7,$8,$9,$10)`,
        [bill.id, s.id, l.r.sub_line_id, l.r.id, i + 1, l.r.ov.from, l.r.ov.to, -l.qty, l.il.rate, -r2(l.qty * l.il.rate)]);
      made.push({ id: cn.id, number: cn.number, total: cn.total, against: list[0].number });
    }
    return made; };

  app.post('/api/subs/:id/cancel', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const s = await loadSub(db, c, req.params.id); const b: any = req.body || {}; const on = todayIst();
    if (['cancelled', 'expired'].includes(s.status)) throw new Bad(`The subscription is already ${s.status}`); const reason = str(b.reason, 300); if (!reason) throw new Bad('Give the reason for cancelling');
    const when = b.when; let at: string;
    if (when === 'term_end') { if (!s.term_end) throw new Bad('It has no fixed term: cancel now or at the end of the period'); at = addDays(s.term_end, 1); }
    else if (when === 'period_end') at = s.billed_until > on ? s.billed_until : addDays(periodOf(on, s.anchor_date, s.period_months, s.align).to, 1);
    else if (isDate(b.on)) at = b.on; else at = on;
    if (at < s.start_date) at = s.start_date;
    let credits: any[] = [];
    if (at < s.billed_until) { if (b.credit === true) credits = await creditFrom(B.asReq(req), s, at, () => 1, `cancelled from ${dmy(at)}`);
      else if (b.credit !== false) throw new Bad(`It is billed till ${dmy(addDays(s.billed_until, -1))}: say whether to give a credit note for the days after ${dmy(addDays(at, -1))}`); }
    await db.query(`update sub_subscription set cancel_at = $2, cancel_reason = $3, auto_renew = false where id = $1`, [s.id, at, reason]);
    await db.query(`update sub_line set to_date = $2 where subscription_id = $1 and (to_date is null or to_date >= $2)`, [s.id, addDays(at, -1)]);
    await event(db, s.id, 'cancelled', { from: at, reason, credits: credits.map(x => x.number) }, req.user?.id); await settle(db, c);
    await audit(db, req, 'sub_subscription', s.id, 'cancel', null, { from: at, reason }); return { from: at, credits }; }));
  app.post('/api/subs/:id/reactivate', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const s = await loadSub(db, c, req.params.id);
    if (!s.cancel_at) throw new Bad('The subscription is not cancelled'); if (s.cancel_at <= todayIst()) throw new Bad('It has already ended: start a new subscription');
    await db.query(`update sub_subscription set cancel_at = null, cancel_reason = null, auto_renew = true where id = $1`, [s.id]);
    await db.query(`update sub_line set to_date = null where subscription_id = $1 and to_date = $2`, [s.id, addDays(s.cancel_at, -1)]);
    await event(db, s.id, 'reactivated', {}, req.user?.id); return { ok: true }; }));

  // ---------- SUB-04 changes ----------
  app.post('/api/subs/:id/change', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const s = await loadSub(db, c, req.params.id); const b: any = req.body || {}; const on = todayIst();
    if (!['active', 'trial', 'paused'].includes(s.status) || s.cancel_at) throw new Bad(`The subscription is ${s.cancel_at ? 'set to cancel' : s.status}: it cannot be changed`);
    const want = await cleanLines(c, b.lines, s.period_months);
    let from: string;
    if (b.when === 'next_period') from = s.billed_until > on ? s.billed_until : addDays(periodOf(on, s.anchor_date, s.period_months, s.align).to, 1);
    else if (b.when === 'renewal') { if (!s.term_end) throw new Bad('It has no term to renew'); from = addDays(s.term_end, 1); }
    else from = isDate(b.on) ? b.on : on;
    if (from < s.start_date) from = s.start_date;
    if (from < on && from < s.billed_until) throw new Bad('A change already billed cannot be back-dated: date it today or later');
    const cur = linesOn(s, from);
    if (s.lines.some((l: any) => l.from_date > from)) throw new Bad('A change is already set for a later date: cancel that one first');
    const key = (plan: string) => ({ old: cur.find((l: any) => l.plan_id === plan), now: want.find(w => w.plan.id === plan) });
    const plans = new Set<string>([...cur.map((l: any) => l.plan_id), ...want.map(w => w.plan.id)]);
    const diffs = [...plans].map(p => { const k = key(p); return { plan: p, old: k.old, now: k.now }; })
      .filter(d => !d.old || !d.now || d.old.qty !== d.now.qty || (d.old.price ?? null) !== (d.now.price ?? null));
    if (!diffs.length) throw new Bad('Nothing changes');
    const as = B.asReq(req); let invoice: any = null; let credits: any[] = [];
    // Already billed from `from`: the difference for those days now.
    if (from < s.billed_until) {
      const months = s.period_months; const charge: any[] = []; const less = new Map<string, number>();
      for (const d of diffs) {
        const planRow = d.now?.plan ?? d.old; const oldAmt = d.old ? perPeriod(d.old as Plan, d.old.qty, months, d.old.price ?? d.old.plan_price) : 0; const newAmt = d.now ? perPeriod(planRow as Plan, d.now.qty, months, d.now.price) : 0;
        if (newAmt > oldAmt) { // charge the extra for each period part from `from` to the end of what is billed
          let p = from; while (p < s.billed_until) { const full = periodOf(p, s.anchor_date, months, s.align); const to = full.to < s.billed_until ? full.to : addDays(s.billed_until, -1);
            const amt = r2((newAmt - oldAmt) * daysIn(p, to) / daysIn(full.from, full.to)); if (amt > 0) charge.push({ plan: planRow, from: p, to, amt, qtyText: d.old ? `${d.old.qty} → ${d.now!.qty}` : `${d.now!.qty} added` }); p = addDays(to, 1); }
        } else if (newAmt < oldAmt && d.old) less.set(d.plan, (oldAmt - newAmt) / oldAmt);
      }
      if (charge.length) {
        const inv = await B.salesInvoice(as, { date: on, party_id: s.customer_id, ref_no: s.ref_no, narration: `${s.number} change from ${dmy(from)}`,
          lines: charge.map(x => ({ item_id: x.plan.item_id, qty: 1, rate: x.amt, description: `${x.plan.name} (${x.qtyText}${x.plan.unit_name ? ' ' + x.plan.unit_name : ''}) ${dmy(x.from)} to ${dmy(x.to)}, part period` })) });
        const amount = r2(charge.reduce((a, x) => a + x.amt, 0));
        const bill = (await db.query(`insert into sub_bill (company_id, voucher_id, number, kind, date, customer_id, amount, total) values ($1,$2,$3,'invoice',$4,$5,$6,$7) returning id`, [c, inv.id, inv.number, on, s.customer_id, amount, inv.total])).rows[0];
        invoice = { ...inv, bill_id: bill.id, charge };
      }
      if (less.size) credits = await creditFrom(as, s, from, (id) => less.get(id) ?? 0, `change from ${dmy(from)}`);
    }
    const cl = await db.connect();
    try { await cl.query('begin');
      const newIds = new Map<string, string>();
      for (const d of diffs) {
        // the old line ends the day before; one that starts that day ends before it starts (kept if billed, else removed)
        if (d.old) { await cl.query(`update sub_line set to_date = $2 where id = $1`, [d.old.id, addDays(from, -1)]);
          if (d.old.from_date >= from) await cl.query(`delete from sub_line where id = $1 and not exists (select 1 from sub_bill_line where sub_line_id = $1)`, [d.old.id]); }
        if (d.now) newIds.set(d.plan, (await cl.query(`insert into sub_line (subscription_id, plan_id, qty, price, from_date) values ($1,$2,$3,$4,$5) returning id`, [s.id, d.plan, d.now.qty, d.now.price, from])).rows[0].id);
      }
      if (invoice) for (const [i, x] of invoice.charge.entries()) await cl.query(`insert into sub_bill_line (bill_id, subscription_id, sub_line_id, line_no, what, period_from, period_to, qty, rate, amount) values ($1,$2,$3,$4,'proration',$5,$6,1,$7,$7)`,
        [invoice.bill_id, s.id, newIds.get(x.plan.id) ?? null, i + 1, x.from, x.to, x.amt]);
      await event(cl, s.id, 'changed', { from, changes: diffs.map(d => ({ plan: (d.now?.plan ?? d.old).name, from: d.old ? d.old.qty : 0, to: d.now ? d.now.qty : 0 })), invoice: invoice?.number ?? null, credits: credits.map(x => x.number) }, req.user?.id);
      await cl.query('commit');
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
    await audit(db, req, 'sub_subscription', s.id, 'update', null, { change_from: from });
    return { from, invoice: invoice ? { id: invoice.id, number: invoice.number, total: invoice.total } : null, credits }; }));
}
