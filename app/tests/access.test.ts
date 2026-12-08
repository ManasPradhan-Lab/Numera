// USR-01..05 users and permissions: profiles narrow a role and are enforced on every request; users' sign-in limits;
// company access end dates and back-dated entry limits; outside users and portal links; sessions; access review.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';
import { actionOf, areaOfPath, checkRequest, clampToRole } from '../shared/access.ts';
import { cleanPerms } from '../server/src/routes/access.ts';

let s: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const tag = Date.now() + '' + Math.floor(Math.random() * 1000);
const PW = 'Start12345pass';

/** Call the API as another user of the company (a session made directly). */
async function as(userId: string) {
  const tok = randomBytes(32).toString('base64url');
  await s.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), userId, s.company]);
  return async (method: string, url: string, payload?: unknown) => {
    const r = await s.app.inject({ method: method as any, url, payload: payload as any, headers: { cookie: 'nm_sid=' + tok } });
    return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null };
  };
}

before(async () => { s = await signedIn('owner'); });
after(async () => { await s.done(); });

test('access.map: areas and actions of API paths', () => {
  assert.equal(areaOfPath('/api/vouchers/:id'), 'Accounting/Vouchers');
  assert.equal(areaOfPath('/api/payroll/runs'), 'HRMS/Payroll');
  assert.equal(areaOfPath('/api/hr/employees'), 'HRMS');
  assert.equal(areaOfPath('/api/auth/me'), null);
  assert.equal(actionOf('GET', '/api/vouchers'), 'v');
  assert.equal(actionOf('POST', '/api/vouchers'), 'c');
  assert.equal(actionOf('PUT', '/api/vouchers/:id'), 'e');
  assert.equal(actionOf('POST', '/api/vouchers/:id/cancel'), 'd');
  assert.equal(actionOf('DELETE', '/api/ledgers/:id'), 'd');
  assert.equal(actionOf('POST', '/api/approvals/:id/approve'), 'a');
  assert.equal(actionOf('GET', '/api/export/:what'), 'x');
  const p = { Accounting: 'v', 'Accounting/Banking': 'vce', HRMS: '' };
  assert.equal(checkRequest(p, 'GET', '/api/vouchers'), null);
  assert.match(checkRequest(p, 'POST', '/api/vouchers')!, /create in Accounting › Vouchers/);
  assert.equal(checkRequest(p, 'POST', '/api/bank/statements'), null);                 // group entry beats module entry
  assert.match(checkRequest(p, 'GET', '/api/payroll/runs')!, /view in HRMS › Payroll/);
  assert.equal(checkRequest(p, 'GET', '/api/ledgers'), null);                          // drop-down lists stay readable
  assert.equal(checkRequest({}, 'GET', '/api/items'), null);
  assert.ok(checkRequest({}, 'POST', '/api/items'));
});

test('access.clamp: a profile narrows its base role, never widens it', () => {
  assert.deepEqual(clampToRole({ Accounting: 'vce', Sales: 'vcedax', Inventory: 'vce' }, 'sales'), { Accounting: '', Sales: 'vcedx', Inventory: 'v' });
  assert.deepEqual(clampToRole({ 'Inventory/Gate': 'vcd', Inventory: 'v' }, 'guard'), { 'Inventory/Gate': 'vc', Inventory: 'v' });
  assert.deepEqual(cleanPerms({ Accounting: 'vqz', Nowhere: 'v', 'Sales/CRM': 'ce', 'Sales/': 'v' }), { Accounting: 'v', 'Sales/CRM': 'ce' });
});

let profileId = '', clerk = '', auditor = '';
test('access.profiles: create, list, change base, refuse delete while used', async () => {
  const bad = await s.call('POST', '/api/access/profiles', { name: 'X', base_role: 'owner', perms: {} });
  assert.equal(bad.status, 400);
  const r = ok(await s.call('POST', '/api/access/profiles', { name: 'Billing Clerk', description: 'Bills only', base_role: 'accountant',
    perms: { Accounting: 'v', 'Accounting/Banking': '', Sales: 'vce', Reports: 'vx', HRMS: '' } }));
  profileId = r.id; assert.equal(r.perms.Sales, 'vce');
  const l = ok(await s.call('GET', '/api/access/profiles'));
  assert.ok(l.profiles.some((p: any) => p.id === profileId && p.base_role === 'accountant'));
  assert.ok(l.system.some((x: any) => x.code === 'owner' && x.users === 1));
  assert.equal((await s.call('POST', '/api/access/profiles', { name: 'Billing Clerk', base_role: 'sales', perms: {} })).status, 409);
});

test('access.users: new login on a profile, with settings; must change password', async () => {
  const r = ok(await s.call('POST', '/api/access/users', { email: `clerk${tag}@numera.test`, name: 'Ravi Clerk', password: PW, access: 'profile:' + profileId,
    designation: 'Billing Executive', department: 'Accounts', employee_code: 'E-104', back_days: 3 }));
  clerk = r.id; assert.ok(r.created);
  const l = ok(await s.call('GET', '/api/access/users'));
  const u = l.users.find((x: any) => x.id === clerk);
  assert.equal(u.profile, 'Billing Clerk'); assert.equal(u.role, 'accountant'); assert.equal(u.designation, 'Billing Executive'); assert.equal(u.back_days, 3); assert.equal(u.must_change, true);
  assert.ok(l.choices.some((c: any) => c.value === 'profile:' + profileId));
  // US02 Company Users shows the profile name
  assert.equal(ok(await s.call('GET', '/api/users')).users.find((x: any) => x.id === clerk).role_name, 'Billing Clerk');
  const me = (await as(clerk)); const m = await me('GET', '/api/auth/me');
  assert.equal(m.body.access.profile.name, 'Billing Clerk'); assert.equal(m.body.access.must_change, true);
  assert.equal((await me('GET', '/api/access/users')).status, 200);       // the accountant role may look, not change
  assert.equal((await me('POST', '/api/access/profiles', { name: 'Y', base_role: 'viewer' })).status, 403);
});

test('access.enforce: profile rights checked on each request', async () => {
  const me = await as(clerk);
  const cash = await s.ledger('cash');
  assert.equal((await me('GET', '/api/vouchers')).status, 200);
  const v = await me('POST', '/api/vouchers', { type: 'payment', date: today, lines: [{ ledger_id: cash, dr: 1 }, { ledger_id: cash, cr: 1 }] });
  assert.equal(v.status, 403); assert.match(v.body.error, /does not allow create in Accounting › Vouchers/);
  assert.equal((await me('POST', '/api/ledgers', { name: 'Nope' })).status, 403);
  assert.equal((await me('GET', '/api/ledgers')).status, 200);
  const hr = await me('GET', '/api/hr/employees'); assert.equal(hr.status, 403);
  // Sales is allowed by the profile: the request reaches the route (whatever it then says about the payload)
  const so = await me('POST', '/api/orders', {}); assert.ok(!/permission profile/.test(so.body?.error || ''), JSON.stringify(so.body));
  // Switching the profile off lifts its limits (the base role applies)
  ok(await s.call('PUT', '/api/access/profiles/' + profileId, { name: 'Billing Clerk', base_role: 'accountant', perms: { Accounting: 'v' }, active: false }));
  assert.ok(!/permission profile/.test((await me('POST', '/api/ledgers', { name: '' })).body?.error || ''));
  ok(await s.call('PUT', '/api/access/profiles/' + profileId, { name: 'Billing Clerk', base_role: 'accountant', perms: { Accounting: 'vc', Sales: 'vce', Reports: 'vx' }, active: true }));
  assert.equal((await s.call('DELETE', '/api/access/profiles/' + profileId)).status, 409);
});

test('access.limits: back-dated entries and access end date', async () => {
  const me = await as(clerk); const cash = await s.ledger('cash'); const bank = await s.ledger('bank').catch(() => null);
  const old = new Date(Date.now() - 10 * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const r = await me('POST', '/api/vouchers', { type: 'contra', date: old, lines: [{ ledger_id: cash, dr: 1 }, { ledger_id: bank || cash, cr: 1 }] });
  assert.equal(r.status, 403); assert.match(r.body.error, /back-dated entry limit 3 days/);
  const y = new Date(Date.now() - 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  ok(await s.call('PUT', '/api/access/users/' + clerk, { access: 'profile:' + profileId, access_to: y, back_days: 3, designation: 'Billing Executive' }));
  const e = await me('GET', '/api/vouchers'); assert.equal(e.status, 403); assert.match(e.body.error, /access to this company ended/);
  ok(await s.call('PUT', '/api/access/users/' + clerk, { access: 'profile:' + profileId, access_to: '', back_days: '' }));
  assert.equal((await me('GET', '/api/vouchers')).status, 200);
  // the owner cannot take away the last owner, nor give an owner an end date
  assert.equal((await s.call('PUT', '/api/access/users/' + s.user, { access: 'role:viewer' })).status, 400);
});

test('access.login: validity, days, hours and address; password reset and switch off', async () => {
  const email = `clerk${tag}@numera.test`;
  const login = () => s.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: PW } }).then(r => ({ status: r.statusCode, body: JSON.parse(r.body) }));
  assert.equal((await login()).status, 200);
  ok(await s.call('PUT', '/api/access/users/' + clerk, { access: 'profile:' + profileId, login_days: '' }));
  assert.match((await login()).body.error, /any day/);
  ok(await s.call('PUT', '/api/access/users/' + clerk, { access: 'profile:' + profileId, login_days: '1234567', ip_allow: '10.9.8.' }));
  assert.match((await login()).body.error, /from this network/);
  ok(await s.call('PUT', '/api/access/users/' + clerk, { access: 'profile:' + profileId, ip_allow: '', valid_to: '2020-01-01' }));
  assert.match((await login()).body.error, /ended on 2020-01-01/);
  assert.equal((await s.call('PUT', '/api/access/users/' + clerk, { valid_from: '2026-02-01', valid_to: '2026-01-01' })).status, 400);
  assert.equal((await s.call('PUT', '/api/access/users/' + clerk, { login_from: '09:00' })).status, 400);
  ok(await s.call('PUT', '/api/access/users/' + clerk, { access: 'profile:' + profileId, valid_to: '' }));
  assert.equal((await s.call('POST', `/api/access/users/${clerk}/password`, { password: 'short' })).status, 400);
  ok(await s.call('POST', `/api/access/users/${clerk}/password`, { password: 'Second12345pass', must_change: true }));
  assert.equal((await login()).status, 401);
  ok(await s.call('POST', `/api/access/users/${clerk}/status`, { status: 'disabled' }));
  assert.equal((await s.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: 'Second12345pass' } })).statusCode, 401);
  ok(await s.call('POST', `/api/access/users/${clerk}/status`, { status: 'active' }));
  assert.equal((await s.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: 'Second12345pass' } })).statusCode, 200);
  assert.equal((await s.call('POST', `/api/access/users/${s.user}/status`, { status: 'disabled' })).status, 400);
});

test('access.external: outside auditor with end date, portal logins and links, revoke', async () => {
  // An auditor with a login in another business account: invited, with an end date carried to the company access
  const t2 = (await s.db.query(`insert into tenant (name) values ('audit firm') returning id`)).rows[0].id;
  auditor = (await s.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,'Auditor Firm') returning id`, [t2, `aud${tag}@numera.test`])).rows[0].id;
  ok(await s.call('POST', '/api/access/external/invite', { email: `aud${tag}@numera.test`, access: 'role:ca_reviewer', access_to: '2027-06-30' }));
  let x = ok(await s.call('GET', '/api/access/external'));
  const inv = x.outside.find((o: any) => o.email === `aud${tag}@numera.test`); assert.ok(inv.pending); assert.equal(inv.access_to, '2027-06-30');
  const inviteId = (await s.db.query('select id from company_invite where user_id = $1', [auditor])).rows[0].id;
  const aud = await as(auditor);
  ok(await aud('POST', `/api/users/me/invites/${inviteId}/accept`, {}));
  x = ok(await s.call('GET', '/api/access/external'));
  assert.equal(x.outside.find((o: any) => o.id === auditor).access_to, '2027-06-30');
  ok(await s.call('PUT', '/api/access/external/outside/' + auditor, { access_to: '2027-03-31' }));
  // Supplier portal login and customer link
  const sup = ok(await s.call('POST', '/api/ledgers', { name: 'Steel Supplier ' + tag, group_id: await s.group('sc') })).id;
  const vl = (await s.db.query(`insert into vendor_login (company_id, ledger_id, email, name, password_hash) values ($1,$2,'v@x.test','Vendor Person','x') returning id`, [s.company, sup])).rows[0].id;
  const pl = (await s.db.query(`insert into portal_link (company_id, ledger_id, token_hash, expires_on) values ($1,$2,$3, current_date + 30) returning id`, [s.company, sup, 'h' + tag])).rows[0].id;
  x = ok(await s.call('GET', '/api/access/external'));
  assert.equal(x.totals.suppliers, 1); assert.equal(x.totals.customers, 1);
  ok(await s.call('POST', `/api/access/external/supplier/${vl}/revoke`, {}));
  ok(await s.call('POST', `/api/access/external/customer/${pl}/revoke`, {}));
  assert.equal((await s.call('POST', `/api/access/external/customer/${pl}/revoke`, {})).status, 404);
  x = ok(await s.call('GET', '/api/access/external'));
  assert.equal(x.totals.suppliers, 0); assert.equal(x.totals.customers, 0);
  ok(await s.call('POST', `/api/access/external/supplier/${vl}/restore`, {}));
  ok(await s.call('POST', `/api/access/external/outside/${auditor}/revoke`, {}));
  assert.ok(!ok(await s.call('GET', '/api/access/external')).outside.some((o: any) => o.id === auditor));
  await s.db.query('delete from tenant where id = $1', [t2]);
});

test('access.sessions and review: who is signed in, who can do what', async () => {
  const before = ok(await s.call('GET', '/api/access/sessions'));
  const theirs = before.sessions.find((x: any) => x.email === `clerk${tag}@numera.test`); assert.ok(theirs);
  ok(await s.call('POST', `/api/access/sessions/${theirs.id}/end`, {}));
  assert.ok(before.signins.some((e: any) => !e.ok && e.reason === 'not_allowed'));
  ok(await s.call('POST', `/api/access/users/${clerk}/signout`, {}));
  assert.ok(!ok(await s.call('GET', '/api/access/sessions')).sessions.some((x: any) => x.email === `clerk${tag}@numera.test`));
  ok(await s.call('PUT', '/api/access/profiles/' + profileId, { name: 'Billing Clerk', base_role: 'accountant', perms: { Accounting: 'vc', 'Sales/Documents': 'vcea', Reports: 'vx' } }));
  const r = ok(await s.call('GET', '/api/access/review'));
  const c = r.rows.find((x: any) => x.id === clerk);
  assert.equal(c.access, 'Billing Clerk'); assert.equal(c.modules.Accounting, 'vc'); assert.equal(c.modules.Sales, 'vcea'); assert.equal(c.modules.HRMS, '');
  assert.ok(c.flags.includes('Makes and approves in Sales › Documents'), JSON.stringify(c.flags));
  assert.ok(r.rows.find((x: any) => x.id === s.user).flags.includes('Owner: everything'));
  // base change moves users to the new role
  ok(await s.call('PUT', '/api/access/profiles/' + profileId, { name: 'Billing Clerk', base_role: 'sales', perms: { Sales: 'vce' } }));
  assert.equal(ok(await s.call('GET', '/api/access/users')).users.find((x: any) => x.id === clerk).role, 'sales');
});
