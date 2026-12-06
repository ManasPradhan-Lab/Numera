// Items: HSN/SAC checks, GST rate history (GST 2.0 rates), units and conversions, groups and godowns.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
before(async () => { S = await signedIn('accountant'); });
after(async () => { await S.done(); });

test('inv.items: HSN and SAC are checked; units convert; names are unique', async () => {
  const g = (await S.call('POST', '/api/item-groups', { name: 'Tiles' })).body;
  const bad = await S.call('POST', '/api/items', { name: 'Vitrified Tile 600x600', hsn: '69A7', uqc: 'BOX', gst_rate: 18 });
  assert.equal(bad.status, 400); assert.match(bad.body.error, /HSN/);
  assert.equal((await S.call('POST', '/api/items', { name: 'Fitting labour', is_service: true, hsn: '6907' })).status, 400);
  const it = await S.call('POST', '/api/items', { name: 'Vitrified Tile 600x600', group_id: g.id, hsn: '69072100', uqc: 'NOS', sale_rate: 95, gst_rate: 18, units: [{ uqc: 'BOX', factor: 4 }] });
  assert.equal(it.status, 200, JSON.stringify(it.body));
  const full = (await S.call('GET', '/api/items/' + it.body.id)).body;
  assert.deepEqual(full.units.map((u: any) => [u.uqc, u.factor]), [['NOS', 1], ['BOX', 4]]);
  assert.equal((await S.call('POST', '/api/items', { name: 'vitrified tile 600x600', hsn: '6907' })).status, 409);
  assert.equal((await S.call('POST', '/api/items', { name: 'Tile fixing service', is_service: true, hsn: '995469', gst_rate: 18 })).status, 200);
});

test('inv.gstrate: rates keep their history; 12% is refused after GST 2.0 (22-09-2025)', async () => {
  const it = (await S.call('POST', '/api/items', { name: 'Cement OPC 53', hsn: '2523', uqc: 'BAG', gst_rate: 28, gst_from: '2017-07-01' })).body;
  assert.equal((await S.call('PUT', '/api/items/' + it.id, { name: 'Cement OPC 53', hsn: '2523', uqc: 'BAG', gst_rate: 12, gst_from: '2025-09-22' })).status, 400);
  const r = await S.call('PUT', '/api/items/' + it.id, { name: 'Cement OPC 53', hsn: '2523', uqc: 'BAG', gst_rate: 18, gst_from: '2025-09-22' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await S.call('GET', `/api/items-rate/${it.id}?date=2025-09-21`)).body.gst, 28);
  assert.equal((await S.call('GET', `/api/items-rate/${it.id}?date=2026-01-10`)).body.gst, 18);
  const godown = await S.call('POST', '/api/godowns', { name: 'Main Godown' });
  assert.equal(godown.status, 200);
  assert.equal((await S.call('POST', '/api/godowns', { name: 'Rack A', parent_id: godown.body.id })).status, 200);
  const gs = (await S.call('GET', '/api/godowns')).body; assert.equal(gs.find((x: any) => x.name === 'Rack A').parent, 'Main Godown'); assert.ok(gs.some((x: any) => x.name === 'Main Location'));   // every company starts with one
});
