// PLT-13: the owner gives access (new login or an existing CA login), changes roles, removes access; the CA sees all clients.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>, CA: Awaited<ReturnType<typeof signedIn>>;
before(async () => { S = await signedIn('owner'); CA = await signedIn('owner'); });
after(async () => { await CA.done(); await S.done(); });
const email = async (u: string) => (await S.db.query('select email from app_user where id = $1', [u])).rows[0].email;

test('ca.users: new staff login with a first password; weak passwords and other roles refused', async () => {
  const weak = await S.call('POST', '/api/users', { email: 'clerk@numera.test', name: 'Clerk', role: 'sales', password: 'short' }); assert.equal(weak.status, 400);
  const r = await S.call('POST', '/api/users', { email: 'Clerk@Numera.test', name: 'Clerk', role: 'sales', password: 'clerkpass123' });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.created, true);
  assert.equal(r.body.users.find((u: any) => u.email === 'clerk@numera.test').role, 'sales');
  const again = await S.call('POST', '/api/users', { email: 'clerk@numera.test', role: 'viewer' }); assert.equal(again.body.invited, true, 'already has access: nothing changes');
  assert.equal((await S.db.query(`select count(*)::int n from company_invite where company_id = $1`, [S.company])).rows[0].n, 0);
  const login = await S.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'clerk@numera.test', password: 'clerkpass123' } }); assert.equal(login.statusCode, 200);
  await S.db.query(`delete from app_user where email = 'clerk@numera.test'`);
});

test('ca.clients: an existing CA login gets the company and sees it in My Clients; removal ends access', async () => {
  const ca = await email(CA.user);
  const r = await S.call('POST', '/api/users', { email: ca, role: 'ca_reviewer' }); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.invited, true);
  // UX-26: an unknown e-mail gets the very same answer, and nothing is added until the CA accepts.
  const ghost = await S.call('POST', '/api/users', { email: 'nobody-here@numera.test', role: 'ca_reviewer' }); assert.equal(ghost.status, 200); assert.equal(ghost.body.invited, true);
  assert.ok(!r.body.users.some((u: any) => u.id === CA.user));
  let cl = (await CA.call('GET', '/api/users/me/clients')).body; assert.equal(cl.totals.clients, 1); assert.equal(cl.invites.length, 1);
  assert.equal((await S.call('POST', `/api/users/me/invites/${cl.invites[0].id}/accept`, {})).status, 404, 'only the invited login can accept');
  assert.equal((await CA.call('POST', `/api/users/me/invites/${cl.invites[0].id}/accept`, {})).status, 200);
  assert.ok((await S.call('GET', '/api/users')).body.users.find((u: any) => u.id === CA.user).outside);
  cl = (await CA.call('GET', '/api/users/me/clients')).body; assert.equal(cl.totals.clients, 2); assert.equal(cl.invites.length, 0);
  const x = cl.clients.find((c: any) => c.id === S.company); assert.equal(x.role, 'ca_reviewer'); assert.ok('overdue' in x && 'held' in x);
  // The CA cannot manage this company's users; the owner cannot remove or demote the last owner (themselves).
  assert.equal((await CA.call('POST', '/api/session/company', { company_id: S.company })).status, 200);
  assert.equal((await CA.call('POST', '/api/users', { email: 'x@numera.test', name: 'X', role: 'owner', password: 'abcdefgh12' })).status, 403);
  assert.equal((await S.call('DELETE', '/api/users/' + S.user)).status, 400);
  assert.equal((await S.call('PUT', '/api/users/' + CA.user, { role: 'accountant' })).status, 200);
  assert.equal((await CA.call('GET', '/api/reports/trial-balance')).status, 403, 'a role change closes the company on open sign-ins');
  assert.equal((await CA.call('POST', '/api/session/company', { company_id: S.company })).status, 200);
  assert.equal((await CA.call('GET', '/api/reports/trial-balance')).status, 200);
  assert.equal((await S.call('DELETE', '/api/users/' + CA.user)).status, 200);
  const after = await CA.call('GET', '/api/reports/trial-balance'); assert.equal(after.status, 403, 'the open sign-in no longer reaches the company');
  assert.equal((await CA.call('GET', '/api/users/me/clients')).body.totals.clients, 1);
});
