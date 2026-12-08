// SUB-03 Billing runs: every subscription's due periods become GST sales invoices through the books adapter. In advance: a
// period is billed on its first day; in arrears: the day after it ends. Calendar periods follow the financial year (a part
// first period is charged by days). Setup fees go on the first bill; coupons as a discount % on the recurring lines;
// one invoice per customer and date when "one invoice per customer" is on. Renewal: a term that renews is extended by its
// length and the agreed prices rise by the escalation %. A preview shows every invoice before anything is posted.
// Runs on its own every hour (when switched on) as the user set in the settings, or who made the subscription.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, todayIst } from '../routes/common.ts';
import { books, type As } from './books.ts';
import { addDays, addMonths, couponPct, daysIn, dmy, fraction, isDate, nextPeriod, overlap, periodOf, perPeriod, r2, r3, usageAmount, type Plan } from './calc.ts';
import { event, loadSub, settle } from './core.ts';

type Item = { sub: string; sub_line_id: string | null; plan: any; what: 'recurring' | 'setup' | 'usage'; units?: number; from: string | null; to: string | null; qty: number; rate: number; amount: number; disc: number; description: string };
type Draft = { sub: any; date: string; from: string; to: string; items: Item[]; renewal?: { from: string; to: string } | null };

/** The periods each subscription owes up to `upto`, without writing anything. `perSub` limits periods per subscription. */
export async function simulate(db: pg.Pool, c: string, upto: string, opts: { perSub?: number; only?: string; skip?: Set<string> } = {}) {
  const ids = (await db.query(`select id from sub_subscription where company_id = $1 and billed_until <= $2 and ($3::uuid is null or id = $3) order by number`, [c, upto, opts.only ?? null])).rows.map((r: any) => r.id)
    .filter((id: string) => !opts.skip?.has(id));
  const drafts: Draft[] = [];
  for (const id of ids) {
    const s = await loadSub(db, c, id); const st: any = { ...s, lines: s.lines.map((l: any) => ({ ...l })) }; let n = 0;
    // SUB-05: usage recorded, and the usage periods already billed
    const metered = st.lines.some((l: any) => l.pricing === 'metered');
    const usage = metered ? (await db.query(`select plan_id, to_char(on_date,'YYYY-MM-DD') d, qty::float qty from sub_usage where subscription_id = $1`, [id])).rows : [];
    const usageBilled = new Set<string>(metered ? (await db.query(`select sl.plan_id || '|' || to_char(bl.period_from,'YYYY-MM-DD') k from sub_bill_line bl join sub_line sl on sl.id = bl.sub_line_id where bl.subscription_id = $1 and bl.what = 'usage'`, [id])).rows.map((r: any) => r.k) : []);
    while (n++ < (opts.perSub ?? 36)) {
      let renewal: Draft['renewal'] = null;
      if (st.auto_renew && st.term_end && st.term_months && st.billed_until > st.term_end && (!st.cancel_at || st.cancel_at > st.billed_until)) {
        const from = addDays(st.term_end, 1), to = addDays(addMonths(from, st.term_months), -1); renewal = { from, to };
        if (st.escalation_pct > 0) for (const l of st.lines.filter((l: any) => !l.to_date || l.to_date >= from)) {
          if (!['flat', 'per_unit'].includes(l.pricing)) continue; const np = r2((l.price ?? l.plan_price) * (1 + st.escalation_pct / 100));
          st.lines.push({ ...l, id: null, from_date: from, to_date: null, price: np }); l.to_date = st.term_end; }
        st.term_end = to;
      }
      const p = nextPeriod(st); if (!p || p.date > upto) break;
      const items: Item[] = [];
      const cp = st.coupon_id && (st.coupon_left == null || st.coupon_left > 0) ? { kind: st.coupon_kind, value: st.coupon_value } : null;
      for (const l of st.lines) { const ov = overlap(p.from, p.to, l.from_date, l.to_date); if (!ov) continue;
        const per = perPeriod(l as Plan, l.qty, st.period_months, l.price ?? l.plan_price); const amt = r2(per * fraction(ov.from, ov.to, p.full)); if (!(amt > 0)) continue;
        const units = l.pricing === 'flat' ? 1 : l.qty;
        items.push({ sub: st.id, sub_line_id: l.id, plan: l, what: 'recurring', from: ov.from, to: ov.to, qty: units, rate: amt / units, amount: amt, disc: 0,
          description: `${l.name}${l.pricing !== 'flat' && l.unit_name ? ` (${l.qty} ${l.unit_name})` : ''} ${dmy(ov.from)} to ${dmy(ov.to)}${ov.from !== p.full.from || ov.to !== p.full.to ? ', part period' : ''} · ${st.number}` }); }
      const pct = couponPct(cp, items.reduce((a, x) => a + x.amount, 0)); if (pct) for (const x of items) { x.disc = pct; x.amount = r2(x.qty * x.rate * (1 - pct / 100)); }
      if (metered) { // usage of the period just ended: this one in arrears, the one before in advance
        const uf = st.bill_timing === 'arrears' ? p.from : periodOf(addDays(p.from, -1), st.anchor_date, st.period_months, st.align).from;
        const ut = st.bill_timing === 'arrears' ? p.to : addDays(p.from, -1);
        const ufull = st.bill_timing === 'arrears' ? p.full : periodOf(addDays(p.from, -1), st.anchor_date, st.period_months, st.align);
        if (ut >= st.start_date) for (const l of st.lines.filter((l: any) => l.pricing === 'metered')) {
          const ov = overlap(uf < st.start_date ? st.start_date : uf, ut, l.from_date, l.to_date); if (!ov || usageBilled.has(`${l.plan_id}|${ov.from}`)) continue;
          const used = r3(usage.filter((u: any) => u.plan_id === l.plan_id && u.d >= ov.from && u.d <= ov.to).reduce((a: number, u: any) => a + u.qty, 0));
          const share = daysIn(ov.from, ov.to) / daysIn(ufull.from, ufull.to); const u = usageAmount(l, used, share, l.price ?? l.plan_price); usageBilled.add(`${l.plan_id}|${ov.from}`);
          if (!(u.amount > 0)) continue;
          items.push({ sub: st.id, sub_line_id: l.id, plan: l, what: 'usage', units: used, from: ov.from, to: ov.to, qty: 1, rate: u.amount, amount: u.amount, disc: 0,
            description: `${l.name}: ${used} ${l.unit_name || 'units'} used${l.included_units ? `, ${r3(l.included_units * share)} included` : ''} ${dmy(ov.from)} to ${dmy(ov.to)} · ${st.number}` });
        }
      }
      if (!st.setup_billed) for (const l of st.lines.filter((l: any) => l.setup_fee > 0 && l.from_date <= p.to && (!l.to_date || l.to_date >= p.from)))
        items.push({ sub: st.id, sub_line_id: l.id, plan: l, what: 'setup', from: null, to: null, qty: 1, rate: l.setup_fee, amount: l.setup_fee, disc: 0, description: `Setup: ${l.name} · ${st.number}` });
      drafts.push({ sub: st, date: p.date, from: p.from, to: p.to, items, renewal });
      st.billed_until = addDays(p.to, 1); st.setup_billed = true; if (cp && st.coupon_left != null) st.coupon_left--;
    }
  }
  return drafts;
}

/** Drafts grouped into invoices: one per customer and date when consolidating, else one per subscription period. */
export function group(drafts: Draft[], consolidate: boolean) {
  const m = new Map<string, Draft[]>();
  for (const d of drafts) { const k = consolidate ? `${d.sub.customer_id}|${d.date}` : `${d.sub.id}|${d.from}`; m.set(k, [...(m.get(k) ?? []), d]); }
  return [...m.values()].map(ds => ({ customer_id: ds[0].sub.customer_id, customer: ds[0].sub.customer, date: ds[0].date, drafts: ds, items: ds.flatMap(d => d.items),
    amount: r2(ds.reduce((a, d) => a + d.items.reduce((b, x) => b + x.amount, 0), 0)) })).sort((a, b) => a.date.localeCompare(b.date) || a.customer.localeCompare(b.customer));
}

export async function settings(db: pg.Pool, c: string) {
  return (await db.query(`select consolidate, auto_run, run_as from sub_setting where company_id = $1`, [c])).rows[0] ?? { consolidate: true, auto_run: true, run_as: null };
}

/** Raise everything due up to `upto`. `as` is who the invoices are made as. */
export async function runBilling(app: FastifyInstance, db: pg.Pool, c: string, upto: string, as: As, user: string | null, auto = false) {
  const B = books(app, db); const set = await settings(db, c); const failed = new Set<string>(); const made: any[] = []; const errors: any[] = [];
  await settle(db, c);
  for (let round = 0; round < 40; round++) {
    // renew terms that ended (so the next period is billed at the new prices)
    for (const d of await simulate(db, c, upto, { perSub: 1, skip: failed })) if (d.renewal) await renew(db, d.sub.id, user);
    const drafts = (await simulate(db, c, upto, { perSub: 1, skip: failed })).filter(d => !d.renewal);
    if (!drafts.length) break;
    for (const g of group(drafts, set.consolidate)) {
      const subs = [...new Set(g.drafts.map(d => d.sub.number))];
      try {
        let bill: any = null;
        if (g.items.length) {
          const inv = await B.salesInvoice(as, { date: g.date, party_id: g.customer_id, ref_no: g.drafts.length === 1 ? g.drafts[0].sub.ref_no : null, narration: `Subscription ${subs.join(', ')} ${dmy(g.drafts[0].from)} to ${dmy(g.drafts[0].to)}`,
            lines: g.items.map(x => ({ item_id: x.plan.item_id, qty: r3(x.qty), rate: x.rate, discount_pct: x.disc || undefined, description: x.description.slice(0, 200) })) });
          bill = { ...inv, bill_id: (await db.query(`insert into sub_bill (company_id, voucher_id, number, kind, date, customer_id, amount, total) values ($1,$2,$3,'invoice',$4,$5,$6,$7) returning id`, [c, inv.id, inv.number, g.date, g.customer_id, g.amount, inv.total])).rows[0].id };
        }
        const cl = await db.connect();
        try { await cl.query('begin');
          if (bill) for (const [i, x] of g.items.entries()) await cl.query(`insert into sub_bill_line (bill_id, subscription_id, sub_line_id, line_no, what, period_from, period_to, qty, rate, amount, units) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
            [bill.bill_id, x.sub, x.sub_line_id, i + 1, x.what, x.from, x.to, r3(x.qty), x.rate, x.amount, x.units ?? null]);
          for (const d of g.drafts) {
            await cl.query(`update sub_subscription set billed_until = $2, setup_billed = setup_billed or $3, coupon_left = case when coupon_left is not null and $4 then greatest(coupon_left - 1, 0) else coupon_left end,
              status = case when status = 'trial' and trial_end < $5 then 'active' else status end where id = $1`, [d.sub.id, addDays(d.to, 1), true, d.items.some(x => x.disc > 0), addDays(d.from, 1)]);
            await event(cl, d.sub.id, 'billed', { from: d.from, to: d.to, invoice: bill?.number ?? null, amount: r2(d.items.reduce((a, x) => a + x.amount, 0)) }, user);
          }
          await cl.query('commit');
        } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
        if (bill) made.push({ id: bill.id, number: bill.number, date: g.date, customer: g.customer, amount: g.amount, total: bill.total, subscriptions: subs, approval: bill.approval ?? null });
      } catch (e: any) { for (const d of g.drafts) failed.add(d.sub.id); errors.push({ customer: g.customer, date: g.date, subscriptions: subs, error: String(e.message).slice(0, 300) }); }
    }
  }
  await settle(db, c);
  await db.query(`insert into sub_run (company_id, upto, auto, invoices, amount, errors, user_id) values ($1,$2,$3,$4,$5,$6,$7)`, [c, upto, auto, made.length, r2(made.reduce((a, x) => a + x.amount, 0)), JSON.stringify(errors), user]);
  return { upto, invoices: made, errors };
}

/** Extend a renewing term by its length; agreed flat and per-unit prices rise by the escalation %. */
export async function renew(db: pg.Pool, id: string, user: string | null) {
  const cl = await db.connect();
  try { await cl.query('begin');
    const s = (await cl.query(`select *, to_char(term_end,'YYYY-MM-DD') te, escalation_pct::float esc from sub_subscription where id = $1 for update`, [id])).rows[0];
    if (!s?.term_end || !s.auto_renew || !s.term_months) { await cl.query('rollback'); return null; }
    const from = addDays(s.te, 1), to = addDays(addMonths(from, s.term_months), -1); const rises: any[] = [];
    if (s.esc > 0) for (const l of (await cl.query(`select sl.*, sl.qty::float qty, sl.price::float price, p.pricing, p.price::float plan_price, p.name from sub_line sl join sub_plan p on p.id = sl.plan_id where sl.subscription_id = $1 and (sl.to_date is null or sl.to_date >= $2) and sl.from_date < $2`, [id, from])).rows) {
      if (!['flat', 'per_unit'].includes(l.pricing)) continue; const np = r2((l.price ?? l.plan_price) * (1 + s.esc / 100));
      await cl.query(`update sub_line set to_date = $2 where id = $1`, [l.id, s.te]);
      await cl.query(`insert into sub_line (subscription_id, plan_id, qty, price, from_date, to_date) values ($1,$2,$3,$4,$5,$6)`, [id, l.plan_id, l.qty, np, from, l.to_date && l.to_date > s.te ? l.to_date : null]);
      rises.push({ plan: l.name, from: l.price ?? l.plan_price, to: np }); }
    await cl.query(`update sub_subscription set term_end = $2 where id = $1`, [id, to]);
    await event(cl, id, 'renewed', { from, to, escalation_pct: s.esc, prices: rises }, user);
    await cl.query('commit'); return { from, to, prices: rises };
  } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
}

export function registerSubsBilling(app: FastifyInstance, db: pg.Pool, opts: { scheduler?: boolean; moduleOn?: (c: string) => Promise<boolean> } = {}) {
  const B = books(app, db);
  app.get('/api/subs/billing/preview', h(async (req) => { const c = companyOf(req); const upto = isDate(req.query?.upto) ? req.query.upto : todayIst(); await settle(db, c);
    const set = await settings(db, c); const gs = group(await simulate(db, c, upto, {}), set.consolidate);
    return { upto, consolidate: set.consolidate, invoices: gs.map(g => ({ customer: g.customer, customer_id: g.customer_id, date: g.date, amount: g.amount, subscriptions: [...new Set(g.drafts.map(d => d.sub.number))],
      renewals: g.drafts.filter(d => d.renewal).map(d => ({ number: d.sub.number, ...d.renewal })), lines: g.items.map(x => ({ description: x.description, qty: r3(x.qty), rate: r2(x.rate), disc: x.disc, amount: x.amount, what: x.what })) })),
      total: r2(gs.reduce((a, g) => a + g.amount, 0)) }; }));
  app.post('/api/subs/billing/run', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const upto = isDate(req.body?.upto) ? req.body.upto : todayIst();
    if (upto > addDays(todayIst(), 31)) throw new Bad('Bill at most a month ahead');
    const r = await runBilling(app, db, c, upto, B.asReq(req), req.user?.id ?? null); await audit(db, req, 'sub_run', c, 'insert', null, { upto, invoices: r.invoices.length }); return r; }));
  app.get('/api/subs/billing/runs', h(async (req) => (await db.query(`select r.id, to_char(r.upto,'YYYY-MM-DD') upto, r.auto, r.invoices, r.amount::float amount, r.errors, r.at, u.name by from sub_run r left join app_user u on u.id = r.user_id where r.company_id = $1 order by r.at desc limit 50`, [companyOf(req)])).rows));
  app.get('/api/subs/bills', h(async (req) => (await db.query(`select b.id, b.voucher_id, b.number, b.kind, to_char(b.date,'YYYY-MM-DD') date, l.name customer, b.amount::float amount, b.total::float total,
      (select string_agg(distinct s.number, ', ') from sub_bill_line bl join sub_subscription s on s.id = bl.subscription_id where bl.bill_id = b.id) subscriptions, v.status
    from sub_bill b join ledger l on l.id = b.customer_id left join voucher v on v.id = b.voucher_id where b.company_id = $1 order by b.date desc, b.created_at desc limit 500`, [companyOf(req)])).rows));
  app.get('/api/subs/settings', h(async (req) => settings(db, companyOf(req))));
  app.put('/api/subs/settings', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    const runAs = b.run_as ? (await db.query(`select u.id from user_company uc join app_user u on u.id = uc.user_id join role r on r.id = uc.role_id where uc.company_id = $1 and u.id = $2 and r.code in ('owner','accountant','sales') and u.status = 'active'`, [c, b.run_as])).rows[0]?.id : null;
    if (b.run_as && !runAs) throw new Bad('Automatic runs need a user of this company who can make sales invoices');
    await db.query(`insert into sub_setting (company_id, consolidate, auto_run, run_as) values ($1,$2,$3,$4) on conflict (company_id) do update set consolidate = $2, auto_run = $3, run_as = $4, updated_at = now()`, [c, b.consolidate !== false, b.auto_run !== false, runAs]);
    await audit(db, req, 'sub_setting', c, 'update', null, b); return settings(db, c); }));

  if (opts.scheduler) {
    const tick = async () => { const on = todayIst();
      const cs = (await db.query(`select distinct s.company_id from sub_subscription s left join sub_setting t on t.company_id = s.company_id where coalesce(t.auto_run, true) and s.billed_until <= $1 and s.status in ('trial','active','paused','cancelled')`, [on])).rows;
      for (const { company_id: c } of cs) {
        if (opts.moduleOn && !(await opts.moduleOn(c))) continue;
        const set = await settings(db, c);
        const u = (await db.query(`select u.id from app_user u join user_company uc on uc.user_id = u.id and uc.company_id = $1 join role r on r.id = uc.role_id
          where u.status = 'active' and r.code in ('owner','accountant','sales') and (u.id = $2 or u.id in (select created_by from sub_subscription where company_id = $1)) order by (u.id = $2) desc nulls last limit 1`, [c, set.run_as])).rows[0];
        if (!u) continue;
        const r = await B.asUser(u.id, c, as => runBilling(app, db, c, on, as, u.id, true)).catch(e => ({ invoices: [], errors: [{ error: String(e.message) }] }));
        if (r.invoices.length || r.errors.length) app.log.info({ company: c, invoices: r.invoices.length, errors: r.errors.length }, 'subscription billing');
      } };
    setTimeout(() => tick().catch(e => app.log.error(e)), 8000).unref(); setInterval(() => tick().catch(e => app.log.error(e)), 3600_000).unref();
  }
}
