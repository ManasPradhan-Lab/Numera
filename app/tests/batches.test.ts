// Batches with expiry: batch needed when goods come in, earliest expiry goes out first, expired batches not sold, returns go back to their batch.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const v: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const batches = async (godown?: string) => ok(await S.call('GET', `/api/stock/batches?item_id=${id.grout}${godown ? '&godown=' + godown : ''}`)).map((b: any) => [b.batch_no, b.qty]);

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('cus', 'Patil Constructions', 'sd', { gstin: '27AAACP1234Q1Z5', is_bill_wise: true });
  await mk('sup', 'Laticrete Distributors', 'sc', { gstin: '27AAFFL5678L1Z9', is_bill_wise: true });
  await mk('cap', 'Owner Capital', 'cap', { opening: 60000, opening_dc: 'Cr' });
  id.grout = ok(await S.call('POST', '/api/items', { name: 'Epoxy Tile Grout 1 kg', hsn: '3214', uqc: 'NOS', gst_rate: 18, batches_on: true })).id;
  id.main = ok(await S.call('GET', '/api/godowns'))[0].id;
  id.shop = ok(await S.call('POST', '/api/godowns', { name: 'Shop Counter' })).id;
});
after(async () => { await S.done(); });

test('inv.batch: goods coming in need a batch; sales take the earliest expiry first and skip expired batches', async () => {
  assert.equal((await S.call('PUT', '/api/stock/opening', { item_id: id.grout, qty: 50, rate: 100 })).status, 400);
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.grout, qty: 50, rate: 100, batch_no: 'b1', expiry_date: '2026-08-31' }));
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.grout, qty: 10, rate: 100, batch_no: 'B0', expiry_date: '2026-05-31' }));
  const bill = { kind: 'purchase', date: '2026-05-05', party_id: id.sup, ref_no: 'LD/88', lines: [{ item_id: id.grout, qty: 100, rate: 110 }] };
  const nob = await S.call('POST', '/api/invoices', bill); assert.equal(nob.status, 400); assert.match(nob.body.error, /kept by batch/);
  ok(await S.call('POST', '/api/invoices', { ...bill, lines: [{ ...bill.lines[0], batch_no: 'B2', mfg_date: '2026-04-01', expiry_date: '2027-06-30' }] }));
  // Same batch number with another expiry is refused.
  assert.equal((await S.call('PUT', '/api/stock/opening', { item_id: id.grout, qty: 1, rate: 100, batch_no: 'B2', expiry_date: '2027-01-31' })).status, 400);
  assert.deepEqual(await batches(), [['B0', 10], ['B1', 50], ['B2', 100]]);
  // 10 June: B0 has expired, so 70 come from B1 (50) and B2 (20).
  v.sale = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-10', party_id: id.cus, lines: [{ item_id: id.grout, qty: 70, rate: 180 }] }));
  assert.deepEqual(await batches(), [['B0', 10], ['B2', 80]]);
  const exp = await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-11', party_id: id.cus, lines: [{ item_id: id.grout, qty: 5, rate: 180, batch_no: 'B0' }] });
  assert.equal(exp.status, 400); assert.match(exp.body.error, /B0 expired on 31-05-2026/);
});

test('inv.batch: a return goes back to the batch it left from; transfers keep the batch; the expiry report lists what is near or past expiry', async () => {
  ok(await S.call('POST', '/api/returns', { against_id: v.sale.id, date: '2026-06-15', lines: [{ line_no: 1, qty: 30 }] }));
  assert.deepEqual(await batches(), [['B0', 10], ['B1', 30], ['B2', 80]]);
  ok(await S.call('POST', '/api/stock/transfers', { date: '2026-06-16', from_godown_id: id.main, to_godown_id: id.shop, lines: [{ item_id: id.grout, qty: 12, batch_no: 'B2' }] }));
  assert.deepEqual([await batches(id.shop), await batches(id.main)], [[['B2', 12]], [['B0', 10], ['B1', 30], ['B2', 68]]]);
  const r = ok(await S.call('GET', '/api/stock/expiry?date=2026-06-16&days=90'));
  assert.deepEqual(r.rows.map((x: any) => [x.batch_no, x.qty, x.days_left]), [['B0', 10, -16], ['B1', 30, 76]]);
  assert.equal(r.expired, 1);
  // The stock summary still values the item as a whole.
  const s = ok(await S.call('GET', '/api/stock/summary?to=2026-06-30')).rows.find((x: any) => x.name === 'Epoxy Tile Grout 1 kg');
  assert.equal(s.qty, 120);
});
