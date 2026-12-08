// SUB-08 Revenue recognition (Ind AS 115 / AS 9: revenue from services over the period the service is given). An invoice
// raised in advance credits income in full; at each month end the part for days after that date is moved to "Income
// Received in Advance" (a current liability) by one journal that trues up the balance: Dr income / Cr deferred when it
// grows, the reverse when it falls. GST is untouched (it follows the invoice). Credit notes reduce what is deferred.
// Subscriptions billed in arrears show "unbilled revenue" (service given, not yet invoiced) on the report only.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, todayIst } from '../routes/common.ts';
import { books } from './books.ts';
import { addDays, addMonths, daysIn, fraction, isDate, overlap, periodOf, perPeriod, r2, type Plan } from './calc.ts';
import { loadSub } from './core.ts';

/** Part of `amount` for [pf, pt] that falls after `asOn`. */
export const deferredPart = (amount: number, pf: string, pt: string, asOn: string) => { const ov = overlap(pf, pt, addDays(asOn, 1), null); return ov ? r2(amount * daysIn(ov.from, ov.to) / daysIn(pf, pt)) : 0; };
const monthEnd = (d: string) => addDays(addMonths(d.slice(0, 8) + '01', 1), -1);

export function registerSubsRevRec(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  const settings = async (c: string) => (await db.query(`select revrec, deferred_ledger_id from sub_setting where company_id = $1`, [c])).rows[0] ?? { revrec: false, deferred_ledger_id: null };
  /** Every billed line with a service period, as on a date: billed, deferred after it, by subscription and income ledger. */
  const schedule = async (c: string, asOn: string) => {
    const rows = (await db.query(`select bl.subscription_id, s.number, l.name customer, b.voucher_id, b.number bill, b.kind, bl.what, bl.amount::float amount, to_char(bl.period_from,'YYYY-MM-DD') pf, to_char(bl.period_to,'YYYY-MM-DD') pt
      from sub_bill_line bl join sub_bill b on b.id = bl.bill_id join sub_subscription s on s.id = bl.subscription_id join ledger l on l.id = s.customer_id join voucher v on v.id = b.voucher_id
      where b.company_id = $1 and b.date <= $2 and v.status = 'posted' and bl.period_from is not null`, [c, asOn])).rows;
    const income = new Map<string, string | undefined>();
    for (const r of rows) { if (!income.has(r.voucher_id)) income.set(r.voucher_id, await B.incomeLedgerOf(r.voucher_id)); r.ledger_id = income.get(r.voucher_id); r.deferred = deferredPart(r.amount, r.pf, r.pt, asOn); }
    return rows; };
  /** Service given up to `asOn` but not yet invoiced, for subscriptions billed in arrears. */
  const unbilled = async (c: string, asOn: string) => {
    const out: any[] = [];
    for (const { id } of (await db.query(`select id from sub_subscription where company_id = $1 and bill_timing = 'arrears' and billed_until <= $2`, [c, asOn])).rows) {
      const s = await loadSub(db, c, id); let from = s.billed_until; let amt = 0; let n = 0;
      const stop = [asOn, s.cancel_at ? addDays(s.cancel_at, -1) : null, s.pause_from ? addDays(s.pause_from, -1) : null, !s.auto_renew ? s.term_end : null].filter(Boolean).sort()[0] as string;
      while (from <= stop && n++ < 40) { const full = periodOf(from, s.anchor_date, s.period_months, s.align); const to = full.to < stop ? full.to : stop;
        for (const l of s.lines) { const ov = overlap(from, to, l.from_date, l.to_date); if (ov) amt += perPeriod(l as Plan, l.qty, s.period_months, l.price ?? l.plan_price) * fraction(ov.from, ov.to, full); }
        from = addDays(to, 1); }
      if (amt > 0.004) out.push({ subscription_id: id, number: s.number, customer: s.customer, from: s.billed_until, to: stop, amount: r2(amt) }); }
    return out; };

  app.get('/api/subs/revrec', h(async (req) => { const c = companyOf(req); const asOn = isDate(req.query?.on) ? req.query.on : todayIst(); const rows = await schedule(c, asOn);
    const subs = new Map<string, any>(); for (const r of rows) { const x = subs.get(r.subscription_id) ?? { subscription_id: r.subscription_id, number: r.number, customer: r.customer, billed: 0, deferred: 0 }; x.billed += r.amount; x.deferred += r.deferred; subs.set(r.subscription_id, x); }
    const list = [...subs.values()].map(x => ({ ...x, billed: r2(x.billed), deferred: r2(x.deferred), recognised: r2(x.billed - x.deferred) })).sort((a, b) => b.deferred - a.deferred);
    // the next 12 months: when today's deferred revenue becomes income
    const waterfall: { month: string; amount: number }[] = []; let m = addDays(asOn, 1);
    for (let i = 0; i < 12; i++) { const me = monthEnd(m); waterfall.push({ month: m.slice(0, 7), amount: r2(rows.reduce((a, r) => { const ov = overlap(r.pf, r.pt, m, me); return a + (ov && r.deferred ? r.amount * daysIn(ov.from, ov.to) / daysIn(r.pf, r.pt) : 0); }, 0)) }); m = addDays(me, 1); }
    const later = r2(rows.reduce((a, r) => a + r.deferred, 0) - waterfall.reduce((a, w) => a + w.amount, 0));
    const posted = (await db.query(`select to_char(r.month_end,'YYYY-MM-DD') month_end, r.total::float total, v.number voucher, r.voucher_id, r.at, u.name by from sub_revrec r left join voucher v on v.id = r.voucher_id left join app_user u on u.id = r.user_id where r.company_id = $1 order by r.month_end desc`, [c])).rows;
    const ub = await unbilled(c, asOn);
    return { on: asOn, settings: await settings(c), list, waterfall, later: later > 0.004 ? later : 0, unbilled: ub, posted,
      totals: { billed: r2(list.reduce((a, x) => a + x.billed, 0)), deferred: r2(list.reduce((a, x) => a + x.deferred, 0)), recognised: r2(list.reduce((a, x) => a + x.recognised, 0)), unbilled: r2(ub.reduce((a, x) => a + x.amount, 0)) } }; }));

  app.put('/api/subs/revrec/settings', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const on = req.body?.revrec === true;
    const led = on ? (await settings(c)).deferred_ledger_id ?? await B.ledgerFor(c, 'sub_deferred', 'Income Received in Advance', 'cl') : (await settings(c)).deferred_ledger_id;
    await db.query(`insert into sub_setting (company_id, revrec, deferred_ledger_id) values ($1,$2,$3) on conflict (company_id) do update set revrec = $2, deferred_ledger_id = $3, updated_at = now()`, [c, on, led]);
    await audit(db, req, 'sub_setting', c, 'update', null, { revrec: on }); return settings(c); }));

  /** Post the month-end true-up journal. Months go in order; a month is posted once (cancel its journal to redo it). */
  app.post('/api/subs/revrec/post', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const asOn = isDate(req.body?.month_end) ? req.body.month_end : null;
    if (!asOn) throw new Bad('Give the month end'); if (asOn > todayIst()) throw new Bad('That date has not come yet');
    const set = await settings(c); if (!set.revrec || !set.deferred_ledger_id) throw new Bad('Switch on revenue recognition first');
    // a cancelled journal frees its month
    await db.query(`delete from sub_revrec r using voucher v where r.company_id = $1 and v.id = r.voucher_id and v.status <> 'posted'`, [c]);
    if ((await db.query(`select 1 from sub_revrec where company_id = $1 and month_end >= $2`, [c, asOn])).rowCount) throw new Bad('That month, or a later one, is already posted');
    const prev = (await db.query(`select deferred from sub_revrec where company_id = $1 order by month_end desc limit 1`, [c])).rows[0]?.deferred ?? {};
    const now: Record<string, number> = {}; for (const r of await schedule(c, asOn)) if (r.ledger_id && r.deferred) now[r.ledger_id] = r2((now[r.ledger_id] ?? 0) + r.deferred);
    const lines: any[] = []; let net = 0;
    for (const l of new Set([...Object.keys(prev), ...Object.keys(now)])) { const d = r2((now[l] ?? 0) - (prev[l] ?? 0)); if (Math.abs(d) < 0.005) continue; net = r2(net + d); lines.push(d > 0 ? { ledger_id: l, dr: d } : { ledger_id: l, cr: -d }); }
    let v: any = null;
    if (lines.length && Math.abs(net) >= 0.005) { lines.push(net > 0 ? { ledger_id: set.deferred_ledger_id, cr: net } : { ledger_id: set.deferred_ledger_id, dr: -net });
      v = await B.journal(B.asReq(req), { date: asOn, narration: `Subscription revenue deferred to later months as on ${asOn.split('-').reverse().join('-')} (Ind AS 115)`, lines }); }
    else if (lines.length) { lines.length = 0; }
    const total = r2(Object.values(now).reduce((a, x) => a + x, 0));
    await db.query(`insert into sub_revrec (company_id, month_end, deferred, total, voucher_id, user_id) values ($1,$2,$3,$4,$5,$6)`, [c, asOn, JSON.stringify(now), total, v?.id ?? null, req.user?.id]);
    await audit(db, req, 'sub_revrec', c, 'insert', null, { month_end: asOn, total, change: net }); return { month_end: asOn, deferred: total, change: net, voucher: v }; }));
}
