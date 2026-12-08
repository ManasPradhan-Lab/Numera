// LBR-09 labour returns and dues calendar (with filings marked done) and LBR-10 labour code checks and the dashboard.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str, todayIst } from '../routes/common.ts';
import { monthAttendance } from '../routes/hr.ts';
import { LAW, wagesTest, workingDaysAfter, addDays, nextMonthDay, bonusDue, fyOf, isDate, r2 } from './core.ts';
import { type LabDb, dateOrNull, textOrNull } from './common.ts';
import { duties, minWageCheck } from './setup.ts';
import { contractors } from './cases.ts';

export type Due = { key: string; date: string; area: string; title: string; detail: string; go?: string; status?: string; done_on?: string | null; ref?: string | null; auto?: boolean };
const monthsBetween = (from: string, to: string) => { const out: string[] = []; const d = new Date(from.slice(0, 7) + '-01T00:00:00Z'); while (d.toISOString().slice(0, 7) <= to.slice(0, 7)) { out.push(d.toISOString().slice(0, 7)); d.setUTCMonth(d.getUTCMonth() + 1); } return out; };
const mName = (m: string) => new Date(m + '-01T00:00:00Z').toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });

/** Labour dues between two dates: wages, PF, ESI, contractor wages, annual return, bonus, renewals, replies to notices. */
export async function labourDues(db: pg.Pool, c: string, from: string, to: string, today = todayIst()): Promise<Due[]> {
  const items: Due[] = []; const add = (x: Due) => { if (x.date >= from && x.date <= to) items.push(x); };
  const months = monthsBetween(addDays(from, -45), to);
  const hasStaff = (await db.query(`select count(*)::int n from employee where company_id = $1 and (dol is null or dol >= $2)`, [c, from])).rows[0];
  const runs = new Map((await db.query(`select p.month, p.status, to_char(v.date,'YYYY-MM-DD') paid_on,
      exists (select 1 from payslip s where s.run_id = p.id and s.lines @> '[{"code":"PF"}]') pf, exists (select 1 from payslip s where s.run_id = p.id and s.lines @> '[{"code":"ESI"}]') esi
    from payroll_run p left join voucher v on v.id = p.pay_voucher_id where p.company_id = $1 and p.status = 'posted'`, [c])).rows.map((r: any) => [r.month, r]));
  const stat = (await db.query(`select s.kind, s.month, to_char(coalesce(v.date, s.created_at::date),'YYYY-MM-DD') paid_on, s.ref_no from statutory_payment s left join voucher v on v.id = s.voucher_id where s.company_id = $1`, [c])).rows;
  if (hasStaff.n) for (const m of months) {
    const r: any = runs.get(m); const paid = r?.paid_on && r.paid_on <= nextMonthDay(m, LAW.wagePayDay);
    add({ key: `WAGES|${m}`, date: nextMonthDay(m, LAW.wagePayDay), area: 'Labour', title: 'Pay wages', detail: `Wages of ${mName(m)} by the ${LAW.wagePayDay}th (Code on Wages s.17)`, go: 'PY01', auto: !!r?.paid_on, status: r?.paid_on ? 'done' : undefined, done_on: r?.paid_on ?? null, ref: paid ? null : r?.paid_on ? 'paid late' : null });
    // PF and ESI only for months whose posted payroll deducted them.
    for (const [k, t] of [['pf', 'PF ECR and payment'], ['esi', 'ESI contribution']] as [string, string][]) if (r?.[k]) {
      const s = stat.find((x: any) => x.kind === k && x.month === m); add({ key: `${k.toUpperCase()}|${m}`, date: nextMonthDay(m, 15), area: 'Labour', title: t, detail: `For ${mName(m)}`, go: 'STA1', auto: !!s, status: s ? 'done' : undefined, done_on: s?.paid_on ?? null, ref: s?.ref_no ?? null });
    }
  }
  const ks = (await db.query(`select id, name, to_char(licence_valid_to,'YYYY-MM-DD') lv from lab_contractor where company_id = $1 and active`, [c])).rows;
  const km = (await db.query(`select contractor_id, month, wages_due::float, wages_paid::float, principal_paid::float, to_char(paid_on,'YYYY-MM-DD') paid_on from lab_contract_month where company_id = $1`, [c])).rows;
  for (const k of ks) {
    for (const m of months) { const x = km.find((y: any) => y.contractor_id === k.id && y.month === m); const ok = x && x.wages_paid + x.principal_paid >= x.wages_due && x.paid_on;
      add({ key: `CLW|${k.id}|${m}`, date: nextMonthDay(m, LAW.wagePayDay), area: 'Contract labour', title: 'Check contractor paid wages', detail: `${k.name} · ${mName(m)}: wages to contract workers by the ${LAW.wagePayDay}th; if not, we pay and recover`, go: 'LBC1', auto: !!ok, status: ok ? 'done' : undefined, done_on: ok ? x.paid_on : null }); }
    if (k.lv) add({ key: `CLL|${k.id}|${k.lv}`, date: addDays(k.lv, -30), area: 'Contract labour', title: 'Contractor licence renewal', detail: `${k.name}: licence ends ${k.lv}; renewal is applied for 90 to 30 days before`, go: 'LBC1' });
  }
  const y0 = +from.slice(0, 4), y1 = +to.slice(0, 4);
  for (let y = y0; y <= y1 + 1; y++) {
    const feb = new Date(Date.UTC(y, 2, 0)).toISOString().slice(0, 10);
    if (hasStaff.n) add({ key: `OSHAR|${y - 1}`, date: feb, area: 'Labour', title: 'Annual return (OSH Form XVII)', detail: `For calendar year ${y - 1}, on the Shram Suvidha portal`, go: 'LBF1' });
    const fy = `${y - 1}-${String(y % 100).padStart(2, '0')}`;
    const bn = (await db.query(`select status, to_char(paid_on,'YYYY-MM-DD') paid_on from lab_bonus where company_id = $1 and fy = $2 and status <> 'cancelled'`, [c, fy])).rows[0];
    if (hasStaff.n) add({ key: `BONUS|${fy}`, date: bonusDue(fy), area: 'Labour', title: 'Pay bonus', detail: `Bonus for FY ${fy} within 8 months of the year end`, go: 'LBB1', auto: bn?.status === 'paid', status: bn?.status === 'paid' ? 'done' : undefined, done_on: bn?.paid_on ?? null });
  }
  const es = (await db.query(`select id, name, to_char(se_valid_to,'YYYY-MM-DD') se, to_char(factory_valid_to,'YYYY-MM-DD') fl from lab_establishment where company_id = $1 and active`, [c])).rows;
  for (const e of es) { if (e.se) add({ key: `SE|${e.id}|${e.se}`, date: addDays(e.se, -30), area: 'Registrations', title: 'Shops and Establishments renewal', detail: `${e.name}: registration valid to ${e.se}`, go: 'LBE1' });
    if (e.fl) add({ key: `FL|${e.id}|${e.fl}`, date: addDays(e.fl, -30), area: 'Registrations', title: 'Factory licence renewal', detail: `${e.name}: licence valid to ${e.fl}`, go: 'LBE1' }); }
  const ins = (await db.query(`select id, law, what, to_char(reply_due,'YYYY-MM-DD') due, to_char(replied_on,'YYYY-MM-DD') replied, status from lab_inspection where company_id = $1 and reply_due is not null`, [c])).rows;
  for (const i of ins) add({ key: `INS|${i.id}`, date: i.due, area: 'Inspections', title: 'Reply to labour notice', detail: `${i.law}: ${String(i.what).slice(0, 80)}`, go: 'LBA1', auto: i.status !== 'open', status: i.status !== 'open' ? 'done' : undefined, done_on: i.replied });
  const filed = new Map((await db.query(`select key, to_char(done_on,'YYYY-MM-DD') done_on, ref from lab_filing where company_id = $1`, [c])).rows.map((r: any) => [r.key, r]));
  for (const x of items) { const f: any = filed.get(x.key); if (f) { x.status = 'done'; x.done_on = f.done_on; x.ref = f.ref; x.auto = false; }
    if (x.status !== 'done') x.status = x.date < today ? 'overdue' : x.date <= addDays(today, 7) ? 'due_soon' : 'upcoming'; }
  return items.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.title < b.title ? -1 : 1);
}

export type Finding = { key: string; area: string; text: string; count: number; severity: 'high' | 'medium' | 'low'; go: string; items: string[] };
/** Labour code checks across HR, attendance, payroll, exits, contractors and registrations. */
export async function labourChecks(db: pg.Pool, L: LabDb, c: string, today = todayIst()) {
  const F: Finding[] = []; const S = await L.settings(c);
  const chk = (key: string, area: string, text: string, items: string[], severity: Finding['severity'], go: string) => F.push({ key, area, text, count: items.length, severity, go, items: items.slice(0, 50) });
  const lastRun = (await db.query(`select month from payroll_run where company_id = $1 and status = 'posted' order by month desc limit 1`, [c])).rows[0]?.month as string | undefined;
  // Minimum wages and the 50% wages rule, from the last posted payroll.
  if (lastRun) {
    const mw = await minWageCheck(db, L, c, lastRun);
    chk('min_wage', 'Code on Wages', `Pay below the state minimum wage (${lastRun})`, mw.filter(r => r.status === 'below').map(r => `${r.name}: ₹${r.pay} vs ₹${r.min_wage} (${r.skill.replace('_', '-')}, zone ${r.zone})`), 'high', 'LBW1');
    chk('min_wage_rate', 'Code on Wages', 'No minimum wage rate entered for the employee\'s state, zone and skill', mw.filter(r => r.status === 'no_rate').map(r => `${r.name}: state ${r.state_code}, zone ${r.zone}, ${r.skill.replace('_', '-')}`), 'medium', 'LBW1');
    const slips = await L.slips(c, [lastRun]); const ps = await L.people(c, lastRun + '-01', '2999-12-31');
    chk('wage_50', 'Code on Wages', 'Basic + DA below 50% of pay: allowances above half are added back to wages for PF, gratuity and bonus', slips.map((s: any) => ({ s, w: wagesTest(s.lines) })).filter(x => x.w.add_back > 0)
      .map(x => `${ps.find((p: any) => p.id === x.s.employee_id)?.name ?? ''}: basic + DA ${x.w.share}% of ₹${x.w.total}; ₹${x.w.add_back} added back`), 'medium', 'PY01');
  }
  // Wages paid by the 7th, last 6 months.
  const runs = (await db.query(`select p.month, to_char(v.date,'YYYY-MM-DD') paid_on from payroll_run p left join voucher v on v.id = p.pay_voucher_id where p.company_id = $1 and p.status = 'posted' order by p.month desc limit 6`, [c])).rows;
  chk('wage_late', 'Code on Wages', `Wages not paid by the ${LAW.wagePayDay}th of the next month`, runs.filter((r: any) => { const due = nextMonthDay(r.month, LAW.wagePayDay); return r.paid_on ? r.paid_on > due : today > due; })
    .map((r: any) => `${mName(r.month)}: ${r.paid_on ? 'paid ' + r.paid_on : 'not paid yet'} (due ${nextMonthDay(r.month, LAW.wagePayDay)})`), 'high', 'PY01');
  // Full and final within 2 working days.
  const hol = new Set<string>((await db.query(`select to_char(date,'YYYY-MM-DD') d from holiday where company_id = $1`, [c])).rows.map((r: any) => r.d));
  const ex = (await db.query(`select e.name, to_char(x.last_day,'YYYY-MM-DD') last_day, to_char(v.date,'YYYY-MM-DD') paid_on from exit_settlement x join employee e on e.id = x.employee_id left join voucher v on v.id = x.pay_voucher_id
    where x.company_id = $1 and x.status <> 'cancelled' and x.last_day >= $2::date - 365`, [c, today])).rows;
  chk('fnf_late', 'Code on Wages', `Full and final not paid within ${LAW.fnfWorkingDays} working days of the last day`, ex.filter((x: any) => { const due = workingDaysAfter(x.last_day, LAW.fnfWorkingDays, hol); return x.paid_on ? x.paid_on > due : today > due; })
    .map((x: any) => `${x.name}: last day ${x.last_day}, ${x.paid_on ? 'paid ' + x.paid_on : 'not paid'} (due ${workingDaysAfter(x.last_day, LAW.fnfWorkingDays, hol)})`), 'high', 'FNF1');
  // Overtime over the quarterly cap and weeks over 48 hours.
  const q0 = Math.floor((+today.slice(5, 7) - 1) / 3) * 3 + 1; const qMonths = [0, 1, 2].map(k => `${today.slice(0, 4)}-${String(q0 + k).padStart(2, '0')}`).filter(m => m <= today.slice(0, 7));
  const qa = await Promise.all(qMonths.map(m => monthAttendance(db, c, m))); const otBy = new Map<string, { name: string; h: number }>();
  for (const a of qa) for (const r of a.rows) { const o = otBy.get(r.id) ?? { name: r.name, h: 0 }; o.h += r.totals.ot_hours; otBy.set(r.id, o); }
  chk('ot_cap', 'OSH Code', `Overtime above ${S.ot_cap_quarter} hours this quarter`, [...otBy.values()].filter(o => o.h > S.ot_cap_quarter).map(o => `${o.name}: ${r2(o.h)} hours`), 'medium', 'LBR1');
  const wk = (await db.query(`select e.name, date_trunc('week', a.date)::date wk, sum(coalesce(a.worked_min,0) + a.ot_hours * 60)::float mins from attendance a join employee e on e.id = a.employee_id
    where a.company_id = $1 and a.date between $2::date - 35 and $2::date group by 1, 2 having sum(coalesce(a.worked_min,0) + a.ot_hours * 60) > $3::int * 60`, [c, today, LAW.weekHours])).rows;
  chk('week_48', 'OSH Code', `Weeks over ${LAW.weekHours} hours including overtime (last 5 weeks; needs the worker's consent and double pay)`, wk.map((w: any) => `${w.name}: week of ${new Date(w.wk).toISOString().slice(0, 10)}, ${r2(w.mins / 60)} hours`), 'low', 'AT01');
  // Women on night shifts without consent.
  const night = (await db.query(`select distinct e.name from employee e left join lab_profile p on p.employee_id = e.id
    left join roster r on r.employee_id = e.id and r.date between $2::date - 30 and $2::date + 30 join shift s on s.id = coalesce(r.shift_id, e.shift_id)
    where e.company_id = $1 and e.gender = 'female' and (e.dol is null or e.dol >= $2) and not coalesce(p.night_consent,false) and (s.starts < '06:00' or s.ends > '19:00' or s.ends < s.starts)`, [c, today]).catch(() => ({ rows: [] }))).rows;
  chk('night', 'OSH Code', 'Women on night shifts (before 6 am or after 7 pm) without written consent recorded', night.map((n: any) => n.name), 'high', 'LBP1');
  // Records.
  const ps = await L.people(c, today, '2999-12-31');
  chk('appointment', 'OSH Code', 'No appointment letter date recorded', ps.filter((p: any) => !p.appointment_on).map((p: any) => `${p.name} (joined ${p.doj})`), 'medium', 'LBP1');
  chk('details', 'Registers', 'Labour details missing (establishment or father / spouse name) for the registers', ps.filter((p: any) => !p.establishment_id || !p.relative).map((p: any) => p.name), 'low', 'LBP1');
  // Duties that apply but are not in place.
  const d = await duties(db, L, c, today); const on = (k: string) => d.company.duties.find(x => x.key === k)?.applies;
  const missing: string[] = [];
  if (on('creche') && !S.creche_provided) missing.push(`Creche (or ₹${S.creche_allowance} a month per child allowance) for ${d.company.employees + d.company.contract} people`);
  if (on('grievance') && !S.grievance_committee) missing.push('Grievance redressal committee (20 or more workers)');
  if (on('works') && !S.works_committee) missing.push('Works committee (100 or more workers)');
  if (on('standing') && !S.standing_orders) missing.push('Standing orders (300 or more workers)');
  if (on('canteen') && !S.canteen) missing.push('Canteen (100 or more people)');
  if (on('safety') && !S.safety_committee) missing.push('Safety committee (500 or more people in a factory)');
  chk('duties', 'Labour codes', 'Duties that apply by headcount but are not marked in place (Labour Settings)', missing, 'high', 'LBE1');
  // Registrations.
  const es = (await db.query(`select name, kind, se_reg_no, to_char(se_valid_to,'YYYY-MM-DD') se_to, osh_reg_no, factory_licence, to_char(factory_valid_to,'YYYY-MM-DD') fl_to from lab_establishment where company_id = $1 and active`, [c])).rows;
  const reg: string[] = []; if (!es.length && ps.length) reg.push('No establishment set up yet');
  for (const e of es) { if (!e.osh_reg_no && on('osh_reg')) reg.push(`${e.name}: no OSH Code registration number`); if (!e.se_reg_no && e.kind !== 'factory') reg.push(`${e.name}: no Shops and Establishments registration`);
    if (e.se_to && e.se_to < today) reg.push(`${e.name}: S&E registration expired ${e.se_to}`); if (e.kind === 'factory' && !e.factory_licence) reg.push(`${e.name}: no factory licence`); if (e.fl_to && e.fl_to < today) reg.push(`${e.name}: factory licence expired ${e.fl_to}`); }
  chk('registrations', 'Registrations', 'Registrations and licences missing or expired', reg, 'high', 'LBE1');
  // Contract labour.
  const ks = await contractors(db, c, today); chk('contract', 'OSH Code (contract labour)', 'Contractor issues: licence, headcount, wages by the 7th, PF and ESI challans', ks.filter((k: any) => k.active).flatMap((k: any) => k.issues.map((i: string) => `${k.name}: ${i}`)), 'high', 'LBC1');
  // Bonus, gratuity and notices.
  const cur = fyOf(today); const lastFy = `${+cur.slice(0, 4) - 1}-${cur.slice(2, 4)}`;
  const bn = (await db.query(`select status from lab_bonus where company_id = $1 and fy = $2 and status <> 'cancelled'`, [c, lastFy])).rows[0];
  chk('bonus', 'Code on Wages', `Bonus for FY ${lastFy} not paid by ${bonusDue(lastFy)}`, on('bonus') && today > bonusDue(lastFy) && bn?.status !== 'paid' ? [`FY ${lastFy}: ${bn ? bn.status : 'not worked out'}`] : [], 'high', 'LBB1');
  const gr = (await db.query(`select e.name, to_char(x.last_day,'YYYY-MM-DD') last_day, to_char(v.date,'YYYY-MM-DD') paid_on from exit_settlement x join employee e on e.id = x.employee_id left join voucher v on v.id = x.pay_voucher_id
    where x.company_id = $1 and x.status <> 'cancelled' and exists (select 1 from jsonb_array_elements(x.lines) l where l->>'code' = 'GRATUITY' and (l->>'amount')::numeric > 0)`, [c])).rows;
  chk('gratuity', 'Code on Social Security', 'Gratuity not paid within 30 days of leaving', gr.filter((g: any) => g.paid_on ? g.paid_on > addDays(g.last_day, 30) : today > addDays(g.last_day, 30)).map((g: any) => `${g.name}: left ${g.last_day}`), 'high', 'LBG1');
  const ins = (await db.query(`select law, what, to_char(reply_due,'YYYY-MM-DD') due from lab_inspection where company_id = $1 and status = 'open' and reply_due < $2`, [c, today])).rows;
  chk('notices', 'Inspections', 'Replies to labour notices overdue', ins.map((i: any) => `${i.law}: ${String(i.what).slice(0, 60)} (due ${i.due})`), 'high', 'LBA1');
  const passed = F.filter(f => !f.count).length; const weight = { high: 3, medium: 2, low: 1 } as const;
  const tot = F.reduce((a, f) => a + weight[f.severity], 0), ok = F.filter(f => !f.count).reduce((a, f) => a + weight[f.severity], 0);
  return { on: today, last_payroll: lastRun ?? null, score: tot ? Math.round(ok * 100 / tot) : 100, passed, total: F.length, findings: F.sort((a, b) => (b.count ? 1 : 0) - (a.count ? 1 : 0) || weight[b.severity] - weight[a.severity]) };
}

export function registerLabourChecks(app: FastifyInstance, db: pg.Pool, L: LabDb) {
  app.get('/api/labour/dues', h(async (req) => { const today = todayIst(); const from = isDate(req.query?.from) ? req.query.from : addDays(today, -60), to = isDate(req.query?.to) ? req.query.to : addDays(today, 120);
    if (to < from) throw new Bad('The end date is before the start'); return { from, to, items: await labourDues(db, companyOf(req), from, to, today) }; }));
  app.put('/api/labour/filings', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const key = str(b.key, 120); if (!key) throw new Bad('Which return?');
    if (b.done === false) { await db.query(`delete from lab_filing where company_id = $1 and key = $2`, [c, key]); return { ok: true }; }
    const on = dateOrNull(b.done_on, 'Filed on') ?? todayIst();
    await db.query(`insert into lab_filing (company_id, key, done_on, ref, note) values ($1,$2,$3,$4,$5) on conflict (company_id, key) do update set done_on = $3, ref = $4, note = $5`, [c, key, on, textOrNull(b.ref, 80), textOrNull(b.note, 300)]);
    await audit(db, req, 'lab_filing', c, 'update', null, { key, done_on: on }); return { ok: true };
  }));
  app.get('/api/labour/checks', h(async (req) => labourChecks(db, L, companyOf(req))));
  app.get('/api/labour/dashboard', h(async (req) => {
    const c = companyOf(req); const today = todayIst();
    const [chk, dues, d, ks] = await Promise.all([labourChecks(db, L, c, today), labourDues(db, c, addDays(today, -60), addDays(today, 30), today), duties(db, L, c, today), contractors(db, c, today)]);
    const counts = (await db.query(`select (select count(*)::int from lab_establishment where company_id = $1 and active) ests, (select count(*)::int from lab_maternity where company_id = $1 and status = 'open') maternity,
      (select count(*)::int from lab_inspection where company_id = $1 and status = 'open') inspections, (select count(*)::int from lab_accident where company_id = $1 and occurred_at >= now() - interval '365 days') accidents`, [c])).rows[0];
    return { on: today, score: chk.score, issues: chk.findings.filter(f => f.count).length, findings: chk.findings.filter(f => f.count).slice(0, 8), people: d.company.employees, contract: d.company.contract, women: d.company.women,
      contractors: ks.filter((k: any) => k.active).length, ...counts, overdue: dues.filter(x => x.status === 'overdue'), soon: dues.filter(x => x.status === 'due_soon' || x.status === 'upcoming'),
      duties: d.company.duties.filter(x => x.applies) };
  }));
}

/** Labour dues for the Compliance Calendar (CAL1): everything but registrations, which the Licences register carries. Marked
 *  done on the labour screens (auto), so CAL1 only works out overdue and due soon. */
export async function labourCalendar(db: pg.Pool | pg.PoolClient, c: string, from: string, to: string): Promise<Due[]> {
  return (await labourDues(db as pg.Pool, c, from, to)).filter(x => x.area !== 'Registrations')
    .map(x => ({ ...x, area: x.area === 'Labour' ? 'Labour' : `Labour · ${x.area}`, auto: true, status: x.status === 'done' ? 'done' : undefined }));
}
