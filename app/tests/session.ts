// A signed-in test company for API tests. Everything is removed afterwards (cascade from the tenant).
import pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import { buildApp } from '../server/src/app.ts';

export async function signedIn(role = 'accountant', constitution = 'pvt_ltd', booksFrom = '2026-04-01', appOpts: Parameters<typeof buildApp>[0] = {}) {
  const { app } = buildApp(appOpts); await app.ready();
  const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const tenant = (await db.query(`insert into tenant (name) values ('api test') returning id`)).rows[0].id;
  const user = (await db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,'Api Tester') returning id`, [tenant, `api${Date.now()}${Math.random()}@numera.test`])).rows[0].id;
  const company = (await db.query(`select create_company($1,'Api Test Co',$2,'27',$3) id`, [tenant, constitution, booksFrom])).rows[0].id;
  await db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code=$3))`, [user, company, role]);
  const tok = randomBytes(32).toString('base64url');
  await db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), user, company]);
  // Test data uses made-up GSTINs whose check character does not fit: ledgers are saved with accept_gstin (BUG-12), unless a test sets it.
  const call = async (method: string, url: string, payload?: unknown) => {
    if (/^\/api\/ledgers(\/|$)/.test(url) && (method === 'POST' || method === 'PUT') && payload && typeof payload === 'object' && !('accept_gstin' in (payload as any))) payload = { ...(payload as any), accept_gstin: true };
    const r = await app.inject({ method: method as any, url, payload: payload as any, headers: { cookie: 'nm_sid=' + tok } });
    let body: any; try { body = r.body ? JSON.parse(r.body) : null; } catch { body = r.rawPayload; }
    return { status: r.statusCode, body, headers: r.headers };
  };
  const ledger = async (sc: string) => (await db.query('select id from ledger where company_id = $1 and system_code = $2', [company, sc])).rows[0].id;
  const group = async (code: string) => (await db.query('select id from account_group where company_id = $1 and code = $2', [company, code])).rows[0].id;
  const done = async () => { await db.query('delete from tenant where id = $1', [tenant]); await db.end(); await app.close(); };
  return { app, db, company, user, call, ledger, group, done };
}
