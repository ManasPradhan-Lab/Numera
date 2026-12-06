// HR-01 employees, attendance and leave: checks on the record, month attendance worked out for payroll, leave balance and approval rules.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let s: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
let asha = '', ravi = '';

before(async () => {
  s = await signedIn('owner');
  asha = ok(await s.call('POST', '/api/hr/employees', { name: 'Asha Rao', doj: '2026-04-01', department: 'Accounts', pan: 'abcpr1234f', bank: { acno: '1234567890', ifsc: 'hdfc0001234' } })).id;
  ravi = ok(await s.call('POST', '/api/hr/employees', { name: 'Ravi Kumar', doj: '2026-11-16', manager_id: asha, weekly_off: [0, 6] })).id;
});
after(async () => { await s.done(); });

test('hr: employee record checks and codes', async () => {
  const e = ok(await s.call('GET', '/api/hr/employees/' + asha));
  assert.equal(e.code, 'E0001'); assert.equal(e.pan, 'ABCPR1234F'); assert.equal(e.bank.ifsc, 'HDFC0001234');
  assert.equal(ok(await s.call('GET', '/api/hr/employees/' + ravi)).manager, 'Asha Rao');
  for (const [b, msg] of [[{ name: 'X' }, /date of joining/], [{ name: 'X', doj: '2026-04-01', pan: 'BAD' }, /PAN/], [{ name: 'X', doj: '2026-04-01', uan: '12' }, /UAN/],
    [{ name: 'X', doj: '2026-04-01', aadhaar_last4: '123456789012' }, /last 4/], [{ name: 'X', doj: '2026-04-01', dol: '2026-03-01' }, /before date of joining/]] as const) {
    const r = await s.call('POST', '/api/hr/employees', b); assert.equal(r.status, 400); assert.match(r.body.error, msg);
  }
  assert.equal((await s.call('PUT', '/api/hr/employees/' + asha, { manager_id: asha })).status, 400);
  assert.equal(ok(await s.call('GET', '/api/hr/employees?q=accounts')).length, 1);
});

test('hr: month attendance works out weekly offs, holidays and loss of pay', async () => {
  ok(await s.call('PUT', '/api/hr/holidays/2026-11-09', { name: 'Diwali' }));          // a Monday
  const marks = [] as any[];
  for (let d = 1; d <= 30; d++) { const date = `2026-11-${String(d).padStart(2, '0')}`; if (new Date(date).getUTCDay() !== 0 && date !== '2026-11-09') marks.push({ employee_id: asha, date, status: 'P' }); }
  marks[2].status = 'A'; marks[3].status = 'H'; marks[4].ot_hours = 2;
  ok(await s.call('POST', '/api/hr/attendance/bulk', { marks }));
  const m = ok(await s.call('GET', '/api/hr/attendance?month=2026-11'));
  const a = m.rows.find((r: any) => r.id === asha), r = m.rows.find((x: any) => x.id === ravi);
  assert.equal(a.totals.weekly_off, 5); assert.equal(a.totals.holiday, 1); assert.equal(a.totals.lop, 1.5); assert.equal(a.totals.paid_days, 28.5); assert.equal(a.totals.ot_hours, 2);
  assert.equal(r.totals.not_in_service, 15); assert.equal(r.cells[20].s, 'WO');                     // 21 Nov is a Saturday, his weekly off
  const before = await s.call('PUT', `/api/hr/attendance/${ravi}/2026-11-10`, { status: 'P' }); assert.equal(before.status, 400);
  assert.equal((await s.call('PUT', `/api/hr/attendance/${asha}/2026-11-10`, { status: 'X' })).status, 400);
});

test('hr: leave balance, request checks and approval', async () => {
  const bal = ok(await s.call('GET', `/api/hr/leave-balance/${asha}?on=2026-12-01`));
  const cl = bal.find((b: any) => b.code === 'CL'); assert.equal(cl.earned, 12); assert.equal(cl.balance, 12);
  const rb = ok(await s.call('GET', `/api/hr/leave-balance/${ravi}?on=2026-12-01`)).find((b: any) => b.code === 'CL'); assert.equal(rb.earned, 5);  // Nov to Mar
  // 7 to 11 Dec 2026, Mon to Fri: 5 working days
  const req = ok(await s.call('POST', '/api/hr/leaves', { employee_id: asha, type: 'CL', from_date: '2026-12-07', to_date: '2026-12-13', reason: 'Family' }));
  assert.equal(req.days, 6);                                                             // Sat counted, Sun is her weekly off
  assert.equal((await s.call('POST', '/api/hr/leaves', { employee_id: asha, type: 'SL', from_date: '2026-12-10' })).status, 409);  // overlaps
  const tooMany = await s.call('POST', '/api/hr/leaves', { employee_id: asha, type: 'CL', from_date: '2027-01-04', to_date: '2027-01-12' }); assert.equal(tooMany.status, 409); assert.match(tooMany.body.error, /Only 6 days/);
  assert.equal((await s.call('POST', '/api/hr/leaves', { employee_id: asha, type: 'CL', from_date: '2027-03-30', to_date: '2027-04-02' })).status, 400);  // across 31 March
  ok(await s.call('POST', `/api/hr/leaves/${req.id}/approve`));
  assert.equal((await s.call('POST', `/api/hr/leaves/${req.id}/approve`)).status, 409);
  assert.equal(ok(await s.call('GET', `/api/hr/leave-balance/${asha}?on=2026-12-01`)).find((b: any) => b.code === 'CL').balance, 6);
  const dec = ok(await s.call('GET', '/api/hr/attendance?month=2026-12')).rows.find((r: any) => r.id === asha);
  assert.equal(dec.cells[6].s, 'L'); assert.equal(dec.cells[6].leave, 'CL'); assert.equal(dec.totals.paid_leave, 6);
  // unpaid leave becomes loss of pay
  const lop = ok(await s.call('POST', '/api/hr/leaves', { employee_id: asha, type: 'LOP', from_date: '2026-12-15', half_day: true }));
  ok(await s.call('POST', `/api/hr/leaves/${lop.id}/approve`));
  assert.equal(ok(await s.call('GET', `/api/hr/attendance?month=2026-12&employee_id=${asha}`)).rows[0].totals.unpaid_leave, 0.5);
});

test('hr: nobody approves their own leave', async () => {
  ok(await s.call('PUT', '/api/hr/employees/' + ravi, { user_id: s.user }));
  const r = ok(await s.call('POST', '/api/hr/leaves', { type: 'CL', from_date: '2026-12-01' }));   // his own request
  const self = await s.call('POST', `/api/hr/leaves/${r.id}/approve`); assert.equal(self.status, 403); assert.match(self.body.error, /own leave/);
  ok(await s.call('POST', `/api/hr/leaves/${r.id}/cancel`));
  assert.equal(ok(await s.call('GET', `/api/hr/leaves?employee_id=${ravi}`))[0].status, 'cancelled');
});
