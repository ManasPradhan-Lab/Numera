// HR-05 loans and advances recovered through payroll, NPS contributions and gratuity.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let s: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
let ana = '', old = '', bank = '';
const post = async (month: string) => { const r = ok(await s.call('POST', '/api/payroll/runs', { month })); return ok(await s.call('POST', `/api/payroll/runs/${r.id}/post`, { allow_unmarked: true })); };

before(async () => {
  s = await signedIn('owner'); bank = await s.ledger('cash');
  ana = ok(await s.call('POST', '/api/hr/employees', { name: 'Ana Pinto', doj: '2026-04-01', pf_on: false, esi_on: false, nps_pran: '110012345678', nps_er_pct: 10, nps_ee_pct: 5 })).id;
  ok(await s.call('PUT', `/api/payroll/structure/${ana}`, { from_date: '2026-04-01', lines: [{ code: 'BASIC', value: 20000 }, { code: 'HRA', value: 40 }] }));
  old = ok(await s.call('POST', '/api/hr/employees', { name: 'Om Prakash', doj: '2019-11-20', pf_on: false, esi_on: false })).id;
  ok(await s.call('PUT', `/api/payroll/structure/${old}`, { from_date: '2019-11-20', lines: [{ code: 'BASIC', value: 26000 }] }));
});
after(async () => { await s.done(); });

test('benefits: NPS needs a PRAN and stays within limits', async () => {
  assert.equal((await s.call('POST', '/api/hr/employees', { name: 'X', doj: '2026-04-01', nps_er_pct: 10 })).status, 400);
  assert.equal((await s.call('POST', '/api/hr/employees', { name: 'X', doj: '2026-04-01', nps_pran: '110012345678', nps_er_pct: 15 })).status, 400);
  const p = ok(await s.call('GET', '/api/payroll/preview?month=2026-10')); const a = p.slips.find((x: any) => x.employee_id === ana);
  const L = Object.fromEntries(a.lines.map((l: any) => [l.code, l.amount])); assert.equal(L.NPS, 1000); assert.equal(L.NPS_ER, 2000);
  assert.equal(a.net, 20000 + 8000 - 1000 - (L.PT ?? 0));
});

test('benefits: a loan is paid from the bank and recovered month by month', async () => {
  assert.equal((await s.call('POST', '/api/payroll/loans', { employee_id: ana, amount: 30000, emi: 40000, given_on: '2026-10-05', start_month: '2026-10', bank_ledger_id: bank })).status, 400);
  ok(await s.call('POST', '/api/payroll/loans', { employee_id: ana, kind: 'loan', amount: 25000, emi: 10000, given_on: '2026-10-05', start_month: '2026-10', bank_ledger_id: bank }));
  const oct = await post('2026-10');
  const a = oct.slips.find((x: any) => x.employee_id === ana); assert.equal(a.lines.find((l: any) => l.code === 'LOAN').amount, 10000);
  const v = ok(await s.call('GET', `/api/vouchers/${oct.voucher_id}`)); const dr = v.lines.reduce((t: number, l: any) => t + (+l.dr || 0), 0), cr = v.lines.reduce((t: number, l: any) => t + (+l.cr || 0), 0); assert.equal(dr, cr);
  let loan = ok(await s.call('GET', `/api/payroll/loans?employee_id=${ana}`))[0]; assert.equal(loan.balance, 15000); assert.equal(loan.months_left, 2);
  ok(await s.call('POST', `/api/payroll/loans/${loan.id}/skip`, { month: '2026-11' }));
  const nov = ok(await s.call('GET', '/api/payroll/preview?month=2026-11')).slips.find((x: any) => x.employee_id === ana);
  assert.equal(nov.lines.find((l: any) => l.code === 'LOAN'), undefined);              // skipped month
  ok(await s.call('POST', `/api/payroll/loans/${loan.id}/repay`, { amount: 5000, bank_ledger_id: bank, date: '2026-11-10' }));
  const dec = ok(await s.call('GET', '/api/payroll/preview?month=2026-12')).slips.find((x: any) => x.employee_id === ana);
  assert.equal(dec.lines.find((l: any) => l.code === 'LOAN').amount, 10000);
  loan = ok(await s.call('GET', `/api/payroll/loans?employee_id=${ana}`))[0]; assert.equal(loan.balance, 10000);
  assert.equal((await s.call('POST', `/api/payroll/loans/${loan.id}/close`, {})).status, 409);
});

test('benefits: gratuity liability, provision and payment on leaving', async () => {
  const g = ok(await s.call('GET', '/api/payroll/gratuity?on=2026-10-31'));
  const o = g.rows.find((r: any) => r.employee_id === old); assert.equal(o.years, 7);            // 6 years 11 months: more than 6 months counts
  assert.equal(o.wages, 26000); assert.equal(o.amount, 105000); assert.equal(o.eligible, true);   // 26,000 × 15/26 × 7
  assert.equal(g.rows.find((r: any) => r.employee_id === ana).eligible, false);
  const pv = ok(await s.call('POST', '/api/payroll/gratuity/provision', { date: '2026-10-31' })); assert.ok(pv.amount >= 105000);
  assert.equal((await s.call('POST', '/api/payroll/gratuity/provision', { date: '2026-10-31' })).status, 409);
  assert.equal((await s.call('POST', `/api/payroll/gratuity/pay/${ana}`, { bank_ledger_id: bank, date: '2026-10-31' })).status, 409);
  const paid = ok(await s.call('POST', `/api/payroll/gratuity/pay/${old}`, { bank_ledger_id: bank, date: '2026-10-31' })); assert.equal(paid.amount, 105000);
  assert.equal((await s.call('POST', `/api/payroll/gratuity/pay/${old}`, { bank_ledger_id: bank, date: '2026-10-31' })).status, 409);
  assert.equal(ok(await s.call('GET', '/api/payroll/gratuity?on=2026-10-31')).rows.find((r: any) => r.employee_id === old).paid, true);
});
