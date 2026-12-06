// Applies db/migrations/*.sql in order (once each), then runs db/seed/*.sql (idempotent).
// Usage: npm run db:migrate        npm run db:reset (drops everything first; dev only)
import 'dotenv/config';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import pg from 'pg';
import { hashPassword, passwordProblem } from '../server/src/auth.ts';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set (copy .env.example to .env)');

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  if (process.argv.includes('--reset')) {
    if (process.env.NODE_ENV === 'production') throw new Error('Refusing to reset a production database');
    await client.query('drop schema public cascade; create schema public;');
    console.log('reset: schema dropped');
  }
  await client.query(`create table if not exists schema_migrations (
    file text primary key, sha256 text not null, applied_at timestamptz not null default now())`);
  const done = new Map((await client.query('select file, sha256 from schema_migrations')).rows.map(r => [r.file, r.sha256]));
  const dir = join(here, 'migrations');
  for (const f of readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
    const sql = readFileSync(join(dir, f), 'utf8');
    const sha = createHash('sha256').update(sql).digest('hex');
    if (done.has(f)) {
      if (done.get(f) !== sha) console.warn(`warn: ${f} changed after it was applied; add a new migration instead`);
      continue;
    }
    await client.query('begin');
    try {
      await client.query(sql);
      await client.query('insert into schema_migrations (file, sha256) values ($1, $2)', [f, sha]);
      await client.query('commit');
      console.log(`applied ${f}`);
    } catch (e) { await client.query('rollback'); throw new Error(`${f}: ${(e as Error).message}`); }
  }
  const sdir = join(here, 'seed');
  for (const f of readdirSync(sdir).filter(f => f.endsWith('.sql')).sort()) {
    await client.query(readFileSync(join(sdir, f), 'utf8'));
    console.log(`seeded ${f}`);
  }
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
