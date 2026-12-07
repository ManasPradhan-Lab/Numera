// Regression round 10 (sourcing SRC-01..03, internal audit IA-01..03): BUG-56..59.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const today = new Date(Date.now() + 330 * 6e4).toISOString().slice(0, 10);
const add = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const pos = async () => +(await S.db.query(`select count(*)::int n from trade_doc where company_id = $1 and kind = 'purchase_order'`, [S.company])).rows[0].n;
before(async () => {
  S = await signedIn('owner');
  for (const k of ['a', 'b']) id[k] = ok(await S.call('POST', '/api/ledgers', { name: 'Supplier ' + k, group_id: await S.group('sc'), state_code: '27' })).id;
  id.box = ok(await S.call('POST', '/api/items', { name: 'Carton', hsn: '4819', uqc: 'NOS', gst_rate: 12 })).id;
  const r = ok(await S.call('POST', '/api/sourcing/rfqs', { title: 'Cartons', due_on: add(today, 7), lines: [{ item_id: id.box, qty: 100 }], vendors: [id.a, id.b] })); id.rfq = r.id;
  for (const v of ok(await S.call('GET', '/api/sourcing/rfqs/' + r.id)).vendors)
    ok(await S.call('PUT', `/api/sourcing/rfqs/${r.id}/vendors/${v.id}/quote`, { lines: [{ rate: v.ledger_id === id.a ? 40 : 42 }], valid_until: add(today, 2) }));
});
after(async () => { await S.done(); });

test('BUG-56: an award whose rate contract clashes leaves no purchase order behind', async () => {
  const k = ok(await S.call('POST', '/api/sourcing/contracts', { ledger_id: id.a, from_date: today, to_date: add(today, 30), lines: [{ item_id: id.box, rate: 39 }] }));
  const n = await pos();
  assert.equal((await S.call('POST', `/api/sourcing/rfqs/${id.rfq}/award`, { ledger_id: id.a, contract_to: add(today, 60) })).status, 409);
  assert.equal(await pos(), n);
  ok(await S.call('POST', `/api/sourcing/contracts/${k.id}/cancel`, {}));
});

test('BUG-57: award on a quote past its validity, or dated before the RFQ, refused', async () => {
  assert.equal((await S.call('POST', `/api/sourcing/rfqs/${id.rfq}/award`, { ledger_id: id.a, date: add(today, 5) })).status, 400);
  assert.equal((await S.call('POST', `/api/sourcing/rfqs/${id.rfq}/award`, { ledger_id: id.a, date: add(today, -5) })).status, 400);
  ok(await S.call('POST', `/api/sourcing/rfqs/${id.rfq}/award`, { ledger_id: id.a, contract_to: add(today, 60) }));
});

test('BUG-58: contract quantity limit must be positive; leakage counts a billed order once', async () => {
  assert.equal((await S.call('POST', '/api/sourcing/contracts', { ledger_id: id.b, from_date: today, to_date: add(today, 30), lines: [{ item_id: id.box, rate: 41, max_qty: -5 }] })).status, 400);
  const po = ok(await S.call('POST', '/api/orders', { kind: 'purchase_order', date: today, party_id: id.a, lines: [{ item_id: id.box, qty: 10, rate: 45 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: today, ref_no: 'B-1', party_id: id.a, lines: [{ item_id: id.box, qty: 10, rate: 45, from_doc_id: po.id, from_line_no: 1 }] }));
  const lk = ok(await S.call('GET', `/api/sourcing/leakage?from=${today}&to=${today}`));
  assert.equal(lk.extra, 50); assert.equal(lk.rows.length, 1); assert.equal(lk.rows[0].doc, 'Purchase bill');
});

test('BUG-59: control test not in the future, CARO year must be a real year, reply-by not in the past', async () => {
  const k = ok(await S.call('GET', '/api/audit/controls')).rows[0];
  assert.equal((await S.call('POST', `/api/audit/controls/${k.id}/tests`, { period: 'Q2', result: 'effective', sample_size: 5, tested_on: add(today, 10) })).status, 400);
  assert.equal((await S.call('PUT', '/api/audit/caro/3(i)', { fy: '2026-99', status: 'ok' })).status, 400);
  ok(await S.call('PUT', '/api/audit/caro/3(i)', { fy: '2026-27', status: 'ok' }));
  assert.equal((await S.call('POST', '/api/audit/queries', { area: 'Purchases', query: 'Why?', due_on: add(today, -3) })).status, 400);
});

test('Contract quantity limit counts only orders placed under the contract', async () => {
  const k = ok(await S.call('POST', '/api/sourcing/contracts', { ledger_id: id.b, from_date: today, to_date: add(today, 30), lines: [{ item_id: id.box, rate: 41, max_qty: 50 }] }));
  ok(await S.call('POST', '/api/orders', { kind: 'purchase_order', date: today, party_id: id.b, lines: [{ item_id: id.box, qty: 100, rate: 44 }] }));   // a spot order outside the contract
  ok(await S.call('POST', `/api/sourcing/contracts/${k.id}/order`, { lines: [{ item_id: id.box, qty: 30 }] }));
  assert.equal((await S.call('POST', `/api/sourcing/contracts/${k.id}/order`, { lines: [{ item_id: id.box, qty: 30 }] })).status, 400);   // 20 left
});
