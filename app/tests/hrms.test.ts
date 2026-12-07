// HR-07..11: device attendance import, shifts and roster, full and final settlement, recruitment and onboarding, appraisals.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { parsePunches, dayFromPunches } from '../server/src/routes/hrms.ts';
import { monthAttendance } from '../server/src/routes/hr.ts';

let s: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
let ravi = '', sita = '', gen = '', night = '';
const GEN = { code: 'GEN', name: 'General', starts: '09:00', ends: '18:00', break_min: 60, grace_min: 10, full_hours: 8, half_hours: 4, ot_after_min: 30, id: null } as any;

before(async () => {
  s = await signedIn('owner');
  ravi = ok(await s.call('POST', '/api/hr/employees', { name: 'Ravi Kumar', doj: '2019-06-01', pf_on: false, esi_on: false })).id;
  ok(await s.call('PUT', `/api/payroll/structure/${ravi}`, { from_date: '2019-06-01', lines: [{ code: 'BASIC', value: 30000 }] }));
  sita = ok(await s.call('POST', '/api/hr/employees', { name: 'Sita Rao', doj: '2025-04-01', pf_on: false, esi_on: false })).id;
  ok(await s.call('PUT', `/api/payroll/structure/${sita}`, { from_date: '2025-04-01', lines: [{ code: 'BASIC', value: 20000 }, { code: 'HRA', value: 40 }] }));
});
after(async () => { await s.done(); });

test('hrms: device files of the usual kinds are read', () => {
  const a = parsePunches([['  7', '2026-11-03 09:02:11', '1', '0'], ['7', '2026-11-03 18:05:40', '1', '1'], ['0012', '2026-11-03 08:59:00', '1', '0']]);
  assert.equal(a.format, 'Device log (attlog)'); assert.deepEqual(a.punches.map(p => p.id + ' ' + p.at), ['7 2026-11-03 09:02', '7 2026-11-03 18:05', '12 2026-11-03 08:59']);
  const b = parsePunches([['Company report'], ['Emp Code', 'Name', 'Punch Time'], ['E0001', 'Ravi', '03/11/2026 09:15'], ['E0001', 'Ravi', '03-11-2026 6:30 PM'], ['', '', '']]);
  assert.equal(b.format, 'Punch list'); assert.deepEqual(b.punches.map(p => p.at), ['2026-11-03 09:15', '2026-11-03 18:30']);
  const c = parsePunches([['Enroll No', 'Date', 'In Time', 'Out Time'], ['5', '3-Nov-2026', '09:00', '17:45'], ['5', '04-Nov-26', '', ''], ['5', 'bad', '09:00', '']]);
  assert.equal(c.format, 'Daily In/Out report'); assert.equal(c.punches.length, 2); assert.equal(c.skipped, 2);
  assert.throws(() => parsePunches([['a', 'b'], ['c', 'd']]), /columns/);
});

test('hrms: a day from punches: present, half day, absent, late, overtime and off days', () => {
  assert.deepEqual(dayFromPunches(['09:02', '18:10'], GEN, false), { in_time: '09:02', out_time: '18:10', worked: 488, late: 0, ot: 0, status: 'P', note: null });
  const late = dayFromPunches(['09:45', '18:00'], GEN, false); assert.equal(late.status, 'H'); assert.equal(late.late, 45);
  assert.equal(dayFromPunches(['09:00', '21:00'], GEN, false).ot, 3);                 // 11h worked after break: 3h over 8h
  assert.equal(dayFromPunches(['09:00', '11:00'], GEN, false).status, 'A');
  assert.equal(dayFromPunches(['09:00'], GEN, false).note, 'Missed punch: one punch only');
  const off = dayFromPunches(['10:00', '14:00'], GEN, true); assert.equal(off.status, 'OFF'); assert.equal(off.ot, 4);
  const n = dayFromPunches(['21:58', '06:05'], { ...GEN, starts: '22:00', ends: '06:00', break_min: 30, full_hours: 7.5 }, false); assert.equal(n.status, 'P'); assert.equal(n.worked, 457);
});

test('hrms: shifts, device numbers and the roster', async () => {
  assert.equal((await s.call('POST', '/api/hrms/shifts', { code: 'g e', name: 'x', starts: '09:00', ends: '18:00' })).status, 400);
  gen = ok(await s.call('POST', '/api/hrms/shifts', { code: 'GEN', name: 'General', starts: '09:00', ends: '18:00', break_min: 60 })).id;
  night = ok(await s.call('POST', '/api/hrms/shifts', { code: 'NGT', name: 'Night', starts: '22:00', ends: '06:00', break_min: 30, full_hours: 7.5 })).id;
  ok(await s.call('PUT', `/api/hrms/staff/${ravi}`, { device_id: '007', shift_id: gen }));
  assert.equal((await s.call('PUT', `/api/hrms/staff/${sita}`, { device_id: '7' })).status, 409);
  ok(await s.call('PUT', `/api/hrms/staff/${sita}`, { device_id: '8', shift_id: gen }));
  ok(await s.call('PUT', '/api/hrms/roster', { cells: [{ employee_id: sita, date: '2026-11-04', shift_id: night }] }));
  const r = ok(await s.call('GET', '/api/hrms/roster?from=2026-11-01&days=7'));
  const row = r.rows.find((x: any) => x.id === sita); assert.equal(row.cells[3].shift_id, night); assert.equal(row.cells[3].set, true);
  assert.equal(row.cells[0].shift_id, null);                                          // 1 Nov 2026 is a Sunday: weekly off
});

test('hrms: importing punches marks attendance and keeps manual marks and leave', async () => {
  ok(await s.call('POST', '/api/hr/attendance/bulk', { marks: [{ employee_id: ravi, date: '2026-11-05', status: 'A' }] }));
  const text = ['7\t2026-11-02 09:02:00', '7\t2026-11-02 18:10:00', '7\t2026-11-03 09:45:00', '7\t2026-11-03 18:00:00', '7\t2026-11-05 09:00:00', '7\t2026-11-05 18:00:00',
    '7\t2026-11-08 10:00:00', '7\t2026-11-08 14:00:00', '8\t2026-11-04 21:55:00', '8\t2026-11-05 06:02:00', '99\t2026-11-02 09:00:00'].join('\n');
  const pv = ok(await s.call('POST', '/api/hrms/punches/preview', { name: 'attlog.dat', text })); assert.equal(pv.matched, 10); assert.deepEqual(pv.unknown, [{ id: '99', punches: 1 }]);
  const im = ok(await s.call('POST', '/api/hrms/punches/import', { name: 'attlog.dat', text }));
  assert.equal(im.new_punches, 10); assert.equal(im.days_kept, 1); assert.equal(im.days_marked - im.absent_days, 4); assert.ok(im.absent_days > 0);   // no-punch days are absent (BUG-32)
  const d2 = ok(await s.call('GET', '/api/hrms/day?date=2026-11-02')).rows.find((x: any) => x.id === ravi); assert.equal(d2.status, 'P'); assert.equal(d2.source, 'device');
  const d3 = ok(await s.call('GET', '/api/hrms/day?date=2026-11-03')).rows.find((x: any) => x.id === ravi); assert.equal(d3.status, 'H'); assert.equal(d3.late_min, 45);
  assert.equal(ok(await s.call('GET', '/api/hrms/day?date=2026-11-05')).rows.find((x: any) => x.id === ravi).status, 'A');   // marked by hand: kept
  const sun = ok(await s.call('GET', '/api/hrms/day?date=2026-11-08')).rows.find((x: any) => x.id === ravi); assert.equal(sun.status, 'WO'); assert.equal(sun.ot_hours, 4);
  const ng = ok(await s.call('GET', '/api/hrms/day?date=2026-11-04')).rows.find((x: any) => x.id === sita); assert.equal(ng.status, 'P'); assert.equal(ng.out_time, '06:02'); assert.equal(ng.punches, 2);   // UX-37: the morning punch counts on the night shift's day
  const again = ok(await s.call('POST', '/api/hrms/punches/import', { name: 'attlog.dat', text, overwrite: true })); assert.equal(again.new_punches, 0); assert.equal(again.days_marked - again.absent_days, 5);
  assert.equal(ok(await s.call('GET', '/api/hrms/day?date=2026-11-05')).rows.find((x: any) => x.id === ravi).status, 'P');
  assert.equal(ok(await s.call('GET', '/api/hrms/punch-imports')).length, 2);
});

test('hrms.late (UX-39): every N late days cut pay when the company sets a rule', async () => {
  const before = (await monthAttendance(s.db, s.company, '2026-11', ravi)).rows[0].totals; assert.ok(before.late_days >= 1); assert.equal(before.late_cut, 0);
  ok(await s.call('PUT', '/api/settings/hr.late_every', { value: 1 })); ok(await s.call('PUT', '/api/settings/hr.late_cut_days', { value: 0.5 }));
  const t = (await monthAttendance(s.db, s.company, '2026-11', ravi)).rows[0].totals;
  assert.equal(t.late_cut, before.late_days * 0.5); assert.equal(t.lop, before.lop + t.late_cut); assert.equal(t.paid_days, before.paid_days - t.late_cut);
  ok(await s.call('PUT', '/api/settings/hr.late_every', { value: 0 }));
});

test('hrms: full and final settlement is worked out, posted, paid and leaves the payroll', async () => {
  const bank = await s.ledger('cash');
  ok(await s.call('POST', '/api/payroll/loans', { employee_id: ravi, kind: 'advance', amount: 12000, emi: 4000, given_on: '2026-10-05', start_month: '2026-12', bank_ledger_id: bank }));
  const b = { employee_id: ravi, resign_date: '2026-10-20', last_day: '2026-11-15', notice_days: 30, notice_served: 26, reason: 'Moving city' };
  const p = ok(await s.call('POST', '/api/hrms/exits/preview', b)); const L = Object.fromEntries(p.lines.map((l: any) => [l.code, l.amount]));
  assert.equal(L.GRATUITY, Math.round(30000 * 15 / 26 * 7)); assert.equal(L.NOTICE, 4000); assert.equal(L.LOAN_REC, 12000);
  assert.ok(L.BASIC > 0 && L.BASIC < 30000);
  assert.equal(p.total, Math.round((p.earnings - p.deductions) * 100) / 100);
  const x = ok(await s.call('POST', '/api/hrms/exits', b)); assert.equal(x.status, 'draft');
  const posted = ok(await s.call('POST', `/api/hrms/exits/${x.id}/post`, {})); assert.equal(posted.status, 'posted');
  const v = ok(await s.call('GET', `/api/vouchers/${posted.voucher_id}`));
  assert.equal(v.lines.reduce((t: number, l: any) => t + (+l.dr || 0), 0), v.lines.reduce((t: number, l: any) => t + (+l.cr || 0), 0));
  assert.equal((await s.call('POST', '/api/hrms/exits', b)).status, 409);
  const pv = ok(await s.call('GET', '/api/payroll/preview?month=2026-11')); assert.equal(pv.slips.find((y: any) => y.employee_id === ravi), undefined);
  assert.equal(ok(await s.call('GET', `/api/payroll/loans?employee_id=${ravi}`))[0].status, 'closed');
  assert.equal((await s.call('POST', `/api/hrms/exits/${x.id}/pay`, { bank_ledger_id: bank, date: '2026-11-10' })).status, 400);
  assert.equal(ok(await s.call('POST', `/api/hrms/exits/${x.id}/pay`, { bank_ledger_id: bank, date: '2026-11-20' })).status, 'paid');
  assert.equal((await s.call('POST', `/api/hrms/exits/${x.id}/cancel`, {})).status, 400);
  ok(await s.call('POST', `/api/hrms/exits/${x.id}/cancel`, { reason: 'Rejoined' }));
  assert.equal(ok(await s.call('GET', '/api/hrms/staff')).find((e: any) => e.id === ravi).dol, null);
});

test('hrms: a candidate moves through the stages, joins and gets an onboarding list', async () => {
  const o = ok(await s.call('POST', '/api/hrms/openings', { title: 'Accounts Assistant', department: 'Finance', openings: 1 })).id;
  const cand = ok(await s.call('POST', '/api/hrms/candidates', { opening_id: o, name: 'Meena Iyer', phone: '9876543210', email: 'meena@example.com', source: 'Referral', note: 'CA inter' })).id;
  assert.equal((await s.call('POST', '/api/hrms/candidates', { opening_id: o, name: 'Meena I', phone: '9876543210' })).status, 409);
  assert.equal((await s.call('PUT', `/api/hrms/candidates/${cand}`, { stage: 'joined' })).status, 400);
  ok(await s.call('PUT', `/api/hrms/candidates/${cand}`, { stage: 'interview', rating: 4, note: 'Good with Tally' }));
  ok(await s.call('PUT', `/api/hrms/candidates/${cand}`, { stage: 'offer', offered_ctc: 360000, joining_date: '2026-12-01' }));
  const j = ok(await s.call('POST', `/api/hrms/candidates/${cand}/join`, {})); assert.match(j.code, /^E\d{4}$/);
  assert.equal((await s.call('POST', `/api/hrms/candidates/${cand}/join`, {})).status, 409);
  const ob = ok(await s.call('GET', `/api/hrms/onboarding?employee_id=${j.employee_id}`))[0]; assert.equal(ob.total, 12); assert.equal(ob.done, 0);
  ok(await s.call('PUT', `/api/hrms/onboarding/task/${ob.tasks[0].id}`, { done: true }));
  assert.equal(ok(await s.call('GET', `/api/hrms/onboarding?employee_id=${j.employee_id}`))[0].done, 1);
  assert.equal(ok(await s.call('GET', '/api/hrms/openings')).find((x: any) => x.id === o).status, 'closed');
  const c = ok(await s.call('GET', `/api/hrms/candidates?opening_id=${o}`))[0]; assert.equal(c.stage, 'joined'); assert.equal(c.notes.length, 4);
});

test('hrms: an appraisal goes goals, self, manager, closed and raises the salary', async () => {
  const y = ok(await s.call('POST', '/api/hrms/cycles', { name: 'Annual review 2026-27', period_from: '2026-04-01', period_to: '2027-03-31' }));
  assert.ok(y.people >= 2);
  const a = ok(await s.call('GET', `/api/hrms/cycles/${y.id}`)).appraisals.find((x: any) => x.employee_id === sita);
  assert.equal(a.status, 'goals');
  const bad = await s.call('PUT', `/api/hrms/appraisals/${a.id}`, { goals: [{ goal: 'Close books by 5th', weight: 60 }, { goal: 'GST on time', weight: 30 }], advance: true });
  assert.equal(bad.status, 400); assert.match(bad.body.error, /100/);
  let goals: any[] = [{ goal: 'Close books by 5th', weight: 60 }, { goal: 'GST on time', weight: 40 }];
  assert.equal(ok(await s.call('PUT', `/api/hrms/appraisals/${a.id}`, { goals, advance: true })).status, 'self');
  assert.equal((await s.call('PUT', `/api/hrms/appraisals/${a.id}`, { advance: true })).status, 400);
  goals = goals.map(g => ({ ...g, self: 4 }));
  assert.equal(ok(await s.call('PUT', `/api/hrms/appraisals/${a.id}`, { goals, self_note: 'Did well', advance: true })).status, 'manager');
  goals = [{ ...goals[0], manager: 4 }, { ...goals[1], manager: 3 }];
  const m = ok(await s.call('PUT', `/api/hrms/appraisals/${a.id}`, { goals, increment_pct: 10, increment_from: '2027-04-01', advance: true }));
  assert.equal(m.status, 'closed'); assert.equal(m.rating, 3.6);
  assert.equal((await s.call('PUT', `/api/hrms/appraisals/${a.id}`, { manager_note: 'x' })).status, 409);
  const ap = ok(await s.call('POST', `/api/hrms/appraisals/${a.id}/apply`, {}));
  assert.deepEqual(ap.lines, [{ code: 'BASIC', value: 22000 }, { code: 'HRA', value: 40 }]);
  assert.equal((await s.call('POST', `/api/hrms/appraisals/${a.id}/apply`, {})).status, 409);
  ok(await s.call('POST', `/api/hrms/cycles/${y.id}/close`, {}));
});

test('hrms: other roles cannot change HR records', async () => {
  const sales = await signedIn('sales');
  try { assert.equal((await sales.call('GET', '/api/hrms/staff')).status, 403); assert.equal((await sales.call('POST', '/api/hrms/openings', { title: 'X' })).status, 403); }
  finally { await sales.done(); }
});
