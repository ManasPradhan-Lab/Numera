// SUB-09..10 Subscriptions: customer self-service on the portal link, hosted sign-up pages, MRR and churn analytics.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { addMonths } from '../server/src/subs/calc.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const T = todayIst();
const pub = async (method: string, url: string, payload?: any) => { const r = await S.app.inject({ method: method as any, url, payload }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  for (const [k, n] of [['c1', 'Iyer Clinics'], ['c2', 'Menon Traders'], ['c3', 'Gupta Logistics'], ['c4', 'Rao Foods']])
    id[k] = ok(await S.call('POST', '/api/ledgers', { name: n, group_id: await S.group('sd'), state_code: '27', is_bill_wise: true })).id;
  id.svc = ok(await S.call('POST', '/api/items', { name: 'Software Service', hsn: '997331', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
  id.base = ok(await S.call('POST', '/api/subs/plans', { code: 'BASE', name: 'Base', item_id: id.svc, period_months: 1, price: 2000 })).id;
  id.pro = ok(await S.call('POST', '/api/subs/plans', { code: 'PRO', name: 'Pro', item_id: id.svc, period_months: 1, price: 5000, trial_days: 14 })).id;
  id.seat = ok(await S.call('POST', '/api/subs/plans', { code: 'SEAT', name: 'Seats', item_id: id.svc, period_months: 1, pricing: 'per_unit', price: 500, unit_name: 'users' })).id;
  id.extra = ok(await S.call('POST', '/api/subs/plans', { code: 'XTRA', name: 'Extra Storage', kind: 'addon', item_id: id.svc, period_months: 1, price: 300 })).id;
});
after(async () => { await S.done(); });

test('subs09.portal: customer sees subscriptions on the portal link, asks for changes; team applies; safe ones on their own', async () => {
  id.M = ok(await S.call('POST', '/api/subs', { customer_id: id.c1, start_date: T, lines: [{ plan_id: id.base }] })).id;
  id.O = ok(await S.call('POST', '/api/subs', { customer_id: id.c2, start_date: T, lines: [{ plan_id: id.base }] })).id;
  const tok = ok(await S.call('POST', '/api/portal/links', { ledger_id: id.c1, days: 30 })).token;
  const v = ok(await pub('GET', `/api/subs-portal/v/${tok}`));
  assert.equal(v.subscriptions.length, 1); assert.equal(v.subscriptions[0].per_period, 2000); assert.ok(v.plans.some((p: any) => p.id === id.pro));
  assert.equal((await pub('GET', '/api/subs-portal/v/not-a-real-token-but-long-enough-xx')).status, 404);
  // someone else's subscription
  assert.equal((await pub('POST', `/api/subs-portal/v/${tok}/request`, { subscription_id: id.O, kind: 'pause' })).status, 404);
  assert.match((await pub('POST', `/api/subs-portal/v/${tok}/request`, { subscription_id: id.M, kind: 'change', lines: [{ plan_id: id.base, qty: 1 }] })).body.error, /what you have now/);
  assert.match((await pub('POST', `/api/subs-portal/v/${tok}/request`, { subscription_id: id.M, kind: 'change', lines: [{ plan_id: id.extra }] })).body.error, /at least one plan/);
  const r1 = ok(await pub('POST', `/api/subs-portal/v/${tok}/request`, { subscription_id: id.M, kind: 'change', when: 'next_period', lines: [{ plan_id: id.pro }, { plan_id: id.extra }] }));
  assert.equal(r1.status, 'pending');
  assert.match((await pub('POST', `/api/subs-portal/v/${tok}/request`, { subscription_id: id.M, kind: 'pause' })).body.error, /already with us/);
  const q = ok(await S.call('GET', '/api/subs/requests'));
  assert.equal(q.list.length, 1); assert.match(q.list[0].what, /Pro, Extra Storage from the next period/);
  ok(await S.call('POST', `/api/subs/requests/${r1.id}/apply`, {}));
  const s = ok(await S.call('GET', `/api/subs/${id.M}`));
  const later = s.lines.filter((l: any) => l.from_date > T).map((l: any) => l.plan_id).sort();
  assert.deepEqual(later, [id.pro, id.extra].sort());
  assert.match((await S.call('POST', `/api/subs/requests/${r1.id}/apply`, {})).body.error, /already applied/);
  // cancellation needs a reason; with self_auto on, a safe request is applied straight away
  assert.match((await pub('POST', `/api/subs-portal/v/${tok}/request`, { subscription_id: id.M, kind: 'cancel' })).body.error, /why you are leaving/);
  ok(await S.call('PUT', '/api/subs/self-service', { self_service: true, self_auto: true }));
  const r2 = ok(await pub('POST', `/api/subs-portal/v/${tok}/request`, { subscription_id: id.M, kind: 'cancel', when: 'period_end', reason: 'Moving to another system' }));
  assert.equal(r2.status, 'applied');
  assert.ok(ok(await S.call('GET', `/api/subs/${id.M}`)).cancel_at);
  // the customer sees their requests; switching self-service off hides it all
  assert.equal(ok(await pub('GET', `/api/subs-portal/v/${tok}`)).requests.length, 2);
  ok(await S.call('PUT', '/api/subs/self-service', { self_service: false, self_auto: false }));
  assert.equal((await pub('GET', `/api/subs-portal/v/${tok}`)).status, 404);
  ok(await S.call('PUT', '/api/subs/self-service', { self_service: true, self_auto: false }));
});

test('subs09.signup: hosted sign-up page; team makes the customer and subscription, or it is made straight away', async () => {
  assert.match((await S.call('POST', '/api/subs/signup-pages', { title: 'Join', plan_ids: [id.extra] })).body.error, /not add-ons/);
  const g = ok(await S.call('POST', '/api/subs/signup-pages', { title: 'Start with Numera Cloud', plan_ids: [id.base, id.seat], terms: 'Billed monthly in advance.' }));
  const page = ok(await pub('GET', `/api/subs-portal/s/${g.key}`)); assert.equal(page.plans.length, 2); assert.equal(page.plans[0].gst, 18);
  const good = { plan_id: id.seat, qty: 3, name: 'Patil Dental Care', contact_name: 'Dr Patil', state_code: '27', email: 'patil@example.in', phone: '+91 98220 11111', agree: true };
  assert.match((await pub('POST', `/api/subs-portal/s/${g.key}`, { ...good, phone: '12345' })).body.error, /10-digit/);
  assert.match((await pub('POST', `/api/subs-portal/s/${g.key}`, { ...good, agree: false })).body.error, /accept the terms/);
  assert.match((await pub('POST', `/api/subs-portal/s/${g.key}`, { ...good, plan_id: id.pro })).body.error, /Choose a plan/);
  assert.match((await pub('POST', `/api/subs-portal/s/${g.key}`, { ...good, gstin: '27AABCS1234F1Z4' })).body.error, /GSTIN/);
  assert.equal(ok(await pub('POST', `/api/subs-portal/s/${g.key}`, { ...good, website: 'spam' })).status, 'pending');   // bot trap: nothing saved
  assert.equal(ok(await pub('POST', `/api/subs-portal/s/${g.key}`, good)).status, 'pending');
  const list = ok(await S.call('GET', '/api/subs/signup-pages')); assert.equal(list.signups.length, 1);
  const made = ok(await S.call('POST', `/api/subs/signups/${list.signups[0].id}/create`, {}));
  const s = ok(await S.call('GET', `/api/subs/${made.id}`)); assert.equal(s.customer, 'Patil Dental Care'); assert.equal(s.lines[0].qty, 3); assert.equal(s.source, 'portal');
  // straight away, with the plan's free trial
  const g2 = ok(await S.call('POST', '/api/subs/signup-pages', { title: 'Pro', plan_ids: [id.pro], auto_create: true }));
  const r = ok(await pub('POST', `/api/subs-portal/s/${g2.key}`, { plan_id: id.pro, name: 'Shah Analytics', state_code: '24', email: 'a@shah.in', phone: '9876543210' }));
  assert.equal(r.status, 'created'); assert.match(r.message, /free till/);
  ok(await S.call('PUT', `/api/subs/signup-pages/${g2.id}`, { title: 'Pro', plan_ids: [id.pro], is_on: false }));
  assert.equal((await pub('GET', `/api/subs-portal/s/${g2.key}`)).status, 404);
});

test('subs10.analytics: MRR, movement by month (new, churn), ARR, ARPU, plan mix, cohorts', async () => {
  const m3 = addMonths(T.slice(0, 8) + '01', -3), m2 = addMonths(T.slice(0, 8) + '01', -2), m1 = addMonths(T.slice(0, 8) + '01', -1);
  id.A = ok(await S.call('POST', '/api/subs', { customer_id: id.c3, start_date: m3, lines: [{ plan_id: id.base }] })).id;
  id.B = ok(await S.call('POST', '/api/subs', { customer_id: id.c4, start_date: m2, lines: [{ plan_id: id.seat, qty: 4 }] })).id;
  ok(await S.call('POST', `/api/subs/${id.A}/cancel`, { on: m1, reason: 'Closed the branch', credit: false }));
  const a = ok(await S.call('GET', '/api/subs/analytics?months=6'));
  const at = (d: string) => a.trend.find((t: any) => t.month === d.slice(0, 7));
  assert.equal(at(m3).new, 2000); assert.equal(at(m3).new_customers, 1);
  assert.equal(at(m2).new, 2000); assert.equal(at(m2).mrr, 4000); assert.equal(at(m2).customers, 2); assert.equal(at(m2).arpu, 2000);
  assert.equal(at(m1).churn, 2000); assert.equal(at(m1).lost_customers, 1); assert.equal(at(m1).logo_churn_pct, 50); assert.equal(at(m1).mrr, 2000);
  assert.equal(a.trend[a.trend.length - 1].mrr, a.summary.mrr); assert.equal(a.summary.arr, a.summary.mrr * 12);
  assert.equal(a.mix.find((m: any) => m.plan === 'Seats').mrr, 3500);   // Rao Foods 4 seats + Patil Dental 3 seats
  const coh = a.cohorts.find((c: any) => c.month === m3.slice(0, 7)); assert.equal(coh.started, 1); assert.equal(coh.live[coh.live.length - 1], 0);
  assert.equal(a.summary.nrr_pct, null);   // nobody was paying a year ago
});
