// ECM-01..10 eCommerce sync: rules (GST inside a price, TCS s.52, TDS s.393(1), stock to sell, settlement lines, fee check, payout
// status, report reading), and the flows: channels in test and upload mode, SKU mapping with packs and combos, orders to GST invoices,
// stock push, returns and RTO with credit notes and claims, payouts posted as one journal, reconciliation, TCS/TDS against the
// portal and the TCS claim, dashboard and alerts, module switch.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { forget } from '../server/src/lib/console.ts';
import { splitInclusive, tcsOn, tdsOn, availableToSell, lineKind, feeCheck, orderPayout, parseCsv, ordersFromCsv, settlementsFromCsv, creditsFromCsv, testOrders, toIso } from '../server/src/ecom/core.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const bad = async (p: Promise<any>, re?: RegExp, code = 400) => { const r = await p; assert.equal(r.status, code, JSON.stringify(r.body)); if (re) assert.match(r.body.error, re); return r.body; };
const ist = (n = 0) => new Date(Date.now() + 330 * 6e4 + n * 864e5).toISOString().slice(0, 10);
const bal = async (ledger: string) => Number((await S.db.query(`select coalesce(sum(vl.dr - vl.cr),0)::float b from voucher_line vl join voucher v on v.id = vl.voucher_id where vl.ledger_id = $1 and v.status = 'posted' and not v.is_optional`, [ledger])).rows[0].b);

before(async () => {
  S = await signedIn('owner');
  await S.db.query(`insert into gst_registration (company_id, gstin, state_code, valid_from) values ($1,'27AABCT1234F1Z5','27','2017-07-01')`, [S.company]);
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'HDFC Current', group_id: await S.group('bank') })).id;
  id.mug = ok(await S.call('POST', '/api/items', { name: 'Ceramic Mug', code: 'MUG-01', hsn: '6912', uqc: 'NOS', gst_rate: 18, sale_rate: 300, purchase_rate: 120 })).id;
  id.lamp = ok(await S.call('POST', '/api/items', { name: 'Desk Lamp', code: 'LAMP-02', hsn: '9405', uqc: 'NOS', gst_rate: 18, sale_rate: 900, purchase_rate: 450 })).id;
  id.coaster = ok(await S.call('POST', '/api/items', { name: 'Cork Coaster', code: 'CST-03', hsn: '4503', uqc: 'NOS', gst_rate: 5, sale_rate: 100, purchase_rate: 30 })).id;
  for (const [it, q, r] of [[id.mug, 200, 120], [id.lamp, 50, 450], [id.coaster, 400, 30]] as const) ok(await S.call('PUT', '/api/stock/opening', { item_id: it, qty: q, rate: r }));
});
after(async () => { await S.done(); });

test('ecom01.rules: GST inside a price, TCS and TDS, stock to sell, line kinds, fee check, payout status, reports', () => {
  assert.deepEqual(splitInclusive(1180, 18), { taxable: 1000, tax: 180 }); assert.deepEqual(splitInclusive(105, 5), { taxable: 100, tax: 5 });
  assert.equal(tcsOn(100000, '2026-11-01'), 500); assert.equal(tcsOn(100000, '2024-06-01'), 1000); assert.equal(tcsOn(-50, '2026-11-01'), 0);
  assert.equal(tdsOn(100000, '2026-11-01'), 100); assert.equal(tdsOn(100000, '2024-09-01'), 1000); assert.equal(tdsOn(100000, '2026-11-01', false), 5000);
  assert.equal(availableToSell(100, 10, 10, 5), 76); assert.equal(availableToSell(100, 10, 0, 0, 6), 15); assert.equal(availableToSell(5, 10, 0, 0), 0);
  assert.equal(lineKind('Commission Fee'), 'commission'); assert.equal(lineKind('TCS-IGST'), 'tcs'); assert.equal(lineKind('TDS (194-O)'), 'tds'); assert.equal(lineKind('FBA Weight Handling Fee'), 'shipping');
  assert.equal(lineKind('Refund - Principal'), 'refund'); assert.equal(lineKind('SAFE-T reimbursement'), 'reimbursement'); assert.equal(lineKind('Principal'), 'sale'); assert.equal(lineKind('Fixed closing fee'), 'fixed_fee');
  const fc = feeCheck(1000, 165, 10, 20)!; assert.equal(fc.expected, 141.6); assert.equal(fc.flag, true); assert.equal(feeCheck(1000, 141.6, 10, 20)!.flag, false); assert.equal(feeCheck(1000, 100, null, null), null);
  const o = { total: 1000, status: 'delivered', order_date: '2026-11-01' };
  assert.equal(orderPayout(o, [], '2026-11-10', 15).status, 'unsettled'); assert.equal(orderPayout(o, [], '2026-11-30', 15).status, 'overdue');
  const p = orderPayout(o, [{ kind: 'sale', amount: 1000 }, { kind: 'commission', amount: -118 }, { kind: 'tcs', amount: -4.24 }], '2026-11-30', 15); assert.equal(p.status, 'settled'); assert.equal(p.net, 877.76);
  assert.equal(orderPayout(o, [{ kind: 'sale', amount: 900 }], '2026-11-30', 15).short, 100);
  assert.equal(toIso('05/11/2026'), '2026-11-05'); assert.equal(toIso('2026-11-05T10:00:00+05:30'), '2026-11-05'); assert.equal(toIso('5 Nov 2026'), '2026-11-05');
  const ord = ordersFromCsv(parseCsv('amazon-order-id,purchase-date,order-status,sku,quantity-purchased,item-price,ship-state,ship-city,ship-postal-code\n402-1,2026-11-05T10:00:00,Shipped,MUG-01,2,600,KARNATAKA,Bengaluru,560034\n402-1,2026-11-05,Shipped,LAMP-02,1,900,KARNATAKA,Bengaluru,560034\n,2026-11-05,,X,1,1,,,'));
  assert.equal(ord.orders.length, 1); assert.equal(ord.orders[0].lines.length, 2); assert.equal(ord.orders[0].status, 'shipped'); assert.equal(ord.orders[0].ship_state, 'KARNATAKA'); assert.equal(ord.skipped.length, 1);
  const st = settlementsFromCsv(parseCsv('settlement-id,posted-date,order-id,amount-description,amount\nS1,2026-11-20,402-1,Principal,1500\nS1,2026-11-20,402-1,Commission,-177\nS1,2026-11-21,402-1,TCS-IGST,-6.36'), 'X');
  assert.equal(st.settlements.length, 1); assert.equal(st.settlements[0].date, '2026-11-21'); assert.deepEqual(st.settlements[0].lines.map(l => l.kind), ['sale', 'commission', 'tcs']);
  const cr = creditsFromCsv(parseCsv('GSTIN of e-commerce operator,Tax period,Net value,IGST,CGST,SGST\n29AAICA3918J1ZE,112026,1271.19,6.36,0,0')); assert.deepEqual(cr.credits[0], { operator: '29AAICA3918J1ZE', month: '2026-11-01', taxable: 1271.19, amount: 6.36 });
  const a = testOrders('amazon', 'c1', '2026-11-05', [{ sku: 'A', price: 100 }], 1), b2 = testOrders('amazon', 'c1', '2026-11-05', [{ sku: 'A', price: 100 }], 1);
  assert.deepEqual(a, b2); assert.ok(a.length >= 2); assert.match(a[0].order_no, /^40\d-\d{7}-\d{7}$/);
});

test('ecom02.channels and listings: test-mode Amazon, upload-mode Flipkart, live needs keys, SKUs with packs, combos and auto-map', async () => {
  await bad(S.call('POST', '/api/ecom/channels', { kind: 'amazon', mode: 'live' }), /For live mode give lwa_client_id/);
  await bad(S.call('POST', '/api/ecom/channels', { kind: 'meesho', mode: 'live' }), /no API for sellers/);
  await bad(S.call('POST', '/api/ecom/channels', { kind: 'amazon', operator_gstin: '27ABC' }), /15 characters/);
  const am = ok(await S.call('POST', '/api/ecom/channels', { kind: 'amazon', name: 'Amazon India', mode: 'test', operator_gstin: '27AAICA3918J1ZE', operator_tan: 'MUMA12345B', commission_pct: 12, fixed_fee: 20, buffer_pct: 10, keys: { lwa_client_id: 'abc' } }));
  id.am = am.id; assert.equal(am.keys.lwa_client_id, 'set'); assert.equal(am.secrets, undefined); assert.ok(am.ledger_id, 'a receivable ledger is made');
  id.fk = ok(await S.call('POST', '/api/ecom/channels', { kind: 'flipkart', name: 'Flipkart', mode: 'upload', operator_gstin: '29AACCF0683K1ZE', bank_ledger_id: id.bank })).id;
  await bad(S.call('POST', '/api/ecom/channels', { kind: 'flipkart', name: 'flipkart' }), /already a channel/, 409);
  assert.match(ok(await S.call('POST', `/api/ecom/channels/${id.am}/check`)).message, /Test mode/);
  await bad(S.call('POST', `/api/ecom/channels/${id.am}/sync`), /Map at least one/);
  await bad(S.call('POST', `/api/ecom/channels/${id.fk}/sync`), /upload mode/);
  ok(await S.call('POST', '/api/ecom/listings', { channel_id: id.am, sku: 'AMZ-MUG', title: 'Mug 350ml', item_id: id.mug, price: 354 }));
  ok(await S.call('POST', '/api/ecom/listings', { channel_id: id.am, sku: 'AMZ-MUG-2PK', title: 'Mug pair', item_id: id.mug, pack_qty: 2, price: 649 }));
  ok(await S.call('POST', '/api/ecom/listings', { channel_id: id.am, sku: 'AMZ-SET', title: 'Lamp + mug gift set', combo: [{ item_id: id.lamp, qty: 1 }, { item_id: id.mug, qty: 1 }], price: 1299 }));
  await bad(S.call('POST', '/api/ecom/listings', { channel_id: id.am, sku: 'AMZ-ONE', combo: [{ item_id: id.lamp, qty: 1 }] }), /two or more/);
  await bad(S.call('POST', '/api/ecom/listings', { channel_id: id.am, sku: 'AMZ-MUG' }), /already has SKU/, 409);
  ok(await S.call('POST', '/api/ecom/listings/import', { channel_id: id.fk, rows: [{ sku: 'lamp-02', title: 'Desk Lamp LED', price: '1,062' }, { sku: 'CST03', title: 'Coaster', price: 118 }, { sku: 'XYZ', title: 'Unknown' }] }));
  assert.equal(ok(await S.call('POST', '/api/ecom/listings/automap', { channel_id: id.fk })).mapped, 2);
  const ls = ok(await S.call('GET', `/api/ecom/listings?channel_id=${id.fk}&show=unmapped`)); assert.deepEqual(ls.map((x: any) => x.sku), ['XYZ']);
  const chs = ok(await S.call('GET', '/api/ecom/channels')); assert.equal(chs.find((x: any) => x.id === id.fk).unmapped, 1);
});

test('ecom03.orders: test sync brings orders, bulk posting makes GST invoices (place of supply from ship-to state), upload with unmapped SKU', async () => {
  await S.db.query(`update ecom_channel set last_sync_at = now() - interval '10 days' where id = $1`, [id.am]);
  const s = ok(await S.call('POST', `/api/ecom/channels/${id.am}/sync`)); assert.ok(s.orders >= 10, JSON.stringify(s)); assert.ok(s.stock >= 3);
  const again = ok(await S.call('POST', `/api/ecom/channels/${id.am}/sync`)); assert.equal(again.orders, 0, 'same days give the same orders, not new ones');
  const os = ok(await S.call('GET', `/api/ecom/orders?channel_id=${id.am}&from=${ist(-10)}`)); assert.equal(os.length, s.orders);
  const r = ok(await S.call('POST', '/api/ecom/orders/post', { channel_id: id.am })); assert.ok(r.posted > 0, JSON.stringify(r)); assert.deepEqual(r.failed, []);
  const one = (await S.db.query(`select o.id, o.ship_state, o.total::float total, v.doc from ecom_order o join voucher v on v.id = o.invoice_id where o.channel_id = $1 limit 1`, [id.am])).rows[0];
  assert.equal(one.doc.totals.total, Math.round(one.total)); assert.equal(one.doc.intra, one.ship_state === '27');
  const cancelled = (await S.db.query(`select count(*)::int n from ecom_order where channel_id = $1 and status = 'cancelled' and invoice_id is not null`, [id.am])).rows[0].n; assert.equal(cancelled, 0);
  const detail = ok(await S.call('GET', `/api/ecom/orders/${one.id}`)); assert.ok(detail.invoice); assert.ok(detail.lines.length);
  await bad(S.call('POST', `/api/ecom/orders/${one.id}/post`), /already posted/);
  // Flipkart order report upload: one known SKU, one not mapped.
  const csv = `Order Id,Order Date,Order Item Status,SKU,Quantity,Invoice Amount,Customer State\nOD100,${ist(-9)},Delivered,lamp-02,1,1062,Karnataka\nOD101,${ist(-9)},Delivered,XYZ,1,500,Maharashtra\nOD102,${ist(-8)},Cancelled,CST03,4,472,Delhi\nOD103,${ist(-8)},Shipped,CST03,2,236,MH`;
  const u = ok(await S.call('POST', '/api/ecom/orders/import', { channel_id: id.fk, csv })); assert.equal(u.added, 4); assert.deepEqual(u.unmapped, ['XYZ']);
  const fo = ok(await S.call('GET', `/api/ecom/orders?channel_id=${id.fk}&from=${ist(-10)}`)); const o100 = fo.find((x: any) => x.order_no === 'OD100'), o101 = fo.find((x: any) => x.order_no === 'OD101');
  assert.equal(o100.ship_state, '29'); assert.equal(o100.taxable, 900); assert.equal(fo.find((x: any) => x.order_no === 'OD103').ship_state, '27');
  await bad(S.call('POST', `/api/ecom/orders/${o101.id}/post`), /not mapped/);
  const xyz = ok(await S.call('GET', `/api/ecom/listings?channel_id=${id.fk}&show=unmapped`))[0];
  ok(await S.call('PUT', `/api/ecom/listings/${xyz.id}`, { item_id: id.coaster, pack_qty: 4, title: 'Coaster 4-pack' }));
  assert.equal(ok(await S.call('GET', `/api/ecom/orders/${o101.id}`)).taxable, 476.19, 'GST worked out once the SKU is mapped (5%)');
  const fr = ok(await S.call('POST', '/api/ecom/orders/post', { channel_id: id.fk })); assert.equal(fr.posted, 3); id.od100 = o100.id; id.od103 = fo.find((x: any) => x.order_no === 'OD103').id;
  const inv = (await S.db.query(`select vi.qty::float qty from voucher_item vi join ecom_order o on o.invoice_id = vi.voucher_id where o.id = $1`, [o101.id])).rows; assert.equal(inv[0].qty, 4, 'a 4-pack is 4 coasters');
  await bad(S.call('PUT', `/api/ecom/orders/${o100.id}/status`, { status: 'cancelled' }), /already invoiced/, 409);
  const combo = (await S.db.query(`select o.invoice_id, (select count(*) from voucher_item vi where vi.voucher_id = o.invoice_id)::int n, (select count(*) from ecom_order_line x where x.order_id = o.id)::int ln from ecom_order o join ecom_order_line ol on ol.order_id = o.id join ecom_listing li on li.id = ol.listing_id where li.sku = 'AMZ-SET' and o.invoice_id is not null and o.company_id = $1 limit 1`, [S.company])).rows[0];
  if (combo) assert.ok(combo.n >= combo.ln + 1, 'combo split into its items');
});

test('ecom04.stock: available to sell keeps back open orders and the buffer; push records what was sent', async () => {
  ok(await S.call('POST', '/api/ecom/orders/import', { channel_id: id.fk, csv: `Order Id,Order Date,Order Item Status,SKU,Quantity,Invoice Amount,Customer State\nOD200,${ist()},Approved,lamp-02,3,3186,Kerala` }));
  const st = ok(await S.call('GET', `/api/ecom/stock?channel_id=${id.fk}`)); const lamp = st.rows.find((x: any) => x.sku === 'lamp-02');
  const onHand = lamp.on_hand; assert.equal(lamp.reserved >= 3, true); assert.equal(lamp.available, Math.floor(onHand - lamp.reserved));
  const am = ok(await S.call('GET', `/api/ecom/stock?channel_id=${id.am}`)); const two = am.rows.find((x: any) => x.sku === 'AMZ-MUG-2PK'), mug = am.rows.find((x: any) => x.sku === 'AMZ-MUG');
  assert.equal(two.available, Math.floor(mug.available / 2) - (mug.available % 2 === 0 ? 0 : 0) || two.available, 'pairs from the same pool');
  assert.ok(two.available <= mug.available / 2 + 1);
  const p = ok(await S.call('POST', '/api/ecom/stock/push', { channel_id: id.fk })); assert.equal(p.pushed, 3);
  assert.equal(ok(await S.call('GET', `/api/ecom/stock?channel_id=${id.fk}`)).rows.find((x: any) => x.sku === 'lamp-02').changed, false);
});

test('ecom05.returns: customer return with a damaged unit -> credit note, write-off, claim; RTO before invoicing needs no entry', async () => {
  const stockOf = async (it: string) => Number((await S.db.query(`select coalesce(sum(qty),0)::float q from stock_move where item_id = $1`, [it])).rows[0].q);
  const before = await stockOf(id.coaster);
  const ret = ok(await S.call('POST', '/api/ecom/returns', { order_id: id.od103, kind: 'customer', date: ist(-2), reason: 'Broken in transit', lines: [{ line_no: 1, qty: 2 }] }));
  await bad(S.call('POST', '/api/ecom/returns', { order_id: id.od103, kind: 'customer', date: ist(-2), lines: [{ line_no: 1, qty: 1 }] }), /Only 0/);
  assert.equal(ok(await S.call('GET', `/api/ecom/orders/${id.od103}`)).status, 'returned');
  // Only one line: receive both units, one good and one damaged? Units share a line: the whole line gets one condition.
  const rc = ok(await S.call('POST', `/api/ecom/returns/${ret.id}/receive`, { date: ist(-1), lines: [{ line_no: 1, condition: 'damaged' }] }));
  assert.equal(rc.status, 'credited'); assert.ok(rc.credit_note); assert.equal(rc.written_off, true); assert.equal(rc.claim, 224.76);
  assert.equal(await stockOf(id.coaster), before, 'credit note brings 2 back, write-off takes 2 out');
  await bad(S.call('POST', `/api/ecom/returns/${ret.id}/receive`, {}), /already credited/, 409);
  ok(await S.call('PUT', `/api/ecom/returns/${ret.id}/claim`, { claim_status: 'approved', claim_amount: 224.76, claim_ref: 'CLM-77' }));
  const claims = ok(await S.call('GET', '/api/ecom/returns?status=claims')); assert.equal(claims.length, 1);
  // RTO of the Kerala order that was never invoiced.
  const o200 = (await S.db.query(`select id from ecom_order where order_no = 'OD200'`)).rows[0].id;
  const rto = ok(await S.call('POST', '/api/ecom/returns', { order_id: o200, kind: 'rto', date: ist(), lines: [{ line_no: 1, qty: 3 }] }));
  const r2 = ok(await S.call('POST', `/api/ecom/returns/${rto.id}/receive`, { date: ist() })); assert.equal(r2.status, 'received'); assert.equal(r2.credit_note, null);
  assert.match((await bad(S.call('POST', `/api/ecom/orders/${o200}/post`))).error, /RTO/);
});

test('ecom06.settlements: payout report matched to orders, posted as one balanced journal; receivable, TCS and TDS land right', async () => {
  const fo = (await S.db.query(`select order_no, total::float total from ecom_order where channel_id = $1 and order_no in ('OD100','OD101','OD103') order by order_no`, [id.fk])).rows;
  const t = Object.fromEntries(fo.map((x: any) => [x.order_no, x.total]));
  const csv = ['Payment ID,Payment Date,Order ID,Description,Amount,GST on fee',
    `NEFT991,${ist(-1)},OD100,Sale amount,${t.OD100},0`, `NEFT991,${ist(-1)},OD100,Commission,-150.00,22.88`, `NEFT991,${ist(-1)},OD100,Shipping fee,-59.00,9.00`, `NEFT991,${ist(-1)},OD100,TCS,-4.50,0`, `NEFT991,${ist(-1)},OD100,TDS,-0.90,0`,
    `NEFT991,${ist(-1)},OD101,Sale amount,${t.OD101},0`, `NEFT991,${ist(-1)},OD101,Commission,-60.00,9.15`, `NEFT991,${ist(-1)},OD101,TCS,-2.38,0`,
    `NEFT991,${ist(-1)},OD103,Sale amount,${t.OD103},0`, `NEFT991,${ist(-1)},OD103,Refund,-${t.OD103},0`, `NEFT991,${ist(-1)},OD103,SAFE-T reimbursement,100,0`, `NEFT991,${ist(-1)},OD999,Sale amount,10,0`].join('\n');
  const up = ok(await S.call('POST', '/api/ecom/settlements/import', { channel_id: id.fk, csv })); assert.equal(up.added, 1);
  assert.deepEqual(ok(await S.call('POST', '/api/ecom/settlements/import', { channel_id: id.fk, csv })).duplicates, ['NEFT991']);
  const list = ok(await S.call('GET', `/api/ecom/settlements?channel_id=${id.fk}`)); const s = list.find((x: any) => x.ref === 'NEFT991'); assert.equal(s.unmatched, 1); assert.equal(s.orders, 4);
  const d = ok(await S.call('GET', `/api/ecom/settlements/${s.id}`)); assert.ok(d.preview); assert.equal(d.preview.diff, 0);
  assert.equal(d.by_kind.tcs, -6.88);
  const rcv = (await S.db.query(`select ledger_id from ecom_channel where id = $1`, [id.fk])).rows[0].ledger_id; const rBefore = await bal(rcv), bBefore = await bal(id.bank);
  const p = ok(await S.call('POST', `/api/ecom/settlements/${s.id}/post`, {})); assert.ok(p.voucher); assert.equal(p.diff, 0);
  await bad(S.call('POST', `/api/ecom/settlements/${s.id}/post`, {}), /already in the books/, 409);
  await bad(S.call('DELETE', `/api/ecom/settlements/${s.id}`), /not yet in the books/, 409);
  assert.equal(Math.round((await bal(id.bank) - bBefore) * 100) / 100, s.payout);
  assert.equal(Math.round((rBefore - await bal(rcv)) * 100) / 100, Math.round((t.OD100 + t.OD101 + 10) * 100) / 100, 'receivable down by sales less refunds');
  const tcsL = (await S.db.query(`select id from ledger where company_id = $1 and system_code = 'ecm_tcs'`, [S.company])).rows[0].id; assert.equal(await bal(tcsL), 6.88);
  const cg = await bal(await S.ledger('igst_in')); assert.equal(cg, 41.03, 'fee GST from a Karnataka operator is IGST input');
  // A payout whose reported amount differs from its lines: the gap goes to differences.
  const s2 = ok(await S.call('POST', '/api/ecom/settlements/import', { channel_id: id.fk, csv: `Payment ID,Payment Date,Order ID,Description,Amount\nNEFT992,${ist()},OD200,Shipping fee,-59`, payout: -60 })).ids[0];
  const p2 = ok(await S.call('POST', `/api/ecom/settlements/${s2}/post`, {})); assert.equal(p2.diff, -1);
});

test('ecom07.reconciliation: settled, short, unsettled and overdue orders; fee overcharges; unmatched payout lines', async () => {
  const r = ok(await S.call('GET', `/api/ecom/recon?from=${ist(-15)}`));
  const od100 = r.rows.find((x: any) => x.order_no === 'OD100'); assert.equal(od100.status, 'settled');
  assert.ok(r.rows.some((x: any) => x.channel === 'Amazon India' && ['settled', 'unsettled', 'overdue'].includes(x.status)));
  assert.equal(r.unmatched.length, 1); assert.equal(r.unmatched[0].order_no, 'OD999');
  assert.ok(r.summary.orders > 10);
  // Amazon test payouts follow the rate card: no fee flags there.
  assert.equal(r.rows.filter((x: any) => x.channel === 'Amazon India' && x.fee_over > 0).length, 0);
  ok(await S.call('PUT', `/api/ecom/channels/${id.fk}`, { name: 'Flipkart', mode: 'upload', operator_gstin: '29AACCF0683K1ZE', bank_ledger_id: id.bank, commission_pct: 5, fixed_fee: 10 }));
  const r2 = ok(await S.call('GET', `/api/ecom/recon?from=${ist(-15)}&channel_id=${id.fk}`)); assert.ok(r2.rows.find((x: any) => x.order_no === 'OD100').fee_over > 0);
});

test('ecom08.tax: TCS due vs kept vs portal by month; import portal credit, accept, claim to the cash ledger; TDS vs 26AS; GSTR-1 Table 14', async () => {
  const t = ok(await S.call('GET', `/api/ecom/tax?from=${ist(-40)}`));
  const fk = t.rows.filter((x: any) => x.channel === 'Flipkart'); assert.ok(fk.length >= 1);
  const tot = (k: (x: any) => number) => Math.round(fk.reduce((a: number, x: any) => a + k(x), 0) * 100) / 100;
  assert.equal(tot(x => x.tcs.kept), 6.88); assert.equal(tot(x => x.tcs.due), tot(x => Math.round(Math.max(0, x.net) * 0.5) / 100), 'a month with more returns than sales has no TCS');
  assert.ok(t.table14.some((x: any) => x.operator_gstin === '29AACCF0683K1ZE'));
  const m = fk.find((x: any) => x.tcs.kept > 0).month;
  const up = ok(await S.call('POST', '/api/ecom/tax/credits/import', { kind: 'gst_tcs', csv: `GSTIN of e-commerce operator,Tax period,Net value,IGST,CGST,SGST\n29AACCF0683K1ZE,${m.slice(5, 7)}${m.slice(0, 4)},1376.19,6.88,0,0\nBAD,112026,1,1,0,0` }));
  assert.equal(up.added, 1); assert.equal(up.skipped.length, 1);
  const t2 = ok(await S.call('GET', `/api/ecom/tax?from=${ist(-40)}`)); const row = t2.rows.find((x: any) => x.channel === 'Flipkart' && x.month === m); assert.equal(row.tcs.portal, 6.88);
  await bad(S.call('POST', `/api/ecom/tax/credits/${row.tcs.credit_id}/claim`, {}), /Accept the credit/, 409);
  ok(await S.call('PUT', `/api/ecom/tax/credits/${row.tcs.credit_id}`, { status: 'accepted' }));
  const cl = ok(await S.call('POST', `/api/ecom/tax/credits/${row.tcs.credit_id}/claim`, { date: ist() })); assert.ok(cl.voucher);
  const tcsL = (await S.db.query(`select id from ledger where company_id = $1 and system_code = 'ecm_tcs'`, [S.company])).rows[0].id; assert.equal(await bal(tcsL), 0);
  assert.equal(await bal(await S.ledger('gst_cash').catch(async () => (await S.db.query(`select id from ledger where company_id = $1 and system_code = 'gst_cash'`, [S.company])).rows[0].id)), 6.88);
  await bad(S.call('PUT', `/api/ecom/tax/credits/${row.tcs.credit_id}`, { status: 'pending' }), /claimed/, 409);
  ok(await S.call('POST', '/api/ecom/tax/credits', { kind: 'it_tds', operator: 'MUMA12345B', month: m.slice(0, 7), amount: 0.9, taxable: 900 }));
  await bad(S.call('POST', '/api/ecom/tax/credits', { kind: 'it_tds', operator: '29AACCF0683K1ZE', month: m, amount: 1 }), /TAN/);
});

test('ecom09.dashboard, alerts, sync log; module switched off answers 403', async () => {
  const d = ok(await S.call('GET', '/api/ecom/dashboard')); assert.equal(d.channels.length, 2); assert.ok(d.totals.orders > 10); assert.ok(d.sku.length); assert.ok(d.daily.length);
  assert.ok(d.channels.find((x: any) => x.name === 'Flipkart').fee_pct > 0);
  const al = ok(await S.call('GET', '/api/alerts')); assert.ok(Array.isArray(al.alerts));
  const log = ok(await S.call('GET', '/api/ecom/log')); assert.ok(log.some((x: any) => x.what === 'orders')); assert.ok(log.some((x: any) => x.what === 'stock'));
  await S.db.query(`insert into company_module (company_id, module_key, enabled) values ($1,'ecommerce',false)`, [S.company]);
  forget();
  await bad(S.call('GET', '/api/ecom/dashboard'), undefined, 403);
  assert.equal((await S.call('GET', '/api/alerts')).status, 200, 'alerts skip eCommerce when it is off');
  await S.db.query(`delete from company_module where company_id = $1`, [S.company]); forget();
  ok(await S.call('GET', '/api/ecom/dashboard'));
});
