// EDN-02 phone app, server side: /api/me for one's own payslips and leave, team leave for a manager, the home summary;
// pay and staff records closed to roles other than owner, accountant and CA reviewer; the employee role reaches only its own things.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { signedIn } from './session.ts';
import { HR_PRIVATE, EMPLOYEE_OPEN } from '../server/src/routes/selfservice.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const id: Record<string, string> = {}; const U: Record<string, any> = {};
async function as(role: string, name: string) {
  const t = (await S.db.query('select tenant_id from company where id = $1', [S.company])).rows[0].tenant_id;
  const u = (await S.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,$3) returning id`, [t, `me${Date.now()}${Math.random()}@numera.test`, name])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code=$3))`, [u, S.company, role]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, S.company]);
  return { id: u, call: async (method: string, url: string, payload?: unknown) => { const r = await S.app.inject({ method: method as any, url, payload: payload as any, headers: { cookie: 'nm_sid=' + tok } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; } };
}

before(async () => {
  S = await signedIn('owner');
  U.ravi = await as('employee', 'Ravi Kumar'); U.meena = await as('sales', 'Meena Iyer'); U.guard = await as('guard', 'Gate Guard'); U.ca = await as('ca_reviewer', 'CA Joshi');
  id.meena = ok(await S.call('POST', '/api/hr/employees', { name: 'Meena Iyer', doj: '2026-04-01', pf_on: false, esi_on: false, user_id: U.meena.id })).id;
  id.ravi = ok(await S.call('POST', '/api/hr/employees', { name: 'Ravi Kumar', doj: '2026-04-01', pf_on: false, esi_on: false, user_id: U.ravi.id, manager_id: id.meena })).id;
  for (const e of [id.meena, id.ravi]) ok(await S.call('PUT', `/api/payroll/structure/${e}`, { from_date: '2026-04-01', lines: [{ code: 'BASIC', value: e === id.ravi ? 12000 : 30000 }] }));
  const run = ok(await S.call('POST', '/api/payroll/runs', { month: '2026-10' })); ok(await S.call("POST", `/api/payroll/runs/${run.id}/post`, { allow_unmarked: true }));
});
after(async () => { await S.done(); });

test('me: path rules', () => {
  for (const p of ['/api/payroll/payslips', '/api/payroll/runs/:id', '/api/hr/employees', '/api/hr/employees/:id', '/api/hr/attendance', '/api/hr/leave-balance/:employee']) assert.equal(HR_PRIVATE.test(p), true, p);
  for (const p of ['/api/hr/leaves', '/api/hr/leave-types', '/api/claims', '/api/payrollx']) assert.equal(HR_PRIVATE.test(p), false, p);
  for (const p of ['/api/me/payslips', '/api/claims/:id/receipts', '/api/hr/leaves', '/api/hr/leaves/:id/approve', '/api/companies', '/api/auth/me']) assert.equal(EMPLOYEE_OPEN.test(p), true, p);
  for (const p of ['/api/ledgers', '/api/ledgers/:id', '/api/reports/balance-sheet', '/api/invoices', '/api/hr/employees', '/api/dashboard']) assert.equal(EMPLOYEE_OPEN.test(p), false, p);
});

test('me: pay is private; own payslips only; employee role kept to its own things', async () => {
  for (const u of [U.meena, U.guard, U.ravi]) {
    assert.equal((await u.call('GET', '/api/payroll/payslips')).status, 403);
    assert.equal((await u.call('GET', '/api/hr/employees')).status, 403);
  }
  assert.equal(ok(await U.ca.call('GET', '/api/payroll/payslips')).length, 2);              // CA reviewer still reads
  assert.equal((await U.ravi.call('GET', '/api/reports/balance-sheet')).status, 403);
  assert.equal((await U.ravi.call('GET', '/api/dashboard')).status, 403);
  assert.equal((await U.meena.call('GET', '/api/dashboard')).status, 200);                // other roles unchanged outside pay

  const mine = ok(await U.ravi.call('GET', '/api/me/payslips'));
  assert.deepEqual(mine.map((p: any) => [p.month, p.net]), [['2026-10', 11800]]);   // 12,000 less PT 200 (Maharashtra)
  const slip = ok(await U.ravi.call('GET', `/api/me/payslips/${mine[0].id}`)); assert.equal(slip.name, 'Ravi Kumar'); assert.equal(slip.month_name, 'October 2026');
  const meenas = ok(await U.meena.call('GET', '/api/me/payslips'));
  assert.equal((await U.ravi.call('GET', `/api/me/payslips/${meenas[0].id}`)).status, 404);   // not someone else's
  assert.equal(ok(await U.guard.call('GET', '/api/me/payslips')).length, 0);              // not an employee
  const me = ok(await U.ravi.call('GET', '/api/me/employee')); assert.equal(me.employee.manager, 'Meena Iyer'); assert.ok(me.leave.some((l: any) => l.code === 'CL'));
});

test('me: leave applied on the phone, approved by the manager; home summary', async () => {
  assert.equal(ok(await U.ravi.call('GET', '/api/hr/leave-types')).length > 0, true);
  ok(await U.ravi.call('POST', '/api/hr/leaves', { type: 'CL', from_date: '2026-12-21', to_date: '2026-12-22', reason: 'Family function' }));
  assert.equal((await U.ravi.call('GET', '/api/hr/leaves')).status, 403);
  let m = ok(await U.ravi.call('GET', '/api/me/leaves')); assert.deepEqual([m.mine.length, m.mine[0].status, m.team.length], [1, 'pending', 0]);
  const home = ok(await U.meena.call('GET', '/api/me/home')); assert.equal(home.waiting.leaves, 1); assert.equal(home.employee.name, 'Meena Iyer');
  const t = ok(await U.meena.call('GET', '/api/me/leaves')); assert.equal(t.team[0].employee, 'Ravi Kumar');
  ok(await U.meena.call('POST', `/api/hr/leaves/${t.team[0].id}/approve`, {}));
  m = ok(await U.ravi.call('GET', '/api/me/leaves')); assert.equal(m.mine[0].status, 'approved');
  assert.equal(ok(await U.ravi.call('GET', '/api/me/home')).user.role, 'employee');
});

test('me: claim heads by name only; guard keeps the gate from the phone', async () => {
  assert.equal((await U.ravi.call('GET', '/api/ledgers')).status, 403);                  // balances are not for staff
  const heads = ok(await U.ravi.call('GET', '/api/me/expense-heads'));
  assert.ok(heads.length > 0); assert.deepEqual(Object.keys(heads[0]).sort(), ['id', 'name']);
  const x = ok(await U.ravi.call('POST', '/api/claims', { title: 'Client visit', pay_mode: 'bank', lines: [{ date: '2026-11-10', ledger_id: heads[0].id, amount: 450 }] }));
  ok(await U.ravi.call('POST', `/api/claims/${x.id}/submit`, {}));
  assert.equal(ok(await U.meena.call('GET', '/api/me/home')).waiting.claims, 1);         // manager sees it waiting

  const v = ok(await U.guard.call('POST', '/api/visitors', { kind: 'visitor', name: 'Courier Boy', phone: '9876543210', purpose: 'Delivery', host_name: 'Accounts' }));
  assert.equal(ok(await U.guard.call('GET', '/api/me/home')).waiting.visitors, 1);
  ok(await U.guard.call('POST', '/api/visitors/out', { id: v.id }));
  assert.equal((await U.guard.call('GET', '/api/invoices')).status, 403);                // nothing else
});
