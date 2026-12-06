// HR-03 PF, ESI, professional tax and labour welfare fund on each payslip, the monthly statutory statements
// (PF ECR file, ESI contribution list, PT and LWF registers) and payment of the dues from the bank.
// Rules (checked 6 Dec 2026):
//  - Wages for PF follow the Code on Wages (in force 21 Nov 2025): pay heads marked "PF wage" (basic, DA, retaining and
//    other allowances that are wages); if the excluded heads (HRA, conveyance, overtime, bonus...) are more than half of the
//    pay, the excess is added back to wages.
//  - PF: employee 12%; employer 12% = EPS 8.33% (on wages up to the ceiling) + EPF 3.67% (+ the EPS share when the member
//    is 58 or older). EDLI 0.5% and admin 0.5% (minimum Rs 500 a month for the establishment). Wage ceiling Rs 15,000,
//    Rs 25,000 for wages from 17 Sep 2026 (S.O. 5109(E)).
//  - ESI: employee 0.75%, employer 3.25% of ESI wages, for employees with wages up to Rs 21,000 a month (overtime not
//    counted for coverage) at the start of the contribution period (Apr-Sep, Oct-Mar); once covered, to the end of the period.
//    No employee share when the average daily wage is Rs 176 or less. Contributions are rounded up to the next rupee.
//  - Professional tax by the employee's state (slabs below; a company can set its own in hr.pt_slabs).
//  - Labour welfare fund by state and month (setting hr.lwf).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str } from './common.ts';
import { setting } from './settings.ts';
import { statutoryHooks, monthName, STAT_KIND as KIND, type SlipLine } from './payroll.ts';

type Db = pg.Pool | pg.PoolClient;
const r0 = (n: number) => Math.round(n);
const up = (n: number) => Math.ceil(Math.round(n * 100) / 100);
const isMonth = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const monthEnd = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };

export const pfCeiling = (month: string) => monthEnd(month) >= '2026-09-17' ? 25000 : 15000;
export const ESI_LIMIT = 21000, ESI_LOW_DAILY = 176;
/** Contribution period start for ESI: April or October. */
export const esiPeriodStart = (month: string) => { const y = +month.slice(0, 4), m = +month.slice(5, 7); return m >= 10 ? `${y}-10` : m >= 4 ? `${y}-04` : `${y - 1}-10`; };

// Monthly professional tax slabs: [gross up to, tax]. feb = tax in February for the top slab (yearly total adjusted).
type Slab = { slabs: [number, number][]; women?: [number, number][]; feb?: number; note: string };
export const PT: Record<string, Slab> = {
  '27': { slabs: [[7500, 0], [10000, 175], [Infinity, 200]], women: [[25000, 0], [Infinity, 200]], feb: 300, note: 'Maharashtra' },
  '29': { slabs: [[24999, 0], [Infinity, 200]], feb: 300, note: 'Karnataka (from 1 Apr 2025)' },
  '24': { slabs: [[11999, 0], [Infinity, 200]], note: 'Gujarat' },
  '19': { slabs: [[10000, 0], [15000, 110], [25000, 130], [40000, 150], [Infinity, 200]], note: 'West Bengal' },
  '36': { slabs: [[15000, 0], [20000, 150], [Infinity, 200]], note: 'Telangana' },
  '37': { slabs: [[14999, 0], [19999, 150], [Infinity, 200]], note: 'Andhra Pradesh' },
};
const pick = (slabs: [number, number][], gross: number) => (slabs.find(([upto]) => gross <= upto) ?? slabs[slabs.length - 1])[1];

export async function ptFor(db: Db, c: string, state: string | null, gender: string | null, gross: number, month: string) {
  if (!state || gross <= 0) return 0;
  const own = await setting(db, c, 'hr.pt_slabs'); const mine = own && own[state];
  if (Array.isArray(mine) && mine.length) return pick(mine.map((x: any) => [Number(x[0]) || Infinity, Number(x[1]) || 0]) as [number, number][], gross);
  const s = PT[state]; if (!s) return 0;
  const tax = pick(gender === 'female' && s.women ? s.women : s.slabs, gross);
  return tax && s.feb && month.slice(5) === '02' && tax === s.slabs[s.slabs.length - 1][1] ? s.feb : tax;
}

const ageOn = (dob: string | null, d: string) => { if (!dob) return 0; let a = +d.slice(0, 4) - +dob.slice(0, 4); if (d.slice(5) < dob.slice(5)) a--; return a; };

/** The statutory lines for one payslip, given its pay lines (earnings and deductions already worked out). */
export async function statutoryLines(db: Db, c: string, emp: any, month: string, lines: SlipLine[]): Promise<SlipLine[]> {
  const e = (await db.query(`select pf_on, esi_on, pt_state, gender, to_char(dob,'YYYY-MM-DD') dob from employee where id = $1`, [emp.id])).rows[0]; if (!e) return [];
  const co = (await db.query('select state_code from company where id = $1', [c])).rows[0];
  const earn = lines.filter(l => l.kind === 'earning'); const gross = earn.reduce((a, l) => a + l.amount, 0); if (gross <= 0) return [];
  const out: SlipLine[] = []; const L = (code: string, name: string, kind: SlipLine['kind'], amount: number, base?: number) => { if (amount > 0) out.push({ code, name, kind, full: amount, amount, auto: true, ...(base != null ? { base } : {}) }); };
  // PF
  if (e.pf_on) {
    const wage = earn.filter(l => l.pf_wage).reduce((a, l) => a + l.amount, 0); const excluded = gross - wage;
    const pfWage = wage + Math.max(0, excluded - gross / 2);     // Code on Wages: exclusions above 50% count as wages
    const ceil = pfCeiling(month); const full = !!(await setting(db, c, 'hr.pf_full_wages'));
    const epfWage = full ? pfWage : Math.min(pfWage, ceil); const epsWage = Math.min(pfWage, ceil);
    const ee = r0(epfWage * 0.12); const eps = ageOn(e.dob, monthEnd(month)) >= 58 ? 0 : r0(epsWage * 0.0833);
    L('PF', 'Provident Fund (12%)', 'deduction', ee, epfWage);
    L('EPS', 'Employer: Pension Fund (8.33%)', 'employer', eps, epsWage); L('PF_ER', 'Employer: Provident Fund', 'employer', r0(epfWage * 0.12) - eps);
    L('EDLI', 'Employer: EDLI (0.5%)', 'employer', r0(epsWage * 0.005), epsWage); L('PF_ADM', 'Employer: PF admin (0.5%)', 'employer', r0(epfWage * 0.005));
  }
  // ESI
  if (e.esi_on) {
    const esiWage = earn.filter(l => l.esi_wage).reduce((a, l) => a + l.amount, 0);
    const forCover = earn.filter(l => l.esi_wage && l.code !== 'OT').reduce((a, l) => a + l.full, 0);
    const ps = esiPeriodStart(month);
    const earlier = (await db.query(`select bool_or(exists (select 1 from jsonb_array_elements(s.lines) x where x->>'code' in ('ESI','ESI_ER'))) covered, count(*) n from payslip s join payroll_run p on p.id = s.run_id
      where s.employee_id = $1 and p.status = 'posted' and p.month >= $2 and p.month < $3`, [emp.id, ps, month])).rows[0];
    const covered = Number(earlier.n) > 0 ? !!earlier.covered : forCover <= ESI_LIMIT;
    if (covered && esiWage > 0) {
      const daily = emp.totals?.paid_days ? esiWage / emp.totals.paid_days : esiWage / 30;
      L('ESI', 'ESI (0.75%)', 'deduction', daily <= ESI_LOW_DAILY ? 0 : up(esiWage * 0.0075)); L('ESI_ER', 'Employer: ESI (3.25%)', 'employer', up(esiWage * 0.0325), esiWage);
    }
  }
  // Professional tax
  L('PT', 'Professional Tax', 'deduction', await ptFor(db, c, e.pt_state || co?.state_code || null, e.gender, gross, month));
  // Labour welfare fund
  const lwf = (await setting(db, c, 'hr.lwf'))?.[e.pt_state || co?.state_code]; if (lwf && Array.isArray(lwf.months) && lwf.months.includes(+month.slice(5))) { L('LWF', 'Labour Welfare Fund', 'deduction', Number(lwf.ee) || 0); L('LWF_ER', 'Employer: Labour Welfare Fund', 'employer', Number(lwf.er) || 0); }
  return out;
}
statutoryHooks.push(statutoryLines);

export const dueDate = (kind: string, month: string) => { const [y, m] = month.split('-').map(Number); const ny = m === 12 ? y + 1 : y, nm = m % 12;
  if (kind === 'tds') return m === 3 ? `${y}-04-30` : new Date(Date.UTC(ny, nm, 7)).toISOString().slice(0, 10);
  return kind === 'pt' ? new Date(Date.UTC(ny, nm + 1, 0)).toISOString().slice(0, 10) : new Date(Date.UTC(ny, nm, 15)).toISOString().slice(0, 10); };

/** The month's statements from posted payroll: PF (ECR), ESI, PT, LWF. */
export async function statements(db: Db, c: string, month: string) {
  const slips = (await db.query(`select s.id, s.employee_id, e.code, e.name, e.uan, e.esic_no, e.pt_state, s.month_days, s.paid_days::float, s.lop_days::float, s.lines, s.gross::float
    from payslip s join payroll_run p on p.id = s.run_id join employee e on e.id = s.employee_id where s.company_id = $1 and p.month = $2 and p.status = 'posted' order by e.name`, [c, month])).rows;
  const amt = (s: any, code: string) => s.lines.filter((l: any) => l.code === code).reduce((a: number, l: any) => a + l.amount, 0);
  const ceil = pfCeiling(month);
  const pf = slips.filter(s => amt(s, 'PF') || amt(s, 'PF_ER') || amt(s, 'EPS')).map(s => {
    const ee = amt(s, 'PF'), eps = amt(s, 'EPS'), er = amt(s, 'PF_ER');
    const base = (code: string) => s.lines.find((l: any) => l.code === code)?.base;
    const epfWage = base('PF') ?? r0(ee / 0.12); const edliWage = base('EDLI') ?? Math.min(epfWage, ceil);
    return { employee_id: s.employee_id, uan: s.uan, name: s.name, gross: s.gross, epf_wage: epfWage, eps_wage: eps ? base('EPS') ?? edliWage : 0, edli_wage: edliWage, ee, eps, er, ncp_days: Math.round(s.lop_days), refund: 0, edli: amt(s, 'EDLI'), admin: amt(s, 'PF_ADM') };
  });
  const pfTot = { ee: 0, eps: 0, er: 0, edli: 0, admin: 0 } as any; for (const r of pf as any[]) for (const k of Object.keys(pfTot)) pfTot[k] += r[k];
  const adminMin = pf.length ? Math.max(500 - pfTot.admin, 0) : 0;
  const esi = slips.filter(s => amt(s, 'ESI_ER')).map(s => ({ employee_id: s.employee_id, ip_no: s.esic_no, name: s.name, days: s.paid_days, wages: s.lines.find((l: any) => l.code === 'ESI_ER')?.base ?? r0(amt(s, 'ESI_ER') / 0.0325), ee: amt(s, 'ESI'), er: amt(s, 'ESI_ER') }));
  const pt = slips.filter(s => amt(s, 'PT')).map(s => ({ employee_id: s.employee_id, name: s.name, state: s.pt_state, gross: s.gross, pt: amt(s, 'PT') }));
  const lwf = slips.filter(s => amt(s, 'LWF') || amt(s, 'LWF_ER')).map(s => ({ employee_id: s.employee_id, name: s.name, ee: amt(s, 'LWF'), er: amt(s, 'LWF_ER') }));
  const paid = (await db.query(`select kind, sum(sp.amount)::float amount, string_agg(v.number, ', ') vouchers from statutory_payment sp left join voucher v on v.id = sp.voucher_id
    where sp.company_id = $1 and sp.month = $2 and (v.id is null or v.status = 'posted') group by kind`, [c, month])).rows;
  const paidOf = (k: string) => paid.find((p: any) => p.kind === k) ?? { amount: 0, vouchers: null };
  const sum = (rows: any[], ...ks: string[]) => rows.reduce((a, r) => a + ks.reduce((b, k) => b + (r[k] || 0), 0), 0);
  const tds = slips.filter(s => amt(s, 'TDS')).map(s => ({ employee_id: s.employee_id, name: s.name, tds: amt(s, 'TDS') }));
  const due = { pf: sum(pf, 'ee', 'eps', 'er', 'edli', 'admin') + adminMin, esi: sum(esi, 'ee', 'er'), pt: sum(pt, 'pt'), lwf: sum(lwf, 'ee', 'er'), tds: sum(tds, 'tds') };
  const ecr = pf.map(r => [r.uan ?? '', r.name, r.gross, r.epf_wage, r.eps_wage, r.edli_wage, r.ee, r.eps, r.er, r.ncp_days, r.refund].join('#~#')).join('\n');
  return { month, ceiling: ceil, pf: { rows: pf, totals: { ...pfTot, admin_min_topup: adminMin }, ecr, missing_uan: pf.filter(r => !r.uan).map(r => r.name) },
    esi: { rows: esi, missing_ip: esi.filter(r => !r.ip_no).map(r => r.name) }, pt: { rows: pt }, lwf: { rows: lwf }, tds: { rows: tds },
    dues: Object.fromEntries(Object.entries(due).map(([k, v]) => [k, { amount: v, paid: paidOf(k).amount, vouchers: paidOf(k).vouchers, due_date: dueDate(k, month) }])) };
}

export function registerStatutory(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: any, url: string, payload: any) => { const x = await app.inject({ method: 'POST', url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(body.error || 'Could not save', x.statusCode); return body; };
  const ledgerFor = async (c: string, code: string, name: string, group: string) => (await db.query(`select id from ledger where company_id = $1 and system_code = $2`, [c, code])).rows[0]?.id
    ?? (await db.query(`insert into ledger (company_id, group_id, system_code, name) select $1, id, $2, $3 from account_group where company_id = $1 and code = $4 returning id`, [c, code, name, group])).rows[0].id;

  app.get('/api/payroll/statutory', h(async (req) => { const m = req.query?.month; if (!isMonth(m)) throw new Bad('Month as YYYY-MM'); return statements(db, companyOf(req), m); }));
  app.get('/api/payroll/statutory/rules', h(async (req) => {
    const c = companyOf(req); const m = isMonth(req.query?.month) ? req.query.month : new Date().toISOString().slice(0, 7);
    return { pf: { employee: 12, eps: 8.33, epf: 3.67, edli: 0.5, admin: 0.5, admin_min: 500, ceiling: pfCeiling(m), full_wages: !!(await setting(db, c, 'hr.pf_full_wages')) },
      esi: { employee: 0.75, employer: 3.25, limit: ESI_LIMIT, low_daily: ESI_LOW_DAILY }, pt: Object.entries(PT).map(([k, v]) => ({ state: k, name: v.note, slabs: v.slabs.map(([a, b]) => [a === Infinity ? null : a, b]), women: v.women?.map(([a, b]) => [a === Infinity ? null : a, b]) ?? null, feb: v.feb ?? null })),
      pt_own: await setting(db, c, 'hr.pt_slabs'), lwf: await setting(db, c, 'hr.lwf') };
  }));
  // Pay a month's dues from the bank: Dr the payable (and the admin top-up to employer PF), Cr bank.
  app.post('/api/payroll/statutory/pay', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const k = String(b.kind); if (!KIND[k]) throw new Bad('PF, ESI, PT, LWF or TDS');
    if (!isMonth(b.month)) throw new Bad('Month as YYYY-MM'); const st = await statements(db, c, b.month); const d = (st.dues as any)[k];
    const left = Math.round((d.amount - d.paid) * 100) / 100; if (left <= 0) throw new Bad(`Nothing left to pay for ${KIND[k].name}, ${monthName(b.month)}`, 409);
    const bank = (await db.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code in ('bank','cash','bod')`, [b.bank_ledger_id, c])).rows[0];
    if (!bank) throw new Bad('Choose the bank account the challan is paid from');
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(b.date)) ? b.date : new Date().toISOString().slice(0, 10);
    const pay = await ledgerFor(c, KIND[k].ledger, KIND[k].label, 'cl');
    const topup = k === 'pf' && !d.paid ? st.pf.totals.admin_min_topup : 0;
    const lines: any[] = [{ ledger_id: pay, dr: left - topup }]; if (topup) lines.push({ ledger_id: await ledgerFor(c, 'er_pf', 'Employer PF and EDLI', 'ie'), dr: topup }); lines.push({ ledger_id: bank.id, cr: left });
    const ref = str(b.ref_no, 40);
    const v = await call(req, '/api/vouchers', { type: 'payment', date, narration: `${KIND[k].name} for ${monthName(b.month)}${ref ? ', challan ' + ref : ''}${date > d.due_date ? ` (paid after due date ${d.due_date.split('-').reverse().join('-')})` : ''}`, lines });
    const r = (await db.query(`insert into statutory_payment (company_id, kind, month, amount, ref_no, voucher_id, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, k, b.month, left, ref || null, v.id, req.user.id])).rows[0];
    await audit(db, req, 'statutory_payment', r.id, 'insert', null, { kind: k, month: b.month, amount: left, voucher: v.number });
    return { id: r.id, voucher: v.number, amount: left, late: date > d.due_date };
  }));
}
