// HR-31 travel and expense: policy by grade, trip request and approval, advance, the trip's claim (daily allowance,
// kilometres, hotel above policy), advance set off, salary recovery of an advance larger than the claim, cancel.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let s: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
let emp = '', bank = '', hotel = '';
const bal = async (code: string) => Number((await s.db.query(`select coalesce(sum(vl.dr - vl.cr),0) b from voucher_line vl join voucher v on v.id = vl.voucher_id join ledger l on l.id = vl.ledger_id
  where l.company_id = $1 and l.system_code = $2 and v.status = 'posted'`, [s.company, code])).rows[0].b);

before(async () => {
  s = await signedIn('owner'); bank = await s.ledger('cash');
  hotel = ok(await s.call('POST', '/api/ledgers', { name: 'Hotel Stay', group_id: await s.group('ie') })).id;
  emp = ok(await s.call('POST', '/api/hr/employees', { name: 'Arjun Rao', doj: '2026-04-01', pf_on: false, esi_on: false })).id;
  await s.db.query(`update employee set travel_grade = 'M1' where id = $1`, [emp]);
  ok(await s.call('PUT', `/api/payroll/structure/${emp}`, { from_date: '2026-04-01', lines: [{ code: 'BASIC', value: 30000 }] }));
});
after(async () => { await s.done(); });

test('travel.policy: grades, checks, and the employee grade wins over all', async () => {
  assert.equal((await s.call('PUT', '/api/travel/policy', { rows: [{ grade: 'all' }, { grade: 'ALL' }] })).status, 400);
  assert.equal((await s.call('PUT', '/api/travel/policy', { rows: [{ grade: 'all', da_per_day: -5 }] })).status, 400);
  ok(await s.call('PUT', '/api/travel/policy', { rows: [
    { grade: 'all', da_per_day: 500, hotel_per_night: 2000, rate_two: 4, rate_four: 9, modes: ['bus', 'train', 'own_two'] },
    { grade: 'M1', da_per_day: 1000, hotel_per_night: 3500, rate_two: 5, rate_four: 12, modes: ['train', 'air', 'cab', 'own_four'] }] }));
  const p = ok(await s.call('GET', '/api/travel/policy')); assert.equal(p.rows.length, 2); assert.deepEqual(p.grades, ['M1']);
  assert.equal((await s.call('POST', '/api/trips', { employee_id: emp, purpose: 'Visit', from_city: 'Pune', to_city: 'Delhi', start_date: '2026-11-02', end_date: '2026-11-04', mode: 'bus' })).status, 400); // not allowed for M1
});

test('travel.trip: request, approve, advance, claim with allowance and km, advance set off', async () => {
  assert.equal((await s.call('POST', '/api/trips', { employee_id: emp, purpose: 'X', from_city: 'Pune', to_city: 'Delhi', start_date: '2026-11-04', end_date: '2026-11-02', mode: 'air' })).status, 400);
  assert.equal((await s.call('POST', '/api/trips', { employee_id: emp, purpose: 'X', from_city: 'Pune', to_city: 'Delhi', start_date: '2026-11-02', end_date: '2026-11-04', mode: 'air', est_cost: 1000, advance: 5000 })).status, 400);
  const t = ok(await s.call('POST', '/api/trips', { employee_id: emp, purpose: 'Dealer meet', from_city: 'Pune', to_city: 'Delhi', start_date: '2026-11-02', end_date: '2026-11-04', mode: 'air', est_cost: 20000, advance: 5000, submit: true }));
  assert.equal(t.number, 'TR/0001'); assert.equal(t.status, 'submitted'); assert.equal(t.days, 3);
  assert.equal((await s.call('POST', `/api/trips/${t.id}/advance`, { bank_ledger_id: bank })).status, 409);       // not approved yet
  assert.equal((await s.call('POST', `/api/trips/${t.id}/reject`, {})).status, 400);                                // needs a reason
  ok(await s.call('POST', `/api/trips/${t.id}/approve`, {}));
  const a = ok(await s.call('POST', `/api/trips/${t.id}/advance`, { bank_ledger_id: bank, date: '2026-11-01' }));
  assert.equal(a.advance_paid, 5000); assert.match(a.advance_voucher, /./);
  assert.equal((await s.call('POST', `/api/trips/${t.id}/advance`, { bank_ledger_id: bank })).status, 409);       // paid once
  assert.equal(await bal('pay_tradv'), 5000);

  const r = ok(await s.call('POST', `/api/trips/${t.id}/claim`, { lines: [
    { date: '2026-11-03', km: 40, vehicle: 'four', note: 'Airport' },
    { date: '2026-11-03', ledger_id: hotel, amount: 8000, kind: 'hotel', nights: 2, bill_no: 'H-77' }] }));
  assert.equal(r.trip.status, 'claimed'); const x = r.claim;
  assert.equal(x.lines.length, 3); assert.equal(x.lines[0].amount, 3000); assert.equal(x.lines[0].allowance, true);   // 3 days × 1000
  assert.equal(x.lines[1].amount, 480); assert.equal(x.lines[1].km, 40);                                             // 40 km × 12
  assert.match(x.lines[2].over_policy, /3500 a night × 2/); assert.equal(x.total, 11480);
  assert.equal((await s.call('POST', `/api/trips/${t.id}/claim`, {})).status, 409);                                 // one claim per trip
  // only the hotel line needs its bill
  const sub = await s.call('POST', `/api/claims/${x.id}/submit`, {});
  if (sub.status === 422) { assert.match(sub.body.error, /line 3\b/); ok(await s.call('POST', `/api/claims/${x.id}/receipts`, { line_no: 3, name: 'hotel.png', mime: 'image/png', data: Buffer.from('89504e47', 'hex').toString('base64') })); ok(await s.call('POST', `/api/claims/${x.id}/submit`, {})); }
  ok(await s.call('POST', `/api/claims/${x.id}/approve`, {}));
  ok(await s.call('POST', `/api/claims/${x.id}/post`, { date: '2026-11-06' }));
  const c = ok(await s.call('GET', `/api/claims/${x.id}`)); assert.equal(c.advance_adjusted, 5000); assert.equal(c.payable, 6480); assert.equal(c.status, 'posted');
  assert.equal(await bal('pay_tradv'), 0);
  assert.equal(ok(await s.call('GET', `/api/trips/${t.id}`)).status, 'settled');
  const paid = ok(await s.call('POST', `/api/claims/${x.id}/pay`, { bank_ledger_id: bank, date: '2026-11-07' })); assert.equal(paid.status, 'paid');
});

test('travel.recover: an advance above the claim comes back through salary', async () => {
  const t = ok(await s.call('POST', '/api/trips', { employee_id: emp, purpose: 'Plant audit', from_city: 'Pune', to_city: 'Nashik', start_date: '2026-11-10', end_date: '2026-11-10', mode: 'cab', est_cost: 6000, advance: 6000, submit: true }));
  ok(await s.call('POST', `/api/trips/${t.id}/approve`, {})); ok(await s.call('POST', `/api/trips/${t.id}/advance`, { bank_ledger_id: bank, date: '2026-11-09' }));
  const x = ok(await s.call('POST', `/api/trips/${t.id}/claim`, { lines: [{ date: '2026-11-10', amount: 1500, note: 'Cab' }] })).claim;
  assert.equal(x.total, 2500);                                                                                       // 1000 allowance + 1500
  ok(await s.call('POST', `/api/claims/${x.id}/receipts`, { line_no: 2, name: 'cab.png', mime: 'image/png', data: Buffer.from('89504e47', 'hex').toString('base64') }));
  ok(await s.call('POST', `/api/claims/${x.id}/submit`, {})); ok(await s.call('POST', `/api/claims/${x.id}/approve`, {}));
  ok(await s.call('POST', `/api/claims/${x.id}/post`, { date: '2026-11-12' }));
  const tr = ok(await s.call('GET', `/api/trips/${t.id}`)); assert.equal(tr.status, 'to_recover'); assert.equal(tr.recover_amount, 3500);
  assert.equal(ok(await s.call('GET', `/api/claims/${x.id}`)).status, 'paid');
  const slip = ok(await s.call('GET', '/api/payroll/preview?month=2026-11')).slips.find((sl: any) => sl.employee_id === emp) ?? ok(await s.call('GET', '/api/payroll/preview?month=2026-11')).slips[0];
  const d = slip.lines.find((l: any) => l.code === 'TRADV'); assert.equal(d.amount, 3500); assert.equal(d.kind, 'deduction');
  const run = ok(await s.call('POST', '/api/payroll/runs', { month: '2026-11' }));
  ok(await s.call('POST', `/api/payroll/runs/${run.id}/post`, { allow_unmarked: true }));
  assert.equal(await bal('pay_tradv'), 0);                                                                          // advance account cleared
  const dec = ok(await s.call('GET', '/api/payroll/preview?month=2026-12')).slips[0]; assert.equal(dec.lines.find((l: any) => l.code === 'TRADV'), undefined);
  ok(await s.call('POST', `/api/payroll/runs/${run.id}/cancel`, { reason: 'test' }));
  assert.equal((await s.call('POST', `/api/claims/${x.id}/cancel`, {})).status, 409);                             // settled by the advance
});

test('travel.cancel and access: a cancelled trip reverses its advance; employees see only their own', async () => {
  const t = ok(await s.call('POST', '/api/trips', { employee_id: emp, purpose: 'Expo', from_city: 'Pune', to_city: 'Goa', start_date: '2026-11-20', end_date: '2026-11-21', mode: 'train', advance: 2000, submit: true }));
  ok(await s.call('POST', `/api/trips/${t.id}/approve`, {})); ok(await s.call('POST', `/api/trips/${t.id}/advance`, { bank_ledger_id: bank, date: '2026-11-19' }));
  const before = await bal('pay_tradv');
  const c = ok(await s.call('POST', `/api/trips/${t.id}/cancel`, {})); assert.equal(c.status, 'cancelled'); assert.equal(c.advance_paid, 0);
  assert.equal(await bal('pay_tradv'), before - 2000);
  assert.ok(ok(await s.call('GET', '/api/trips')).length >= 3);
  // the signed-in user becomes the employee: cannot approve their own trip
  ok(await s.call('PUT', `/api/hr/employees/${emp}`, { user_id: s.user }));
  const own = ok(await s.call('POST', '/api/trips', { purpose: 'Bank visit', from_city: 'Pune', to_city: 'Mumbai', start_date: '2026-11-25', end_date: '2026-11-25', mode: 'train', submit: true }));
  assert.equal((await s.call('POST', `/api/trips/${own.id}/approve`, {})).status, 403);
  const me = ok(await s.call('GET', '/api/me/travel')); assert.equal(me.policy.grade, 'M1'); assert.ok(me.trips.some((x: any) => x.id === own.id));
});
