// GST-17/18 e-way bill (practice): Part A and B from an invoice or challan, validity by distance to midnight IST,
// vehicle updates, extension in the 8-hour window, cancellation within 24 hours, documents locked while it is active.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { validUntil } from '../server/src/routes/ewaybill.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const v: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

test('gst.ewaybill: validity is a day per 200 km (20 km over-dimensional), ending at midnight IST', () => {
  const start = new Date('2026-12-06T04:30:00Z');   // 10:00 IST
  assert.equal(validUntil(start, 150, false).toISOString(), '2026-12-07T18:29:59.000Z');
  assert.equal(validUntil(start, 450, false).toISOString(), '2026-12-09T18:29:59.000Z');
  assert.equal(validUntil(start, 50, true).toISOString(), '2026-12-09T18:29:59.000Z');
  assert.equal(validUntil(new Date('2026-12-06T20:00:00Z'), 10, false).toISOString(), '2026-12-08T18:29:59.000Z');   // 01:30 IST on the 7th
});

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01' }));
  ok(await S.call('PUT', '/api/company/profile', { name: 'Sharma Traders', address: { line1: '12 MG Road', city: 'Pune', pin: '411001' } }));
  const L = async (k: string, b: any) => (id[k] = ok(await S.call('POST', '/api/ledgers', b)).id);
  await L('sup', { name: 'Kajaria Depot', group_id: await S.group('sc'), gstin: '27AAACK1234Q1ZD' });
  await L('cus', { name: 'Bangalore Homes', group_id: await S.group('sd'), gstin: '29AAACR5055K1Z3', contact: { address: '5 MG Road', city: 'Bengaluru', pin: '560001' } });
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile', hsn: '690721', uqc: 'BOX', gst_rate: 18 })).id;
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: today, ref_no: 'KD-1', party_id: id.sup, lines: [{ item_id: id.tile, qty: 500, rate: 300 }] }));
  v.big = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: today, party_id: id.cus, lines: [{ item_id: id.tile, qty: 100, rate: 500 }] }));   // 59,000
  v.small = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: today, party_id: id.cus, lines: [{ item_id: id.tile, qty: 2, rate: 500 }] }));
  v.dc = ok(await S.call('POST', '/api/orders', { kind: 'delivery_challan', date: today, party_id: id.cus, lines: [{ item_id: id.tile, qty: 120, rate: 500 }] }));
});
after(async () => { await S.done(); });

test('gst.ewaybill: needed above the limit; Part A and B checked like the portal; the invoice is locked while active', async () => {
  const l = ok(await S.call('GET', `/api/ewaybill?from=${today}&to=${today}`));
  const st = (x: any) => l.rows.find((r: any) => r.id === x.id).state;
  assert.deepEqual([st(v.big), st(v.small), st(v.dc)], ['Pending', 'Not required', 'Pending']);
  let c = ok(await S.call('POST', '/api/ewaybill/check', { voucher_id: v.big.id, vehicle_no: 'MH 12 AB 12' }));
  assert.ok(c.errors.some((e: string) => /distance/.test(e)) && c.errors.some((e: string) => /Vehicle number/.test(e)));
  c = ok(await S.call('POST', '/api/ewaybill/check', { voucher_id: v.big.id, distance_km: 840, vehicle_no: 'mh-12-ab-1234' }));
  assert.deepEqual(c.errors, []);
  assert.deepEqual([c.json.docType, c.json.subSupplyType, c.json.toStateCode, c.json.igstValue, c.json.totInvValue, c.json.vehicleNo, c.json.itemList[0].igstRate], ['INV', '1', 29, 9000, 59000, 'MH12AB1234', 18]);
  const g = ok(await S.call('POST', '/api/ewaybill', { voucher_id: v.big.id, distance_km: 840, vehicle_no: 'MH12AB1234' }));
  assert.equal(g.ewb_no.length, 12); assert.equal(new Date(g.valid_until).toISOString(), validUntil(new Date(), 840, false).toISOString());
  assert.equal((await S.call('POST', '/api/ewaybill', { voucher_id: v.big.id, distance_km: 840, vehicle_no: 'MH12AB1234' })).status, 409);
  assert.equal((await S.call('POST', `/api/vouchers/${v.big.id}/cancel`, { reason: 'x' })).status, 409);
  v.ewbBig = g;
});

test('gst.ewaybill: Part A only for a challan, then vehicle; updates keep validity; extension only near expiry', async () => {
  const g = ok(await S.call('POST', '/api/ewaybill', { doc_id: v.dc.id, distance_km: 450, transporter_id: '27AAACK1234Q1ZD', transporter_name: 'Kajaria Logistics' }));
  assert.equal(g.valid_until, null);
  let l = ok(await S.call('GET', `/api/ewaybill?from=${today}&to=${today}`)); assert.equal(l.rows.find((r: any) => r.id === v.dc.id).state, 'Part B pending');
  assert.equal((await S.call('POST', `/api/ewaybill/${g.id}/extend`, { reason: '5', remaining_km: 100, place: 'Satara' })).status, 409);
  const p1 = ok(await S.call('POST', `/api/ewaybill/${g.id}/vehicle`, { vehicle_no: 'MH12XY9876', place: 'Pune' }));
  assert.ok(p1.valid_until);
  assert.equal((await S.call('POST', `/api/ewaybill/${g.id}/vehicle`, { vehicle_no: 'MH12XY9877', place: 'Satara' })).status, 400);   // reason needed
  const p2 = ok(await S.call('POST', `/api/ewaybill/${g.id}/vehicle`, { vehicle_no: 'MH12XY9877', place: 'Satara', reason: '1' }));
  assert.equal(new Date(p2.valid_until).getTime(), new Date(p1.valid_until).getTime());
  const early = await S.call('POST', `/api/ewaybill/${g.id}/extend`, { reason: '5', remaining_km: 100, place: 'Kolhapur' }); assert.equal(early.status, 409); assert.match(early.body.error, /Too early/);
  await S.db.query(`update ewaybill set valid_until = now() - interval '1 hour' where id = $1`, [g.id]);
  l = ok(await S.call('GET', `/api/ewaybill?from=${today}&to=${today}`)); assert.equal(l.rows.find((r: any) => r.id === v.dc.id).state, 'Expired');
  assert.equal((await S.call('POST', `/api/ewaybill/${g.id}/vehicle`, { vehicle_no: 'MH12XY9878', place: 'Kolhapur', reason: '1' })).status, 409);
  const x = ok(await S.call('POST', `/api/ewaybill/${g.id}/extend`, { reason: '5', remaining_km: 300, place: 'Kolhapur', pin: '416001', remark: 'Truck accident near Kolhapur' }));
  assert.ok(Math.abs(new Date(x.valid_until).getTime() - validUntil(new Date(), 300, false).getTime()) < 5000);
  await S.db.query(`update ewaybill set valid_until = now() - interval '9 hours' where id = $1`, [g.id]);
  const late = await S.call('POST', `/api/ewaybill/${g.id}/extend`, { reason: '5', remaining_km: 100, place: 'Belgaum' }); assert.equal(late.status, 409); assert.match(late.body.error, /Too late/);
  const h = ok(await S.call('POST', '/api/ewaybill/check', { doc_id: v.dc.id, distance_km: 450 })).history[0].history;
  assert.deepEqual(h.map((e: any) => e.what), ['Part B', 'Part B', 'Extended']);
  assert.equal((await S.call('POST', `/api/orders/${v.dc.id}/cancel`, { reason: 'x' })).status, 409);
});

test('gst.ewaybill: cancel within 24 hours with a reason; then the document can be cancelled', async () => {
  assert.equal((await S.call('POST', `/api/ewaybill/${v.ewbBig.id}/cancel`, { reason: '2' })).status, 400);
  ok(await S.call('POST', `/api/ewaybill/${v.ewbBig.id}/cancel`, { reason: '2', remark: 'Order cancelled by buyer' }));
  ok(await S.call('POST', `/api/vouchers/${v.big.id}/cancel`, { reason: 'Order cancelled' }));
  const dcE = (await S.db.query(`select id from ewaybill where trade_doc_id = $1`, [v.dc.id])).rows[0].id;
  await S.db.query(`update ewaybill set generated_at = now() - interval '25 hours' where id = $1`, [dcE]);
  const r = await S.call('POST', `/api/ewaybill/${dcE}/cancel`, { reason: '4', remark: 'test' }); assert.equal(r.status, 409); assert.match(r.body.error, /24 hours/);
});
