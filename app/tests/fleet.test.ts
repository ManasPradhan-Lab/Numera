// FLT-01..10 Fleet management: rules (registration, documents, mileage, fuel checks, service due, GST credit, tyre km, spreading),
// and the flows: vehicles and drivers, renewals, challans, accidents, fuel, trips with tolls and driver account, service, tyres,
// costs per km, posting to the books with a cost centre per vehicle, the driver's phone, dashboard and alerts, module switch.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';
import { forget } from '../server/src/lib/console.ts';
import { regNo, showReg, docStatus, remindStep, mileage, fuelFlags, serviceDue, itcBlocked, tyreKm, spread, costPerKm } from '../server/src/fleet/core.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const bad = async (p: Promise<any>, re?: RegExp, code = 400) => { const r = await p; assert.equal(r.status, code, JSON.stringify(r.body)); if (re) assert.match(r.body.error, re); return r.body; };
const ist = (n = 0) => new Date(Date.now() + 330 * 6e4 + n * 864e5).toISOString().slice(0, 10);
let driverCall: (m: string, u: string, p?: unknown) => Promise<{ status: number; body: any }>;

before(async () => {
  S = await signedIn('owner');
  id.cash = await S.ledger('cash');
  id.shop = ok(await S.call('POST', '/api/ledgers', { name: 'Kamal Auto Works', group_id: await S.group('sc'), state_code: '27' })).id;
  id.agent = ok(await S.call('POST', '/api/ledgers', { name: 'Shubh Insurance Agency', group_id: await S.group('sc'), state_code: '27' })).id;
  id.oil = ok(await S.call('POST', '/api/items', { name: 'Engine Oil 15W40 (litre)', hsn: '2710', uqc: 'LTR', gst_rate: 18 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.oil, qty: 100, rate: 300 }));
  id.emp = ok(await S.call('POST', '/api/hr/employees', { name: 'Ramesh Yadav', doj: '2026-04-01', department: 'Transport' })).id;
  // A phone login for the driver (Employee role), linked to his employee record.
  const u = (await S.db.query(`insert into app_user (tenant_id, email, name) select tenant_id, $1, 'Ramesh Yadav' from company where id = $2 returning id`, [`drv${Date.now()}@numera.test`, S.company])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code='employee'))`, [u, S.company]);
  await S.db.query(`update employee set user_id = $1 where id = $2`, [u, id.emp]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, S.company]);
  driverCall = async (method, url, payload) => { const r = await S.app.inject({ method: method as any, url, payload: payload as any, headers: { cookie: 'nm_sid=' + tok } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };
});
after(async () => { await S.done(); });

test('fleet01.rules: registration numbers, document status and reminders, GST credit on vehicles, spreading, cost per km', () => {
  assert.equal(regNo('mh 15 ab-1234'), 'MH15AB1234'); assert.equal(regNo('22 BH 1234 AA'), '22BH1234AA'); assert.equal(regNo('15AB1234'), null); assert.equal(showReg('MH15AB1234'), 'MH 15 AB 1234');
  assert.deepEqual(docStatus('2026-12-20', '2026-12-08', false), { status: 'due', days: 12 }); assert.equal(docStatus('2026-12-01', '2026-12-08', false).status, 'expired');
  assert.equal(docStatus('2026-12-01', '2026-12-08', true).status, 'renewed'); assert.equal(docStatus('2027-06-01', '2026-12-08', false).status, 'valid');
  assert.equal(remindStep(25), '30 days'); assert.equal(remindStep(10), '15 days'); assert.equal(remindStep(3), '7 days'); assert.equal(remindStep(-1), 'expired'); assert.equal(remindStep(45), null);
  assert.equal(itcBlocked('truck', null), false); assert.equal(itcBlocked('car', 5), true); assert.equal(itcBlocked('bus', 40), false); assert.equal(itcBlocked('bus', 12), true); assert.equal(itcBlocked('van', 2), true); assert.equal(itcBlocked('van', null), false);
  assert.equal(spread(36500, '2026-01-01', '2026-12-31', '2026-11-01', '2026-11-30'), 3000); assert.equal(spread(1000, '2026-11-05', null, '2026-11-01', '2026-11-30'), 1000); assert.equal(spread(1000, '2026-10-05', null, '2026-11-01', '2026-11-30'), 0);
  assert.deepEqual(costPerKm({ fuel: 900, service: 100 }, 400), { total: 1000, per_km: 2.5 }); assert.equal(costPerKm({ fuel: 10 }, 0).per_km, null);
});

test('fleet04.rules: mileage by the full-tank method; checks on a fill', () => {
  const f = [{ id: 'a', date: '2026-11-01', odometer: 1000, litres: 50, amount: 4500, full_tank: true }, { id: 'b', date: '2026-11-03', odometer: 1200, litres: 20, amount: 1800, full_tank: false },
    { id: 'c', date: '2026-11-05', odometer: 1500, litres: 30, amount: 2700, full_tank: true }, { id: 'd', date: '2026-11-08', odometer: 1900, litres: 50, amount: 4500, full_tank: true }];
  const m = mileage(f); assert.equal(m.length, 2); assert.deepEqual([m[0].km, m[0].litres, m[0].kmpl, m[0].cost_per_km], [500, 50, 10, 9]); assert.equal(m[1].kmpl, 8);
  const v = { tank_litres: 60, expected_kmpl: 10, fuel: 'diesel' };
  assert.deepEqual(fuelFlags({ date: '2026-11-09', odometer: 2300, litres: 45, rate: 90 }, v, f, 9.5, { low: 70, high: 120 }), []);
  const fl = fuelFlags({ date: '2026-11-08', odometer: 1800, litres: 70, rate: 9 }, v, f, 7, { low: 70, high: 120 });
  assert.ok(fl.some(x => /below the last fill/.test(x))); assert.ok(fl.some(x => /more than the tank/.test(x))); assert.ok(fl.some(x => /Second fill/.test(x))); assert.ok(fl.some(x => /30% below/.test(x))); assert.ok(fl.some(x => /Rate/.test(x)));
});

test('fleet06.rules: service due by km or days, whichever first; tyre km', () => {
  assert.equal(serviceDue({ every_km: 10000, every_days: 180, last_km: 20000, last_on: '2026-10-01' }, 25000, '2026-11-01').status, 'ok');
  const s = serviceDue({ every_km: 10000, every_days: 180, last_km: 20000, last_on: '2026-10-01' }, 29600, '2026-11-01'); assert.equal(s.status, 'due'); assert.equal(s.km_left, 400);
  assert.equal(serviceDue({ every_km: null, every_days: 30, last_km: null, last_on: '2026-10-01' }, 0, '2026-11-01').status, 'overdue');
  assert.equal(tyreKm({ km_run: 5000, status: 'fitted', fitted_odo: 10000 }, 12500), 7500); assert.equal(tyreKm({ km_run: 5000, status: 'stock', fitted_odo: null }, 12500), 5000);
});

test('fleet01.vehicles: register with cost centre, duplicates refused, odometer, driver assignment', async () => {
  await bad(S.call('POST', '/api/fleet/vehicles', { reg_no: 'ABC' }), /registration number/);
  const t = ok(await S.call('POST', '/api/fleet/vehicles', { reg_no: 'mh 15 ab 1234', kind: 'truck', make: 'Tata', model: 'LPT 1613', fuel: 'diesel', tank_litres: 200, expected_kmpl: 5, capacity_kg: 9000, odometer: 50000, odometer_on: ist(-40) }));
  id.truck = t.id; assert.equal(t.reg, 'MH 15 AB 1234');
  await bad(S.call('POST', '/api/fleet/vehicles', { reg_no: 'MH15AB1234' }), /already in the fleet/, 409);
  id.car = ok(await S.call('POST', '/api/fleet/vehicles', { reg_no: 'MH12XY9999', kind: 'car', seats: 5, fuel: 'petrol', expected_kmpl: 14, odometer: 10000, odometer_on: ist(-40) })).id;
  await bad(S.call('POST', '/api/fleet/vehicles', { reg_no: 'MH12HR0001', ownership: 'hired' }), /owner's name/);
  const v = ok(await S.call('GET', '/api/fleet/vehicles/' + id.truck)); assert.equal(v.odometer, 50000); assert.ok(v.cost_centre_id); assert.equal(v.cost_centre, 'MH 15 AB 1234');
  await bad(S.call('POST', `/api/fleet/vehicles/${id.truck}/odometer`, { date: ist(-30), reading: 40000 }), /below the earlier reading/);
  ok(await S.call('POST', `/api/fleet/vehicles/${id.truck}/odometer`, { date: ist(-30), reading: 50100 }));
});

test('fleet02.drivers: licence, login link, assignment moves the driver', async () => {
  await bad(S.call('POST', '/api/fleet/drivers', { name: 'X', licence_no: '12' }), /Licence number/);
  id.drv = ok(await S.call('POST', '/api/fleet/drivers', { name: 'Ramesh Yadav', employee_id: id.emp, licence_no: 'MH14 20110012345', licence_class: 'HMV', licence_expiry: ist(20), phone: '9822011111' })).id;
  id.drv2 = ok(await S.call('POST', '/api/fleet/drivers', { name: 'Sunil Patil', licence_no: 'MH1220150054321', licence_expiry: ist(400) })).id;
  ok(await S.call('POST', `/api/fleet/vehicles/${id.truck}/assign`, { driver_id: id.drv, from_date: ist(-30) }));
  ok(await S.call('POST', `/api/fleet/vehicles/${id.car}/assign`, { driver_id: id.drv2, from_date: ist(-30) }));
  const ds = ok(await S.call('GET', '/api/fleet/drivers')); const r = ds.find((x: any) => x.id === id.drv); assert.equal(r.vehicle, 'MH 15 AB 1234'); assert.equal(r.licence.status, 'due'); assert.equal(r.score, 100);
});

test('fleet03.renewals: documents with renewal history, due list with driver licence, file, challan with recovery, accident claim', async () => {
  await bad(S.call('POST', '/api/fleet/documents', { vehicle_id: id.truck, kind: 'insurance' }), /valid to/);
  const ins = ok(await S.call('POST', '/api/fleet/documents', { vehicle_id: id.truck, kind: 'insurance', number: 'POL-1', valid_from: ist(-355), valid_to: ist(10), cost: 36500 })).id;
  ok(await S.call('POST', '/api/fleet/documents', { vehicle_id: id.truck, kind: 'puc', number: 'PUC-9', valid_from: ist(-200), valid_to: ist(-3), cost: 400 }));
  ok(await S.call('POST', '/api/fleet/documents', { vehicle_id: id.truck, kind: 'fitness', valid_from: ist(-30), valid_to: ist(335), cost: 0, file: 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 test').toString('base64'), file_name: 'fitness.pdf' }));
  let due = ok(await S.call('GET', '/api/fleet/renewals'));
  assert.deepEqual(due.map((x: any) => x.kind).sort(), ['insurance', 'licence', 'puc']); assert.equal(due.find((x: any) => x.kind === 'puc').status, 'expired'); assert.equal(due.find((x: any) => x.kind === 'insurance').step, '15 days');
  // renew the insurance: the old one drops off the due list and stays in history
  d.ins2 = ok(await S.call('POST', '/api/fleet/documents', { vehicle_id: id.truck, kind: 'insurance', number: 'POL-2', valid_from: ist(11), valid_to: ist(375), cost: 38000, paid_by_ledger_id: id.agent, renews_id: ins })).id;
  due = ok(await S.call('GET', '/api/fleet/renewals')); assert.ok(!due.some((x: any) => x.kind === 'insurance'));
  const all = ok(await S.call('GET', `/api/fleet/documents?vehicle_id=${id.truck}&all=1`)); assert.equal(all.filter((x: any) => x.kind === 'insurance').length, 2);
  const fit = all.find((x: any) => x.kind === 'fitness'); const f = await S.call('GET', `/api/fleet/documents/${fit.id}/file`); assert.equal(f.status, 200); assert.equal(f.headers['content-type'], 'application/pdf');
  // challan: driver found from the assignment; paid and recovered from the driver
  const ch = ok(await S.call('POST', '/api/fleet/challans', { vehicle_id: id.truck, challan_no: 'MH-EC-778', date: ist(-5), offence: 'Overloading', amount: 2000, recover: true }));
  assert.equal(ch.driver_id, id.drv); await bad(S.call('POST', '/api/fleet/challans', { vehicle_id: id.truck, challan_no: 'MH-EC-778', date: ist(-5), offence: 'x', amount: 1 }), /already entered/, 409);
  ok(await S.call('POST', `/api/fleet/challans/${ch.id}/status`, { status: 'paid', paid_on: ist(-4), paid_by_ledger_id: id.cash }));
  const acct = ok(await S.call('GET', `/api/fleet/drivers/${id.drv}/account`)); assert.equal(acct.balance, 2000);
  // accident and claim
  const a = ok(await S.call('POST', '/api/fleet/incidents', { vehicle_id: id.truck, driver_id: id.drv, date: ist(-6), kind: 'accident', place: 'Nashik bypass', description: 'Rear-ended at signal', estimate: 25000 })); assert.equal(a.number, 'FA/0001'); d.acc = a.id;
  await bad(S.call('PUT', `/api/fleet/incidents/${a.id}`, { vehicle_id: id.truck, date: ist(-6), description: 'x', status: 'claimed' }), /claim number/);
  ok(await S.call('PUT', `/api/fleet/incidents/${a.id}`, { vehicle_id: id.truck, driver_id: id.drv, date: ist(-6), description: 'Rear-ended at signal', estimate: 25000, claimed: 25000, approved: 20000, received: 20000, received_on: ist(-1), claim_no: 'CLM-55', status: 'settled' }));
  const inc = ok(await S.call('GET', '/api/fleet/incidents'))[0]; assert.equal(inc.gap, 5000);
});

test('fleet04.fuel: fills with mileage and checks, statement import matches and adds', async () => {
  const f1 = ok(await S.call('POST', '/api/fleet/fuel', { vehicle_id: id.truck, date: ist(-20), odometer: 50200, litres: 100, rate: 90, full_tank: true, pay_mode: 'card', station: 'HP Nashik' })); assert.deepEqual(f1.flags, []);
  const f2 = ok(await S.call('POST', '/api/fleet/fuel', { vehicle_id: id.truck, date: ist(-15), odometer: 50700, litres: 100, rate: 90, full_tank: true, pay_mode: 'credit' })); assert.equal(f2.kmpl, 5);
  const f3 = ok(await S.call('POST', '/api/fleet/fuel', { vehicle_id: id.truck, date: ist(-10), odometer: 51000, litres: 100, amount: 9000, full_tank: true, pay_mode: 'driver' }));
  assert.equal(f3.kmpl, 3); assert.ok(f3.flags.some((x: string) => /40% below/.test(x)));
  await bad(S.call('POST', '/api/fleet/fuel', { vehicle_id: id.truck, date: ist(-9), odometer: 51100, litres: 10, rate: 90, amount: 5000 }), /Litres × rate/);
  const ml = ok(await S.call('GET', `/api/fleet/mileage?from=${ist(-30)}&to=${ist(0)}`)).rows.find((r: any) => r.vehicle_id === id.truck);
  assert.equal(ml.km, 800); assert.equal(ml.litres, 200); assert.equal(ml.kmpl, 4); assert.equal(ml.variance_pct, -20); assert.equal(ml.flagged, 1);
  const imp = ok(await S.call('POST', '/api/fleet/fuel/import', { pay_mode: 'card', rows: [{ reg_no: 'MH 15 AB 1234', date: ist(-20), litres: 100.5, amount: 9045, bill_no: 'HP-1' },
    { reg_no: 'MH12XY9999', date: ist(-12), litres: 30, amount: 3150, odometer: 10400, station: 'IOCL' }, { reg_no: 'KA01AA0001', date: ist(-12), litres: 30 }] }));
  assert.equal(imp.matched, 1); assert.equal(imp.added.length, 1); assert.equal(imp.unmatched.length, 1); assert.equal(imp.unmatched[0].why, 'Vehicle not in the fleet');
});

test('fleet05.trips: from dispatch-free start, expenses, FASTag import, close settles the driver, advances', async () => {
  await bad(S.call('POST', '/api/fleet/trips', { vehicle_id: id.truck, from_place: 'Pune', start_odo: 1000 }), /below the vehicle's last reading/);
  const t = ok(await S.call('POST', '/api/fleet/trips', { vehicle_id: id.truck, start_on: ist(-8), from_place: 'Pune', to_place: 'Nashik', purpose: 'Delivery', advance: 5000, advance_ledger_id: id.cash }));
  assert.equal(t.number, 'FT/0001'); d.trip = t.id;
  await bad(S.call('POST', '/api/fleet/trips', { vehicle_id: id.truck, from_place: 'Pune' }), /already on an open trip/);
  ok(await S.call('POST', `/api/fleet/trips/${t.id}/expenses`, { head: 'driver_allowance', amount: 800, paid_by: 'driver' }));
  ok(await S.call('POST', `/api/fleet/trips/${t.id}/expenses`, { head: 'loading', amount: 500, paid_by: 'driver' }));
  ok(await S.call('POST', `/api/fleet/trips/${t.id}/expenses`, { head: 'parking', amount: 200, paid_by: 'company' }));
  const tl = ok(await S.call('POST', '/api/fleet/tolls/import', { rows: [{ reg_no: 'MH15AB1234', at: ist(-8) + ' 10:15', plaza: 'Chalakwadi', amount: 485, txn_id: 'FT-1' }, { reg_no: 'MH15AB1234', at: ist(-8) + ' 10:15', plaza: 'x', amount: 1, txn_id: 'FT-1' }] }));
  assert.equal(tl.added, 1); assert.equal(tl.matched, 1); assert.equal(tl.duplicates, 1);
  await bad(S.call('POST', `/api/fleet/trips/${t.id}/close`, { end_on: ist(-7), end_odo: 900 }), /at least the start/);
  const cl = ok(await S.call('POST', `/api/fleet/trips/${t.id}/close`, { end_on: ist(-7), end_odo: 51420, returned: 1000, returned_ledger_id: id.cash }));
  assert.equal(cl.km, 420); assert.equal(cl.driver_balance, 2000 + 5000 - 1300 - 1000);   // fine recovered + advance - expenses - cash returned
  const tr = ok(await S.call('GET', '/api/fleet/trips/' + t.id)); assert.equal(tr.expenses, 800 + 500 + 200 + 485); assert.equal(tr.status, 'closed');
  await bad(S.call('POST', `/api/fleet/trips/${t.id}/expenses`, { head: 'food', amount: 100, paid_by: 'driver' }), /settled/);
  const hired = ok(await S.call('POST', '/api/fleet/trips', { vehicle_id: id.car, start_on: ist(-3), from_place: 'Pune', kind: 'hired_out', customer_ledger_id: id.agent, freight: 3000 }));
  ok(await S.call('POST', `/api/fleet/trips/${hired.id}/expenses`, { head: 'toll', amount: 300, paid_by: 'company' }));
  ok(await S.call('POST', `/api/fleet/trips/${hired.id}/close`, { end_on: ist(-2), end_odo: 10600 }));
  assert.equal(ok(await S.call('GET', '/api/fleet/trips/' + hired.id)).profit, 2700);
});

test('fleet06.service: standard plans, due list, job card with parts from stock, close resets the plans, defects', async () => {
  const p = ok(await S.call('POST', '/api/fleet/service-plans', { vehicle_id: id.truck, standard: true })); assert.equal(p.added, 6);
  ok(await S.call('POST', '/api/fleet/service-plans', { vehicle_id: id.car, name: 'Oil change', every_km: 500, last_km: 10000, last_on: ist(-40) }));
  const due = ok(await S.call('GET', '/api/fleet/service-due')); const oil = due.find((x: any) => x.name === 'Oil change'); assert.equal(oil.status, 'overdue');
  const df = ok(await S.call('POST', '/api/fleet/defects', { vehicle_id: id.car, description: 'Brake noise', severity: 'high' })).id;
  const j = ok(await S.call('POST', '/api/fleet/jobs', { vehicle_id: id.car, kind: 'repair', complaint: 'Brake noise and oil', plan_ids: [oil.id], defect_ids: [df], supplier_ledger_id: id.shop, opened_on: ist(-2) })); assert.equal(j.number, 'FJ/0001');
  assert.equal(ok(await S.call('GET', '/api/fleet/vehicles/' + id.car)).status, 'in_shop');
  const parts = ok(await S.call('POST', `/api/fleet/jobs/${j.id}/parts`, { date: ist(-2), lines: [{ item_id: id.oil, qty: 4 }] })); assert.equal(parts.value, 1200);
  await bad(S.call('POST', `/api/fleet/jobs/${j.id}/cancel`, {}), /Parts were issued/);
  const cl = ok(await S.call('POST', `/api/fleet/jobs/${j.id}/close`, { closed_on: ist(-1), work_done: 'Pads changed, oil changed', labour_cost: 800, outside_cost: 1700, gst: 450, bill_no: 'KAW/77', odometer: 10650 }));
  assert.equal(cl.total, 3700); assert.match(cl.gst_note, /17\(5\)/);   // a car: GST on its repairs is not input credit
  assert.equal(ok(await S.call('GET', '/api/fleet/vehicles/' + id.car)).status, 'active');
  assert.equal(ok(await S.call('GET', '/api/fleet/service-plans?vehicle_id=' + id.car))[0].last_km, 10650);
  assert.equal(ok(await S.call('GET', '/api/fleet/defects?all=1')).find((x: any) => x.id === df).status, 'fixed');
});

test('fleet07.tyres: fit, position taken, rotate, remove with km, retread, refit carries the retread cost, scrap', async () => {
  const a = ok(await S.call('POST', '/api/fleet/tyres', { serial_no: 'mrf-001', make: 'MRF', size: '10.00R20', cost: 24000, bought_on: ist(-30) })).id;
  const b = ok(await S.call('POST', '/api/fleet/tyres', { serial_no: 'MRF-002', make: 'MRF', size: '10.00R20', cost: 24000 })).id;
  await bad(S.call('POST', '/api/fleet/tyres', { serial_no: 'MRF-001' }), /already in the register/, 409);
  ok(await S.call('POST', `/api/fleet/tyres/${a}/move`, { action: 'fit', vehicle_id: id.truck, position: 'fl', odometer: 50000, date: ist(-30) }));
  await bad(S.call('POST', `/api/fleet/tyres/${b}/move`, { action: 'fit', vehicle_id: id.truck, position: 'FL' }), /is at FL/);
  ok(await S.call('POST', `/api/fleet/tyres/${a}/move`, { action: 'rotate', position: 'FR', odometer: 50500, date: ist(-20) }));
  const rm = ok(await S.call('POST', `/api/fleet/tyres/${a}/move`, { action: 'remove', odometer: 51000, date: ist(-6) })); assert.equal(rm.km, 500);
  ok(await S.call('POST', `/api/fleet/tyres/${a}/move`, { action: 'retread', cost: 6000, date: ist(-5) }));
  ok(await S.call('POST', `/api/fleet/tyres/${a}/move`, { action: 'fit', vehicle_id: id.truck, position: 'RLO', date: ist(-4) }));
  const t = ok(await S.call('GET', '/api/fleet/tyres')).find((x: any) => x.id === a); assert.equal(t.km_run, 1000); assert.equal(t.retreads, 1);
  const h = ok(await S.call('GET', `/api/fleet/tyres/${a}/history`)); assert.deepEqual(h.filter((x: any) => x.action === 'fit').map((x: any) => x.cost), [24000, 6000]);
  await bad(S.call('POST', `/api/fleet/tyres/${a}/move`, { action: 'scrap' }), /Remove the tyre/);
  ok(await S.call('POST', `/api/fleet/tyres/${b}/move`, { action: 'scrap', date: ist(-1) }));
});

test('fleet08.costs: cost per km by head; posting to the books by paying account with vehicle cost centres', async () => {
  const c = ok(await S.call('GET', `/api/fleet/costs?from=${ist(-30)}&to=${ist(0)}`)); const t = c.rows.find((r: any) => r.vehicle_id === id.truck);
  assert.equal(t.heads.fuel, 27000); assert.equal(t.heads.tyres, 30000); assert.equal(t.heads.trip, 1985); assert.equal(t.heads.fines, 0);   // fine recovered from the driver
  assert.ok(t.heads.renewals > 0); assert.ok(t.km > 1000); assert.ok(t.per_km > 0);
  const car = c.rows.find((r: any) => r.vehicle_id === id.car); assert.equal(car.heads.service, 1200 + 800 + 1700 + 450);
  const un = ok(await S.call('GET', '/api/fleet/unposted'));
  const kinds = new Set(un.map((i: any) => i.kind)); for (const k of ['fuel', 'document', 'challan', 'trip_expense', 'job', 'driver_trip', 'driver_txn']) assert.ok(kinds.has(k), k);
  // documents paid through the agent: their own account
  const docs = un.filter((i: any) => i.kind === 'document' && i.ledger_id === id.agent);
  const p1 = ok(await S.call('POST', '/api/fleet/post', { date: ist(0), items: docs.map((i: any) => ({ kind: i.kind, id: i.id })) })); assert.equal(p1.vouchers.length, 1);
  // everything else: the rest paid in cash; the driver's fuel and expenses go to his advance account
  const rest = un.filter((i: any) => !docs.includes(i));
  const p2 = ok(await S.call('POST', '/api/fleet/post', { date: ist(0), credit_ledger_id: id.cash, items: rest.map((i: any) => ({ kind: i.kind, id: i.id })) }));
  assert.ok(p2.vouchers.length >= 3);   // cash payment, cash receipt (returned), journal to the driver, journal to the workshop
  assert.equal(ok(await S.call('GET', '/api/fleet/unposted')).length, 0);
  await bad(S.call('POST', '/api/fleet/post', { items: [{ kind: 'fuel', id: rest[0].id }] }), /already posted/);
  // vehicle cost centre carries the fuel; the driver's advance ledger nets to what he still owes
  const cc = (await S.db.query(`select coalesce(sum(a.amount),0)::float s from cost_allocation a join cost_centre cc on cc.id = a.cost_centre_id join voucher_line vl on vl.id = a.voucher_line_id join ledger l on l.id = vl.ledger_id
    where cc.company_id = $1 and cc.name = 'MH 15 AB 1234' and l.system_code = 'flt_fuel'`, [S.company]).catch(() => ({ rows: [{ s: -1 }] }))).rows[0].s;
  assert.equal(cc, 27000);
  const dl = (await S.db.query(`select coalesce(sum(vl.dr - vl.cr),0)::float b from voucher_line vl join ledger l on l.id = vl.ledger_id where l.company_id = $1 and l.name = 'Driver Advance - Ramesh Yadav'`, [S.company])).rows[0].b;
  assert.equal(dl, 5000 - 1300 - 1000 - 9000);   // advance - trip expenses - cash returned - fuel he paid (the fine is recovered from salary, outside the books here)
});

test('fleet09.driver: phone page for the driver\'s own vehicle: inspection raises defects, fuel, trip start, expense, end', async () => {
  const me = ok(await driverCall('GET', '/api/fleet-driver/me')); assert.equal(me.driver.name, 'Ramesh Yadav'); assert.equal(me.vehicle.reg, 'MH 15 AB 1234'); assert.equal(me.inspected_today, null);
  await bad(driverCall('POST', '/api/fleet-driver/inspection', { items: [] }), /Mark/);
  const items = me.checklist.map((x: string) => ({ item: x, ok: x !== 'Horn', note: x === 'Horn' ? 'Not working' : '' }));
  const insp = ok(await driverCall('POST', '/api/fleet-driver/inspection', { items, odometer: 51420 })); assert.equal(insp.defects, 1); assert.equal(insp.all_ok, false);
  const tr = ok(await driverCall('POST', '/api/fleet-driver/trip/start', { from_place: 'Pune', to_place: 'Satara', start_odo: 51420 })); assert.match(tr.number, /^FT\//);
  ok(await driverCall('POST', '/api/fleet-driver/trip/expense', { head: 'toll', amount: 250 }));
  const fu = ok(await driverCall('POST', '/api/fleet-driver/fuel', { odometer: 51500, litres: 20, rate: 90, full_tank: false, photo: 'data:image/png;base64,' + Buffer.from('png').toString('base64') }));
  assert.ok(fu.id);
  const end = ok(await driverCall('POST', '/api/fleet-driver/trip/end', { end_odo: 51650 })); assert.equal(end.km, 230);
  // the driver cannot use the office routes
  assert.equal((await driverCall('POST', '/api/fleet/vehicles', { reg_no: 'MH01AA0001' })).status, 403);
  const me2 = ok(await driverCall('GET', '/api/fleet-driver/me')); assert.equal(me2.inspected_today, 'issues'); assert.equal(me2.trip, null); assert.equal(me2.defects.length, 1);
});

test('fleet10.dashboard: counts, month costs, alerts; switched off: routes 403 and the driver page refuses', async () => {
  const dsh = ok(await S.call('GET', '/api/fleet/dashboard')); assert.equal(dsh.vehicles.total, 2); assert.ok(dsh.renewals.expired >= 1); assert.equal(dsh.defects.open, 1); assert.ok(dsh.service.overdue + dsh.service.due >= 0);
  const al = ok(await S.call('GET', '/api/fleet/alerts')); assert.ok(al.some((a: any) => a.code === 'fleet_docs_expired'));
  const all = ok(await S.call('GET', '/api/alerts')); assert.ok((all.alerts ?? all).some((a: any) => a.code === 'fleet_docs_expired'));
  await S.db.query(`insert into company_module (company_id, module_key, enabled) values ($1,'fleet',false) on conflict (company_id, module_key) do update set enabled = false`, [S.company]); forget();
  try {
    assert.equal((await S.call('GET', '/api/fleet/vehicles')).status, 403);
    assert.equal(ok(await driverCall('GET', '/api/fleet-driver/me')).driver, null);   // the Drive tab hides
    assert.equal((await driverCall('POST', '/api/fleet-driver/defect', { description: 'x' })).status, 403);
    const a2 = ok(await S.call('GET', '/api/alerts')); assert.ok(!(a2.alerts ?? a2).some((a: any) => String(a.code).startsWith('fleet_')));
  } finally { await S.db.query(`delete from company_module where company_id = $1 and module_key = 'fleet'`, [S.company]); forget(); }
});
