// SAL-12 Salesmen, beats and commission.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => {
  S = await signedIn('owner');
  const mk = async (k: string, name: string, g: string) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), is_bill_wise: g === 'sd' })).id; };
  await mk('a', 'Shree Traders', 'sd'); await mk('b', 'Laxmi Stores', 'sd'); await mk('c', 'Om Kirana', 'sd'); await mk('bank', 'Beat Bank', 'bank');
  id.svc = ok(await S.call('POST', '/api/items', { name: 'Display service', hsn: '998599', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
});
after(async () => { await S.done(); });

test('salesmen: beats give the customer its salesman; invoices carry it; the day plan lists the route', async () => {
  assert.equal((await S.call('POST', '/api/salesmen', { name: 'X', commission_pct: 60 })).status, 400);
  id.ravi = ok(await S.call('POST', '/api/salesmen', { name: 'Ravi', commission_pct: 2, basis: 'billed' })).id;
  id.sunil = ok(await S.call('POST', '/api/salesmen', { name: 'Sunil', commission_pct: 5, basis: 'collected' })).id;
  assert.equal((await S.call('POST', '/api/salesmen', { name: 'ravi' })).status, 409);
  id.beat = ok(await S.call('POST', '/api/beats', { name: 'Market Road', salesman_id: id.ravi, days: ['Mon', 'Thu', 'xyz'], customer_ids: [id.a, id.b] })).id;
  ok(await S.call('PUT', `/api/ledgers/${id.c}`, { name: 'Om Kirana', group_id: await S.group('sd'), is_bill_wise: true, salesman_id: id.sunil }));
  const beats = ok(await S.call('GET', '/api/beats')); const bt = beats.find((x: any) => x.id === id.beat);
  assert.deepEqual(bt.days, ['mon', 'thu']); assert.equal(bt.customers.length, 2);
  const s1 = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-11-02', party_id: id.a, lines: [{ item_id: id.svc, qty: 10, rate: 1000 }] }));
  const s2 = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-11-05', party_id: id.c, lines: [{ item_id: id.svc, qty: 20, rate: 1000 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-11-06', party_id: id.b, salesman_id: 'none', lines: [{ item_id: id.svc, qty: 1, rate: 1000 }] }));
  id.s1 = s1.id; id.s2 = s2.id;
  const sm = (await S.db.query('select number, salesman_id from voucher where id = any($1) order by number', [[s1.id, s2.id]])).rows;
  assert.deepEqual(sm.map((x: any) => x.salesman_id).sort(), [id.ravi, id.sunil].sort());
  const plan = ok(await S.call('GET', '/api/beats/plan?on=2026-12-03'));   // a Thursday
  const mr = plan.beats.find((x: any) => x.id === id.beat); assert.equal(plan.day, 'thu');
  assert.equal(mr.customers.find((x: any) => x.name === 'Shree Traders').balance, 10000);
  assert.equal(ok(await S.call('GET', '/api/beats/plan?on=2026-12-01')).beats.some((x: any) => x.id === id.beat), false);
});

test('salesmen: commission on sales less returns, or on money collected; posted once per period', async () => {
  const num = (await S.db.query('select number from voucher where id = $1', [id.s2])).rows[0].number;
  ok(await S.call('POST', '/api/returns', { against_id: id.s1, date: '2026-11-10', reason: 'Damaged', lines: [{ line_no: 1, qty: 2 }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-11-20', lines: [{ ledger_id: id.bank, dr: 6000 }, { ledger_id: id.c, cr: 6000, bills: [{ ref_type: 'against', bill_name: num, amount: 6000 }] }] }));
  const r = ok(await S.call('GET', '/api/salesmen/commission?from=2026-11-01&to=2026-11-30'));
  const ravi = r.rows.find((x: any) => x.id === id.ravi), sunil = r.rows.find((x: any) => x.id === id.sunil);
  assert.equal(ravi.sales, 10000); assert.equal(ravi.returns, 2000); assert.equal(ravi.commission, 160);
  assert.equal(sunil.collected, 6000); assert.equal(sunil.base, 6000); assert.equal(sunil.commission, 300);
  const p = ok(await S.call('POST', `/api/salesmen/${id.ravi}/commission/post`, { from: '2026-11-01', to: '2026-11-30' }));
  assert.equal(p.amount, 160);
  assert.equal((await S.call('POST', `/api/salesmen/${id.ravi}/commission/post`, { from: '2026-11-15', to: '2026-12-15' })).status, 409);
  const bal = (await S.db.query(`select sum(bl.cr - bl.dr)::float b from book_line bl join ledger l on l.id = bl.ledger_id where l.name = 'Ravi (Commission)' and l.company_id = $1`, [S.company])).rows[0].b;
  assert.equal(bal, 160);
  assert.equal(ok(await S.call('GET', '/api/salesmen/commission?from=2026-11-01&to=2026-11-30')).rows.find((x: any) => x.id === id.ravi).posted.length, 1);
});
