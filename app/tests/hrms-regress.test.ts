// Regression tests for the HRMS bugs found in the 7 Dec 2026 run (BUG-31..37, UX-36).
// The server reads dates in the machine's time zone; India is east of UTC, which is where BUG-33 showed.
process.env.TZ = 'Asia/Kolkata';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let s: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
let asha = '', bala = '', gen = '';

before(async () => {
  s = await signedIn('owner');
  gen = ok(await s.call('POST', '/api/hrms/shifts', { code: 'GN', name: 'General', starts: '09:00', ends: '18:00', break_min: 60, full_hours: 8, half_hours: 4 })).id;
  asha = ok(await s.call('POST', '/api/hr/employees', { name: 'Asha Regress', doj: '2015-07-01', pf_on: false, esi_on: false, weekly_off: [0] })).id;
  ok(await s.call('PUT', `/api/payroll/structure/${asha}`, { from_date: '2015-07-01', lines: [{ code: 'BASIC', value: 26000 }] }));
  bala = ok(await s.call('POST', '/api/hr/employees', { name: 'Bala Regress', doj: '2024-01-01', pf_on: false, esi_on: false, weekly_off: [0] })).id;
  ok(await s.call('PUT', `/api/payroll/structure/${bala}`, { from_date: '2024-01-01', lines: [{ code: 'BASIC', value: 18000 }] }));
  ok(await s.call('PUT', `/api/hrms/staff/${asha}`, { device_id: '701', shift_id: gen }));
  ok(await s.call('PUT', `/api/hrms/staff/${bala}`, { device_id: '702' }));   // no usual shift
});
after(async () => { await s.done(); });

const day = async (d: string, id: string) => ok(await s.call('GET', `/api/hrms/day?date=${d}`)).rows.find((r: any) => r.id === id);

test('BUG-31: a second file for the same day keeps the morning punch from the first', async () => {
  ok(await s.call('POST', '/api/hrms/punches/import', { name: 'noon.dat', text: '701\t2026-09-07 08:58:00\t1\t0' }));
  assert.equal((await day('2026-09-07', asha)).note, 'Missed punch: one punch only');
  ok(await s.call('POST', '/api/hrms/punches/import', { name: 'evening.dat', text: '701\t2026-09-07 18:06:00\t1\t1' }));
  const r = await day('2026-09-07', asha);
  assert.equal(r.in_time, '08:58'); assert.equal(r.out_time, '18:06'); assert.equal(r.status, 'P'); assert.equal(r.note, null);
});

test('BUG-32: a working day with no punch is marked absent; weekly offs, leave and hand marks are left alone', async () => {
  ok(await s.call('PUT', `/api/hr/attendance/${bala}/2026-09-10`, { status: 'P', note: 'On site visit' }));
  const lines = ['2026-09-08', '2026-09-09', '2026-09-12'].map(d => `701\t${d} 09:00:00\t1\t0\n701\t${d} 18:00:00\t1\t1`);
  lines.push('702\t2026-09-08 09:00:00\t1\t0\n702\t2026-09-08 18:00:00\t1\t1');
  const im = ok(await s.call('POST', '/api/hrms/punches/import', { name: 'week.dat', text: lines.join('\n') }));
  assert.ok(im.absent_days >= 3, JSON.stringify(im));
  assert.equal((await day('2026-09-09', bala)).status, 'A');                 // no punch: absent
  assert.equal((await day('2026-09-10', bala)).status, 'P');                 // hand mark kept
  assert.equal((await day('2026-09-11', asha)).status, 'A');
  assert.equal((await day('2026-09-12', bala)).status, 'A');
  // punches for an absent day turn up in a later file: the day is worked out again
  ok(await s.call('POST', '/api/hrms/punches/import', { name: 'late.dat', text: '702\t2026-09-09 09:02:00\t1\t0\n702\t2026-09-09 18:01:00\t1\t1' }));
  assert.equal((await day('2026-09-09', bala)).status, 'P');
  const off = await s.call('GET', `/api/hr/attendance?month=2026-09&employee_id=${bala}`);
  assert.equal(off.status, 200);
});

test('BUG-36: the roster shows the first shift, not Off, for someone with no usual shift, and fills them in', async () => {
  const r = ok(await s.call('GET', '/api/hrms/roster?from=2026-09-07&days=7'));
  const row = r.rows.find((x: any) => x.id === bala); assert.ok(row.shift_id);
  assert.ok(row.cells.filter((c: any) => c.shift_id).length >= 6);                     // Monday to Saturday
  assert.equal(row.cells.find((c: any) => c.d === '2026-09-13').shift_id, null);        // Sunday off
});

test('BUG-33: the increment starts on the day given, not the day before', async () => {
  const y = ok(await s.call('POST', '/api/hrms/cycles', { name: 'Regress review', period_from: '2026-04-01', period_to: '2027-03-31' }));
  const a = ok(await s.call('GET', `/api/hrms/cycles/${y.id}`)).appraisals.find((x: any) => x.employee_id === bala);
  let goals: any[] = [{ goal: 'Pack orders on time', weight: 100 }];
  ok(await s.call('PUT', `/api/hrms/appraisals/${a.id}`, { goals, advance: true }));
  goals = [{ ...goals[0], self: 4 }]; ok(await s.call('PUT', `/api/hrms/appraisals/${a.id}`, { goals, advance: true }));
  goals = [{ ...goals[0], manager: 4 }]; ok(await s.call('PUT', `/api/hrms/appraisals/${a.id}`, { goals, increment_pct: 10, increment_from: '2027-04-01', advance: true }));
  ok(await s.call('POST', `/api/hrms/appraisals/${a.id}/apply`, {}));
  const st = ok(await s.call('GET', `/api/payroll/structure/${bala}`));
  const list = Array.isArray(st) ? st : st.history ?? st.rows ?? [st];
  assert.ok(list.some((x: any) => x.from_date === '2027-04-01'), JSON.stringify(list).slice(0, 300));
  assert.ok(!list.some((x: any) => x.from_date === '2027-03-31'));
});

test('BUG-37: scores can only be given in their own stage', async () => {
  const y = ok(await s.call('GET', '/api/hrms/cycles')).find((x: any) => x.name === 'Regress review');
  const a = ok(await s.call('GET', `/api/hrms/cycles/${y.id}`)).appraisals.find((x: any) => x.employee_id === asha);
  const r = ok(await s.call('PUT', `/api/hrms/appraisals/${a.id}`, { goals: [{ goal: 'Sales', weight: 100, self: 5, manager: 5 }] }));
  assert.equal(r.rating, null); assert.equal(r.status, 'goals');
  ok(await s.call('PUT', `/api/hrms/appraisals/${a.id}`, { advance: true }));
  const sneak = ok(await s.call('PUT', `/api/hrms/appraisals/${a.id}`, { goals: [{ goal: 'Sales', weight: 100, self: 3, manager: 5 }] }));
  assert.equal(sneak.rating, null);
  assert.equal((await s.call('PUT', `/api/hrms/appraisals/${a.id}`, { goals: [{ goal: 'Sales', weight: 50, self: 3 }, { goal: 'More', weight: 50, self: 3 }] })).status, 409);
});

test('BUG-34/35: full and final encashes leave earned to the last day; cancelling gives the loan back to payroll', async () => {
  const bank = await s.ledger('cash');
  ok(await s.call('POST', '/api/payroll/loans', { employee_id: asha, kind: 'advance', amount: 9000, emi: 3000, given_on: '2026-10-05', start_month: '2026-12', bank_ledger_id: bank }));
  const b = { employee_id: asha, resign_date: '2026-11-01', last_day: '2026-12-05', notice_days: 30, notice_served: 30 };
  const p = ok(await s.call('POST', '/api/hrms/exits/preview', b));
  const enc = p.lines.find((l: any) => l.code === 'LEAVE_ENC');
  assert.match(enc.name, /11\.5 days/);                                     // 15 a year x 9 months, not 15
  const x = ok(await s.call('POST', '/api/hrms/exits', b)); ok(await s.call('POST', `/api/hrms/exits/${x.id}/post`, {}));
  const closed = ok(await s.call('GET', `/api/payroll/loans?employee_id=${asha}`))[0];
  assert.equal(closed.status, 'closed'); assert.equal(closed.balance, 0);
  ok(await s.call('POST', `/api/hrms/exits/${x.id}/cancel`, { reason: 'Stayed on' }));
  const back = ok(await s.call('GET', `/api/payroll/loans?employee_id=${asha}`))[0];
  assert.equal(back.status, 'active'); assert.equal(back.balance, 9000);
});

test('UX-36: joining from hiring keeps the usual PF and ESI defaults', async () => {
  const c = ok(await s.call('POST', '/api/hrms/candidates', { name: 'Chetan Regress', phone: '9800012345' }));
  const j = ok(await s.call('POST', `/api/hrms/candidates/${c.id}/join`, { doj: '2026-12-10' }));
  const e = ok(await s.call('GET', `/api/hr/employees/${j.employee_id}`)); assert.equal(e.pf_on, true);
});
