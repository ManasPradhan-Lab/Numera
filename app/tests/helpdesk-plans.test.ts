// HDK-07 Support plans (allowance of hours or tickets) and billing of ticket time.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { addMonths, periodsOf, overage } from '../server/src/helpdesk/plans.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const monthStart = today.slice(0, 8) + '01';

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  ok(await S.call('PUT', '/api/hd/settings', { always_open: true, hours: {}, auto_close_days: 0, prefix: 'SP/' }));
  id.acme = ok(await S.call('POST', '/api/ledgers', { name: 'Acme Labs', group_id: await S.group('sd'), is_bill_wise: true })).id;
  id.zen = ok(await S.call('POST', '/api/ledgers', { name: 'Zen Clinics', group_id: await S.group('sd'), is_bill_wise: true })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'Software support', hsn: '998316', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
  id.sla = ok(await S.call('POST', '/api/hd/slas', { name: 'Gold', targets: { urgent: { first: 15, resolve: 120 }, high: { first: 30, resolve: 240 }, medium: { first: 60, resolve: 480 }, low: { first: 120, resolve: 960 } } })).id;
});
after(async () => { await S.done(); });

test('hdk07.calc: months, periods cut at the plan end, overage less billed', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28'); assert.equal(addMonths('2026-11-15', 3), '2027-02-15');
  assert.deepEqual(periodsOf({ from_date: '2026-04-01', to_date: '2026-08-15', period: 'quarter' }, '2026-12-01'), [{ from: '2026-04-01', to: '2026-06-30' }, { from: '2026-07-01', to: '2026-08-15' }]);
  assert.deepEqual(periodsOf({ from_date: '2026-04-10', to_date: '2027-04-09', period: 'month' }, '2026-05-20').map(p => p.to), ['2026-05-09', '2026-06-09']);
  assert.equal(periodsOf({ from_date: '2026-04-01', to_date: '2027-03-31', period: 'term' }, '2026-03-01').length, 0);
  assert.deepEqual(overage(10, [{ from: 'a', to: 'b', used: 12.5, billed: 0 }, { from: 'c', to: 'd', used: 13, billed: 2 }, { from: 'e', to: 'f', used: 4, billed: 0 }]).map(p => [p.over, p.due]), [[2.5, 2.5], [3, 1], [0, 0]]);
});

test('hdk07.flow: plan with SLA on new tickets, time on tickets, usage, overage and time-and-material billing', async () => {
  // a plan of 2 hours a month with the Gold SLA; a clash in the same dates is refused
  id.plan = ok(await S.call('POST', '/api/hd/plans', { name: 'Acme Gold', customer_id: id.acme, kind: 'hours', quantity: 2, period: 'month', from_date: monthStart, to_date: addMonths(monthStart, 12), sla_id: id.sla, overage_rate: 1500 })).id;
  assert.equal((await S.call('POST', '/api/hd/plans', { name: 'Again', customer_id: id.acme, quantity: 1, from_date: monthStart, to_date: addMonths(monthStart, 1) })).status, 409);
  const a = ok(await S.call('POST', '/api/hd/tickets', { subject: 'Report export fails', customer_id: id.acme, priority: 'high' }));
  const ta = ok(await S.call('GET', `/api/hd/tickets/${a.id}`)); assert.equal(ta.plan_id, id.plan); assert.equal(ta.sla, 'Gold');
  assert.ok(ta.messages.some((m: any) => /Support plan: Acme Gold/.test(m.body)));
  // time: future and too much refused; 1.5 + 1.25 billable and 0.5 not billable
  assert.equal((await S.call('POST', `/api/hd/tickets/${a.id}/time`, { hours: 1, date: '2099-01-01' })).status, 400);
  assert.equal((await S.call('POST', `/api/hd/tickets/${a.id}/time`, { hours: 25 })).status, 400);
  ok(await S.call('POST', `/api/hd/tickets/${a.id}/time`, { hours: 1.5, note: 'Reproduced' }));
  ok(await S.call('POST', `/api/hd/tickets/${a.id}/time`, { hours: 1.25, note: 'Fixed the export' }));
  const nb = ok(await S.call('POST', `/api/hd/tickets/${a.id}/time`, { hours: 0.5, note: 'Internal review', billable: false })).id;
  const tm = ok(await S.call('GET', `/api/hd/tickets/${a.id}/time`)); assert.equal(tm.total, 3.25); assert.equal(tm.billable, 2.75);
  assert.equal(tm.plan.now.used, 2.75); assert.equal(tm.plan.now.over, 0.75);
  // the project timesheet screens leave ticket time alone
  assert.equal((await S.call('DELETE', `/api/timesheets/${nb}`)).status, 409);
  // a customer with no plan: billed by the hour
  const z = ok(await S.call('POST', '/api/hd/tickets', { subject: 'Printer setup', customer_id: id.zen }));
  ok(await S.call('POST', `/api/hd/tickets/${z.id}/time`, { hours: 2 }));
  let bill = ok(await S.call('GET', '/api/hd/billing'));
  assert.equal(bill.customers.find((x: any) => x.customer === 'Acme Labs').total, 1125);            // 0.75 h x 1500
  assert.equal(bill.customers.find((x: any) => x.customer === 'Zen Clinics').total, 0);              // no hourly rate yet: shown, not priced
  assert.equal((await S.call('POST', '/api/hd/billing/invoice', { customer_id: id.acme })).status, 400);   // no service item yet
  ok(await S.call('PUT', '/api/hd/billing/settings', { hour_rate: 1000, bill_item_id: id.item }));
  bill = ok(await S.call('GET', '/api/hd/billing')); assert.equal(bill.customers.find((x: any) => x.customer === 'Zen Clinics').total, 2000);
  const inv = ok(await S.call('POST', '/api/hd/billing/invoice', { customer_id: id.acme })); assert.ok(inv.number);
  const v = ok(await S.call('GET', `/api/vouchers/${inv.id}`)); assert.ok(JSON.stringify(v).includes('1125'));
  assert.equal(ok(await S.call('GET', `/api/hd/plans/${id.plan}`)).bills.length, 1);
  // more time this month: only the new overage is due
  ok(await S.call('POST', `/api/hd/tickets/${a.id}/time`, { hours: 1 }));
  bill = ok(await S.call('GET', '/api/hd/billing')); assert.equal(bill.customers.find((x: any) => x.customer === 'Acme Labs').total, 1500);
  // time-and-material invoice marks the entries billed; billed time cannot be removed
  const zi = ok(await S.call('POST', '/api/hd/billing/invoice', { customer_id: id.zen })); assert.ok(zi.number);
  const zt = ok(await S.call('GET', `/api/hd/tickets/${z.id}/time`)); assert.equal(zt.entries[0].invoice, zi.number);
  assert.equal((await S.call('DELETE', `/api/hd/time/${zt.entries[0].id}`)).status, 409);
  assert.equal(ok(await S.call('GET', '/api/hd/billing')).customers.find((x: any) => x.customer === 'Zen Clinics'), undefined);
  // plans list shows this period's use; a tickets plan counts tickets raised
  const plans = ok(await S.call('GET', `/api/hd/plans?customer_id=${id.acme}`)); assert.equal(plans[0].now.used, 3.75);
  ok(await S.call('PUT', `/api/hd/plans/${id.plan}`, { name: 'Acme Gold', customer_id: id.acme, kind: 'hours', quantity: 2, period: 'month', from_date: monthStart, to_date: addMonths(monthStart, 12), overage_rate: 1500, status: 'ended' }));
  assert.equal((await S.call('PUT', `/api/hd/plans/${id.plan}`, { name: 'Acme Gold', customer_id: id.acme, kind: 'tickets', quantity: 2, period: 'month', from_date: monthStart, to_date: addMonths(monthStart, 12), status: 'ended' })).status, 409);
  const tp = ok(await S.call('POST', '/api/hd/plans', { name: 'Zen 1 ticket', customer_id: id.zen, kind: 'tickets', quantity: 1, period: 'term', from_date: monthStart, to_date: addMonths(monthStart, 12), overage_rate: 800 })).id;
  for (const s of ['One', 'Two', 'Three']) ok(await S.call('POST', '/api/hd/tickets', { subject: `Zen issue ${s}`, customer_id: id.zen }));
  const zp = ok(await S.call('GET', `/api/hd/plans/${tp}`)); assert.equal(zp.periods[0].used, 4); assert.equal(zp.periods[0].due, 3);   // the open printer ticket joined the plan
  assert.equal(ok(await S.call('GET', '/api/hd/billing')).customers.find((x: any) => x.customer === 'Zen Clinics').total, 2400);
});
