// VMS-10 Payables dashboard: outstanding and overdue, cash needed by week, DPO, MSME past 45 days and due soon,
// payment holds, goods received not billed and billed ahead of receipt (by PO line at PO rate), spend by supplier and category.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { dpoOf, byCategory } from '../server/src/vms/dashboard.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const T = todayIst(); const day = (n: number) => new Date(Date.parse(T + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const bill = (sup: string, name: string, date: number, due: number, amount: number) => S.call('POST', '/api/vouchers', { type: 'journal', date: day(date), narration: `Bill ${name}`,
  lines: [{ ledger_id: id.exp, dr: amount }, { ledger_id: sup, cr: amount, bills: [{ ref_type: 'new', bill_name: name, due_date: day(due), amount }] }] });

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  id.exp = ok(await S.call('POST', '/api/ledgers', { name: 'Dash Purchases', group_id: await S.group('pur') })).id;
  id.a = ok(await S.call('POST', '/api/ledgers', { name: 'Micro Moulds', group_id: await S.group('sc'), is_bill_wise: true, msme_type: 'micro', msme_activity: 'manufacturing', udyam_no: 'UDYAM-MH-26-0012345', credit_days: 30 })).id;
  id.b = ok(await S.call('POST', '/api/ledgers', { name: 'Bharat Bearings', group_id: await S.group('sc'), state_code: '27', is_bill_wise: true })).id;
  id.c = ok(await S.call('POST', '/api/ledgers', { name: 'Chola Alloys', group_id: await S.group('sc'), state_code: '27', is_bill_wise: true })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'Bearing 6205', hsn: '8482', uqc: 'NOS', gst_rate: 18 })).id;
  ok(await bill(id.a, 'MM-1', -60, -30, 50000)); ok(await bill(id.a, 'MM-2', -25, 5, 20000));
  const po1 = ok(await S.call('POST', '/api/orders', { kind: 'purchase_order', date: day(-20), party_id: id.b, lines: [{ item_id: id.item, qty: 100, rate: 100 }] }));
  const g1 = ok(await S.call('POST', '/api/orders', { kind: 'goods_receipt', date: day(-15), party_id: id.b, lines: [{ item_id: id.item, qty: 60, from_doc_id: po1.id, from_line_no: 1 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: day(-10), party_id: id.b, ref_no: 'BB/1', lines: [{ item_id: id.item, qty: 40, rate: 100, from_doc_id: g1.id, from_line_no: 1 }] }));
  const po2 = ok(await S.call('POST', '/api/orders', { kind: 'purchase_order', date: day(-20), party_id: id.c, lines: [{ item_id: id.item, qty: 10, rate: 500, discount_pct: 10 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: day(-5), party_id: id.c, ref_no: 'CA/1', lines: [{ item_id: id.item, qty: 10, rate: 450, from_doc_id: po2.id, from_line_no: 1 }] }));
  ok(await S.call('GET', '/api/vms/match'));                                          // runs the match: CA/1 is held (billed without GRN)
  await S.db.query(`insert into supplier_category (company_id, ledger_id, category) values ($1,$2,'Steel'),($1,$2,'Castings')`, [S.company, id.c]);
});
after(async () => { await S.done(); });

test('vms10.rules: DPO; category split', () => {
  assert.equal(dpoOf(100000, 1200000), 30); assert.equal(dpoOf(0, 1000), null); assert.equal(dpoOf(500, 0), null);
  const c = byCategory([{ ledger_id: 'x', amount: 900 }, { ledger_id: 'y', amount: 100 }], new Map([['x', ['Steel', 'Castings', 'Paint']]]));
  assert.deepEqual(c, [{ category: 'Steel', amount: 300 }, { category: 'Castings', amount: 300 }, { category: 'Paint', amount: 300 }, { category: 'No category', amount: 100 }]);
});

test('vms10.dash: owed, overdue, weeks, DPO, MSME, holds, GRNI, billed ahead, spend', async () => {
  const d = ok(await S.call('GET', '/api/vms/dashboard'));
  assert.equal(d.owed.total, 50000 + 20000 + 4000 + 4500); assert.equal(d.owed.overdue, 50000 + 4000 + 4500); assert.equal(d.owed.suppliers, 3);
  assert.equal(d.owed.weeks[0].amount, 20000);                                         // MM-2 due in 5 days
  assert.equal(d.purchases, 4000 + 4500); assert.equal(d.dpo, dpoOf(d.owed.total, d.purchases));
  assert.equal(d.msme.over, 50000); assert.equal(d.msme.over_count, 1); assert.equal(d.msme.soon, 20000); assert.equal(d.msme.bills[0].bill, 'MM-1');
  assert.deepEqual(d.holds, { count: 1, amount: 4500 });
  assert.equal(d.grni.total, 2000); assert.equal(d.grni.lines[0].qty, 20); assert.equal(d.grni.lines[0].supplier, 'Bharat Bearings');
  assert.equal(d.ahead.total, 4500); assert.equal(d.ahead.lines[0].supplier, 'Chola Alloys');
  assert.equal(d.top[0].name, 'Chola Alloys'); assert.equal(d.top[0].owed, 4500);
  assert.deepEqual(d.categories.map((x: any) => x.category).sort(), ['Castings', 'No category', 'Steel']);
  assert.equal(d.categories.find((x: any) => x.category === 'Steel').amount, 2250);
  assert.equal(d.months.length, 6); assert.equal(d.months.at(-1).month, T.slice(0, 7));
  assert.equal(typeof d.waiting.pay_runs, 'number');
  // as on a date before the bills: nothing owed to B and C
  const e = ok(await S.call('GET', `/api/vms/dashboard?to=${day(-30)}`)); assert.equal(e.owed.total, 50000); assert.equal(e.grni.total, 0);
});
