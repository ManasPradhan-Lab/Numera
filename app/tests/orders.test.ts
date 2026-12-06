// Quotations, sales orders, delivery challans, purchase orders with approval, goods receipt notes, and invoices made from them.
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
  await mk('cus', 'Patil Constructions', 'sd', { gstin: '27AAACP1234Q1Z5', is_bill_wise: true, credit_days: 30 });
  await mk('lim', 'Kale Interiors', 'sd', { gstin: '27AAACK1234Q1Z1', is_bill_wise: true, credit_limit: 60000 });
  await mk('sup', 'Mehta Cement Agency', 'sc', { gstin: '27AAFFM5678L1Z9', is_bill_wise: true });
  await mk('cap', 'Owner Capital', 'cap', { opening: 60000, opening_dc: 'Cr' });
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile 600x600', hsn: '69072100', uqc: 'BOX', gst_rate: 18 })).id;
  id.cem = ok(await S.call('POST', '/api/items', { name: 'Cement OPC 53', hsn: '2523', uqc: 'BAG', gst_rate: 18, gst_from: '2025-09-22' })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.tile, qty: 100, rate: 600 }));
});
after(async () => { await S.done(); });

test('ord.sales: quotation becomes a sales order, goods go on a challan, the challan and the rest of the order are invoiced', async () => {
  d.qt = ok(await S.call('POST', '/api/orders', { kind: 'quotation', date: '2026-05-02', due_date: '2026-05-16', party_id: id.cus, lines: [{ item_id: id.tile, qty: 100, rate: 780 }] }));
  assert.match(d.qt.number, /^QT\/26-27\/0001$/);
  const fromQt = ok(await S.call('GET', `/api/orders/pending?for=sales_order&party_id=${id.cus}`));
  assert.equal(fromQt.length, 1); assert.equal(fromQt[0].left, 100);
  d.so = ok(await S.call('POST', '/api/orders', { kind: 'sales_order', date: '2026-05-04', party_id: id.cus, ref_no: 'PC/PO/88',
    lines: [{ item_id: id.tile, qty: 100, from_doc_id: d.qt.id, from_line_no: 1 }] }));
  assert.equal(d.so.total, 92040); // 100 x 780 = 78,000 + 18% GST, rate carried from the quotation
  assert.equal(ok(await S.call('GET', '/api/orders/' + d.qt.id)).state, 'Completed');

  d.dc = ok(await S.call('POST', '/api/orders', { kind: 'delivery_challan', date: '2026-05-06', party_id: id.cus, lines: [{ item_id: id.tile, qty: 60, from_doc_id: d.so.id, from_line_no: 1 }] }));
  assert.deepEqual(await stock('Vitrified Tile 600x600'), [40, 24000]);
  const so = ok(await S.call('GET', '/api/orders/' + d.so.id));
  assert.equal(so.state, 'Part done'); assert.equal(so.lines[0].left, 40);
  // More than is left on the order is refused.
  const over = await S.call('POST', '/api/orders', { kind: 'delivery_challan', date: '2026-05-07', party_id: id.cus, lines: [{ item_id: id.tile, qty: 41, from_doc_id: d.so.id, from_line_no: 1 }] });
  assert.equal(over.status, 400); assert.match(over.body.error, /only 40 BOX/);

  // Invoice the challan: books are posted, stock does not move a second time.
  d.inv1 = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-08', party_id: id.cus, lines: [{ item_id: id.tile, qty: 60, rate: 780, from_doc_id: d.dc.id, from_line_no: 1 }] }));
  assert.equal(d.inv1.total, 55224);
  assert.deepEqual(await stock('Vitrified Tile 600x600'), [40, 24000]);
  assert.equal(ok(await S.call('GET', '/api/orders/' + d.dc.id)).state, 'Completed');
  // The rest of the order is invoiced directly: this one moves stock.
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-09', party_id: id.cus, lines: [{ item_id: id.tile, qty: 40, rate: 780, from_doc_id: d.so.id, from_line_no: 1 }] }));
  assert.deepEqual(await stock('Vitrified Tile 600x600'), [0, 0]);
  const so2 = ok(await S.call('GET', '/api/orders/' + d.so.id));
  assert.equal(so2.state, 'Completed'); assert.deepEqual(so2.made.map((m: any) => m.kind).sort(), ['delivery_challan', 'sales']);
  // Used documents cannot be cancelled; a line from another party's order is refused.
  assert.equal((await S.call('POST', `/api/orders/${d.so.id}/cancel`, { reason: 'x' })).status, 409);
  const other = await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-09', party_id: id.lim, lines: [{ item_id: id.tile, qty: 1, rate: 780, from_doc_id: d.dc.id, from_line_no: 1 }] });
  assert.equal(other.status, 400); assert.match(other.body.error, /another party/);
  const tb = ok(await S.call('GET', '/api/reports/trial-balance?from=2026-04-01&to=2026-05-31'));
  assert.equal(tb.ledgers.find((l: any) => l.ledger === 'Sales').closing, -78000);
});

test('ord.purchase: a large purchase order waits for approval; goods come in on a GRN at the order rate, then at the bill rate', async () => {
  await S.db.query(`insert into company_setting (company_id, key, value) values ($1, 'pur.po_approval_limit', '50000') on conflict (company_id, key) do update set value = excluded.value`, [S.company]);
  d.po = ok(await S.call('POST', '/api/orders', { kind: 'purchase_order', date: '2026-05-10', party_id: id.sup, lines: [{ item_id: id.cem, qty: 200, rate: 340 }] }));
  assert.equal(d.po.approval, 'pending'); assert.equal(d.po.total, 80240);
  const early = await S.call('POST', '/api/orders', { kind: 'goods_receipt', date: '2026-05-12', party_id: id.sup, ref_no: 'DC-771', lines: [{ item_id: id.cem, qty: 150, from_doc_id: d.po.id, from_line_no: 1 }] });
  assert.equal(early.status, 400); assert.match(early.body.error, /waiting for approval/);
  assert.equal(ok(await S.call('GET', '/api/orders/' + d.po.id)).state, 'Awaiting approval');
  ok(await S.call('POST', `/api/orders/${d.po.id}/approve`));

  d.grn = ok(await S.call('POST', '/api/orders', { kind: 'goods_receipt', date: '2026-05-12', party_id: id.sup, ref_no: 'DC-771', lines: [{ item_id: id.cem, qty: 150, from_doc_id: d.po.id, from_line_no: 1 }] }));
  assert.deepEqual(await stock('Cement OPC 53'), [150, 51000]);
  // The supplier bills at 350 a bag: stock is revalued, not received twice.
  d.bill = ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-05-14', party_id: id.sup, ref_no: 'MS/301', lines: [{ item_id: id.cem, qty: 150, rate: 350, from_doc_id: d.grn.id, from_line_no: 1 }] }));
  assert.deepEqual(await stock('Cement OPC 53'), [150, 52500]);
  assert.equal(ok(await S.call('GET', '/api/orders/' + d.po.id)).lines[0].left, 50);
  // Cancelling the bill puts the GRN back at the order rate.
  ok(await S.call('POST', `/api/vouchers/${d.bill.id}/cancel`, { reason: 'Wrong rate' }));
  assert.deepEqual(await stock('Cement OPC 53'), [150, 51000]);
  // Short-close the rest of the order: it no longer shows as pending.
  ok(await S.call('POST', `/api/orders/${d.po.id}/close`, { reason: 'Supplier out of stock' }));
  const pend = ok(await S.call('GET', `/api/orders/pending?for=goods_receipt&party_id=${id.sup}`));
  assert.equal(pend.length, 0);
});

test('ord.credit: a sale that takes a customer over the credit limit is refused unless the owner allows it; challans count', async () => {
  // Challan of 40 bags at 400 = 18,880 with GST, not yet invoiced.
  const dc = ok(await S.call('POST', '/api/orders', { kind: 'delivery_challan', date: '2026-05-15', party_id: id.lim, lines: [{ item_id: id.cem, qty: 40, rate: 400 }] }));
  assert.equal(dc.total, 18880); assert.deepEqual(await stock('Cement OPC 53'), [110, 37400]);
  const big = { kind: 'sales', date: '2026-05-16', party_id: id.lim, lines: [{ item_id: id.cem, qty: 100, rate: 400 }] }; // 47,200
  const no = await S.call('POST', '/api/invoices', big);
  assert.equal(no.status, 409); assert.match(no.body.error, /would owe ₹66,080 against a credit limit of ₹60,000/);
  const yes = ok(await S.call('POST', '/api/invoices', { ...big, allow_over_limit: true }));
  assert.match(yes.warning, /credit limit/);
  // Invoicing the challan itself does not count it twice.
  const inv = await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-17', party_id: id.lim, lines: [{ item_id: id.cem, qty: 40, rate: 400, from_doc_id: dc.id, from_line_no: 1 }] });
  assert.equal(inv.status, 409); assert.match(inv.body.error, /₹66,080/);
  // A cancelled challan gives the stock back.
  const dc2 = ok(await S.call('POST', '/api/orders', { kind: 'delivery_challan', date: '2026-05-18', party_id: id.cus, lines: [{ item_id: id.cem, qty: 10, rate: 400 }] }));
  assert.deepEqual((await stock('Cement OPC 53'))[0], 0);
  ok(await S.call('POST', `/api/orders/${dc2.id}/cancel`, { reason: 'Customer did not take it' }));
  assert.deepEqual((await stock('Cement OPC 53'))[0], 10);
  const list = ok(await S.call('GET', '/api/orders?kind=delivery_challan'));
  assert.deepEqual(list.map((x: any) => x.state).sort(), ['Cancelled', 'Completed', 'Open']);
});
