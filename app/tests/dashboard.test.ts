// PLT-05 Dashboard: month and year sales, money in, cash, dues, stock and top customers/items agree with the books.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01' }));
  id.a = ok(await S.call('POST', '/api/ledgers', { name: 'Patil Constructions', group_id: await S.group('sd'), gstin: '27AAACP1234Q1Z5', is_bill_wise: true, credit_days: 30 })).id;
  id.b = ok(await S.call('POST', '/api/ledgers', { name: 'Kale Builders', group_id: await S.group('sd'), is_bill_wise: true, credit_days: 15 })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'HDFC Current', group_id: await S.group('bank') })).id;
  id.amc = ok(await S.call('POST', '/api/items', { name: 'Annual Maintenance', hsn: '998719', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-10', party_id: id.a, lines: [{ item_id: id.amc, qty: 2, rate: 10000 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-05', party_id: id.b, lines: [{ item_id: id.amc, qty: 1, rate: 5000 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-20', party_id: id.a, lines: [{ item_id: id.amc, qty: 1, rate: 3000 }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-06-12', lines: [{ ledger_id: id.bank, dr: 11800 }, { ledger_id: id.a, cr: 11800 }] }));
});
after(async () => { await S.done(); });

test('dashboard: figures for the month and the year', async () => {
  const d = ok(await S.call('GET', '/api/dashboard?to=2026-06-25'));
  assert.equal(d.fy.from, '2026-04-01');
  assert.deepEqual(d.months.map((m: any) => m.month), ['2026-04', '2026-05', '2026-06']);
  assert.deepEqual(d.months.map((m: any) => m.sales), [0, 20000, 8000]);
  assert.equal(d.months[2].moneyIn, 11800);
  // June to the 25th against May to the 25th.
  assert.deepEqual([d.month.sales, d.month.salesLast], [8000, 20000]);
  assert.equal(d.year.sales, 28000);
  assert.equal(d.year.profit, 28000);
  assert.equal(d.cash.total, 11800);
  // Receivable = 28,000 + 18% GST - 11,800 received.
  assert.equal(d.receivable.total, 33040 - 11800);
  assert.deepEqual(d.topCustomers.map((p: any) => [p.name, p.amount]), [['Patil Constructions', 23000], ['Kale Builders', 5000]]);
  assert.deepEqual(d.topItems.map((i: any) => [i.name, i.qty, i.amount]), [['Annual Maintenance', 4, 28000]]);
  // A date before any entry gives zeros, not errors.
  const e = ok(await S.call('GET', '/api/dashboard?to=2026-04-02'));
  assert.equal(e.year.sales, 0); assert.equal(e.topCustomers.length, 0);
});
