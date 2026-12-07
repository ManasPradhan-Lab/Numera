// SRC-01..03 Sourcing: RFQs with online quotes, comparison and award, rate contracts and leakage, vendor contracts.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { compare } from '../server/src/routes/sourcing.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const pub = async (method: string, url: string, payload?: any) => { const r = await S.app.inject({ method: method as any, url, payload }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };
before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  for (const [k, n] of [['v1', 'Pack Well Cartons'], ['v2', 'Box Mart'], ['v3', 'Cheap Boxes']]) id[k] = ok(await S.call('POST', '/api/ledgers', { name: n, group_id: await S.group('sc'), state_code: '27' })).id;
  id.ctn = ok(await S.call('POST', '/api/items', { name: '5-ply Carton 18x12', hsn: '4819', uqc: 'NOS', gst_rate: 18 })).id;
  id.tape = ok(await S.call('POST', '/api/items', { name: 'BOPP Tape 2 inch', hsn: '3919', uqc: 'NOS', gst_rate: 18 })).id;
});
after(async () => { await S.done(); });

test('src.compare: landed cost, credit period and rank', () => {
  const c = compare([{ qty: 1000 }, { qty: 100 }], [
    { id: 'a', name: 'A', quote: { lines: [{ rate: 20 }, { rate: 40 }], freight: 1000, payment_days: 0 } },
    { id: 'b', name: 'B', quote: { lines: [{ rate: 20.5 }, { rate: 38 }], freight: 0, payment_days: 60 } },
    { id: 'c', name: 'C', quote: { lines: [{ rate: 18 }, { rate: null }] } }, { id: 'd', name: 'D', quote: null }]);
  const [a, b, cc] = c.rows; assert.equal(a.landed, 25000); assert.equal(b.landed, 24300); assert.equal(b.effective, 23820.66);
  assert.equal(c.best, 'b'); assert.equal(a.rank, 2); assert.equal(cc.complete, false); assert.equal(cc.rank, null); assert.deepEqual(c.lowest, [18, 38]);
});

test('src.rfq: sent to three suppliers; they quote online through their own link; staff can enter one', async () => {
  assert.equal((await S.call('POST', '/api/sourcing/rfqs', { title: 'Cartons', due_on: '2026-01-01', lines: [{ item_id: id.ctn, qty: 1000 }], vendors: [id.v1] })).status, 400);
  const r = ok(await S.call('POST', '/api/sourcing/rfqs', { title: 'Cartons for Q4', date: '2026-11-01', due_on: '2099-12-31', terms: 'Delivery at our Pune works', lines: [{ item_id: id.ctn, qty: 1000, spec: '5 ply, 150 GSM' }, { item_id: id.tape, qty: 100 }], vendors: [id.v1, id.v2] }));
  assert.equal(r.number, 'RFQ/0001'); assert.equal(r.links.length, 2); d.r = r;
  const add = ok(await S.call('POST', `/api/sourcing/rfqs/${r.id}/vendors`, { ledger_id: id.v3 })); assert.equal((await S.call('POST', `/api/sourcing/rfqs/${r.id}/vendors`, { ledger_id: id.v3 })).status, 409);
  const t1 = r.links.find((l: any) => l.ledger_id === id.v1).token, t2 = r.links.find((l: any) => l.ledger_id === id.v2).token;
  const page = await pub('GET', '/api/portal/rfq/' + t1); assert.equal(page.status, 200); assert.equal(page.body.lines[0].spec, '5 ply, 150 GSM'); assert.equal(page.body.open, true);
  assert.equal((await pub('GET', '/api/portal/rfq/' + 'x'.repeat(40))).status, 404);
  assert.equal((await pub('POST', '/api/portal/rfq/' + t1, { lines: [{ rate: 20 }] })).status, 400);   // one line short
  ok(await pub('POST', '/api/portal/rfq/' + t1, { lines: [{ rate: 20, lead_days: 7 }, { rate: 40 }], freight: 1000, payment_days: 0 }));
  ok(await pub('POST', '/api/portal/rfq/' + t2, { lines: [{ rate: 20.5, lead_days: 10 }, { rate: 38 }], payment_days: 60 }));
  ok(await pub('POST', '/api/portal/rfq/' + add.token, { decline: true, note: 'No capacity' }));
  const g = ok(await S.call('GET', '/api/sourcing/rfqs/' + r.id));
  assert.equal(g.vendors.filter((v: any) => v.status === 'quoted').length, 2); assert.equal(g.comparison.rows.find((x: any) => x.id === g.comparison.best).name, 'Box Mart');
  const fresh = ok(await S.call('POST', `/api/sourcing/rfqs/${r.id}/vendors/${g.vendors.find((v: any) => v.ledger_id === id.v1).id}/link`, {}));
  assert.equal((await pub('GET', '/api/portal/rfq/' + t1)).status, 404); assert.equal((await pub('GET', '/api/portal/rfq/' + fresh.token)).status, 200);
});

test('src.award: not the lowest needs a reason; PO at quoted rates; rate contract made; RFQ closed to quotes', async () => {
  const g = ok(await S.call('GET', '/api/sourcing/rfqs/' + d.r.id));
  assert.equal((await S.call('POST', `/api/sourcing/rfqs/${d.r.id}/award`, { ledger_id: id.v1 })).status, 400);
  const a = ok(await S.call('POST', `/api/sourcing/rfqs/${d.r.id}/award`, { ledger_id: id.v2, date: '2026-11-10', contract_to: '2027-03-31' }));
  assert.ok(a.order); assert.equal(a.contract, 'RC/0001');
  const po = (await S.db.query(`select d.due_date::text due, sum(l.taxable)::float t from trade_doc d join trade_doc_line l on l.doc_id = d.id where d.id = $1 group by 1`, [a.order_id])).rows[0];
  assert.equal(po.t, 20500 + 3800); assert.equal(po.due, '2026-11-20');
  assert.equal(ok(await S.call('GET', '/api/sourcing/rfqs/' + d.r.id)).status, 'awarded');
  const t = d.r.links[1].token; assert.equal((await pub('POST', '/api/portal/rfq/' + t, { lines: [{ rate: 1 }, { rate: 1 }] })).status, 400);
  assert.equal(g.comparison.rows.length, 3);
});

test('src.contract: rate in force, order under it, quantity limit, buying above the rate is flagged', async () => {
  assert.equal(ok(await S.call('GET', `/api/sourcing/contract-rate?party_id=${id.v2}&item_id=${id.ctn}&date=2026-12-01`)).rate, 20.5);
  assert.equal((await S.call('POST', '/api/sourcing/contracts', { ledger_id: id.v2, from_date: '2026-12-01', to_date: '2027-01-31', lines: [{ item_id: id.ctn, rate: 19 }] })).status, 409);
  const k = ok(await S.call('POST', '/api/sourcing/contracts', { ledger_id: id.v1, from_date: '2026-11-01', to_date: '2027-03-31', lines: [{ item_id: id.tape, rate: 39, max_qty: 150 }] }));
  const o = ok(await S.call('POST', `/api/sourcing/contracts/${k.id}/order`, { date: '2026-11-15', lines: [{ item_id: id.tape, qty: 100 }] })); assert.ok(o.order);
  assert.equal((await S.call('POST', `/api/sourcing/contracts/${k.id}/order`, { date: '2026-11-16', lines: [{ item_id: id.tape, qty: 60 }] })).status, 400);   // 50 left
  ok(await S.call('POST', '/api/orders', { kind: 'purchase_order', date: '2026-11-20', party_id: id.v2, lines: [{ item_id: id.ctn, qty: 500, rate: 22 }] }));
  const l = ok(await S.call('GET', '/api/sourcing/leakage?from=2026-11-01&to=2026-11-30'));
  assert.equal(l.rows.length, 1); assert.equal(l.rows[0].extra, 750); assert.equal(l.rows[0].contract, 'RC/0001');
  ok(await S.call('POST', `/api/sourcing/contracts/${k.id}/cancel`, {}));
  assert.equal((await S.call('POST', `/api/sourcing/contracts/${k.id}/order`, { date: '2026-11-16', lines: [{ item_id: id.tape, qty: 10 }] })).status, 400);
});

test('src.vendor: contracts with notice period, renewal and end', async () => {
  const today = new Date(Date.now() + 330 * 6e4).toISOString().slice(0, 10); const plus = (n: number) => new Date(Date.parse(today) + n * 864e5).toISOString().slice(0, 10);
  const a = ok(await S.call('POST', '/api/sourcing/vendor-contracts', { ledger_id: id.v1, title: 'Annual carton supply', from_date: plus(-300), to_date: plus(20), notice_days: 30, value: 600000 }));
  ok(await S.call('POST', '/api/sourcing/vendor-contracts', { ledger_id: id.v3, title: 'Compressor AMC', kind: 'amc', from_date: plus(-10), to_date: plus(355), notice_days: 15 }));
  let L = ok(await S.call('GET', '/api/sourcing/vendor-contracts')); assert.equal(L.find((x: any) => x.id === a.id).state, 'notice'); assert.equal(L.find((x: any) => x.kind === 'amc').state, 'active');
  assert.equal((await S.call('POST', `/api/sourcing/vendor-contracts/${a.id}/renew`, { to_date: plus(10) })).status, 400);
  const n = ok(await S.call('POST', `/api/sourcing/vendor-contracts/${a.id}/renew`, { to_date: plus(385), value: 650000 }));
  L = ok(await S.call('GET', '/api/sourcing/vendor-contracts')); assert.equal(L.find((x: any) => x.id === a.id).status, 'renewed');
  const nw = L.find((x: any) => x.id === n.id); assert.equal(nw.from_date, plus(21)); assert.equal(nw.value, 650000);
  ok(await S.call('POST', `/api/sourcing/vendor-contracts/${n.id}/end`, { reason: 'Moved to Box Mart' }));
  const s = ok(await S.call('GET', '/api/sourcing/summary')); assert.equal(s.rfq_open, 0);
});

test('src.roles: viewer reads, cannot write; blocked supplier cannot be asked', async () => {
  const V = await signedIn('viewer');
  try { ok(await V.call('GET', '/api/sourcing/rfqs')); assert.equal((await V.call('POST', '/api/sourcing/contracts', {})).status, 403); } finally { await V.done(); }
  await S.db.query(`insert into vendor_profile (company_id, ledger_id, status, blocked_reason) values ($1,$2,'blocked','Quality failures')`, [S.company, id.v3]);
  const r = await S.call('POST', '/api/sourcing/rfqs', { title: 'Tape', due_on: '2099-01-01', lines: [{ item_id: id.tape, qty: 10 }], vendors: [id.v3] });
  assert.equal(r.status, 400); assert.match(r.body.error, /blocked/);
});
