// SAL-31 field and van sales: link a salesman to a login and a van, beat order, the day's plan, check in, order, sell from
// the van, collect against the oldest bills, no-order reason, van load, day-end unload and cash handover, strike rate.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';

let s: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const id: Record<string, string> = {};
let rep: (method: string, url: string, payload?: unknown) => Promise<{ status: number; body: any }>;
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

before(async () => {
  s = await signedIn('owner');
  // a second login, role sales, for the salesman on the phone
  const t = (await s.db.query(`select tenant_id from app_user where id = $1`, [s.user])).rows[0].tenant_id;
  id.repUser = (await s.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,'Ravi Rep') returning id`, [t, `rep${Date.now()}${Math.random()}@numera.test`])).rows[0].id;
  await s.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code='sales'))`, [id.repUser, s.company]);
  const tok = randomBytes(32).toString('base64url');
  await s.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), id.repUser, s.company]);
  rep = async (method, url, payload) => { const r = await s.app.inject({ method: method as any, url, payload: payload as any, headers: { cookie: 'nm_sid=' + tok } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };

  const sd = await s.group('sd');
  id.c1 = ok(await s.call('POST', '/api/ledgers', { name: 'Gupta Kirana', group_id: sd, state_code: '27', is_bill_wise: true })).id;
  id.c2 = ok(await s.call('POST', '/api/ledgers', { name: 'Patel Stores', group_id: sd, state_code: '27', is_bill_wise: true })).id;
  id.c3 = ok(await s.call('POST', '/api/ledgers', { name: 'Shree Mart', group_id: sd, state_code: '27' })).id;
  id.sup = ok(await s.call('POST', '/api/ledgers', { name: 'Biscuit Co', group_id: await s.group('sc'), state_code: '27' })).id;
  id.bis = ok(await s.call('POST', '/api/items', { name: 'Biscuits 100g', hsn: '1905', uqc: 'NOS', gst_rate: 18, sale_rate: 20 })).id;
  id.main = ok(await s.call('POST', '/api/godowns', { name: 'Main Store' })).id;
  id.van = ok(await s.call('POST', '/api/godowns', { name: 'Van MH-12-AB-1234' })).id;
  ok(await s.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-04-05', party_id: id.sup, ref_no: 'B-1', lines: [{ item_id: id.bis, qty: 1000, rate: 12, godown_id: id.main }] }));
  // an old bill of Gupta Kirana, to collect against
  ok(await s.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-01', party_id: id.c1, lines: [{ item_id: id.bis, qty: 50, rate: 20, godown_id: id.main }] }));
  id.sm = ok(await s.call('POST', '/api/salesmen', { name: 'Ravi', commission_pct: 1, basis: 'billed' })).id;
  const day = DAYS[new Date(today + 'T00:00:00Z').getUTCDay()];
  id.beat = ok(await s.call('POST', '/api/beats', { name: 'Kothrud', salesman_id: id.sm, days: [day], customer_ids: [id.c1, id.c2] })).id;
});
after(async () => { await s.done(); });

test('van.setup: link the login and van; beat order; the day on the phone', async () => {
  assert.equal((await rep('GET', '/api/van/today')).body.salesman, null);                     // not linked yet
  assert.equal((await rep('PUT', `/api/van/salesmen/${id.sm}`, { user_id: id.repUser })).status, 403);  // only the office links
  ok(await s.call('PUT', `/api/van/salesmen/${id.sm}`, { user_id: id.repUser, van_godown_id: id.van }));
  const sm2 = ok(await s.call('POST', '/api/salesmen', { name: 'Sunil', commission_pct: 1, basis: 'billed' })).id;
  assert.equal((await s.call('PUT', `/api/van/salesmen/${sm2}`, { user_id: id.repUser })).status, 409);   // one login, one salesman
  assert.equal((await s.call('PUT', `/api/van/beats/${id.beat}/sequence`, { customer_ids: [id.c3] })).status, 400);
  ok(await s.call('PUT', `/api/van/beats/${id.beat}/sequence`, { customer_ids: [id.c2, id.c1] }));
  const t = ok(await rep('GET', '/api/van/today'));
  assert.equal(t.salesman.name, 'Ravi'); assert.equal(t.beats.length, 1); assert.deepEqual(t.beats[0].customers.map((c: any) => c.name), ['Patel Stores', 'Gupta Kirana']);
  assert.equal(t.beats[0].customers[1].balance, 1000);
  const sl = ok(await s.call('GET', '/api/van/salesmen')).find((x: any) => x.id === id.sm); assert.equal(sl.van, 'Van MH-12-AB-1234'); assert.ok(sl.cash_ledger_id);
});

test('van.load: the store loads the van; the salesman sees the stock', async () => {
  assert.equal((await rep('POST', '/api/van/days', { from_godown_id: id.main, lines: [{ item_id: id.bis, qty: 200 }] })).status, 403);   // the store or office loads
  const d = ok(await s.call('POST', '/api/van/days', { salesman_id: id.sm, day: today, from_godown_id: id.main, lines: [{ item_id: id.bis, qty: 200 }] }));
  assert.equal(d.number, 'VD/0001'); assert.equal(d.items[0].loaded, 200); assert.equal(d.items[0].in_van, 200);
  id.day = d.id;
  const t = ok(await rep('GET', '/api/van/today')); assert.equal(t.stock[0].qty, 200); assert.equal(t.van_day.number, 'VD/0001');
});

test('van.calls: check in, sell from the van, order, collect against the oldest bill, no-order reason', async () => {
  const k = ok(await rep('POST', '/api/van/calls', { customer_id: id.c1, lat: 18.5074, lng: 73.8077 }));
  assert.equal(k.customer, 'Gupta Kirana'); assert.equal(Number(k.lat), 18.5074);
  assert.equal(ok(await rep('POST', '/api/van/calls', { customer_id: id.c1 })).id, k.id);         // still open: same call
  const sold = ok(await rep('POST', `/api/van/calls/${k.id}/sell`, { lines: [{ item_id: id.bis, qty: 30, rate: 20 }] }));
  assert.equal(sold.sold, 600);                                                                   // 30 × 20 (company not registered for GST)
  const ord = ok(await rep('POST', `/api/van/calls/${k.id}/order`, { lines: [{ item_id: id.bis, qty: 100, rate: 20 }] })); assert.equal(ord.ordered, 2000);
  const det = ok(await rep('GET', `/api/van/calls/${k.id}`)); assert.equal(det.bills.length, 2);
  const col = ok(await rep('POST', `/api/van/calls/${k.id}/collect`, { amount: 1500, mode: 'cash' })); assert.equal(col.collected, 1500);
  const left = ok(await rep('GET', `/api/van/calls/${k.id}`)).bills; assert.equal(left.length, 1); assert.equal(left[0].pending, 100);  // old bill 1000 cleared, 500 off the new one
  ok(await rep('POST', `/api/van/calls/${k.id}/checkout`, {}));
  assert.equal((await rep('POST', `/api/van/calls/${k.id}/collect`, { amount: 10 })).status, 409);
  const p = ok(await rep('POST', '/api/van/calls', { customer_id: id.c2 }));
  assert.equal((await rep('POST', `/api/van/calls/${p.id}/checkout`, {})).status, 400);           // why no order?
  const out = ok(await rep('POST', `/api/van/calls/${p.id}/checkout`, { reason: 'stock_enough' })); assert.equal(out.outcome, 'no_order');
  const t = ok(await rep('GET', '/api/van/today')); assert.equal(t.totals.calls, 2); assert.equal(t.totals.collected, 1500); assert.equal(t.stock[0].qty, 170);
  assert.equal(ok(await s.call('GET', '/api/van/calls')).length, 2);
});

test('van.close: unload what is left, hand over cash, shortage stays with the salesman; strike rate', async () => {
  assert.equal((await rep('POST', `/api/van/days/${id.day}/close`, {})).status, 403);
  const cash = await s.ledger('cash');
  assert.equal((await s.call('POST', `/api/van/days/${id.day}/close`, { cash_handed: 2000, to_ledger_id: cash })).status, 400);   // only 1500 with him
  const d = ok(await s.call('POST', `/api/van/days/${id.day}/close`, { cash_handed: 1400, to_ledger_id: cash }));
  assert.equal(d.status, 'closed'); assert.equal(d.short, 100); assert.equal(d.items[0].sold, 30); assert.equal(d.items[0].returned, 170); assert.equal(d.items[0].in_van, 0);
  assert.equal(ok(await s.call('GET', '/api/van/salesmen')).find((x: any) => x.id === id.sm).cash_in_hand, 100);
  assert.equal((await s.call('POST', `/api/van/days/${id.day}/close`, {})).status, 409);
  const perf = ok(await s.call('GET', `/api/van/performance?from=${today}&to=${today}`)).rows.find((x: any) => x.id === id.sm);
  assert.equal(perf.planned, 2); assert.equal(perf.visited, 2); assert.equal(perf.productive, 1); assert.equal(perf.strike, 50); assert.equal(perf.sold, 600); assert.equal(perf.reasons.stock_enough, 1);
});
