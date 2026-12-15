// FLW-14 Salary bank advice: the list (and CSV for the bank's bulk upload) of each employee's account, IFSC and net pay
// for a posted payroll run, with those missing bank details named. FLW-15 payslip PDF for email (mail.ts).
// FLW-16 GST Payable balance, so "Pay GST" on GSTR-3B can fill the payment voucher.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, todayIst } from './common.ts';
import { simplePdf } from '../lib/simplepdf.ts';
import { inWords } from '../lib/words.ts';

const inr = (n: number) => (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const monthName = (m: string) => new Date(m + '-01T00:00:00Z').toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const isUuid = (v: unknown) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
const csvCell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export async function bankAdvice(db: pg.Pool | pg.PoolClient, c: string, runId: string) {
  if (!isUuid(runId)) throw new Bad('No such payroll run', 404);
  const r = (await db.query(`select r.id, r.month, r.status, p.number pay_voucher, to_char(p.date,'YYYY-MM-DD') paid_on,
      (select l.name from voucher_line vl join ledger l on l.id = vl.ledger_id where vl.voucher_id = r.pay_voucher_id and vl.cr > 0 limit 1) bank,
      (select l.bank from voucher_line vl join ledger l on l.id = vl.ledger_id where vl.voucher_id = r.pay_voucher_id and vl.cr > 0 limit 1) bank_acct,
      co.name company from payroll_run r join company co on co.id = r.company_id left join voucher p on p.id = r.pay_voucher_id where r.id = $1 and r.company_id = $2`, [runId, c])).rows[0];
  if (!r) throw new Bad('No such payroll run', 404);
  if (r.status !== 'posted') throw new Bad('Post the salary first', 409);
  const slips = (await db.query(`select e.code, e.name, e.bank, s.net::float net from payslip s join employee e on e.id = s.employee_id where s.run_id = $1 and s.net > 0 order by e.name`, [runId])).rows;
  const rows = slips.filter((s: any) => s.bank?.acno && s.bank?.ifsc).map((s: any) => ({ code: s.code, name: s.bank.name || s.name, employee: s.name, acno: s.bank.acno, ifsc: s.bank.ifsc, net: s.net }));
  const missing = slips.filter((s: any) => !(s.bank?.acno && s.bank?.ifsc)).map((s: any) => ({ code: s.code, name: s.name, net: s.net }));
  const total = Math.round(rows.reduce((a: number, x: any) => a + x.net, 0) * 100) / 100;
  return { run_id: r.id, month: r.month, month_name: monthName(r.month), company: r.company, pay_voucher: r.pay_voucher, paid_on: r.paid_on, bank: r.bank, bank_acno: r.bank_acct?.acno || null,
    rows, missing, total, words: inWords(total), today: todayIst() };
}

/** A payslip as a PDF (the PSL1 payslip in plain form) for email. */
export async function payslipPdf(s: any) {
  const earn = (s.lines || []).filter((l: any) => l.kind === 'earning' && l.amount), ded = (s.lines || []).filter((l: any) => l.kind === 'deduction' && l.amount);
  const n = Math.max(earn.length, ded.length); const rows: string[][] = [];
  for (let i = 0; i < n; i++) rows.push([earn[i]?.name || '', earn[i] ? inr(earn[i].amount) : '', ded[i]?.name || '', ded[i] ? inr(ded[i].amount) : '']);
  rows.push(['Gross earnings', inr(s.gross), 'Total deductions', inr(s.deductions)]);
  const a = s.company_address || {};
  return simplePdf({
    title: 'Payslip ' + monthName(s.month), from: [s.company, ...(typeof a === 'string' ? [a] : [a.line1, a.line2, [a.city, a.pin].filter(Boolean).join(' - ')].filter(Boolean))],
    meta: [`Paid days ${s.paid_days} of ${s.month_days}`, ...(s.lop_days ? [`Loss of pay ${s.lop_days} days`] : [])],
    to: { label: 'Employee', lines: [`${s.name} (${s.code})`, [s.designation, s.department].filter(Boolean).join(', '), ...(s.pan ? ['PAN ' + s.pan] : []), ...(s.uan ? ['UAN ' + s.uan] : []), ...(s.bank?.acno ? [`Bank A/c ending ${String(s.bank.acno).slice(-4)}`] : [])].filter(Boolean) },
    cols: [{ h: 'Earnings', w: 170 }, { h: 'Rs.', w: 85, right: true }, { h: 'Deductions', w: 170 }, { h: 'Rs.', w: 90, right: true }],
    rows, bold: [rows.length - 1],
    after: [`Net pay: Rs. ${inr(s.net)}`, `In words: ${s.net_words || inWords(s.net)}`, '', 'This is a computer-made payslip and needs no signature.'],
  });
}

export function registerFlowPay(app: FastifyInstance, db: pg.Pool) {
  const payrollOnly = (req: any) => { if (!['owner', 'accountant'].includes(req.user?.role)) throw new Bad('Only the owner or accountant sees salary bank details', 403); };
  app.get('/api/payroll/runs/:id/bank-advice', h(async (req) => { payrollOnly(req); return bankAdvice(db, companyOf(req), req.params.id); }));
  app.get('/api/payroll/runs/:id/bank-advice.csv', h(async (req, reply) => {
    payrollOnly(req); const a = await bankAdvice(db, companyOf(req), req.params.id);
    const lines = [['Sr', 'Beneficiary name', 'Account number', 'IFSC', 'Amount', 'Narration'], ...a.rows.map((x: any, i: number) => [i + 1, x.name, x.acno, x.ifsc, x.net.toFixed(2), `Salary ${a.month} ${x.code}`])];
    reply.header('content-type', 'text/csv; charset=utf-8').header('content-disposition', `attachment; filename="Salary bank advice ${a.month}.csv"`);
    return lines.map(l => l.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }));
  // FLW-16 What is still owed on GST Payable (credit balance), for "Pay GST" after the GSTR-3B set-off.
  app.get('/api/gst/payable', h(async (req) => {
    const c = companyOf(req);
    const l = (await db.query(`select l.id, l.name, (coalesce(l.opening_balance,0) + coalesce((select sum(b.dr - b.cr) from book_line b where b.ledger_id = l.id), 0))::float bal
      from ledger l where l.company_id = $1 and l.system_code = 'gst_payable'`, [c])).rows[0];
    return { ledger_id: l?.id || null, ledger: l?.name || 'GST Payable', due: l ? Math.max(0, Math.round(-l.bal * 100) / 100) : 0 };
  }));
}
