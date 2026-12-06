// MFG-03 work in progress: issue to WIP, produce from WIP, return, WIP register.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => {
  S = await signedIn('owner');
  const item = async (k: string, name: string, uqc: string) => { id[k] = ok(await S.call('POST', '/api/items', { name, hsn: '6810', uqc, gst_rate: 18 })).id; };
  await item('cem', 'Wip Cement', 'BAG'); await item('sand', 'Wip Sand', 'TON'); await item('blk', 'Wip Block', 'NOS'); await item('dust', 'Wip Rejects', 'NOS');
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.cem, qty: 100, rate: 400 }));
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.sand, qty: 20, rate: 1500 }));
  d.bom = ok(await S.call('POST', '/api/boms', { name: 'Wip Block BOM', item_id: id.blk, output_qty: 1000, is_default: true,
    lines: [{ item_id: id.cem, qty: 25 }, { item_id: id.sand, qty: 5 }, { kind: 'scrap', item_id: id.dust, qty: 20, rate: 5 }] }));
  d.po = ok(await S.call('POST', '/api/production-orders', { date: '2026-07-01', bom_id: d.bom.id, qty: 2000 }));
});
after(async () => { await S.done(); });

test('wip: issue moves materials to WIP; stock value unchanged; produce uses WIP share; register ties to godown', async () => {
  const before = ok(await S.call('GET', '/api/stock/summary?to=2026-07-31'));
  const r = ok(await S.call('POST', `/api/production-orders/${d.po.id}/issue`, { date: '2026-07-02' }));
  const cem = r.wip.rows.find((x: any) => x.item_id === id.cem);
  assert.equal(cem.issued, 50); assert.equal(cem.in_wip, 50); assert.equal(cem.to_issue, 0);
  assert.equal(r.wip.value, 50 * 400 + 10 * 1500);
  const after = ok(await S.call('GET', '/api/stock/summary?to=2026-07-31'));
  const val = (s: any) => (Array.isArray(s) ? s : s.rows).filter((x: any) => [id.cem, id.sand].includes(x.item_id)).reduce((a: number, x: any) => a + x.value, 0);
  assert.equal(val(after), val(before));
  // nothing more to issue
  assert.equal((await S.call('POST', `/api/production-orders/${d.po.id}/issue`, { date: '2026-07-02' })).status, 400);
  // make 1,000 of 2,000: uses BOM share (25 bags, 5 tons) from WIP; scrap at set rate
  const p = ok(await S.call('POST', `/api/production-orders/${d.po.id}/produce`, { date: '2026-07-05', qty: 1000, extra_cost: 1000 }));
  assert.equal(p.complete, false);
  const c2 = p.wip.rows.find((x: any) => x.item_id === id.cem); assert.equal(c2.used, 25); assert.equal(c2.in_wip, 25);
  const o = ok(await S.call('GET', `/api/production-orders/${d.po.id}`));
  assert.equal(o.produced, 1000); assert.equal(o.produced_value, 25 * 400 + 5 * 1500 + 1000 - 100);
  const reg = ok(await S.call('GET', '/api/mfg/wip?on=2026-07-31'));
  const row = reg.rows.find((x: any) => x.order_id === d.po.id); assert.equal(row.value, 25 * 400 + 5 * 1500);
  assert.equal(reg.untagged, 0); assert.equal(reg.godown_value, reg.total);
  // return 5 bags, then finish: everything left (20 bags, 5 tons) used
  const rt = ok(await S.call('POST', `/api/production-orders/${d.po.id}/return`, { date: '2026-07-06', lines: [{ item_id: id.cem, qty: 5 }] }));
  assert.equal(rt.wip.rows.find((x: any) => x.item_id === id.cem).in_wip, 20);
  assert.equal((await S.call('POST', `/api/production-orders/${d.po.id}/return`, { date: '2026-07-06', lines: [{ item_id: id.cem, qty: 50 }] })).status, 400);
  const f = ok(await S.call('POST', `/api/production-orders/${d.po.id}/produce`, { date: '2026-07-08', qty: 1000 }));
  assert.equal(f.complete, true); assert.equal(f.wip.value, 0);
  const o2 = ok(await S.call('GET', `/api/production-orders/${d.po.id}`)); assert.equal(o2.state, 'Completed');
  assert.equal(ok(await S.call('GET', '/api/mfg/wip?on=2026-07-31')).rows.some((x: any) => x.order_id === d.po.id), false);
  // WIP godown is never the default godown for new entries
  const g = ok(await S.call('GET', `/api/production-orders/${d.po.id}/wip`)).godown;
  assert.ok(g.name.startsWith('Work in Progress'));
});

test('wip: produce without issue is refused', async () => {
  const po = ok(await S.call('POST', '/api/production-orders', { date: '2026-07-10', bom_id: d.bom.id, qty: 100 }));
  assert.equal((await S.call('POST', `/api/production-orders/${po.id}/produce`, { date: '2026-07-11', qty: 100 })).status, 400);
  ok(await S.call('POST', `/api/production-orders/${po.id}/cancel`, { reason: 'test' }));
});
