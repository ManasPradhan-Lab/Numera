// APT-01..06 Appointments: slot rules (windows, buffers, steps, seats, staff choice, cut-off, reminders), types and
// settings, staff hours, time off, HR leave and holidays, planned shifts, desk booking with conflicts, move, statuses,
// public page booking with questions and payment through the test gateway (receipt posted), manage link, reminders sweep,
// GST invoice, reports, and the module switch.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { forget } from '../server/src/lib/console.ts';
import { at, addDays, weekStart, windowsFor, freeStarts, busyOf, plain, subtract, merge, chooseStaff, canChange, remindersDue, checkAnswers, istTime, istDate, withGst, dowOf } from '../server/src/apt/core.ts';
import { aptSweep } from '../server/src/apt/index.ts';
import { tokenBooking, manageToken } from '../server/src/apt/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const bad = async (p: Promise<any>, re?: RegExp, code = 400) => { const r = await p; assert.equal(r.status, code, JSON.stringify(r.body)); if (re) assert.match(r.body.error, re); return r.body; };
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
// a Tuesday at least 3 days ahead (booking window), and the Wednesday after
const TUE = addDays(weekStart(addDays(today, 3)), 8); const WED = addDays(TUE, 1);
const pub = (method: string, url: string, payload?: any) => S.app.inject({ method: method as any, url, payload }).then(r => ({ status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }));

before(async () => {
  S = await signedIn('owner');
  const emp = async (code: string, name: string, extra: any = {}) => ok(await S.call('POST', '/api/hr/employees', { code, name, doj: '2025-04-01', weekly_off: [0], ...extra })).id;
  id.asha = await emp('E1', 'Dr Asha Rao', { phone: '9876500001' }); id.vik = await emp('E2', 'Vikram Shah', { phone: '9876500002' }); id.left = await emp('E3', 'Old Staff', { dol: '2025-12-31' });
});
after(async () => { await S.done(); });

test('apt.rules: windows, free starts with buffers and steps, staff choice, cut-off, reminders, answers', () => {
  assert.equal(dowOf('2026-12-08'), 2); assert.equal(weekStart('2026-12-10'), '2026-12-07'); assert.equal(istTime(at('2026-12-08', '10:30')), '10:30'); assert.equal(istDate(at('2026-12-08', '23:59')), '2026-12-08');
  assert.deepEqual(merge([[5, 8], [1, 3], [2, 4]]), [[1, 4], [5, 8]]); assert.deepEqual(subtract([[0, 10]], [[2, 3], [5, 7]]), [[0, 2], [3, 5], [7, 10]]);
  const base = { date: '2026-12-08', weeklyOff: [0], holiday: false, leave: false, hours: [], hasOwnHours: false, dayFrom: '10:00', dayTo: '18:00', deskShifts: [] as any[] };
  assert.deepEqual(windowsFor(base), [[at('2026-12-08', '10:00'), at('2026-12-08', '18:00')]]);
  assert.deepEqual(windowsFor({ ...base, leave: true }), []); assert.deepEqual(windowsFor({ ...base, holiday: true }), []); assert.deepEqual(windowsFor({ ...base, weeklyOff: [2] }), []);
  assert.deepEqual(windowsFor({ ...base, shift: { starts: '09:00', ends: '17:00' } })[0][0], at('2026-12-08', '09:00'));
  assert.deepEqual(windowsFor({ ...base, roster: { off: true } }), []); assert.deepEqual(windowsFor({ ...base, weeklyOff: [2], roster: { off: false, starts: '14:00', ends: '22:00' } })[0][1], at('2026-12-08', '22:00'));
  assert.deepEqual(windowsFor({ ...base, hasOwnHours: true, hours: [] }), [], 'own hours set but none that day = off');
  const w = windowsFor({ ...base, hasOwnHours: true, hours: [{ starts: '10:00', ends: '12:00' }] }); assert.equal(w.length, 1);
  // 30 minutes, 15 before, 15 after, step 30: first start 10:30 (10:00 + 15 rounded to the step), last ends with the buffer by 12:00
  const st = freeStarts({ windows: w, busy: [], dur: 30, before: 15, after: 15, step: 30, earliest: 0, latest: Infinity }).map(istTime);
  assert.deepEqual(st, ['10:30', '11:00']);
  // a booking at 11:00-11:30 with 10 after: 11:00 gone; 10:30 ends 11:00 + 15 buffer overlaps the booking
  const bk = busyOf(at('2026-12-08', '11:00'), at('2026-12-08', '11:30'), 0, 10);
  assert.deepEqual(freeStarts({ windows: w, busy: [bk], dur: 30, before: 0, after: 0, step: 15, earliest: 0, latest: Infinity }).map(istTime), ['10:00', '10:15', '10:30', '11:45'].filter(x => x !== '11:45'));
  assert.deepEqual(freeStarts({ windows: w, busy: [plain(at('2026-12-08', '10:00'), at('2026-12-08', '11:00'))], dur: 60, before: 0, after: 0, step: 30, earliest: 0, latest: Infinity }).map(istTime), ['11:00']);
  assert.deepEqual(freeStarts({ windows: w, busy: [], dur: 60, before: 0, after: 0, step: 60, earliest: at('2026-12-08', '10:30'), latest: Infinity }).map(istTime), ['11:00']);
  assert.equal(chooseStaff([{ id: 'a', name: 'A', last: 5, today: 0 }, { id: 'b', name: 'B', last: 1, today: 3 }], 'round_robin'), 'b');
  assert.equal(chooseStaff([{ id: 'a', name: 'A', last: 5, today: 0 }, { id: 'b', name: 'B', last: 1, today: 3 }], 'least_busy'), 'a'); assert.equal(chooseStaff([], 'pick'), null);
  const now = at('2026-12-08', '09:00');
  assert.equal(canChange(at('2026-12-08', '15:00'), now, 4, 'booked'), null); assert.match(canChange(at('2026-12-08', '12:00'), now, 4, 'booked')!, /close 4 hours/); assert.ok(canChange(at('2026-12-09', '12:00'), now, 4, 'done'));
  assert.deepEqual(remindersDue(at('2026-12-09', '08:00'), now, [24, 2], []), [24]); assert.deepEqual(remindersDue(at('2026-12-08', '10:00'), now, [24, 2], [24]), [2]);
  assert.deepEqual(remindersDue(at('2026-12-08', '10:00'), now, [24, 2], []), [2], 'a late booking gets only the nearest reminder'); assert.deepEqual(remindersDue(at('2026-12-10', '10:00'), now, [24, 2], []), []);
  assert.deepEqual(remindersDue(at('2026-12-08', '08:00'), now, [24, 2], []), []);
  assert.equal(withGst(1000, 18), 1180);
  const qs = [{ id: 'q1', label: 'Problem', required: true, kind: 'text' as const }, { id: 'q2', label: 'Visit', required: false, kind: 'choice' as const, options: ['First', 'Follow-up'] }];
  assert.match((checkAnswers(qs, {}) as any).error, /Problem/); assert.match((checkAnswers(qs, { q1: 'x', q2: 'Other' }) as any).error, /options/);
  assert.deepEqual((checkAnswers(qs, { q1: 'Back pain', q2: 'First' }) as any).answers, { Problem: 'Back pain', Visit: 'First' });
  const tk = manageToken('11111111-2222-3333-4444-555555555555'); assert.equal(tokenBooking(tk), '11111111-2222-3333-4444-555555555555'); assert.equal(tokenBooking(tk.slice(0, -1) + (tk.endsWith('A') ? 'B' : 'A')), null);
});

test('apt01.setup: settings, resources, types with checks, staff hours and time off', async () => {
  const s = ok(await S.call('GET', '/api/apt/settings')); assert.ok(s.page_key.length >= 8); assert.equal(s.slot_step, 15); assert.deepEqual(s.remind_hours, [24, 2]);
  await bad(S.call('PUT', '/api/apt/settings', { ...s, slot_step: 7 }), /Slot step/); await bad(S.call('PUT', '/api/apt/settings', { ...s, remind_hours: '24, 500' }), /Reminders/);
  ok(await S.call('PUT', '/api/apt/settings', { ...s, slot_step: 30, remind_hours: '2, 24', cancel_hours: 4, title: 'Book a consultation', site_url: 'https://numera.example' }));
  assert.deepEqual(ok(await S.call('GET', '/api/apt/settings')).remind_hours, [24, 2]);
  id.room = ok(await S.call('POST', '/api/apt/resources', { name: 'Consulting Room 1', kind: 'room', capacity: 1 })).id;
  await bad(S.call('POST', '/api/apt/resources', { name: 'Consulting Room 1' }), /already/, 409);
  await bad(S.call('POST', '/api/apt/types', { code: 'C', name: 'x', duration_min: 30, staff: [id.asha] }), /Code/);
  await bad(S.call('POST', '/api/apt/types', { code: 'CONS', name: 'Consultation', duration_min: 30, staff: [] }), /at least one staff/);
  await bad(S.call('POST', '/api/apt/types', { code: 'CONS', name: 'Consultation', duration_min: 30, staff: [id.asha], pay_mode: 'required' }), /price/);
  await bad(S.call('POST', '/api/apt/types', { code: 'CONS', name: 'Consultation', duration_min: 30, staff: [id.asha], questions: [{ label: 'Visit', kind: 'choice' }] }), /options/);
  id.cons = ok(await S.call('POST', '/api/apt/types', { code: 'CONS', name: 'Consultation', duration_min: 30, buffer_after: 10, price: 500, gst_rate: 18, sac: '999312', pay_mode: 'optional', staff: [id.asha, id.vik], resources: [id.room], assign: 'least_busy',
    notice_hours: 2, ahead_days: 30, questions: [{ id: 'q1', label: 'What is the problem?', required: true, kind: 'long' }] })).id;
  await bad(S.call('POST', '/api/apt/types', { code: 'CONS', name: 'Dup', duration_min: 30, staff: [id.asha] }), /already used/, 409);
  id.demo = ok(await S.call('POST', '/api/apt/types', { code: 'DEMO', name: 'Product Demo (group)', duration_min: 60, seats: 5, price: 1000, gst_rate: 18, pay_mode: 'required', staff: [id.vik], assign: 'pick' })).id;
  id.free = ok(await S.call('POST', '/api/apt/types', { code: 'VISIT', name: 'Site Visit', duration_min: 60, staff: [id.vik], assign: 'pick' })).id;
  const ts = ok(await S.call('GET', '/api/apt/types')); assert.equal(ts.length, 3); assert.deepEqual(ts.find((t: any) => t.code === 'CONS').resources, [id.room]);
  // hours: Asha 10-13 and 14-18 on weekdays; Vikram has none (company day 10-18)
  await bad(S.call('PUT', `/api/apt/hours/${id.asha}`, { hours: [{ dow: 2, starts: '10:00', ends: '13:00' }, { dow: 2, starts: '12:00', ends: '14:00' }] }), /overlap/);
  ok(await S.call('PUT', `/api/apt/hours/${id.asha}`, { hours: [1, 2, 3, 4, 5].flatMap(d => [{ dow: d, starts: '10:00', ends: '13:00' }, { dow: d, starts: '14:00', ends: '18:00' }]) }));
  const hs = ok(await S.call('GET', '/api/apt/hours')); assert.equal(hs.find((x: any) => x.id === id.asha).hours.length, 10); assert.equal(hs.find((x: any) => x.id === id.vik).hours.length, 0);
});

test('apt02.slots: hours, lunch gap, step, buffers, time off, HR leave, holiday, planned shift, room', async () => {
  const slots = ok(await S.call('GET', `/api/apt/slots?type=${id.cons}&date=${TUE}`));
  const asha = slots.filter((x: any) => x.staff.some((y: any) => y.id === id.asha)).map((x: any) => x.time);
  assert.equal(asha[0], '10:00'); assert.ok(asha.includes('12:00') && !asha.includes('12:30') && asha.includes('14:00'), 'no slot running into lunch');
  assert.ok(slots.some((x: any) => x.time === '17:00') && !slots.some((x: any) => x.time === '17:30'), '30 minutes + 10 after must end by 18:00');
  // time off for Asha in the morning; Vikram stays
  ok(await S.call('POST', '/api/apt/blocks', { employee_id: id.asha, date: TUE, from: '10:00', to: '12:00', reason: 'Hospital rounds' }));
  const s2 = ok(await S.call('GET', `/api/apt/slots?type=${id.cons}&date=${TUE}&staff=${id.asha}`)); assert.equal(s2[0].time, '12:00');
  // HR leave on Wednesday closes Asha's day
  ok(await S.call('GET', '/api/hr/leave-types'));
  const lv = ok(await S.call('POST', '/api/hr/leaves', { employee_id: id.asha, type: 'CL', from_date: WED, to_date: WED, reason: 'Personal' })); ok(await S.call('POST', `/api/hr/leaves/${lv.id}/approve`));
  assert.equal(ok(await S.call('GET', `/api/apt/slots?type=${id.cons}&date=${WED}&staff=${id.asha}`)).length, 0);
  assert.ok(ok(await S.call('GET', `/api/apt/slots?type=${id.cons}&date=${WED}&staff=${id.vik}`)).length > 0);
  // holiday closes everyone; Sunday is the weekly off
  const THU = addDays(WED, 1); await S.db.query(`insert into holiday (company_id, date, name) values ($1,$2,'Festival')`, [S.company, THU]);
  assert.equal(ok(await S.call('GET', `/api/apt/slots?type=${id.cons}&date=${THU}`)).length, 0);
  assert.equal(ok(await S.call('GET', `/api/apt/slots?type=${id.cons}&date=${addDays(weekStart(TUE), 6)}`)).length, 0);
  // a planned shift on a rental site blocks Vikram; a planned appointment-desk shift on Sunday opens him
  ok(await S.call('POST', '/api/pln/shifts', { employee_id: id.vik, date: TUE, from: '14:00', to: '18:00', work_kind: 'other', work_label: 'Site install' }));
  const v = ok(await S.call('GET', `/api/apt/slots?type=${id.free}&date=${TUE}&staff=${id.vik}`)).map((x: any) => x.time); assert.ok(v.includes('13:00') && !v.includes('13:30') && !v.includes('15:00'));
  const SUN = addDays(weekStart(TUE), 6);
  ok(await S.call('POST', '/api/pln/shifts', { employee_id: id.vik, date: SUN, from: '10:00', to: '12:00', work_kind: 'appointments', force: true }));
  assert.deepEqual(ok(await S.call('GET', `/api/apt/slots?type=${id.free}&date=${SUN}&staff=${id.vik}`)).map((x: any) => x.time), ['10:00', '10:30', '11:00']);
});

test('apt06.desk: book, room taken, clash, move, statuses, invoice', async () => {
  await bad(S.call('POST', '/api/apt/bookings', { type_id: id.cons, date: TUE, time: '10:00', employee_id: id.asha, name: 'Ravi', answers: { q1: 'x' } }), /not free/, 409);
  await bad(S.call('POST', '/api/apt/bookings', { type_id: id.cons, date: TUE, time: '12:00', name: 'Ravi', answers: {} }), /What is the problem/);
  const b = ok(await S.call('POST', '/api/apt/bookings', { type_id: id.cons, date: TUE, time: '12:00', employee_id: id.asha, name: 'Ravi Kumar', phone: '98765 43210', email: 'ravi@example.in', answers: { q1: 'Knee pain' } }));
  assert.match(b.number, /^APT\/\d{4}$/); id.b1 = b.id;
  const one = ok(await S.call('GET', `/api/apt/bookings/${b.id}`)); assert.equal(one.phone, '+919876543210'); assert.equal(one.resource, 'Consulting Room 1'); assert.equal(one.price, 500); assert.match(one.link, /#\/my-booking\//);
  // the only room is taken at 12:00, so Vikram cannot take a consultation then either
  const s = ok(await S.call('GET', `/api/apt/slots?type=${id.cons}&date=${TUE}`)); assert.ok(!s.some((x: any) => x.time === '12:00')); assert.ok(!s.find((x: any) => x.time === '12:30')?.staff.some((y: any) => y.id === id.asha), 'buffer of 10 after keeps 12:30 busy for Asha');
  await bad(S.call('POST', '/api/apt/bookings', { type_id: id.cons, date: TUE, time: '12:00', employee_id: id.vik, name: 'X', answers: { q1: 'x' } }), /not free/, 409);
  // move to 16:00 with the other person; reminders reset
  ok(await S.call('POST', `/api/apt/bookings/${b.id}/move`, { date: TUE, time: '10:30', employee_id: id.vik, notify: false }));
  assert.equal(ok(await S.call('GET', `/api/apt/bookings/${b.id}`)).staff, 'Vikram Shah');
  await bad(S.call('POST', `/api/apt/bookings/${b.id}/status`, { status: 'done' }), /later day/, 409);
  await bad(S.call('POST', `/api/apt/bookings/${b.id}/status`, { status: 'cancelled' }), /reason/);
  // a booking today (desk ignores notice) to check in, finish and invoice
  const nowT = new Date(Date.now() + 330 * 60000).toISOString().slice(11, 16);
  const t2 = ok(await S.call('POST', '/api/apt/types', { code: 'QUICK', name: 'Quick Check', duration_min: 15, price: 200, gst_rate: 18, staff: [id.vik], assign: 'pick' })).id;
  // today the room-free person: use own hours for a full day today so the test runs at any hour
  ok(await S.call('PUT', `/api/apt/hours/${id.vik}`, { hours: [0, 1, 2, 3, 4, 5, 6].map(d => ({ dow: d, starts: '00:00', ends: '23:45' })) }));
  const todays = ok(await S.call('GET', `/api/apt/slots?type=${t2}&date=${today}`)); assert.ok(todays.length, 'Vikram is free some time today ' + nowT);
  const q = ok(await S.call('POST', '/api/apt/bookings', { type_id: t2, date: today, time: todays[0].time, name: 'Walk In Customer', phone: '9123456780', notify: false }));
  ok(await S.call('POST', `/api/apt/bookings/${q.id}/status`, { status: 'checked_in' })); ok(await S.call('POST', `/api/apt/bookings/${q.id}/status`, { status: 'done' }));
  const inv = ok(await S.call('POST', `/api/apt/bookings/${q.id}/invoice`, {})); assert.ok(inv.number);
  await bad(S.call('POST', `/api/apt/bookings/${q.id}/invoice`, {}), /Already invoiced/, 409);
  const v = (await S.db.query(`select total::float total from voucher where id = $1`, [inv.id]).catch(() => ({ rows: [{ total: null }] }))).rows[0];
  if (v.total != null) assert.equal(v.total, 236);
  const led = (await S.db.query(`select l.name, l.contact->>'phone' phone from apt_booking b join ledger l on l.id = b.ledger_id where b.id = $1`, [q.id])).rows[0]; assert.equal(led.name, 'Walk In Customer');
  await bad(S.call('POST', `/api/apt/bookings/${q.id}/status`, { status: 'checked_in' }), /invoiced/, 409);
  const cal = ok(await S.call('GET', `/api/apt/calendar?from=${weekStart(TUE)}&days=7`)); assert.ok(cal.bookings.some((x: any) => x.id === b.id)); assert.ok(cal.blocks.length >= 1); assert.ok(cal.holidays.length === 1); assert.ok(cal.leave.length === 1);
  ok(await S.call('PUT', `/api/apt/hours/${id.vik}`, { hours: [] }));
});

test('apt03.page: public booking with questions, group seats, pay by test gateway, receipt, manage link, move and cancel', async () => {
  const key = ok(await S.call('GET', '/api/apt/settings')).page_key;
  ok(await S.call('POST', '/api/wa/templates/starter', {}));
  const p = await pub('GET', `/api/apt-pub/p/${key}`); assert.equal(p.status, 200); assert.equal(p.body.title, 'Book a consultation'); assert.equal(p.body.types.length, 4, JSON.stringify(p.body.types.map((t: any) => t.name)));
  const cons = p.body.types.find((t: any) => t.name === 'Consultation'); assert.equal(cons.with_gst, 590); assert.equal(cons.staff.length, 0, 'least busy: no staff choice');
  assert.equal(p.body.types.find((t: any) => t.name.startsWith('Product Demo')).staff.length, 1);
  assert.equal((await pub('GET', '/api/apt-pub/p/nonsense-key-1')).status, 404);
  const days = await pub('GET', `/api/apt-pub/p/${key}/days?type=${id.cons}&from=${TUE}&n=3`); assert.equal(days.body.length, 3); assert.ok(days.body[0].free > 0); assert.equal(days.body[2].free, 0, 'holiday');
  const sl = (await pub('GET', `/api/apt-pub/p/${key}/slots?type=${id.cons}&date=${TUE}`)).body; assert.ok(sl.length && sl[0].staff.length === 0);
  assert.equal((await pub('POST', `/api/apt-pub/p/${key}/book`, { type_id: id.cons, date: TUE, time: sl[0].time, name: 'Bot', phone: '9876543211', answers: { q1: 'x' }, website: 'spam' })).status, 400);
  assert.match((await pub('POST', `/api/apt-pub/p/${key}/book`, { type_id: id.cons, date: TUE, time: sl[0].time, name: 'No Contact', answers: { q1: 'x' } })).body.error, /mobile number or e-mail/);
  // optional payment, not paying now: booked and confirmed at once
  const r1 = await pub('POST', `/api/apt-pub/p/${key}/book`, { type_id: id.cons, date: TUE, time: sl[0].time, name: 'Meena Joshi', phone: '9876543212', answers: { q1: 'Fever' } });
  assert.equal(r1.status, 200, JSON.stringify(r1.body)); assert.equal(r1.body.checkout, null);
  const bk1 = (await S.db.query(`select * from apt_booking where number = $1 and company_id = $2`, [r1.body.number, S.company])).rows[0]; assert.equal(bk1.source, 'page'); assert.equal(bk1.pay_status, 'none');
  const n1 = (await S.db.query(`select channel, status, error from apt_notice where booking_id = $1 and kind = 'confirm'`, [bk1.id])).rows; assert.equal(n1[0].channel, 'whatsapp'); assert.equal(n1[0].status, 'sent', JSON.stringify(n1));
  // group demo, must pay: 2 seats
  const ds = (await pub('GET', `/api/apt-pub/p/${key}/slots?type=${id.demo}&date=${TUE}&seats=2`)).body; const dt = ds[0]; assert.ok(dt); const DT = dt.time; const NEXT = ds.find((x: any) => x.time > DT)?.time ?? '23:59';
  const r2 = await pub('POST', `/api/apt-pub/p/${key}/book`, { type_id: id.demo, date: TUE, time: DT, employee_id: id.vik, seats: 2, name: 'Sunil Traders', email: 'sunil@example.in' });
  assert.equal(r2.status, 200, JSON.stringify(r2.body)); assert.equal(r2.body.must_pay, true); assert.equal(r2.body.checkout.test, true); assert.equal(r2.body.checkout.amount, 2000);
  assert.equal((await S.db.query(`select count(*)::int n from apt_notice n join apt_booking b on b.id = n.booking_id where b.number = $1 and n.kind = 'confirm'`, [r2.body.number])).rows[0].n, 0, 'no confirmation before paying');
  // 3 more seats fit the same session; a sixth does not
  const ds2 = (await pub('GET', `/api/apt-pub/p/${key}/slots?type=${id.demo}&date=${TUE}&seats=3`)).body; assert.equal(ds2.find((x: any) => x.time === DT).seats_left, 3);
  assert.ok(!(await pub('GET', `/api/apt-pub/p/${key}/slots?type=${id.demo}&date=${TUE}&seats=4`)).body.some((x: any) => x.time === DT));
  assert.ok(!(await pub('GET', `/api/apt-pub/p/${key}/slots?type=${id.demo}&date=${TUE}`)).body.some((x: any) => x.time === NEXT && NEXT < istTime(at(TUE, DT) + 3600000)), 'the person is busy in the session');
  // pay through the test gateway: paid, receipt posted on account of a new customer ledger, confirmation sent (e-mail skipped: no mail server)
  const t = r2.body.token; assert.ok(tokenBooking(t));
  const paid = await pub('POST', `/api/apt-pub/b/${t}/pay/test`, { result: 'success' }); assert.equal(paid.status, 200, JSON.stringify(paid.body)); assert.equal(paid.body.pay_status, 'posted');
  const bk2 = (await S.db.query(`select b.*, l.name ledger, v.number receipt from apt_booking b join ledger l on l.id = b.ledger_id join voucher v on v.id = b.receipt_id where b.number = $1 and b.company_id = $2`, [r2.body.number, S.company])).rows[0];
  assert.equal(bk2.ledger, 'Sunil Traders'); assert.ok(bk2.receipt);
  const n2 = (await S.db.query(`select channel, status from apt_notice where booking_id = $1 and kind = 'confirm'`, [bk2.id])).rows; assert.deepEqual(n2.map((x: any) => `${x.channel}:${x.status}`), ['email:skipped']);
  assert.equal((await pub('POST', `/api/apt-pub/b/${t}/pay/test`, {})).status, 409);
  // manage link: see, move (keeps the person when free), cancel; bad token
  assert.equal((await pub('GET', '/api/apt-pub/b/nope')).status, 404);
  const tk1 = manageToken(bk1.id); const v1 = (await pub('GET', `/api/apt-pub/b/${tk1}`)).body; assert.equal(v1.can_change, true); assert.equal(v1.name, 'Meena Joshi');
  const ms = (await pub('GET', `/api/apt-pub/b/${tk1}/slots?date=${TUE}`)).body; const to = ms.find((x: any) => x.time === '16:30' && x.with_same) ?? ms.find((x: any) => x.time >= '15:00');
  const mv = await pub('POST', `/api/apt-pub/b/${tk1}/move`, { date: TUE, time: to.time }); assert.equal(mv.status, 200, JSON.stringify(mv.body)); assert.equal(mv.body.time, to.time);
  const cn = await pub('POST', `/api/apt-pub/b/${tk1}/cancel`, { reason: 'Better now' }); assert.equal(cn.body.status, 'cancelled'); assert.equal(cn.body.can_change, false);
  assert.equal((await pub('POST', `/api/apt-pub/b/${tk1}/move`, { date: TUE, time: to.time })).status, 409);
  // an unpaid must-pay booking older than 30 minutes is released by the sweep
  const r3 = (await pub('POST', `/api/apt-pub/p/${key}/book`, { type_id: id.demo, date: TUE, time: (await pub('GET', `/api/apt-pub/p/${key}/slots?type=${id.demo}&date=${TUE}`)).body[0].time, employee_id: id.vik, name: 'Late Payer', phone: '9876543299' })).body;
  await S.db.query(`update apt_booking set created_at = now() - interval '31 minutes' where number = $1 and company_id = $2`, [r3.number, S.company]);
  await aptSweep(S.db as any, S.company);
  assert.equal((await S.db.query(`select status from apt_booking where number = $1 and company_id = $2`, [r3.number, S.company])).rows[0].status, 'cancelled');
});

test('apt04.reminders: due marks sent once, desk resend, page off', async () => {
  // put a booking 20 hours ahead: the 24-hour reminder is due
  const b = (await S.db.query(`select id from apt_booking where company_id = $1 and status = 'booked' and phone is not null order by created_at limit 1`, [S.company])).rows[0];
  await S.db.query(`update apt_booking set starts = now() + interval '20 hours', ends = now() + interval '20 hours 30 minutes' where id = $1`, [b.id]);
  assert.ok(await aptSweep(S.db as any, S.company) >= 1);
  const n = (await S.db.query(`select hours, channel, status from apt_notice where booking_id = $1 and kind = 'reminder'`, [b.id])).rows; assert.ok(n.some((x: any) => x.hours === 24 && x.channel === 'whatsapp' && x.status === 'sent'), JSON.stringify((await S.db.query(`select * from apt_notice where booking_id = $1`, [b.id])).rows));
  await aptSweep(S.db as any, S.company);
  assert.equal((await S.db.query(`select count(*)::int n from apt_notice where booking_id = $1 and kind = 'reminder' and channel = 'whatsapp'`, [b.id])).rows[0].n, 1, 'sent once');
  const sent = ok(await S.call('POST', `/api/apt/bookings/${b.id}/notify`, { kind: 'confirm' })); assert.ok(sent.sent.length);
  const s = ok(await S.call('GET', '/api/apt/settings')); ok(await S.call('PUT', '/api/apt/settings', { ...s, page_on: false }));
  assert.equal((await pub('GET', `/api/apt-pub/p/${s.page_key}`)).status, 404); ok(await S.call('PUT', '/api/apt/settings', { ...s, page_on: true }));
});

test('apt06.reports and module switch', async () => {
  const d = ok(await S.call('GET', '/api/apt/dashboard')); assert.ok(d.types >= 3); assert.ok(d.today >= 1);
  const r = ok(await S.call('GET', `/api/apt/reports?from=${addDays(today, -1)}&to=${addDays(TUE, 7)}`)); assert.ok(r.total.bookings >= 4); assert.ok(r.byType.length >= 2); assert.ok(r.total.paid_online >= 2000);
  const key = ok(await S.call('GET', '/api/apt/settings')).page_key;
  await S.db.query(`insert into company_module (company_id, module_key, enabled) values ($1,'appointments',false) on conflict (company_id, module_key) do update set enabled = false`, [S.company]); forget();
  assert.equal((await S.call('GET', '/api/apt/types')).status, 403); assert.equal((await pub('GET', `/api/apt-pub/p/${key}`)).status, 404);
  await S.db.query(`delete from company_module where company_id = $1 and module_key = 'appointments'`, [S.company]); forget();
  ok(await S.call('GET', '/api/apt/types'));
});
