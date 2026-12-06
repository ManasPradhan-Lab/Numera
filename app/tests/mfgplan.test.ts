// MFG-05 scrap register, MFG-06 material planning, MFG-08 product costing.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => {
  S = await signedIn('owner');
  const item = async (k: string, name: string, uqc: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/items', { name, hsn: '6810', uqc, gst_rate: 18, ...extra })).id; };
  await item('cem', 'Plan Cement', 'BAG'); await item('sand', 'Plan Sand', 'TON'); await item('blk', 'Plan Block', 'NOS'); await item('dust', 'Plan Rejects', 'NOS');
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.cem, qty: 100, rate: 400 }));
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.sand, qty: 20, rate: 1500 }));
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Plan Builder', group_id: await S.group('sd') })).id;
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Plan Cement Dealer', group_id: await S.group('sc') })).id;
  d.bom = ok(await S.call('POST', '/api/boms', { name: 'Plan Block BOM', item_id: id.blk, output_qty: 1000, is_default: true,
    lines: [{ item_id: id.cem, qty: 25 }, { item_id: id.sand, qty: 5 }, { kind: 'scrap', item_id: id.dust, qty: 20, rate: 5 }] }));
});
after(async () => { await S.done(); });

test('mfgplan: product costing against standard; scrap register made and sold', async () => {
  ok(await S.call('POST', '/api/stock/journals', { date: '2026-06-10', bom_id: d.bom.id, extra_cost: 2000,
    consume: [{ item_id: id.cem, qty: 26 }, { item_id: id.sand, qty: 5 }], produce: [{ item_id: id.blk, qty: 1000 }, { item_id: id.dust, qty: 30, fixed_rate: 5 }] }));
  const c = ok(await S.call('GET', '/api/mfg/costing?from=2026-06-01&to=2026-06-30')).rows.find((x: any) => x.item_id === id.blk);
  // material 26×400 + 5×1500 = 17,900; labour 2,000; scrap credit 150 → 19,750 for 1,000 blocks
  assert.equal(c.qty, 1000); assert.equal(c.material, 17900); assert.equal(c.extra, 2000); assert.equal(c.credit, 150); assert.equal(c.unit, 19.75);
  assert.equal(c.standard, Math.round((25 * 400 + 5 * 1500 - 100) / 1000 * 10000) / 10000);   // 17.4 at today's rates
  assert.ok(c.variance > 10);
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-20', party_id: id.cus, lines: [{ item_id: id.dust, qty: 20, rate: 8 }] }));
  const s = ok(await S.call('GET', '/api/mfg/scrap?from=2026-06-01&to=2026-06-30')).rows.find((x: any) => x.item_id === id.dust);
  assert.equal(s.made, 30); assert.equal(s.made_value, 150); assert.equal(s.sold, 20); assert.equal(s.sold_value, 160); assert.equal(s.realised, 3); assert.equal(s.in_stock, 10);
});

test('mfgplan: MRP nets orders against stock and production, then materials against stock and purchase orders', async () => {
  // stock now: 1,000 blocks; 74 bags; 15 tons
  ok(await S.call('POST', '/api/orders', { kind: 'sales_order', date: '2026-06-25', party_id: id.cus, lines: [{ item_id: id.blk, qty: 5000, rate: 25 }] }));
  ok(await S.call('POST', '/api/production-orders', { date: '2026-06-25', bom_id: d.bom.id, qty: 1000 }));
  ok(await S.call('POST', '/api/orders', { kind: 'purchase_order', date: '2026-06-25', party_id: id.sup, lines: [{ item_id: id.cem, qty: 20, rate: 400 }] }));
  const r = ok(await S.call('GET', '/api/mfg/mrp?on=2026-06-30'));
  const m = r.make.find((x: any) => x.item_id === id.blk);
  assert.equal(m.ordered, 5000); assert.equal(m.in_stock, 1000); assert.equal(m.in_production, 1000); assert.equal(m.to_make, 3000);
  const cem = r.buy.find((x: any) => x.item_id === id.cem);
  // 1,000 (open order) + 3,000 (plan) = 4,000 blocks → 100 bags; 74 in stock, 20 on order → buy 6
  assert.equal(cem.needed, 100); assert.equal(cem.in_stock, 74); assert.equal(cem.on_order, 20); assert.equal(cem.to_buy, 6);
  const sand = r.buy.find((x: any) => x.item_id === id.sand); assert.equal(sand.needed, 20); assert.equal(sand.to_buy, 5);
});
