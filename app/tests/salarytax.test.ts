// HR-04 TDS on salary: the tax computation (new and old regime, rebate and marginal relief), monthly TDS spread over the
// months left, declarations, Form 130 certificate and Form 138 quarterly statement, and paying the TDS.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { taxFor } from '../server/src/routes/salarytax.ts';

let s: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
let emp = '';
const A = (taxable: number, o: any = {}) => ({ gross: taxable, taxable, basic: taxable / 2, hra: 0, pf: 0, pt: 0, ...o });

before(async () => {
  s = await signedIn('owner');
  emp = ok(await s.call('POST', '/api/hr/employees', { name: 'Kavya Iyer', doj: '2026-11-01', pan: 'ABCPI1234K', pf_on: false, esi_on: false })).id;
  ok(await s.call('PUT', `/api/payroll/structure/${emp}`, { from_date: '2026-11-01', lines: [{ code: 'BASIC', value: 300000 }] }));
});
after(async () => { await s.done(); });

test('salary tax: new regime slabs, rebate and marginal relief', () => {
  assert.equal(taxFor('new', 35, A(1275000), {}).tax, 0);                       // 12,00,000 after standard deduction: rebate
  const m = taxFor('new', 35, A(1300000), {}); assert.equal(m.total_income, 1225000); assert.equal(m.tax, 26000);   // marginal relief: tax 25,000 + cess
  assert.equal(taxFor('new', 35, A(1500000), {}).tax, 97500);
  assert.equal(taxFor('new', 35, A(6000000), {}).surcharge > 0, true);
});

test('salary tax: old regime with HRA, 80C and senior citizen slabs', () => {
  assert.equal(taxFor('old', 35, A(550000), {}).tax, 0);                        // 5,00,000: rebate 12,500
  const o = taxFor('old', 35, A(1200000, { basic: 600000, hra: 240000, pf: 72000, pt: 2500 }), { rent_month: 25000, metro: true, sec80c: 100000 });
  assert.equal(o.exempt[0][1], 240000);                                          // least of HRA 2,40,000, rent less 10% basic 2,40,000, 50% basic
  assert.deepEqual(o.chapter_via[0], ['80C (incl. employee PF)', 150000]);
  assert.equal(o.total_income, 1200000 - 240000 - 50000 - 2500 - 150000);
  const young = taxFor('old', 35, A(900000), {}), senior = taxFor('old', 62, A(900000), {});
  assert.ok(senior.tax < young.tax);
});

test('salary tax: monthly TDS on the payslip, declarations, Form 130 and 138, deposit', async () => {
  const nov = ok(await s.call('GET', '/api/payroll/preview?month=2026-11')).slips[0];
  const tds = nov.lines.find((l: any) => l.code === 'TDS'); assert.equal(tds.amount, 19500);     // 15 lakh for Nov-Mar: 97,500 over 5 months
  let run = ok(await s.call('POST', '/api/payroll/runs', { month: '2026-11' })); ok(await s.call('POST', `/api/payroll/runs/${run.id}/post`, { allow_unmarked: true }));
  const dec = ok(await s.call('GET', '/api/payroll/preview?month=2026-12')).slips[0];
  assert.equal(dec.lines.find((l: any) => l.code === 'TDS').amount, 19500);
  const t = ok(await s.call('GET', '/api/payroll/tax?month=2026-11')); const r = t.rows[0];
  assert.equal(r.tax_new, 97500); assert.equal(r.tds_so_far, 19500); assert.equal(r.better, 'new');
  assert.equal((await s.call('PUT', `/api/payroll/tax/${emp}`, { month: '2026-11', regime: 'old', items: { rent_month: 20000 } })).status, 400);   // landlord PAN needed
  ok(await s.call('PUT', `/api/payroll/tax/${emp}`, { month: '2026-11', regime: 'old', items: { sec80c: 150000, sec80d: 25000 } }));
  const dec2 = ok(await s.call('GET', '/api/payroll/preview?month=2026-12')).slips[0];
  assert.ok(dec2.lines.find((l: any) => l.code === 'TDS').amount > 19500);       // old regime costs more here
  ok(await s.call('PUT', `/api/payroll/tax/${emp}`, { month: '2026-11', regime: 'new', items: {} }));
  const f130 = ok(await s.call('GET', `/api/payroll/form130/${emp}?year=2026`));
  assert.equal(f130.quarters[2].tds, 19500); assert.equal(f130.quarters[2].paid, 300000); assert.equal(f130.employee.pan, 'ABCPI1234K');
  assert.ok(f130.missing.includes('company TAN'));
  const f138 = ok(await s.call('GET', '/api/payroll/form138?year=2026&q=3')); assert.equal(f138.rows.length, 1); assert.equal(f138.totals.tds, 19500); assert.equal(f138.due, '31 January');
  const st = ok(await s.call('GET', '/api/payroll/statutory?month=2026-11')); assert.equal(st.dues.tds.amount, 19500); assert.equal(st.dues.tds.due_date, '2026-12-07');
  const paid = ok(await s.call('POST', '/api/payroll/statutory/pay', { kind: 'tds', month: '2026-11', bank_ledger_id: await s.ledger('cash'), date: '2026-12-05', ref_no: 'CIN0001' }));
  assert.equal(paid.amount, 19500);
  assert.equal(ok(await s.call('GET', '/api/payroll/form138?year=2026&q=3')).totals.deposited, 19500);
});
