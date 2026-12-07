// VMS-08 Early-payment discounts: offers only for bills far enough from due, not held; discount = bill × rate × days / 365;
// approval pays the bill less the discount, books the discount as income and puts the payment in an e-payment batch; budget; decline.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { discountOf } from '../server/src/vms/earlypay.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, any> = {}; let ck = '';
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const T = todayIst(); const day = (n: number) => new Date(Date.parse(T + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const V = async (m: string, u: string, p?: any) => { const r = await S.app.inject({ method: m as any, url: u, payload: p, headers: { cookie: ck } }); return { status: r.statusCode, body: JSON.parse(r.body || 'null') }; };
const bill = (name: string, due: string, amount: number) => S.call('POST', '/api/vouchers', { type: 'journal', date: day(-5), narration: `Bill ${name}`,
  lines: [{ ledger_id: id.exp, dr: amount }, { ledger_id: id.sup, cr: amount, bills: [{ ref_type: 'new', bill_name: name, due_date: due, amount }] }] });

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'EPD Bank', group_id: await S.group('bank'), opening: 1000000, opening_dc: 'Dr', bank: { acno: '50200012345678', ifsc: 'HDFC0001234' } })).id;
  id.exp = ok(await S.call('POST', '/api/ledgers', { name: 'EPD Purchases', group_id: await S.group('pur') })).id;
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Swift Packaging', group_id: await S.group('sc'), is_bill_wise: true, bank: { acno: '11112222333', ifsc: 'SBIN0001111' } })).id;
  ok(await bill('SP-1', day(40), 100000)); ok(await bill('SP-2', day(3), 5000)); ok(await bill('SP-3', day(30), 60000));
  const inv = ok(await S.call('POST', '/api/vendor-logins', { ledger_id: id.sup, email: 'ac@swift.in', name: 'Accounts' })); ok(await S.call('POST', `/api/vp/invite/${inv.invite_token}`, { password: 'SwiftPay@2026x' }));
  const lg = await S.app.inject({ method: 'POST', url: '/api/vp/login', payload: { email: 'ac@swift.in', password: 'SwiftPay@2026x' } }); ck = String(lg.headers['set-cookie']).split(';')[0];
});
after(async () => { await S.done(); });

test('vms08.rules: discount by days early at the yearly rate; too close to due gets none', () => {
  assert.deepEqual(discountOf(100000, 18, '2026-12-08', '2027-01-17', 7), { days: 40, discount: 1972.6, net: 98027.4 });
  assert.equal(discountOf(5000, 18, '2026-12-08', '2026-12-11', 7), null);
});

test('vms08.flow: off until switched on; supplier asks; approval pays net, books discount, e-payment batch; budget; decline', async () => {
  assert.equal(ok(await V('GET', '/api/vp/early-pay')).offers.length, 0);
  assert.equal((await S.call('PUT', '/api/vms/early-pay/settings', { active: true, apr: 18, min_days: 7 })).status, 400);         // no bank
  ok(await S.call('PUT', '/api/vms/early-pay/settings', { active: true, apr: 18, min_days: 7, bank_ledger_id: id.bank, monthly_budget: 120000 }));
  const o = ok(await V('GET', '/api/vp/early-pay')); assert.deepEqual(o.offers.map((x: any) => x.bill_name), ['SP-1', 'SP-3']);  // SP-2 due in 3 days
  assert.equal(o.offers[0].discount, 1972.6);
  const r1 = ok(await V('POST', '/api/vp/early-pay', { bill_name: 'SP-1' })); assert.equal(r1.days, 40);
  assert.equal((await V('POST', '/api/vp/early-pay', { bill_name: 'SP-1' })).status, 400);                                     // already asked
  assert.equal((await V('POST', '/api/vp/early-pay', { bill_name: 'SP-2' })).status, 400);
  const r3 = ok(await V('POST', '/api/vp/early-pay', { bill_name: 'SP-3', pay_on: day(2) })); assert.equal(r3.days, 28);
  const list = ok(await S.call('GET', '/api/vms/early-pay')); assert.equal(list.summary.waiting, 2);
  const q1 = list.requests.find((r: any) => r.bill_name === 'SP-1');
  const ap = ok(await S.call('POST', `/api/vms/early-pay/${q1.id}/approve`, {})); assert.equal(ap.net, 98027.4); assert.equal(ap.discount, 1972.6); assert.ok(ap.batch);
  const disc = (await S.db.query(`select sum(vl.cr)::float cr from voucher_line vl join ledger l on l.id = vl.ledger_id where l.company_id = $1 and l.name = 'Early Payment Discount'`, [S.company])).rows[0];
  assert.equal(disc.cr, 1972.6);
  const pend = ok(await S.call('GET', `/api/ledgers/${id.sup}/pending-bills`)); assert.ok(!(pend.bills ?? pend).some((b: any) => b.bill_name === 'SP-1'));
  // SP-3 would take this month past the budget of ₹1.2 lakh (98,027 already paid early)
  const q3 = list.requests.find((r: any) => r.bill_name === 'SP-3');
  if (day(2).slice(0, 7) === T.slice(0, 7)) assert.match((await S.call('POST', `/api/vms/early-pay/${q3.id}/approve`, {})).body.error, /budget/);
  assert.equal((await S.call('POST', `/api/vms/early-pay/${q3.id}/decline`, {})).status, 400);
  ok(await S.call('POST', `/api/vms/early-pay/${q3.id}/decline`, { reason: 'Funds kept for MSME payments this month' }));
  const mine = ok(await V('GET', '/api/vp/early-pay')).requests; assert.equal(mine.find((r: any) => r.bill_name === 'SP-1').status, 'paid'); assert.equal(mine.find((r: any) => r.bill_name === 'SP-3').reason, 'Funds kept for MSME payments this month');
  assert.deepEqual(ok(await V('GET', '/api/vp/early-pay')).offers.map((x: any) => x.bill_name), ['SP-3']);                         // declined: may ask again
  const s = ok(await S.call('GET', '/api/vms/early-pay')).summary; assert.equal(s.discount, 1972.6); assert.equal(s.avg_days, 40);
});
