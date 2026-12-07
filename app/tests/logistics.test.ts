// LOG-01..03 Logistics: transporters and rates, dispatch planning by weight and capacity, e-way bill gate, proof of delivery, freight bill check.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { freightFor } from '../server/src/routes/logistics.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  id.nsk1 = ok(await S.call('POST', '/api/ledgers', { name: 'Nashik Hardware', group_id: await S.group('sd'), state_code: '27', contact: { city: 'Nashik' } })).id;
  id.nsk2 = ok(await S.call('POST', '/api/ledgers', { name: 'Godavari Traders', group_id: await S.group('sd'), state_code: '27', contact: { city: 'Nashik' } })).id;
  id.pune = ok(await S.call('POST', '/api/ledgers', { name: 'Pune Steel Mart', group_id: await S.group('sd'), state_code: '27', contact: { city: 'Pune' } })).id;
  id.tr = ok(await S.call('POST', '/api/ledgers', { name: 'Shree Roadlines', group_id: await S.group('sc'), state_code: '27' })).id;
  id.bar = ok(await S.call('POST', '/api/items', { name: 'TMT Bar 12mm', hsn: '7214', uqc: 'NOS', gst_rate: 18 })).id;
  id.wire = ok(await S.call('POST', '/api/items', { name: 'Binding Wire Coil', hsn: '7217', uqc: 'NOS', gst_rate: 18 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.bar, qty: 2000, rate: 500 }));
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.wire, qty: 500, rate: 300 }));
  const today = new Date(Date.now() + 330 * 6e4 - 864e5).toISOString().slice(0, 10); d.today = today;   // yesterday: leaving and delivery times below must not be in the future
  d.i1 = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: today, party_id: id.nsk1, lines: [{ item_id: id.bar, qty: 300, rate: 600 }] }));      // 3,000 kg, over e-way limit
  d.i2 = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: today, party_id: id.nsk2, lines: [{ item_id: id.wire, qty: 40, rate: 400 }] }));     // 1,000 kg
  d.i3 = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: today, party_id: id.pune, lines: [{ item_id: id.bar, qty: 100, rate: 600 }] }));
  d.dc = ok(await S.call('POST', '/api/orders', { kind: 'delivery_challan', date: today, party_id: id.nsk2, lines: [{ item_id: id.wire, qty: 10, rate: 400 }] }));
});
after(async () => { await S.done(); });

test('log.freight: exact vehicle rate first, per kg with minimum, validity', () => {
  const R = [{ transporter_id: 't', to_place: 'Nashik', vehicle_type: '', basis: 'per_kg', rate: 2.5, min_charge: 3000, valid_from: '2026-01-01', valid_to: null },
    { transporter_id: 't', to_place: 'nashik ', vehicle_type: '10 T', basis: 'per_trip', rate: 9000, min_charge: 0, valid_from: '2026-01-01', valid_to: '2026-12-31' }];
  assert.equal(freightFor(R, 't', 'Nashik', '10 T', 4000, '2026-06-01')!.amount, 9000);
  assert.equal(freightFor(R, 't', 'Nashik', '', 4000, '2026-06-01')!.amount, 10000);
  assert.equal(freightFor(R, 't', 'Nashik', '', 500, '2026-06-01')!.amount, 3000);
  assert.equal(freightFor(R, 't', 'Nashik', '10 T', 4000, '2027-01-05')!.amount, 10000);
  assert.equal(freightFor(R, 't', 'Pune', '', 1, '2026-06-01'), null);
});

test('log.masters: transporter, rates and item weights', async () => {
  assert.equal((await S.call('POST', '/api/logistics/transporters', { name: 'Shree Roadlines', trans_id: 'ABC' })).status, 400);
  id.t = ok(await S.call('POST', '/api/logistics/transporters', { name: 'Shree Roadlines', ledger_id: id.tr, trans_id: '27AAACS1234Q1ZD', phone: '9822000000' })).id;
  assert.equal((await S.call('POST', '/api/logistics/transporters', { name: 'Shree Roadlines' })).status, 409);
  ok(await S.call('POST', '/api/logistics/rates', { transporter_id: id.t, from_place: 'Pune', to_place: 'Nashik', vehicle_type: '10 T', basis: 'per_trip', rate: 9000, valid_from: '2026-04-01' }));
  ok(await S.call('POST', '/api/logistics/rates', { transporter_id: id.t, from_place: 'Pune', to_place: 'Nashik', basis: 'per_kg', rate: 2.5, min_charge: 3000, valid_from: '2026-04-01' }));
  assert.equal(ok(await S.call('GET', '/api/logistics/rates')).length, 2);
  ok(await S.call('PUT', '/api/logistics/item-weights', [{ item_id: id.bar, kg: 10 }, { item_id: id.wire, kg: 25 }]));
  assert.equal(ok(await S.call('GET', '/api/logistics/item-weights')).find((w: any) => w.item_id === id.bar).kg, 10);
});

test('log.plan: pending documents by place; capacity; freight expected; e-way bill gate before leaving', async () => {
  const p = ok(await S.call('GET', '/api/logistics/pending')); assert.equal(p.docs.length, 4);
  const n = p.places.find((x: any) => x.place === 'Nashik'); assert.equal(n.docs, 3); assert.equal(n.weight, 3000 + 1000 + 250);
  const load = { date: d.today, transporter_id: id.t, vehicle_type: '10 T', capacity_kg: 4000, stops: [{ voucher_id: d.i1.id }, { voucher_id: d.i2.id }, { trade_doc_id: d.dc.id }] };
  const over = await S.call('POST', '/api/logistics/dispatches', load); assert.equal(over.status, 400); assert.match(over.body.error, /4,250 kg is over/);
  const t = ok(await S.call('POST', '/api/logistics/dispatches', { ...load, capacity_kg: 10000 })); assert.equal(t.number, 'DL/0001'); assert.equal(t.freight, 9000); assert.equal(t.weight, 4250);
  assert.ok(t.warnings.some((w: string) => /has no e-way bill/.test(w))); d.t = t;
  assert.equal((await S.call('POST', '/api/logistics/dispatches', { date: d.today, stops: [{ voucher_id: d.i2.id }] })).status, 400);   // already on DL/0001
  assert.equal(ok(await S.call('GET', '/api/logistics/pending')).docs.length, 1);
  assert.equal((await S.call('POST', `/api/logistics/dispatches/${t.id}/dispatch`, { vehicle_no: 'MH 15 AB 1234' })).status, 400);   // no LR
  const gate = await S.call('POST', `/api/logistics/dispatches/${t.id}/dispatch`, { vehicle_no: 'MH 15 AB 1234', lr_no: 'SR/889' }); assert.equal(gate.status, 400); assert.match(gate.body.error, /e-way bills/);
  const still = ok(await S.call('POST', '/api/logistics/plan', { date: d.today, transporter_id: id.t, vehicle_type: '10 T', stops: [{ voucher_id: d.i3.id }] })); assert.ok(still.warnings.some((w: string) => /No freight rate/.test(w)));
  const pod = await S.call('POST', `/api/logistics/stops/${ok(await S.call('GET', '/api/logistics/dispatches/' + t.id)).stops[0].id}/pod`, { status: 'delivered', received_by: 'x' }); assert.equal(pod.status, 400);   // not left yet
  const go = await S.call('POST', `/api/logistics/dispatches/${t.id}/dispatch`, { vehicle_no: 'MH 15 AB 1234', lr_no: 'SR/889', at: d.today + 'T08:00', override: true, override_reason: 'E-way bill made on the portal' }); assert.equal(go.status, 200, JSON.stringify(go.body));
});

test('log.pod: delivered with photo, short with claim, trip delivered; freight bill checked against rates less claims', async () => {
  const g = ok(await S.call('GET', '/api/logistics/dispatches/' + d.t.id)); assert.equal(g.status, 'dispatched'); assert.equal(g.vehicle_no, 'MH15AB1234');
  const [a, b, c] = g.stops;
  const png = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a', 'hex').toString('base64');
  assert.equal((await S.call('POST', `/api/logistics/stops/${a.id}/pod`, { status: 'delivered' })).status, 400);
  assert.equal((await S.call('POST', `/api/logistics/stops/${a.id}/pod`, { status: 'delivered', received_by: 'Store keeper', at: d.today + 'T07:00' })).status, 400);   // before leaving
  ok(await S.call('POST', `/api/logistics/stops/${a.id}/pod`, { status: 'delivered', received_by: 'Store keeper', at: d.today + 'T14:00', photo: png }));
  const ph = await S.call('GET', `/api/logistics/stops/${a.id}/photo`); assert.equal(ph.status, 200); assert.equal(ph.headers['content-type'], 'image/png');
  assert.equal((await S.call('GET', `/api/logistics/stops/${b.id}/photo`)).status, 404);
  assert.equal((await S.call('POST', `/api/logistics/stops/${b.id}/pod`, { status: 'short', received_by: 'Mr Patil', note: '2 coils damaged' })).status, 400);   // no value
  ok(await S.call('POST', `/api/logistics/stops/${b.id}/pod`, { status: 'short', received_by: 'Mr Patil', note: '2 coils damaged', short_value: 800, at: d.today + 'T15:00' }));
  const last = ok(await S.call('POST', `/api/logistics/stops/${c.id}/pod`, { status: 'delivered', received_by: 'Mr Patil', at: d.today + 'T15:05' })); assert.equal(last.trip_delivered, true);
  assert.equal(ok(await S.call('GET', '/api/logistics/dispatches/' + d.t.id)).status, 'delivered');
  assert.equal((await S.call('POST', `/api/logistics/dispatches/${d.t.id}/cancel`, { reason: 'x' })).status, 400);
  // freight bill: Rs 9,500 against Rs 9,000 agreed, Rs 800 claim to deduct
  const fb = ok(await S.call('POST', '/api/logistics/freight-bills', { transporter_id: id.t, bill_no: 'SRL/77', bill_date: d.today, amount: 9500, dispatch_ids: [d.t.id] }));
  assert.equal(fb.expected, 9000); assert.equal(fb.difference, 500); assert.equal(fb.claims, 800); assert.equal(fb.payable, 8700);
  assert.equal((await S.call('POST', '/api/logistics/freight-bills', { transporter_id: id.t, bill_no: 'SRL/78', bill_date: d.today, amount: 100, dispatch_ids: [d.t.id] })).status, 400);   // trip already billed
  assert.equal((await S.call('POST', `/api/logistics/freight-bills/${fb.id}/approve`, {})).status, 400);   // over the rates, needs a note
  ok(await S.call('POST', `/api/logistics/freight-bills/${fb.id}/dispute`, { note: 'Agreed rate is 9,000' }));
  ok(await S.call('POST', `/api/logistics/freight-bills/${fb.id}/approve`, { note: 'Detention charge for 1 day accepted' }));
  const list = ok(await S.call('GET', '/api/logistics/freight-bills')); assert.equal(list[0].status, 'approved'); assert.deepEqual(list[0].trips, ['DL/0001']);
  const s = ok(await S.call('GET', '/api/logistics/summary')); assert.equal(s.pending_docs, 1); assert.equal(s.claims_open, 0); assert.equal(s.in_transit, 0);
});
