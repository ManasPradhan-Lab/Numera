// HR-02 Salary structures and payslips. Pay heads (earnings and deductions), each employee's monthly structure by date,
// a payroll run per month worked out from attendance (paid days, loss of pay, overtime), payslips, the salary journal and the salary payment.
// Statutory deductions (PF, ESI, professional tax, TDS) come in HR-03 and HR-04 through statutoryLines().
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str, todayIst } from './common.ts';
import { monthAttendance } from './hr.ts';

type Db = pg.Pool | pg.PoolClient;
const r0 = (n: number) => Math.round(n);
const isMonth = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export const monthEnd = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (ym: string) => `${MONTHS[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;

const DEFAULTS = [
  { code: 'BASIC', name: 'Basic Salary', kind: 'earning', calc: 'fixed', pf_wage: true, sort: 10 },
  { code: 'DA', name: 'Dearness Allowance', kind: 'earning', calc: 'fixed', pf_wage: true, sort: 15 },
  { code: 'HRA', name: 'House Rent Allowance', kind: 'earning', calc: 'pct_basic', sort: 20 },
  { code: 'CONV', name: 'Conveyance Allowance', kind: 'earning', calc: 'fixed', sort: 30 },
  { code: 'SPL', name: 'Special Allowance', kind: 'earning', calc: 'fixed', pf_wage: true, sort: 40 },
  { code: 'OT', name: 'Overtime', kind: 'earning', calc: 'ot', prorate: false, sort: 60 },
  { code: 'ADV', name: 'Salary Advance Recovery', kind: 'deduction', calc: 'fixed', prorate: false, esi_wage: false, sort: 80 },
];

export async function ensureComponents(db: Db, c: string) {
  if ((await db.query('select 1 from salary_component where company_id = $1 limit 1', [c])).rowCount) return;
  for (const d of DEFAULTS) await db.query(`insert into salary_component (company_id, code, name, kind, calc, prorate, pf_wage, esi_wage, sort) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict do nothing`,
    [c, d.code, d.name, d.kind, d.calc, d.prorate !== false, !!d.pf_wage, d.esi_wage !== false && d.kind === 'earning', d.sort]);
}
export const components = async (db: Db, c: string) => { await ensureComponents(db, c);
  return (await db.query(`select id, code, name, kind, calc, prorate, taxable, pf_wage, esi_wage, ledger_id, sort, is_active from salary_component where company_id = $1 order by kind desc, sort, code`, [c])).rows; };

/** The structure in force for an employee on a date (latest from_date on or before it). */
export async function structureOn(db: Db, empId: string, on: string) {
  return (await db.query(`select id, to_char(from_date,'YYYY-MM-DD') from_date, lines, note from salary_structure where employee_id = $1 and from_date <= $2 order by from_date desc limit 1`, [empId, on])).rows[0] ?? null;
}

/** Hook for HR-03/HR-04: statutory deductions on a worked-out payslip. Empty until those are built. */
export type SlipLine = { code: string; name: string; kind: 'earning' | 'deduction' | 'employer'; full: number; amount: number; pf_wage?: boolean; esi_wage?: boolean; taxable?: boolean; auto?: boolean; base?: number; ref?: string };
/** Statutory dues: the payable ledger each code is credited to (employee and employer shares together). */
export const STAT_KIND: Record<string, { name: string; codes: string[]; ledger: string; label: string; group?: string }> = {
  pf: { name: 'Provident Fund', codes: ['PF', 'EPS', 'PF_ER', 'EDLI', 'PF_ADM'], ledger: 'pay_pf', label: 'PF Payable' },
  esi: { name: 'ESI', codes: ['ESI', 'ESI_ER'], ledger: 'pay_esi', label: 'ESI Payable' },
  pt: { name: 'Professional Tax', codes: ['PT'], ledger: 'pay_pt', label: 'Professional Tax Payable' },
  lwf: { name: 'Labour Welfare Fund', codes: ['LWF', 'LWF_ER'], ledger: 'pay_lwf', label: 'Labour Welfare Fund Payable' },
  tds: { name: 'TDS on Salary', codes: ['TDS'], ledger: 'tds_pay', label: 'TDS Payable' },
  nps: { name: 'NPS', codes: ['NPS', 'NPS_ER'], ledger: 'pay_nps', label: 'NPS Payable' },
  loan: { name: 'Employee Loans', codes: ['LOAN'], ledger: 'emp_loans', label: 'Loans and Advances to Employees', group: 'la' },
};
export const statKind = (code: string) => Object.entries(STAT_KIND).find(([, v]) => v.codes.includes(code));
export const EMPLOYER_EXP: Record<string, [string, string]> = { pf: ['er_pf', 'Employer PF and EDLI'], esi: ['er_esi', 'Employer ESI'], lwf: ['er_lwf', 'Employer Labour Welfare Fund'], nps: ['er_nps', 'Employer NPS Contribution'] };
export const statutoryHooks: ((db: Db, c: string, emp: any, month: string, lines: SlipLine[]) => Promise<SlipLine[]>)[] = [];

/** Work out one payslip: full monthly amounts from the structure, cut for loss of pay, overtime from hours, one-off lines. */
export async function calcSlip(db: Db, c: string, emp: any, att: any, month: string, adjust: any[] = []) {
  const comps = await components(db, c); const byCode = new Map(comps.map((x: any) => [x.code, x]));
  const st = await structureOn(db, emp.id, monthEnd(month));
  const t = att.totals; const days = t.month_days, paid = t.paid_days;
  const val = new Map<string, number>((st?.lines ?? []).map((l: any) => [l.code, Number(l.value) || 0]));
  const full: Record<string, number> = {};
  const fixed = (calc: string) => comps.filter((x: any) => x.is_active && x.kind === 'earning' && x.calc === calc && val.has(x.code));
  for (const x of fixed('fixed')) full[x.code] = val.get(x.code)!;
  const basic = (full.BASIC ?? 0) + (full.DA ?? 0);
  for (const x of fixed('pct_basic')) full[x.code] = r0(basic * val.get(x.code)! / 100);
  const fixedSum = Object.values(full).reduce((a, b) => a + b, 0);
  for (const x of fixed('pct_gross')) full[x.code] = r0(fixedSum * val.get(x.code)! / 100);
  const lines: SlipLine[] = [];
  for (const x of comps.filter((x: any) => x.is_active && val.has(x.code))) {
    if (x.kind === 'earning' && x.calc === 'ot') {
      const perHour = Object.values(full).reduce((a, b) => a + b, 0) / days / 8; const amt = r0(perHour * val.get(x.code)! * (t.ot_hours || 0));
      if (amt) lines.push({ code: x.code, name: `${x.name} (${t.ot_hours} h × ${val.get(x.code)})`, kind: 'earning', full: amt, amount: amt, pf_wage: x.pf_wage, esi_wage: x.esi_wage, taxable: x.taxable });
      continue;
    }
    const f = x.kind === 'earning' ? full[x.code] ?? 0 : val.get(x.code)!;
    const amount = x.prorate ? r0(f * paid / days) : f;
    if (f || amount) lines.push({ code: x.code, name: x.name, kind: x.kind, full: f, amount, pf_wage: x.pf_wage, esi_wage: x.esi_wage, taxable: x.taxable });
  }
  for (const a of adjust) { const amt = r0(Number(a.amount) || 0); if (!amt) continue; const k = a.kind === 'deduction' ? 'deduction' : 'earning'; const comp = a.code ? byCode.get(a.code) : null;
    lines.push({ code: comp?.code ?? (k === 'earning' ? 'ADD' : 'DED'), name: str(a.name, 60) || comp?.name || (k === 'earning' ? 'Other Earning' : 'Other Deduction'), kind: k, full: amt, amount: amt, pf_wage: comp?.pf_wage ?? false, esi_wage: comp?.esi_wage ?? k === 'earning', taxable: comp?.taxable ?? true }); }
  for (const hook of statutoryHooks) lines.push(...await hook(db, c, emp, month, lines));
  const gross = lines.filter(l => l.kind === 'earning').reduce((a, l) => a + l.amount, 0);
  const ded = lines.filter(l => l.kind === 'deduction').reduce((a, l) => a + l.amount, 0);
  return { employee_id: emp.id, code: emp.code, name: emp.name, department: emp.department, structure_from: st?.from_date ?? null,
    month_days: days, paid_days: paid, lop_days: t.lop, ot_hours: t.ot_hours, not_marked: t.not_marked, lines, adjust, gross, deductions: ded, net: gross - ded };
}

/** All payslips for a month: everyone in service with a structure. */
export async function workOut(db: Db, c: string, month: string, adjustments: Record<string, any[]> = {}) {
  const att = await monthAttendance(db, c, month);
  const slips = []; const missing = [];
  // HR-09: a leaver whose last month was paid in a full and final settlement is not paid again.
  const settled = new Set((await db.query(`select employee_id from exit_settlement where company_id = $1 and status in ('posted','paid') and to_char(last_day,'YYYY-MM') = $2`, [c, month])).rows.map((r: any) => r.employee_id));
  for (const row of att.rows) {
    if (settled.has(row.id)) continue;
    if (!(await structureOn(db, row.id, monthEnd(month)))) { missing.push({ id: row.id, code: row.code, name: row.name }); continue; }
    slips.push(await calcSlip(db, c, row, row, month, adjustments[row.id] ?? []));
  }
  const tot = { employees: slips.length, gross: slips.reduce((a, s) => a + s.gross, 0), deductions: slips.reduce((a, s) => a + s.deductions, 0), net: slips.reduce((a, s) => a + s.net, 0) };
  return { month, slips, missing, totals: tot };
}

export function registerPayroll(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: any, method: string, url: string, payload: any) => { const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(body.error || 'Could not save', x.statusCode); return body; };
  const grp = async (c: string, code: string) => (await db.query('select id from account_group where company_id = $1 and code = $2', [c, code])).rows[0].id;
  const ledgerFor = async (c: string, code: string, name: string, group: string) => (await db.query(`select id from ledger where company_id = $1 and system_code = $2`, [c, code])).rows[0]?.id
    ?? (await db.query(`insert into ledger (company_id, group_id, system_code, name) values ($1,$2,$3,$4) returning id`, [c, await grp(c, group), code, name])).rows[0].id;

  // ---- pay heads ----
  app.get('/api/payroll/components', h(async (req) => components(db, companyOf(req))));
  app.put('/api/payroll/components/:code', h(async (req) => {
    mustEdit(req); const c = companyOf(req); await ensureComponents(db, c); const b: any = req.body || {};
    const code = str(req.params.code, 10).toUpperCase(); if (!/^[A-Z][A-Z0-9_]{0,9}$/.test(code)) throw new Bad('Code: letters and digits, up to 10');
    const kind = b.kind === 'deduction' ? 'deduction' : 'earning'; const calc = ['fixed', 'pct_basic', 'pct_gross', 'ot'].includes(b.calc) ? b.calc : 'fixed';
    if (kind === 'deduction' && calc !== 'fixed') throw new Bad('A deduction is a fixed amount a month');
    if (['PF', 'ESI', 'PT', 'TDS', 'LWF', 'NPS', 'LOAN'].includes(code)) throw new Bad(`${code} is worked out by the statutory rules, not as a pay head`);
    const name = str(b.name, 60); if (!name) throw new Bad('Give the name');
    await db.query(`insert into salary_component (company_id, code, name, kind, calc, prorate, taxable, pf_wage, esi_wage, ledger_id, sort, is_active) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
      on conflict (company_id, code) do update set name = excluded.name, kind = excluded.kind, calc = excluded.calc, prorate = excluded.prorate, taxable = excluded.taxable, pf_wage = excluded.pf_wage,
        esi_wage = excluded.esi_wage, ledger_id = excluded.ledger_id, sort = excluded.sort, is_active = excluded.is_active`,
      [c, code, name, kind, calc, b.prorate !== false, b.taxable !== false, !!b.pf_wage, b.esi_wage !== false && kind === 'earning', b.ledger_id || null, Number(b.sort) || 50, b.is_active !== false]);
    await audit(db, req, 'salary_component', code, 'update', null, { code, name, kind, calc }); return components(db, c);
  }));

  // ---- structures ----
  app.get('/api/payroll/structures', h(async (req) => {
    const c = companyOf(req); const on = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query?.on)) ? req.query.on : todayIst();
    const comps = await components(db, c);
    const rows = (await db.query(`select e.id, e.code, e.name, e.department, s.from_date, s.lines from employee e
      left join lateral (select to_char(from_date,'YYYY-MM-DD') from_date, lines from salary_structure x where x.employee_id = e.id and x.from_date <= $2 order by from_date desc limit 1) s on true
      where e.company_id = $1 and (e.dol is null or e.dol >= $2) order by e.name`, [c, on])).rows;
    return { on, components: comps, rows: rows.map((r: any) => { const full: Record<string, number> = {}; const v = new Map((r.lines ?? []).map((l: any) => [l.code, Number(l.value)]));
      for (const x of comps) if (x.kind === 'earning' && x.calc === 'fixed' && v.has(x.code)) full[x.code] = v.get(x.code) as number;
      const basic = (full.BASIC ?? 0) + (full.DA ?? 0); for (const x of comps) if (x.calc === 'pct_basic' && v.has(x.code)) full[x.code] = r0(basic * (v.get(x.code) as number) / 100);
      const fs = Object.values(full).reduce((a, b) => a + b, 0); for (const x of comps) if (x.calc === 'pct_gross' && v.has(x.code)) full[x.code] = r0(fs * (v.get(x.code) as number) / 100);
      return { ...r, monthly_gross: Object.values(full).reduce((a, b) => a + b, 0) }; }) };
  }));
  app.get('/api/payroll/structure/:employee', h(async (req) => {
    const c = companyOf(req); if (!(await db.query('select 1 from employee where id = $1 and company_id = $2', [req.params.employee, c])).rowCount) throw new Bad('No such employee', 404);
    return (await db.query(`select id, to_char(from_date,'YYYY-MM-DD') from_date, lines, note from salary_structure where employee_id = $1 order by from_date desc`, [req.params.employee])).rows;
  }));
  app.put('/api/payroll/structure/:employee', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const e = (await db.query(`select id, name, to_char(doj,'YYYY-MM-DD') doj from employee where id = $1 and company_id = $2`, [req.params.employee, c])).rows[0]; if (!e) throw new Bad('No such employee', 404);
    const from = /^\d{4}-\d{2}-\d{2}$/.test(String(b.from_date)) ? b.from_date : null; if (!from) throw new Bad('Give the date the salary starts from');
    const comps = new Map((await components(db, c)).map((x: any) => [x.code, x]));
    const lines = (Array.isArray(b.lines) ? b.lines : []).map((l: any) => ({ code: str(l.code, 10).toUpperCase(), value: Math.round((Number(l.value) || 0) * 100) / 100 })).filter((l: any) => l.value);
    for (const l of lines) { const x: any = comps.get(l.code); if (!x) throw new Bad(`No pay head ${l.code}`); if (l.value < 0) throw new Bad(`${x.name} cannot be negative`);
      if (x.calc !== 'fixed' && x.calc !== 'ot' && l.value > 100) throw new Bad(`${x.name} is a % (0 to 100)`); if (x.calc === 'ot' && l.value > 4) throw new Bad('Overtime is paid at 1 to 4 times the hourly rate (the Factories Act says 2)'); }
    if (!lines.some((l: any) => l.code === 'BASIC')) throw new Bad('Give the basic salary');
    const used = (await db.query(`select p.month from payslip s join payroll_run p on p.id = s.run_id where s.employee_id = $1 and p.status = 'posted' and p.month >= $2 limit 1`, [e.id, from.slice(0, 7)])).rows[0];
    if (used) throw new Bad(`Salary for ${monthName(used.month)} is already posted; a new structure can start from the next month`, 409);
    await db.query(`insert into salary_structure (company_id, employee_id, from_date, lines, note, created_by) values ($1,$2,$3,$4,$5,$6)
      on conflict (employee_id, from_date) do update set lines = excluded.lines, note = excluded.note`, [c, e.id, from, JSON.stringify(lines), str(b.note, 200) || null, req.user.id]);
    await audit(db, req, 'salary_structure', e.id, 'update', null, { employee: e.name, from, lines }); return structureOn(db, e.id, from);
  }));

  // ---- runs ----
  app.get('/api/payroll/preview', h(async (req) => { const m = req.query?.month; if (!isMonth(m)) throw new Bad('Month as YYYY-MM'); return workOut(db, companyOf(req), m); }));
  app.get('/api/payroll/runs', h(async (req) => (await db.query(`select r.id, r.month, r.status, r.totals, v.number voucher, p.number pay_voucher, to_char(r.posted_at at time zone 'Asia/Kolkata','YYYY-MM-DD') posted_on
    from payroll_run r left join voucher v on v.id = r.voucher_id left join voucher p on p.id = r.pay_voucher_id where r.company_id = $1 order by r.month desc, r.created_at desc limit 60`, [companyOf(req)])).rows));
  const runOut = async (c: string, id: string) => {
    const r = (await db.query(`select r.*, v.number voucher, p.number pay_voucher from payroll_run r left join voucher v on v.id = r.voucher_id left join voucher p on p.id = r.pay_voucher_id where r.id = $1 and r.company_id = $2`, [id, c])).rows[0];
    if (!r) throw new Bad('No such payroll run', 404);
    const slips = (await db.query(`select s.id, s.employee_id, e.code, e.name, e.department, s.month_days, s.paid_days::float, s.lop_days::float, s.ot_hours::float, s.lines, s.adjust, s.gross::float, s.deductions::float, s.net::float
      from payslip s join employee e on e.id = s.employee_id where s.run_id = $1 order by e.name`, [id])).rows;
    return { ...r, slips };
  };
  const saveSlips = async (cl: Db, c: string, runId: string, month: string, adj: Record<string, any[]>) => {
    const w = await workOut(cl, c, month, adj); await cl.query('delete from payslip where run_id = $1', [runId]);
    for (const s of w.slips) await cl.query(`insert into payslip (run_id, company_id, employee_id, month_days, paid_days, lop_days, ot_hours, lines, adjust, gross, deductions, net) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [runId, c, s.employee_id, s.month_days, s.paid_days, s.lop_days, s.ot_hours, JSON.stringify(s.lines), JSON.stringify(s.adjust), s.gross, s.deductions, s.net]);
    await cl.query('update payroll_run set totals = $2 where id = $1', [runId, JSON.stringify({ ...w.totals, missing: w.missing.length })]);
    return w;
  };
  app.get('/api/payroll/runs/:id', h(async (req) => runOut(companyOf(req), req.params.id)));
  // Make (or remake) the draft for a month from attendance and structures. One-off lines per employee are kept.
  app.post('/api/payroll/runs', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const m = req.body?.month; if (!isMonth(m)) throw new Bad('Month as YYYY-MM');
    const cur = (await db.query(`select id, status from payroll_run where company_id = $1 and month = $2 and status <> 'cancelled'`, [c, m])).rows[0];
    if (cur?.status === 'posted') throw new Bad(`Salary for ${monthName(m)} is already posted; cancel it to work it out again`, 409);
    const adj: Record<string, any[]> = {};
    if (cur) for (const s of (await db.query('select employee_id, adjust from payslip where run_id = $1', [cur.id])).rows) if (s.adjust?.length) adj[s.employee_id] = s.adjust;
    const id = cur?.id ?? (await db.query(`insert into payroll_run (company_id, month, created_by) values ($1,$2,$3) returning id`, [c, m, req.user.id])).rows[0].id;
    const w = await saveSlips(db, c, id, m, adj);
    if (!w.slips.length) { await db.query('delete from payroll_run where id = $1', [id]); throw new Bad(w.missing.length ? `Nobody has a salary structure yet (${w.missing.length} employees); add them in Salary Structures` : `Nobody was in service in ${monthName(m)}`); }
    await audit(db, req, 'payroll_run', id, cur ? 'update' : 'insert', null, { month: m, ...w.totals }); return { ...(await runOut(c, id)), missing: w.missing };
  }));
  app.put('/api/payroll/runs/:id/adjust/:employee', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const r = (await db.query(`select id, month, status from payroll_run where id = $1 and company_id = $2`, [req.params.id, c])).rows[0];
    if (!r) throw new Bad('No such payroll run', 404); if (r.status !== 'draft') throw new Bad('Only a draft can be changed', 409);
    const list = (Array.isArray(req.body?.adjust) ? req.body.adjust : []).slice(0, 20).map((a: any) => ({ name: str(a.name, 60), kind: a.kind === 'deduction' ? 'deduction' : 'earning', amount: r0(Number(a.amount) || 0), code: a.code ? str(a.code, 10).toUpperCase() : undefined })).filter((a: any) => a.amount);
    if (list.some((a: any) => a.amount < 0)) throw new Bad('Amounts are positive; choose earning or deduction');
    const adj: Record<string, any[]> = {}; for (const s of (await db.query('select employee_id, adjust from payslip where run_id = $1', [r.id])).rows) if (s.adjust?.length) adj[s.employee_id] = s.adjust;
    adj[req.params.employee] = list;
    const w = await saveSlips(db, c, r.id, r.month, adj); const s = w.slips.find(x => x.employee_id === req.params.employee); if (!s) throw new Bad('That employee is not in this payroll', 404);
    if (s.net < 0) { delete adj[req.params.employee]; await saveSlips(db, c, r.id, r.month, adj); throw new Bad(`Deductions are more than the pay for ${s.name}; net would be ₹${s.net}`); }
    return runOut(c, r.id);
  }));
  // Post: salary journal. Dr Salaries and Wages (gross); Cr each deduction's ledger; Cr Salary Payable (net).
  app.post('/api/payroll/runs/:id/post', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const r = await runOut(c, req.params.id); if (r.status !== 'draft') throw new Bad('Only a draft can be posted', 409);
    const w = await workOut(db, c, r.month, Object.fromEntries(r.slips.filter((s: any) => s.adjust?.length).map((s: any) => [s.employee_id, s.adjust])));
    const changed = w.slips.length !== r.slips.length || w.slips.some(s => { const o = r.slips.find((x: any) => x.employee_id === s.employee_id); return !o || Math.abs(o.net - s.net) > 0.5; });
    if (changed) throw new Bad('Attendance or salary changed since this was worked out; press Work Out again and check before posting', 409);
    if (w.slips.some(s => s.not_marked > 0)) { const n = w.slips.filter(s => s.not_marked > 0); if (!req.body?.allow_unmarked) throw new Bad(`Attendance is not marked on some days for ${n.map(s => s.name).slice(0, 3).join(', ')}${n.length > 3 ? ' and others' : ''}; mark it, or post anyway (unmarked days are paid)`, 422); }
    const exp = await ledgerFor(c, 'salary_exp', 'Salaries and Wages', 'ie'); const pay = await ledgerFor(c, 'salary_pay', 'Salary Payable', 'cl');
    const comps = new Map((await components(db, c)).map((x: any) => [x.code, x]));
    const cr = new Map<string, number>(); const dr = new Map<string, number>([[exp, 0]]); let gross = 0, net = 0;
    const add = (m: Map<string, number>, k: string, a: number) => m.set(k, (m.get(k) ?? 0) + a);
    const reimb = r.slips.some((s: any) => s.lines.some((l: any) => l.code === 'REIMB')) ? await ledgerFor(c, 'emp_reimb', 'Employee Reimbursements Payable', 'cl') : null;
    for (const s of r.slips) { gross += s.gross; net += s.net;
      for (const l of s.lines.filter((l: any) => l.kind === 'earning')) add(dr, l.code === 'REIMB' && reimb ? reimb : exp, l.amount);
      for (const l of s.lines.filter((l: any) => l.kind !== 'earning')) { const sk = statKind(l.code); const x: any = comps.get(l.code);
        const led = sk ? await ledgerFor(c, sk[1].ledger, sk[1].label, sk[1].group ?? 'cl') : x?.ledger_id || await ledgerFor(c, 'pay_' + l.code.toLowerCase(), `${x?.name ?? l.name} Payable`, 'cl');
        add(cr, led, l.amount);
        if (l.kind === 'employer') { const [code, name] = EMPLOYER_EXP[sk?.[0] ?? 'pf'] ?? EMPLOYER_EXP.pf; add(dr, await ledgerFor(c, code, name, 'ie'), l.amount); } } }
    const lines = [...[...dr].filter(([, a]) => a).map(([ledger_id, a]) => ({ ledger_id, dr: a })), ...[...cr].filter(([, a]) => a).map(([ledger_id, a]) => ({ ledger_id, cr: a })), ...(net ? [{ ledger_id: pay, cr: net }] : [])];
    const v = await call(req, 'POST', '/api/vouchers', { type: 'journal', date: monthEnd(r.month), narration: `Salary for ${monthName(r.month)}: ${r.slips.length} employees, gross ₹${gross.toLocaleString('en-IN')}, net ₹${net.toLocaleString('en-IN')}`, lines });
    await db.query(`update payroll_run set status = 'posted', voucher_id = $2, posted_at = now() where id = $1`, [r.id, v.id]);
    const claims = r.slips.flatMap((s: any) => s.lines.filter((l: any) => l.code === 'REIMB' && l.ref).map((l: any) => l.ref));
    if (claims.length) await db.query(`update expense_claim set status = 'paid', pay_run_id = $2 where id = any($1) and status = 'posted'`, [claims, r.id]);
    await audit(db, req, 'payroll_run', r.id, 'post', { status: 'draft' }, { status: 'posted', voucher: v.number }); return runOut(c, r.id);
  }));
  // Pay: one payment from the bank clearing Salary Payable (bank transfers can go out through e-payments).
  app.post('/api/payroll/runs/:id/pay', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const r = await runOut(c, req.params.id); if (r.status !== 'posted') throw new Bad('Post the salary first', 409);
    if (r.pay_voucher_id) throw new Bad(`Salary for ${monthName(r.month)} is already paid (${r.pay_voucher})`, 409);
    const bank = (await db.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code in ('bank','cash','bod')`, [req.body?.bank_ledger_id, c])).rows[0];
    if (!bank) throw new Bad('Choose the bank or cash account salary is paid from');
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.date)) ? req.body.date : todayIst();
    if (date < r.month + '-01') throw new Bad('Salary cannot be paid before the month starts');
    const net = r.slips.reduce((a: number, s: any) => a + s.net, 0); const pay = await ledgerFor(c, 'salary_pay', 'Salary Payable', 'cl');
    const v = await call(req, 'POST', '/api/vouchers', { type: 'payment', date, narration: `Salary paid for ${monthName(r.month)}: ${r.slips.length} employees`, lines: [{ ledger_id: pay, dr: net }, { ledger_id: bank.id, cr: net }] });
    await db.query('update payroll_run set pay_voucher_id = $2 where id = $1', [r.id, v.id]);
    await audit(db, req, 'payroll_run', r.id, 'update', null, { paid: v.number }); return runOut(c, r.id);
  }));
  app.post('/api/payroll/runs/:id/cancel', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const r = await runOut(c, req.params.id); if (r.status === 'cancelled') throw new Bad('Already cancelled', 409);
    const reason = str(req.body?.reason, 200); if (r.status === 'posted' && !reason) throw new Bad('Give a reason for cancelling');
    if (r.pay_voucher_id) await call(req, 'POST', `/api/vouchers/${r.pay_voucher_id}/cancel`, { reason: `Salary ${monthName(r.month)} cancelled: ${reason}` });
    if (r.voucher_id) await call(req, 'POST', `/api/vouchers/${r.voucher_id}/cancel`, { reason: `Salary ${monthName(r.month)} cancelled: ${reason}` });
    await db.query(`update expense_claim set status = 'posted', pay_run_id = null where pay_run_id = $1`, [r.id]);
    if (r.status === 'draft') await db.query('delete from payroll_run where id = $1', [r.id]); else await db.query(`update payroll_run set status = 'cancelled' where id = $1`, [r.id]);
    await audit(db, req, 'payroll_run', r.id, 'cancel', { status: r.status }, { status: 'cancelled', reason }); return { ok: true };
  }));

  // ---- payslips ----
  app.get('/api/payroll/payslips', h(async (req) => {
    const c = companyOf(req); const q = req.query || {};
    return (await db.query(`select s.id, p.month, p.status, e.code, e.name, s.gross::float, s.deductions::float, s.net::float, s.paid_days::float from payslip s join payroll_run p on p.id = s.run_id join employee e on e.id = s.employee_id
      where s.company_id = $1 and p.status = 'posted' and ($2::uuid is null or s.employee_id = $2) and ($3 = '' or p.month = $3) order by p.month desc, e.name limit 500`, [c, q.employee_id || null, isMonth(q.month) ? q.month : ''])).rows;
  }));
  app.get('/api/payroll/payslips/:id', h(async (req) => {
    const c = companyOf(req);
    const s = (await db.query(`select s.*, s.paid_days::float paid_days, s.lop_days::float lop_days, s.ot_hours::float ot_hours, s.gross::float gross, s.deductions::float deductions, s.net::float net, p.month, p.status,
        e.code, e.name, e.department, e.designation, e.pan, e.uan, e.esic_no, e.bank, to_char(e.doj,'YYYY-MM-DD') doj, co.name company, co.address company_address
      from payslip s join payroll_run p on p.id = s.run_id join employee e on e.id = s.employee_id join company co on co.id = s.company_id where s.id = $1 and s.company_id = $2`, [req.params.id, c])).rows[0];
    if (!s) throw new Bad('No such payslip', 404);
    const ytdFrom = (+s.month.slice(5, 7) >= 4 ? s.month.slice(0, 4) : String(+s.month.slice(0, 4) - 1)) + '-04';
    const ytd = (await db.query(`select coalesce(sum(x.gross),0)::float gross, coalesce(sum(x.net),0)::float net from payslip x join payroll_run p on p.id = x.run_id where x.employee_id = $1 and p.status = 'posted' and p.month between $2 and $3`, [s.employee_id, ytdFrom, s.month])).rows[0];
    return { ...s, month_name: monthName(s.month), ytd: { from: ytdFrom, ...ytd }, bank: s.bank?.acno ? { ...s.bank, acno: '…' + String(s.bank.acno).slice(-4) } : null };
  }));
}
