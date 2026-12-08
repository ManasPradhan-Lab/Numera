// Equipment rental (RNT-xx): rules and API flows.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { bestPrice, running, windows, qtyOn, hireDays, freeByDay } from '../server/src/rent/calc.ts';
import { daysOn } from '../server/src/rent/reports.ts';
import { quotePeriod } from '../server/src/rent/portal.ts';
import { forget } from '../server/src/lib/console.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const T = todayIst(); const day = (n: number) => new Date(Date.parse(T + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  await S.db.query(`insert into gst_registration (company_id, gstin, state_code, valid_from) values ($1,'27AABCT1234F1Z5','27','2017-07-01')`, [S.company]);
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

test('rnt03.flow: deliveries on challan pick free units and counted stock within the booking; units go on hire; e-way bill value', async () => {
  ok(await S.call('PUT', `/api/rent/items/${id.props}`, { replacement_value: 500 }));
  const units = ok(await S.call('GET', '/api/rent/units')); id.g1 = units.find((u: any) => u.unit_no === 'GEN-01').id; id.g2 = units.find((u: any) => u.unit_no === 'GEN-02').id; id.g3 = units.find((u: any) => u.unit_no === 'GEN-03').id;
  ok(await S.call('PUT', `/api/rent/units/${id.g2}`, { meter: 100 }));
  const b = ok(await S.call('POST', '/api/rent/bookings', { ledger_id: id.cust, site: 'Mall site, Nashik', site_state: '27', start_on: day(-10), end_on: day(-1), billing: 'monthly', lines: [{ rent_item_id: id.gen, qty: 1, period: 'day' }, { rent_item_id: id.props, qty: 400, period: 'day', rate: 2 }] }));
  id.b = b.id; const [lg, lp] = b.lines.map((l: any) => l.id); id.lg = lg; id.lp = lp;
  assert.match((await S.call('POST', `/api/rent/bookings/${b.id}/deliver`, { date: day(-10), lines: [{ line_id: lp, qty: 10 }] })).body.error, /Confirm/);
  ok(await S.call('POST', `/api/rent/bookings/${b.id}/confirm`, {}));
  assert.match((await S.call('POST', `/api/rent/bookings/${b.id}/deliver`, { date: day(-11), lines: [{ line_id: lp, qty: 10 }] })).body.error, /starts on/);
  assert.match((await S.call('POST', `/api/rent/bookings/${b.id}/deliver`, { date: day(-10), lines: [{ line_id: lg, unit_ids: [id.g3] }] })).body.error, /in repair/);
  assert.match((await S.call('POST', `/api/rent/bookings/${b.id}/deliver`, { date: day(-10), lines: [{ line_id: lg, unit_ids: [id.g1, id.g2] }] })).body.error, /booked 1/);
  assert.match((await S.call('POST', `/api/rent/bookings/${b.id}/deliver`, { date: day(-10), ewb_no: '123', lines: [{ line_id: lp, qty: 1 }] })).body.error, /12 digits/);
  const d1 = ok(await S.call('POST', `/api/rent/bookings/${b.id}/deliver`, { date: day(-10), vehicle: 'mh 15 ab 1234', driver: 'Ramesh', charge: 2500, lines: [{ line_id: lg, unit_ids: [id.g1] }, { line_id: lp, qty: 300 }] }));
  assert.equal(d1.number, 'RDC/0001');
  assert.match((await S.call('POST', `/api/rent/bookings/${b.id}/deliver`, { date: day(-8), lines: [{ line_id: lp, qty: 200 }] })).body.error, /at most 100/);
  ok(await S.call('POST', `/api/rent/bookings/${b.id}/deliver`, { date: day(-8), lines: [{ line_id: lp, qty: 100 }] }));
  const bk = ok(await S.call('GET', `/api/rent/bookings/${b.id}`)); assert.equal(bk.status, 'active'); assert.equal(bk.lines[1].delivered, 400);
  assert.equal(ok(await S.call('GET', '/api/rent/units')).find((u: any) => u.unit_no === 'GEN-01').status, 'on_rent');
  const ch = ok(await S.call('GET', `/api/rent/moves/${d1.id}`)); assert.equal(ch.vehicle, 'MH 15 AB 1234'); assert.equal(ch.value, 900000 + 300 * 500); assert.equal(ch.ewb_needed, true); assert.equal(ch.lines.find((l: any) => l.unit_no).unit_no, 'GEN-01');
  assert.equal(ok(await S.call('GET', '/api/rent/moves?kind=out')).length, 2);
  const td = ok(await S.call('GET', '/api/rent/to-deliver')); assert.ok(td.find((x: any) => x.id === b.id).overdue_days >= 1);
});

test('rnt04.flow: partial returns, missing at replacement value, damaged to repair, meter hours, same-day swap charged once, all back closes', async () => {
  const b = id.b;
  assert.match((await S.call('POST', `/api/rent/bookings/${b}/return`, { date: day(1), lines: [{ line_id: id.lp, qty: 1 }] })).body.error, /future/);
  assert.match((await S.call('POST', `/api/rent/bookings/${b}/return`, { date: day(-5), lines: [{ line_id: id.lp, qty: 500 }] })).body.error, /only 400 out/);
  const r1 = ok(await S.call('POST', `/api/rent/bookings/${b}/return`, { date: day(-5), received_by: 'Store', lines: [{ line_id: id.lp, qty: 150, condition: 'ok' }, { line_id: id.lp, qty: 10, condition: 'missing' }] }));
  assert.equal(r1.number, 'RRN/0001'); assert.equal(r1.charges, 5000); assert.equal(r1.all_back, false);
  assert.match((await S.call('POST', `/api/rent/bookings/${b}/swap`, { date: day(-4), out_unit_id: id.g1, in_unit_id: id.g2, meter: 40 })).body.error, /why/);
  const sw = ok(await S.call('POST', `/api/rent/bookings/${b}/swap`, { date: day(-4), out_unit_id: id.g1, in_unit_id: id.g2, meter: 40, reason: 'Alternator fault' })); assert.ok(sw.back && sw.out);
  let units = ok(await S.call('GET', '/api/rent/units')); assert.equal(units.find((u: any) => u.unit_no === 'GEN-01').status, 'repair'); assert.equal(units.find((u: any) => u.unit_no === 'GEN-02').status, 'on_rent');
  assert.match((await S.call('POST', `/api/rent/bookings/${b}/return`, { date: day(0), lines: [{ line_id: id.lg, unit_id: id.g2, meter: 90 }] })).body.error, /below 100/);
  assert.match((await S.call('POST', `/api/rent/bookings/${b}/return`, { date: day(0), lines: [{ line_id: id.lg, unit_id: id.g2, meter: 130, condition: 'damaged' }] })).body.error, /what is damaged/);
  const r3 = ok(await S.call('POST', `/api/rent/bookings/${b}/return`, { date: day(0), lines: [{ line_id: id.lg, unit_id: id.g2, meter: 130 }, { line_id: id.lp, qty: 240 }] }));
  assert.equal(r3.all_back, true); assert.equal(r3.late_days, 1);
  const bk = ok(await S.call('GET', `/api/rent/bookings/${b}`)); assert.equal(bk.status, 'returned');
  units = ok(await S.call('GET', '/api/rent/units')); const g2 = units.find((u: any) => u.unit_no === 'GEN-02'); assert.equal(g2.status, 'available'); assert.equal(g2.meter, 130);
  const hrs = (await S.db.query(`select ml.hours::float h from rent_move_line ml where ml.unit_id = $1 and ml.hours is not null`, [id.g2])).rows[0].h; assert.equal(hrs, 30);
  // genset line: GEN-01 from day -10, swapped on day -4 for GEN-02, back today: 11 days, the swap day once
  const mv = (await S.db.query(`select m.kind, to_char(m.date,'YYYY-MM-DD') date, ml.qty::float qty, m.swap from rent_move_line ml join rent_move m on m.id = ml.move_id where ml.line_id = $1`, [id.lg])).rows;
  assert.equal(running(mv, day(-10), day(0), 'day', 3500, { basis: 'calendar' }).unitDays, 11);
  assert.equal(ok(await S.call('GET', '/api/rent/moves?kind=in')).length, 3);
});

test('rnt06.flow: rent from movements (partial returns, swap day once), extra hours, late fee, shortage, transport, GST invoice; no overlap; monthly run bills only whole months', async () => {
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'Rent Bank', group_id: await S.group('bank'), bank: { acno: '50200099887766', ifsc: 'HDFC0001234' } })).id;
  ok(await S.call('POST', `/api/rent/bookings/${id.b}/deposit`, { kind: 'received', date: day(-10), amount: 20000, bank_ledger_id: id.bank }));
  ok(await S.call('PUT', `/api/rent/items/${id.gen}`, { hours_per_day: 3 })); ok(await S.call('PUT', '/api/rent/settings', { buffer_days: 1, late_fee_pct: 50 }));
  assert.equal((await S.call('POST', `/api/rent/bookings/${id.b}/bill`, { upto: day(3) })).status, 400);                                 // not in the future
  const pv = ok(await S.call('GET', `/api/rent/bookings/${id.b}/bill-preview?upto=${day(0)}`)); assert.equal(pv.final, true);
  const all = pv.windows.flatMap((w: any) => w.lines); const sum = (k: string) => all.filter((l: any) => l.kind === k).reduce((a: number, l: any) => a + l.amount, 0);
  assert.equal(sum('rent'), 33000 + 6800); assert.equal(sum('hours'), 9500 + 7500); assert.equal(sum('damage'), 5000); assert.equal(sum('late'), 240 + 1500);
  assert.equal(pv.windows.reduce((a: number, w: any) => a + w.transport, 0), 2500);
  const r = ok(await S.call('POST', `/api/rent/bookings/${id.b}/bill`, { upto: day(0) })); const amount = r.bills.reduce((a: number, x: any) => a + x.amount, 0);
  assert.equal(Math.round(amount * 100) / 100, 66040);
  const bills = ok(await S.call('GET', '/api/rent/bills')); assert.ok(Math.abs(bills.reduce((a: number, x: any) => a + x.total, 0) - 77927.2) <= 0.5 * bills.length);   // + 18% GST, rounded off per invoice
  const hs = (await S.db.query(`select hsn, gst_rate::float gst from voucher_item where voucher_id = $1`, [bills[0].voucher_id])).rows; assert.ok(hs.length && hs.every((l: any) => l.hsn.startsWith('9973') && l.gst === 18));
  assert.equal((await S.call('POST', `/api/rent/bookings/${id.b}/bill`, { upto: day(0) })).status, 409);                                  // nothing left
  assert.equal(ok(await S.call('GET', `/api/rent/bookings/${id.b}`)).status, 'returned');                                                    // deposit still held
  // a running monthly hire: only whole calendar months are billed
  const b2 = ok(await S.call('POST', '/api/rent/bookings', { ledger_id: id.cust, start_on: day(-70), end_on: day(60), billing: 'monthly', lines: [{ rent_item_id: id.props, qty: 100, period: 'month', rate: 45 }] }));
  ok(await S.call('POST', `/api/rent/bookings/${b2.id}/confirm`, {})); ok(await S.call('POST', `/api/rent/bookings/${b2.id}/deliver`, { date: day(-70), lines: [{ line_id: b2.lines[0].id, qty: 100 }] }));
  const run = ok(await S.call('POST', '/api/rent/bill-run', { upto: day(0) })); assert.equal(run.failed.length, 0); assert.ok(run.bills.length >= 2);
  const mine = run.bills.filter((x: any) => x.booking === b2.number);
  for (const x of mine) { const n = new Date(Date.parse(x.to + 'T00:00:00Z') + 864e5); assert.equal(n.getUTCDate(), 1, `${x.to} is a month end`); }
  const whole = mine.slice(1); for (const x of whole) assert.equal(x.amount, 4500);                                                         // a whole month at ₹45 × 100
  assert.equal(ok(await S.call('POST', '/api/rent/bill-run', { upto: day(0) })).bills.length, 0);
});

test('rnt05.flow: deposit received as a liability, set off against the rent invoice, balance refunded; never below zero; closes the booking', async () => {
  const d = ok(await S.call('GET', `/api/rent/bookings/${id.b}/deposit`)); assert.equal(d.held, 20000); assert.equal(d.open_bills.length >= 1, true);
  const dep = (await S.db.query(`select l.id, g.code from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.name = 'Rental Security Deposits'`, [S.company])).rows[0]; assert.equal(dep.code, 'cl');
  assert.equal((await S.call('POST', `/api/rent/bookings/${id.b}/deposit`, { kind: 'refunded', amount: 25000, bank_ledger_id: id.bank })).status, 400);
  ok(await S.call('POST', `/api/rent/bookings/${id.b}/deposit`, { kind: 'adjusted', date: day(0), amount: 15000 }));
  const pend = ok(await S.call('GET', `/api/rent/bookings/${id.b}/deposit`)); assert.equal(pend.held, 5000);
  assert.equal((await S.call('POST', `/api/rent/bookings/${id.b}/deposit`, { kind: 'refunded', amount: 6000, bank_ledger_id: id.bank })).status, 400);
  ok(await S.call('POST', `/api/rent/bookings/${id.b}/deposit`, { kind: 'refunded', date: day(0), amount: 5000, bank_ledger_id: id.bank }));
  const bal = (await S.db.query(`select coalesce(sum(dr - cr), 0)::float n from book_line where ledger_id = $1`, [dep.id])).rows[0].n; assert.equal(bal, 0);
  assert.equal(ok(await S.call('GET', `/api/rent/bookings/${id.b}`)).status, 'closed');
  const list = ok(await S.call('GET', '/api/rent/deposits')); const row = list.bookings.find((x: any) => x.id === id.b); assert.deepEqual([row.received, row.adjusted, row.refunded, row.held], [20000, 15000, 5000, 0]);
  assert.equal(list.entries.filter((e: any) => e.booking_id === id.b).length, 3);
});

test('rnt07.flow: dashboard, on-rent register by site, late returns, utilisation and ROI, idle units', async () => {
  assert.equal(daysOn([{ kind: 'out', date: '2026-12-01', qty: 2 }, { kind: 'in', date: '2026-12-05', qty: 1 }], '2026-12-03', '2026-12-10'), 2 + 2 + 2 + 5);   // return day counted
  assert.equal(daysOn([{ kind: 'out', date: '2026-12-01', qty: 1 }, { kind: 'in', date: '2026-12-05', qty: 1 }], '2026-12-01', '2026-12-10', false), 4);
  // a late hire: 10 props out 5 days ago, agreed end 2 days ago
  const b3 = ok(await S.call('POST', '/api/rent/bookings', { ledger_id: id.cust, site: 'Late Site', start_on: day(-5), end_on: day(-2), billing: 'end', lines: [{ rent_item_id: id.props, qty: 10, period: 'day', rate: 2 }] }));
  ok(await S.call('POST', `/api/rent/bookings/${b3.id}/confirm`, {})); ok(await S.call('POST', `/api/rent/bookings/${b3.id}/deliver`, { date: day(-5), lines: [{ line_id: b3.lines[0].id, qty: 10 }] }));
  const d = ok(await S.call('GET', '/api/rent/dashboard'));
  assert.ok(d.overdue.some((x: any) => x.number === b3.number && x.late === 2)); assert.ok(d.bookings.active >= 2); assert.equal(d.months.length, 6);
  assert.ok(d.money.billed_month > 0); assert.ok(d.units.fleet >= 1); assert.ok(d.bulk.some((x: any) => x.id === id.props && x.on >= 110));
  const reg = ok(await S.call('GET', `/api/rent/on-rent?date=${day(0)}`));
  const late = reg.rows.find((r: any) => r.booking === b3.number); assert.equal(late.qty, 10); assert.equal(late.late, 2); assert.equal(late.site, 'Late Site'); assert.equal(late.days, 6);
  assert.ok(reg.summary.late >= 1);
  const before = ok(await S.call('GET', `/api/rent/on-rent?date=${day(-6)}`)); assert.ok(!before.rows.some((r: any) => r.booking === b3.number));       // not out yet then
  assert.equal((await S.call('GET', `/api/rent/on-rent?date=${day(1)}`)).status, 400);
  const u = ok(await S.call('GET', `/api/rent/utilisation?from=${day(-70)}&to=${day(0)}&idle=1`));
  const props = u.items.find((i: any) => i.id === id.props); assert.ok(props.on_days >= 100 * 71 + 10 * 6); assert.equal(props.capacity, props.owned * 71);
  assert.equal(props.pct, Math.round(props.on_days * 10000 / props.capacity) / 100); assert.ok(props.revenue > 0);
  const gen = u.items.find((i: any) => i.id === id.gen); const units = u.units.filter((x: any) => x.item === gen.name);
  assert.ok(Math.abs(units.reduce((a: number, x: any) => a + x.revenue, 0) - gen.revenue) < 0.05 * units.length);                            // unit revenue adds up to the item
  assert.ok(units.every((x: any) => x.on_days <= x.available_days)); assert.ok(u.idle.every((x: any) => x.status === 'available' && x.idle_days >= 1));
  assert.equal((await S.call('GET', `/api/rent/utilisation?from=${day(0)}&to=${day(-1)}`)).status, 400);
});

test('rnt08.flow: public booking page with live availability, request to quote, customer portal hires and requests, store role delivers, module off closes both', async () => {
  assert.equal(quotePeriod(40, { day: 1, month: 20 }), 'month'); assert.equal(quotePeriod(10, { day: 1, week: 5, month: 20 }), 'week'); assert.equal(quotePeriod(3, { week: 5 }), 'week');
  const pub = async (method: string, url: string, payload?: any) => { const r = await S.app.inject({ method: method as any, url, payload }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };
  const pg = ok(await S.call('POST', '/api/rent/page', { page_on: false, page_intro: 'Props and plates in Pune' })); assert.ok(pg.page_key.length >= 16);
  assert.equal((await pub('GET', `/api/rent-pub/p/${pg.page_key}`)).status, 404);                                                       // closed
  ok(await S.call('POST', '/api/rent/page', { page_on: true, page_intro: 'Props and plates in Pune' }));
  const page = ok(await pub('GET', `/api/rent-pub/p/${pg.page_key}`)); assert.equal(page.intro, 'Props and plates in Pune'); const props = page.items.find((i: any) => i.id === id.props); assert.ok(props.rates.day != null);
  const owned = (await S.db.query(`select qty_owned::float q from rent_item where id = $1`, [id.props])).rows[0].q;
  const chk = ok(await pub('POST', `/api/rent-pub/p/${pg.page_key}/check`, { start_on: day(1), end_on: day(10), lines: [{ rent_item_id: id.props, qty: 5 }] })); assert.equal(chk.all_free, true); assert.equal(chk.days, 10); assert.ok(chk.amount > 0);
  const big = ok(await pub('POST', `/api/rent-pub/p/${pg.page_key}/check`, { start_on: day(1), end_on: day(10), lines: [{ rent_item_id: id.props, qty: owned + 1 }] })); assert.equal(big.all_free, false);
  assert.equal((await pub('POST', `/api/rent-pub/p/${pg.page_key}/check`, { start_on: day(-1), end_on: day(10), lines: [{ rent_item_id: id.props, qty: 5 }] })).status, 400);
  const bad = { name: 'Om Constructions', phone: '12345', site_address: 'Plot 9, Wakad', start_on: day(1), end_on: day(40), lines: [{ rent_item_id: id.props, qty: 50 }] };
  assert.equal((await pub('POST', `/api/rent-pub/p/${pg.page_key}/request`, bad)).status, 400);
  const sent = ok(await pub('POST', `/api/rent-pub/p/${pg.page_key}/request`, { ...bad, phone: '98200 11223', state_code: '27', site: 'Wakad tower', agree: true }));
  assert.ok(sent.number.startsWith('RRQ/'));
  const list = ok(await S.call('GET', '/api/rent/requests')); const rq = list.requests.find((r: any) => r.number === sent.number); assert.equal(rq.kind, 'booking'); assert.equal(list.counts.booking >= 1, true);
  const q = ok(await S.call('POST', `/api/rent/requests/${rq.id}/quote`, { new_customer: true }));
  const bk = ok(await S.call('GET', `/api/rent/bookings/${q.booking_id}`)); assert.equal(bk.status, 'quote'); assert.equal(bk.customer, 'Om Constructions'); assert.equal(bk.lines[0].period, 'month'); assert.equal(bk.billing, 'monthly');
  assert.equal((await S.call('POST', `/api/rent/requests/${rq.id}/quote`, { new_customer: true })).status, 409);                         // already done
  // the customer portal: hires, on site, a pickup request; withdraw; the team marks it done
  const tok = ok(await S.call('POST', '/api/portal/links', { ledger_id: id.cust, days: 30 })).token;
  const mine = ok(await pub('GET', `/api/rent-pub/v/${tok}`)); const onSite = mine.bookings.find((b: any) => b.on_site); assert.ok(onSite); assert.ok(mine.items.length);
  assert.equal((await pub('POST', `/api/rent-pub/v/${tok}/request`, { kind: 'pickup', booking_id: onSite.id, date: day(-1) })).status, 400);
  const pk = ok(await pub('POST', `/api/rent-pub/v/${tok}/request`, { kind: 'pickup', booking_id: onSite.id, date: day(2), note: 'Slab done' }));
  assert.equal((await pub('POST', `/api/rent-pub/v/${tok}/request`, { kind: 'pickup', booking_id: onSite.id, date: day(3) })).status, 400);  // asked already
  const ext = ok(await pub('POST', `/api/rent-pub/v/${tok}/request`, { kind: 'extend', booking_id: onSite.id, end_on: day(200) }));
  const again = ok(await pub('GET', `/api/rent-pub/v/${tok}`)); const er = again.requests.find((r: any) => r.number === ext.number);
  ok(await pub('POST', `/api/rent-pub/v/${tok}/request/${er.id}/withdraw`, {})); assert.equal((await pub('POST', `/api/rent-pub/v/${tok}/request/${er.id}/withdraw`, {})).status, 409);
  const pr = ok(await S.call('GET', '/api/rent/requests')).requests.find((r: any) => r.number === pk.number);
  assert.equal((await S.call('POST', `/api/rent/requests/${pr.id}/done`, {})).status, 400); ok(await S.call('POST', `/api/rent/requests/${pr.id}/done`, { reply: 'Truck on the 2nd' }));
  assert.equal(ok(await pub('GET', `/api/rent-pub/v/${tok}`)).requests.find((r: any) => r.number === pk.number).reply, 'Truck on the 2nd');
  // the yard (store role) may send goods on hire
  const role = (r: string) => S.db.query(`update user_company set role_id = (select id from role where tenant_id is null and code = $2) where user_id = $1`, [S.user, r]);
  const yb = ok(await S.call('POST', '/api/rent/bookings', { ledger_id: id.cust, start_on: day(0), end_on: day(5), billing: 'end', lines: [{ rent_item_id: id.props, qty: 5, period: 'day', rate: 2 }] }));
  ok(await S.call('POST', `/api/rent/bookings/${yb.id}/confirm`, {}));
  await role('store'); ok(await S.call('POST', `/api/rent/bookings/${yb.id}/deliver`, { lines: [{ line_id: yb.lines[0].id, qty: 5 }], vehicle: 'mh12ab1234' }));
  await role('guard'); assert.equal((await S.call('POST', `/api/rent/bookings/${yb.id}/return`, { lines: [{ line_id: yb.lines[0].id, qty: 5 }] })).status, 403);
  await role('owner');
  // module off: both doors close
  await S.db.query(`insert into company_module (company_id, module_key, enabled) values ($1,'rental',false) on conflict (company_id, module_key) do update set enabled = false`, [S.company]); forget();
  assert.equal((await pub('GET', `/api/rent-pub/p/${pg.page_key}`)).status, 404); assert.equal((await pub('GET', `/api/rent-pub/v/${tok}`)).status, 404);
  await S.db.query(`delete from company_module where company_id = $1 and module_key = 'rental'`, [S.company]); forget();
});
