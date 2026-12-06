// PUR-07/08: supplier's private page, invoices and documents sent in, vendor onboarding, approval and blocking.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>; const id: Record<string, string> = {}; let token = '';
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF').toString('base64');
const open = (url: string, method = 'GET', payload?: any) => S.app.inject({ method: method as any, url, payload }).then(r => ({ status: r.statusCode, body: JSON.parse(r.body || '{}') }));
before(async () => {
  S = await signedIn('owner');
  id.sup = (await S.call('POST', '/api/ledgers', { name: 'Shree Cements', group_id: await S.group('sc'), party_type: 'supplier', gstin: '27AAACS1234A1Z5', is_bill_wise: true })).body.id;
  id.cust = (await S.call('POST', '/api/ledgers', { name: 'Rao and Sons', group_id: await S.group('sd'), party_type: 'customer' })).body.id;
  const r = await S.call('POST', '/api/vouchers', { type: 'purchase', date: '2026-05-05', ref_no: 'SC-101', lines: [{ ledger_id: await S.ledger('purchase'), dr: 11800 }, { ledger_id: id.sup, cr: 11800 }] }); assert.equal(r.status, 200, JSON.stringify(r.body));
  token = (await S.call('POST', '/api/portal/links', { ledger_id: id.sup, days: 30 })).body.token;
});
after(async () => { await S.done(); });

test('vendor.portal: the supplier sees what is owed and bills booked; customers\' links do not open it', async () => {
  const r = await open(`/api/portal/s/${token}`); assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.owed, 11800); assert.equal(r.body.bills[0].bill_no, 'SC-101'); assert.equal(r.body.onboarding.status, 'new');
  const ct = (await S.call('POST', '/api/portal/links', { ledger_id: id.cust, days: 30 })).body.token;
  assert.equal((await open(`/api/portal/s/${ct}`)).status, 404);
  assert.equal((await open(`/api/portal/s/${'x'.repeat(40)}`)).status, 404);
});

test('vendor.bill: an invoice sent in is checked, returned with a reason, sent again and marked booked', async () => {
  const bad = await open(`/api/portal/s/${token}/bill`, 'POST', { bill_no: 'SC-102', bill_date: '2026-06-01', amount: 5900, file: Buffer.from('<html>').toString('base64'), name: 'x.html' }); assert.equal(bad.status, 400);
  const ok = await open(`/api/portal/s/${token}/bill`, 'POST', { bill_no: 'sc-102', bill_date: '2026-06-01', amount: 5900, file: PDF, name: 'SC-102.pdf' }); assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal((await open(`/api/portal/s/${token}/bill`, 'POST', { bill_no: 'SC-102', bill_date: '2026-06-01', amount: 5900, file: PDF })).status, 409);
  let list = (await S.call('GET', '/api/vendors/uploads?status=new')).body; assert.equal(list.length, 1); const u = list[0]; assert.equal(u.bill_no, 'SC-102');
  const f = await S.app.inject({ method: 'GET', url: `/api/vendors/uploads/${u.id}/file`}); assert.equal(f.statusCode, 401, 'files need a sign-in');
  assert.equal((await S.call('POST', `/api/vendors/uploads/${u.id}/reject`, {})).status, 400);
  assert.equal((await S.call('POST', `/api/vendors/uploads/${u.id}/reject`, { reason: 'Rate differs from the PO' })).status, 200);
  const seen = (await open(`/api/portal/s/${token}`)).body.uploads[0]; assert.equal(seen.status, 'rejected'); assert.equal(seen.reason, 'Rate differs from the PO');
  assert.equal((await open(`/api/portal/s/${token}/bill`, 'POST', { bill_no: 'SC-102', bill_date: '2026-06-01', amount: 5310, file: PDF })).status, 200, 'a corrected copy replaces the returned one');
  const u2 = (await S.call('GET', '/api/vendors/uploads?status=new')).body[0];
  assert.equal((await S.call('POST', `/api/vendors/uploads/${u2.id}/booked`, {})).status, 400, 'not booked in Purchase Bill yet');
  await S.call('POST', '/api/vouchers', { type: 'purchase', date: '2026-06-02', ref_no: 'SC-102', lines: [{ ledger_id: await S.ledger('purchase'), dr: 5310 }, { ledger_id: id.sup, cr: 5310 }] });
  assert.equal((await S.call('POST', `/api/vendors/uploads/${u2.id}/booked`, {})).status, 200);
  assert.equal((await open(`/api/portal/s/${token}`)).body.uploads[0].status, 'booked');
});

test('vendor.manage: documents, approval needs them (or an override), blocking stops new purchase orders', async () => {
  assert.equal((await open(`/api/portal/s/${token}/doc`, 'POST', { kind: 'pan', file: PDF, name: 'pan.pdf' })).status, 200);
  let v = (await S.call('GET', '/api/vendors')).body.vendors.find((x: any) => x.id === id.sup); assert.equal(v.status, 'documents'); assert.equal(v.docs, 1);
  const no = await S.call('PUT', '/api/vendors/' + id.sup, { status: 'approved' }); assert.equal(no.status, 400); assert.match(no.body.error, /GST registration certificate/);
  assert.equal((await S.call('POST', `/api/vendors/${id.sup}/docs`, { kind: 'gst', file: PDF, name: 'gst.pdf' })).status, 200);
  assert.equal((await S.call('PUT', '/api/vendors/' + id.sup, { status: 'approved', without_docs: true })).status, 200);
  const card = (await S.call('GET', '/api/vendors/' + id.sup)).body; assert.equal(card.profile.status, 'approved'); assert.equal(card.performance.bills, 2);
  assert.equal((await S.call('PUT', '/api/vendors/' + id.sup, { status: 'blocked' })).status, 400, 'blocking needs a reason');
  assert.equal((await S.call('PUT', '/api/vendors/' + id.sup, { status: 'blocked', blocked_reason: 'Quality complaints' })).status, 200);
  const item = (await S.call('POST', '/api/items', { name: 'Cement Bag', uqc: 'BAG', gst_rate: 28, purchase_rate: 350 })).body.id;
  const po = await S.call('POST', '/api/orders', { kind: 'purchase_order', date: '2026-06-05', party_id: id.sup, lines: [{ item_id: item, qty: 10, rate: 350 }] });
  assert.equal(po.status, 400); assert.match(po.body.error, /blocked/);
  assert.equal((await S.call('PUT', '/api/vendors/' + id.sup, { status: 'approved', without_docs: true })).status, 200);
  assert.equal((await S.call('POST', '/api/orders', { kind: 'purchase_order', date: '2026-06-05', party_id: id.sup, lines: [{ item_id: item, qty: 10, rate: 350 }] })).status, 200);
  assert.equal((await open(`/api/portal/s/${token}`)).body.orders.length, 1);
});
