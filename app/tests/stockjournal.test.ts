// Stock journal: goods consumed and produced; produced goods carry the cost of what went into them plus extra cost.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const v: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const stock = async (d: string) => new Map<string, any>(ok(await S.call('GET', `/api/stock/summary?to=${d}`)).rows.map((r: any) => [r.item_id, r]));

before(async () => {
  S = await signedIn('owner');
  const item = async (k: string, name: string, uqc: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/items', { name, hsn: '6810', uqc, gst_rate: 18, ...extra })).id; };
  await item('cem', 'Cement OPC 53', 'BAG'); await item('sand', 'River Sand', 'TON');
  await item('blk', 'Solid Block 6 inch', 'NOS', { purchase_rate: 30 }); await item('pav', 'Paver Block 60mm', 'NOS', { purchase_rate: 20 });
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.cem, qty: 100, rate: 380 }));
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.sand, qty: 20, rate: 1500 }));
});
after(async () => { await S.done(); });

test('inv.journal: conversion moves cost from materials to the goods produced, with extra cost added', async () => {
  const before = await stock('2026-05-10');
  v.j1 = ok(await S.call('POST', '/api/stock/journals', { date: '2026-05-10', narration: 'Block making, batch 1', extra_cost: 1200,
    consume: [{ item_id: id.cem, qty: 10 }, { item_id: id.sand, qty: 2 }], produce: [{ item_id: id.blk, qty: 400 }] }));
  assert.equal(v.j1.purpose, 'conversion'); assert.equal(v.j1.consumed, 6800); assert.equal(v.j1.produced, 8000); assert.match(v.j1.number, /^SJ\/26-27\/0001$/);
  const s = await stock('2026-05-10');
  assert.equal(s.get(id.cem).qty, 90); assert.equal(s.get(id.sand).qty, 18);
  assert.equal(s.get(id.blk).qty, 400); assert.equal(s.get(id.blk).value, 8000); assert.equal(s.get(id.blk).rate, 20);
  const tot = (m: Map<string, any>) => [...m.values()].reduce((a, r) => a + r.value, 0);
  assert.equal(Math.round(tot(s) - tot(before)), 1200, 'stock value goes up only by the extra cost');
});

test('inv.journal: two products share the cost by share %, else by quantity × purchase rate; wrong shares are refused', async () => {
  const base = { date: '2026-05-12', narration: 'Mixed run', consume: [{ item_id: id.cem, qty: 20 }] }; // 7,600
  const bad = await S.call('POST', '/api/stock/journals', { ...base, produce: [{ item_id: id.blk, qty: 100, share: 60 }, { item_id: id.pav, qty: 200, share: 30 }] });
  assert.equal(bad.status, 400); assert.match(bad.body.error, /add up to 100%/);
  const a = ok(await S.call('POST', '/api/stock/journals', { ...base, produce: [{ item_id: id.blk, qty: 100, share: 75 }, { item_id: id.pav, qty: 200, share: 25 }] }));
  assert.deepEqual(a.lines.filter((l: any) => l.side === 'produce').map((l: any) => l.value), [5700, 1900]);
  const b = ok(await S.call('POST', '/api/stock/journals', { ...base, produce: [{ item_id: id.blk, qty: 100 }, { item_id: id.pav, qty: 100 }] }));
  assert.deepEqual(b.lines.filter((l: any) => l.side === 'produce').map((l: any) => l.value), [4560, 3040]); // 30:20 by purchase rate
  const same = await S.call('POST', '/api/stock/journals', { ...base, produce: [{ item_id: id.cem, qty: 1 }] });
  assert.equal(same.status, 400); assert.match(same.body.error, /both consumed and produced/);
});

test('inv.journal: consumption alone needs a reason, takes no extra cost and cannot go below nil; cancel restores stock', async () => {
  const noWhy = await S.call('POST', '/api/stock/journals', { date: '2026-05-15', consume: [{ item_id: id.cem, qty: 2 }] });
  assert.equal(noWhy.status, 400); assert.match(noWhy.body.error, /Say why/);
  const extra = await S.call('POST', '/api/stock/journals', { date: '2026-05-15', narration: 'Own use', extra_cost: 100, consume: [{ item_id: id.cem, qty: 2 }] });
  assert.equal(extra.status, 400); assert.match(extra.body.error, /only be added to goods produced/);
  const over = await S.call('POST', '/api/stock/journals', { date: '2026-05-15', narration: 'Own use', consume: [{ item_id: id.sand, qty: 50 }] });
  assert.equal(over.status, 409); assert.match(over.body.error, /below nil|negative|short/i);
  const own = ok(await S.call('POST', '/api/stock/journals', { date: '2026-05-15', narration: 'Office repair (own use)', consume: [{ item_id: id.cem, qty: 2 }] }));
  assert.equal(own.purpose, 'consumption'); assert.equal(own.produced, 0);
  assert.equal((await stock('2026-05-15')).get(id.cem).qty, 48);
  ok(await S.call('POST', `/api/stock/journals/${own.id}/cancel`, { reason: 'Entered twice' }));
  assert.equal((await stock('2026-05-15')).get(id.cem).qty, 50);
  // Produced blocks already used up cannot have their journal cancelled.
  ok(await S.call('POST', '/api/stock/journals', { date: '2026-05-20', narration: 'Blocks used in own boundary wall', consume: [{ item_id: id.blk, qty: 550 }] }));
  const back = await S.call('POST', `/api/stock/journals/${v.j1.id}/cancel`, { reason: 'test' });
  assert.equal(back.status, 409); assert.match(back.body.error, /below nil|negative/i);
});
