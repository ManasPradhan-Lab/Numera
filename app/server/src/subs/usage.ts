// SUB-05 Usage and meter billing: units used (API calls, SMS, hours, kWh) or meter readings (copier counter, genset hours)
// recorded per subscription and metered plan, by hand or imported from a CSV. The billing run charges the period's units
// above those included, at the plan's price or bands, never below its minimum (see billing.ts). A billed period is closed:
// its usage can no longer be changed.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str } from '../routes/common.ts';
import { isDate, r3 } from './calc.ts';

const isUuid = (v: any) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);

export function registerSubsUsage(app: FastifyInstance, db: pg.Pool) {
  /** A metered plan running on the subscription on that day. */
  const lineOf = async (c: string, sub: string, plan: string, on: string) => {
    const r = isUuid(sub) && isUuid(plan) ? (await db.query(`select s.id sub_id, s.number, s.status, p.id plan_id, p.name, p.meter, p.pricing from sub_subscription s join sub_line sl on sl.subscription_id = s.id join sub_plan p on p.id = sl.plan_id
      where s.id = $1 and s.company_id = $2 and p.id = $3 and sl.from_date <= $4 and (sl.to_date is null or sl.to_date >= $4)`, [sub, c, plan, on])).rows[0] : null;
    if (!r) throw new Bad('That plan is not on the subscription on that day'); if (r.pricing !== 'metered') throw new Bad(`${r.name} is not charged on usage`); return r; };
  const billedTill = async (sub: string, plan: string) => (await db.query(`select to_char(max(bl.period_to),'YYYY-MM-DD') d from sub_bill_line bl join sub_line sl on sl.id = bl.sub_line_id where bl.subscription_id = $1 and sl.plan_id = $2 and bl.what = 'usage'`, [sub, plan])).rows[0].d as string | null;
  const lastReading = async (sub: string, plan: string, before: string) => (await db.query(`select reading::float reading, to_char(on_date,'YYYY-MM-DD') d from sub_usage where subscription_id = $1 and plan_id = $2 and reading is not null and on_date <= $3 order by on_date desc, created_at desc limit 1`, [sub, plan, before])).rows[0] as { reading: number; d: string } | undefined;

  const record = async (req: any, c: string, b: any, source: string) => {
    if (!isDate(b.on_date)) throw new Bad('Give the date'); const l = await lineOf(c, b.subscription_id, b.plan_id, b.on_date);
    const till = await billedTill(l.sub_id, l.plan_id); if (till && b.on_date <= till) throw new Bad(`${l.number}: usage of ${l.name} is billed till ${till.split('-').reverse().join('-')}; record it on a later day`);
    let qty: number, reading: number | null = null;
    if (l.meter) { reading = r3(Number(b.reading)); if (!(reading >= 0)) throw new Bad(`${l.name} is read from a meter: give the reading`);
      const last = await lastReading(l.sub_id, l.plan_id, b.on_date); if (last && reading < last.reading) throw new Bad(`The reading is below the last one (${last.reading} on ${last.d.split('-').reverse().join('-')}): a new meter starts with a fresh first reading`);
      if ((await db.query(`select 1 from sub_usage where subscription_id = $1 and plan_id = $2 and reading is not null and on_date > $3`, [l.sub_id, l.plan_id, b.on_date])).rowCount) throw new Bad('A later reading is already recorded');
      qty = last ? r3(reading - last.reading) : 0; }            // the first reading sets the start
    else { qty = r3(Number(b.qty)); if (!(qty >= 0)) throw new Bad('Give the units used'); }
    const r = (await db.query(`insert into sub_usage (company_id, subscription_id, plan_id, on_date, qty, reading, source, note, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [c, l.sub_id, l.plan_id, b.on_date, qty, reading, source, str(b.note, 200) || null, req.user?.id])).rows[0];
    return { id: r.id, qty, reading }; };

  app.get('/api/subs/usage', h(async (req) => { const c = companyOf(req); const sub = isUuid(req.query?.subscription_id) ? req.query.subscription_id : null;
    return (await db.query(`select u.id, u.subscription_id, s.number, l.name customer, u.plan_id, p.name plan, p.unit_name, p.meter, to_char(u.on_date,'YYYY-MM-DD') on_date, u.qty::float qty, u.reading::float reading, u.source, u.note,
        exists (select 1 from sub_bill_line bl join sub_line sl on sl.id = bl.sub_line_id where bl.subscription_id = u.subscription_id and sl.plan_id = u.plan_id and bl.what = 'usage' and u.on_date between bl.period_from and bl.period_to) billed
      from sub_usage u join sub_subscription s on s.id = u.subscription_id join ledger l on l.id = s.customer_id join sub_plan p on p.id = u.plan_id
      where u.company_id = $1 and ($2::uuid is null or u.subscription_id = $2) order by u.on_date desc, u.created_at desc limit 1000`, [c, sub])).rows; }));
  /** Metered plans on running subscriptions, for the entry form. */
  app.get('/api/subs/usage/meters', h(async (req) => (await db.query(`select s.id subscription_id, s.number, l.name customer, p.id plan_id, p.name plan, p.unit_name, p.meter, p.included_units::float included_units,
      (select u.reading::float from sub_usage u where u.subscription_id = s.id and u.plan_id = p.id and u.reading is not null order by u.on_date desc, u.created_at desc limit 1) last_reading
    from sub_subscription s join ledger l on l.id = s.customer_id join sub_line sl on sl.subscription_id = s.id join sub_plan p on p.id = sl.plan_id
    where s.company_id = $1 and p.pricing = 'metered' and s.status in ('trial','active','paused') and (sl.to_date is null or sl.to_date >= current_date) order by s.number, p.name`, [companyOf(req)])).rows));
  app.post('/api/subs/usage', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const r = await record(req, c, req.body || {}, 'manual');
    await audit(db, req, 'sub_usage', r.id, 'insert', null, req.body); return r; }));
  /** Rows from a CSV: subscription number, plan code, date, units used or meter reading. Each row is checked on its own. */
  app.post('/api/subs/usage/import', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const rows: any[] = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, 5000) : [];
    if (!rows.length) throw new Bad('No rows to import'); const saved: any[] = [], errors: any[] = [];
    for (const [i, x] of rows.entries()) {
      try {
        const s = (await db.query(`select id from sub_subscription where company_id = $1 and upper(number) = upper($2)`, [c, str(x.subscription, 30)])).rows[0]; if (!s) throw new Bad(`No subscription ${x.subscription}`);
        const p = (await db.query(`select id from sub_plan where company_id = $1 and code = upper($2)`, [c, str(x.plan, 30)])).rows[0]; if (!p) throw new Bad(`No plan ${x.plan}`);
        const d = typeof x.date === 'string' && /^\d{1,2}[-/.]\d{1,2}[-/.]\d{4}$/.test(x.date.trim()) ? x.date.trim().split(/[-/.]/).reverse().map((v: string) => v.padStart(2, '0')).join('-') : x.date;
        saved.push({ row: i + 1, ...await record(req, c, { subscription_id: s.id, plan_id: p.id, on_date: d, qty: x.qty, reading: x.reading, note: x.note }, 'import') });
      } catch (e: any) { errors.push({ row: i + 1, error: e.message }); }
    }
    await audit(db, req, 'sub_usage', c, 'insert', null, { saved: saved.length, errors: errors.length }); return { saved: saved.length, errors }; }));
  app.delete('/api/subs/usage/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req);
    const u = isUuid(req.params.id) ? (await db.query(`select u.*, to_char(u.on_date,'YYYY-MM-DD') d from sub_usage u where u.id = $1 and u.company_id = $2`, [req.params.id, c])).rows[0] : null; if (!u) throw new Bad('No such entry', 404);
    const till = await billedTill(u.subscription_id, u.plan_id); if (till && u.d <= till) throw new Bad('That usage is billed: it cannot be removed');
    if (u.reading != null && (await db.query(`select 1 from sub_usage where subscription_id = $1 and plan_id = $2 and reading is not null and on_date > $3`, [u.subscription_id, u.plan_id, u.d])).rowCount) throw new Bad('Remove the later readings first');
    await db.query(`delete from sub_usage where id = $1`, [u.id]); await audit(db, req, 'sub_usage', u.id, 'delete', { qty: +u.qty, on: u.d }, null); return { ok: true }; }));
}
