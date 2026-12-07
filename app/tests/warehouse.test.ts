// WMS-01..02 Warehouse: bins, put-away, FIFO pick lists for orders and invoices, scanning into packages, dispatch confirmation.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { suggestBins, binCodes } from '../server/src/routes/warehouse.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const put = (lines: any[]) => S.call('POST', '/api/warehouse/putaway', { godown_id: id.g, lines });
before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Metro Retail', group_id: await S.group('sd'), state_code: '27' })).id;
  id.fan = ok(await S.call('POST', '/api/items', { name: 'Ceiling Fan 1200mm', code: 'FAN12', hsn: '8414', uqc: 'NOS', gst_rate: 18 })).id;
  id.led = ok(await S.call('POST', '/api/items', { name: 'LED Bulb 9W', code: 'LED9', hsn: '8539', uqc: 'NOS', gst_rate: 12 })).id;
  await S.db.query(`insert into item_unit (item_id, uqc, factor, barcode) values ($1,'BOX',10,'8901234567890')`, [id.led]);
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.fan, qty: 50, rate: 1500 }));
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.led, qty: 200, rate: 60 }));
  id.g = (await S.db.query(`select id from godown where company_id = $1 order by parent_id nulls first, name limit 1`, [S.company])).rows[0].id;
});
after(async () => { await S.done(); });

test('wms.rules: FIFO bin suggestion and bin codes', () => {
  const s = suggestBins([{ bin_id: 'b', bin: 'A-02', qty: 30, since: '2026-11-02' }, { bin_id: 'a', bin: 'A-01', qty: 10, since: '2026-11-01' }, { bin_id: 'c', bin: 'A-03', qty: 0, since: '2026-10-01' }], 25);
  assert.deepEqual(s.from, [{ bin_id: 'a', bin: 'A-01', qty: 10 }, { bin_id: 'b', bin: 'A-02', qty: 15 }]); assert.equal(s.short, 0);
  assert.equal(suggestBins([{ bin_id: 'a', bin: 'A-01', qty: 4, since: '' }], 6).short, 2);
  assert.deepEqual(binCodes(['a'], 2, 2), ['A-01-1', 'A-01-2', 'A-02-1', 'A-02-2']);
});

test('wms.putaway: bins made in bulk; only what is in the godown and not binned; capacity', async () => {
  assert.equal(ok(await S.call('POST', '/api/warehouse/bins', { godown_id: id.g, aisles: 'A', racks: 2, levels: 2, capacity: 40 })).made, 4);
  assert.equal((await S.call('POST', '/api/warehouse/bins', { godown_id: id.g, code: 'a-01-1' })).status, 409);
  ok(await S.call('POST', '/api/warehouse/bins', { godown_id: id.g, code: 'FLOOR-1', kind: 'floor' }));
  const b = ok(await S.call('GET', '/api/warehouse/bins?godown_id=' + id.g)).bins; for (const x of b) id[x.code] = x.id;
  let p = ok(await S.call('GET', '/api/warehouse/putaway?godown_id=' + id.g)).items; assert.equal(p.find((x: any) => x.item_id === id.fan).to_put, 50);
  assert.equal((await put([{ item_id: id.fan, bin_id: id['A-01-1'], qty: 45 }])).status, 400);   // over capacity 40
  ok(await put([{ item_id: id.fan, bin_id: id['A-01-1'], qty: 20 }, { item_id: id.fan, bin_id: id['A-01-2'], qty: 20 }]));
  await S.db.query(`update bin_move set at = at - interval '1 day' where bin_id = $1`, [id['A-01-2']]);   // older stock in A-01-2
  ok(await put([{ item_id: id.fan, bin_id: id['A-02-1'], qty: 10 }, { item_id: id.led, bin_id: id['FLOOR-1'], qty: 200 }]));
  assert.equal((await put([{ item_id: id.fan, bin_id: id['A-02-2'], qty: 1 }])).status, 400);   // nothing left to put away
  assert.equal((await S.call('POST', '/api/warehouse/move', { item_id: id.fan, from_bin: id['A-02-1'], to_bin: id['A-02-2'], qty: 11 })).status, 400);
  ok(await S.call('POST', '/api/warehouse/move', { item_id: id.fan, from_bin: id['A-02-1'], to_bin: id['A-02-2'], qty: 4 }));
  p = ok(await S.call('GET', '/api/warehouse/putaway?godown_id=' + id.g)).items; const f = p.find((x: any) => x.item_id === id.fan);
  assert.equal(f.in_bins, 50); assert.equal(f.to_put, 0); assert.equal(f.bins.length, 4);
  assert.equal((await S.call('PUT', `/api/warehouse/bins/${id['A-02-2']}`, { active: false })).status, 400);
});

test('wms.pick: sales order picked FIFO; billed later from the order; bins and stock stay in step', async () => {
  const so = ok(await S.call('POST', '/api/orders', { kind: 'sales_order', date: '2026-11-20', party_id: id.cus, lines: [{ item_id: id.fan, qty: 25, rate: 2200 }, { item_id: id.led, qty: 30, rate: 90 }] })); d.so = so;
  const pl = ok(await S.call('POST', '/api/warehouse/pick-lists', { trade_doc_id: so.id, picker: 'Raju' })); assert.equal(pl.number, 'PL/0001'); d.pl = pl;
  const fan = pl.lines.find((l: any) => l.item_id === id.fan); assert.deepEqual(fan.from.map((x: any) => [x.bin, x.qty]), [['A-01-2', 20], ['A-01-1', 5]]);
  assert.equal((await S.call('POST', '/api/warehouse/pick-lists', { trade_doc_id: so.id })).status, 409);
  assert.equal((await S.call('POST', `/api/warehouse/pick-lists/${pl.id}/scan`, { code: 'FAN12' })).status, 400);   // not picked yet
  const short = await S.call('POST', `/api/warehouse/pick-lists/${pl.id}/pick`, { lines: [{ item_id: id.fan, bins: [{ bin_id: id['A-01-2'], qty: 20 }] }, { item_id: id.led, bins: [{ bin_id: id['FLOOR-1'], qty: 30 }] }] });
  assert.equal(short.status, 400); assert.match(short.body.error, /Short: Ceiling Fan 1200mm 5/);
  ok(await S.call('POST', `/api/warehouse/pick-lists/${pl.id}/pick`, {}));   // as suggested
  let f = ok(await S.call('GET', '/api/warehouse/putaway?godown_id=' + id.g)).items.find((x: any) => x.item_id === id.fan); assert.equal(f.in_bins, 25); assert.equal(f.picked_not_billed, 25); assert.equal(f.to_put, 0); assert.equal(f.excess, 0);
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-11-21', party_id: id.cus, lines: [{ item_id: id.fan, qty: 25, rate: 2200, from_doc_id: so.id, from_line_no: 1 }, { item_id: id.led, qty: 30, rate: 90, from_doc_id: so.id, from_line_no: 2 }] }));
  f = ok(await S.call('GET', '/api/warehouse/putaway?godown_id=' + id.g)).items.find((x: any) => x.item_id === id.fan); assert.equal(f.stock, 25); assert.equal(f.in_bins, 25); assert.equal(f.to_put, 0); assert.equal(f.excess, 0);
});

test('wms.pack: scan item code, box barcode, refuse extras; close packages; packed; dispatched', async () => {
  const P = (u: string, b?: any) => S.call('POST', `/api/warehouse/pick-lists/${d.pl.id}/${u}`, b ?? {});
  assert.equal((await P('scan', { code: 'NOPE' })).status, 404);
  assert.equal(ok(await P('scan', { code: 'fan12', qty: 10 })).added, 10);
  assert.equal(ok(await P('scan', { code: '8901234567890' })).added, 10);   // a box of 10 bulbs
  ok(await P('close-package', { weight_kg: 62.5, dims: '60x60x40 cm' }));
  ok(await P('scan', { code: 'FAN12', qty: 15 }));
  assert.equal((await P('scan', { code: 'FAN12' })).status, 400);   // all 25 fans packed
  assert.equal((await P('packed')).status, 400);   // 20 bulbs left
  ok(await P('scan', { code: '8901234567890', qty: 2 }));
  assert.equal((await P('packed')).status, 400);   // package 2 still open
  ok(await P('close-package', {}));
  assert.equal(ok(await P('packed')).packages, 2);
  assert.equal((await P('dispatch')).status, 400);   // no vehicle or LR
  assert.equal(ok(await P('dispatch', { ref: 'MH12AB1234 LR 5512' })).ref, 'MH12AB1234 LR 5512');
  const g = ok(await S.call('GET', '/api/warehouse/pick-lists/' + d.pl.id)); assert.equal(g.status, 'dispatched'); assert.equal(g.packages[1].lines.find((l: any) => l.item_id === id.led).qty, 20);
});

test('wms.invoice: pick list from an invoice already billed; cancel returns goods to bins; excess cleared', async () => {
  const inv = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-11-25', party_id: id.cus, lines: [{ item_id: id.fan, qty: 5, rate: 2200 }] }));
  let f = ok(await S.call('GET', '/api/warehouse/putaway?godown_id=' + id.g)).items.find((x: any) => x.item_id === id.fan); assert.equal(f.excess, 5);   // billed, not yet on a pick list
  const pl = ok(await S.call('POST', '/api/warehouse/pick-lists', { voucher_id: inv.id }));
  f = ok(await S.call('GET', '/api/warehouse/putaway?godown_id=' + id.g)).items.find((x: any) => x.item_id === id.fan); assert.equal(f.excess, 0); assert.equal(f.awaiting_pick, 5);
  ok(await S.call('POST', `/api/warehouse/pick-lists/${pl.id}/pick`, {}));
  ok(await S.call('POST', `/api/warehouse/pick-lists/${pl.id}/cancel`, { reason: 'Customer will collect later' }));
  f = ok(await S.call('GET', '/api/warehouse/putaway?godown_id=' + id.g)).items.find((x: any) => x.item_id === id.fan); assert.equal(f.excess, 5);
  const bin = f.bins[0];
  assert.equal((await S.call('POST', '/api/warehouse/adjust', { item_id: id.fan, bin_id: bin.bin_id, qty: 6 })).status, 400);
  ok(await S.call('POST', '/api/warehouse/adjust', { item_id: id.fan, bin_id: bin.bin_id, qty: 5, note: 'Collected at counter' }));
  f = ok(await S.call('GET', '/api/warehouse/putaway?godown_id=' + id.g)).items.find((x: any) => x.item_id === id.fan); assert.equal(f.excess, 0); assert.equal(f.in_bins, 20);
  const s = ok(await S.call('GET', '/api/warehouse/summary?godown_id=' + id.g)); assert.equal(s.bins, 5); assert.equal(s.open, 0);
});

test('wms.cancel (UX-42): a bill on a live pick list cannot be cancelled; once dispatched it needs a return', async () => {
  const inv = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-11-26', party_id: id.cus, lines: [{ item_id: id.fan, qty: 1, rate: 2200 }] }));
  const pl = ok(await S.call('POST', '/api/warehouse/pick-lists', { voucher_id: inv.id }));
  await S.db.query(`update pick_list set status = 'picked' where id = $1`, [pl.id]);
  let r = await S.call('POST', `/api/vouchers/${inv.id}/cancel`, { reason: 'wrong' }); assert.equal(r.status, 409); assert.match(r.body.error, /cancel the pick list/);
  await S.db.query(`update pick_list set status = 'dispatched' where id = $1`, [pl.id]);
  r = await S.call('POST', `/api/vouchers/${inv.id}/cancel`, { reason: 'wrong' }); assert.equal(r.status, 409); assert.match(r.body.error, /sales return/);
  await S.db.query(`update pick_list set status = 'cancelled' where id = $1`, [pl.id]);
  ok(await S.call('POST', `/api/vouchers/${inv.id}/cancel`, { reason: 'wrong' }));
});
