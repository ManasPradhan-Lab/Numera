// GST-20 e-invoice practice mode, GST-19 30-day rule: the IRP request built and checked from the invoice, IRN issued as the IRP
// would (practice), the invoice locked while the IRN is active, cancellation within 24 hours with a reason.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const v: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const ago = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const sell = (party: string, date: string, extra: any = {}) => S.call('POST', '/api/invoices', { kind: 'sales', date, party_id: id[party], lines: [{ item_id: id.svc, qty: 2, rate: 5000 }], ...extra }).then(ok);

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01', einvoice_on: true }));
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Ravi Builders', group_id: await S.group('sd'), gstin: '27AAACK1234Q1ZD' })).id;
  id.exp = ok(await S.call('POST', '/api/ledgers', { name: 'Gulf Tiles LLC', group_id: await S.group('sd'), gst_treatment: 'overseas', state_code: '97' })).id;
  id.walk = ok(await S.call('POST', '/api/ledgers', { name: 'Walk-in Customer', group_id: await S.group('sd'), state_code: '27' })).id;
  id.svc = ok(await S.call('POST', '/api/items', { name: 'Tile Laying Service', hsn: '995461', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
  v.a = await sell('cus', ago(1)); v.b2c = await sell('walk', ago(1));
});
after(async () => { await S.done(); });

test('gst.einvoice: the IRP request is built from the invoice and checked like the IRP does', async () => {
  let r = ok(await S.call('GET', `/api/einvoice/${v.a.id}`));
  assert.ok(r.errors.some((e: string) => /Company address/.test(e)) && r.errors.some((e: string) => /PIN code of Ravi Builders/.test(e)));
  assert.equal((await S.call('POST', `/api/einvoice/${v.a.id}/generate`)).status, 400);
  ok(await S.call('PUT', '/api/company/profile', { name: 'Sharma Traders', legal_name: 'Sharma Traders Pvt Ltd', address: { line1: '12 MG Road', city: 'Pune', pin: '411001' } }));
  assert.equal((await S.call('PUT', '/api/company/profile', { name: 'X', pan: 'AAAAA1111A' })).status, 400);   // PAN must match the GSTIN
  const cus = ok(await S.call('GET', `/api/ledgers/${id.cus}`));
  assert.equal((await S.call('PUT', `/api/ledgers/${id.cus}`, { ...cus, contact: { pin: '011001' } })).status, 400);
  ok(await S.call('PUT', `/api/ledgers/${id.cus}`, { ...cus, contact: { address: 'Plot 4, Hadapsar', city: 'Pune', pin: '411028' } }));
  ok(await S.call('PUT', `/api/invoices/${v.a.id}`, { kind: 'sales', date: ago(1), party_id: id.cus, lines: [{ item_id: id.svc, qty: 2, rate: 5000 }] }));   // pick up the address
  r = ok(await S.call('GET', `/api/einvoice/${v.a.id}`));
  assert.deepEqual(r.errors, []);
  assert.deepEqual([r.json.TranDtls.SupTyp, r.json.DocDtls.Typ, r.json.SellerDtls.Pin, r.json.BuyerDtls.Pos, r.json.ItemList[0].IsServc, r.json.ValDtls.TotInvVal, r.json.ValDtls.CgstVal], ['B2B', 'INV', 411001, '27', 'Y', 11800, 900]);
  const fy = (d: string) => { const y = +d.slice(0, 4), m = +d.slice(5, 7); const s = m >= 4 ? y : y - 1; return `${s}-${String(s + 1).slice(2)}`; };
  assert.equal(r.irn, createHash('sha256').update(`27AABCS1234F1ZR${fy(ago(1))}INV${v.a.number}`.toUpperCase()).digest('hex'));
  assert.equal((await S.call('GET', `/api/einvoice/${v.b2c.id}`)).status, 404);          // B2C is not e-invoiced
});

test('gst.einvoice: practice IRN locks the invoice until cancelled within 24 hours; a cancelled number cannot be reused', async () => {
  assert.equal((await S.call('POST', `/api/einvoice/${v.a.id}/generate`, { mode: 'live' })).status, 409);
  const g = ok(await S.call('POST', `/api/einvoice/${v.a.id}/generate`));
  assert.equal(g.irn.length, 64); assert.equal(g.mode, 'practice');
  assert.equal((await S.call('POST', `/api/einvoice/${v.a.id}/generate`)).status, 409);
  assert.equal((await S.call('PUT', `/api/invoices/${v.a.id}`, { kind: 'sales', date: ago(1), party_id: id.cus, lines: [{ item_id: id.svc, qty: 1, rate: 5000 }] })).status, 409);
  assert.equal((await S.call('POST', `/api/vouchers/${v.a.id}/cancel`, { reason: 'wrong' })).status, 409);
  const e = ok(await S.call('GET', `/api/einvoice/${v.a.id}`)); assert.match(e.active.signed_qr, /PRACTICE$/);
  assert.equal((await S.call('POST', `/api/einvoice/${v.a.id}/cancel`, { reason: '2' })).status, 400);
  ok(await S.call('POST', `/api/einvoice/${v.a.id}/cancel`, { reason: '2', remark: 'Wrong quantity' }));
  const again = await S.call('POST', `/api/einvoice/${v.a.id}/generate`); assert.equal(again.status, 409); assert.match(again.body.error, /cancelled/);
  ok(await S.call('POST', `/api/vouchers/${v.a.id}/cancel`, { reason: 'IRN cancelled, re-billed' }));
});

test('gst.einvoice: exports go as EXPWOP to URP; with the 30-day rule on, old invoices are flagged and refused', async () => {
  const x = await sell('exp', ago(2), { lut: true });
  const r = ok(await S.call('GET', `/api/einvoice/${x.id}`));
  assert.deepEqual([r.json.TranDtls.SupTyp, r.json.BuyerDtls.Gstin, r.json.BuyerDtls.Pos, r.json.ValDtls.IgstVal], ['EXPWOP', 'URP', '96', 0]);
  const late = await sell('cus', ago(40)), soon = await sell('cus', ago(27));
  let l = ok(await S.call('GET', '/api/einvoice'));
  assert.equal(l.rows.find((y: any) => y.id === late.id).alert, null);                     // rule off by default
  ok(await S.call('PUT', '/api/settings/gst.einv_30day', { value: true }));
  l = ok(await S.call('GET', '/api/einvoice'));
  assert.deepEqual([l.rows.find((y: any) => y.id === late.id).alert, l.rows.find((y: any) => y.id === soon.id).alert, l.counts.late, l.counts.soon], ['late', 'soon', 1, 1]);
  assert.equal(l.rows.find((y: any) => y.id === v.a.id).state, 'Invoice cancelled');
  const ref = await S.call('POST', `/api/einvoice/${late.id}/generate`); assert.equal(ref.status, 409); assert.match(ref.body.error, /30 days/);
  ok(await S.call('POST', `/api/einvoice/${soon.id}/generate`));
});

test('gst.einvoice: bulk generation issues each IRN on its own and reports the ones refused', async () => {
  const a = await sell('cus', ago(1)), b = await sell('cus', ago(2));
  const r = ok(await S.call('POST', '/api/einvoice/bulk', { ids: [a.id, b.id, v.b2c.id, a.id] }));
  assert.deepEqual([r.done, r.failed], [2, 2]);
  assert.match(r.results[2].error, /registered buyers/); assert.match(r.results[3].error, /already has an IRN/);
  assert.equal((await S.call('POST', '/api/einvoice/bulk', { ids: [] })).status, 400);
});
