// Sign-in: wrong password, lockout, sessions, sign-out, password policy, routes needing sign-in.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { buildApp } from '../server/src/app.ts';
import { hashPassword } from '../server/src/auth.ts';

const { app } = buildApp();
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const email = `t${Date.now()}@numera.test`, pw = 'Correct-horse-42';
let tenant = '';
before(async () => {
  await app.ready();
  tenant = (await db.query(`insert into tenant (name) values ('auth test') returning id`)).rows[0].id;
  const u = (await db.query(`insert into app_user (tenant_id, email, name, password_hash) values ($1,$2,'Tester',$3) returning id`, [tenant, email, await hashPassword(pw)])).rows[0].id;
  const c = (await db.query(`select create_company($1,'Auth Test Co','proprietor','27','2026-04-01') id`, [tenant])).rows[0].id;
  await db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code='accountant'))`, [u, c]);
});
after(async () => { await db.query('delete from tenant where id = $1', [tenant]); await db.end(); await app.close(); });

const login = (p: string) => app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: p } });
const cookieOf = (r: any) => String(r.headers['set-cookie']).split(';')[0];

test('plat.auth: company data needs sign-in', async () => {
  assert.equal((await app.inject({ url: '/api/companies' })).statusCode, 401);
  assert.equal((await app.inject({ url: '/api/reference' })).statusCode, 401);
  assert.equal((await app.inject({ url: '/api/health' })).statusCode, 200);
});

test('plat.auth: right password signs in; who-am-I shows the user and role; sign-out ends it', async () => {
  const r = await login(pw); assert.equal(r.statusCode, 200);
  const ck = cookieOf(r); assert.match(String(r.headers['set-cookie']), /HttpOnly/i);
  const me = await app.inject({ url: '/api/auth/me', headers: { cookie: ck } });
  assert.equal(me.json().user.email, email); assert.equal(me.json().user.role, 'accountant');
  const cs = await app.inject({ url: '/api/companies', headers: { cookie: ck } });
  assert.deepEqual(cs.json().map((c: any) => c.name), ['Auth Test Co']);   // only their own companies
  await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie: ck } });
  assert.equal((await app.inject({ url: '/api/auth/me', headers: { cookie: ck } })).statusCode, 401);
});

test('plat.auth: the session token is not stored, only its hash', async () => {
  const ck = cookieOf(await login(pw)); const tok = decodeURIComponent(ck.split('=')[1]);
  const n = (await db.query('select count(*) n from app_session where token_hash = $1', [tok])).rows[0].n;
  assert.equal(+n, 0);
});

test('plat.password: weak new passwords are refused; a good one works and old sessions end', async () => {
  const ck1 = cookieOf(await login(pw)), ck2 = cookieOf(await login(pw));
  const weak = await app.inject({ method: 'POST', url: '/api/auth/password', headers: { cookie: ck1 }, payload: { current: pw, next: 'short1' } });
  assert.equal(weak.statusCode, 400);
  const ok = await app.inject({ method: 'POST', url: '/api/auth/password', headers: { cookie: ck1 }, payload: { current: pw, next: 'Another-horse-77' } });
  assert.equal(ok.statusCode, 200);
  assert.equal((await app.inject({ url: '/api/auth/me', headers: { cookie: ck2 } })).statusCode, 401);  // other session ended
  await app.inject({ method: 'POST', url: '/api/auth/password', headers: { cookie: ck1 }, payload: { current: 'Another-horse-77', next: pw } });
});

test('plat.password: 5 wrong passwords lock the user, and every try is logged', async () => {
  for (let i = 0; i < 4; i++) assert.equal((await login('wrong-pass-1')).statusCode, 401);
  const fifth = await login('wrong-pass-1'); assert.match(fifth.json().error, /locked/);
  assert.equal((await login(pw)).statusCode, 401);                       // even the right password now fails
  const ev = (await db.query('select count(*) filter (where not ok) bad from login_event where email = $1', [email])).rows[0];
  assert.ok(+ev.bad >= 6);
  await db.query(`update app_user set status='active', failed_logins=0 where email=$1`, [email]);
});
