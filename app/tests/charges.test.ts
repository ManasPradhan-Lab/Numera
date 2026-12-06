// Freight, packing and other charges on an invoice or bill: taxed with the goods, posted to their own ledger, and on a bill optionally added to stock cost.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const stock = async (d: string) => new Map<string, any>(ok(await S.call('GET', `/api/stock/summary?to=${d}`)).rows.map((r: any) => [r.item_id, r]));

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('sup', 'Kajaria Depot', 'sc', { gstin: '27AAFFK5678L1Z9', state_code: '27', is_bill_wise: true });
  await mk('cus', 'Patil Constructions', 'sd', { gstin: '29AAACP1234Q1Z5', state_code: '29', is_bill_wise: true });
  await mk('frt', 'Freight Inward', 'de'); await mk('pack', 'Packing Charges Collected', 'ii'); await mk('bank', 'HDFC Current', 'bank');
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Floor Tile 600x600', hsn: '6907', uqc: 'BOX', gst_rate: 18 })).id;
  id.grout = ok(await S.call('POST', '/api/items', { name: 'Tile Grout 1 kg', hsn: '3214', uqc: 'NOS', gst_rate: 18 })).id;
});
after(async () => { await S.done(); });

test('bill.charges: freight on a purchase bill is taxed with the goods, posted to its ledger and added to stock cost', async () => {
  const bad = await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-06-02', party_id: id.sup, ref_no: 'KD/801', lines: [{ item_id: id.tile, qty: 100, rate: 500 }],
    charges: [{ ledger_id: id.bank, amount: 2000 }] });
  assert.equal(bad.status, 400); assert.match(bad.body.error, /not an expense ledger/);
  const inc = await S.call('POST', '/api/invoices/preview', { kind: 'purchase', date: '2026-06-02', party_id: id.sup, ref_no: 'KD/801', lines: [{ item_id: id.tile, qty: 1, rate: 500 }], charges: [{ ledger_id: id.pack, amount: 10 }] });
  assert.equal(inc.status, 400);
  const b = ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-06-02', party_id: id.sup, ref_no: 'KD/801',
    lines: [{ item_id: id.tile, qty: 100, rate: 500 }, { item_id: id.grout, qty: 100, rate: 100 }], charges: [{ ledger_id: id.frt, amount: 3000, to_stock: true, by: 'value' }] }));
  assert.equal(b.total, 74340); // 60,000 + 3,000 freight, 18% GST 11,340
  const v = ok(await S.call('GET', `/api/vouchers/${b.id}`));
  const dr = (l: string) => v.lines.filter((x: any) => x.ledger_id === l).reduce((a: number, x: any) => a + Number(x.dr || 0), 0);
  assert.equal(dr(id.frt), 3000);
  const s = await stock('2026-06-30'); assert.equal(s.get(id.tile).value, 52500); assert.equal(s.get(id.grout).value, 10500);
  const inv = ok(await S.call('GET', `/api/invoices/${b.id}`));
  assert.deepEqual(inv.hsnSummary.map((x: any) => [x.hsn, x.taxable]).sort(), [['3214', 10000], ['6907', 53000]]);
});

test('bill.charges: packing on a sale to another state takes IGST at the goods rate; a charge can carry its own rate', async () => {
  const r = ok(await S.call('POST', '/api/invoices/preview', { kind: 'sales', date: '2026-06-05', party_id: id.cus, lines: [{ item_id: id.tile, qty: 10, rate: 700 }],
    charges: [{ ledger_id: id.pack, amount: 300 }, { ledger_id: id.pack, amount: 100, gst_rate: 5 }] }));
  assert.equal(r.doc.intra, false); assert.deepEqual(r.doc.charges.map((x: any) => [x.taxable, x.gst_rate, x.igst]), [[300, 18, 54], [100, 5, 5]]);
  assert.equal(r.doc.totals.taxable, 7400); assert.equal(r.doc.totals.igst, 1319); assert.equal(r.doc.totals.total, 8719);
  assert.equal(r.doc.charges[0].to_stock, false);
});

test('bill.charges: a bill made from a goods receipt puts the freight on the receipt stock', async () => {
  const grn = ok(await S.call('POST', '/api/orders', { kind: 'goods_receipt', date: '2026-06-10', party_id: id.sup, ref_no: 'DC-90', lines: [{ item_id: id.grout, qty: 50, rate: 100 }] }));
  const before = (await stock('2026-06-30')).get(id.grout).value;
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-06-11', party_id: id.sup, ref_no: 'KD/815', lines: [{ item_id: id.grout, qty: 50, rate: 100, from_doc_id: grn.id, from_line_no: 1 }],
    charges: [{ ledger_id: id.frt, amount: 400, to_stock: true }] }));
  assert.equal((await stock('2026-06-30')).get(id.grout).value, before + 400);
});
