// CON-01..08 Console: customers, subscriptions, trials, demos, module activation and the gate on every request.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { TOGGLEABLE, MODULE_DEFS, moduleOfApi } from '../shared/modules.ts';
import { forget } from '../server/src/lib/console.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const made: string[] = [];
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const uniq = () => `c${Date.now()}${Math.floor(Math.random() * 1e6)}@numera.test`;

before(async () => {
  S = await signedIn('owner');
  await S.db.query(`update app_user set console_role = 'admin' where id = $1`, [S.user]);
});
after(async () => { for (const t of made) await S.db.query('delete from tenant where id = $1', [t]).catch(() => {}); await S.done(); });

/** Signs in as a customer's user through the real sign-in route; returns a caller with that cookie. */
async function as(email: string, password: string) {
  const r = await S.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } });
  if (r.statusCode !== 200) return { status: r.statusCode, error: JSON.parse(r.body).error, call: null as any };
  const cookie = String(r.headers['set-cookie']).split(';')[0];
  const call = async (method: string, url: string, payload?: unknown) => { const x = await S.app.inject({ method: method as any, url, payload: payload as any, headers: { cookie } });
    let body: any; try { body = x.body ? JSON.parse(x.body) : null; } catch { body = x.body; } return { status: x.statusCode, body }; };
  return { status: 200, error: null, call };
}
async function customer(extra: any = {}) {
  const email = uniq();
  const r = ok(await S.call('POST', '/api/console/customers', { name: 'Console Test ' + email.slice(1, 9), owner: { name: 'Owner', email }, plan_code: 'ACCOUNTING', company: { name: 'Gupta Steels', state: '27', constitution: 'pvt_ltd' }, ...extra }));
  made.push(r.id); return { ...r, email };
}

test('console: only Numera staff can open it; support can look but not change', async () => {
  const c = await customer();
  const o = await as(c.email, c.temp_password);
  assert.equal((await o.call('GET', '/api/console/overview')).status, 403);
  assert.equal((await o.call('GET', '/api/auth/me')).body.user.console_role, null);
  await S.db.query(`update app_user set console_role = 'support' where id = $1`, [S.user]);
  try {
    ok(await S.call('GET', '/api/console/customers'));
    assert.equal((await S.call('POST', '/api/console/customers/' + c.id + '/status', { status: 'suspended' })).status, 403);
  } finally { await S.db.query(`update app_user set console_role = 'admin' where id = $1`, [S.user]); }
  assert.equal(ok(await S.call('GET', '/api/auth/me')).user.console_role, 'admin');
});

test('console: a new customer gets an owner, a company and the modules of the plan; other modules are switched off everywhere', async () => {
  const c = await customer();
  assert.ok(c.temp_password && c.temp_password.length >= 10);
  const o = await as(c.email, c.temp_password); assert.equal(o.status, 200);
  const me = ok(await o.call('GET', '/api/auth/me')).user;
  for (const k of ['hrms', 'payroll', 'claims', 'crm', 'treasury', 'vendors']) assert.ok(me.modules_off.includes(k), k);
  for (const k of ['gst', 'banking', 'sales', 'inventory']) assert.ok(!me.modules_off.includes(k), k);
  assert.ok(me.groups_off.includes('HRMS/Payroll'));
  assert.equal(me.account.plan, 'Accounting');
  // switched-off module: its own API answers 403 with the module named; core keeps working
  const r = await o.call('GET', '/api/hrms/shifts'); assert.equal(r.status, 403); assert.equal(r.body.module_off, 'hrms');
  assert.equal((await o.call('GET', '/api/treasury/loans')).status, 403);
  ok(await o.call('GET', '/api/ledgers')); ok(await o.call('GET', '/api/dashboard')); ok(await o.call('GET', '/api/alerts'));
  ok(await o.call('GET', '/api/hr/employees'));   // shared master (asset custodians) stays
  // plan limit: Accounting allows 1 company
  const nc = await o.call('POST', '/api/companies', { name: 'Second Co', constitution: 'proprietor', state: '27', books_from: '2026-04-01' });
  assert.equal(nc.status, 403); assert.equal(nc.body.limit, 'companies');
  // the console can still add one
  const co2 = ok(await S.call('POST', `/api/console/customers/${c.id}/companies`, { name: 'Gupta Steels Unit 2', state: '24', modules: ['hrms', 'payroll'] }));
  const grid = ok(await S.call('GET', '/api/console/modules'));
  const row = grid.rows.find((x: any) => x.id === co2.id);
  assert.equal(row.modules.payroll.on, true); assert.equal(row.modules.hrms.on, true); assert.equal(row.modules.gst.on, false);
});

test('console: the grid switches modules with what they need and what needs them; the plan can be put back', async () => {
  const c = await customer();
  const o = await as(c.email, c.temp_password);
  // payroll on brings hrms
  let r = ok(await S.call('POST', '/api/console/modules', { changes: [{ company_id: c.company_id, module_key: 'payroll', enabled: true }] }));
  assert.deepEqual(r.applied.map((x: any) => x.module_key).sort(), ['hrms', 'payroll']);
  assert.match(r.applied.find((x: any) => x.module_key === 'hrms').why, /needed by Payroll/);
  ok(await o.call('GET', '/api/hrms/shifts')); ok(await o.call('GET', '/api/payroll/runs'));
  // hrms off takes payroll (and claims if it was on) with it
  r = ok(await S.call('POST', '/api/console/modules', { changes: [{ company_id: c.company_id, module_key: 'hrms', enabled: false }] }));
  assert.deepEqual(r.applied.map((x: any) => x.module_key).sort(), ['hrms', 'payroll']);
  assert.equal((await o.call('GET', '/api/payroll/runs')).status, 403);
  // inventory off takes the stock-dependent modules
  r = ok(await S.call('POST', '/api/console/modules', { changes: [{ company_id: c.company_id, module_key: 'pos', enabled: true }] }));
  r = ok(await S.call('POST', '/api/console/modules', { changes: [{ company_id: c.company_id, module_key: 'inventory', enabled: false }] }));
  assert.ok(r.applied.some((x: any) => x.module_key === 'pos' && !x.enabled));
  // core cannot be switched off; unknown keys refused
  assert.equal((await S.call('POST', '/api/console/modules', { changes: [{ company_id: c.company_id, module_key: 'core', enabled: false }] })).status, 400);
  assert.equal((await S.call('POST', '/api/console/modules', { changes: [{ company_id: c.company_id, module_key: 'nope', enabled: false }] })).status, 400);
  // back to the plan
  ok(await S.call('POST', '/api/console/modules/reset', { company_ids: [c.company_id] }));
  const me = ok(await o.call('GET', '/api/auth/me')).user;
  assert.ok(!me.modules_off.includes('inventory') && me.modules_off.includes('pos'));
  const lg = ok(await S.call('GET', '/api/console/log?tenant=' + c.id));
  assert.ok(lg.some((x: any) => x.action === 'modules.set') && lg.some((x: any) => x.action === 'modules.reset'));
});

test('console: a trial runs until its end date, then the books are read-only until extended or converted', async () => {
  const c = await customer({ account_type: 'trial', subscription: { plan_code: 'ACC_HRMS', days: 14 } });
  assert.equal(c.subscription.kind, 'trial');
  const o = await as(c.email, c.temp_password);
  let me = ok(await o.call('GET', '/api/auth/me')).user;
  assert.equal(me.account.kind, 'trial'); assert.equal(me.account.days_left, 14); assert.ok(!me.modules_off.includes('payroll'));
  const t = ok(await S.call('GET', '/api/console/trials')).rows.find((x: any) => x.id === c.id); assert.equal(t.state, 'running');
  ok(await S.call('POST', `/api/console/customers/${c.id}/trial`, { action: 'end' }));
  const led = { name: 'Cash Sales', group_id: (await S.db.query(`select g.id from account_group g where g.company_id = $1 and g.code = 'sd'`, [c.company_id])).rows[0].id };
  let w = await o.call('POST', '/api/ledgers', led); assert.equal(w.status, 402); assert.match(w.body.error, /trial ended/);
  ok(await o.call('GET', '/api/ledgers'));
  me = ok(await o.call('GET', '/api/auth/me')).user; assert.match(me.account.read_only, /trial ended/);
  assert.equal(ok(await S.call('GET', '/api/console/trials')).rows.find((x: any) => x.id === c.id).state, 'ended');
  const ex = ok(await S.call('POST', `/api/console/customers/${c.id}/trial`, { action: 'extend', days: 7 }));
  assert.ok(ex.ends_on > today());
  w = await o.call('POST', '/api/ledgers', { ...led, accept_gstin: true }); assert.equal(w.status, 200, JSON.stringify(w.body));
  ok(await S.call('POST', `/api/console/customers/${c.id}/trial`, { action: 'convert', plan_code: 'TRADING' }));
  me = ok(await o.call('GET', '/api/auth/me')).user; assert.equal(me.account.kind, 'customer'); assert.equal(me.account.plan, 'Trading and Distribution');
  assert.equal((await S.call('POST', `/api/console/customers/${c.id}/trial`, { action: 'extend', days: 7 })).status, 400);
});

test('console: on hold stops sign-in and open sessions; active again lets them back', async () => {
  const c = await customer();
  const o = await as(c.email, c.temp_password);
  ok(await S.call('POST', `/api/console/customers/${c.id}/status`, { status: 'suspended', reason: 'test' }));
  assert.equal((await o.call('GET', '/api/ledgers')).status, 401);
  const again = await as(c.email, c.temp_password); assert.equal(again.status, 401); assert.match(again.error, /on hold/);
  ok(await S.call('POST', `/api/console/customers/${c.id}/status`, { status: 'active' }));
  assert.equal((await as(c.email, c.temp_password)).status, 200);
  // own account cannot be put on hold
  const mine = (await S.db.query('select tenant_id from app_user where id = $1', [S.user])).rows[0].tenant_id;
  assert.equal((await S.call('POST', `/api/console/customers/${mine}/status`, { status: 'suspended' })).status, 400);
  // password reset gives a new temporary password and ends sessions
  const u = (await S.db.query('select id from app_user where email = $1', [c.email])).rows[0].id;
  const pw = ok(await S.call('POST', `/api/console/users/${u}/password`, {})).temp_password;
  assert.equal((await as(c.email, c.temp_password)).status, 401); assert.equal((await as(c.email, pw)).status, 200);
});

test('console: subscriptions change plan, limits and dates', async () => {
  const c = await customer();
  ok(await S.call('POST', `/api/console/customers/${c.id}/subscription`, { plan_code: 'ENTERPRISE', kind: 'paid', starts_on: today(), ends_on: '2099-03-31', max_users: 2 }));
  const d = ok(await S.call('GET', '/api/console/customers/' + c.id));
  assert.equal(d.subscriptions[0].plan_code, 'ENTERPRISE'); assert.equal(d.subscriptions[0].status, 'active'); assert.equal(d.subscriptions[1].status, 'converted');
  assert.equal(d.state.max_users, 2); assert.equal(d.companies[0].modules_on.length, TOGGLEABLE.length);
  ok(await S.call('PUT', `/api/console/customers/${c.id}/subscription`, { max_users: 1 }));
  const add = await S.call('POST', `/api/console/customers/${c.id}/owner`, { email: uniq() }); assert.equal(add.status, 400); assert.match(add.body.error, /allows 1 user/);
  assert.equal((await S.call('POST', `/api/console/customers/${c.id}/subscription`, { plan_code: 'NOPE' })).status, 400);
  // plans
  const code = 'T' + Date.now().toString(36).toUpperCase().slice(-6);
  ok(await S.call('POST', '/api/console/plans', { code, name: 'Test plan', modules: ['payroll'], trial_days: 10 }));
  const p = ok(await S.call('GET', '/api/console/plans')).find((x: any) => x.code === code);
  assert.deepEqual(p.modules, ['hrms', 'payroll']);    // what payroll needs is added
  await S.db.query('delete from console_plan where code = $1', [code]);
});

test('console: a demo is a copy of a ready company with its own sign-in; reset puts the copy back; it ends on its date', async () => {
  // the test company of this file is the demo source
  const led = ok(await S.call('POST', '/api/ledgers', { name: 'Demo Customer One', group_id: await S.group('sd') })).id;
  ok(await S.call('POST', '/api/console/demo-sources', { company_id: S.company, on: true }));
  const email = uniq();
  const d = ok(await S.call('POST', '/api/console/demos', { prospect: 'Mehta Distributors', email, days: 5, source_company: S.company }));
  made.push(d.tenant_id);
  const o = await as(email, d.temp_password); assert.equal(o.status, 200);
  const names = () => o.call('GET', '/api/ledgers').then((r: any) => r.body.map((x: any) => x.name));
  assert.ok((await names()).includes('Demo Customer One'));
  const me = ok(await o.call('GET', '/api/auth/me')).user; assert.equal(me.account.kind, 'demo'); assert.equal(me.account.days_left, 5);
  assert.equal(me.modules_off.length, 0);
  // the prospect changes things; reset brings back the copy
  ok(await o.call('POST', '/api/ledgers', { name: 'Prospect Added', group_id: (await S.db.query(`select g.id from account_group g join company c on c.id = g.company_id where c.tenant_id = $1 and g.code = 'sd'`, [d.tenant_id])).rows[0].id, accept_gstin: true }));
  assert.ok((await names()).includes('Prospect Added'));
  ok(await S.call('POST', `/api/console/demos/${d.id}/reset`, {}));
  const after = await names(); assert.ok(after.includes('Demo Customer One') && !after.includes('Prospect Added'), after.join());
  assert.equal((await S.db.query('select count(*)::int n from company where tenant_id = $1', [d.tenant_id])).rows[0].n, 1);
  // extend, end, delete
  assert.ok(ok(await S.call('POST', `/api/console/demos/${d.id}/extend`, { days: 3 })).expires_on > today());
  ok(await S.call('POST', `/api/console/demos/${d.id}/end`, {}));
  const blocked = await as(email, d.temp_password); assert.equal(blocked.status, 401); assert.match(blocked.error, /demo ended/);
  ok(await S.call('DELETE', `/api/console/demos/${d.id}`));
  assert.equal((await S.db.query('select count(*)::int n from tenant where id = $1', [d.tenant_id])).rows[0].n, 0);
  assert.ok(ok(await S.call('GET', '/api/ledgers')).some((x: any) => x.id === led));   // the source is untouched
});

test('console: overview, customers and companies lists', async () => {
  const c = await customer();
  const ov = ok(await S.call('GET', '/api/console/overview'));
  assert.ok(ov.counts.customers >= 1 && ov.module_use.length === TOGGLEABLE.length);
  const list = ok(await S.call('GET', '/api/console/customers')); const me = list.find((x: any) => x.id === c.id);
  assert.equal(me.plan_code, 'ACCOUNTING'); assert.equal(me.companies, 1); assert.equal(me.users, 1);
  const cos = ok(await S.call('GET', '/api/console/companies')); assert.ok(cos.rows.some((x: any) => x.id === c.company_id && x.modules_on === 9));
  ok(await S.call('PUT', '/api/console/customers/' + c.id, { name: 'Renamed Customer', contact_phone: '9800000000' }));
  assert.equal(ok(await S.call('GET', '/api/console/customers/' + c.id)).customer.name, 'Renamed Customer');
});

// Nothing breaks: with every module switched off, every GET route that no switched-off module owns answers as it did
// with everything on (same status), and every owned one answers 403 with the module named.
test('console: every module off at once leaves every other screen API working the same', async () => {
  const b = (await import('../server/src/app.ts')).buildApp(); await b.app.ready(); const routes = b.routes; await b.app.close();   // route list only
  const gets = routes.filter(r => r.startsWith('GET /api/') && !r.includes(':') && !/\/api\/(console|auth|progress|first-run|health|vp\/|portal|sync|desktop)/.test(r.slice(4))).map(r => r.slice(4));
  const base: Record<string, number> = {};
  for (const u of gets) base[u] = (await S.call('GET', u)).status;
  await S.db.query(`insert into company_module (company_id, module_key, enabled) select $1, k, false from unnest($2::text[]) k`, [S.company, TOGGLEABLE]); forget();
  try {
    const diff: string[] = [];
    for (const u of gets) {
      const r = await S.call('GET', u); const owner = moduleOfApi(u);
      if (owner) { if (r.status !== 403 || r.body?.module_off !== owner) diff.push(`${u}: ${r.status} (owned by ${owner})`); }
      else if (r.status !== base[u]) diff.push(`${u}: ${base[u]} -> ${r.status} ${JSON.stringify(r.body).slice(0, 120)}`);
      if (r.status >= 500) diff.push(`${u}: ${r.status}`);
    }
    assert.deepEqual(diff, []);
    const me = ok(await S.call('GET', '/api/auth/me')).user; assert.equal(me.modules_off.length, TOGGLEABLE.length);
    assert.ok(gets.length > 150, `${gets.length} routes checked`);
  } finally { await S.db.query('delete from company_module where company_id = $1', [S.company]); forget(); }
});

test('console: each module switched off alone leaves home, alerts, search and the phone home working', async () => {
  for (const m of MODULE_DEFS.filter(x => !x.core)) {
    await S.db.query(`insert into company_module (company_id, module_key, enabled) values ($1,$2,false) on conflict (company_id, module_key) do update set enabled = false`, [S.company, m.key]); forget();
    for (const u of ['/api/dashboard', '/api/alerts', '/api/search?q=ca', '/api/auth/me', '/api/companies', '/api/me/home', '/api/reports/trial-balance', '/api/reports/daybook'])
      assert.equal((await S.call('GET', u)).status === 500, false, `${m.key} off: ${u}`);
    for (const u of ['/api/dashboard', '/api/alerts', '/api/auth/me']) ok(await S.call('GET', u));
    await S.db.query('delete from company_module where company_id = $1', [S.company]); forget();
  }
});
