// HR-05 Loans and salary advances to employees (given from the bank, recovered in instalments through payroll),
// NPS (employer and employee contributions on basic + DA), and gratuity (liability, provision and payment on leaving).
// Gratuity: 15 days' wages for each completed year (a part year of more than 6 months counts as a year) at the last
// wages (basic + DA, with the Code on Wages 50% add-back), 26 working days a month; due after 5 years of service
// (1 year for fixed-term employees under the Code on Social Security; earlier on death or disablement); limit Rs 20 lakh.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str, todayIst } from './common.ts';
import { statutoryHooks, monthName, type SlipLine } from './payroll.ts';

type Db = pg.Pool | pg.PoolClient;
const r0 = (n: number) => Math.round(n);
const isMonth = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const GRATUITY_LIMIT = 2000000;

/** Recovered so far for each loan from posted payslips. */
async function recovered(db: Db, loanIds: string[]) {
  if (!loanIds.length) return new Map<string, number>();
  const r = (await db.query(`select x->>'ref' id, sum((x->>'amount')::numeric)::float amt from payslip s join payroll_run p on p.id = s.run_id, jsonb_array_elements(s.lines) x
    where p.status = 'posted' and x->>'code' = 'LOAN' and x->>'ref' = any($1) group by 1
    union all   -- recovered in a posted full and final settlement (instalment on the final slip plus the rest)
    select l->>'id', sum((l->>'amount')::numeric)::float from exit_settlement s, jsonb_array_elements(s.lines) x, jsonb_array_elements(x->'loans') l
    where s.status in ('posted','paid') and x->>'code' = 'LOAN_REC' and l->>'id' = any($1) group by 1`, [loanIds])).rows;
  const m = new Map<string, number>(); for (const x of r) m.set(x.id, (m.get(x.id) ?? 0) + x.amt); return m;
}

/** Loan instalments and NPS lines for a payslip. */
export async function benefitLines(db: Db, c: string, emp: any, month: string, lines: SlipLine[]): Promise<SlipLine[]> {
  const out: SlipLine[] = [];
  const loans = (await db.query(`select id, kind, amount::float, emi::float, start_month, skip_months from employee_loan where employee_id = $1 and status = 'active' and start_month <= $2 order by given_on`, [emp.id, month])).rows;
  const got = await recovered(db, loans.map((l: any) => l.id));
  const pay = lines.filter(l => l.kind === 'earning').reduce((a, l) => a + l.amount, 0) - lines.filter(l => l.kind === 'deduction').reduce((a, l) => a + l.amount, 0);
  let room = pay;
  for (const l of loans) {
    if (l.skip_months.includes(month)) continue;
    const left = l.amount - (got.get(l.id) ?? 0); const amt = Math.min(l.emi, left, Math.max(0, room)); if (amt <= 0) continue;
    room -= amt; out.push({ code: 'LOAN', name: `${l.kind === 'loan' ? 'Loan' : 'Advance'} recovery (₹${r0(left - amt).toLocaleString('en-IN')} left)`, kind: 'deduction', full: amt, amount: amt, auto: true, ref: l.id });
  }
  const e = (await db.query('select nps_er_pct::float er, nps_ee_pct::float ee from employee where id = $1', [emp.id])).rows[0];
  if (e && (e.er || e.ee)) {
    const base = lines.filter(l => ['BASIC', 'DA'].includes(l.code)).reduce((a, l) => a + l.amount, 0);
    if (e.ee) out.push({ code: 'NPS', name: `NPS (${e.ee}%)`, kind: 'deduction', full: r0(base * e.ee / 100), amount: r0(base * e.ee / 100), auto: true, base });
    if (e.er) out.push({ code: 'NPS_ER', name: `Employer: NPS (${e.er}%)`, kind: 'employer', full: r0(base * e.er / 100), amount: r0(base * e.er / 100), auto: true, base });
  }
  return out.filter(l => l.amount > 0);
}
statutoryHooks.push(benefitLines);

/** Gratuity for an employee on a date. */
export async function gratuityOf(db: Db, empId: string, on: string) {
  const e = (await db.query(`select id, code, name, fixed_term, to_char(doj,'YYYY-MM-DD') doj, to_char(dol,'YYYY-MM-DD') dol from employee where id = $1`, [empId])).rows[0];
  const end = e.dol && e.dol < on ? e.dol : on;
  const [y1, m1, d1] = e.doj.split('-').map(Number), [y2, m2, d2] = end.split('-').map(Number);
  let months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0); if (months < 0) months = 0;
  const years = Math.floor(months / 12) + (months % 12 > 6 ? 1 : 0);
  const slip = (await db.query(`select s.lines from payslip s join payroll_run p on p.id = s.run_id where s.employee_id = $1 and p.status = 'posted' and p.month <= $2 order by p.month desc limit 1`, [empId, end.slice(0, 7)])).rows[0];
  let wages = 0;
  if (slip) { const earn = slip.lines.filter((l: any) => l.kind === 'earning' && !['OT', 'ADD'].includes(l.code)); const g = earn.reduce((a: number, l: any) => a + l.full, 0);
    const w = earn.filter((l: any) => ['BASIC', 'DA'].includes(l.code)).reduce((a: number, l: any) => a + l.full, 0); wages = w + Math.max(0, (g - w) - g / 2); }
  const amount = Math.min(GRATUITY_LIMIT, r0(wages * 15 / 26 * years));
  const minYears = e.fixed_term ? 1 : 5;
  return { employee_id: e.id, code: e.code, name: e.name, doj: e.doj, dol: e.dol, years, months, wages, amount, eligible: months >= minYears * 12 - (e.fixed_term ? 0 : 6) && years >= minYears, min_years: minYears };
}

export function registerBenefits(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: any, url: string, payload: any) => { const x = await app.inject({ method: 'POST', url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(body.error || 'Could not save', x.statusCode); return body; };
  const ledgerFor = async (c: string, code: string, name: string, group: string) => (await db.query(`select id from ledger where company_id = $1 and system_code = $2`, [c, code])).rows[0]?.id
    ?? (await db.query(`insert into ledger (company_id, group_id, system_code, name) select $1, id, $2, $3 from account_group where company_id = $1 and code = $4 returning id`, [c, code, name, group])).rows[0].id;
  const bankOf = async (c: string, id: unknown) => { const b = (await db.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code in ('bank','cash','bod')`, [id, c])).rows[0]; if (!b) throw new Bad('Choose the bank or cash account'); return b.id; };

  // ---- loans and advances ----
  app.get('/api/payroll/loans', h(async (req) => {
    const c = companyOf(req); const rows = (await db.query(`select l.id, l.employee_id, e.name, e.code, l.kind, l.amount::float, to_char(l.given_on,'YYYY-MM-DD') given_on, l.emi::float, l.start_month, l.interest_rate::float, l.skip_months, l.status, l.note, v.number voucher
      from employee_loan l join employee e on e.id = l.employee_id left join voucher v on v.id = l.voucher_id where l.company_id = $1 and ($2::uuid is null or l.employee_id = $2) and l.status <> 'cancelled' order by l.given_on desc`, [c, req.query?.employee_id || null])).rows;
    const got = await recovered(db, rows.map((r: any) => r.id));
    return rows.map((r: any) => { const rec = got.get(r.id) ?? 0; return { ...r, recovered: rec, balance: r.amount - rec, months_left: Math.ceil((r.amount - rec) / r.emi) }; });
  }));
  app.post('/api/payroll/loans', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const e = (await db.query(`select id, name, to_char(dol,'YYYY-MM-DD') dol from employee where id = $1 and company_id = $2`, [b.employee_id, c])).rows[0]; if (!e) throw new Bad('Choose the employee');
    const amount = Math.round(Number(b.amount) * 100) / 100, emi = Math.round(Number(b.emi) * 100) / 100;
    if (!(amount > 0)) throw new Bad('Give the amount'); if (!(emi > 0)) throw new Bad('Give the monthly recovery'); if (emi > amount) throw new Bad('Monthly recovery is more than the amount');
    if (!isDate(b.given_on)) throw new Bad('Give the date'); if (!isMonth(b.start_month) || b.start_month < b.given_on.slice(0, 7)) throw new Bad('Recovery starts in or after the month it is given');
    if (e.dol && e.dol < b.given_on) throw new Bad(`${e.name} has left`);
    const kind = b.kind === 'advance' ? 'advance' : 'loan'; const bank = await bankOf(c, b.bank_ledger_id);
    const led = await ledgerFor(c, 'emp_loans', 'Loans and Advances to Employees', 'la');
    const v = await call(req, '/api/vouchers', { type: 'payment', date: b.given_on, narration: `${kind === 'loan' ? 'Loan' : 'Salary advance'} to ${e.name}: ₹${amount.toLocaleString('en-IN')}, ₹${emi.toLocaleString('en-IN')} a month from ${monthName(b.start_month)}`, lines: [{ ledger_id: led, dr: amount }, { ledger_id: bank, cr: amount }] });
    const r = (await db.query(`insert into employee_loan (company_id, employee_id, kind, amount, given_on, emi, start_month, interest_rate, voucher_id, note, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [c, e.id, kind, amount, b.given_on, emi, b.start_month, Math.max(0, Number(b.interest_rate) || 0), v.id, str(b.note, 200) || null, req.user.id])).rows[0];
    await audit(db, req, 'employee_loan', r.id, 'insert', null, { employee: e.name, kind, amount, emi, voucher: v.number }); return { id: r.id, voucher: v.number };
  }));
  app.post('/api/payroll/loans/:id/:action', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const act = req.params.action; const b: any = req.body || {};
    const l = (await db.query(`select l.*, l.amount::float amount, e.name from employee_loan l join employee e on e.id = l.employee_id where l.id = $1 and l.company_id = $2`, [req.params.id, c])).rows[0]; if (!l) throw new Bad('No such loan', 404);
    const bal = l.amount - ((await recovered(db, [l.id])).get(l.id) ?? 0);
    if (act === 'skip') { if (!isMonth(b.month)) throw new Bad('Month as YYYY-MM'); const set = new Set(l.skip_months); if (set.has(b.month)) set.delete(b.month); else set.add(b.month);
      await db.query('update employee_loan set skip_months = $2 where id = $1', [l.id, [...set]]); return { ok: true, skip_months: [...set] }; }
    if (act === 'emi') { const emi = Number(b.emi); if (!(emi > 0)) throw new Bad('Give the monthly recovery'); await db.query('update employee_loan set emi = $2 where id = $1', [l.id, emi]); await audit(db, req, 'employee_loan', l.id, 'update', { emi: l.emi }, { emi }); return { ok: true }; }
    if (act === 'repay') {   // repaid in cash or by bank, outside payroll
      if (l.status !== 'active') throw new Bad('This loan is ' + l.status, 409); const bank = await bankOf(c, b.bank_ledger_id);
      const amt = Math.min(bal, Number(b.amount) || bal); if (!(amt > 0)) throw new Bad('Nothing left to repay', 409);
      const led = await ledgerFor(c, 'emp_loans', 'Loans and Advances to Employees', 'la');
      const v = await call(req, '/api/vouchers', { type: 'receipt', date: isDate(b.date) ? b.date : todayIst(), narration: `${l.name} repaid ${l.kind} directly`, lines: [{ ledger_id: bank, dr: amt }, { ledger_id: led, cr: amt }] });
      await db.query(`update employee_loan set amount = amount - $2, status = case when amount - $2 <= (select coalesce(sum((x->>'amount')::numeric),0) from payslip s join payroll_run p on p.id = s.run_id, jsonb_array_elements(s.lines) x where p.status = 'posted' and x->>'code' = 'LOAN' and x->>'ref' = $1::text) then 'closed' else status end where id = $1`, [l.id, amt]);
      await audit(db, req, 'employee_loan', l.id, 'update', { balance: bal }, { repaid: amt, voucher: v.number }); return { ok: true, voucher: v.number };
    }
    if (act === 'close') { if (bal > 0.5) throw new Bad(`₹${bal.toLocaleString('en-IN')} is still to be recovered`, 409); await db.query(`update employee_loan set status = 'closed' where id = $1`, [l.id]); return { ok: true }; }
    throw new Bad('Unknown action', 404);
  }));

  // ---- gratuity ----
  app.get('/api/payroll/gratuity', h(async (req) => {
    const c = companyOf(req); const on = isDate(req.query?.on) ? req.query.on : todayIst();
    const ids = (await db.query(`select id from employee where company_id = $1 and doj <= $2 and (dol is null or dol >= $2 - interval '1 year') order by name`, [c, on])).rows;
    const rows = []; for (const r of ids) rows.push(await gratuityOf(db, r.id, on));
    const prov = await ledgerFor(c, 'grat_prov', 'Provision for Gratuity', 'prov');
    const book = Number((await db.query(`select coalesce(sum(vl.cr - vl.dr),0)::float b from voucher_line vl join voucher v on v.id = vl.voucher_id where vl.ledger_id = $1 and v.status = 'posted' and not v.is_optional and v.date <= $2`, [prov, on])).rows[0].b);
    const paid = (await db.query(`select (doc->>'gratuity_for') id from voucher where company_id = $1 and status = 'posted' and doc ? 'gratuity_for'`, [c])).rows.map((x: any) => x.id);
    const liability = rows.filter(r => !paid.includes(r.employee_id) && !(r.dol && r.dol < on)).reduce((a, r) => a + r.amount, 0);
    return { on, rows: rows.map(r => ({ ...r, paid: paid.includes(r.employee_id) })), liability, provision: book, difference: liability - book };
  }));
  // Bring the provision in the books to the worked-out liability (journal for the difference).
  app.post('/api/payroll/gratuity/provision', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const on = isDate(req.body?.date) ? req.body.date : todayIst();
    const g = await (await app.inject({ method: 'GET', url: `/api/payroll/gratuity?on=${on}`, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } })).json();
    const diff = Math.round(g.difference); if (!diff) throw new Bad('The provision already matches the liability', 409);
    const exp = await ledgerFor(c, 'grat_exp', 'Gratuity', 'ie'), prov = await ledgerFor(c, 'grat_prov', 'Provision for Gratuity', 'prov');
    const lines = diff > 0 ? [{ ledger_id: exp, dr: diff }, { ledger_id: prov, cr: diff }] : [{ ledger_id: prov, dr: -diff }, { ledger_id: exp, cr: -diff }];
    const v = await call(req, '/api/vouchers', { type: 'journal', date: on, narration: `Gratuity provision brought to ₹${Math.round(g.liability).toLocaleString('en-IN')} (15/26 of last wages × years of service)`, lines });
    return { voucher: v.number, amount: diff };
  }));
  // Pay gratuity to a person who is leaving: from the provision (expense for any shortfall).
  app.post('/api/payroll/gratuity/pay/:employee', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    if (!(await db.query('select 1 from employee where id = $1 and company_id = $2', [req.params.employee, c])).rowCount) throw new Bad('No such employee', 404);
    const date = isDate(b.date) ? b.date : todayIst(); const g = await gratuityOf(db, req.params.employee, date);
    if ((await db.query(`select 1 from voucher where company_id = $1 and status = 'posted' and doc->>'gratuity_for' = $2`, [c, g.employee_id])).rowCount) throw new Bad(`Gratuity is already paid to ${g.name}`, 409);
    if (!g.eligible && !b.death_or_disablement) throw new Bad(`${g.name} has ${g.years} years of service; gratuity is due after ${g.min_years} (or on death or disablement)`, 409);
    if (!g.amount) throw new Bad('No wages found from posted salary to work out gratuity', 409);
    const bank = await bankOf(c, b.bank_ledger_id); const prov = await ledgerFor(c, 'grat_prov', 'Provision for Gratuity', 'prov');
    const v = await call(req, '/api/vouchers', { type: 'payment', date, narration: `Gratuity to ${g.name}: ${g.years} years × 15/26 × ₹${g.wages.toLocaleString('en-IN')}`, lines: [{ ledger_id: prov, dr: g.amount }, { ledger_id: bank, cr: g.amount }] });
    await db.query(`update voucher set doc = coalesce(doc, '{}'::jsonb) || jsonb_build_object('gratuity_for', $2::text) where id = $1`, [v.id, g.employee_id]);
    await audit(db, req, 'employee', g.employee_id, 'update', null, { gratuity_paid: g.amount, voucher: v.number }); return { voucher: v.number, amount: g.amount, years: g.years };
  }));
}
