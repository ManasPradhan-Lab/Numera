// SVC-01..04 Service and warranty: AMC contracts with billing and visits, warranty from sales, tickets with cover, spares and sign-off, complaints with CAPA.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { billPeriods, visitPlan, contractState } from '../server/src/routes/service.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const y = new Date().getFullYear();
before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Kothari Hospital', group_id: await S.group('sd'), state_code: '27' })).id;
  id.cus2 = ok(await S.call('POST', '/api/ledgers', { name: 'Shah Clinic', group_id: await S.group('sd'), state_code: '27' })).id;
  id.amc = ok(await S.call('POST', '/api/items', { name: 'Annual Maintenance Service', hsn: '998719', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
  id.ups = ok(await S.call('POST', '/api/items', { name: 'Online UPS 10 kVA', hsn: '8504', uqc: 'NOS', gst_rate: 18, serials_on: true, warranty_months: 12, sale_rate: 150000 })).id;
  id.bat = ok(await S.call('POST', '/api/items', { name: 'SMF Battery 12V 42Ah', hsn: '8507', uqc: 'NOS', gst_rate: 18, sale_rate: 6500 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.ups, qty: 3, rate: 100000, serials: 'UPS-101, UPS-102, UPS-103' }));
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.bat, qty: 40, rate: 4000 }));
});
after(async () => { await S.done(); });

test('svc.rules: instalments, visit plan, contract state', () => {
  assert.deepEqual(billPeriods('2026-04-01', '2027-03-31', 'upfront', 60000), [{ from: '2026-04-01', to: '2027-03-31', amount: 60000 }]);
  const q = billPeriods('2026-04-01', '2027-03-31', 'quarterly', 100000); assert.equal(q.length, 4); assert.deepEqual(q.map(p => p.amount), [25000, 25000, 25000, 25000]); assert.equal(q[3].from, '2027-01-01'); assert.equal(q[3].to, '2027-03-31');
  const m = billPeriods('2026-01-31', '2026-04-29', 'monthly', 1000); assert.deepEqual(m.map(p => p.from), ['2026-01-31', '2026-02-28', '2026-03-31']); assert.equal(m.reduce((a, p) => a + p.amount, 0), 1000); assert.equal(m[2].amount, 333.34);
  assert.deepEqual(visitPlan('2026-04-01', '2027-03-31', 4), ['2026-05-16', '2026-08-15', '2026-11-15', '2027-02-14']);
  assert.equal(contractState({ status: 'active', from_date: '2026-04-01', to_date: '2027-03-31' }, '2027-03-10'), 'expiring');
  assert.equal(contractState({ status: 'active', from_date: '2026-04-01', to_date: '2027-03-31' }, '2027-04-01'), 'expired');
  assert.equal(contractState({ status: 'renewed', from_date: '2026-04-01', to_date: '2027-03-31' }, '2026-05-01'), 'renewed');
});

test('svc.warranty: registered from serials sold; by hand for older sales; duplicates refused', async () => {
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-10', party_id: id.cus, lines: [{ item_id: id.ups, qty: 2, rate: 150000, serials: 'UPS-101, UPS-102' }] }));
  assert.equal(ok(await S.call('POST', '/api/service/warranties/pull', {})).registered, 2); assert.equal(ok(await S.call('POST', '/api/service/warranties/pull', {})).registered, 0);
  const w = ok(await S.call('GET', '/api/service/warranties?q=UPS-101'))[0]; assert.equal(w.ends_on, '2027-06-09'); assert.equal(w.customer, 'Kothari Hospital'); assert.ok(w.invoice);
  assert.equal((await S.call('POST', '/api/service/warranties', { item_id: id.ups, serial_no: 'ups-101', sold_on: '2025-01-01', months: 12 })).status, 409);
  ok(await S.call('POST', '/api/service/warranties', { item_id: id.ups, serial_no: 'old-55', customer_id: id.cus2, sold_on: '2025-01-15', months: 12 }));
  assert.equal(ok(await S.call('GET', '/api/service/warranties?q=OLD-55'))[0].state, 'expired');
});

test('svc.contract: AMC billed quarterly in advance, visit plan, renewal', async () => {
  assert.equal((await S.call('POST', '/api/service/contracts', { customer_id: id.cus2, from_date: '2026-04-01', to_date: '2027-03-31', value: 48000 })).status, 400);   // no service item
  const k = ok(await S.call('POST', '/api/service/contracts', { customer_id: id.cus2, kind: 'comprehensive', covers: [{ item_id: id.ups, serial_no: 'old-55' }], from_date: '2026-04-01', to_date: '2027-03-31', value: 48000, billing: 'quarterly', item_id: id.amc, visits: 4, response_hours: 6 }));
  assert.equal(k.number, 'AMC/0001'); d.k = k;
  const b = ok(await S.call('POST', `/api/service/contracts/${k.id}/bill`, { date: '2026-08-01' })); assert.equal(b.periods, 2);
  const inv = (await S.db.query(`select sum(l.taxable)::float t from voucher_item l where l.voucher_id = $1`, [b.id])).rows[0]; assert.equal(inv.t, 24000);
  assert.equal((await S.call('POST', `/api/service/contracts/${k.id}/bill`, { date: '2026-08-02' })).status, 400);
  const g = ok(await S.call('GET', '/api/service/contracts/' + k.id)); assert.equal(g.billed, 24000); assert.equal(g.periods.filter((p: any) => p.bill).length, 2); assert.equal(g.visit_plan.length, 4);
  d.k2 = ok(await S.call('POST', `/api/service/contracts/${k.id}/renew`, { value: 52000 })); assert.equal(d.k2.number, 'AMC/0002');
  const g2 = ok(await S.call('GET', '/api/service/contracts/' + d.k2.id)); assert.equal(g2.from_date, '2027-04-01'); assert.equal(g2.to_date, '2028-03-31'); assert.equal(g2.renewed_from, 'AMC/0001');
  assert.equal(ok(await S.call('GET', '/api/service/contracts/' + k.id)).status, 'renewed');
});

test('svc.ticket: cover found from warranty or contract; spares at cost under warranty; chargeable call billed with spares on sign-off', async () => {
  const today = new Date(Date.now() + 330 * 6e4 - 864e5).toISOString().slice(0, 10);   // yesterday (IST): 09:00 today is still ahead before 9 AM
  assert.equal(ok(await S.call('GET', `/api/service/cover?customer_id=${id.cus}&item_id=${id.ups}&serial_no=ups-102&on=2026-12-01`)).cover, 'warranty');
  assert.equal(ok(await S.call('GET', `/api/service/cover?customer_id=${id.cus2}&item_id=${id.ups}&serial_no=OLD-55&on=2026-12-01`)).cover, 'amc');
  assert.equal(ok(await S.call('GET', `/api/service/cover?customer_id=${id.cus}&item_id=${id.ups}&serial_no=UPS-102&on=2027-07-01`)).cover, 'chargeable');
  // under warranty: battery replaced from stock at cost
  const t1 = ok(await S.call('POST', '/api/service/tickets', { customer_id: id.cus, item_id: id.ups, serial_no: 'UPS-102', problem: 'UPS trips on load', priority: 'high', opened_at: today + 'T09:00' }));
  assert.equal(t1.number, 'ST/0001'); assert.equal(t1.cover, 'warranty'); assert.equal(t1.due_at, today + 'T17:00');
  assert.equal((await S.call('POST', `/api/service/tickets/${t1.id}/resolve`, { action: 'x' })).status, 400);   // no engineer
  ok(await S.call('POST', `/api/service/tickets/${t1.id}/assign`, { engineer: 'Ravi' }));
  const sp = ok(await S.call('POST', `/api/service/tickets/${t1.id}/spares`, { lines: [{ item_id: id.bat, qty: 2 }] })); assert.equal(sp.value, 8000);
  assert.equal((await S.call('POST', `/api/service/tickets/${t1.id}/close`, { signed_by: 'Dr Kothari' })).status, 400);   // not resolved
  assert.equal((await S.call('POST', `/api/service/tickets/${t1.id}/resolve`, { action: 'Replaced batteries' })).status, 400);   // no finding on a breakdown
  ok(await S.call('POST', `/api/service/tickets/${t1.id}/resolve`, { finding: 'Two batteries dead', action: 'Replaced 2 batteries', visited_at: today + 'T11:00', resolved_at: today + 'T12:30' }));
  assert.equal((await S.call('POST', `/api/service/tickets/${t1.id}/close`, {})).status, 400);   // no sign-off
  const c1 = ok(await S.call('POST', `/api/service/tickets/${t1.id}/close`, { signed_by: 'Dr Kothari', rating: 5, charge: 999 })); assert.equal(c1.invoice, null);
  const g1 = ok(await S.call('GET', '/api/service/tickets/' + t1.id)); assert.equal(g1.status, 'closed'); assert.equal(g1.late, false); assert.equal(g1.charge, 0);
  // preventive visit needs a contract
  assert.equal((await S.call('POST', '/api/service/tickets', { customer_id: id.cus, kind: 'visit', problem: 'Quarterly check' })).status, 400);
  // chargeable: customer with no cover; spares and visit charge billed on closing
  const t2 = ok(await S.call('POST', '/api/service/tickets', { customer_id: id.cus2, item_id: id.bat, problem: 'Battery bank not charging', engineer: 'Ravi', opened_at: today + 'T10:00' }));
  assert.equal(t2.cover, 'chargeable');
  ok(await S.call('POST', `/api/service/tickets/${t2.id}/spares`, { lines: [{ item_id: id.bat, qty: 1 }] }));
  ok(await S.call('POST', `/api/service/tickets/${t2.id}/resolve`, { finding: 'One cell shorted', action: 'Replaced battery', resolved_at: today + 'T13:00' }));
  assert.equal((await S.call('POST', `/api/service/tickets/${t2.id}/close`, { signed_by: 'Mr Shah', charge: 1500 })).status, 400);   // charge needs a service item
  const c2 = ok(await S.call('POST', `/api/service/tickets/${t2.id}/close`, { signed_by: 'Mr Shah', charge: 1500, item_id: id.amc, rating: 3 })); assert.ok(c2.invoice); assert.equal(c2.total, (6500 + 1500) * 1.18);
  const stock = (await S.db.query(`select sum(qty)::float q from stock_move where item_id = $1`, [id.bat])).rows[0].q; assert.equal(stock, 40 - 2 - 1);
  const a = ok(await S.call('GET', '/api/service/analysis')); const ravi = a.engineers.find((e: any) => e.engineer === 'Ravi');
  assert.equal(ravi.resolved, 2); assert.equal(ravi.rating, 4); assert.equal(a.products.find((p: any) => p.item_id === id.ups).warranty_cost, 8000);
});

test('svc.complaint: CAPA needs root cause, corrective and preventive action before closing', async () => {
  const p = ok(await S.call('POST', '/api/service/complaints', { customer_id: id.cus, item_id: id.ups, batch_or_serial: 'UPS-102', category: 'quality', severity: 'major', description: 'Second battery failure within 6 months', received_on: '2026-11-20' }));
  assert.equal(p.number, 'CC/0001');
  assert.equal((await S.call('POST', `/api/service/complaints/${p.id}/close`, { effective: true })).status, 400);
  assert.equal(ok(await S.call('PUT', `/api/service/complaints/${p.id}`, { containment: 'Batteries of the same lot checked at 3 other sites', why: ['Batteries failed', 'Over-discharged', 'Low-voltage cut-off set too low', ''] })).status, 'investigating');
  assert.equal(ok(await S.call('PUT', `/api/service/complaints/${p.id}`, { root_cause: 'Cut-off set at 10.2 V instead of 10.8 V at factory', corrective: 'Cut-off reset on all 3 units', preventive: 'Final inspection checklist now checks the cut-off' })).status, 'action');
  assert.equal((await S.call('POST', `/api/service/complaints/${p.id}/close`, { effective: false })).status, 400);
  ok(await S.call('POST', `/api/service/complaints/${p.id}/close`, { effective: true }));
  const r = ok(await S.call('GET', '/api/service/complaints')).find((x: any) => x.id === p.id); assert.equal(r.status, 'closed'); assert.equal(r.why.length, 3);
  const s = ok(await S.call('GET', '/api/service/summary')); assert.equal(s.complaints_open, 0); assert.equal(typeof s.tickets_open, 'number');
  void y;
});
