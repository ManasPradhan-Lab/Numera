// Everything ESG works out for one financial year, from ESG entries and from the rest of Numera where it exists:
// emissions (Scope 1, 2 and 3), energy, water, waste, workforce, wages by gender, safety, governance counts and the
// book figures BRSR Core asks for (revenue, days payable, MSME and import share, concentration). Used by the
// inventory, BRSR, scorecard, targets and dashboard routes.
import type pg from 'pg';
import type { EsgDb } from './common.ts';
import { estHours, fyEnd, fyMonths, fyStart, intensity, ltifr, payableDays, prevFy, r2, r4, tonnes, topShare, wasteTotals, waterTotals } from './core.ts';

const q = async (db: pg.Pool, sql: string, args: any[]) => (await db.query(sql, args).catch(() => ({ rows: [] as any[] }))).rows;
const median = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return r2(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2); };
/** Ledgers under the groups with these codes (sub-groups included). */
const TREE = `with recursive g as (select id, code root from account_group where company_id = $1 and code = any($2) union all select a.id, g.root from account_group a join g on a.parent_id = g.id)`;

export async function metrics(db: pg.Pool, E: EsgDb, c: string, fy: string) {
  await E.ensure(c);
  const S = await E.settings(c); const ms = fyMonths(fy), from = fyStart(fy), to = fyEnd(fy);

  // ---------- emissions and energy ----------
  const act = await q(db, `select a.period, a.site_id, s.name site, f.scope, f.category, f.code, f.name, f.unit, f.renewable, sum(a.quantity)::float qty, sum(a.kg)::float kg, sum(a.gj)::float gj, count(*)::int n,
      sum(case when a.status = 'draft' then 1 else 0 end)::int drafts
    from esg_activity a join esg_factor f on f.id = a.factor_id left join esg_site s on s.id = a.site_id where a.company_id = $1 and a.period = any($2)
    group by a.period, a.site_id, s.name, f.scope, f.category, f.code, f.name, f.unit, f.renewable`, [c, ms]);
  const sumKg = (p: (r: any) => boolean) => r4(act.filter(p).reduce((s, r) => s + r.kg, 0));
  const scope1 = tonnes(sumKg(r => r.scope === 1)), scope2 = tonnes(sumKg(r => r.scope === 2)), scope3Act = tonnes(sumKg(r => r.scope === 3));
  const gjTot = r2(act.reduce((s, r) => s + r.gj, 0)), gjRen = r2(act.filter(r => r.renewable).reduce((s, r) => s + r.gj, 0));
  const byFactor = new Map<string, any>(); for (const r of act) { const k = r.code; const x = byFactor.get(k) ?? { code: r.code, name: r.name, scope: r.scope, category: r.category, unit: r.unit, renewable: r.renewable, qty: 0, kg: 0, gj: 0 }; x.qty = r4(x.qty + r.qty); x.kg = r4(x.kg + r.kg); x.gj = r4(x.gj + r.gj); byFactor.set(k, x); }
  const bySite = new Map<string, any>(); for (const r of act) { const k = r.site ?? 'Company level'; const x = bySite.get(k) ?? { site: k, s1: 0, s2: 0, s3: 0, gj: 0 }; x['s' + r.scope] = r4(x['s' + r.scope] + r.kg / 1000); x.gj = r2(x.gj + r.gj); bySite.set(k, x); }
  const byMonth = ms.map(m => { const rs = act.filter(r => r.period === m); return { month: m, s1: tonnes(rs.filter(r => r.scope === 1).reduce((s, r) => s + r.kg, 0)), s2: tonnes(rs.filter(r => r.scope === 2).reduce((s, r) => s + r.kg, 0)), gj: r2(rs.reduce((s, r) => s + r.gj, 0)), entries: rs.reduce((s, r) => s + r.n, 0) }; });
  const monthsWithData = byMonth.filter(m => m.entries > 0).length, drafts = act.reduce((s, r) => s + r.drafts, 0);

  // Scope 3 from spend: debits to mapped ledgers in the year × factor per rupee.
  const spend = await q(db, `select m.category, l.name ledger, f.code, f.kg_per_unit::float kg_per_rupee, sum(bl.dr - bl.cr)::float amount
    from esg_spend_map m join ledger l on l.id = m.ledger_id left join esg_factor f on f.id = m.factor_id join book_line bl on bl.ledger_id = m.ledger_id and bl.company_id = m.company_id
    where m.company_id = $1 and m.category <> 'excluded' and bl.date between $2 and $3 group by m.category, l.name, f.code, f.kg_per_unit order by m.category, l.name`, [c, from, to]);
  for (const s of spend) { s.amount = r2(Math.max(0, s.amount)); s.t = tonnes(s.amount * (s.kg_per_rupee ?? 0)); }
  const s3cats: Record<string, { amount: number; t: number }> = {}; for (const s of spend) { const x = s3cats[s.category] ?? { amount: 0, t: 0 }; x.amount = r2(x.amount + s.amount); x.t = r4(x.t + s.t); s3cats[s.category] = x; }
  for (const r of act.filter(r => r.scope === 3)) { const k = ({ travel: 'c6', freight: 'c4', commute: 'c7' } as Record<string, string>)[r.category] ?? 'c1'; const x = s3cats[k] ?? { amount: 0, t: 0 }; x.t = r4(x.t + r.kg / 1000); s3cats[k] = x; }

  // ---------- workforce (HRMS) ----------
  const emps = await q(db, `select id, gender, department, fixed_term, pf_on, esi_on, to_char(doj,'YYYY-MM-DD') doj, to_char(dol,'YYYY-MM-DD') dol from employee where company_id = $1 and doj <= $3 and (dol is null or dol >= $2)`, [c, from, to]);
  const wd = new Set((S.worker_departments ?? []).map(x => x.toLowerCase()));
  const cls = (e: any) => wd.has(String(e.department ?? '').toLowerCase()) ? 'workers' : 'employees';
  const atEnd = emps.filter(e => !e.dol || e.dol > to), atStart = emps.filter(e => e.doj < from), left = emps.filter(e => e.dol && e.dol >= from && e.dol <= to);
  const count = (a: any[]) => { const o: any = {}; for (const k of ['employees', 'workers']) { const x = a.filter(e => cls(e) === k); o[k] = { male: x.filter(e => e.gender === 'male').length, female: x.filter(e => e.gender === 'female').length, other: x.filter(e => e.gender !== 'male' && e.gender !== 'female').length,
    total: x.length, permanent: x.filter(e => !e.fixed_term).length, other_than_permanent: x.filter(e => e.fixed_term).length }; } return o; };
  const head = count(atEnd), startHead = count(atStart), leavers = count(left);
  const avg = (k: string, g: string) => (startHead[k][g] + head[k][g]) / 2;
  const turnover: any = {}; for (const k of ['employees', 'workers']) { turnover[k] = {}; for (const g of ['male', 'female', 'total']) { const a = avg(k, g); turnover[k][g] = a > 0 ? r2(leavers[k][g] * 100 / a) : null; } }
  const avgAll = (startHead.employees.total + startHead.workers.total + head.employees.total + head.workers.total) / 2;
  const totalHead = head.employees.total + head.workers.total, women = head.employees.female + head.workers.female;
  const pf = atEnd.length ? r2(atEnd.filter(e => e.pf_on).length * 100 / atEnd.length) : null, esi = atEnd.length ? r2(atEnd.filter(e => e.esi_on).length * 100 / atEnd.length) : null;
  const pay = await q(db, `select p.employee_id, e.gender, e.department, sum(p.gross)::float gross from payslip p join payroll_run r on r.id = p.run_id join employee e on e.id = p.employee_id
    where p.company_id = $1 and r.month = any($2) and r.status = 'posted' group by p.employee_id, e.gender, e.department`, [c, ms]);
  const gross = r2(pay.reduce((s, p) => s + p.gross, 0)), grossF = r2(pay.filter(p => p.gender === 'female').reduce((s, p) => s + p.gross, 0));
  const wages = { gross, female: grossF, female_pct: gross > 0 ? r2(grossF * 100 / gross) : null, median_male: median(pay.filter(p => p.gender === 'male').map(p => p.gross)), median_female: median(pay.filter(p => p.gender === 'female').map(p => p.gross)), people: pay.length };
  const trainH = (await q(db, `select coalesce(sum(t.hours),0)::float h, count(*)::int seats from training_seat s join training t on t.id = s.training_id where t.company_id = $1 and s.attended and t.starts_on between $2 and $3`, [c, from, to]))[0] ?? { h: 0, seats: 0 };
  const training = { hours: r2(trainH.h), seats: trainH.seats, per_person: avgAll > 0 ? r2(trainH.h / avgAll) : null };

  // ---------- safety ----------
  const inc = await q(db, `select person, kind, count(*)::int n, sum(days_lost)::float days from esg_safety where company_id = $1 and date between $2 and $3 group by person, kind`, [c, from, to]);
  const k = (kind: string, persons?: string[]) => inc.filter(r => r.kind === kind && (!persons || persons.includes(r.person))).reduce((s, r) => s + r.n, 0);
  const hours = S.hours?.[fy] ?? estHours(avgAll, 8, S.working_days ?? 300);
  const safety = { hours, hours_estimated: S.hours?.[fy] == null, lti: k('lti'), recordable: k('recordable') + k('lti') + k('high_consequence') + k('fatality'), high_consequence: k('high_consequence'), fatalities: k('fatality'),
    near_miss: k('near_miss'), days_lost: r2(inc.reduce((s, r) => s + (r.days ?? 0), 0)), ltifr: ltifr(k('lti') + k('high_consequence') + k('fatality'), hours),
    by_person: Object.fromEntries(['employee', 'worker', 'contractor'].map(p => [p, { lti: k('lti', [p]), recordable: ['lti', 'recordable', 'high_consequence', 'fatality'].reduce((s, x) => s + k(x, [p]), 0), fatalities: k('fatality', [p]), high_consequence: k('high_consequence', [p]) }])) };

  // ---------- commuting estimate (Scope 3 category 7) ----------
  if ((S.commute_km ?? 0) > 0 && avgAll > 0) { const f = await E.factorByCode(c, 'S3COM'); if (f) { const pkm = avgAll * (S.commute_km ?? 0) * 2 * (S.working_days ?? 300); const x = s3cats.c7 ?? { amount: 0, t: 0 }; x.t = r4(x.t + pkm * f.kg_per_unit / 1000); s3cats.c7 = x; } }
  const scope3 = r4(Object.values(s3cats).reduce((s, x) => s + x.t, 0));

  // ---------- water and waste ----------
  const water = waterTotals(await q(db, `select kind, source, treatment, kl::float kl from esg_water where company_id = $1 and period = any($2)`, [c, ms]));
  const stressed = (await q(db, `select coalesce(sum(kl),0)::float kl from esg_water where company_id = $1 and period = any($2) and stressed and kind = 'withdrawal'`, [c, ms]))[0]?.kl ?? 0;
  const waste = wasteTotals(await q(db, `select category, route, tonnes::float tonnes from esg_waste where company_id = $1 and period = any($2)`, [c, ms]));

  // ---------- governance ----------
  const gov = await q(db, `select kind, stakeholder, status, count(*)::int n, coalesce(sum(amount),0)::float amount from esg_gov where company_id = $1 and date between $2 and $3 group by kind, stakeholder, status`, [c, from, to]);
  const pendingOld = await q(db, `select stakeholder, count(*)::int n from esg_gov where company_id = $1 and kind = 'complaint' and status = 'pending' and date < $2 group by stakeholder`, [c, from]);
  const gk = (kind: string) => gov.filter(r => r.kind === kind);
  const complaints: Record<string, { filed: number; pending: number }> = {};
  for (const r of gk('complaint')) { const x = complaints[r.stakeholder ?? 'other'] ?? { filed: 0, pending: 0 }; x.filed += r.n; if (r.status !== 'resolved') x.pending += r.n; complaints[r.stakeholder ?? 'other'] = x; }
  for (const r of pendingOld) { const x = complaints[r.stakeholder ?? 'other'] ?? { filed: 0, pending: 0 }; x.pending += r.n; complaints[r.stakeholder ?? 'other'] = x; }
  const tickets = (await q(db, `select count(*)::int n, count(*) filter (where type = 'complaint')::int complaints, count(*) filter (where type = 'complaint' and status not in ('resolved','closed'))::int open
    from hd_ticket where company_id = $1 and created_at::date between $2 and $3 and merged_into is null`, [c, from, to]))[0] ?? { n: 0, complaints: 0, open: 0 };
  const govSum = { fines: gk('fine').reduce((s, r) => s + r.n, 0), fines_amount: r2(gk('fine').reduce((s, r) => s + r.amount, 0)), corruption: gk('corruption').reduce((s, r) => s + r.n, 0), conflict: gk('conflict').reduce((s, r) => s + r.n, 0),
    cyber: gk('cyber').reduce((s, r) => s + r.n, 0), data_breach: gk('data_breach').reduce((s, r) => s + r.n, 0), green_credits: r2(gk('green_credit').reduce((s, r) => s + r.amount, 0)), recalls: gk('product_recall').reduce((s, r) => s + r.n, 0),
    complaints, helpdesk: tickets };
  const policies = await q(db, `select principle, has_policy, board_ok, web_link, value_chain from esg_policy where company_id = $1 order by principle`, [c]);

  // ---------- books ----------
  const tb = await q(db, `${TREE} select g.root, t.ledger_id, (t.debit - t.credit)::float move, t.closing::float closing from trial_balance($1, $3, $4) t join ledger l on l.id = t.ledger_id join g on g.id = l.group_id`, [c, ['sales', 'pur', 'de', 'ie', 'sc'], from, to]);
  const books_revenue = r2(-tb.filter(r => r.root === 'sales').reduce((s, r) => s + r.move, 0));
  const revenue = S.revenue?.[fy] ?? books_revenue;
  const procured = r2(tb.filter(r => ['pur', 'de', 'ie'].includes(r.root)).reduce((s, r) => s + r.move, 0));
  const payables = r2(Math.max(0, -tb.filter(r => r.root === 'sc').reduce((s, r) => s + r.closing, 0)));
  const party = async (base: string, side: 'cr' | 'dr') => q(db, `select v.party_ledger_id id, l.name, l.msme_type, coalesce(l.currency,'INR') currency, l.gst_treatment, sum(bl.${side})::float amount
    from book_line bl join voucher v on v.id = bl.voucher_id join ledger l on l.id = v.party_ledger_id where bl.company_id = $1 and bl.base_type = $2 and bl.ledger_id = v.party_ledger_id and bl.date between $3 and $4
    group by v.party_ledger_id, l.name, l.msme_type, l.currency, l.gst_treatment having sum(bl.${side}) > 0`, [c, base, from, to]);
  const [buys, sells] = await Promise.all([party('purchase', 'cr'), party('sales', 'dr')]);
  const related = new Set((await q(db, `select ledger_id from supplier_application where company_id = $1 and related and ledger_id is not null`, [c])).map((r: any) => r.ledger_id));
  const buyTot = buys.reduce((s, r) => s + r.amount, 0), sellTot = sells.reduce((s, r) => s + r.amount, 0);
  const pct = (a: number, b: number) => b > 0 ? r2(a * 100 / b) : null;
  const book = { revenue, books_revenue, revenue_typed: S.revenue?.[fy] != null, procured, payables, payable_days: payableDays(payables, procured),
    purchases: r2(buyTot), sales: r2(sellTot), msme_pct: pct(buys.filter(b => b.msme_type).reduce((s, r) => s + r.amount, 0), buyTot),
    india_pct: pct(buys.filter(b => b.currency === 'INR' && b.gst_treatment !== 'overseas').reduce((s, r) => s + r.amount, 0), buyTot),
    top10_purchase_pct: topShare(buys.map(b => b.amount)), top10_sales_pct: topShare(sells.map(b => b.amount)), related_purchase_pct: pct(buys.filter(b => related.has(b.id)).reduce((s, r) => s + r.amount, 0), buyTot),
    suppliers: buys.length, customers: sells.length };

  const ppp = S.ppp_rate ?? null, output = S.output?.[fy] ?? null;
  const I = (v: number) => intensity(v, revenue, ppp, output);
  return {
    fy, months: ms, settings: { ppp_rate: ppp, output_unit: S.output_unit ?? '', output, commute_km: S.commute_km ?? 0 },
    ghg: { scope1, scope2, scope3, scope3_activity: scope3Act, scope12: r4(scope1 + scope2), s3cats, spend, byFactor: [...byFactor.values()], bySite: [...bySite.values()], byMonth, monthsWithData, drafts,
      intensity: I(scope1 + scope2) },
    energy: { gj: gjTot, renewable_gj: gjRen, non_renewable_gj: r2(gjTot - gjRen), renewable_pct: gjTot > 0 ? r2(gjRen * 100 / gjTot) : null, intensity: I(gjTot) },
    water: { ...water, stressed_kl: r2(stressed), intensity: I(water.consumption) },
    waste: { ...waste, intensity: I(waste.total) },
    people: { head, startHead, leavers, turnover, total: totalHead, women, women_pct: totalHead ? r2(women * 100 / totalHead) : null, pf_pct: pf, esi_pct: esi, wages, training, avg: r2(avgAll) },
    safety, gov: govSum, policies, book,
  };
}
export type Metrics = Awaited<ReturnType<typeof metrics>>;
export { prevFy };
