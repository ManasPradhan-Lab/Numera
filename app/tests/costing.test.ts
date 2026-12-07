// CST-01..03 Costing and MIS: standard cost from the BOM, variances on production, profitability with allocations, board MIS pack.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { productionVariance, allocate } from '../server/src/routes/costing.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  const item = async (k: string, name: string, uqc: string) => { id[k] = ok(await S.call('POST', '/api/items', { name, hsn: '6810', uqc, gst_rate: 18 })).id; };
  await item('cem', 'Cement OPC 53', 'BAG'); await item('sand', 'River Sand', 'TON'); await item('blk', 'Solid Block 6 inch', 'NOS');
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.cem, qty: 100, rate: 380 }));
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.sand, qty: 20, rate: 1500 }));
  ok(await S.call('POST', '/api/boms', { name: 'Block 6in', item_id: id.blk, output_qty: 1000, is_default: true, lines: [{ item_id: id.cem, qty: 25, wastage_pct: 4 }, { item_id: id.sand, qty: 5 }] }));
  id.a = ok(await S.call('POST', '/api/ledgers', { name: 'Builder A', group_id: await S.group('sd'), state_code: '27' })).id;
  id.b = ok(await S.call('POST', '/api/ledgers', { name: 'Builder B', group_id: await S.group('sd'), state_code: '27' })).id;
  id.rent = ok(await S.call('POST', '/api/ledgers', { name: 'Office Rent', group_id: await S.group('ie') })).id;
});
after(async () => { await S.done(); });

test('cost.calc: variance split into price, usage and conversion; allocation keeps the total', () => {
  const v = productionVariance([{ lines: [{ item_id: 'c', qty: 0.026, rate: 380 }, { item_id: 's', qty: 0.005, rate: 1500 }], labour: 2, overhead: 1 }], [1000],
    [{ item_id: 'c', qty: 27, value: 27 * 400 }, { item_id: 's', qty: 5, value: 7500 }, { item_id: 'x', qty: 1, value: 50 }], 3500);
  const c = v.lines.find(l => l.item_id === 'c')!; assert.equal(c.price, -540); assert.equal(c.usage, -380);
  assert.equal(v.lines.find(l => l.item_id === 'x')!.usage, -50); assert.equal(v.conversion, -500);
  assert.equal(v.total, v.price + v.usage + v.conversion); assert.equal(v.total, r2(20380 - (10800 + 7500 + 50 + 3500)));
  assert.deepEqual(allocate(100, [1, 1, 1]), [33.34, 33.33, 33.33]); assert.deepEqual(allocate(0, [1, 2]), [0, 0]);
});

test('cost.standard: from the BOM with wastage, at stock value; labour and overhead added', async () => {
  assert.equal((await S.call('POST', '/api/costing/standards', { item_id: id.sand, labour: 1 })).status, 400);   // no BOM
  const p = ok(await S.call('POST', '/api/costing/standards/preview', { item_id: id.blk, from_date: '2026-04-01' }));
  assert.deepEqual(p.lines.map((l: any) => [l.qty, l.rate]), [[0.026, 380], [0.005, 1500]]);
  const s = ok(await S.call('POST', '/api/costing/standards', { item_id: id.blk, from_date: '2026-04-01', labour: 2, overhead: 1 }));
  assert.equal(s.material, 17.38); assert.equal(s.total, 20.38);
  const l = ok(await S.call('GET', '/api/costing/standards?on=2026-05-01')); assert.equal(l.current.length, 1); assert.equal(l.without.length, 0);
});

test('cost.variance: production against standard: extra cement and higher conversion cost are adverse', async () => {
  ok(await S.call('POST', '/api/stock/journals', { date: '2026-05-12', consume: [{ item_id: id.cem, qty: 27 }, { item_id: id.sand, qty: 5 }], produce: [{ item_id: id.blk, qty: 1000 }], extra_cost: 3500 }));
  const v = ok(await S.call('GET', '/api/costing/variance?from=2026-05-01&to=2026-05-31'));
  assert.equal(v.rows.length, 1); const r = v.rows[0];
  assert.equal(r.total_std, 20380); assert.equal(r.total_actual, 21260); assert.equal(r.usage, -380); assert.equal(r.price, 0); assert.equal(r.conversion, -500); assert.equal(r.total, -880);
  assert.equal(v.products[0].unit_actual, 21.26); assert.equal(v.totals.total, -880);
});

test('cost.profit: by customer and plant, cost of goods at stock value, overheads spread by revenue', async () => {
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-20', party_id: id.a, lines: [{ item_id: id.blk, qty: 500, rate: 30 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-21', party_id: id.b, lines: [{ item_id: id.blk, qty: 200, rate: 30 }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-05-25', narration: 'Rent', lines: [{ ledger_id: id.rent, dr: 2100 }, { ledger_id: await S.ledger('cash'), cr: 2100 }] }));
  const p = ok(await S.call('GET', '/api/costing/profitability?by=customer&from=2026-05-01&to=2026-05-31'));
  const a = p.rows.find((r: any) => r.name === 'Builder A');
  assert.equal(a.revenue, 15000); assert.equal(a.cost, 10630); assert.equal(a.gross, 4370); assert.equal(a.indirect, 1500); assert.equal(a.net, 2870);
  assert.equal(p.totals.indirect, 2100); assert.equal(p.totals.revenue, 21000);
  const n = ok(await S.call('GET', '/api/costing/profitability?by=product&allocate=none&from=2026-05-01&to=2026-05-31'));
  assert.equal(n.rows[0].indirect, 0); assert.equal(n.rows[0].net, n.rows[0].gross);
  assert.equal(ok(await S.call('GET', '/api/costing/profitability?by=plant&from=2026-05-01&to=2026-05-31')).rows[0].name, 'Head office');
});

test('cost.mis: monthly pack from the books, saved with commentary, final packs are frozen', async () => {
  const m = ok(await S.call('GET', '/api/costing/mis/2026-05'));
  assert.equal(m.saved, false); assert.equal(m.figures.month_pl.revenue, 21000); assert.equal(m.figures.top_customers[0].name, 'Builder A');
  assert.equal((await S.call('POST', '/api/costing/mis/2026-13', {})).status, 400);
  ok(await S.call('POST', '/api/costing/mis/2026-05', {}));
  assert.equal((await S.call('POST', '/api/costing/mis/2026-05/final', {})).status, 400);   // no commentary
  ok(await S.call('POST', '/api/costing/mis/2026-05', { commentary: 'First month of block production; margins at 29%.' }));
  ok(await S.call('POST', '/api/costing/mis/2026-05/final', {}));
  assert.equal((await S.call('POST', '/api/costing/mis/2026-05', { commentary: 'x' })).status, 409);
  const g = ok(await S.call('GET', '/api/costing/mis/2026-05')); assert.equal(g.status, 'final'); assert.equal(g.saved, true);
  assert.equal(ok(await S.call('GET', '/api/costing/mis')).length, 1);
});

test('cost.roles: viewer reads, cannot write', async () => {
  const V = await signedIn('viewer');
  try { ok(await V.call('GET', '/api/costing/standards')); assert.equal((await V.call('POST', '/api/costing/mis/2026-05', {})).status, 403); }
  finally { await V.done(); }
});
const r2 = (n: number) => Math.round(n * 100) / 100;
