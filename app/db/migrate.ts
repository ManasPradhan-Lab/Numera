// Applies db/migrations/*.sql in order (once each), then runs db/seed/*.sql (idempotent).
// Usage: npm run db:migrate        npm run db:reset (drops everything first; dev only)
import 'dotenv/config';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { migrate } from './migrator.ts';
import { hashPassword, passwordProblem } from '../server/src/auth.ts';
import { seedDemoUsers } from './demo-users.ts';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set (copy .env.example to .env)');

await migrate(url, { dir: here, reset: process.argv.includes('--reset') });
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  // Local demo sign-in: DEMO_PASSWORD in .env sets the demo owner's password (only while it has none)
  const demoPw = process.env.DEMO_PASSWORD;
  if (demoPw) {
    const bad = passwordProblem(demoPw, 10);
    if (bad) console.warn('DEMO_PASSWORD not used: ' + bad);
    else {
      const r = await client.query(`update app_user set password_hash = $1, password_changed_at = now() where email = 'demo@numera.local' and password_hash is null`, [await hashPassword(demoPw)]);
      if (r.rowCount) console.log('demo sign-in ready: demo@numera.local (password from .env DEMO_PASSWORD)');
    }
  }
  // Hosted demo: OWNER_EMAIL + OWNER_PASSWORD (set as secrets on the host, never in the repo) add an owner-level
  // sign-in with the same companies and roles as the demo owner. Only sets a password while the user has none.
  const ownerEmail = process.env.OWNER_EMAIL?.trim(), ownerPw = process.env.OWNER_PASSWORD;
  if (ownerEmail && ownerPw) {
    const bad = passwordProblem(ownerPw, 10);
    if (bad) console.warn('OWNER_PASSWORD not used: ' + bad);
    else {
      const demo = (await client.query(`select id, tenant_id from app_user where email = 'demo@numera.local'`)).rows[0];
      if (!demo) console.warn('OWNER_EMAIL not used: no demo company to join');
      else {
        const hash = await hashPassword(ownerPw);
        const u = (await client.query(
          `insert into app_user (tenant_id, email, name, status, password_hash, password_changed_at) values ($1, $2, $3, 'active', $4, now())
           on conflict (email) do update set password_hash = coalesce(app_user.password_hash, excluded.password_hash) returning id`,
          [demo.tenant_id, ownerEmail, process.env.OWNER_NAME || ownerEmail.split('@')[0], hash])).rows[0];
        await client.query(`insert into user_company (user_id, company_id, role_id) select $1, company_id, role_id from user_company where user_id = $2 on conflict do nothing`, [u.id, demo.id]);
        console.log(`owner sign-in ready: ${ownerEmail}`);
      }
    }
  }
  // CON-01: Numera staff who may open the Console (#/console): the hosted owner and CONSOLE_ADMINS (comma-separated emails).
  const staff = [ownerEmail, ...(process.env.CONSOLE_ADMINS || '').split(',')].map(e => e?.trim().toLowerCase()).filter(Boolean);
  if (staff.length) { const r = await client.query(`update app_user set console_role = 'admin' where lower(email) = any($1) and console_role is null`, [staff]); if (r.rowCount) console.log(`console access given to ${r.rowCount} sign-in(s)`); }
  // APP-02: demo sign-ins per job and module (owner@numera.ai, hrms@numera.ai, gate@numera.ai ...) on the demo company
  await seedDemoUsers(client);
} finally { await client.end(); }
