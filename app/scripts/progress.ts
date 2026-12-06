// npm run progress            prints the build progress summary in the terminal
// npm run progress:snapshot   also writes progress/out/progress-snapshot.html: one file that opens
//                             anywhere (no server) with the same screens and today's live figures
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from '../server/src/app.ts';
import { ROOT } from '../server/src/progress.ts';
import { randomBytes, createHash } from 'node:crypto';
import pg from 'pg';

const { app } = buildApp();
await app.ready();
// Signed-in reads for the snapshot: a short-lived session for the first owner, revoked at the end
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const tok = randomBytes(32).toString('base64url');
const sid = (await pool.query(`insert into app_session (token_hash, user_id, company_id, expires_at)
  select $1, uc.user_id, uc.company_id, now() + interval '5 minutes' from user_company uc join role r on r.id = uc.role_id
  where r.code = 'owner' order by uc.company_id limit 1 returning id`, [createHash('sha256').update(tok).digest('hex')])).rows[0]?.id;
const get = async (url: string) => JSON.parse((await app.inject({ method: 'GET', url, headers: { cookie: 'nm_sid=' + tok } })).body);
const p = await get('/api/progress');
const s = p.summary;
console.log(`Numera build progress (${new Date(p.generatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST)`);
for (const st of p.stages) console.log(`  ${st.name.padEnd(34)} ${String(st.pct).padStart(3)}%`);
console.log(`  Features: ${s.inProgress} started, ${s.done} done of ${s.features}. Tests: ${p.tests.results.filter((t: any) => t.ok).length}/${p.tests.results.length} pass.`);
for (const f of p.foundation.filter((x: any) => !x.done)) console.log(`  open: ${f.label} (${f.detail})`);

if (process.argv.includes('--compact') || process.argv.includes('--snapshot')) {
  // Small JSON for the published progress page's live data: only features that have started carry detail
  const { features, steps, source, ...rest } = p;
  const slim = (st: any) => Object.fromEntries(Object.entries(st).filter(([, v]: any) => v.done || v.detail.length));
  const live = { ...rest, tests: { ranAt: p.tests.ranAt, results: p.tests.results.map(({ ms, ...t }: any) => t) },
    f: Object.fromEntries(features.filter((x: any) => x.status !== 'not_started').map((x: any) => [x.id, { pct: x.pct, status: x.status, steps: slim(x.steps) }])) };
  mkdirSync(join(ROOT, 'progress/out'), { recursive: true });
  writeFileSync(join(ROOT, 'progress/out/progress-live.json'), JSON.stringify(live));
  console.log('live data: progress/out/progress-live.json (' + JSON.stringify(live).length + ' bytes)');
}
if (process.argv.includes('--snapshot')) {
  const companies = await get('/api/companies');
  const data: Record<string, unknown> = { at: p.generatedAt, '/api/progress': p, '/api/companies': companies, '/api/reference': await get('/api/reference') };
  for (const c of companies) {
    data[`/api/companies/${c.id}/settings`] = await get(`/api/companies/${c.id}/settings`);
    data[`/api/companies/${c.id}/groups`] = await get(`/api/companies/${c.id}/groups`);
  }
  // The one-file build (vite build --mode snapshot) gets today's figures embedded
  let html = readFileSync(join(ROOT, 'progress/out/snapshot/index.html'), 'utf8');
  html = html.replace('<!--snapshot-->', `<script>window.NUMERA_SNAPSHOT=${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`);
  html = html.replace('<title>Numera</title>', '<title>Numera Build Progress</title>');
  mkdirSync(join(ROOT, 'progress/out'), { recursive: true });
  writeFileSync(join(ROOT, 'progress/out/progress-snapshot.html'), html);
  console.log('snapshot: progress/out/progress-snapshot.html');
}
if (sid) await pool.query('update app_session set revoked_at = now() where id = $1', [sid]);
await pool.end();
await app.close();
