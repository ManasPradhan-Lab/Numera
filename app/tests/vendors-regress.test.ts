// Regression (test thread, 7 Dec 2026): BUG-22 a purchase user could lift a vendor block; BUG-23 a purchase user could not make a
// supplier's portal link from VE01; a pending PO of a vendor blocked since could still be approved.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>; const id: Record<string, string> = {}; let B: any;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
async function as(role: string) {
  const t = (await S.db.query('select tenant_id from company where id = $1', [S.company])).rows[0].tenant_id;
  const u = (await S.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,'Buyer') returning id`, [t, `vr${Date.now()}${Math.random()}@numera.test`])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code=$3))`, [u, S.company, role]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, S.company]);
  return { call: async (method: string, url: string, payload?: unknown) => { const r = await S.app.inject({ method: method as any, url, payload: payload as any, headers: { cookie: 'nm_sid=' + tok } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; } };
}
before(async () => {
  S = await signedIn('owner'); B = await as('purchase');
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Vr Supplier', group_id: await S.group('sc'), party_type: 'supplier' })).id;
  id.cust = ok(await S.call('POST', '/api/ledgers', { name: 'Vr Customer', group_id: await S.group('sd'), party_type: 'customer' })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'Vr Item', hsn: '6810', uqc: 'NOS', gst_rate: 18 })).id;
});
after(async () => { await S.done(); });

test('vendor.regress: only the owner or accountant can lift a block', async () => {
  ok(await S.call('PUT', '/api/vendors/' + id.sup, { status: 'blocked', blocked_reason: 'Fake GSTIN' }));
  const r = await B.call('PUT', '/api/vendors/' + id.sup, { status: 'documents' }); assert.equal(r.status, 403, JSON.stringify(r.body));
  ok(await B.call('PUT', '/api/vendors/' + id.sup, { notes: 'Called them' }));   // other edits by the buyer still work, block stays
  assert.equal((await S.call('GET', '/api/vendors/' + id.sup)).body.profile.status, 'blocked');
  assert.equal(ok(await S.call('PUT', '/api/vendors/' + id.sup, { status: 'new' })).profile.status, 'new');
});

test('vendor.regress: a purchase user makes a supplier link but not a customer link', async () => {
  assert.ok(ok(await B.call('POST', '/api/portal/links', { ledger_id: id.sup, days: 30 })).token);
  assert.equal((await B.call('POST', '/api/portal/links', { ledger_id: id.cust, days: 30 })).status, 403);
});

test('vendor.regress: a pending PO cannot be approved once its vendor is blocked', async () => {
  ok(await S.call('POST', '/api/approval-rules', { doc_type: 'purchase_order', min_amount: 1000, levels: 1 }));
  const po = ok(await B.call('POST', '/api/orders', { kind: 'purchase_order', date: '2026-07-03', party_id: id.sup, lines: [{ item_id: id.item, qty: 10, rate: 500 }] }));
  ok(await S.call('PUT', '/api/vendors/' + id.sup, { status: 'blocked', blocked_reason: 'Quality issue' }));
  const a = await S.call('POST', `/api/orders/${po.id}/approve`, {}); assert.equal(a.status, 400, JSON.stringify(a.body)); assert.match(a.body.error, /blocked/);
  const q = (await S.call('GET', '/api/approvals')).body; const req = (q.requests || q.pending || q).find((x: any) => x.doc_id === po.id);
  assert.ok(req, "approval request listed"); { const d = await S.call('POST', `/api/approvals/${req.id}/decide`, { decision: 'approve' }); assert.equal(d.status, 400, JSON.stringify(d.body)); }
  assert.equal((await S.call('GET', '/api/orders/' + po.id)).body.approval, 'pending');
});

test('vendor.regress: UX-27 Mark Booked asks when the amounts differ; UX-28 a bill for a blocked vendor is flagged', async () => {
  const L = (await S.call('POST', '/api/portal/links', { ledger_id: id.sup, days: 30 })).body.token;
  const PDF = Buffer.from('%PDF-1.4\n%%EOF').toString('base64');
  const up = await S.app.inject({ method: 'POST', url: `/api/portal/s/${L}/bill`, payload: { bill_no: 'VR-9', bill_date: '2026-07-01', amount: 6000, file: PDF } }); assert.equal(up.statusCode, 200, up.body);
  ok(await S.call('PUT', '/api/vendors/' + id.sup, { status: 'blocked', blocked_reason: 'Disputed rates' }));
  const bill = ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-07-02', ref_no: 'VR-9', party_id: id.sup, lines: [{ item_id: id.item, qty: 10, rate: 500 }] }));
  assert.match(bill.warning || '', /blocked \(Disputed rates\)/);
  const u = (await S.call('GET', '/api/vendors/uploads?status=new')).body.find((x: any) => x.bill_no === 'VR-9');
  const r = await S.call('POST', `/api/vendors/uploads/${u.id}/booked`, {}); assert.equal(r.status, 409); assert.match(r.body.error, /anyway\?$/);
  ok(await S.call('POST', `/api/vendors/uploads/${u.id}/booked`, { accept_difference: true }));
  const b = (await S.call('GET', '/api/vendors/uploads?status=booked')).body.find((x: any) => x.id === u.id); assert.match(b.reason, /^Booked at ₹5,000\.00 against ₹6,000\.00 sent/);
  ok(await S.call('PUT', '/api/vendors/' + id.sup, { status: 'new' }));
});
