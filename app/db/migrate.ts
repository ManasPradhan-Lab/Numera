// Applies db/migrations/*.sql in order (once each), then runs db/seed/*.sql (idempotent).
// Usage: npm run db:migrate        npm run db:reset (drops everything first; dev only)
import 'dotenv/config';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { migrate } from './migrator.ts';
import { hashPassword, passwordProblem } from '../server/src/auth.ts';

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
} finally { await client.end(); }
