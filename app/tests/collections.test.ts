// Collections dashboard: receivable, overdue, DSO, money in, promises to pay (kept or broken from receipts) and who to follow up.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const v: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Patil Constructions', group_id: await S.group('sd'), gstin: '27AAACP1234Q1Z5', is_bill_wise: true, credit_days: 30 })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'HDFC Current', group_id: await S.group('bank') })).id;
  id.amc = ok(await S.call('POST', '/api/items', { name: 'Annual Maintenance', hsn: '998719', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
  v.i1 = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-04-10', party_id: id.cus, lines: [{ item_id: id.amc, qty: 1, rate: 10000 }] }));
  v.i2 = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-20', party_id: id.cus, lines: [{ item_id: id.amc, qty: 1, rate: 5000 }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-07-05', lines: [{ ledger_id: id.bank, dr: 2000 }, { ledger_id: id.cus, cr: 2000, bills: [{ ref_type: 'against', bill_name: v.i1.number, amount: 2000 }] }] }));
});
after(async () => { await S.done(); });

test('sal.collections: totals, overdue, DSO and money in', async () => {
  const d = ok(await S.call('GET', '/api/collections?to=2026-07-15'));
  assert.equal(d.receivable, 15700); assert.equal(d.overdue, 9800); assert.equal(d.overduePct, 62.4);
  assert.equal(d.sales90, 5900); assert.equal(d.dso, 239);
  assert.deepEqual([d.collected.month, d.collected.last30, d.collected.prev30], [2000, 2000, 0]);
  assert.equal(d.parties[0].action, 'Follow up'); assert.equal(d.parties[0].oldest, 66);
});

test('sal.collections: a promise is kept, part kept or broken by what was actually received', async () => {
  const bad = await S.call('POST', '/api/collections/promises', { ledger_id: id.cus, promised_on: '2026-07-01', pay_by: '2026-06-30', amount: 100 });
  assert.equal(bad.status, 400);
  ok(await S.call('POST', '/api/collections/promises', { ledger_id: id.cus, promised_on: '2026-07-01', pay_by: '2026-07-10', amount: 3000, note: 'Said by phone' }));
  ok(await S.call('POST', '/api/collections/promises', { ledger_id: id.cus, promised_on: '2026-07-12', pay_by: '2026-07-18', amount: 5000 }));
  const ps = ok(await S.call('GET', '/api/collections/promises?to=2026-07-15'));
  assert.deepEqual(ps.map((p: any) => [p.pay_by, p.state, p.received]), [['2026-07-18', 'open', 0], ['2026-07-10', 'part kept', 2000]]);
  const d = ok(await S.call('GET', '/api/collections?to=2026-07-15'));
  assert.equal(d.promises.open, 1); assert.equal(d.promises.dueThisWeek, 5000); assert.equal(d.promises.keptPct, 0);
  assert.equal(d.parties[0].promise.amount, 5000);
  const late = ok(await S.call('GET', '/api/collections?to=2026-07-20'));
  assert.equal(late.parties[0].action, 'Follow up'); assert.equal(late.promises.broken, 1);
});
