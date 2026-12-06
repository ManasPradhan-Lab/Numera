// Stock transfer between godowns, the negative-stock check, and changing a saved invoice or bill.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const qty = async (item: string, godown?: string) => { const s = ok(await S.call('GET', '/api/stock/summary?to=2026-06-30' + (godown ? '&godown=' + godown : ''))); return s.rows.find((r: any) => r.name === item)?.qty ?? 0; };

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('cus', 'Patil Constructions', 'sd', { gstin: '27AAACP1234Q1Z5', is_bill_wise: true });
  await mk('sup', 'Mehta Cement Agency', 'sc', { gstin: '27AAFFM5678L1Z9', is_bill_wise: true });
  await mk('cap', 'Owner Capital', 'cap', { opening: 60000, opening_dc: 'Cr' });
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile 600x600', hsn: '69072100', uqc: 'BOX', gst_rate: 18 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.tile, qty: 100, rate: 600 }));
  const gs = ok(await S.call('GET', '/api/godowns')); id.main = gs[0].id;
  id.shop = ok(await S.call('POST', '/api/godowns', { name: 'Shop Counter' })).id;
});
after(async () => { await S.done(); });

test('inv.transfer: goods move between godowns without changing the total or its value; more than is there is refused', async () => {
  const t = ok(await S.call('POST', '/api/stock/transfers', { date: '2026-05-02', from_godown_id: id.main, to_godown_id: id.shop, lines: [{ item_id: id.tile, qty: 30 }] }));
  assert.match(t.number, /^ST\/26-27\/0001$/);
  assert.deepEqual([await qty('Vitrified Tile 600x600', id.main), await qty('Vitrified Tile 600x600', id.shop), await qty('Vitrified Tile 600x600')], [70, 30, 100]);
  const s = ok(await S.call('GET', '/api/stock/summary?to=2026-06-30')); const r = s.rows.find((x: any) => x.name === 'Vitrified Tile 600x600');
  assert.deepEqual([r.value, r.inQty, r.outQty], [60000, 100, 0]);
  const over = await S.call('POST', '/api/stock/transfers', { date: '2026-05-03', from_godown_id: id.main, to_godown_id: id.shop, lines: [{ item_id: id.tile, qty: 71 }] });
  assert.equal(over.status, 409); assert.match(over.body.error, /Not enough Vitrified Tile 600x600 in Main Location: stock would be -1 BOX on 03-05-2026/);
  // Goods sold from the shop: the transfer that brought them can no longer be cancelled.
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-05', party_id: id.cus, lines: [{ item_id: id.tile, qty: 10, rate: 780, godown_id: id.shop }] }));
  const c1 = await S.call('POST', `/api/stock/transfers/${t.id}/cancel`, { reason: 'Wrong godown' });
  assert.equal(c1.status, 409); assert.match(c1.body.error, /Shop Counter/);
  const led = ok(await S.call('GET', `/api/stock/item/${id.tile}?from=2026-04-01&to=2026-06-30`));
  assert.ok(led.rows.some((x: any) => x.number === t.number && x.base_type === 'transfer'));
});

test('inv.negative: a sale or challan beyond the stock is refused unless the company allows negative stock', async () => {
  const big = { kind: 'sales', date: '2026-05-06', party_id: id.cus, lines: [{ item_id: id.tile, qty: 71, rate: 780 }] };
  const no = await S.call('POST', '/api/invoices', big); assert.equal(no.status, 409); assert.match(no.body.error, /Not enough/);
  // A back-dated sale that would take a later date below nil is refused too.
  const back = await S.call('POST', '/api/orders', { kind: 'delivery_challan', date: '2026-05-01', party_id: id.cus, lines: [{ item_id: id.tile, qty: 75, rate: 780 }] });
  assert.equal(back.status, 409);
  await S.db.query(`insert into company_setting (company_id, key, value) values ($1, 'inv.allow_negative_stock', 'true') on conflict (company_id, key) do update set value = excluded.value`, [S.company]);
  const yes = ok(await S.call('POST', '/api/invoices', big));
  assert.equal(await qty('Vitrified Tile 600x600', id.main), -1);
  ok(await S.call('POST', `/api/vouchers/${yes.id}/cancel`, { reason: 'Test' }));
  await S.db.query(`update company_setting set value = 'false' where company_id = $1 and key = 'inv.allow_negative_stock'`, [S.company]);
});

test('inv.edit: a saved invoice is changed in place: same number, books, bill and stock redone; not once paid beyond the new total or returned', async () => {
  const a = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-10', party_id: id.cus, lines: [{ item_id: id.tile, qty: 20, rate: 780 }] }));
  assert.equal(a.total, 18408); assert.equal(await qty('Vitrified Tile 600x600', id.main), 50);
  const e = ok(await S.call('GET', `/api/invoices/${a.id}/edit`)); assert.equal(e.lines[0].qty, 20);
  const b = ok(await S.call('PUT', '/api/invoices/' + a.id, { kind: 'sales', date: '2026-05-10', party_id: id.cus, lines: [{ item_id: id.tile, qty: 15, rate: 800 }] }));
  assert.equal(b.number, a.number); assert.equal(b.total, 14160);
  assert.equal(await qty('Vitrified Tile 600x600', id.main), 55);
  const pend = ok(await S.call('GET', `/api/ledgers/${id.cus}/pending-bills`)).find((p: any) => p.bill_name === a.number);
  assert.equal(pend.pending, 14160);
  // Receipt of 10,000 against it: the total cannot drop below that.
  const cash = await S.ledger('cash');
  ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-05-12', lines: [{ ledger_id: cash, dr: 10000 }, { ledger_id: id.cus, cr: 10000, bills: [{ ref_type: 'against', bill_name: a.number, amount: 10000 }] }] }));
  const low = await S.call('PUT', '/api/invoices/' + a.id, { kind: 'sales', date: '2026-05-10', party_id: id.cus, lines: [{ item_id: id.tile, qty: 5, rate: 800 }] });
  assert.equal(low.status, 409); assert.match(low.body.error, /already been received/);
  // After a return, the invoice is fixed; a credit note is the way.
  ok(await S.call('POST', '/api/returns', { against_id: a.id, date: '2026-05-14', lines: [{ line_no: 1, qty: 1 }] }));
  const ret = await S.call('PUT', '/api/invoices/' + a.id, { kind: 'sales', date: '2026-05-10', party_id: id.cus, lines: [{ item_id: id.tile, qty: 16, rate: 800 }] });
  assert.equal(ret.status, 409); assert.match(ret.body.error, /has a return/);
  assert.equal((await S.call('POST', `/api/vouchers/${a.id}/cancel`, { reason: 'x' })).status, 409);
  const tb = ok(await S.call('GET', '/api/reports/trial-balance?from=2026-04-01&to=2026-05-31'));
  assert.equal(tb.totals.debit, tb.totals.credit);
});

test('inv.count: a physical count posts the shortage and excess as stock adjustments; closing stock in the books follows', async () => {
  // Main Location now holds 56 tiles (100 opening, 30 to the shop, 15 sold, 1 returned). Count finds 50.
  const sheet = ok(await S.call('GET', `/api/stock/count-sheet?godown=${id.main}&date=2026-05-31`));
  const row = sheet.rows.find((r: any) => r.name === 'Vitrified Tile 600x600'); assert.equal(row.book, 56); assert.equal(row.rate, 600);
  const pc = ok(await S.call('POST', '/api/stock/counts', { date: '2026-05-31', godown_id: id.main, lines: [{ item_id: id.tile, counted: 50, reason: 'Breakage' }] }));
  assert.match(pc.number, /^PS\/26-27\/0001$/); assert.deepEqual([pc.differences, pc.shortage, pc.excess], [1, 3600, 0]);
  assert.equal(await qty('Vitrified Tile 600x600', id.main), 50);
  const pl = ok(await S.call('GET', '/api/reports/profit-loss?from=2026-04-01&to=2026-05-31'));
  assert.deepEqual([pl.stock.closingSource, pl.stock.closing], ['stock', (50 + 20) * 600]);
  // Negative counts are refused; cancelling the count puts the book quantity back.
  assert.equal((await S.call('POST', '/api/stock/counts', { date: '2026-05-31', godown_id: id.main, lines: [{ item_id: id.tile, counted: -1 }] })).status, 400);
  ok(await S.call('POST', `/api/stock/counts/${pc.id}/cancel`, { reason: 'Recount' }));
  assert.equal(await qty('Vitrified Tile 600x600', id.main), 56);
});

test('inv.reorder: items at or below the reorder level are listed with what is on order and a suggested quantity', async () => {
  const r = await S.call('PUT', '/api/items/' + id.tile, { name: 'Vitrified Tile 600x600', hsn: '69072100', uqc: 'BOX', reorder_level: 100, reorder_qty: 50, supplier_id: id.sup });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  let list = ok(await S.call('GET', '/api/stock/reorder?date=2026-06-30'));
  assert.deepEqual(list.map((x: any) => [x.name, x.stock, x.on_order, x.suggest, x.supplier]), [['Vitrified Tile 600x600', 76, 0, 50, 'Mehta Cement Agency']]);
  ok(await S.call('POST', '/api/orders', { kind: 'purchase_order', date: '2026-06-01', party_id: id.sup, lines: [{ item_id: id.tile, qty: 20, rate: 600 }] }));
  list = ok(await S.call('GET', '/api/stock/reorder?date=2026-06-30'));
  assert.deepEqual([list[0].on_order, list[0].suggest], [20, 50]);
});
