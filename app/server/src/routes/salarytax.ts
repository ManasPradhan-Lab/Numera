// HR-04 TDS on salary (Income-tax Act 2025, tax year 2026-27 onwards) and the salary TDS certificate (Form 130) and
// quarterly statement (Form 138). Each month's TDS = (tax on the estimated salary for the year − tax already deducted) ÷
// months left, worked out on the payslip. The regime is the employee's choice (new by default).
// New regime: nil to 4 lakh, then 5/10/15/20/25/30% in 4-lakh steps; standard deduction 75,000; rebate up to 60,000
// when income is 12 lakh or less, with marginal relief above; surcharge 10/15/25% above 50 lakh/1 crore/2 crore; cess 4%.
// Old regime: 2.5 lakh nil (3 lakh at 60, 5 lakh at 80), 5/20/30%; standard deduction 50,000; professional tax;
// HRA exemption; Chapter VI-A deductions (80C with employee PF up to 1.5 lakh, 80D, 80CCD(1B)); home-loan interest up to 2 lakh;
// rebate 12,500 up to 5 lakh; surcharge up to 37%.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h } from './common.ts';
import { setting } from './settings.ts';
import { statutoryHooks, monthName, type SlipLine } from './payroll.ts';
import { yearStart } from './hr.ts';

type Db = pg.Pool | pg.PoolClient;
const r0 = (n: number) => Math.round(n);
const isMonth = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const monthEnd = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const fyOf = (month: string) => yearStart(month + '-01');                          // 'YYYY-04-01'
const fyMonths = (ys: string) => Array.from({ length: 12 }, (_, i) => { const y = +ys.slice(0, 4) + (i >= 9 ? 1 : 0); return `${y}-${String((i + 3) % 12 + 1).padStart(2, '0')}`; });
const ageOn = (dob: string | null, d: string) => { if (!dob) return 0; let a = +d.slice(0, 4) - +dob.slice(0, 4); if (d.slice(5) < dob.slice(5)) a--; return a; };

const slabTax = (income: number, slabs: [number, number][]) => { let tax = 0, low = 0; for (const [upto, rate] of slabs) { if (income > low) tax += (Math.min(income, upto) - low) * rate; low = upto; } return tax; };
const NEW: [number, number][] = [[400000, 0], [800000, 0.05], [1200000, 0.10], [1600000, 0.15], [2000000, 0.20], [2400000, 0.25], [Infinity, 0.30]];
const OLD = (age: number): [number, number][] => [[age >= 80 ? 500000 : age >= 60 ? 300000 : 250000, 0], ...(age >= 80 ? [] : [[500000, 0.05]] as [number, number][]), [1000000, 0.20], [Infinity, 0.30]];

export type Decl = { rent_month?: number; metro?: boolean; sec80c?: number; sec80d?: number; sec80ccd1b?: number; home_loan_interest?: number; other_income?: number; prev_income?: number; prev_tds?: number; prev_pt?: number };
export type Annual = { gross: number; taxable: number; basic: number; hra: number; pf: number; pt: number };

/** Tax for the year on salary (plus other income declared), with each step shown. */
export function taxFor(regime: 'new' | 'old', age: number, a: Annual, d: Decl) {
  const n = (v: unknown) => Math.max(0, Number(v) || 0);
  const salary = a.taxable + n(d.prev_income); const exempt: [string, number][] = []; const ded: [string, number][] = [];
  if (regime === 'old' && a.hra > 0 && n(d.rent_month) > 0) {
    const rent = n(d.rent_month) * 12; const hraEx = Math.max(0, Math.min(a.hra, rent - a.basic * 0.10, a.basic * (d.metro ? 0.5 : 0.4)));
    if (hraEx) exempt.push(['House rent allowance', r0(hraEx)]);
  }
  ded.push(['Standard deduction', Math.min(regime === 'new' ? 75000 : 50000, salary)]);
  if (regime === 'old') { const pt = Math.min(5000, a.pt + n(d.prev_pt)); if (pt) ded.push(['Professional tax', pt]); }
  const fromSalary = Math.max(0, salary - exempt.reduce((x, [, v]) => x + v, 0) - ded.reduce((x, [, v]) => x + v, 0));
  const house = regime === 'old' ? -Math.min(200000, n(d.home_loan_interest)) : 0;
  const gti = Math.max(0, fromSalary + house + n(d.other_income));
  const via: [string, number][] = [];
  if (regime === 'old') {
    const c80 = Math.min(150000, n(d.sec80c) + a.pf); if (c80) via.push(['80C (incl. employee PF)', c80]);
    const d80 = Math.min(100000, n(d.sec80d)); if (d80) via.push(['80D health insurance', d80]);
    const nps = Math.min(50000, n(d.sec80ccd1b)); if (nps) via.push(['80CCD(1B) NPS', nps]);
  }
  const total = Math.round(Math.max(0, gti - via.reduce((x, [, v]) => x + v, 0)) / 10) * 10;   // rounded to 10
  const base = slabTax(total, regime === 'new' ? NEW : OLD(age));
  let rebate = 0;
  if (regime === 'new') { if (total <= 1200000) rebate = Math.min(base, 60000); else if (base > total - 1200000) rebate = base - (total - 1200000); }
  else if (total <= 500000) rebate = Math.min(base, 12500);
  const afterRebate = base - rebate;
  const sr = total > 50000000 && regime === 'old' ? 0.37 : total > 20000000 ? 0.25 : total > 10000000 ? 0.15 : total > 5000000 ? 0.10 : 0;
  const surcharge = afterRebate * sr; const cess = (afterRebate + surcharge) * 0.04;
  return { regime, age, salary, exempt, deductions: ded, income_from_salary: fromSalary, house_property: house, other_income: n(d.other_income), gross_total_income: gti, chapter_via: via,
    total_income: total, tax_on_income: r0(base), rebate: r0(rebate), surcharge: r0(surcharge), cess: r0(cess), tax: r0(afterRebate + surcharge + cess) };
}

/** Year's figures for an employee from posted payslips before a month, plus this month's lines and the rest projected. */
async function yearFigures(db: Db, c: string, empId: string, month: string, thisLines: SlipLine[] | null) {
  const ys = fyOf(month); const months = fyMonths(ys); const idx = months.indexOf(month);
  const past = (await db.query(`select p.month, s.lines from payslip s join payroll_run p on p.id = s.run_id where s.employee_id = $1 and p.status = 'posted' and p.month >= $2 and p.month < $3`, [empId, months[0], month])).rows;
  const sum = (lines: any[], f: (l: any) => boolean, key = 'amount') => lines.filter(f).reduce((a, l) => a + (Number(l[key]) || 0), 0);
  const isTaxable = (l: any) => l.kind === 'earning' && l.taxable !== false;
  const acc: Annual & { tds: number } = { gross: 0, taxable: 0, basic: 0, hra: 0, pf: 0, pt: 0, tds: 0 };
  const addLines = (L: any[], k = 1, key = 'amount') => { acc.gross += k * sum(L, l => l.kind === 'earning', key); acc.taxable += k * sum(L, isTaxable, key); acc.basic += k * sum(L, l => ['BASIC', 'DA'].includes(l.code), key);
    acc.hra += k * sum(L, l => l.code === 'HRA', key); acc.pf += k * sum(L, l => l.code === 'PF', key); acc.pt += k * sum(L, l => l.code === 'PT', key); };
  for (const p of past) { addLines(p.lines); acc.tds += sum(p.lines, l => l.code === 'TDS'); }
  const left = 12 - idx;                                                          // months from this one to March
  if (thisLines) {
    addLines(thisLines);
    const regular = thisLines.filter(l => !['OT', 'ADD', 'DED'].includes(l.code) && l.kind !== 'employer');
    addLines(regular, left - 1, 'full');                                           // the rest of the year at the full monthly rate
  }
  return { ys, months, idx, left, acc };
}

async function declOf(db: Db, empId: string, ys: string): Promise<Decl> {
  return (await db.query('select items from tax_declaration where employee_id = $1 and year_start = $2', [empId, ys])).rows[0]?.items ?? {};
}

/** The TDS line for a payslip. */
export async function salaryTds(db: Db, c: string, emp: any, month: string, lines: SlipLine[]): Promise<SlipLine[]> {
  const e = (await db.query(`select tax_regime, to_char(dob,'YYYY-MM-DD') dob from employee where id = $1`, [emp.id])).rows[0]; if (!e) return [];
  const { ys, left, acc } = await yearFigures(db, c, emp.id, month, lines);
  const d = await declOf(db, emp.id, ys);
  const t = taxFor(e.tax_regime, ageOn(e.dob, ys), acc, d);
  const due = t.tax - acc.tds - (Number(d.prev_tds) || 0);
  const amt = Math.max(0, r0(due / Math.max(1, left)));
  return amt > 0 ? [{ code: 'TDS', name: 'Income Tax (TDS)', kind: 'deduction', full: amt, amount: amt, auto: true, base: t.tax }] : [];
}
statutoryHooks.push(salaryTds);

function addAnnual(acc: Annual, lines: any[]) { for (const l of lines) { if (l.kind === 'earning') { acc.gross += l.amount; if (l.taxable !== false) acc.taxable += l.amount; if (['BASIC', 'DA'].includes(l.code)) acc.basic += l.amount; if (l.code === 'HRA') acc.hra += l.amount; } if (l.code === 'PF') acc.pf += l.amount; if (l.code === 'PT') acc.pt += l.amount; } }
const QUARTERS = [['Q1', 'April to June'], ['Q2', 'July to September'], ['Q3', 'October to December'], ['Q4', 'January to March']];

export function registerSalaryTax(app: FastifyInstance, db: pg.Pool) {
  // Declarations and the projected tax for each employee for a year.
  app.get('/api/payroll/tax', h(async (req) => {
    const c = companyOf(req); const month = isMonth(req.query?.month) ? req.query.month : new Date().toISOString().slice(0, 7); const ys = fyOf(month);
    const emps = (await db.query(`select id, code, name, pan, tax_regime, to_char(dob,'YYYY-MM-DD') dob from employee where company_id = $1 and doj <= $3 and (dol is null or dol >= $2) order by name`, [c, ys, monthEnd(month)])).rows;
    const out = [];
    for (const e of emps) {
      const d = await declOf(db, e.id, ys);
      const last = (await db.query(`select s.lines, p.month from payslip s join payroll_run p on p.id = s.run_id where s.employee_id = $1 and p.status = 'posted' and p.month <= $2 order by p.month desc limit 1`, [e.id, month])).rows[0];
      const acc: Annual = { gross: 0, taxable: 0, basic: 0, hra: 0, pf: 0, pt: 0 };
      for (const p of (await db.query(`select s.lines from payslip s join payroll_run p on p.id = s.run_id where s.employee_id = $1 and p.status = 'posted' and p.month >= $2 and p.month <= $3`, [e.id, fyMonths(ys)[0], fyMonths(ys)[11]])).rows) addAnnual(acc, p.lines);
      // projection: posted months + latest payslip's full monthly pay for the months not yet paid
      const paidMonths = (await db.query(`select count(*)::int n from payslip s join payroll_run p on p.id = s.run_id where s.employee_id = $1 and p.status = 'posted' and p.month >= $2 and p.month <= $3`, [e.id, fyMonths(ys)[0], fyMonths(ys)[11]])).rows[0].n;
      const proj = { ...acc }; const regular = (last?.lines ?? []).filter((l: any) => !['OT', 'ADD', 'DED'].includes(l.code) && l.kind !== 'employer');
      const restMonths = last && fyMonths(ys).includes(last.month) ? 11 - fyMonths(ys).indexOf(last.month) : 0;
      for (const l of regular) { const f = (Number(l.full) || 0) * restMonths; if (l.kind === 'earning') { proj.gross += f; if (l.taxable !== false) proj.taxable += f; if (['BASIC', 'DA'].includes(l.code)) proj.basic += f; if (l.code === 'HRA') proj.hra += f; } if (l.code === 'PF') proj.pf += f; if (l.code === 'PT') proj.pt += f; }
      const age = ageOn(e.dob, ys);
      const nw = taxFor('new', age, proj, d), old = taxFor('old', age, proj, d);
      const all = (await db.query(`select coalesce(sum((select sum((x->>'amount')::numeric) from jsonb_array_elements(s.lines) x where x->>'code' = 'TDS')),0)::float t from payslip s join payroll_run p on p.id = s.run_id where s.employee_id = $1 and p.status = 'posted' and p.month >= $2 and p.month <= $3`, [e.id, fyMonths(ys)[0], fyMonths(ys)[11]])).rows[0].t;
      out.push({ id: e.id, code: e.code, name: e.name, pan: e.pan, regime: e.tax_regime, declaration: d, projected_salary: proj.gross, tax_new: nw.tax, tax_old: old.tax, better: nw.tax <= old.tax ? 'new' : 'old', tds_so_far: all + (Number(d.prev_tds) || 0), months_paid: paidMonths, last_month: last?.month ?? null });
    }
    return { year_start: ys, rows: out };
  }));
  app.get('/api/payroll/tax/:employee', h(async (req) => {
    const c = companyOf(req); const month = isMonth(req.query?.month) ? req.query.month : new Date().toISOString().slice(0, 7); const ys = fyOf(month);
    const e = (await db.query(`select id, name, tax_regime, to_char(dob,'YYYY-MM-DD') dob from employee where id = $1 and company_id = $2`, [req.params.employee, c])).rows[0]; if (!e) throw new Bad('No such employee', 404);
    return { year_start: ys, regime: e.tax_regime, declaration: await declOf(db, e.id, ys) };
  }));
  app.put('/api/payroll/tax/:employee', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const e = (await db.query(`select id, name from employee where id = $1 and company_id = $2`, [req.params.employee, c])).rows[0]; if (!e) throw new Bad('No such employee', 404);
    const ys = fyOf(isMonth(b.month) ? b.month : new Date().toISOString().slice(0, 7));
    const regime = b.regime === 'old' ? 'old' : 'new';
    const num = (k: string, max = 1e9) => { const v = Number(b.items?.[k] ?? 0); if (!Number.isFinite(v) || v < 0) throw new Bad('Amounts are positive numbers'); return Math.min(max, Math.round(v)); };
    const items: Decl = { rent_month: num('rent_month'), metro: !!b.items?.metro, sec80c: num('sec80c'), sec80d: num('sec80d'), sec80ccd1b: num('sec80ccd1b'), home_loan_interest: num('home_loan_interest'),
      other_income: num('other_income'), prev_income: num('prev_income'), prev_tds: num('prev_tds'), prev_pt: num('prev_pt') };
    if ((items.rent_month ?? 0) * 12 > 100000 && !b.items?.landlord_pan) throw new Bad('Rent above ₹1 lakh a year needs the landlord\'s PAN');
    if (b.items?.landlord_pan) (items as any).landlord_pan = String(b.items.landlord_pan).toUpperCase().slice(0, 10);
    await db.query('update employee set tax_regime = $2 where id = $1', [e.id, regime]);
    await db.query(`insert into tax_declaration (company_id, employee_id, year_start, items, updated_by) values ($1,$2,$3,$4,$5) on conflict (employee_id, year_start) do update set items = excluded.items, updated_by = excluded.updated_by, updated_at = now()`,
      [c, e.id, ys, JSON.stringify(items), req.user.id]);
    await audit(db, req, 'tax_declaration', e.id, 'update', null, { employee: e.name, regime, year: ys }); return { ok: true, regime, items };
  }));

  // Form 130: salary TDS certificate for a tax year (Part A: deducted and deposited by quarter; Part B: the computation).
  app.get('/api/payroll/form130/:employee', h(async (req) => {
    const c = companyOf(req); const ys = /^\d{4}$/.test(String(req.query?.year)) ? `${req.query.year}-04-01` : fyOf(new Date().toISOString().slice(0, 7)); const months = fyMonths(ys);
    const e = (await db.query(`select e.*, to_char(e.dob,'YYYY-MM-DD') dob, to_char(e.doj,'YYYY-MM-DD') doj, to_char(e.dol,'YYYY-MM-DD') dol, co.name company, co.pan company_pan, co.address company_address
      from employee e join company co on co.id = e.company_id where e.id = $1 and e.company_id = $2`, [req.params.employee, c])).rows[0]; if (!e) throw new Bad('No such employee', 404);
    const slips = (await db.query(`select p.month, s.lines, s.gross::float gross from payslip s join payroll_run p on p.id = s.run_id where s.employee_id = $1 and p.status = 'posted' and p.month >= $2 and p.month <= $3 order by p.month`, [e.id, months[0], months[11]])).rows;
    if (!slips.length) throw new Bad(`No posted salary for ${e.name} in ${ys.slice(0, 4)}-${(+ys.slice(2, 4) + 1)}`, 404);
    const amt = (L: any[], code: string) => L.filter((l: any) => l.code === code).reduce((a: number, l: any) => a + l.amount, 0);
    const deposits = (await db.query(`select sp.month, string_agg(coalesce(sp.ref_no,''), ', ') refs, max(v.date) paid_on from statutory_payment sp left join voucher v on v.id = sp.voucher_id where sp.company_id = $1 and sp.kind = 'tds' and sp.month = any($2) and (v.id is null or v.status = 'posted') group by sp.month`, [c, months])).rows;
    const quarters = QUARTERS.map(([q, name], i) => { const ms = months.slice(i * 3, i * 3 + 3); const S = slips.filter((s: any) => ms.includes(s.month));
      return { q, name, paid: S.reduce((a: number, s: any) => a + s.gross, 0), tds: S.reduce((a: number, s: any) => a + amt(s.lines, 'TDS'), 0), deposited: deposits.filter((d: any) => ms.includes(d.month)).map((d: any) => d.refs).filter(Boolean).join(', ') }; });
    const acc: Annual = { gross: 0, taxable: 0, basic: 0, hra: 0, pf: 0, pt: 0 };
    for (const s of slips) addAnnual(acc, s.lines);
    const d = await declOf(db, e.id, ys); const comp = taxFor(e.tax_regime, ageOn(e.dob, ys), acc, d);
    const heads: Record<string, number> = {}; for (const s of slips) for (const l of s.lines) if (l.kind === 'earning') heads[l.name] = (heads[l.name] ?? 0) + l.amount;
    const tds = quarters.reduce((a, q) => a + q.tds, 0);
    return { year: `${ys.slice(0, 4)}-${String(+ys.slice(2, 4) + 1).padStart(2, '0')}`, employer: { name: e.company, pan: e.company_pan, tan: await setting(db, c, 'tds.tan') || '', address: e.company_address },
      employee: { name: e.name, pan: e.pan, code: e.code, designation: e.designation, from: e.doj > ys ? e.doj : ys, to: e.dol && e.dol < months[11] + '-31' ? e.dol : `${+ys.slice(0, 4) + 1}-03-31` },
      quarters, heads, computation: comp, tds_deducted: tds, prev_tds: Number(d.prev_tds) || 0, payable: comp.tax - tds - (Number(d.prev_tds) || 0),
      missing: [!e.pan && 'employee PAN', !(await setting(db, c, 'tds.tan')) && 'company TAN'].filter(Boolean) };
  }));

  // Form 138: quarterly statement of salary TDS (deductee rows by month).
  app.get('/api/payroll/form138', h(async (req) => {
    const c = companyOf(req); const ys = /^\d{4}$/.test(String(req.query?.year)) ? `${req.query.year}-04-01` : fyOf(new Date().toISOString().slice(0, 7));
    const qi = Math.min(3, Math.max(0, (Number(String(req.query?.q ?? '1').replace(/\D/g, '')) || 1) - 1)); const ms = fyMonths(ys).slice(qi * 3, qi * 3 + 3);
    const rows = (await db.query(`select p.month, e.code, e.name, e.pan, s.gross::float paid, coalesce(pv.date, (date_trunc('month', (p.month||'-01')::date) + interval '1 month - 1 day')::date) paid_on,
        coalesce((select sum((x->>'amount')::numeric) from jsonb_array_elements(s.lines) x where x->>'code' = 'TDS'),0)::float tds
      from payslip s join payroll_run p on p.id = s.run_id join employee e on e.id = s.employee_id left join voucher pv on pv.id = p.pay_voucher_id
      where s.company_id = $1 and p.status = 'posted' and p.month = any($2) order by p.month, e.name`, [c, ms])).rows;
    const dep = (await db.query(`select sp.month, sp.amount::float, sp.ref_no, v.date from statutory_payment sp left join voucher v on v.id = sp.voucher_id where sp.company_id = $1 and sp.kind = 'tds' and sp.month = any($2) and (v.id is null or v.status = 'posted')`, [c, ms])).rows;
    const due = ['31 July', '31 October', '31 January', '31 May'][qi];
    return { year: ys.slice(0, 4), quarter: QUARTERS[qi][0], months: ms, due, rows: rows.map((r: any) => ({ ...r, paid_on: r.paid_on.toISOString?.().slice(0, 10) ?? r.paid_on, flag: !r.pan ? 'No PAN: 20% (or the average rate if higher) applies' : '' })),
      deposits: dep.map((d: any) => ({ ...d, date: d.date?.toISOString?.().slice(0, 10) ?? d.date })), totals: { paid: rows.reduce((a: number, r: any) => a + r.paid, 0), tds: rows.reduce((a: number, r: any) => a + r.tds, 0), deposited: dep.reduce((a: number, d: any) => a + d.amount, 0) } };
  }));
  void monthName;
}
