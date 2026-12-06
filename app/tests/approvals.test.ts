// PLT-03 approval workflows: rules, held payment (outside the books until approved), two-level purchase order, rejection, self-approval refused.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const U: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
/** Another user of the same company with the given role. */
async function as(role: string, name: string) {
  const t = (await S.db.query('select tenant_id from company where id = $1', [S.company])).rows[0].tenant_id;
  const u = (await S.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,$3) returning id`, [t, `ap${Date.now()}${Math.random()}@numera.test`, name])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code=$3))`, [u, S.company, role]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, S.company]);
  return { id: u, call: async (method: string, url: string, payload?: unknown) => { const r = await S.app.inject({ method: method as any, url, payload: payload as any, headers: { cookie: 'nm_sid=' + tok } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; } };
}
before(async () => {
  S = await signedIn('owner');
  U.acc = await as('accountant', 'Accountant A'); U.acc2 = await as('accountant', 'Accountant B'); U.buyer = await as('purchase', 'Buyer');
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Ap Supplier', group_id: await S.group('sc') })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'Ap Bank', group_id: await S.group('bank') })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'Ap Item', hsn: '6810', uqc: 'NOS', gst_rate: 18 })).id;
});
after(async () => { await S.done(); });

test('approvals: rules are owner-only and validated', async () => {
  assert.equal((await U.acc.call('POST', '/api/approval-rules', { doc_type: 'payment', min_amount: 10000 })).status, 403);
  assert.equal((await S.call('POST', '/api/approval-rules', { doc_type: 'sales_discount' })).status, 400);
  ok(await S.call('POST', '/api/approval-rules', { doc_type: 'payment', min_amount: 10000, approver_role: 'owner' }));
  ok(await S.call('POST', '/api/approval-rules', { doc_type: 'purchase_order', min_amount: 50000, approver_role: 'accountant', levels: 2 }));
  assert.equal(ok(await S.call('GET', '/api/approval-rules')).length, 2);
});

test('approvals: large payment held outside the books until the owner approves; small one goes through', async () => {
  const small = ok(await U.acc.call('POST', '/api/vouchers', { type: 'payment', date: '2026-07-01', lines: [{ ledger_id: id.sup, dr: 5000 }, { ledger_id: id.bank, cr: 5000 }] }));
  assert.equal(small.approval, undefined); assert.equal(small.is_optional, false);
  const big = ok(await U.acc.call('POST', '/api/vouchers', { type: 'payment', date: '2026-07-02', lines: [{ ledger_id: id.sup, dr: 25000 }, { ledger_id: id.bank, cr: 25000 }] }));
  assert.equal(big.approval, 'pending'); assert.equal(big.is_optional, true);
  const q = ok(await S.call('GET', '/api/approvals/mine')).find((x: any) => x.doc_id === big.id);
  assert.ok(q.can_decide); assert.equal(q.amount, 25000);
  assert.equal(ok(await U.acc.call('GET', '/api/approvals/mine')).length, 0);   // own entry, and not an approver
  assert.equal((await U.acc.call('POST', `/api/approvals/${q.id}/decide`, { decision: 'approve' })).status, 403);
  const r = ok(await S.call('POST', `/api/approvals/${q.id}/decide`, { decision: 'approve' }));
  assert.equal(r.status, 'approved');
  assert.equal(ok(await S.call('GET', `/api/vouchers/${big.id}`)).is_optional, false);
});

test('approvals: purchase order needs two different accountants; rejection cancels', async () => {
  const po = ok(await U.buyer.call('POST', '/api/orders', { kind: 'purchase_order', date: '2026-07-03', party_id: id.sup, lines: [{ item_id: id.item, qty: 100, rate: 600 }] }));
  assert.equal(po.approval, 'pending');
  assert.equal((await S.call('POST', '/api/orders', { kind: 'goods_receipt', date: '2026-07-04', party_id: id.sup, lines: [{ item_id: id.item, qty: 10, rate: 600, from_doc_id: po.id, from_line_no: 1 }] })).status, 400);
  const q = ok(await U.acc.call('GET', '/api/approvals/mine')).find((x: any) => x.doc_id === po.id);
  assert.equal(ok(await U.acc.call('POST', `/api/approvals/${q.id}/decide`, { decision: 'approve' })).status, 'pending');
  assert.equal((await U.acc.call('POST', `/api/approvals/${q.id}/decide`, { decision: 'approve' })).status, 403);   // same person twice
  assert.equal(ok(await U.acc2.call('POST', `/api/approvals/${q.id}/decide`, { decision: 'approve' })).status, 'approved');
  ok(await S.call('POST', '/api/orders', { kind: 'goods_receipt', date: '2026-07-04', party_id: id.sup, lines: [{ item_id: id.item, qty: 10, rate: 600, from_doc_id: po.id, from_line_no: 1 }] }));
  // second order rejected
  const po2 = ok(await U.buyer.call('POST', '/api/orders', { kind: 'purchase_order', date: '2026-07-05', party_id: id.sup, lines: [{ item_id: id.item, qty: 200, rate: 600 }] }));
  const q2 = ok(await S.call('GET', '/api/approvals?status=pending')).find((x: any) => x.doc_id === po2.id);
  assert.equal((await S.call('POST', `/api/approvals/${q2.id}/decide`, { decision: 'reject' })).status, 400);
  assert.equal(ok(await S.call('POST', `/api/approvals/${q2.id}/decide`, { decision: 'reject', note: 'Rate too high' })).status, 'rejected');
  const d = ok(await S.call('GET', `/api/orders/${po2.id}`)); assert.equal(d.status, 'cancelled');
});
