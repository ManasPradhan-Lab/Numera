// Regression (test thread, 7 Dec 2026): BUG-29 staff on the employee login could not approve their team's leave or cancel their own
// (the route is /api/hr/leaves/:id/:action); BUG-30 every role saw staff hourly cost rates on /api/people.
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
  U.lead = await as('employee', 'Team Lead'); U.ravi = await as('employee', 'Ravi Kumar'); U.sales = await as('sales', 'Sales Person'); U.acc = await as('accountant', 'Accounts');
  id.lead = ok(await S.call('POST', '/api/hr/employees', { name: 'Team Lead', doj: '2026-04-01', pf_on: false, esi_on: false, user_id: U.lead.id })).id;
  id.ravi = ok(await S.call('POST', '/api/hr/employees', { name: 'Ravi Kumar', doj: '2026-04-01', pf_on: false, esi_on: false, user_id: U.ravi.id, manager_id: id.lead })).id;
  ok(await S.call('PUT', `/api/people/${U.ravi.id}/rate`, { cost_rate: 450 }));
});
after(async () => { await S.done(); });

test('me.regress: a team lead on the employee login approves leave; staff cancel their own', async () => {
  assert.equal(EMPLOYEE_OPEN.test('/api/hr/leaves/:id/:action'), true);
  const a = ok(await U.ravi.call('POST', '/api/hr/leaves', { type: 'CL', from_date: '2026-12-21', to_date: '2026-12-21', reason: 'Family' }));
  const b = ok(await U.ravi.call('POST', '/api/hr/leaves', { type: 'CL', from_date: '2026-12-23', to_date: '2026-12-23', reason: 'Bank' }));
  ok(await U.lead.call('POST', `/api/hr/leaves/${a.id}/approve`, {}));
  ok(await U.ravi.call('POST', `/api/hr/leaves/${b.id}/cancel`, {}));
  assert.equal((await U.ravi.call('POST', `/api/hr/leaves/${a.id}/approve`, {})).status >= 400, true, 'no self-approval');
  const m = ok(await U.ravi.call('GET', '/api/me/leaves')); assert.deepEqual(m.mine.map((r: any) => r.status).sort(), ['approved', 'cancelled']);
});

test('me.regress: hourly cost rates only for the owner, accountant and CA reviewer', async () => {
  const rate = async (u: any) => (ok(await u.call('GET', '/api/people')) as any[]).find(p => p.id === U.ravi.id).cost_rate;
  assert.equal(await rate(U.sales), null);
  assert.equal(await rate(U.acc), 450);
  assert.equal((ok(await S.call('GET', '/api/people')) as any[]).find(p => p.id === U.ravi.id).cost_rate, 450);
});
