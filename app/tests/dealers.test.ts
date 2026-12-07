// DMS-01..04 Dealers: credit-checked dealer orders (office, field, dealer's own link) approved into sales orders; secondary
// sales and dealer stock; target schemes on primary billing with claims settled by credit note; field visits and beat compliance.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { slabFor, dealerStock } from '../server/src/routes/dealers.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const day = (n: number) => new Date(Date.parse(todayIst() + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const DOW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(todayIst() + 'T00:00:00Z').getUTCDay()];

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  const sd = await S.group('sd');
  id.distL = ok(await S.call('POST', '/api/ledgers', { name: 'Kalinga Distributors', group_id: sd, state_code: '27', is_bill_wise: true, credit_limit: 300000, credit_days: 60 })).id;
  id.dealL = ok(await S.call('POST', '/api/ledgers', { name: 'Om Hardware', group_id: sd, state_code: '27', is_bill_wise: true, credit_limit: 100000, credit_days: 30 })).id;
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Paint Works', group_id: await S.group('sc'), state_code: '27' })).id;
  id.paint = ok(await S.call('POST', '/api/items', { name: 'Wall Paint 20L', hsn: '3209', uqc: 'NOS', gst_rate: 18, sale_rate: 2000 })).id;
  id.primer = ok(await S.call('POST', '/api/items', { name: 'Primer 10L', hsn: '3209', uqc: 'NOS', gst_rate: 18, sale_rate: 800 })).id;
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-04-10', party_id: id.sup, ref_no: 'PW-1', lines: [{ item_id: id.paint, qty: 500, rate: 1200 }, { item_id: id.primer, qty: 500, rate: 400 }] }));
  id.ravi = ok(await S.call('POST', '/api/salesmen', { name: 'Ravi', commission_pct: 1, basis: 'billed' })).id;
});
after(async () => { await S.done(); });

test('dms.rules: slab reached and gap to the next; dealer stock and cover', () => {
  const slabs = [{ from: 100000, pct: 1 }, { from: 300000, pct: 2 }];
  assert.deepEqual(slabFor(slabs, 50000), { slab: null, earned: 0, next: { from: 100000, gap: 50000 } });
  assert.deepEqual(slabFor(slabs, 250000), { slab: { from: 100000, pct: 1 }, earned: 2500, next: { from: 300000, gap: 50000 } });
  assert.deepEqual(slabFor(slabs, 400000), { slab: { from: 300000, pct: 2 }, earned: 8000, next: null });
  assert.equal(slabFor([{ from: 50, per_unit: 20 }], 60).earned, 1200);
  assert.deepEqual(dealerStock(10, 50, 30, 1), { closing: 30, cover_days: 30 });
  assert.deepEqual(dealerStock(0, 5, 0, 0), { closing: 5, cover_days: null });
});

test('dms.dealers: set-up under a distributor; hold needs a reason; private link works and can be withdrawn', async () => {
  assert.equal((await S.call('POST', '/api/dealers', { ledger_id: id.sup })).status, 400);
  id.dist = ok(await S.call('POST', '/api/dealers', { ledger_id: id.distL, tier: 'distributor', territory: 'Odisha East', salesman_id: id.ravi, min_order: 5000 })).id;
  assert.equal((await S.call('POST', '/api/dealers', { ledger_id: id.distL })).status, 409);
  id.deal = ok(await S.call('POST', '/api/dealers', { ledger_id: id.dealL, tier: 'dealer', parent_id: id.dist, territory: 'Cuttack' })).id;
  const list = ok(await S.call('GET', '/api/dealers')); const om = list.find((x: any) => x.id === id.deal);
  assert.equal(om.parent, 'Kalinga Distributors'); assert.equal(om.credit.limit, 100000);
  assert.equal((await S.call('PUT', `/api/dealers/${id.deal}`, { status: 'hold' })).status, 400);
  const lk = ok(await S.call('POST', `/api/dealers/${id.dist}/link`, { days: 90 })); assert.match(lk.path, /^#\/dealer\//); d.tok = lk.token;
  const p = ok(await S.call('GET', `/api/portal/dealer/${d.tok}`)); assert.equal(p.dealer, 'Kalinga Distributors'); assert.equal(p.items.length, 2); assert.equal(p.items.find((i: any) => i.name === 'Wall Paint 20L').rate, 2000);
  assert.equal((await S.call('GET', '/api/portal/dealer/' + 'x'.repeat(32))).status, 404);
  const row = (await S.db.query('select token_hash from dealer where id = $1', [id.dist])).rows[0]; assert.notEqual(row.token_hash, d.tok);
});

test('dms.orders: priced, min order, credit check; held order needs the owner; approve makes a sales order', async () => {
  assert.equal((await S.call('POST', `/api/portal/dealer/${d.tok}`, { lines: [{ item_id: id.primer, qty: 2 }] })).status, 400);   // below 5,000 minimum
  const o1 = ok(await S.call('POST', `/api/portal/dealer/${d.tok}`, { lines: [{ item_id: id.paint, qty: 40 }, { item_id: id.primer, qty: 20 }] }));
  assert.equal(o1.number, 'DO/0001'); assert.equal(o1.total, 96000); assert.equal(o1.held, false);
  const o2 = ok(await S.call('POST', '/api/dealer-orders', { dealer_id: id.dist, lines: [{ item_id: id.paint, qty: 110 }] }));
  assert.equal(o2.credit.ok, false); assert.match(o2.credit.reasons[0], /Over credit limit/);   // 96,000 open + 2,20,000 > 3,00,000
  const os = ok(await S.call('GET', '/api/dealer-orders?status=placed')); assert.equal(os.length, 2); o1.id = os.find((x: any) => x.number === 'DO/0001').id; assert.equal(os.find((x: any) => x.number === 'DO/0001').source, 'link');
  const a1 = ok(await S.call('POST', `/api/dealer-orders/${o1.id}/approve`, {})); assert.match(a1.sales_order, /^SO\//);
  const so = (await S.db.query(`select kind, party_ledger_id from trade_doc where id = $1`, [a1.sales_order_id])).rows[0]; assert.deepEqual(so, { kind: 'sales_order', party_ledger_id: id.distL });
  assert.equal((await S.call('POST', `/api/dealer-orders/${o1.id}/approve`, {})).status, 409);
  assert.equal((await S.call('POST', `/api/dealer-orders/${o2.id}/reject`, {})).status, 400);
  ok(await S.call('POST', `/api/dealer-orders/${o2.id}/reject`, { reason: 'Split into two orders' }));
  const p = ok(await S.call('GET', `/api/portal/dealer/${d.tok}`)); assert.deepEqual(p.orders.map((x: any) => x.status).sort(), ['approved', 'rejected']);
  ok(await S.call('PUT', `/api/dealers/${id.deal}`, { status: 'hold', hold_reason: 'Cheque bounced' }));
  const o3 = ok(await S.call('POST', '/api/dealer-orders', { dealer_id: id.deal, lines: [{ item_id: id.primer, qty: 5 }] })); assert.equal(o3.credit.ok, false);
  const a3 = ok(await S.call('POST', `/api/dealer-orders/${o3.id}/approve`, { allow: true })); assert.ok(a3.sales_order);
  ok(await S.call('PUT', `/api/dealers/${id.deal}`, { status: 'active' }));
});

test('dms.secondary: dealer stock = count + billed since - sold since; secondary report', async () => {
  ok(await S.call('PUT', `/api/dealers/${id.dist}/stock-count`, { date: day(-30), lines: [{ item_id: id.paint, qty: 10 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: day(-20), party_id: id.distL, lines: [{ item_id: id.paint, qty: 60, rate: 2000 }, { item_id: id.primer, qty: 100, rate: 800 }] }));
  ok(await S.call('POST', `/api/portal/dealer/${d.tok}/sale`, { date: day(-5), retailer: 'Maa Tarini Stores', lines: [{ item_id: id.paint, qty: 25, value: 55000 }] }));
  ok(await S.call('POST', `/api/dealers/${id.dist}/sales`, { date: day(-2), lines: [{ item_id: id.primer, qty: 40, value: 36000 }] }));
  assert.equal((await S.call('POST', `/api/dealers/${id.dist}/sales`, { date: day(3), lines: [{ item_id: id.primer, qty: 1 }] })).status, 400);
  const st = ok(await S.call('GET', `/api/dealers/${id.dist}/stock`)).items; const paint = st.find((x: any) => x.item === 'Wall Paint 20L'), primer = st.find((x: any) => x.item === 'Primer 10L');
  assert.deepEqual([paint.counted, paint.billed_since, paint.sold_since, paint.closing], [10, 60, 25, 45]);
  assert.deepEqual([primer.counted, primer.billed_since, primer.sold_since, primer.closing], [0, 100, 40, 60]);
  assert.equal(paint.cover_days, 54);   // 45 / (25 / 30)
  const sec = ok(await S.call('GET', '/api/dealer-secondary')); const k = sec.dealers.find((x: any) => x.dealer_id === id.dist);
  assert.equal(k.primary, 200000); assert.equal(k.secondary, 91000); assert.equal(k.entries, 2); assert.equal(k.stock_qty, 105);
});

test('dms.schemes: progress on primary billing; claim after the end; approve; settle by credit note', async () => {
  assert.equal((await S.call('POST', '/api/dealer-schemes', { code: 'Q3', name: 'X', valid_from: day(-40), valid_to: day(-1), slabs: [{ from: 100000, pct: 40 }] })).status, 400);
  id.sch = ok(await S.call('POST', '/api/dealer-schemes', { code: 'FEST26', name: 'Festive target', valid_from: day(-40), valid_to: day(-1), basis: 'value', slabs: [{ from: 100000, pct: 1 }, { from: 150000, pct: 2 }] })).id;
  id.live = ok(await S.call('POST', '/api/dealer-schemes', { code: 'PRIMER', name: 'Primer push', valid_from: day(-40), valid_to: day(30), basis: 'qty', item_ids: [id.primer], slabs: [{ from: 50, per_unit: 10 }] })).id;
  const pr = ok(await S.call('GET', `/api/dealer-schemes/progress?dealer_id=${id.dist}`));
  const fest = pr.find((x: any) => x.code === 'FEST26'), prim = pr.find((x: any) => x.code === 'PRIMER');
  assert.deepEqual([fest.achieved, fest.earned, fest.ended], [200000, 4000, true]); assert.deepEqual([prim.achieved, prim.earned, prim.ended], [100, 1000, false]);
  assert.equal((await S.call('POST', `/api/portal/dealer/${d.tok}/claim`, { scheme_id: id.live })).status, 400);   // still running
  const k = ok(await S.call('POST', `/api/portal/dealer/${d.tok}/claim`, { scheme_id: id.sch })); assert.equal(k.number, 'DC/0001'); assert.equal(k.claimed, 4000);
  assert.equal((await S.call('POST', '/api/dealer-claims', { dealer_id: id.dist, scheme_id: id.sch })).status, 409);
  assert.equal((await S.call('POST', '/api/dealer-claims', { dealer_id: id.deal, scheme_id: id.sch })).status, 400);   // nothing billed to Om Hardware
  assert.equal((await S.call('POST', `/api/dealer-claims/${k.id}/settle`, {})).status, 409);
  assert.equal((await S.call('POST', `/api/dealer-claims/${k.id}/approve`, { amount: 5000 })).status, 400);
  assert.deepEqual(ok(await S.call('POST', `/api/dealer-claims/${k.id}/approve`, {})), { approved: 4000 });
  const st = ok(await S.call('POST', `/api/dealer-claims/${k.id}/settle`, { date: todayIst() })); assert.ok(st.voucher);
  const cl = ok(await S.call('GET', '/api/dealer-claims'))[0]; assert.equal(cl.status, 'settled');
  const bal = (await S.db.query(`select sum(dr - cr)::float b from book_line where ledger_id = (select id from ledger where company_id = $1 and system_code = 'dealer_scheme')`, [S.company])).rows[0].b; assert.equal(bal, 4000);
  const tb = ok(await S.call('GET', `/api/reports/balance-sheet?to=${todayIst()}`)); assert.equal(tb.difference, 0);
});

test('dms.field: check in and out with an order; one open visit at a time; beat compliance', async () => {
  ok(await S.call('POST', '/api/beats', { name: 'Cuttack Road', salesman_id: id.ravi, days: [DOW], customer_ids: [id.distL, id.dealL] }));
  const v1 = ok(await S.call('POST', '/api/field/visits', { salesman_id: id.ravi, dealer_id: id.dist, lat: 20.46, lng: 85.88 }));
  assert.equal((await S.call('POST', '/api/field/visits', { salesman_id: id.ravi, dealer_id: id.deal })).status, 409);
  assert.equal((await S.call('POST', `/api/field/visits/${v1.id}/out`, { outcome: 'no_order' })).status, 400);
  const out = ok(await S.call('POST', `/api/field/visits/${v1.id}/out`, { outcome: 'order', lines: [{ item_id: id.primer, qty: 10 }] })); assert.match(out.order, /^DO\//);
  assert.equal((await S.call('POST', `/api/field/visits/${v1.id}/out`, { outcome: 'order' })).status, 409);
  const bp = ok(await S.call('GET', `/api/field/beat?salesman_id=${id.ravi}`)); assert.equal(bp.plan.length, 2); assert.equal(bp.plan.filter((p: any) => p.visit).length, 1);
  const sm = ok(await S.call('GET', '/api/field/summary')).salesmen.find((x: any) => x.salesman_id === id.ravi);
  assert.deepEqual([sm.visits, sm.productive, sm.orders], [1, 1, 8000]); assert.ok(sm.planned >= 2); assert.ok(sm.compliance > 0);
  const o = ok(await S.call('GET', '/api/dealer-orders?status=placed')).find((x: any) => x.source === 'field'); assert.equal(o.total, 8000);
  const sum = ok(await S.call('GET', '/api/dealers-summary')); assert.equal(sum.dealers, 2); assert.equal(sum.visits, 1); assert.equal(sum.placed, 1);
});
