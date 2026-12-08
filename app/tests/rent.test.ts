// Equipment rental (RNT-xx): rules and API flows.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { bestPrice, running, windows, qtyOn, hireDays, freeByDay } from '../server/src/rent/calc.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const T = todayIst(); const day = (n: number) => new Date(Date.parse(T + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  id.cust = ok(await S.call('POST', '/api/ledgers', { name: 'Skyline Builders', group_id: await S.group('sd'), is_bill_wise: true, gstin: '27AABCS1234F1Z5', state_code: '27' })).id;
  id.cust2 = ok(await S.call('POST', '/api/ledgers', { name: 'Walk-in Contractor', group_id: await S.group('sd'), is_bill_wise: true, credit_limit: 10000 })).id;
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Hire Partners', group_id: await S.group('sc') })).id;
});
after(async () => { await S.done(); });

test('rnt01.rules: hire days, cheapest mix of rates, running hire by movements, bill windows', () => {
  assert.equal(hireDays('2026-12-01', '2026-12-10'), 10); assert.equal(hireDays('2026-12-01', '2026-12-10', false), 9); assert.equal(hireDays('2026-12-01', '2026-12-01', false), 1);
  // 23 days at day 1000 / week 5000 / month 15000: 3 weeks + 2 days = 17,000; 5 weeks would be 25,000; a month 15,000 is cheapest
  assert.deepEqual(bestPrice(23, { day: 1000, week: 5000, month: 15000 }), { amount: 15000, plan: '1 month' });
  assert.deepEqual(bestPrice(9, { day: 1000, week: 5000 }), { amount: 7000, plan: '1 week + 2 days' });
  assert.deepEqual(bestPrice(6, { day: 1000, week: 5000 }), { amount: 5000, plan: '1 week' });
  assert.equal(bestPrice(5, {}), null);
  const mv = [{ kind: 'out' as const, date: '2026-12-01', qty: 500 }, { kind: 'in' as const, date: '2026-12-11', qty: 200 }];
  assert.equal(qtyOn(mv, '2026-12-11'), 500); assert.equal(qtyOn(mv, '2026-12-12'), 300); assert.equal(qtyOn(mv, '2026-12-11', false), 300);
  // 500 props for 11 days (return day counted) + 300 for 20 days at ₹2/day = 11,000 + 12,000
  const r = running(mv, '2026-12-01', '2026-12-31', 'day', 2, { basis: 'calendar' }); assert.equal(r.amount, 23000); assert.equal(r.unitDays, 11500); assert.equal(r.segments.length, 2);
  // a whole calendar month at the month rate is exactly the month rate
  assert.equal(running([{ kind: 'out', date: '2027-02-01', qty: 1 }], '2027-02-01', '2027-02-28', 'month', 28000, { basis: 'calendar' }).amount, 28000);
  assert.equal(running([{ kind: 'out', date: '2027-02-01', qty: 1 }], '2027-02-01', '2027-02-28', 'month', 30000, { basis: '30day' }).amount, 28000);
  // Sundays free: 7 days from a Monday charge 6
  assert.equal(running([{ kind: 'out', date: '2026-12-07', qty: 1 }], '2026-12-07', '2026-12-13', 'day', 100, { basis: 'calendar', sundayFree: true }).amount, 600);
  assert.deepEqual(windows('2026-12-20', '2027-02-10', 'monthly'), [{ from: '2026-12-20', to: '2026-12-31' }, { from: '2027-01-01', to: '2027-01-31' }, { from: '2027-02-01', to: '2027-02-10' }]);
  assert.deepEqual(windows('2026-12-01', '2026-12-10', 'weekly'), [{ from: '2026-12-01', to: '2026-12-07' }, { from: '2026-12-08', to: '2026-12-10' }]);
  assert.deepEqual(freeByDay(3, [{ from: '2026-12-02', to: '2026-12-03', qty: 2 }], '2026-12-01', '2026-12-03').map(d => d.free), [3, 1, 1]);
});

test('rnt01.flow: items with rates, serial units, bulk stock, kits, contract rates, cheapest price, unit status', async () => {
  assert.equal((await S.call('POST', '/api/rent/items', { name: 'Genset 62.5 kVA', track: 'unit' })).status, 400);              // no rate
  assert.equal((await S.call('POST', '/api/rent/items', { name: 'Genset', sac: '123456', rates: { day: 1 } })).status, 400);       // SAC
  const g = ok(await S.call('POST', '/api/rent/items', { name: 'Genset 62.5 kVA', code: 'GEN62', category: 'Power', track: 'unit', sac: '997319', gst_rate: 18, deposit_each: 25000, min_days: 3, hours_per_day: 8, replacement_value: 900000, rates: { day: 3500, week: 20000, month: 60000, hour: 500 } }));
  id.gen = g.id;
  id.props = ok(await S.call('POST', '/api/rent/items', { name: 'Steel Prop 3m', code: 'PROP3', category: 'Shuttering', track: 'bulk', qty_owned: 1000, deposit_each: 50, rates: { day: 2, month: 45 } })).id;
  id.cable = ok(await S.call('POST', '/api/rent/items', { name: 'Cable Set 50m', code: 'CAB50', track: 'bulk', qty_owned: 3, rates: { day: 200 } })).id;
  ok(await S.call('PUT', `/api/rent/items/${id.gen}`, { kit_of: [{ rent_item_id: id.cable, qty: 1 }] }));
  assert.equal((await S.call('PUT', `/api/rent/items/${id.gen}`, { kit_of: [{ rent_item_id: id.gen, qty: 1 }] })).status, 400);
  ok(await S.call('POST', '/api/rent/units', { rent_item_id: id.gen, unit_no: 'gen-01', serial_no: 'KOEL123', cost: 650000, bought_on: '2025-06-01' }));
  ok(await S.call('POST', '/api/rent/units', { rent_item_id: id.gen, unit_no: 'GEN-02' }));
  const u3 = ok(await S.call('POST', '/api/rent/units', { rent_item_id: id.gen, unit_no: 'GEN-03', hired_from: id.sup, hire_cost: 40000, hired_until: day(60) }));
  assert.equal((await S.call('POST', '/api/rent/units', { rent_item_id: id.gen, unit_no: 'GEN-01' })).status, 400);              // duplicate (upper-cased)
  assert.equal((await S.call('POST', '/api/rent/units', { rent_item_id: id.props, unit_no: 'P-1' })).status, 400);               // bulk item
  ok(await S.call('POST', `/api/rent/units/${u3.id}/status`, { status: 'repair', note: 'Radiator leak' }));
  const list = ok(await S.call('GET', '/api/rent/items')); const gi = list.find((x: any) => x.id === id.gen);
  assert.equal(gi.owned, 2); assert.equal(gi.units.repair, 1); assert.deepEqual(gi.rates, { day: 3500, week: 20000, month: 60000, hour: 500 });
  // 10 days: 1 week + 3 days = 30,500 vs 2 weeks 40,000 vs month 60,000
  const p = ok(await S.call('GET', `/api/rent/price?item=${id.gen}&from=${day(1)}&to=${day(10)}&qty=2`)); assert.equal(p.each, 30500); assert.equal(p.plan, '1 week + 3 days'); assert.equal(p.amount, 61000); assert.equal(p.deposit, 50000);
  // minimum 3 days
  assert.equal(ok(await S.call('GET', `/api/rent/price?item=${id.gen}&from=${day(1)}&to=${day(1)}`)).days, 3);
  ok(await S.call('PUT', `/api/rent/items/${id.gen}/contract`, { ledger_id: id.cust, rates: { day: 3000, week: 18000 } }));
  const pc = ok(await S.call('GET', `/api/rent/price?item=${id.gen}&from=${day(1)}&to=${day(10)}&customer=${id.cust}`)); assert.equal(pc.contract, true); assert.equal(pc.each, 27000);
  const units = ok(await S.call('GET', '/api/rent/units')); assert.equal(units.length, 3); assert.equal(units.find((u: any) => u.unit_no === 'GEN-03').hired_from_name, 'Hire Partners');
  ok(await S.call('PUT', '/api/rent/settings', { buffer_days: 1, month_basis: 'calendar', hold_days: 2 }));
  assert.equal(ok(await S.call('GET', '/api/rent/settings')).buffer_days, 1);
});

test('rnt02.flow: quote holds nothing; hold and confirm check stock day by day with buffer and kits; KYC and credit; extend; cancel', async () => {
  assert.equal((await S.call('POST', '/api/rent/bookings', { ledger_id: id.cust, start_on: day(5), end_on: day(2), lines: [{ rent_item_id: id.gen, qty: 1 }] })).status, 400);
  const q1 = ok(await S.call('POST', '/api/rent/bookings', { ledger_id: id.cust, site: 'Tower B, Thane', start_on: day(2), end_on: day(11), billing: 'monthly', transport: 4000, lines: [{ rent_item_id: id.gen, qty: 2, period: 'day' }, { rent_item_id: id.props, qty: 600, period: 'month' }] }));
  assert.equal(q1.status, 'quote'); assert.equal(q1.lines[0].rate, 3000);                                                       // contract day rate
  assert.equal(q1.deposit_due, 2 * 25000 + 600 * 50); assert.equal(q1.days, 10); assert.equal(q1.estimate, 2 * 3000 * 10 + 600 * 45 * 10 / 30 + 4000);
  const q2 = ok(await S.call('POST', '/api/rent/bookings', { ledger_id: id.cust2, start_on: day(10), end_on: day(15), lines: [{ rent_item_id: id.gen, qty: 1 }, { rent_item_id: id.props, qty: 500 }] }));
  // the first takes both working gensets and 2 of 3 cable sets (kit); second needs 1 genset from day 10, within q1 + 1 buffer day
  ok(await S.call('POST', `/api/rent/bookings/${q1.id}/confirm`, {}));
  const r = await S.call('POST', `/api/rent/bookings/${q2.id}/confirm`, {}); assert.equal(r.status, 409); assert.match(r.body.error, /Genset.*need 1, free 0.*RNT\/0001/);
  const chk = ok(await S.call('POST', '/api/rent/check', { start_on: day(13), end_on: day(15), lines: [{ rent_item_id: id.gen, qty: 1 }] })); assert.equal(chk.short.length, 0);   // day 13 is after buffer
  ok(await S.call('PUT', `/api/rent/bookings/${q2.id}`, { ledger_id: id.cust2, start_on: day(13), end_on: day(15), lines: [{ rent_item_id: id.gen, qty: 1 }, { rent_item_id: id.props, qty: 300 }] }));
  // no KYC on file and over the credit limit: refused, then confirmed past checks with a reason by the owner
  const c2 = await S.call('POST', `/api/rent/bookings/${q2.id}/confirm`, {}); assert.equal(c2.status, 409); assert.match(c2.body.error, /GSTIN or PAN/); assert.match(c2.body.error, /credit limit/);
  assert.equal((await S.call('POST', `/api/rent/bookings/${q2.id}/confirm`, { override: true })).status, 400);
  ok(await S.call('POST', `/api/rent/bookings/${q2.id}/confirm`, { override: true, reason: 'Known contractor, advance taken' }));
  // availability calendar: genset free 0 on day 5, props 1000-600 = 400 on day 5
  const av = ok(await S.call('GET', `/api/rent/availability?from=${day(1)}&to=${day(20)}`));
  const g = av.items.find((x: any) => x.id === id.gen), pr = av.items.find((x: any) => x.id === id.props);
  assert.equal(g.days[4].free, 0); assert.equal(g.days[0].free, 2); assert.equal(pr.days[4].free, 400); assert.equal(pr.days[13].free, 700);
  assert.equal(av.items.find((x: any) => x.id === id.cable).days[4].free, 1);                                                      // kit parts held
  // extending q1 into q2's dates is refused; a hold lapses after its days
  const ex = await S.call('POST', `/api/rent/bookings/${q1.id}/extend`, { end_on: day(14) }); assert.equal(ex.status, 409); assert.match(ex.body.error, /RNT\/0002/);
  ok(await S.call('POST', `/api/rent/bookings/${q1.id}/extend`, { end_on: day(9) }));
  const q3 = ok(await S.call('POST', '/api/rent/bookings', { ledger_id: id.cust, start_on: day(30), end_on: day(35), lines: [{ rent_item_id: id.props, qty: 1000 }] }));
  ok(await S.call('POST', `/api/rent/bookings/${q3.id}/hold`, {})); assert.equal((await S.call('POST', '/api/rent/check', { start_on: day(31), end_on: day(31), lines: [{ rent_item_id: id.props, qty: 1 }] })).body.short.length, 1);
  await S.db.query(`update rent_booking set hold_until = $2 where id = $1`, [q3.id, day(-1)]);
  assert.equal((await S.call('POST', '/api/rent/check', { start_on: day(31), end_on: day(31), lines: [{ rent_item_id: id.props, qty: 1 }] })).body.short.length, 0);
  assert.equal((await S.call('POST', `/api/rent/bookings/${q3.id}/cancel`, {})).status, 400);
  ok(await S.call('POST', `/api/rent/bookings/${q3.id}/cancel`, { reason: 'Customer postponed the slab' }));
  const all = ok(await S.call('GET', '/api/rent/bookings')); assert.equal(all.summary.confirmed, 2); assert.equal(all.bookings.find((b: any) => b.id === q3.id).status, 'cancelled');
  const d = ok(await S.call('GET', `/api/rent/bookings/${q1.id}`)); assert.equal(d.end_on, day(9)); assert.ok(d.checks.every((x: any) => x.ok));
});
