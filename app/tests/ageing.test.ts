// Stock ageing (latest receipts first) and movement analysis (fast, slow, non-moving).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('sup', 'Kajaria Depot', 'sc', { gstin: '27AAFFK5678L1Z9' }); await mk('cus', 'Patil Constructions', 'sd', { gstin: '27AAACP1234Q1Z5' });
  id.a = ok(await S.call('POST', '/api/items', { name: 'Floor Tile 600x600', hsn: '6907', uqc: 'BOX', gst_rate: 18 })).id;
  id.b = ok(await S.call('POST', '/api/items', { name: 'Wall Tile 300x450', hsn: '6907', uqc: 'BOX', gst_rate: 18 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.a, qty: 100, rate: 500 }));
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.b, qty: 10, rate: 300 }));
  const bill = (date: string, ref: string, qty: number) => S.call('POST', '/api/invoices', { kind: 'purchase', date, party_id: id.sup, ref_no: ref, lines: [{ item_id: id.a, qty, rate: 500 }] });
  ok(await bill('2026-08-01', 'K1', 50)); ok(await bill('2026-09-20', 'K2', 30));
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-09-25', party_id: id.cus, lines: [{ item_id: id.a, qty: 120, rate: 700 }] }));
});
after(async () => { await S.done(); });

test('inv.ageing: what is left in stock is aged from the latest receipts', async () => {
  const r = ok(await S.call('GET', '/api/stock/ageing?date=2026-10-01'));
  assert.deepEqual(r.labels, ['0-30', '31-60', '61-90', '91-180', 'Over 180']);
  const a = r.rows.find((x: any) => x.item_id === id.a), b = r.rows.find((x: any) => x.item_id === id.b);
  assert.equal(a.qty, 60); assert.deepEqual(a.buckets.map((x: any) => x.qty), [30, 0, 30, 0, 0]); assert.equal(a.oldest, 61);
  assert.equal(b.buckets.reduce((s: number, x: any) => s + x.qty, 0), 10); assert.ok(b.oldest >= 180, 'opening stock is the oldest');
  assert.equal(r.value, 30000 + 3000);
});

test('inv.ageing: movement shows turns, cover and class for the period', async () => {
  const r = ok(await S.call('GET', '/api/stock/movement?from=2026-07-03&to=2026-10-01'));
  const a = r.rows.find((x: any) => x.item_id === id.a), b = r.rows.find((x: any) => x.item_id === id.b);
  assert.equal(r.days, 91); assert.equal(a.opening, 100); assert.equal(a.out, 120); assert.equal(a.closing, 60);
  assert.equal(a.turns, 1.5); assert.equal(a.class, 'Medium'); assert.equal(a.last_sale, '2026-09-25'); assert.equal(a.days_since_sale, 6); assert.equal(a.cover_days, 46);
  assert.equal(b.class, 'Non-moving'); assert.equal(b.out, 0); assert.equal(r.value.non, 3000);
  assert.equal(r.rows[0].class, 'Non-moving', 'problem stock comes first');
});
