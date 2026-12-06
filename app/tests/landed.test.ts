// Landed cost: freight and similar costs booked on their own voucher are added to the stock value of purchase bill lines.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const v: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const stock = async (d: string) => new Map<string, any>(ok(await S.call('GET', `/api/stock/summary?to=${d}`)).rows.map((r: any) => [r.item_id, r]));

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('sup', 'Kajaria Depot', 'sc', { gstin: '27AAFFK5678L1Z9', is_bill_wise: true });
  await mk('trn', 'Shree Transport', 'sc');
  await mk('frt', 'Freight Inward', 'de');
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Floor Tile 600x600', hsn: '6907', uqc: 'BOX', gst_rate: 18 })).id;
  id.adh = ok(await S.call('POST', '/api/items', { name: 'Tile Adhesive 20 kg', hsn: '3214', uqc: 'BAG', gst_rate: 18 })).id;
  v.bill = ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-06-02', party_id: id.sup, ref_no: 'KD/771',
    lines: [{ item_id: id.tile, qty: 100, rate: 500 }, { item_id: id.adh, qty: 50, rate: 200 }] }));
  v.frt = ok(await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-06-03', narration: 'LR 5521 freight on KD/771',
    lines: [{ ledger_id: id.frt, dr: 6000 }, { ledger_id: id.trn, cr: 6000 }] }));
});
after(async () => { await S.done(); });

test('pur.landed: cost split by value raises the stock value of each line; the books do not change', async () => {
  const src = ok(await S.call('GET', '/api/landed-costs/sources')); assert.ok(src.some((s: any) => s.id === v.frt.id && s.cost === 6000));
  const over = await S.call('POST', '/api/landed-costs', { date: '2026-06-03', source_voucher_id: v.frt.id, amount: 6500, basis: 'value', bill_ids: [v.bill.id] });
  assert.equal(over.status, 400); assert.match(over.body.error, /only ₹6000.00/);
  v.lc = ok(await S.call('POST', '/api/landed-costs', { date: '2026-06-03', source_voucher_id: v.frt.id, description: 'Freight LR 5521', amount: 6000, basis: 'value', bill_ids: [v.bill.id] }));
  assert.deepEqual(v.lc.lines.map((l: any) => l.amount), [5000, 1000]);
  const s = await stock('2026-06-30');
  assert.equal(s.get(id.tile).value, 55000); assert.equal(s.get(id.tile).rate, 550);
  assert.equal(s.get(id.adh).value, 11000);
  const left = ok(await S.call('GET', '/api/landed-costs/sources')); assert.ok(!left.some((x: any) => x.id === v.frt.id), 'fully used freight is no longer offered');
});

test('pur.landed: the bill and the freight voucher cannot be changed or cancelled while the cost is on them; cancel takes it off', async () => {
  const ed = await S.call('PUT', `/api/invoices/${v.bill.id}`, { kind: 'purchase', date: '2026-06-02', party_id: id.sup, ref_no: 'KD/771', lines: [{ item_id: id.tile, qty: 90, rate: 500 }] });
  assert.equal(ed.status, 409); assert.match(ed.body.error, /landed cost added/);
  const cx = await S.call('POST', `/api/vouchers/${v.frt.id}/cancel`, { reason: 'x' }); assert.equal(cx.status, 409); assert.match(cx.body.error, /landed cost/);
  ok(await S.call('POST', `/api/landed-costs/${v.lc.id}/cancel`, { reason: 'Wrong split' }));
  assert.equal((await stock('2026-06-30')).get(id.tile).value, 50000);
  const q = ok(await S.call('POST', '/api/landed-costs', { date: '2026-06-03', amount: 1500, basis: 'qty', bill_ids: [v.bill.id], description: 'Unloading (cash)' }));
  assert.deepEqual(q.lines.map((l: any) => l.amount), [1000, 500]);
  const bad = await S.call('POST', '/api/landed-costs', { date: '2026-06-03', amount: 100, basis: 'manual', bill_ids: [v.bill.id], manual: [{ voucher_id: v.bill.id, line_no: 1, amount: 60 }] });
  assert.equal(bad.status, 400); assert.match(bad.body.error, /add up/);
  await S.db.query(`insert into company_setting (company_id, key, value) values ($1,'acc.lock_date','"2026-06-30"') on conflict (company_id, key) do update set value = excluded.value`, [S.company]);
  const locked = await S.call('POST', '/api/landed-costs', { date: '2026-07-03', amount: 100, basis: 'value', bill_ids: [v.bill.id] });
  assert.equal(locked.status, 409); assert.match(locked.body.error, /locked period/);
});
