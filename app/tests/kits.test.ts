// INV-11 Kits and composite items: a kit sold moves its components; it holds no stock of its own.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const stock = async (item: string) => (await S.db.query('select coalesce(sum(qty), 0)::float q from stock_move where item_id = $1', [item])).rows[0].q;
before(async () => {
  S = await signedIn('owner');
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Kit Buyer', group_id: await S.group('sd') })).id;
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Kit Supplier', group_id: await S.group('sc') })).id;
  const mk = async (k: string, name: string, rate: number) => { id[k] = ok(await S.call('POST', '/api/items', { name, hsn: '691010', uqc: 'NOS', gst_rate: 18, purchase_rate: rate, sale_rate: rate * 1.5 })).id; };
  await mk('basin', 'Wash Basin', 2000); await mk('tap', 'Pillar Tap', 600); await mk('set', 'Bathroom Set', 0);
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.basin, qty: 10, rate: 2000 }));
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.tap, qty: 15, rate: 600 }));
});
after(async () => { await S.done(); });

test('kits: components set, availability and cost shown; bad kits refused', async () => {
  assert.match((await S.call('PUT', `/api/kits/${id.set}`, { components: [{ item_id: id.set, qty: 1 }] })).body.error, /itself/);
  assert.match((await S.call('PUT', `/api/kits/${id.basin}`, { components: [{ item_id: id.tap, qty: 1 }] })).body.error, /stock entries/);
  ok(await S.call('PUT', `/api/kits/${id.set}`, { components: [{ item_id: id.basin, qty: 1 }, { item_id: id.tap, qty: 2 }] }));
  const k = ok(await S.call('GET', '/api/kits')).find((x: any) => x.id === id.set);
  assert.equal(k.cost, 3200); assert.equal(k.can_make, 7); assert.deepEqual(k.short, ['Pillar Tap']);
});

test('kits: selling moves components, returns bring them back, stock cannot go below nil, kits are not bought', async () => {
  const inv = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-11-10', party_id: id.cus, lines: [{ item_id: id.set, qty: 3, rate: 5000 }] }));
  assert.equal(await stock(id.basin), 7); assert.equal(await stock(id.tap), 9); assert.equal(await stock(id.set), 0);
  assert.match((await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-11-11', party_id: id.cus, lines: [{ item_id: id.set, qty: 5, rate: 5000 }] })).body.error, /stock|Stock/);
  ok(await S.call('POST', '/api/returns', { against_id: inv.id, date: '2026-11-12', reason: 'Wrong colour', lines: [{ line_no: 1, qty: 1 }] }));
  assert.equal(await stock(id.basin), 8); assert.equal(await stock(id.tap), 11);
  assert.match((await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-11-12', ref_no: 'K-1', party_id: id.sup, lines: [{ item_id: id.set, qty: 1, rate: 3000 }] })).body.error, /is a kit/);
  assert.equal((await S.call('DELETE', `/api/kits/${id.set}`)).status, 409);
  // below-cost check uses the kit's cost (3,200)
  const pv = ok(await S.call('POST', '/api/invoices/preview', { kind: 'sales', date: '2026-11-13', party_id: id.cus, lines: [{ item_id: id.set, qty: 1, rate: 3000 }] }));
  assert.equal(pv.margin[0].level, 'below_cost');
});
