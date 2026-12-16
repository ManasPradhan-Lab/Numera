// Applies db/migrations/*.sql in order (once each), then the idempotent db/seed/*.sql files.
// Used by `npm run db:migrate` and by the desktop app on every start (EDN-03).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import pg from 'pg';

/** Migrations run by their number (99, 100, 155, 155a, 456, 1000), not as text: as text 1000_x would run before 100_y. */
export const byNumber = (a: string, b: string) => { const n = (f: string) => { const m = /^(\d+)(.*)$/.exec(f); return m ? [+m[1], m[2]] as const : [Infinity, f] as const; };
  const [x, xr] = n(a), [y, yr] = n(b); return x !== y ? x - y : xr < yr ? -1 : xr > yr ? 1 : 0; };

export async function migrate(url: string, o: { dir: string; reset?: boolean; demo?: boolean; log?: (s: string) => void }) {
  const log = o.log ?? console.log;
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    if (o.reset) {
      if (process.env.NODE_ENV === 'production') throw new Error('Refusing to reset a production database');
      await client.query('drop schema public cascade; create schema public;');
      log('reset: schema dropped');
    }
    await client.query(`create table if not exists schema_migrations (
      file text primary key, sha256 text not null, applied_at timestamptz not null default now())`);
    const done = new Map((await client.query('select file, sha256 from schema_migrations')).rows.map(r => [r.file, r.sha256]));
    const dir = join(o.dir, 'migrations'); let applied = 0;
    for (const f of readdirSync(dir).filter(f => f.endsWith('.sql') && !f.startsWith('.')).sort(byNumber)) {
      const sql = readFileSync(join(dir, f), 'utf8');
      const sha = createHash('sha256').update(sql).digest('hex');
      if (done.has(f)) {
        if (done.get(f) !== sha) log(`warn: ${f} changed after it was applied; add a new migration instead`);
        continue;
      }
      await client.query('begin');
      try {
        await client.query(sql);
        await client.query('insert into schema_migrations (file, sha256) values ($1, $2)', [f, sha]);
        await client.query('commit'); applied++;
        log(`applied ${f}`);
      } catch (e) { await client.query('rollback'); throw new Error(`${f}: ${(e as Error).message}`); }
    }
    const sdir = join(o.dir, 'seed');
    for (const f of readdirSync(sdir).filter(f => f.endsWith('.sql') && !f.startsWith('.')).sort()) {
      if (o.demo === false && /demo/i.test(f)) continue;
      await client.query(readFileSync(join(sdir, f), 'utf8'));
      log(`seeded ${f}`);
    }
    return { applied };
  } finally { await client.end(); }
}
