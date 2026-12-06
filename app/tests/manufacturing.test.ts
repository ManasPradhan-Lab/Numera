// Bill of materials and production orders: production entries take materials from the recipe, value by-products and scrap at a set rate, and track the order.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const stock = async (dt: string) => new Map<string, any>(ok(await S.call('GET', `/api/stock/summary?to=${dt}`)).rows.map((r: any) => [r.item_id, r]));

before(async () => {
  S = await signedIn('owner');
  const item = async (k: string, name: string, uqc: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/items', { name, hsn: '6810', uqc, gst_rate: 18, ...extra })).id; };
  await item('cem', 'Cement OPC 53', 'BAG'); await item('sand', 'River Sand', 'TON'); await item('blk', 'Solid Block 6 inch', 'NOS'); await item('dust', 'Block Rejects', 'NOS');
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.cem, qty: 100, rate: 380 }));
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.sand, qty: 20, rate: 1500 }));
});
after(async () => { await S.done(); });

test('mfg.bom: recipe with inputs, wastage and scrap; checks; exploded for any quantity with stock shortages', async () => {
  const bad = await S.call('POST', '/api/boms', { name: 'Block 6in', item_id: id.blk, output_qty: 1000, lines: [{ item_id: id.blk, qty: 1 }] });
  assert.equal(bad.status, 400); assert.match(bad.body.error, /cannot go into its own recipe/);
  const noIn = await S.call('POST', '/api/boms', { name: 'Block 6in', item_id: id.blk, output_qty: 1000, lines: [{ kind: 'scrap', item_id: id.dust, qty: 10 }] });
  assert.equal(noIn.status, 400); assert.match(noIn.body.error, /at least one input/);
  d.bom = ok(await S.call('POST', '/api/boms', { name: 'Block 6in', item_id: id.blk, output_qty: 1000, is_default: true,
    lines: [{ item_id: id.cem, qty: 25, wastage_pct: 4 }, { item_id: id.sand, qty: 5 }, { kind: 'scrap', item_id: id.dust, qty: 20, rate: 5 }] }));
  assert.equal(d.bom.lines.length, 3);
  const x = ok(await S.call('GET', `/api/boms/${d.bom.id}/explode?qty=4000&date=2026-05-10`));
  assert.deepEqual(x.consume.map((l: any) => [l.qty, l.short]), [[104, 4], [20, 0]]); // 25 x 4 x 1.04 = 104 bags; 100 in stock
  assert.equal(x.cost, 104 * 380 + 20 * 1500); assert.equal(x.credit, 400); assert.equal(x.short, 1);
  assert.equal(x.unit_cost, Math.round((69520 - 400) / 4000 * 10000) / 10000);
  const dup = await S.call('POST', '/api/boms', { name: 'Block 6in', item_id: id.blk, output_qty: 1, lines: [{ item_id: id.cem, qty: 1 }] });
  assert.equal(dup.status, 400); assert.match(dup.body.error, /already exists/);
});

test('mfg.production: order, two production entries against it, scrap at set value, cost to the main product; close and cancel rules', async () => {
  d.po = ok(await S.call('POST', '/api/production-orders', { date: '2026-05-10', due_date: '2026-05-20', bom_id: d.bom.id, qty: 2000 }));
  assert.match(d.po.number, /^PRD\/26-27\/0001$/);
  const o0 = ok(await S.call('GET', '/api/production-orders/' + d.po.id));
  assert.equal(o0.state, 'Open'); assert.deepEqual(o0.materials.map((m: any) => m.to_issue), [52, 10]);
  // Wrong product for the order is refused.
  const wrong = await S.call('POST', '/api/stock/journals', { date: '2026-05-11', production_order_id: d.po.id, consume: [{ item_id: id.cem, qty: 26 }], produce: [{ item_id: id.dust, qty: 10 }] });
  assert.equal(wrong.status, 400); assert.match(wrong.body.error, /order’s item/);
  // First run: 1,000 blocks from 26 bags and 5 tons; 20 rejects at ₹5 each; ₹1,000 labour.
  const j1 = ok(await S.call('POST', '/api/stock/journals', { date: '2026-05-11', production_order_id: d.po.id, extra_cost: 1000,
    consume: [{ item_id: id.cem, qty: 26 }, { item_id: id.sand, qty: 5 }], produce: [{ item_id: id.blk, qty: 1000 }, { item_id: id.dust, qty: 20, fixed_rate: 5 }] }));
  assert.equal(j1.purpose, 'production'); assert.equal(j1.consumed, 26 * 380 + 5 * 1500); // 17,380
  assert.deepEqual(j1.lines.filter((l: any) => l.side === 'produce').map((l: any) => l.value), [18280, 100]); // 17,380 + 1,000 − 100
  const s = await stock('2026-05-11');
  assert.equal(s.get(id.blk).value, 18280); assert.equal(s.get(id.dust).value, 100);
  const o1 = ok(await S.call('GET', '/api/production-orders/' + d.po.id));
  assert.equal(o1.state, 'Part done'); assert.equal(o1.produced, 1000); assert.equal(o1.pending, 1000); assert.equal(o1.unit_cost, 18.28);
  assert.deepEqual(o1.materials.map((m: any) => [m.used, m.to_issue]), [[26, 26], [5, 5]]);
  // Scrap valued above the cost is refused; an order with entries cannot be cancelled, only closed.
  const rich = await S.call('POST', '/api/stock/journals', { date: '2026-05-12', production_order_id: d.po.id, consume: [{ item_id: id.sand, qty: 1 }], produce: [{ item_id: id.blk, qty: 10 }, { item_id: id.dust, qty: 1000, fixed_rate: 5 }] });
  assert.equal(rich.status, 400); assert.match(rich.body.error, /valued at more than the cost/);
  assert.equal((await S.call('POST', `/api/production-orders/${d.po.id}/cancel`, { reason: 'x' })).status, 409);
  ok(await S.call('POST', '/api/stock/journals', { date: '2026-05-13', production_order_id: d.po.id, consume: [{ item_id: id.cem, qty: 26 }, { item_id: id.sand, qty: 5 }], produce: [{ item_id: id.blk, qty: 1000 }] }));
  assert.equal(ok(await S.call('GET', '/api/production-orders/' + d.po.id)).state, 'Completed');
  ok(await S.call('POST', `/api/production-orders/${d.po.id}/close`, { reason: 'Done' }));
  const late = await S.call('POST', '/api/stock/journals', { date: '2026-05-14', production_order_id: d.po.id, consume: [{ item_id: id.cem, qty: 1 }], produce: [{ item_id: id.blk, qty: 10 }] });
  assert.equal(late.status, 409);
  // An unused order can be cancelled.
  const p2 = ok(await S.call('POST', '/api/production-orders', { date: '2026-05-15', bom_id: d.bom.id, qty: 500 }));
  ok(await S.call('POST', `/api/production-orders/${p2.id}/cancel`, { reason: 'Customer order dropped' }));
  const list = ok(await S.call('GET', '/api/production-orders'));
  assert.deepEqual(list.map((x: any) => x.state), ['Cancelled', 'Closed']);
});
