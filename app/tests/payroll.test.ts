// HR-02 salary structures and payslips: pay worked out from attendance (loss of pay, overtime), one-off lines, salary journal, payment, cancel.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let s: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
let asha = '', ravi = '', nina = '', run: any;
const nov = (d: number) => `2026-11-${String(d).padStart(2, '0')}`;

before(async () => {
  s = await signedIn('owner');
  asha = ok(await s.call('POST', '/api/hr/employees', { name: 'Asha Rao', doj: '2026-04-01', pf_on: false, esi_on: false })).id;
  ravi = ok(await s.call('POST', '/api/hr/employees', { name: 'Ravi Kumar', doj: '2026-11-16', pf_on: false, esi_on: false })).id;
  nina = ok(await s.call('POST', '/api/hr/employees', { name: 'Nina Shah', doj: '2026-04-01' })).id;   // no structure
  const marks: any[] = [];
  for (let d = 1; d <= 30; d++) if (new Date(nov(d)).getUTCDay() !== 0) { marks.push({ employee_id: asha, date: nov(d), status: d === 3 ? 'A' : 'P', ot_hours: d === 4 ? 4 : 0 }); if (d >= 16) marks.push({ employee_id: ravi, date: nov(d), status: 'P' }); }
  for (let d = 1; d <= 30; d++) if (new Date(nov(d)).getUTCDay() !== 0) marks.push({ employee_id: nina, date: nov(d), status: 'P' });
  ok(await s.call('POST', '/api/hr/attendance/bulk', { marks }));
});
after(async () => { await s.done(); });

test('payroll: structures need basic and check percentages', async () => {
  assert.equal((await s.call('PUT', `/api/payroll/structure/${asha}`, { from_date: '2026-04-01', lines: [{ code: 'HRA', value: 40 }] })).status, 400);
  assert.equal((await s.call('PUT', `/api/payroll/structure/${asha}`, { from_date: '2026-04-01', lines: [{ code: 'BASIC', value: 15000 }, { code: 'HRA', value: 140 }] })).status, 400);
  ok(await s.call('PUT', `/api/payroll/structure/${asha}`, { from_date: '2026-04-01', lines: [{ code: 'BASIC', value: 15000 }, { code: 'HRA', value: 40 }, { code: 'SPL', value: 9000 }, { code: 'OT', value: 2 }] }));
  ok(await s.call('PUT', `/api/payroll/structure/${ravi}`, { from_date: '2026-11-16', lines: [{ code: 'BASIC', value: 12000 }, { code: 'CONV', value: 1500 }] }));
  const st = ok(await s.call('GET', '/api/payroll/structures?on=2026-11-30'));
  assert.equal(st.rows.find((r: any) => r.id === asha).monthly_gross, 30000);
  assert.equal((await s.call('PUT', '/api/payroll/components/PF', { name: 'PF', kind: 'deduction' })).status, 400);
});

test('payroll: work out the month from attendance', async () => {
  const p = ok(await s.call('GET', '/api/payroll/preview?month=2026-11'));
  assert.deepEqual(p.missing.map((m: any) => m.name), ['Nina Shah']);
  const a = p.slips.find((x: any) => x.employee_id === asha);
  assert.equal(a.paid_days, 29); assert.equal(a.lop_days, 1);
  const L = Object.fromEntries(a.lines.map((l: any) => [l.code, l.amount]));
  assert.equal(L.BASIC, 14500); assert.equal(L.HRA, 5800); assert.equal(L.SPL, 8700);
  assert.equal(L.OT, 1000);                                   // 30000 / 30 / 8 = 125 an hour x 2 x 4 h
  assert.equal(a.gross, 30000);
  const r = p.slips.find((x: any) => x.employee_id === ravi);
  assert.equal(r.paid_days, 15); assert.equal(r.gross, 6750);   // half a month
});

test('payroll: draft, one-off lines, post, pay, cancel', async () => {
  run = ok(await s.call('POST', '/api/payroll/runs', { month: '2026-11' }));
  assert.equal(run.status, 'draft'); assert.equal(run.slips.length, 2);
  run = ok(await s.call('PUT', `/api/payroll/runs/${run.id}/adjust/${asha}`, { adjust: [{ name: 'Diwali Bonus', kind: 'earning', amount: 5000 }, { code: 'ADV', kind: 'deduction', amount: 2000 }] }));
  const a = run.slips.find((x: any) => x.employee_id === asha); assert.equal(a.gross, 35000); assert.equal(a.net, 32800);   // professional tax 200 (Maharashtra)
  assert.equal((await s.call('PUT', `/api/payroll/runs/${run.id}/adjust/${ravi}`, { adjust: [{ name: 'Loan', kind: 'deduction', amount: 99999 }] })).status, 400);
  run = ok(await s.call('POST', '/api/payroll/runs', { month: '2026-11' }));            // remake keeps the one-off lines
  assert.equal(run.slips.find((x: any) => x.employee_id === asha).net, 32800);
  run = ok(await s.call('POST', `/api/payroll/runs/${run.id}/post`, {}));
  assert.equal(run.status, 'posted');
  const v = ok(await s.call('GET', `/api/vouchers/${run.voucher_id}`));
  const dr = v.lines.reduce((t: number, l: any) => t + (+l.dr || 0), 0); assert.equal(dr, 41750);
  assert.ok(v.lines.some((l: any) => +l.cr === 2000)); assert.ok(v.lines.some((l: any) => +l.cr === 200)); assert.ok(v.lines.some((l: any) => +l.cr === 39550));
  assert.equal((await s.call('POST', '/api/payroll/runs', { month: '2026-11' })).status, 409);
  assert.equal((await s.call('PUT', `/api/payroll/structure/${asha}`, { from_date: '2026-11-01', lines: [{ code: 'BASIC', value: 1 }] })).status, 409);
  const bank = await s.ledger('cash');
  run = ok(await s.call('POST', `/api/payroll/runs/${run.id}/pay`, { bank_ledger_id: bank, date: '2026-12-01' }));
  assert.ok(run.pay_voucher);
  const slips = ok(await s.call('GET', `/api/payroll/payslips?employee_id=${asha}`)); assert.equal(slips.length, 1);
  const ps = ok(await s.call('GET', `/api/payroll/payslips/${slips[0].id}`)); assert.equal(ps.month_name, 'November 2026'); assert.equal(ps.ytd.net, 32800);
  assert.equal((await s.call('POST', `/api/payroll/runs/${run.id}/cancel`, {})).status, 400);
  ok(await s.call('POST', `/api/payroll/runs/${run.id}/cancel`, { reason: 'Test' }));
  assert.equal(ok(await s.call('GET', `/api/vouchers/${run.voucher_id}`)).status, 'cancelled');
  assert.equal(ok(await s.call('GET', '/api/payroll/runs')).find((r: any) => r.id === run.id).status, 'cancelled');
});
