// BUG-103: the demo sign-ins' default password is in the public repo; setting DEMO_USERS_PASSWORD must move existing ones off it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { seedDemoUsers } from '../db/demo-users.ts';
import { DEMO_USERS, DEMO_USERS_PASSWORD } from '../shared/apps.ts';
import { verifyPassword, hashPassword } from '../server/src/auth.ts';

test('r19.demo-password: DEMO_USERS_PASSWORD moves demo sign-ins off the public default', async () => {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
  const emails = DEMO_USERS.map(d => d.email.toLowerCase()); const old = process.env.DEMO_USERS_PASSWORD;
  const before = (await c.query(`select id, password_hash from app_user where lower(email) = any($1)`, [emails])).rows;
  try {
    await seedDemoUsers(c);   // make sure they exist on the default
    const onDefault = (await c.query(`select id, password_hash from app_user where lower(email) = any($1)`, [emails])).rows;
    const target = onDefault.find(r => r.password_hash); if (!target) return;   // no demo company in this DB
    const wasDefault = await verifyPassword(DEMO_USERS_PASSWORD, target.password_hash);
    await c.query(`insert into app_session (user_id, token_hash, expires_at) values ($1, md5(random()::text), now() + interval '1 hour')`, [target.id]);
    process.env.DEMO_USERS_PASSWORD = 'Rotated-' + Date.now() + '-Pw!';
    await seedDemoUsers(c);
    const now = (await c.query('select password_hash from app_user where id = $1', [target.id])).rows[0].password_hash;
    if (wasDefault) {
      assert.equal(await verifyPassword(DEMO_USERS_PASSWORD, now), false, 'still on the public default');
      assert.equal(await verifyPassword(process.env.DEMO_USERS_PASSWORD, now), true);
      assert.equal((await c.query('select count(*)::int n from app_session where user_id = $1', [target.id])).rows[0].n, 0, 'old sessions ended');
    }
  } finally {
    if (old === undefined) delete process.env.DEMO_USERS_PASSWORD; else process.env.DEMO_USERS_PASSWORD = old;
    const h = await hashPassword(DEMO_USERS_PASSWORD);   // put this test DB back on the default for the other tests
    for (const t of ['app_user', 'vendor_login', 'cp_login']) await c.query(`update ${t} set password_hash = $2 where lower(email) = any($1) and password_hash is not null`, [emails, h]);
    void before; await c.end();
  }
});
