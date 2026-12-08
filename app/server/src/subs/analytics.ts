// SUB-10 Subscription analytics: MRR and ARR, the month's MRR movement (new, expansion, contraction, churn, reactivation),
// customers and ARPU, logo and revenue churn, net and gross revenue retention over 12 months, trial conversion, plan mix,
// cohorts and renewals due. MRR is the recurring charge of live subscriptions at the agreed price, per month
// (a yearly plan counts one twelfth), before GST and coupons; usage charges are shown apart, as billed.
// A subscription is live on a day when it has started, is past its free trial, is not paused and has not ended.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h, todayIst } from '../routes/common.ts';
import { addDays, addMonths, perPeriod, r2, type Plan } from './calc.ts';
import { renewalValue } from './renewals.ts';
import { settle } from './core.ts';

const monthEnd = (d: string) => addDays(addMonths(d.slice(0, 8) + '01', 1), -1);
const pct = (a: number, b: number) => (b ? r2(a * 100 / b) : null);

export function registerSubsAnalytics(app: FastifyInstance, db: pg.Pool) {
  /** Everything needed to work out MRR on any day, for one company. */
  async function book(c: string) {
    const subs = (await db.query(`select s.id, s.number, s.customer_id, l.name customer, s.status, to_char(s.start_date,'YYYY-MM-DD') start_date, to_char(s.trial_end,'YYYY-MM-DD') trial_end,
        to_char(s.cancel_at,'YYYY-MM-DD') cancel_at, to_char(s.term_end,'YYYY-MM-DD') term_end, s.auto_renew, s.escalation_pct::float escalation_pct, s.period_months, s.term_months, to_char(s.pause_from,'YYYY-MM-DD') pause_from
      from sub_subscription s join ledger l on l.id = s.customer_id where s.company_id = $1`, [c])).rows;
    const lines = (await db.query(`select sl.subscription_id, sl.plan_id, p.name plan, to_char(sl.from_date,'YYYY-MM-DD') from_date, to_char(sl.to_date,'YYYY-MM-DD') to_date, sl.qty::float qty, coalesce(sl.price, p.price)::float price,
        p.pricing, p.tiers, p.period_months from sub_line sl join sub_plan p on p.id = sl.plan_id join sub_subscription s on s.id = sl.subscription_id where s.company_id = $1 and p.pricing <> 'metered'`, [c])).rows;
    const ev = (await db.query(`select e.subscription_id, e.kind, e.detail, e.at from sub_event e join sub_subscription s on s.id = e.subscription_id where s.company_id = $1 and e.kind in ('paused','resumed') order by e.at`, [c])).rows;
    // pause spans [from, resumed on): from the events, and the one still running
    const pauses = new Map<string, { from: string; to: string | null }[]>();
    for (const e of ev) { const l = pauses.get(e.subscription_id) ?? []; pauses.set(e.subscription_id, l);
      if (e.kind === 'paused' && e.detail?.from) l.push({ from: e.detail.from, to: null }); else if (e.kind === 'resumed' && l.length && !l[l.length - 1].to) l[l.length - 1].to = e.detail?.on ?? null; }
    for (const s of subs) { const l = pauses.get(s.id) ?? []; if (s.pause_from && !l.some(p => p.from === s.pause_from && !p.to)) l.push({ from: s.pause_from, to: null }); pauses.set(s.id, l); }
    const bySub = new Map<string, any[]>(); for (const l of lines) { const x = bySub.get(l.subscription_id) ?? []; x.push(l); bySub.set(l.subscription_id, x); }
    const live = (s: any, d: string) => s.start_date <= d && !(s.trial_end && d <= s.trial_end) && !(s.cancel_at && d >= s.cancel_at)
      && !(s.status === 'expired' && s.term_end && d > s.term_end) && !(pauses.get(s.id) ?? []).some(p => p.from <= d && (!p.to || d < p.to));
    const mrrOf = (s: any, d: string) => !live(s, d) ? 0 : r2((bySub.get(s.id) ?? []).filter(l => l.from_date <= d && (!l.to_date || l.to_date >= d)).reduce((a, l) => a + perPeriod(l as Plan, l.qty, 1, l.price), 0));
    /** MRR of each customer on a day. */
    const byCustomer = (d: string) => { const m = new Map<string, number>(); for (const s of subs) { const v = mrrOf(s, d); if (v) m.set(s.customer_id, r2((m.get(s.customer_id) ?? 0) + v)); } return m; };
    return { subs, lines, live, mrrOf, byCustomer };
  }

  app.get('/api/subs/analytics', h(async (req) => {
    const c = companyOf(req); await settle(db, c); const on = todayIst(); const q: any = req.query || {};
    const months = Math.min(36, Math.max(3, Math.round(Number(q.months) || 12)));
    const B = await book(c);
    // month ends, oldest first, the last one being today
    const ends: string[] = []; for (let k = months; k >= 1; k--) ends.push(monthEnd(addMonths(on.slice(0, 8) + '01', -k))); ends.push(on);
    const snaps = ends.map(d => ({ d, m: B.byCustomer(d) }));
    const ever = new Set<string>();   // customers with MRR at an earlier month end, for reactivation
    for (const [cust] of snaps[0].m) ever.add(cust);
    const trend: any[] = [];
    for (let k = 1; k < snaps.length; k++) {
      const a = snaps[k - 1].m, b = snaps[k].m; const mv = { new: 0, expansion: 0, contraction: 0, churn: 0, reactivation: 0, new_n: 0, churn_n: 0 };
      for (const [cust, v] of b) { const was = a.get(cust) ?? 0;
        if (!was) { if (ever.has(cust)) mv.reactivation += v; else { mv.new += v; mv.new_n++; } }
        else if (v > was) mv.expansion += v - was; else if (v < was) mv.contraction += was - v; }
      for (const [cust, was] of a) if (!b.has(cust)) { mv.churn += was; mv.churn_n++; }
      for (const [cust] of b) ever.add(cust);
      const start = [...a.values()].reduce((x, y) => x + y, 0), end = [...b.values()].reduce((x, y) => x + y, 0);
      trend.push({ month: snaps[k].d.slice(0, 7), as_on: snaps[k].d, mrr: r2(end), customers: b.size, arpu: b.size ? r2(end / b.size) : 0,
        new: r2(mv.new), expansion: r2(mv.expansion), contraction: r2(mv.contraction), churn: r2(mv.churn), reactivation: r2(mv.reactivation), new_customers: mv.new_n, lost_customers: mv.churn_n,
        logo_churn_pct: pct(mv.churn_n, a.size), revenue_churn_pct: pct(mv.churn + mv.contraction, start), net_new: r2(end - start) });
    }
    const now = snaps[snaps.length - 1].m; const mrr = r2([...now.values()].reduce((x, y) => x + y, 0));
    // retention over 12 months: customers live a year ago, what they pay now against then
    const yearAgo = B.byCustomer(addMonths(on, -12)); let then = 0, nowNrr = 0, nowGrr = 0;
    for (const [cust, v] of yearAgo) { const n = now.get(cust) ?? 0; then += v; nowNrr += n; nowGrr += Math.min(n, v); }
    // trials that ended in the last 90 days: converted if live the day after
    const trials = B.subs.filter(s => s.trial_end && s.trial_end < on && s.trial_end >= addDays(on, -90));
    const converted = trials.filter(s => B.live(s, addDays(s.trial_end, 1))).length;
    // plan mix today
    const mix = new Map<string, { plan: string; mrr: number; subs: Set<string> }>();
    for (const s of B.subs) { if (!B.live(s, on)) continue;
      for (const l of B.lines.filter(l => l.subscription_id === s.id && l.from_date <= on && (!l.to_date || l.to_date >= on))) { const x = mix.get(l.plan_id) ?? { plan: l.plan, mrr: 0, subs: new Set() }; x.mrr += perPeriod(l as Plan, l.qty, 1, l.price); x.subs.add(s.id); mix.set(l.plan_id, x); } }
    // cohorts: subscriptions by the month they started, and how many are live at each later month end
    const cohorts: any[] = []; const firstMonth = ends[0].slice(0, 7);
    const byStart = new Map<string, any[]>(); for (const s of B.subs) { const m = s.start_date.slice(0, 7); if (m < firstMonth) continue; const x = byStart.get(m) ?? []; x.push(s); byStart.set(m, x); }
    for (const [m, list] of [...byStart].sort()) { const after = ends.filter(d => d.slice(0, 7) >= m);
      cohorts.push({ month: m, started: list.length, live: after.map(d => list.filter(s => B.live(s, d) || (s.trial_end && d <= s.trial_end && !(s.cancel_at && d >= s.cancel_at))).length) }); }
    // usage billed by month (not in MRR)
    const usage = (await db.query(`select to_char(b.date,'YYYY-MM') as month, sum(bl.amount)::float amount from sub_bill_line bl join sub_bill b on b.id = bl.bill_id
      where b.company_id = $1 and bl.what = 'usage' and b.date >= $2 group by 1 order by 1`, [c, ends[0]])).rows;
    // renewals due
    const due = (days: number) => B.subs.filter(s => ['active', 'trial'].includes(s.status) && s.term_end && s.term_end >= on && s.term_end <= addDays(on, days) && !s.cancel_at);
    const dueVal = (list: any[]) => r2(list.reduce((a, s) => a + renewalValue({ ...s, lines: B.lines.filter(l => l.subscription_id === s.id && !l.to_date) }), 0));
    const top = [...now].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([cust, v]) => ({ customer: B.subs.find(s => s.customer_id === cust)?.customer, mrr: v, share_pct: pct(v, mrr) }));
    return { as_on: on, summary: { mrr, arr: r2(mrr * 12), customers: now.size, arpu: now.size ? r2(mrr / now.size) : 0,
        live: B.subs.filter(s => B.live(s, on)).length, in_trial: B.subs.filter(s => s.trial_end && on <= s.trial_end && s.start_date <= on && !(s.cancel_at && on >= s.cancel_at)).length,
        nrr_pct: pct(nowNrr, then), grr_pct: pct(nowGrr, then), customers_year_ago: yearAgo.size,
        trials_ended_90: trials.length, trials_converted_90: converted, trial_conversion_pct: pct(converted, trials.length),
        renewals_30: due(30).length, renewals_30_value: dueVal(due(30)), renewals_90: due(90).length, renewals_90_value: dueVal(due(90)),
        avg_logo_churn_pct: trend.length ? r2(trend.reduce((a, t) => a + (t.logo_churn_pct ?? 0), 0) / trend.length) : null },
      trend, mix: [...mix.values()].map(x => ({ plan: x.plan, mrr: r2(x.mrr), subscriptions: x.subs.size, share_pct: pct(x.mrr, mrr) })).sort((a, b) => b.mrr - a.mrr),
      cohorts, cohort_ends: ends.map(d => d.slice(0, 7)), usage, top };
  }));
}
