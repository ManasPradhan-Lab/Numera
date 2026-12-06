// GST-10 GST notice tracking: due dates from the form, replies, hearings, extensions, order with appeal date, payments, closing; urgent notices on GQ01.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { dueFor, addMonths, today } from '../server/src/routes/notices.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const ago = (d: number) => { const x = new Date(today() + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - d); return x.toISOString().slice(0, 10); };

before(async () => { S = await signedIn('owner'); });
after(async () => { await S.done(); });

test('gst.notices: reply due date comes from the form', () => {
  assert.equal(dueFor('ASMT-10', '2026-11-10'), '2026-12-10');
  assert.equal(dueFor('DRC-01C', '2026-11-10'), '2026-11-17');
  assert.equal(dueFor('REG-17', '2026-12-05'), '2026-12-14');        // 7 working days, Sunday 6 and 13 Dec skipped
  assert.equal(dueFor('DRC-07', '2026-11-30'), '2027-02-28');        // appeal within 3 months, month end kept
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
});

test('gst.notices: log, reply, hearing, extension, order, payment, close; GQ01 flags urgent ones', async () => {
  const none = await S.call('POST', '/api/gst/notices', { form: 'ASMT-10', ref_no: 'X', issued_on: ago(5), subject: 'x' });
  assert.equal(none.status, 400); assert.match(none.body.error, /registration/);
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01' }));

  // DRC-01C issued 9 days ago: 7 days to reply, so overdue by 2.
  let a = ok(await S.call('POST', '/api/gst/notices', { form: 'DRC-01C', ref_no: 'ZD2711260012345', issued_on: ago(9), subject: 'ITC in 3B more than 2B for Oct 2026', tax: 18450, owner_name: 'CA Joshi' }));
  assert.deepEqual([a.due_on, a.state, a.overdue, a.reply_form], [ago(2), 'Overdue by 2 days', true, 'DRC-01C Part B']);
  const dup = await S.call('POST', '/api/gst/notices', { form: 'DRC-01C', ref_no: 'ZD2711260012345', issued_on: ago(9), subject: 'again' });
  assert.equal(dup.status, 409);

  // ASMT-10 issued 25 days ago: due in 5 days. Due date can be set to the one printed on the notice.
  let b = ok(await S.call('POST', '/api/gst/notices', { form: 'ASMT-10', ref_no: 'ASMT/27/0091', issued_on: ago(25), subject: 'Scrutiny FY 2024-25', period_from: '2024-04-01', period_to: '2025-03-31', tax: 52000, interest: 8000 }));
  assert.equal(b.state, 'Due in 5 days');
  const c = ok(await S.call('POST', '/api/gst/notices', { form: 'OTHER', ref_no: 'L-7', issued_on: ago(1), subject: 'Letter asking for stock statement', due_on: ago(-20) }));
  assert.equal(c.days_left, 20);

  let list = ok(await S.call('GET', '/api/gst/notices'));
  assert.deepEqual([list.counts.open, list.counts.overdue, list.counts.due7, list.demand_open], [3, 1, 1, 18450 + 60000]);
  let g = ok(await S.call('GET', '/api/gst/checks?period=' + today().slice(0, 7))).checks.find((k: any) => k.code === 'notice_due').rows;
  assert.equal(g.length, 2);

  // Extension must move the date forward; then a reply clears the urgency.
  const back = await S.call('POST', `/api/gst/notices/${b.id}/steps`, { kind: 'extension', on_date: ago(1), next_date: ago(3) });
  assert.equal(back.status, 400);
  b = ok(await S.call('POST', `/api/gst/notices/${b.id}/steps`, { kind: 'extension', on_date: ago(1), next_date: ago(-15), ref_no: 'Letter 12' }));
  assert.equal(b.days_left, 15);
  a = ok(await S.call('POST', `/api/gst/notices/${a.id}/steps`, { kind: 'reply', on_date: ago(0), ref_no: 'AA2712260045678', text: 'Credit of Oct taken on Sep bills received late; 2B of Nov shows them' }));
  assert.equal(a.status, 'replied'); assert.equal(a.urgent, false);
  a = ok(await S.call('POST', `/api/gst/notices/${a.id}/steps`, { kind: 'hearing', on_date: ago(0), next_date: ago(-10) }));
  assert.match(a.state, /^Hearing/);

  // Order with demand: appeal due in 3 months; partial payment; close needs an outcome.
  a = ok(await S.call('POST', `/api/gst/notices/${a.id}/steps`, { kind: 'order', on_date: ago(0), ref_no: 'DRC-07/551', tax: 4200, interest: 310, penalty: 0 }));
  assert.deepEqual([a.status, a.due_on, a.demand], ['order', addMonths(ago(0), 3), 4510]);
  const nopay = await S.call('POST', `/api/gst/notices/${a.id}/steps`, { kind: 'payment', on_date: ago(0), amount: 4510 });
  assert.equal(nopay.status, 400);
  a = ok(await S.call('POST', `/api/gst/notices/${a.id}/steps`, { kind: 'payment', on_date: ago(0), amount: 4510, ref_no: 'DRC-03 AD271226001' }));
  assert.deepEqual([a.paid, a.balance], [4510, 0]);
  const noout = await S.call('PUT', `/api/gst/notices/${a.id}`, { status: 'closed' });
  assert.equal(noout.status, 400);
  a = ok(await S.call('PUT', `/api/gst/notices/${a.id}`, { status: 'closed', outcome: 'Demand paid with interest, no appeal' }));
  assert.deepEqual([a.status, a.days_left, a.steps.length], ['closed', null, 4]);
  const shut = await S.call('POST', `/api/gst/notices/${a.id}/steps`, { kind: 'note', on_date: ago(0), text: 'x' });
  assert.equal(shut.status, 400);

  list = ok(await S.call('GET', '/api/gst/notices'));
  assert.deepEqual([list.counts.open, list.counts.closed, list.counts.overdue, list.demand_open], [2, 1, 0, 60000]);
  g = ok(await S.call('GET', '/api/gst/checks?period=' + today().slice(0, 7))).checks.find((k: any) => k.code === 'notice_due').rows;
  assert.equal(g.length, 0);
});
