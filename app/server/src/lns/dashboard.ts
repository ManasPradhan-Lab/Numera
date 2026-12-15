// LNS-07 dashboard, alerts and Compliance Calendar items: subsidies to claim, waiting with authorities and still to come,
// grants to release, lock-ins ending, conditions due, guarantee fees due, loan applications waiting.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h, todayIst } from '../routes/common.ts';
import { books } from './common.ts';
import { claimList } from './claims.ts';
import { guaranteeList } from './loans.ts';
import { addDays, r2 } from './core.ts';

export function lnsCalendarSource(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  return async (_db: unknown, c: string, from: string, to: string) => {
    const items: any[] = []; const add = (x: any) => { if (x.date >= from && x.date <= to) items.push({ area: 'Loans and Subsidies', auto: true, ...x }); };
    for (const k of await claimList(db, c)) {
      for (const x of k.conditions) if (x.next_due) add({ key: `LNSCON|${x.id}|${x.next_due}`, date: x.next_due, title: `${x.what} (${k.scheme})`, detail: `${k.number} · ${k.kind_name}`, go: 'LSK1' });
      if (k.lock_in_until && ['sanctioned', 'received'].includes(k.status)) add({ key: `LNSLOCK|${k.id}`, date: k.lock_in_until, title: `Lock-in ends: ${k.scheme}`, detail: k.treatment === 'pmegp' ? 'Set the PMEGP margin money off against the loan' : `${k.number} · keep the conditions till this day`, go: 'LSC1' });
      if (k.kind === 'interest_subvention' && k.period_to && ['eligible'].includes(k.status)) add({ key: `LNSSUB|${k.id}`, date: addDays(k.period_to, 30), title: `Claim interest subvention: ${k.scheme}`, detail: `${k.number} · period to ${k.period_to.split('-').reverse().join('-')}`, go: 'LSC1' });
    }
    for (const g of await guaranteeList(db, B, c)) if (g.status === 'active')
      add({ key: `LNSCG|${g.id}|${g.next_year}`, date: g.next_year, title: `${g.scheme} guarantee fee: ${g.lender}`, detail: `₹${g.next_fee.total.toLocaleString('en-IN')} with GST`, go: 'LSG1', status: g.fees.some((f: any) => f.year_from === g.next_year) ? 'done' : undefined });
    return items;
  };
}

export function registerLnsDashboard(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  async function dashboard(c: string) {
    const on = todayIst(); const ks = await claimList(db, c); const gs = await guaranteeList(db, B, c, on);
    const apps = (await db.query(`select status, count(*)::int n, sum(amount)::float a from lns_application where company_id = $1 group by status`, [c])).rows;
    const sum = (xs: any[], f: (x: any) => number) => r2(xs.reduce((t, x) => t + (f(x) || 0), 0));
    const fyFrom = (+on.slice(5, 7) < 4 ? +on.slice(0, 4) - 1 : +on.slice(0, 4)) + '-04-01';
    const conditions = ks.flatMap(k => k.conditions.filter((x: any) => x.next_due).map((x: any) => ({ ...x, claim: k.number, scheme: k.scheme, claim_id: k.id }))).sort((a: any, b: any) => a.next_due < b.next_due ? -1 : 1);
    return { on,
      claims: { eligible: ks.filter(k => k.status === 'eligible').length, eligible_amount: sum(ks.filter(k => k.status === 'eligible'), k => k.claimed),
        waiting: ks.filter(k => ['applied', 'query'].includes(k.status)).length, waiting_amount: sum(ks.filter(k => ['applied', 'query'].includes(k.status)), k => k.claimed),
        to_come: sum(ks.filter(k => ['sanctioned', 'received'].includes(k.status)), k => k.pending), received_fy: sum(ks.flatMap(k => k.moves.filter((m: any) => m.kind === 'receipt' && m.date >= fyFrom)), m => m.amount),
        to_release: sum(ks, k => k.releasable), queries: ks.filter(k => k.status === 'query').length },
      slow: ks.filter(k => k.waiting_days != null && k.waiting_days > 90).map(k => ({ id: k.id, number: k.number, scheme: k.scheme, days: k.waiting_days, claimed: k.claimed })),
      lockins: ks.filter(k => k.lock_in_days != null && k.lock_in_days >= -30 && k.lock_in_days <= 180 && ['sanctioned', 'received'].includes(k.status)).map(k => ({ id: k.id, number: k.number, scheme: k.scheme, until: k.lock_in_until, days: k.lock_in_days, pmegp: k.treatment === 'pmegp', adjusted: !!k.adjust_voucher })),
      conditions: conditions.slice(0, 15), conditions_overdue: conditions.filter((x: any) => x.next_due < on).length,
      guarantees: gs.filter(g => g.status === 'active').map(g => ({ id: g.id, scheme: g.scheme, lender: g.lender, covered: g.covered_amount, fee_pct: g.fee_pct, next_year: g.next_year, days: g.next_due_days, unpaid: g.unpaid_years.length, fee: g.next_fee.total })),
      applications: Object.fromEntries(apps.map((a: any) => [a.status, { n: a.n, amount: a.a }])),
      by_kind: Object.values(ks.reduce((m: any, k) => { const x = m[k.kind] ??= { kind: k.kind_name, n: 0, sanctioned: 0, received: 0 }; x.n++; x.sanctioned += k.sanctioned ?? 0; x.received += k.received; return m; }, {})) };
  }
  app.get('/api/lns/dashboard', h(async (req) => dashboard(companyOf(req))));
  app.get('/api/lns/alerts', h(async (req) => { const d = await dashboard(companyOf(req)); const out: any[] = [];
    const add = (code: string, level: string, n: number, title: string, detail: string, go: string) => { if (n > 0) out.push({ code, level, title, detail, count: n, go }); };
    add('lns_conditions', 'warn', d.conditions_overdue, `${d.conditions_overdue} subsidy condition${d.conditions_overdue > 1 ? 's' : ''} overdue`, d.conditions.filter((x: any) => x.next_due < d.on).slice(0, 3).map((x: any) => `${x.what} (${x.scheme})`).join(', ') + '. A missed certificate can hold back or claw back the subsidy', 'LSK1');
    const cg = d.guarantees.filter((g: any) => g.unpaid > 0 && g.days <= 15);
    add('lns_cg_fee', 'warn', cg.length, `${cg.length} credit guarantee fee${cg.length > 1 ? 's' : ''} due`, cg.map((g: any) => `${g.scheme} ${g.lender} ₹${g.fee}`).join(', ') + '. An unpaid fee ends the guarantee', 'LSG1');
    const pm = d.lockins.filter((l: any) => l.pmegp && l.days <= 0 && !l.adjusted);
    add('lns_pmegp', 'info', pm.length, `PMEGP margin money ready to set off against the loan`, pm.map((l: any) => l.number).join(', '), 'LSC1');
    add('lns_query', 'warn', d.claims.queries, `${d.claims.queries} subsidy claim${d.claims.queries > 1 ? 's have' : ' has'} a query to answer`, 'Answer it to keep the claim alive', 'LSC1');
    add('lns_slow', 'info', d.slow.length, `${d.slow.length} subsidy claim${d.slow.length > 1 ? 's' : ''} waiting more than 90 days`, d.slow.slice(0, 3).map((x: any) => `${x.number} ${x.scheme} (${x.days} days)`).join(', '), 'LSC1');
    add('lns_release', 'info', d.claims.to_release > 0 ? 1 : 0, `Deferred grants to release to income: ₹${d.claims.to_release}`, 'Post the release for the year', 'LSC1');
    add('lns_eligible', 'info', d.claims.eligible, `${d.claims.eligible} subsidy or incentive not yet applied for`, `₹${d.claims.eligible_amount} eligible`, 'LSC1');
    return out; }));
}
