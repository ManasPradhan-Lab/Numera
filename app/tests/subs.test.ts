// SUB-01..04 Subscriptions: pricing and period arithmetic; plans, coupons; billing runs (advance, arrears, calendar part
// period, setup fee, coupon cycles, one invoice per customer, renewal with escalation, end of term); pause and resume;
// upgrade with a part-period invoice, downgrade and cancel with GST credit notes.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { addDays, addMonths, daysIn, periodOf, planAmount, nextPeriod, r2 } from '../server/src/subs/calc.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const T = todayIst();
const sub = async (k: string) => ok(await S.call('GET', `/api/subs/${id[k]}`));
const invoices = (s: any) => s.bills.filter((b: any) => b.kind === 'invoice');

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  for (const [k, n] of [['c1', 'Mehta Diagnostics'], ['c2', 'Patil Logistics'], ['c3', 'Rao Textiles'], ['c4', 'Iyer Foods'], ['c5', 'Nair Clinic']])
    id[k] = ok(await S.call('POST', '/api/ledgers', { name: n, group_id: await S.group('sd'), state_code: '27', is_bill_wise: true })).id;
  id.svc = ok(await S.call('POST', '/api/items', { name: 'Software Subscription', hsn: '997331', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
  id.amcItem = ok(await S.call('POST', '/api/items', { name: 'Annual Maintenance Service', hsn: '998719', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
  id.goods = ok(await S.call('POST', '/api/items', { name: 'Router', hsn: '8517', uqc: 'NOS', gst_rate: 18 })).id;
});
after(async () => { await S.done(); });

test('subs01.rules: tiers, calendar and anniversary periods, part periods', () => {
  const tiers = [{ upto: 10, price: 100 }, { upto: 50, price: 80 }, { upto: null, price: 60 }];
  assert.equal(planAmount({ pricing: 'tiered', price: 0, tiers, period_months: 1 }, 60), 4800);
  assert.equal(planAmount({ pricing: 'volume', price: 0, tiers, period_months: 1 }, 60), 3600);
  assert.equal(planAmount({ pricing: 'volume', price: 0, tiers, period_months: 1 }, 30), 2400);
  assert.equal(planAmount({ pricing: 'per_unit', price: 1000, tiers: [], period_months: 1 }, 5), 5000);
  assert.deepEqual(periodOf('2026-05-15', '2026-05-15', 3, 'calendar'), { from: '2026-04-01', to: '2026-06-30' });
  assert.deepEqual(periodOf('2027-02-10', '2026-05-15', 3, 'calendar'), { from: '2027-01-01', to: '2027-03-31' });
  assert.deepEqual(periodOf('2027-02-10', '2026-05-15', 6, 'calendar'), { from: '2026-10-01', to: '2027-03-31' });
  assert.deepEqual(periodOf('2026-07-01', '2026-07-01', 12, 'calendar'), { from: '2026-04-01', to: '2027-03-31' });
  assert.deepEqual(periodOf('2026-02-28', '2026-01-31', 1, 'anniversary'), { from: '2026-02-28', to: '2026-03-30' });
  assert.deepEqual(periodOf('2026-09-20', '2026-07-01', 1, 'anniversary'), { from: '2026-09-01', to: '2026-09-30' });
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28');
  const base = { anchor_date: '2026-07-01', period_months: 12, align: 'calendar' as const, bill_timing: 'advance' as const, billed_until: '2026-07-01', term_end: null, auto_renew: true, pause_from: null, cancel_at: null };
  const p = nextPeriod(base)!; assert.equal(p.to, '2027-03-31'); assert.equal(p.part, true); assert.equal(p.date, '2026-07-01');
  assert.equal(nextPeriod({ ...base, align: 'anniversary', period_months: 1, bill_timing: 'arrears' })!.date, '2026-08-01');
  assert.equal(nextPeriod({ ...base, align: 'anniversary', period_months: 1, cancel_at: '2026-07-01' }), null);
});


test('subs01.catalogue: plans, add-ons, bands, coupons; checks', async () => {
  assert.match((await S.call('POST', '/api/subs/plans', { code: 'X', name: 'Bad', item_id: id.goods, period_months: 1, price: 10 })).body.error, /goods/);
  assert.match((await S.call('POST', '/api/subs/plans', { code: 'X', name: 'Bad', item_id: id.svc, period_months: 2, price: 10 })).body.error, /period/);
  assert.match((await S.call('POST', '/api/subs/plans', { code: 'X', name: 'Bad', item_id: id.svc, period_months: 1, pricing: 'tiered', tiers: [{ upto: 10, price: 5 }, { upto: 10, price: 4 }] })).body.error, /same upper limit/);
  id.crm = ok(await S.call('POST', '/api/subs/plans', { code: 'crm-std', name: 'CRM Standard', item_id: id.svc, period_months: 1, pricing: 'per_unit', price: 1000, setup_fee: 5000, unit_name: 'users' })).id;
  id.sms = ok(await S.call('POST', '/api/subs/plans', { code: 'SMS', name: 'SMS Pack', kind: 'addon', item_id: id.svc, period_months: 1, price: 500 })).id;
  id.amc = ok(await S.call('POST', '/api/subs/plans', { code: 'AMC-Y', name: 'Server AMC', item_id: id.amcItem, period_months: 12, price: 60000 })).id;
  id.api = ok(await S.call('POST', '/api/subs/plans', { code: 'API', name: 'API Calls', item_id: id.svc, period_months: 1, pricing: 'volume', tiers: [{ upto: 10, price: 100 }, { upto: null, price: 80 }], trial_days: 14, unit_name: 'lakh calls' })).id;
  assert.equal((await S.call('POST', '/api/subs/plans', { code: 'SMS', name: 'Dup', item_id: id.svc, period_months: 1, price: 1 })).status, 400);
  ok(await S.call('POST', '/api/subs/coupons', { code: 'welcome 10', kind: 'percent', value: 10, cycles: 2 }));
  assert.equal((await S.call('POST', '/api/subs/coupons', { code: 'BIG', kind: 'percent', value: 120 })).status, 400);
  const plans = ok(await S.call('GET', '/api/subs/plans')); assert.equal(plans.length, 4); assert.equal(plans.find((p: any) => p.code === 'CRM-STD').sac, '997331');
  assert.equal(ok(await S.call('GET', '/api/subs/coupons'))[0].code, 'WELCOME10');
});

test('subs02.create: subscriptions with terms, trial, coupon; checks', async () => {
  assert.match((await S.call('POST', '/api/subs', { customer_id: id.c1, start_date: '2026-07-01', lines: [{ plan_id: id.sms }] })).body.error, /at least one plan/);
  assert.match((await S.call('POST', '/api/subs', { customer_id: id.c1, start_date: '2026-07-01', lines: [{ plan_id: id.crm, qty: 1 }, { plan_id: id.amc }] })).body.error, /yearly/);
  assert.match((await S.call('POST', '/api/subs', { customer_id: id.svc, start_date: '2026-07-01', lines: [{ plan_id: id.crm }] })).body.error, /customer/);
  const a = ok(await S.call('POST', '/api/subs', { customer_id: id.c1, start_date: '2026-07-01', lines: [{ plan_id: id.crm, qty: 5 }, { plan_id: id.sms }], term_months: 12, escalation_pct: 10, coupon_code: 'welcome10', ref_no: 'PO-77' }));
  id.A = a.id; assert.equal(a.number, 'SUB/0001'); assert.equal(a.term_end, '2027-06-30');
  id.B = ok(await S.call('POST', '/api/subs', { customer_id: id.c1, start_date: '2026-07-01', lines: [{ plan_id: id.amc }], align: 'calendar' })).id;
  id.D = ok(await S.call('POST', '/api/subs', { customer_id: id.c3, start_date: '2026-04-01', lines: [{ plan_id: id.crm, qty: 2, price: 1000 }], term_months: 3, escalation_pct: 10 })).id;
  id.E = ok(await S.call('POST', '/api/subs', { customer_id: id.c2, start_date: '2026-04-01', lines: [{ plan_id: id.sms }, { plan_id: id.crm, qty: 1 }], term_months: 3, auto_renew: false, trial: false })).id;
  id.F = ok(await S.call('POST', '/api/subs', { customer_id: id.c4, start_date: '2026-08-01', lines: [{ plan_id: id.sms }, { plan_id: id.crm, qty: 1, price: 0 }] })).id;
  id.G = ok(await S.call('POST', '/api/subs', { customer_id: id.c5, start_date: '2026-08-01', lines: [{ plan_id: id.crm, qty: 1 }], bill_timing: 'arrears' })).id;
  const h = ok(await S.call('POST', '/api/subs', { customer_id: id.c2, start_date: addDays(T, -3), lines: [{ plan_id: id.api, qty: 12 }] })); id.H = h.id; assert.equal(h.trial_end, addDays(T, 10));
  const l = ok(await S.call('GET', '/api/subs')); assert.equal(l.list.length, 7); assert.equal(l.summary.trial, 1);
  assert.equal(l.list.find((s: any) => s.id === id.H).status, 'trial');
});

test('subs03.billing: preview, consolidated first invoice, setup fee, coupon, calendar part year, renewal, end of term, arrears', async () => {
  const pv = ok(await S.call('GET', '/api/subs/billing/preview?upto=2026-07-31'));
  const first = pv.invoices.find((i: any) => i.customer === 'Mehta Diagnostics' && i.date === '2026-07-01');
  const partYear = r2(60000 * daysIn('2026-07-01', '2027-03-31') / daysIn('2026-04-01', '2027-03-31'));
  assert.equal(first.amount, r2(4950 + 5000 + partYear)); assert.deepEqual(first.subscriptions.sort(), ['SUB/0001', 'SUB/0002']);
  assert.ok(pv.invoices.some((i: any) => i.renewals.length));           // D renews on 1 Jul
  const r = ok(await S.call('POST', '/api/subs/billing/run', { upto: '2026-07-31' })); assert.equal(r.errors.length, 0, JSON.stringify(r.errors));
  assert.equal(ok(await S.call('POST', '/api/subs/billing/run', { upto: '2026-07-31' })).invoices.length, 0);   // nothing twice
  const A = await sub('A'), B = await sub('B'); assert.equal(invoices(A).length, 1); assert.equal(invoices(A)[0].voucher_id, invoices(B)[0].voucher_id);
  assert.ok(Math.abs(invoices(A)[0].total - first.amount * 1.18) <= 1);   // total rounded to the rupee
  const v = ok(await S.call('GET', `/api/vouchers/${invoices(A)[0].voucher_id}`)); assert.equal(v.ref_no ?? null, null);   // two subscriptions: no single PO
  const D = await sub('D'); assert.equal(invoices(D).length, 4); assert.equal(invoices(D)[0].amount, 2200); assert.equal(D.term_end, '2026-09-30');
  assert.ok(D.events.some((e: any) => e.kind === 'renewed' && e.detail.prices[0].to === 1100));
  const E = await sub('E'); assert.equal(invoices(E).length, 3); assert.equal(E.status, 'expired'); assert.equal(invoices(E).at(-1).amount, 6500);   // setup on the first
  ok(await S.call('POST', '/api/subs/billing/run', { upto: '2026-08-31' }));
  assert.match((await S.call('POST', `/api/subs/${id.F}/pause`, { from: '2026-08-15' })).body.error, /billed till/);
  ok(await S.call('POST', `/api/subs/${id.F}/pause`, { from: '2026-09-01' }));
  const A2 = await sub('A'); assert.equal(invoices(A2)[0].amount, 4950); assert.equal(invoices(A2)[0].date, '2026-08-01');   // 2nd coupon bill
  const G = await sub('G'); assert.equal(invoices(G).length, 0);
  ok(await S.call('POST', '/api/subs/billing/run', { upto: '2026-09-01' }));
  const G2 = await sub('G'); assert.equal(invoices(G2).length, 1); assert.equal(invoices(G2)[0].date, '2026-09-01'); assert.equal(invoices(G2)[0].amount, 6000);   // Aug in arrears + setup
  assert.equal(invoices(await sub('A'))[0].amount, 5500);              // coupon used up
});

test('subs02.pause: pause after the billed period, nothing billed while paused, resume restarts the periods', async () => {
  ok(await S.call('POST', '/api/subs/billing/run', { upto: '2026-10-09' }));
  let F = await sub('F'); assert.equal(invoices(F).length, 1, JSON.stringify(F.bills) + JSON.stringify(F.events)); assert.equal(F.status, 'paused');
  ok(await S.call('POST', `/api/subs/${id.F}/resume`, { on: '2026-10-10' }));
  ok(await S.call('POST', '/api/subs/billing/run', { upto: '2026-10-15' }));
  F = await sub('F'); assert.equal(invoices(F).length, 2); assert.equal(invoices(F)[0].date, '2026-10-10'); assert.equal(invoices(F)[0].amount, 500); assert.equal(F.status, 'active');
  assert.equal(invoices(F)[0].lines[0].to, '2026-11-09');
});

test('subs04.change: upgrade charges the rest of the period, downgrade gives a GST credit note, cancel with credit', async () => {
  const C = ok(await S.call('POST', '/api/subs', { customer_id: id.c2, start_date: addDays(T, -10), lines: [{ plan_id: id.crm, qty: 2 }, { plan_id: id.sms }] })); id.C = C.id;
  ok(await S.call('POST', '/api/subs/billing/run', { upto: T }));
  const c0 = await sub('C'); assert.equal(invoices(c0).length, 1); const end = addDays(addMonths(addDays(T, -10), 1), -1);
  const up = ok(await S.call('POST', `/api/subs/${id.C}/change`, { lines: [{ plan_id: id.crm, qty: 4 }, { plan_id: id.sms }] }));
  const extra = r2(2000 * daysIn(T, end) / daysIn(addDays(T, -10), end)); assert.ok(up.invoice); assert.ok(Math.abs(up.invoice.total - extra * 1.18) <= 1, `${up.invoice.total} vs ${extra * 1.18}`);
  assert.equal(up.credits.length, 0);
  const down = ok(await S.call('POST', `/api/subs/${id.C}/change`, { lines: [{ plan_id: id.crm, qty: 1 }] }));  // 4 -> 1 and SMS dropped
  assert.equal(down.invoice, null); assert.ok(down.credits.length >= 1);
  const c1 = await sub('C'); assert.equal(c1.lines.filter((l: any) => !l.to_date).length, 1);
  assert.ok(c1.bills.some((b: any) => b.kind === 'credit' && b.amount < 0));
  const f = daysIn(T, end) / daysIn(addDays(T, -10), end); const cr = c1.bills.filter((b: any) => b.kind === 'credit').reduce((a: number, b: any) => a + b.amount, 0);
  assert.ok(Math.abs(cr + 3500 * f) < 1, `credit ${cr} vs ${-3500 * f}`);   // 3 of 4 users and the SMS pack, for the days left
  assert.match((await S.call('POST', `/api/subs/${id.C}/change`, { lines: [{ plan_id: id.crm, qty: 1 }] })).body.error, /Nothing changes/);
  // cancel A now: billed ahead, so a credit is asked for
  ok(await S.call('POST', '/api/subs/billing/run', { upto: T }));
  assert.match((await S.call('POST', `/api/subs/${id.A}/cancel`, { reason: 'Moved to another product' })).body.error, /credit note/);
  const can = ok(await S.call('POST', `/api/subs/${id.A}/cancel`, { reason: 'Moved to another product', credit: true }));
  assert.equal(can.from, T); assert.ok(can.credits.length === 1 || addDays(T, 0) === (await sub('A')).billed_until);
  const A = await sub('A'); assert.equal(A.status, 'cancelled'); assert.equal(A.auto_renew, false);
  assert.equal(ok(await S.call('POST', '/api/subs/billing/run', { upto: T })).invoices.filter((i: any) => i.subscriptions.includes('SUB/0001')).length, 0);
  // trial converts on request
  ok(await S.call('POST', `/api/subs/${id.H}/convert`, {})); assert.equal((await sub('H')).status, 'active');
});
