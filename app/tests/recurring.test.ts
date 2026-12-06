// Recurring invoices: raised on schedule from a template, once per period, paused or ended on request, failures logged and retried.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { firstOn, addMonths } from '../server/src/routes/recurring.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Patil Constructions', group_id: await S.group('sd'), gstin: '27AAACP1234Q1Z5', is_bill_wise: true })).id;
  id.amc = ok(await S.call('POST', '/api/items', { name: 'Annual Maintenance', hsn: '998719', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
  id.goods = ok(await S.call('POST', '/api/items', { name: 'Water Filter Cartridge', hsn: '8421', uqc: 'NOS', gst_rate: 18 })).id;
});
after(async () => { await S.done(); });

test('sal.recurring: schedule dates', () => {
  assert.equal(firstOn('2026-04-01', 5), '2026-04-05'); assert.equal(firstOn('2026-04-10', 5), '2026-05-05');
  assert.equal(addMonths('2026-11-28', 3), '2027-02-28');
});

test('sal.recurring: monthly invoices are raised once per month up to the date, then wait', async () => {
  const bad = await S.call('POST', '/api/recurring', { name: 'AMC', party_id: id.cus, frequency: 'monthly', day: 31, start_date: '2026-04-01', template: { lines: [{ item_id: id.amc, qty: 1, rate: 5000 }] } });
  assert.equal(bad.status, 400); assert.match(bad.body.error, /1 to 28/);
  const s = ok(await S.call('POST', '/api/recurring', { name: 'AMC Patil', party_id: id.cus, frequency: 'monthly', day: 5, start_date: '2026-04-01', template: { lines: [{ item_id: id.amc, qty: 1, rate: 5000 }], narration: 'Plant AMC' } }));
  assert.equal(s.next_date, '2026-04-05');
  const r = ok(await S.call('POST', '/api/recurring/run', { upto: '2026-07-10' }));
  assert.deepEqual(r.raised.map((x: any) => [x.date, x.total]), [['2026-04-05', 5900], ['2026-05-05', 5900], ['2026-06-05', 5900], ['2026-07-05', 5900]]);
  assert.equal(ok(await S.call('POST', '/api/recurring/run', { upto: '2026-07-10' })).raised.length, 0, 'nothing twice');
  const [one] = ok(await S.call('GET', '/api/recurring')); assert.equal(one.next_date, '2026-08-05'); assert.equal(one.runs.length, 4);
  const inv = ok(await S.call('GET', `/api/invoices/${one.runs[0].voucher_id}`)); assert.match(inv.narration, /Plant AMC · Recurring: AMC Patil \(05-07-2026\)/);
  ok(await S.call('POST', `/api/recurring/${s.id}/status`, { status: 'paused' }));
  assert.equal(ok(await S.call('POST', '/api/recurring/run', { upto: '2026-09-10' })).raised.length, 0);
});

test('sal.recurring: an end date ends the schedule; a failed run is logged and tried again', async () => {
  ok(await S.call('POST', '/api/recurring', { name: 'Quarterly', party_id: id.cus, frequency: 'quarterly', day: 10, start_date: '2026-04-10', end_date: '2026-09-30', template: { lines: [{ item_id: id.amc, qty: 1, rate: 1000 }] } }));
  const fail = ok(await S.call('POST', '/api/recurring', { name: 'Cartridges', party_id: id.cus, frequency: 'monthly', day: 1, start_date: '2026-05-01', template: { lines: [{ item_id: id.goods, qty: 2, rate: 800 }] } }));
  const r = ok(await S.call('POST', '/api/recurring/run', { upto: '2026-12-31' }));
  assert.deepEqual(r.raised.filter((x: any) => x.schedule === 'Quarterly').map((x: any) => x.date), ['2026-04-10', '2026-07-10']);
  assert.equal(r.failed.length, 1); assert.match(r.failed[0].error, /below nil|stock/i);
  const all = ok(await S.call('GET', '/api/recurring'));
  assert.equal(all.find((x: any) => x.name === 'Quarterly').status, 'ended');
  const c = all.find((x: any) => x.id === fail.id); assert.equal(c.next_date, '2026-05-01'); assert.ok(c.runs[0].error);
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.goods, qty: 100, rate: 500 }));
  assert.equal(ok(await S.call('POST', '/api/recurring/run', { upto: '2026-06-15' })).raised.length, 2, 'retried once stock is there');
});
