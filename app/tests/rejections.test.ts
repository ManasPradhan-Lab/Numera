// Rejections: goods a customer sends back from a delivery challan, and goods sent back to a supplier from a GRN, before invoicing.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const stock = async (name: string, to = '2026-06-30') => { const s = (await S.call('GET', '/api/stock/summary?to=' + to)).body; const x = s.rows.find((r: any) => r.name === name); return [x.qty, x.value]; };

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('cus', 'Patil Constructions', 'sd', { gstin: '27AAACP1234Q1Z5', is_bill_wise: true });
  await mk('sup', 'Mehta Cement Agency', 'sc', { gstin: '27AAFFM5678L1Z9', is_bill_wise: true });
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile 600x600', hsn: '69072100', uqc: 'BOX', gst_rate: 18 })).id;
  id.cem = ok(await S.call('POST', '/api/items', { name: 'Cement OPC 53', hsn: '2523', uqc: 'BAG', gst_rate: 18 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.tile, qty: 100, rate: 600 }));
});
after(async () => { await S.done(); });

test('inv.rejections: customer rejects part of a challan; stock comes back, only the rest can be invoiced, books untouched', async () => {
  d.dc = ok(await S.call('POST', '/api/orders', { kind: 'delivery_challan', date: '2026-05-06', party_id: id.cus, lines: [{ item_id: id.tile, qty: 60, rate: 780 }] }));
  assert.deepEqual(await stock('Vitrified Tile 600x600'), [40, 24000]);
  // A rejection needs a challan line and a reason.
  const loose = await S.call('POST', '/api/orders', { kind: 'rejection_in', date: '2026-05-07', party_id: id.cus, narration: 'Broken', lines: [{ item_id: id.tile, qty: 5, rate: 780 }] });
  assert.equal(loose.status, 400); assert.match(loose.body.error, /pick it from a delivery challan/);
  const why = await S.call('POST', '/api/orders', { kind: 'rejection_in', date: '2026-05-07', party_id: id.cus, lines: [{ item_id: id.tile, qty: 5, from_doc_id: d.dc.id, from_line_no: 1 }] });
  assert.equal(why.status, 400); assert.match(why.body.error, /reason/);
  const over = await S.call('POST', '/api/orders', { kind: 'rejection_in', date: '2026-05-07', party_id: id.cus, narration: 'Broken', lines: [{ item_id: id.tile, qty: 61, from_doc_id: d.dc.id, from_line_no: 1 }] });
  assert.equal(over.status, 400); assert.match(over.body.error, /only 60 BOX/);
  d.rin = ok(await S.call('POST', '/api/orders', { kind: 'rejection_in', date: '2026-05-07', party_id: id.cus, narration: '6 boxes broken in transit', lines: [{ item_id: id.tile, qty: 6, from_doc_id: d.dc.id, from_line_no: 1 }] }));
  assert.match(d.rin.number, /^RIN\/26-27\/0001$/);
  assert.deepEqual(await stock('Vitrified Tile 600x600'), [46, 27600]); // back in at the average rate
  const dc = ok(await S.call('GET', '/api/orders/' + d.dc.id));
  assert.equal(dc.lines[0].left, 54); assert.equal(dc.state, 'Part done');
  assert.equal(ok(await S.call('GET', '/api/orders/' + d.rin.id)).state, 'Posted');
  // Only the 54 kept can be invoiced.
  const inv = await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-08', party_id: id.cus, lines: [{ item_id: id.tile, qty: 60, rate: 780, from_doc_id: d.dc.id, from_line_no: 1 }] });
  assert.equal(inv.status, 400); assert.match(inv.body.error, /only 54 BOX/);
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-08', party_id: id.cus, lines: [{ item_id: id.tile, qty: 54, rate: 780, from_doc_id: d.dc.id, from_line_no: 1 }] }));
  assert.equal(ok(await S.call('GET', '/api/orders/' + d.dc.id)).state, 'Completed');
  // The challan cannot be cancelled while the rejection stands.
  assert.equal((await S.call('POST', `/api/orders/${d.dc.id}/cancel`, { reason: 'x' })).status, 409);
});

test('inv.rejections: goods sent back to the supplier from a GRN leave at the GRN rate; the bill takes only what was kept; cancel restores', async () => {
  d.grn = ok(await S.call('POST', '/api/orders', { kind: 'goods_receipt', date: '2026-05-12', party_id: id.sup, ref_no: 'DC-771', lines: [{ item_id: id.cem, qty: 100, rate: 400 }] }));
  assert.deepEqual(await stock('Cement OPC 53'), [100, 40000]);
  d.rout = ok(await S.call('POST', '/api/orders', { kind: 'rejection_out', date: '2026-05-13', party_id: id.sup, narration: 'Lumpy cement, 10 bags', lines: [{ item_id: id.cem, qty: 10, from_doc_id: d.grn.id, from_line_no: 1 }] }));
  assert.match(d.rout.number, /^ROUT\/26-27\/0001$/);
  assert.deepEqual(await stock('Cement OPC 53'), [90, 36000]);
  const pend = ok(await S.call('GET', `/api/orders/pending?for=purchase&party_id=${id.sup}`));
  assert.equal(pend.find((x: any) => x.doc_id === d.grn.id).left, 90);
  // Bill the 90 kept at a different rate: stock is revalued to the bill.
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-05-14', party_id: id.sup, ref_no: 'MCA/55', lines: [{ item_id: id.cem, qty: 90, rate: 410, from_doc_id: d.grn.id, from_line_no: 1 }] }));
  assert.deepEqual(await stock('Cement OPC 53'), [90, 36900]);
  const tb = ok(await S.call('GET', '/api/reports/trial-balance?from=2026-04-01&to=2026-05-31'));
  assert.equal(tb.ledgers.find((l: any) => l.ledger === 'Mehta Cement Agency').closing, -43542); // 90 bags only: 36,900 + 18% GST
  // Cannot reject more than was received; a cancelled rejection gives the stock and the pending quantity back.
  d.grn2 = ok(await S.call('POST', '/api/orders', { kind: 'goods_receipt', date: '2026-05-20', party_id: id.sup, lines: [{ item_id: id.cem, qty: 20, rate: 400 }] }));
  const r2 = ok(await S.call('POST', '/api/orders', { kind: 'rejection_out', date: '2026-05-21', party_id: id.sup, narration: 'Wet bags', lines: [{ item_id: id.cem, qty: 20, from_doc_id: d.grn2.id, from_line_no: 1 }] }));
  assert.equal((await S.call('POST', '/api/orders', { kind: 'rejection_out', date: '2026-05-21', party_id: id.sup, narration: 'Again', lines: [{ item_id: id.cem, qty: 1, from_doc_id: d.grn2.id, from_line_no: 1 }] })).status, 400);
  assert.deepEqual(await stock('Cement OPC 53'), [90, 36900]);
  ok(await S.call('POST', `/api/orders/${r2.id}/cancel`, { reason: 'Supplier agreed to take the price cut instead' }));
  assert.deepEqual(await stock('Cement OPC 53'), [110, 44900]);
  assert.equal(ok(await S.call('GET', '/api/orders/' + d.grn2.id)).lines[0].left, 20);
});
