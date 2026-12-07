// PLT-32 approvals, more: amount bands for payments, POs and expense claims; the claimant's manager approves; a delegate
// decides while the approver is away; the detail (lines, bills) for the phone; escalation after the limit.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';
import { setPushSender, pushIdle } from '../server/src/routes/phone.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const U: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').toString('base64');
async function as(role: string, name: string) {
  const t = (await S.db.query('select tenant_id from company where id = $1', [S.company])).rows[0].tenant_id;
  const u = (await S.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,$3) returning id`, [t, `apx${Date.now()}${Math.random()}@numera.test`, name])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code=$3))`, [u, S.company, role]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, S.company]);
  return { id: u, call: async (method: string, url: string, payload?: unknown) => { const r = await S.app.inject({ method: method as any, url, payload: payload as any, headers: { cookie: 'nm_sid=' + tok } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; } };
}
before(async () => {
  S = await signedIn('owner');
  U.acc = await as('accountant', 'Accounts Head'); U.acc2 = await as('accountant', 'Accounts Two'); U.boss = await as('employee', 'Team Lead'); U.staff = await as('employee', 'Field Staff');
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Apx Supplier', group_id: await S.group('sc') })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'Apx Bank', group_id: await S.group('bank') })).id;
  id.travel = ok(await S.call('POST', '/api/ledgers', { name: 'Apx Travel', group_id: await S.group('ie') })).id;
  id.mgr = ok(await S.call('POST', '/api/hr/employees', { name: 'Team Lead', doj: '2026-04-01', pf_on: false, esi_on: false, user_id: U.boss.id })).id;
  id.emp = ok(await S.call('POST', '/api/hr/employees', { name: 'Field Staff', doj: '2026-04-01', pf_on: false, esi_on: false, manager_id: id.mgr, user_id: U.staff.id })).id;
  await S.db.query('update employee set user_id = $2 where id = $1', [id.mgr, U.boss.id]); await S.db.query('update employee set user_id = $2, manager_id = $3 where id = $1', [id.emp, U.staff.id, id.mgr]);
});
after(async () => { setPushSender(null); await S.done(); });

test('approvals.bands: payments up to 1 lakh by the accountant, above by the owner', async () => {
  ok(await S.call('POST', '/api/approval-rules', { doc_type: 'payment', min_amount: 10000, approver_role: 'accountant' }));
  ok(await S.call('POST', '/api/approval-rules', { doc_type: 'payment', min_amount: 100000, approver_role: 'owner' }));
  const mid = ok(await U.acc2.call('POST', '/api/vouchers', { type: 'payment', date: '2026-07-01', lines: [{ ledger_id: id.sup, dr: 50000 }, { ledger_id: id.bank, cr: 50000 }] }));
  const big = ok(await U.acc2.call('POST', '/api/vouchers', { type: 'payment', date: '2026-07-01', lines: [{ ledger_id: id.sup, dr: 250000 }, { ledger_id: id.bank, cr: 250000 }] }));
  const mine = ok(await U.acc.call('GET', '/api/approvals/mine')).map((q: any) => q.doc_id);
  assert.ok(mine.includes(mid.id)); assert.ok(!mine.includes(big.id));
  const q = ok(await S.call('GET', '/api/approvals?status=pending')).find((x: any) => x.doc_id === big.id);
  const d = ok(await S.call('GET', `/api/approvals/${q.id}`));
  assert.deepEqual(d.lines.map((l: any) => [l.what, l.amount, l.side]), [['Apx Supplier', 250000, 'Dr'], ['Apx Bank', 250000, 'Cr']]);
  assert.equal((await U.staff.call('GET', `/api/approvals/${q.id}`)).status, 404);
});

test('approvals.claims: claims from 5000 go to the manager; detail shows bills; rejection reason reaches the claim', async () => {
  ok(await S.call('POST', '/api/approval-rules', { doc_type: 'expense_claim', min_amount: 5000, approver_role: 'manager' }));
  const small = ok(await U.staff.call('POST', '/api/claims', { title: 'Local taxi', lines: [{ date: '2026-11-03', ledger_id: id.travel, amount: 300 }] }));
  ok(await U.staff.call('POST', `/api/claims/${small.id}/submit`, {}));
  assert.equal(ok(await U.staff.call('GET', '/api/claims')).find((x: any) => x.id === small.id).in_approval, false);
  const big = ok(await U.staff.call('POST', '/api/claims', { title: 'Delhi trip', lines: [{ date: '2026-11-04', ledger_id: id.travel, amount: 8000 }] }));
  ok(await U.staff.call('POST', `/api/claims/${big.id}/receipts`, { line_no: 1, name: 'ticket.png', mime: 'image/png', data: png }));
  ok(await U.staff.call('POST', `/api/claims/${big.id}/submit`, {}));
  assert.equal(ok(await S.call('GET', '/api/claims')).find((x: any) => x.id === big.id).in_approval, true);
  assert.equal((await S.call('POST', `/api/claims/${big.id}/approve`, {})).status, 409);   // decided in Approvals
  const q = ok(await U.boss.call('GET', '/api/approvals/mine')).find((x: any) => x.doc_id === big.id);
  assert.ok(q); assert.equal(q.party, 'Field Staff');
  assert.equal(ok(await U.acc.call('GET', '/api/approvals/mine')).filter((x: any) => x.doc_id === big.id).length, 0);
  const d = ok(await U.boss.call('GET', `/api/approvals/${q.id}`));
  assert.equal(d.files.length, 1); assert.equal(d.lines[0].amount, 8000); assert.equal(d.narration, 'Delhi trip');
  assert.equal(ok(await U.boss.call('POST', `/api/approvals/${q.id}/decide`, { decision: 'approve' })).status, 'approved');
  assert.equal(ok(await S.call('GET', `/api/claims/${big.id}`)).status, 'approved');
  const big2 = ok(await U.staff.call('POST', '/api/claims', { title: 'Hotel', lines: [{ date: '2026-11-05', ledger_id: id.travel, amount: 6000 }] }));
  ok(await U.staff.call('POST', `/api/claims/${big2.id}/receipts`, { line_no: 1, name: 'bill.png', mime: 'image/png', data: png }));
  ok(await U.staff.call('POST', `/api/claims/${big2.id}/submit`, {}));
  const q2 = ok(await U.boss.call('GET', '/api/approvals/mine')).find((x: any) => x.doc_id === big2.id);
  ok(await U.boss.call('POST', `/api/approvals/${q2.id}/decide`, { decision: 'reject', note: 'Over hotel limit' }));
  const x2 = ok(await S.call('GET', `/api/claims/${big2.id}`)); assert.equal(x2.status, 'rejected'); assert.equal(x2.reason, 'Over hotel limit');
});

test('approvals.delegate: an accountant away hands approvals to another; owner-only for others; overlap refused', async () => {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const p = ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-07-02', lines: [{ ledger_id: id.sup, dr: 20000 }, { ledger_id: id.bank, cr: 20000 }] }));
  assert.equal(ok(await U.boss.call('GET', '/api/approvals/mine')).filter((x: any) => x.doc_id === p.id).length, 0);
  assert.equal((await U.boss.call('POST', '/api/approval-delegates', { from_user: U.acc.id, to_user: U.boss.id, from_date: today, to_date: today })).status, 403);
  ok(await U.acc.call('POST', '/api/approval-delegates', { to_user: U.boss.id, from_date: today, to_date: today, note: 'On leave' }));
  assert.equal((await U.acc.call('POST', '/api/approval-delegates', { to_user: U.acc2.id, from_date: today, to_date: today })).status, 409);
  const q = ok(await U.boss.call('GET', '/api/approvals/mine')).find((x: any) => x.doc_id === p.id);
  assert.ok(q); assert.equal(q.on_behalf_of, 'Accounts Head');
  const r = ok(await U.boss.call('POST', `/api/approvals/${q.id}/decide`, { decision: 'approve' })); assert.equal(r.status, 'approved');
  const done = ok(await S.call('GET', '/api/approvals?status=approved')).find((x: any) => x.id === q.id);
  assert.match(done.steps[0].name, /Team Lead for Accounts Head/);
  const dl = ok(await S.call('GET', '/api/approval-delegates')); assert.equal(dl[0].active, true);
  ok(await S.call('DELETE', `/api/approval-delegates/${dl[0].id}`));
});

test('approvals.escalate: waiting past the limit tells the owner once', async () => {
  const sent: any[] = []; setPushSender(async (_s: any, m: any) => { sent.push(m); return 201; });
  await S.db.query(`insert into push_subscription (user_id, company_id, endpoint, p256dh, auth) values ($1,$2,$3,$4,$5)`, [S.user, S.company, 'https://fcm.googleapis.com/fcm/send/apx' + Date.now(), Buffer.alloc(65, 4).toString('base64url'), Buffer.alloc(16, 1).toString('base64url')]);
  const p = ok(await U.acc2.call('POST', '/api/vouchers', { type: 'payment', date: '2026-07-03', lines: [{ ledger_id: id.sup, dr: 300000 }, { ledger_id: id.bank, cr: 300000 }] }));
  await S.db.query(`update approval_request set requested_at = now() - interval '30 hours' where doc_id = $1`, [p.id]);
  const r = ok(await S.call('POST', '/api/approvals/escalate', {})); assert.ok(r.escalated.length >= 1);
  assert.equal(ok(await S.call('POST', '/api/approvals/escalate', {})).escalated.length, 0);
  assert.equal((await U.staff.call('POST', '/api/approvals/escalate', {})).status, 403);
  await pushIdle();
  assert.equal((await S.db.query(`select escalated_at is not null e from approval_request where doc_id = $1`, [p.id])).rows[0].e, true);
});
