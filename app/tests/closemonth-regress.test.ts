// Regression (test thread, 7 Dec 2026): BUG-25 a March accrual was posted but its April reversal failed (next year not opened),
// leaving a one-sided accrual the checklist no longer showed; BUG-26 a closed month stayed closed after the owner moved the lock back,
// so nothing could be done in it. Also: staff who joined or left mid-month, composition GSTIN, no bank statement.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
let S: Awaited<ReturnType<typeof signedIn>>; const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const V = (type: string, date: string, lines: any[]) => S.call('POST', '/api/vouchers', { type, date, lines }).then(ok);
const task = (r: any, key: string) => r.tasks.find((t: any) => t.key === key);
before(async () => {
  S = await signedIn('owner'); id.cash = await S.ledger('cash');
  id.rent = ok(await S.call('POST', '/api/ledgers', { name: 'Godown Rent', group_id: await S.group('ie') })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'SBI Current', group_id: await S.group('bank') })).id;
  for (const m of ['2026-06', '2026-07', '2026-08', '2026-12', '2027-01', '2027-02']) await V('payment', `${m}-05`, [{ ledger_id: id.rent, dr: 20000 }, { ledger_id: id.cash, cr: 20000 }]);
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01', reg_type: 'composition' }));
  ok(await S.call('POST', '/api/hr/employees', { name: 'Joined Midmonth', doj: '2026-09-15' }));
  ok(await S.call('POST', '/api/hr/employees', { name: 'Left Midmonth', doj: '2026-04-01', dol: '2026-09-10' }));
});
after(async () => { await S.done(); });

test('closemonth.regress: a March accrual opens the next year for its reversal; posted once, both sides', async () => {
  const r = ok(await S.call('POST', '/api/close/2027-03/do', { key: 'accrual:' + id.rent }));
  assert.ok(r.result.voucher && r.result.reversal, JSON.stringify(r.result));
  const fy = (await S.db.query(`select label from fiscal_year where company_id = $1 and starts_on = '2027-04-01'`, [S.company])).rows; assert.equal(fy.length, 1);
  assert.equal(task(r, 'accrual:' + id.rent).state, 'done');
  assert.equal((await S.call('POST', '/api/close/2027-03/do', { key: 'accrual:' + id.rent })).status, 409);
  const n = (await S.db.query(`select count(*)::int n from voucher where company_id = $1 and status = 'posted' and narration like '%accrual%Godown Rent%' or (company_id = $1 and status = 'posted' and narration like 'Accrual: Godown Rent%')`, [S.company])).rows[0].n;
  assert.equal(n, 2, 'one accrual and one reversal');
});

test('closemonth.regress: moving the lock back reopens a closed month', async () => {
  ok(await S.call('POST', '/api/close/2026-09/close', { note: 'Closing with bank pending' }));
  assert.equal((await S.call('POST', '/api/close/2026-09/do', { key: 'accrual:' + id.rent })).status, 400);
  ok(await S.call('PUT', '/api/period/lock', { lock_date: '2026-08-31' }));
  const g = ok(await S.call('GET', '/api/close/2026-09')); assert.equal(g.status, 'open'); assert.equal(task(g, 'lock').state, 'todo');
  assert.ok(g.actions.some((a: any) => a.kind === 'reopen'));
  ok(await S.call('POST', '/api/close/2026-09/do', { key: 'accrual:' + id.rent }));
});

test('closemonth.regress: staff joined or left mid-month need payroll; composition GSTIN has no 2B or set-off; no statement warns', async () => {
  const g = ok(await S.call('GET', '/api/close/2026-09'));
  assert.match(task(g, 'payroll').detail, /2 employees/);
  assert.equal(g.tasks.some((t: any) => t.key.startsWith('2b:') || t.key.startsWith('setoff:')), false);
  assert.equal(task(g, 'bank:' + id.bank).state, 'warn');
});
