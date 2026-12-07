// Regression round 13 (dealers DMS-01..04): BUG-73..77.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const day = (n: number) => new Date(Date.parse(todayIst() + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const pub = async (method: string, url: string, payload?: any) => { const r = await S.app.inject({ method: method as any, url, payload }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };
before(async () => {
  S = await signedIn('owner', 'pvt_ltd', '2026-04-01'); const sd = await S.group('sd');
  id.distL = ok(await S.call('POST', '/api/ledgers', { name: 'Kalinga Distributors', group_id: sd, state_code: '27' })).id;
  id.dealL = ok(await S.call('POST', '/api/ledgers', { name: 'Om Hardware', group_id: sd, state_code: '27', credit_limit: 200000, credit_days: 30 })).id;
  id.it = ok(await S.call('POST', '/api/items', { name: 'Steel Locker', hsn: '9403', uqc: 'NOS', gst_rate: 18, sale_rate: 10000 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.it, qty: 100, rate: 6000 }));
  id.dist = ok(await S.call('POST', '/api/dealers', { ledger_id: id.distL, tier: 'distributor' })).id;
  id.deal = ok(await S.call('POST', '/api/dealers', { ledger_id: id.dealL, tier: 'dealer', parent_id: id.dist })).id;
  id.tok = ok(await S.call('POST', `/api/dealers/${id.deal}/link`, {})).token;
});
after(async () => { await S.done(); });

test('BUG-73: orders approved into sales orders and not yet billed still use up credit', async () => {
  for (let k = 0; k < 2; k++) { const o = ok(await S.call('POST', '/api/dealer-orders', { dealer_id: id.deal, lines: [{ item_id: id.it, qty: 9 }] })); assert.equal(o.credit.ok, true, JSON.stringify(o.credit));
    ok(await S.call('POST', `/api/dealer-orders/${o.id}/approve`, {})); }
  const o3 = ok(await S.call('POST', '/api/dealer-orders', { dealer_id: id.deal, lines: [{ item_id: id.it, qty: 9 }] }));
  assert.equal(o3.credit.ok, false); assert.ok(o3.credit.unbilled_orders >= 180000, JSON.stringify(o3.credit));
  assert.equal((await S.call('POST', `/api/dealer-orders/${o3.id}/approve`, {})).status, 409);
  ok(await S.call('POST', `/api/dealer-orders/${o3.id}/reject`, { reason: 'Over limit' }));
});

test('BUG-74: a distributor with dealers under it stays a distributor', async () => {
  const r = await S.call('PUT', `/api/dealers/${id.dist}`, { tier: 'dealer' }); assert.equal(r.status, 400); assert.match(r.body.error, /move them first/);
});

test('BUG-75: secondary sale value cannot be negative, nor more than the dealer holds', async () => {
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: day(-5), party_id: id.dealL, lines: [{ item_id: id.it, qty: 10, rate: 10000 }] }));
  assert.equal((await S.call('POST', `/api/dealers/${id.deal}/sales`, { date: day(-1), lines: [{ item_id: id.it, qty: 1, value: -12000 }] })).status, 400);
  assert.equal((await pub('POST', `/api/portal/dealer/${id.tok}/sale`, { date: day(-1), lines: [{ item_id: id.it, qty: 11, value: 130000 }] })).status, 400);
  ok(await pub('POST', `/api/portal/dealer/${id.tok}/sale`, { date: day(-1), lines: [{ item_id: id.it, qty: 10, value: 120000 }] }));
});

test('BUG-76: a cancelled settlement journal puts the claim back to approved', async () => {
  const s = ok(await S.call('POST', '/api/dealer-schemes', { code: 'WIN1', name: 'Winter', valid_from: day(-20), valid_to: day(-1), slabs: [{ from: 50000, pct: 2 }] }));
  const k = ok(await S.call('POST', '/api/dealer-claims', { dealer_id: id.deal, scheme_id: s.id }));
  ok(await S.call('POST', `/api/dealer-claims/${k.id}/approve`, {})); const st = ok(await S.call('POST', `/api/dealer-claims/${k.id}/settle`, {}));
  const v = (await S.db.query(`select id from voucher where company_id = $1 and number = $2`, [S.company, st.voucher])).rows[0];
  ok(await S.call('POST', `/api/vouchers/${v.id}/cancel`, { reason: 'Wrong amount' }));
  const K = ok(await S.call('GET', '/api/dealer-claims')).find((x: any) => x.id === k.id); assert.equal(K.status, 'approved'); assert.equal(K.voucher, null);
  ok(await S.call('POST', `/api/dealer-claims/${k.id}/settle`, {}));
});

test('BUG-77: a closed dealer\'s link stops working', async () => {
  ok(await S.call('PUT', `/api/dealers/${id.deal}`, { status: 'closed' }));
  assert.equal((await pub('GET', `/api/portal/dealer/${id.tok}`)).status, 410);
  assert.equal((await pub('POST', `/api/portal/dealer/${id.tok}/sale`, { lines: [{ item_id: id.it, qty: 1, value: 1 }] })).status, 410);
});
