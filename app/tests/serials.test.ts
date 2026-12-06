// Serial numbers: one per unit, checked coming in and going out, with history and warranty.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const v: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('cus', 'Patil Constructions', 'sd', { gstin: '27AAACP1234Q1Z5', is_bill_wise: true });
  await mk('sup', 'Hindware Distributors', 'sc', { gstin: '27AAFFH5678L1Z9', is_bill_wise: true });
  await mk('cap', 'Owner Capital', 'cap', { opening: 60000, opening_dc: 'Cr' });
  id.wc = ok(await S.call('POST', '/api/items', { name: 'Wall Hung WC with Seat', hsn: '6910', uqc: 'NOS', gst_rate: 18, serials_on: true, warranty_months: 24 })).id;
});
after(async () => { await S.done(); });

test('inv.serial: every unit coming in needs a new serial; going out, the serial must be in stock', async () => {
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.wc, qty: 2, rate: 7000, serials: 'wc-001, wc-002' }));
  const bill = { kind: 'purchase', date: '2026-05-05', party_id: id.sup, ref_no: 'HD/12', lines: [{ item_id: id.wc, qty: 3, rate: 7200 }] };
  const none = await S.call('POST', '/api/invoices', bill); assert.equal(none.status, 400); assert.match(none.body.error, /give 3 serial numbers \(0 given\)/);
  const dup = await S.call('POST', '/api/invoices', { ...bill, lines: [{ ...bill.lines[0], serials: ['WC-001', 'WC-003', 'WC-004'] }] });
  assert.equal(dup.status, 400); assert.match(dup.body.error, /WC-001 is already in stock/);
  ok(await S.call('POST', '/api/invoices', { ...bill, lines: [{ ...bill.lines[0], serials: 'WC-003\nWC-004\nWC-005' }] }));
  const sale = { kind: 'sales', date: '2026-05-10', party_id: id.cus, lines: [{ item_id: id.wc, qty: 2, rate: 9800 }] };
  const bad = await S.call('POST', '/api/invoices', { ...sale, lines: [{ ...sale.lines[0], serials: 'WC-001, WC-009' }] });
  assert.equal(bad.status, 400); assert.match(bad.body.error, /WC-009 is not in stock/);
  const half = await S.call('POST', '/api/invoices', { ...sale, lines: [{ ...sale.lines[0], qty: 1.5, serials: 'WC-001, WC-003' }] });
  assert.equal(half.status, 400); assert.match(half.body.error, /whole units/);
  v.sale = ok(await S.call('POST', '/api/invoices', { ...sale, lines: [{ ...sale.lines[0], serials: 'WC-001, WC-003' }] }));
  assert.deepEqual(ok(await S.call('GET', `/api/serials/in-stock?item_id=${id.wc}`)), ['WC-002', 'WC-004', 'WC-005']);
});

test('inv.serial: a serial shows where it went and its warranty; a return brings it back into stock', async () => {
  const [s] = ok(await S.call('GET', '/api/serials?q=wc-001'));
  assert.equal(s.status, 'Sold to Patil Constructions'); assert.equal(s.warranty_to, '2028-05-09');
  assert.deepEqual(s.moves.map((m: any) => m.kind), ['opening', 'sale']);
  ok(await S.call('POST', '/api/returns', { against_id: v.sale.id, date: '2026-05-20', lines: [{ line_no: 1, qty: 1, serials: 'WC-001' }] }));
  const [s2] = ok(await S.call('GET', '/api/serials?q=wc-001'));
  assert.match(s2.status, /^In stock at /);
  // A serial not on that invoice cannot be returned against it.
  assert.equal((await S.call('POST', '/api/returns', { against_id: v.sale.id, date: '2026-05-21', lines: [{ line_no: 1, qty: 1, serials: 'WC-004' }] })).status, 400);
  ok(await S.call('POST', '/api/returns', { against_id: v.sale.id, date: '2026-05-21', lines: [{ line_no: 1, qty: 1, serials: 'WC-003' }] }));
  assert.deepEqual(ok(await S.call('GET', `/api/serials/in-stock?item_id=${id.wc}`)), ['WC-001', 'WC-002', 'WC-003', 'WC-004', 'WC-005']);
});

test('inv.barcode: a scan finds the item by barcode (with its unit), by item code, or by serial number', async () => {
  const it = ok(await S.call('POST', '/api/items', { name: 'Angle Valve 15mm', code: 'AV15', hsn: '8481', uqc: 'NOS', gst_rate: 18,
    barcode: '8901234500017', units: [{ uqc: 'BOX', factor: 10, barcode: '8901234500024' }] }));
  const one = ok(await S.call('GET', '/api/scan/8901234500017')); assert.equal(one.item_id, it.id); assert.equal(one.uqc, 'NOS'); assert.equal(one.by, 'barcode');
  const box = ok(await S.call('GET', '/api/scan/8901234500024')); assert.equal(box.uqc, 'BOX');
  assert.equal(ok(await S.call('GET', '/api/scan/av15')).by, 'code');
  const sn = ok(await S.call('GET', '/api/scan/wc-002')); assert.equal(sn.by, 'serial'); assert.equal(sn.serial_no, 'WC-002'); assert.equal(sn.item_id, id.wc);
  const none = await S.call('GET', '/api/scan/NOPE-1'); assert.equal(none.status, 404);
});
