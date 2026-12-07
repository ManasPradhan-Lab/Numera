// Progress engine: works out real build progress from evidence, never from hand-typed percentages.
// A step counts only when its evidence is declared in progress/features.json AND verified now:
//   db: tables exist in the live database   api: routes are registered   screen: web/screens/<id>.js exists
//   tests: matching tests exist and all passed in the last run   spec: docs/specs/<id>.md   review: progress/reviews.json
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type pg from 'pg';

export const ROOT = process.env.NUMERA_ROOT || join(import.meta.dirname, '..', '..');
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

type Evidence = { db?: string[]; api?: string[]; screen?: string[]; tests?: string[] };
type Feature = { id: string; module: string; name: string; desc: string; phase: number; evidence: Evidence };
type Step = { key: string; label: string; weight: number; help: string };

export async function buildProgress(db: pg.Pool | null, routes: string[]) {
  const reg = read('progress/features.json') as { source: string; steps: Step[]; features: Feature[] };
  const { stages } = read('progress/stages.json');
  const reviews = read('progress/reviews.json') as Record<string, { by: string; date: string }>;
  const log = read('progress/log.json');
  const design = read('progress/design.json');
  const now = read('progress/now.json');
  const testsFile = join(ROOT, 'progress/out/tests.json');
  const tests: { ranAt: string | null; results: { name: string; ok: boolean; ms: number; error?: string }[] } =
    existsSync(testsFile) ? JSON.parse(readFileSync(testsFile, 'utf8')) : { ranAt: null, results: [] };

  // ---- live database facts
  let dbInfo: any = { ok: false };
  let tables = new Set<string>();
  if (db) {
    try {
      const q = async (sql: string) => (await db.query(sql)).rows;
      tables = new Set((await q(`select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE'`)).map(r => r.table_name));
      const counts = (await q(`select
          (select count(*) from state) states, (select count(*) from uqc) units, (select count(*) from gst_rate) gst_rates,
          (select count(*) from group_template) groups, (select count(*) from voucher_type_template) vtypes,
          (select count(*) from setting_default) settings, (select count(*) from role where tenant_id is null) roles,
          (select count(*) from company) companies, (select count(*) from ledger) ledgers, (select count(*) from voucher) vouchers,
          (select count(*) from audit_log) audit_rows`))[0];
      const migrations = await q(`select file, applied_at from schema_migrations order by file`);
      const ver = (await q(`select current_setting('server_version') v, pg_size_pretty(pg_database_size(current_database())) size`))[0];
      const fns = (await q(`select count(*) n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind='f'`))[0].n;
      const trg = (await q(`select count(*) n from pg_trigger where not tgisinternal`))[0].n;
      dbInfo = { ok: true, version: ver.v, size: ver.size, tables: tables.size, functions: +fns, triggers: +trg,
        counts: Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, +(v as string)])), migrations };
    } catch (e) { dbInfo = { ok: false, error: (e as Error).message }; }
  }
  const migFiles = readdirSync(join(ROOT, 'db/migrations')).filter(f => f.endsWith('.sql')).sort();

  // ---- per feature
  const routeSet = new Set(routes);
  const testMatch = (prefix: string) => tests.results.filter(t => t.name.startsWith(prefix + ':') || t.name.startsWith(prefix + ' ') || t.name.startsWith(prefix + '.'));
  const feats = reg.features.map(f => {
    const ev = f.evidence || {};
    const st: Record<string, { done: boolean; detail: string[]; missing: string[] }> = {};
    const chk = (key: string, items: string[] | undefined, ok: (x: string) => boolean) => {
      if (!items || !items.length) { st[key] = { done: false, detail: [], missing: [] }; return; }
      const missing = items.filter(x => !ok(x));
      st[key] = { done: missing.length === 0, detail: items, missing };
    };
    st.spec = existsSync(join(ROOT, 'docs/specs', f.id + '.md')) ? { done: true, detail: [`docs/specs/${f.id}.md`], missing: [] } : { done: false, detail: [], missing: [] };
    chk('db', ev.db, t => tables.has(t));
    chk('api', ev.api, r => routeSet.has(r));
    chk('screen', ev.screen, s => existsSync(join(ROOT, 'web/src/screens', s + '.tsx')) || existsSync(join(ROOT, 'web/src/shell', s + '.tsx')));
    if (ev.tests?.length) {
      const found = ev.tests.flatMap(testMatch);
      const missing = ev.tests.filter(p => !testMatch(p).length).concat(found.filter(t => !t.ok).map(t => 'failing: ' + t.name));
      st.tests = { done: found.length > 0 && missing.length === 0, detail: found.map(t => (t.ok ? 'pass: ' : 'FAIL: ') + t.name), missing };
    } else st.tests = { done: false, detail: [], missing: [] };
    st.review = reviews[f.id] ? { done: true, detail: [`${reviews[f.id].by}, ${reviews[f.id].date}`], missing: [] } : { done: false, detail: [], missing: [] };
    const pct = reg.steps.reduce((s, x) => s + (st[x.key].done ? x.weight : 0), 0);
    const started = Object.values(st).some(s => s.done || s.detail.length);
    const status = pct === 100 ? 'done' : started ? 'in_progress' : 'not_started';
    return { ...f, steps: st, pct, status };
  });

  // ---- foundation checklist (Stage 0)
  const passCount = tests.results.filter(t => t.ok).length;
  const c = dbInfo.counts || {};
  const has = (p: string) => existsSync(join(ROOT, p));
  const CSS = 'web/src/styles';
  const extraCss = has(CSS) ? readdirSync(join(ROOT, CSS)).filter(f => f.endsWith('.css') && f !== 'theme.css') : [];
  const hardCoded = extraCss.filter(f => /#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d/.test(readFileSync(join(ROOT, CSS, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')));
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const react = !!(pkg.devDependencies?.react || pkg.dependencies?.react) && has('web/src/main.tsx');
  const foundation = [
    ['Project scaffold (TypeScript, Node 22)', has('package.json') && has('tsconfig.json'), 'package.json, tsconfig.json'],
    ['PostgreSQL database reachable', !!dbInfo.ok, dbInfo.ok ? `PostgreSQL ${dbInfo.version}, ${dbInfo.size}` : (dbInfo.error || 'not connected')],
    ['All migrations applied', dbInfo.ok && dbInfo.migrations.length === migFiles.length, `${dbInfo.migrations?.length ?? 0} of ${migFiles.length} applied`],
    ['GST states, units and rates loaded', c.states >= 38 && c.units >= 45 && c.gst_rates >= 10, `${c.states ?? 0} states, ${c.units ?? 0} units, ${c.gst_rates ?? 0} rates`],
    ['Indian chart of accounts template', c.groups === 28, `${c.groups ?? 0} of 28 groups`],
    ['Voucher types template', c.vtypes >= 10, `${c.vtypes ?? 0} voucher types`],
    ['Company settings defaults', c.settings >= 20, `${c.settings ?? 0} settings`],
    ['User roles', c.roles >= 8, `${c.roles ?? 0} roles`],
    ['Demo company created', c.companies >= 1, `${c.companies ?? 0} companies, ${c.ledgers ?? 0} ledgers`],
    ['Database guard tests pass', tests.results.length > 0 && passCount === tests.results.length, `${passCount} of ${tests.results.length} pass`],
    ['Global theme: one file for fonts, colours, sizes', has(CSS + '/theme.css') && hardCoded.length === 0, hardCoded.length ? 'colours typed in: ' + hardCoded.join(', ') : 'theme.css; ' + extraCss.join(', ') + ' use tokens only'],
    ['Screens in React + Vite', react, react ? 'React ' + (pkg.devDependencies?.react || pkg.dependencies?.react) + ', web/src/main.tsx' : 'not yet'],
    ['App shell (top menu + left sidebar)', has('web/src/shell/Shell.tsx'), 'web/src/shell/Shell.tsx'],
    ['Progress screen', has('web/src/screens/progress.tsx'), 'web/src/screens/progress.tsx'],
    ['Code on GitHub (Numera repo, app/ folder)', has('.git') || has('../.git'), has('.git') || has('../.git') ? 'git repository' : 'not yet in git'],
    ['Sign-in and sessions', routeSet.has('POST /api/auth/login'), routeSet.has('POST /api/auth/login') ? 'login route' : 'next step'],
    ['Runs locally on a Mac (one-command setup)', has('scripts/setup-mac.sh'), 'scripts/setup-mac.sh'],
    ['Online hosting (Render, later)', !!process.env.DEPLOY_URL, process.env.DEPLOY_URL || 'later; needs your approval (paid)'],
  ].map(([label, done, detail]) => ({ label, done: !!done, detail }));

  // ---- stages
  const stageOut = stages.map((s: any) => {
    if (s.foundation) {
      const done = foundation.filter(f => f.done).length;
      return { ...s, pct: Math.round(done / foundation.length * 100), done, total: foundation.length };
    }
    const fs = feats.filter(f => f.phase === s.phase && (!s.modules || s.modules.includes(f.module)));
    const pct = fs.length ? Math.round(fs.reduce((a, f) => a + f.pct, 0) / fs.length) : 0;
    return { ...s, pct, done: fs.filter(f => f.status === 'done').length, started: fs.filter(f => f.status === 'in_progress').length, total: fs.length };
  });

  // ---- code size
  const count = (dir: string, ext: RegExp): { files: number; lines: number } => {
    const p = join(ROOT, dir); if (!existsSync(p)) return { files: 0, lines: 0 };
    let files = 0, lines = 0;
    for (const f of readdirSync(p, { recursive: true }) as string[]) {
      const fp = join(p, f);
      if (ext.test(f) && statSync(fp).isFile() && !fp.includes('node_modules') && !fp.includes('/out/') && !fp.includes('/dist/')) { files++; lines += readFileSync(fp, 'utf8').split('\n').length; }
    }
    return { files, lines };
  };
  const code = { database: count('db', /\.sql$/), server: count('server', /\.ts$/), screens: count('web/src', /\.(tsx?|css)$/), tests: count('tests', /\.ts$/) };

  const all = feats.length;
  const by = (p: number) => feats.filter(f => f.phase === p);
  const avg = (a: typeof feats) => a.length ? Math.round(a.reduce((s, f) => s + f.pct, 0) / a.length * 10) / 10 : 0;
  return {
    generatedAt: new Date().toISOString(), source: reg.source, steps: reg.steps,
    summary: {
      features: all, done: feats.filter(f => f.status === 'done').length, inProgress: feats.filter(f => f.status === 'in_progress').length,
      phase1Pct: avg(by(1)), phase2Pct: avg(by(2)), phase3Pct: avg(by(3)), phase4Pct: avg(by(4)), overallPct: avg(feats),
      foundationPct: stageOut[0].pct,
    },
    now, stages: stageOut, foundation, design, features: feats, db: dbInfo, tests, code, routes, log: [...log].reverse(),
  };
}
