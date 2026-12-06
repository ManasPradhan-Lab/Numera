// HR-06 expense claims: lines and bills, submit, approve (never your own), book, repay from the bank or with salary.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let s: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
let emp = '', travel = '', food = '', bank = '';
const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').toString('base64');

before(async () => {
  s = await signedIn('owner'); bank = await s.ledger('cash');
  travel = ok(await s.call('POST', '/api/ledgers', { name: 'Travelling Expenses', group_id: await s.group('ie') })).id;
  food = ok(await s.call('POST', '/api/ledgers', { name: 'Staff Welfare', group_id: await s.group('ie') })).id;
  emp = ok(await s.call('POST', '/api/hr/employees', { name: 'Riya Sen', doj: '2026-04-01', pf_on: false, esi_on: false })).id;
  ok(await s.call('PUT', `/api/payroll/structure/${emp}`, { from_date: '2026-04-01', lines: [{ code: 'BASIC', value: 20000 }] }));
});
after(async () => { await s.done(); });

test('claims: lines are checked and bills are needed above the limit', async () => {
  assert.equal((await s.call('POST', '/api/claims', { employee_id: emp, title: 'Trip', lines: [{ date: '2099-01-01', ledger_id: travel, amount: 100 }] })).status, 400);
  assert.equal((await s.call('POST', '/api/claims', { employee_id: emp, title: 'Trip', lines: [{ date: '2026-11-03', ledger_id: bank, amount: 100 }] })).status, 400);   // not an expense head
  const x = ok(await s.call('POST', '/api/claims', { employee_id: emp, title: 'Pune visit', lines: [{ date: '2026-11-03', ledger_id: travel, amount: 1800, bill_no: 'TKT-1' }, { date: '2026-11-04', ledger_id: food, amount: 350 }] }));
  assert.equal(x.number, 'EC/0001'); assert.equal(x.total, 2150);
  const r = await s.call('POST', `/api/claims/${x.id}/submit`, {}); assert.equal(r.status, 422); assert.match(r.body.error, /line 1/);
  assert.equal((await s.call('POST', `/api/claims/${x.id}/receipts`, { line_no: 1, name: 'ticket.exe', mime: 'application/x-msdownload', data: png })).status, 400);
  const rc = ok(await s.call('POST', `/api/claims/${x.id}/receipts`, { line_no: 1, name: 'ticket.png', mime: 'image/png', data: png }));
  const f = await s.call('GET', `/api/claims/${x.id}/receipts/${rc.id}`); assert.equal(f.status, 200); assert.equal(f.headers['content-type'], 'image/png');
  ok(await s.call('POST', `/api/claims/${x.id}/submit`, {}));
  assert.equal((await s.call('PUT', `/api/claims/${x.id}`, { title: 'x' })).status, 409);
  assert.equal((await s.call('POST', `/api/claims/${x.id}/reject`, {})).status, 400);       // needs a reason
  ok(await s.call('POST', `/api/claims/${x.id}/approve`, {}));
  const p = ok(await s.call('POST', `/api/claims/${x.id}/post`, { date: '2026-11-10' }));
  const v = ok(await s.call('GET', `/api/vouchers/${p.voucher_id}`)); assert.equal(v.lines.length, 3);
  const paid = ok(await s.call('POST', `/api/claims/${x.id}/pay`, { bank_ledger_id: bank, date: '2026-11-12' })); assert.equal(paid.status, 'paid');
  assert.equal((await s.call('POST', `/api/claims/${x.id}/cancel`, {})).status, 409);
});

test('claims: repaid with salary as a non-taxable line, and no self-approval', async () => {
  const x = ok(await s.call('POST', '/api/claims', { employee_id: emp, title: 'Client lunch', pay_mode: 'salary', lines: [{ date: '2026-11-20', ledger_id: food, amount: 400 }] }));
  ok(await s.call('POST', `/api/claims/${x.id}/submit`, {})); ok(await s.call('POST', `/api/claims/${x.id}/approve`, {})); ok(await s.call('POST', `/api/claims/${x.id}/post`, { date: '2026-11-25' }));
  assert.equal((await s.call('POST', `/api/claims/${x.id}/pay`, { bank_ledger_id: bank })).status, 409);
  let run = ok(await s.call('POST', '/api/payroll/runs', { month: '2026-11' }));
  const sl = run.slips[0]; const re = sl.lines.find((l: any) => l.code === 'REIMB'); assert.equal(re.amount, 400); assert.equal(re.taxable, false);
  run = ok(await s.call('POST', `/api/payroll/runs/${run.id}/post`, { allow_unmarked: true }));
  assert.equal(ok(await s.call('GET', `/api/claims/${x.id}`)).status, 'paid');
  const dec = ok(await s.call('GET', '/api/payroll/preview?month=2026-12')).slips[0]; assert.equal(dec.lines.find((l: any) => l.code === 'REIMB'), undefined);
  ok(await s.call('POST', `/api/payroll/runs/${run.id}/cancel`, { reason: 'test' }));
  assert.equal(ok(await s.call('GET', `/api/claims/${x.id}`)).status, 'posted');
  // the signed-in user is now the employee: cannot approve their own claim
  ok(await s.call('PUT', `/api/hr/employees/${emp}`, { user_id: s.user }));
  const own = ok(await s.call('POST', '/api/claims', { title: 'Taxi', lines: [{ date: '2026-11-21', ledger_id: travel, amount: 120 }] }));
  ok(await s.call('POST', `/api/claims/${own.id}/submit`, {}));
  const r = await s.call('POST', `/api/claims/${own.id}/approve`, {}); assert.equal(r.status, 403);
  assert.ok(ok(await s.call('GET', '/api/claims?status=submitted')).some((c: any) => c.id === own.id));
});
