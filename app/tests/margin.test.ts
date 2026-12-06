// AI-13 Margin guard: a sale below cost or below the minimum margin is flagged while it is made, can be blocked, and is reported.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const sale = (rate: number, extra: any = {}, lines?: any[]) => ({ kind: 'sales', date: '2026-11-12', party_id: id.cus, lines: lines || [{ item_id: id.putty, qty: 10, rate }], ...extra });
before(async () => {
  S = await signedIn('owner'); ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01' }));
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Birla Putty Depot', group_id: await S.group('sc'), gstin: '27AAACK1234Q1ZD' })).id;
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Mehta Builders', group_id: await S.group('sd') })).id;
  id.putty = ok(await S.call('POST', '/api/items', { name: 'Wall Putty 20 kg', hsn: '3214', uqc: 'BAG', gst_rate: 18, min_margin: 10 })).id;
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-11-02', ref_no: 'BP-1', party_id: id.sup, lines: [{ item_id: id.putty, qty: 40, rate: 500 }] }));
});
after(async () => { await S.done(); });

test('margin: preview flags below cost and below minimum; free goods count at nil', async () => {
  let m = ok(await S.call('POST', '/api/invoices/preview', sale(480))).margin;
  assert.deepEqual(m.map((x: any) => [x.level, x.sell, x.cost, x.loss]), [['below_cost', 480, 500, 200]]);
  m = ok(await S.call('POST', '/api/invoices/preview', sale(530))).margin;
  assert.deepEqual(m.map((x: any) => [x.level, x.margin, x.min]), [['below_min', 5.7, 10]]);
  assert.deepEqual(ok(await S.call('POST', '/api/invoices/preview', sale(600))).margin, []);
  // 10 bags at ₹600 with 2 free: ₹500 a bag, no margin.
  m = ok(await S.call('POST', '/api/invoices/preview', sale(0, {}, [{ item_id: id.putty, qty: 10, rate: 600 }, { item_id: id.putty, qty: 2, rate: 0 }]))).margin;
  assert.deepEqual(m.map((x: any) => [x.level, x.sell]), [['below_min', 500]]);
});

test('margin: warn on save, block when set (owner can allow), and the report', async () => {
  const a = ok(await S.call('POST', '/api/invoices', sale(480)));
  assert.match(a.warning, /Below cost or minimum margin: Wall Putty 20 kg at ₹480.00 a BAG against cost ₹500.00 \(below cost\)/);
  ok(await S.call('PUT', '/api/settings/sales.below_margin', { value: 'block' }));
  const r = await S.call('POST', '/api/invoices', sale(470));
  assert.equal(r.status, 409); assert.match(r.body.error, /Allow below margin/);
  ok(await S.call('POST', '/api/invoices', sale(470, { allow_below_margin: true })));
  ok(await S.call('POST', '/api/invoices', sale(650)));
  const rep = ok(await S.call('GET', '/api/margin/report?from=2026-11-01&to=2026-11-30'));
  assert.equal(rep.invoices, 3);
  assert.deepEqual(rep.rows.map((x: any) => [x.sell, x.level]), [[480, 'below_cost'], [470, 'below_cost']]);
  assert.equal(rep.totals.loss, 500);
});
