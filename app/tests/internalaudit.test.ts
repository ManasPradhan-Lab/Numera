// IA-01..03 Internal audit: risk and control matrix with tests and system checks, CARO 2020 with evidence, duties check, audit queries.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';
import { fyOf, CARO, LIBRARY } from '../server/src/routes/internalaudit.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const U: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
async function as(role: string, name: string) {
  const t = (await S.db.query('select tenant_id from company where id = $1', [S.company])).rows[0].tenant_id;
  const u = (await S.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,$3) returning id`, [t, `ia${Date.now()}${Math.random()}@numera.test`, name])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code=$3))`, [u, S.company, role]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, S.company]);
  return { id: u, call: async (method: string, url: string, payload?: unknown) => { const r = await S.app.inject({ method: method as any, url, payload: payload as any, headers: { cookie: 'nm_sid=' + tok } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; } };
}
before(async () => {
  S = await signedIn('owner');
  U.acc = await as('accountant', 'Audit Accountant'); U.buyer = await as('purchase', 'Audit Buyer'); U.view = await as('viewer', 'Audit Viewer');
  id.duty = ok(await S.call('POST', '/api/ledgers', { name: 'TDS Payable Ia', group_id: await S.group('dt') })).id;
  id.exp = ok(await S.call('POST', '/api/ledgers', { name: 'Professional Fees Ia', group_id: await S.group('ie') })).id;
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'New Vendor Ia', group_id: await S.group('sc') })).id;
  ok(await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-05-10', lines: [{ ledger_id: id.exp, dr: 5000 }, { ledger_id: id.duty, cr: 5000 }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-11-10', lines: [{ ledger_id: id.exp, dr: 2000 }, { ledger_id: id.duty, cr: 2000 }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-11-12', lines: [{ ledger_id: id.sup, dr: 1000 }, { ledger_id: await S.ledger('cash'), cr: 1000 }] }));
});
after(async () => { await S.done(); });

test('ia.fy: financial year label from a date', () => { assert.equal(fyOf('2026-03-31'), '2025-26'); assert.equal(fyOf('2026-04-01'), '2026-27'); assert.equal(CARO.length, 21); });

test('ia.controls: library seeded with system checks; own control; tests need reasons; state and process summary', async () => {
  const g = ok(await S.call('GET', '/api/audit/controls')); assert.equal(g.rows.length, LIBRARY.length);
  const lock = g.rows.find((r: any) => r.code === 'R2R-01'); assert.equal(lock.state, 'system_flag'); assert.match(lock.system.detail, /not locked/);
  assert.equal(g.rows.find((r: any) => r.code === 'P2P-02').state, 'system_ok');
  assert.equal((await U.view.call('POST', '/api/audit/controls', { process: 'Payroll', risk: 'x', control: 'y' })).status, 403);
  assert.equal((await S.call('POST', '/api/audit/controls', { process: 'Payroll', risk: 'Ghost staff' })).status, 400);
  const c = ok(await S.call('POST', '/api/audit/controls', { code: 'pay-02', process: 'Payroll', risk: 'Ghost staff on payroll', control: 'HR head signs the headcount each month', nature: 'manual', frequency: 'monthly' }));
  assert.equal(c.code, 'PAY-02'); assert.equal((await S.call('POST', '/api/audit/controls', { code: 'PAY-02', process: 'Payroll', risk: 'a', control: 'b' })).status, 409);
  const T = (b: any) => S.call('POST', `/api/audit/controls/${c.id}/tests`, b);
  assert.equal((await T({ period: 'Q3', result: 'effective', sample_size: 5, exceptions: 6 })).status, 400);
  assert.equal((await T({ period: 'Q3', result: 'effective', sample_size: 25, exceptions: 1 })).status, 400);       // exception without a note
  assert.equal((await T({ period: 'Q3', result: 'deficient', sample_size: 25, exceptions: 4 })).status, 400);       // no remediation
  ok(await T({ period: 'Q2', result: 'effective', sample_size: 25, exceptions: 0, tested_on: '2026-10-05' }));
  let r = ok(await S.call('GET', '/api/audit/controls')).rows.find((x: any) => x.id === c.id); assert.equal(r.state, 'effective');
  ok(await T({ period: 'Q3', result: 'deficient', sample_size: 25, exceptions: 4, action: 'Monthly headcount to be signed before payroll run', tested_on: '2026-12-01' }));
  const g2 = ok(await S.call('GET', '/api/audit/controls')); r = g2.rows.find((x: any) => x.id === c.id); assert.equal(r.state, 'deficient'); assert.equal(r.tests, 2);
  const p = g2.processes.find((x: any) => x.process === 'Payroll'); assert.equal(p.controls, 2); assert.equal(p.deficient, 1);
  ok(await S.call('PUT', `/api/audit/controls/${c.id}`, { process: 'Payroll', risk: 'Ghost staff on payroll', control: 'HR head signs the headcount each month', active: false }));
  assert.equal(ok(await S.call('GET', '/api/audit/controls')).rows.find((x: any) => x.id === c.id).state, 'inactive');
});

test('ia.caro: 21 clauses with evidence from the books; qualified or not applicable need a remark', async () => {
  const g = ok(await S.call('GET', '/api/audit/caro?fy=2026-27')); assert.equal(g.rows.length, 21); assert.equal(g.done, 0);
  const vii = g.rows.find((r: any) => r.clause === '3(vii)'); const line = vii.evidence.find((e: string) => e.startsWith('TDS Payable Ia'));
  assert.ok(line, JSON.stringify(vii.evidence)); assert.match(line, /7,000 payable/); assert.match(line, /5,000 was already payable six months ago/);
  assert.match(g.rows.find((r: any) => r.clause === '3(ii)').evidence[0], /No physical stock count/);
  assert.equal(g.rows.find((r: any) => r.clause === '3(xvii)').evidence.length >= 1, true);
  assert.equal((await S.call('PUT', '/api/audit/caro/3(vii)', { fy: '2026-27', status: 'qualified' })).status, 400);
  assert.equal((await S.call('PUT', '/api/audit/caro/3(xxx)', { fy: '2026-27', status: 'ok' })).status, 404);
  assert.equal((await U.view.call('PUT', '/api/audit/caro/3(i)', { fy: '2026-27', status: 'ok' })).status, 403);
  ok(await S.call('PUT', '/api/audit/caro/3(vii)', { fy: '2026-27', status: 'qualified', remark: 'TDS of ₹5,000 for May 2026 outstanding for more than six months' }));
  ok(await U.acc.call('PUT', '/api/audit/caro/3(xii)', { fy: '2026-27', status: 'na', remark: 'Not a Nidhi company' }));
  const g2 = ok(await S.call('GET', '/api/audit/caro?fy=2026-27')); assert.equal(g2.done, 2); assert.equal(g2.qualified, 1);
  assert.equal(g2.rows.find((r: any) => r.clause === '3(xii)').reviewed_by, 'Audit Accountant');
  assert.equal(ok(await S.call('GET', '/api/audit/caro?fy=2025-26')).done, 0);
});

test('ia.duties: role conflicts and what users actually did', async () => {
  const d = ok(await S.call('GET', '/api/audit/duties?from=2026-11-01&to=2026-11-30'));
  const buyer = d.users.find((u: any) => u.name === 'Audit Buyer'); assert.deepEqual(buyer.conflicts, ['Can raise a purchase order and also approve it']);
  assert.equal(d.users.find((u: any) => u.name === 'Audit Viewer').conflicts.length, 0);
  assert.ok(d.users.find((u: any) => u.name === 'Api Tester').conflicts.length >= 3);
  const paid = d.events.find((e: any) => e.kind === 'Paid a party they created'); assert.ok(paid, JSON.stringify(d.events)); assert.match(paid.ref, /New Vendor Ia/);
});

test('ia.queries: raised by the auditor, answered by accounts, closed or sent back; overdue counted', async () => {
  assert.equal((await U.view.call('POST', '/api/audit/queries', { area: 'Payables', query: 'x' })).status, 403);
  assert.equal((await S.call('POST', '/api/audit/queries', { area: 'Payables' })).status, 400);
  const q = ok(await S.call('POST', '/api/audit/queries', { area: 'Payables', ref: 'New Vendor Ia', query: 'Give the KYC documents for this new vendor', priority: 'high', due_on: new Date(Date.now() + 330 * 6e4).toISOString().slice(0, 10) }));
  assert.equal(q.number, 'AQ/0001');
  await S.db.query(`update audit_query set due_on = '2026-11-30' where id = $1`, [q.id]);   // a reply-by date that has since passed
  const q2 = ok(await S.call('POST', '/api/audit/queries', { area: 'Statutory', query: 'Why is May TDS unpaid?' })); assert.equal(q2.number, 'AQ/0002');
  let s = ok(await S.call('GET', '/api/audit/summary')); assert.equal(s.queries_open, 2); assert.equal(s.queries_overdue, 1);
  assert.equal((await U.acc.call('POST', `/api/audit/queries/${q.id}/answer`, {})).status, 400);
  ok(await U.acc.call('POST', `/api/audit/queries/${q.id}/answer`, { answer: 'PAN, GST certificate and cancelled cheque attached in Documents' }));
  assert.equal((await S.call('POST', `/api/audit/queries/${q2.id}/close`, {})).status, 400);   // unanswered needs a note
  ok(await S.call('POST', `/api/audit/queries/${q.id}/close`, {}));
  assert.equal((await U.acc.call('POST', `/api/audit/queries/${q.id}/answer`, { answer: 'more' })).status, 400);
  assert.equal((await S.call('POST', `/api/audit/queries/${q.id}/reopen`, {})).status, 400);
  ok(await S.call('POST', `/api/audit/queries/${q.id}/reopen`, { query: 'Cheque copy is missing' }));
  const list = ok(await S.call('GET', '/api/audit/queries')); const r = list.find((x: any) => x.id === q.id);
  assert.equal(r.status, 'open'); assert.match(r.query, /Further: Cheque copy is missing/); assert.equal(r.answered_by, 'Audit Accountant');
  s = ok(await S.call('GET', '/api/audit/summary')); assert.equal(s.queries_open, 2);
});
