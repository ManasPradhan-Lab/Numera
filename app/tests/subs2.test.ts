// SUB-05..08 Subscriptions: usage and meter billing; renewal worklist, quotation, reminders; mandates, collections, dunning;
// revenue recognition with month-end true-up journals.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { usageAmount, addDays, daysIn, r2 } from '../server/src/subs/calc.ts';
import { deferredPart } from '../server/src/subs/revrec.ts';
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
  for (const [k, n] of [['c1', 'Joshi Labs'], ['c2', 'Kulkarni Prints'], ['c3', 'Desai Retail'], ['c4', 'Bose Hotels']])
    id[k] = ok(await S.call('POST', '/api/ledgers', { name: n, group_id: await S.group('sd'), state_code: '27', is_bill_wise: true, contact: { phone: '98200 12345', email: 'accounts@example.in' } })).id;
  id.svc = ok(await S.call('POST', '/api/items', { name: 'Cloud Service', hsn: '997331', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
  id.base = ok(await S.call('POST', '/api/subs/plans', { code: 'BASE', name: 'Base Plan', item_id: id.svc, period_months: 1, price: 2000 })).id;
  id.api = ok(await S.call('POST', '/api/subs/plans', { code: 'API', name: 'API Calls', kind: 'addon', item_id: id.svc, period_months: 1, pricing: 'metered', price: 2, included_units: 1000, min_charge: 500, unit_name: 'calls' })).id;
  id.copy = ok(await S.call('POST', '/api/subs/plans', { code: 'COPY', name: 'Copier Rental Copies', item_id: id.svc, period_months: 1, pricing: 'metered', meter: true, price: 0.5, included_units: 2000, min_charge: 300, unit_name: 'copies' })).id;
  id.year = ok(await S.call('POST', '/api/subs/plans', { code: 'YEAR', name: 'Annual Licence', item_id: id.svc, period_months: 12, price: 120000 })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'HDFC Current', group_id: await S.group('bank'), opening: 500000, opening_dc: 'Dr' })).id;
});
after(async () => { await S.done(); });

test('subs05.rules: units above those included, bands, minimum charge', () => {
  const p = { pricing: 'metered' as const, price: 2, tiers: [], period_months: 1, included_units: 1000, min_charge: 500 };
  assert.deepEqual(usageAmount(p, 3500), { billable: 2500, amount: 5000 });
  assert.deepEqual(usageAmount(p, 1100), { billable: 100, amount: 500 });          // minimum
  assert.equal(usageAmount({ ...p, tiers: [{ upto: 1000, price: 2 }, { upto: null, price: 1 }] }, 3500).amount, 3500);   // 1000×2 + 1500×1
  assert.equal(usageAmount(p, 3500, 0.5).billable, 3000);                          // half a period: half the units included
  assert.equal(deferredPart(36500, '2026-10-01', '2027-09-30', '2026-10-31'), r2(36500 * 334 / 365));
});

test('subs05.usage: units and meter readings, billed after the period, closed once billed, CSV import', async () => {
  assert.match((await S.call('POST', '/api/subs', { customer_id: id.c1, start_date: '2026-08-01', lines: [{ plan_id: id.base }, { plan_id: id.api, qty: 5 }] })).body.error, /usage: quantity is 1/);
  id.M = ok(await S.call('POST', '/api/subs', { customer_id: id.c1, start_date: '2026-08-01', lines: [{ plan_id: id.base }, { plan_id: id.api }] })).id;
  id.N = ok(await S.call('POST', '/api/subs', { customer_id: id.c2, start_date: '2026-08-01', lines: [{ plan_id: id.copy }], bill_timing: 'arrears' })).id;
  ok(await S.call('POST', '/api/subs/usage', { subscription_id: id.M, plan_id: id.api, on_date: '2026-08-10', qty: 2000 }));
  ok(await S.call('POST', '/api/subs/usage', { subscription_id: id.M, plan_id: id.api, on_date: '2026-08-25', qty: 1500 }));
  assert.match((await S.call('POST', '/api/subs/usage', { subscription_id: id.M, plan_id: id.base, on_date: '2026-08-25', qty: 1 })).body.error, /not charged on usage/);
  assert.equal(ok(await S.call('POST', '/api/subs/usage', { subscription_id: id.N, plan_id: id.copy, on_date: '2026-08-01', reading: 10000 })).qty, 0);   // first reading
  assert.equal(ok(await S.call('POST', '/api/subs/usage', { subscription_id: id.N, plan_id: id.copy, on_date: '2026-08-31', reading: 11500 })).qty, 1500);
  assert.match((await S.call('POST', '/api/subs/usage', { subscription_id: id.N, plan_id: id.copy, on_date: '2026-09-15', reading: 11000 })).body.error, /below the last/);
  const imp = ok(await S.call('POST', '/api/subs/usage/import', { rows: [{ subscription: 'SUB/0002', plan: 'copy', date: '30-09-2026', reading: 14500 }, { subscription: 'SUB/0099', plan: 'COPY', date: '2026-09-30', qty: 1 }] }));
  assert.equal(imp.saved, 1); assert.match(imp.errors[0].error, /No subscription/);
  ok(await S.call('POST', '/api/subs/billing/run', { upto: '2026-08-31' }));
  let M = await sub('M'); assert.equal(invoices(M).length, 1); assert.equal(invoices(M)[0].amount, 2000);     // August base only
  ok(await S.call('POST', '/api/subs/billing/run', { upto: '2026-10-01' }));
  M = await sub('M'); const sep = invoices(M).find((b: any) => b.date === '2026-09-01'); assert.equal(sep.amount, 2000 + 5000);    // September base + August usage
  assert.ok(sep.lines.some((l: any) => l.what === 'usage' && l.from === '2026-08-01' && l.to === '2026-08-31'));
  const oct = invoices(M).find((b: any) => b.date === '2026-10-01'); assert.equal(oct.amount, 2000 + 500);   // no September calls: minimum charge
  const N = await sub('N'); assert.deepEqual(invoices(N).map((b: any) => [b.date, b.amount]), [['2026-10-01', 500], ['2026-09-01', 300]]);   // Sep 3000 copies; Aug 1500 → minimum
  assert.match((await S.call('POST', '/api/subs/usage', { subscription_id: id.M, plan_id: id.api, on_date: '2026-08-20', qty: 5 })).body.error, /billed till/);
  const u = ok(await S.call('GET', `/api/subs/usage?subscription_id=${id.N}`)); assert.equal(u.length, 3); assert.ok(u.every((x: any) => x.billed));
});

test('subs06.renewals: worklist with value after the rise, quotation, reminder, note, not renewing at risk', async () => {
  id.R = ok(await S.call('POST', '/api/subs', { customer_id: id.c3, start_date: addDays(addDays(T, 40), -365), lines: [{ plan_id: id.base, price: 2000 }], term_months: 12, escalation_pct: 10, notice_days: 30 })).id;
  id.R2 = ok(await S.call('POST', '/api/subs', { customer_id: id.c3, start_date: addDays(addDays(T, 20), -365), lines: [{ plan_id: id.base }], term_months: 12, auto_renew: false })).id;
  const w = ok(await S.call('GET', '/api/subs/renewals?days=90')); const r = w.list.find((x: any) => x.id === id.R);
  assert.equal(r.value, 26400); assert.equal(r.stage, 'renews'); assert.equal(r.days_left, 39);
  assert.equal(w.list.find((x: any) => x.id === id.R2).stage, 'not_renewing'); assert.equal(w.summary.at_risk, 24000);
  const q = ok(await S.call('POST', `/api/subs/${id.R}/renewal-quote`, {})); assert.match(q.number, /QT/);
  const qd = (await S.db.query(`select doc from trade_doc where id = $1`, [q.id])).rows[0]; assert.ok(qd);
  const wa = ok(await S.call('POST', `/api/subs/${id.R}/remind`, { channel: 'whatsapp' })); assert.match(wa.link, /^https:\/\/wa\.me\/919820012345\?text=/); assert.match(wa.body, /26,400\.00/);
  assert.match((await S.call('POST', `/api/subs/${id.R}/remind`, { channel: 'email' })).body.error, /mail server/);
  ok(await S.call('POST', `/api/subs/${id.R}/renewal-note`, { note: 'Wants 2 more users from renewal' }));
  const w2 = ok(await S.call('GET', '/api/subs/renewals?days=90')).list.find((x: any) => x.id === id.R); assert.equal(w2.stage, 'quoted'); assert.equal(w2.last_reminder.channel, 'whatsapp'); assert.equal(w2.note, 'Wants 2 more users from renewal');
});

test('subs08.revrec: deferred revenue true-up journals by month end; report and waterfall', async () => {
  id.Y = ok(await S.call('POST', '/api/subs', { customer_id: id.c4, start_date: '2026-10-01', lines: [{ plan_id: id.year }] })).id;
  ok(await S.call('POST', '/api/subs/billing/run', { upto: '2026-10-01' }));
  assert.match((await S.call('POST', '/api/subs/revrec/post', { month_end: '2026-10-31' })).body.error, /Switch on/);
  const set = ok(await S.call('PUT', '/api/subs/revrec/settings', { revrec: true })); assert.ok(set.deferred_ledger_id);
  const rep = ok(await S.call('GET', '/api/subs/revrec?on=2026-10-31')); const y = rep.list.find((x: any) => x.subscription_id === id.Y);
  assert.equal(y.deferred, r2(120000 * 334 / 365)); assert.equal(y.recognised, r2(120000 - y.deferred));
  assert.equal(rep.waterfall[0].month, '2026-11'); assert.ok(Math.abs(rep.waterfall[0].amount - 120000 * 30 / 365) < 1);
  const p1 = ok(await S.call('POST', '/api/subs/revrec/post', { month_end: '2026-10-31' })); assert.equal(p1.deferred, rep.totals.deferred); assert.ok(p1.voucher);
  assert.match((await S.call('POST', '/api/subs/revrec/post', { month_end: '2026-10-31' })).body.error, /already posted/);
  const bal = async () => (await S.db.query(`select coalesce(sum(vl.cr - vl.dr),0)::float b from voucher_line vl join voucher v on v.id = vl.voucher_id join ledger l on l.id = vl.ledger_id where l.company_id = $1 and l.system_code = 'sub_deferred' and v.status = 'posted'`, [S.company])).rows[0].b;
  assert.equal(r2(await bal()), rep.totals.deferred);
  const rep2 = ok(await S.call('GET', '/api/subs/revrec?on=2026-11-30')); const p2 = ok(await S.call('POST', '/api/subs/revrec/post', { month_end: '2026-11-30' }));
  assert.equal(r2(await bal()), rep2.totals.deferred); assert.ok(p2.change < 0);                    // a month of the licence is now income
  assert.equal(rep2.list.find((x: any) => x.subscription_id === id.Y).deferred, r2(120000 * 304 / 365));
  assert.ok(rep.unbilled.length === 0 || rep.unbilled.every((u: any) => u.amount > 0));
});

test('subs07.collect: mandate register, open invoices, receipt by mandate, dunning reminders then pause', async () => {
  assert.match((await S.call('POST', '/api/subs/mandates', { customer_id: id.c1, kind: 'upi_autopay', reference: 'UPI-MND-1', start_date: '2026-08-01', max_amount: 200000 })).body.error, /1,00,000/);
  const m = ok(await S.call('POST', '/api/subs/mandates', { customer_id: id.c1, kind: 'enach', reference: 'HDFC7000000012345', bank: 'HDFC Bank', start_date: '2026-08-01', max_amount: 50000 }));
  assert.equal((await sub('M')).mandate_id, m.id);
  const col = ok(await S.call('GET', `/api/subs/collections?on=${T}`)); const mine = col.list.filter((x: any) => x.customer_id === id.c1);
  assert.ok(mine.length >= 3); assert.equal(mine[0].mandate.reference, 'HDFC7000000012345'); assert.ok(mine[0].overdue_days > 0);
  const first = mine[0]; const rc = ok(await S.call('POST', '/api/subs/collections/receipts', { date: T, bank_ledger_id: id.bank, mode: 'nach', items: [{ voucher_id: first.voucher_id, amount: first.pending }] }));
  assert.equal(rc.receipts.length, 1);
  assert.ok(!ok(await S.call('GET', `/api/subs/collections?on=${T}`)).list.some((x: any) => x.voucher_id === first.voucher_id));
  assert.match((await S.call('POST', '/api/subs/collections/receipts', { date: T, bank_ledger_id: id.bank, items: [{ voucher_id: first.voucher_id, amount: 1 }] })).body.error, /not open/);
  ok(await S.call('PUT', '/api/subs/dunning', { dunning: [{ days: 5, action: 'remind' }, { days: 400, action: 'pause' }], auto_remind: false, renewal_days: [30] }));
  const d1 = ok(await S.call('POST', '/api/subs/dunning/run', { on: T })); assert.ok(d1.actions.length >= 1); assert.ok(d1.actions.every((a: any) => a.action === 'reminded'));
  assert.ok(d1.actions[0].whatsapp?.startsWith('https://wa.me/'));
  assert.equal(ok(await S.call('POST', '/api/subs/dunning/run', { on: T })).actions.length, 0);                 // each step once
  ok(await S.call('PUT', '/api/subs/dunning', { dunning: [{ days: 5, action: 'remind' }, { days: 30, action: 'pause' }], renewal_days: [30] }));
  const d2 = ok(await S.call('POST', '/api/subs/dunning/run', { on: T })); assert.ok(d2.actions.some((a: any) => a.action === 'paused'));
  const M = await sub('M'); assert.ok(M.pause_from); assert.ok(M.events.some((e: any) => e.kind === 'paused' && /Unpaid invoice/.test(e.detail.reason)));
  const log = ok(await S.call('GET', '/api/subs/dunning')).log; assert.ok(log.some((l: any) => l.kind === 'dunning'));
});
