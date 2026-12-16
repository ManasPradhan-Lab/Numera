// npm run docs   writes Numera's documentation set, the same set Medora keeps:
//   docs/FUNCTIONAL.md     what each module does, one numbered feature tree (from docs/specs/<ID>.md + live status)
//   docs/TECHNICAL.md      how it is built: architecture (docs/parts/architecture.md) + tables, API, screens, tests per module
//   docs/USER-STORIES.md   one story per feature with how we know it is done, same numbers as FUNCTIONAL
//   docs/ER.md             every table from the live database, by area, with Mermaid diagrams and columns
//   docs/CONFIGURATION.md  links, the machine, databases, environment settings, app settings, credentials, commands
//   docs/RELEASES.md       what was merged on main, newest first (from git)
//   docs/site/numera-docs.html  one page with a tab per document (open it in a browser)
// Needs a migrated database (DATABASE_URL) and, for test status, progress/out/tests.json from `npm test`.
// Rerun after every feature or migration; never edit the generated files by hand (edit docs/parts/*.md or a spec).
// Optional: DOCS_OUT=/some/folder writes a second copy of all seven files there.
import 'dotenv/config';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';
import pg from 'pg';
import { buildApp } from '../server/src/app.ts';
import { ROOT } from '../server/src/progress.ts';
import { MODULES as MENU } from '../web/src/lib/menu.ts';
import { MODULE_DEFS } from '../shared/modules.ts';
import { APPS } from '../shared/apps.ts';

let docPrefix = '';
const rd = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const today = new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-');
const lc1 = (s: string) => s ? s[0].toLowerCase() + s.slice(1) : s;
const esc = (s: string) => s.replace(/\|/g, '\\|');

// ---------------------------------------------------------------- live progress (same rules as the progress page)
const { app } = buildApp();
await app.ready();
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const tok = randomBytes(32).toString('base64url');
const sid = (await pool.query(`insert into app_session (token_hash, user_id, company_id, expires_at)
  select $1, uc.user_id, uc.company_id, now() + interval '5 minutes' from user_company uc join role r on r.id = uc.role_id
  where r.code = 'owner' order by uc.company_id limit 1 returning id`, [createHash('sha256').update(tok).digest('hex')])).rows[0]?.id;
const P = JSON.parse((await app.inject({ method: 'GET', url: '/api/progress', headers: { cookie: 'nm_sid=' + tok } })).body);
if (sid) await pool.query('update app_session set revoked_at = now() where id = $1', [sid]);
if (!P?.features) throw new Error('No progress data: is the database running and migrated?');
await app.close();

type Feat = { id: string; module: string; name: string; desc: string; phase: number; evidence: Record<string, string[]>;
  steps: Record<string, { done: boolean; missing: string[]; detail: string[] }>; pct: number; status: string };
const feats: Feat[] = P.features;
const reviewW = (P.steps.find((x: any) => x.key === 'review') || { weight: 10 }).weight;
const statusWord = (f: Feat) => f.status === 'done' ? 'Done' : f.pct === 100 - reviewW && !f.steps.review?.done ? 'Built'
  : f.status === 'in_progress' ? `In progress (${f.pct}%)` : 'Not started';
const missingNote = (f: Feat) => P.steps.filter((s: any) => s.key !== 'review' && !f.steps[s.key]?.done).map((s: any) => s.label.toLowerCase()).join(', ');
const builtCount = (fs: Feat[]) => fs.filter(f => /^(Built|Done)/.test(statusWord(f))).length;

// ---------------------------------------------------------------- menu: screen file -> where it is
type Where = { top: string; group: string; code: string; title: string };
const byScreen: Record<string, Where[]> = {};
for (const m of MENU) for (const g of m.groups) for (const it of g.items) if (it.screen) (byScreen[it.screen] ||= []).push({ top: m.name, group: g.name, code: it.code, title: it.title });
const whereOf = (f: Feat) => (f.evidence.screen || []).flatMap(s => byScreen[s] || []);
const topOrder = MENU.map(m => m.name);
const ACROSS = ['Platform services', 'Editions', 'AI and smart features'];
const moduleNames = [...new Set(feats.map(f => f.module))];
const topOfModule: Record<string, string> = {};
const HOME: Record<string, string> = { Purchase: 'Purchase', Timesheets: 'Helpdesk' };   // modules whose screens sit in several menus
for (const mod of moduleNames) {
  if (ACROSS.includes(mod)) { topOfModule[mod] = 'Across the app'; continue; }
  if (HOME[mod]) { topOfModule[mod] = HOME[mod]; continue; }
  const votes: Record<string, number> = {};
  for (const f of feats.filter(x => x.module === mod)) for (const w of whereOf(f)) votes[w.top] = (votes[w.top] || 0) + 1;
  topOfModule[mod] = Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Across the app';
}
const chapters = [...topOrder.filter(t => moduleNames.some(m => topOfModule[m] === t)), 'Across the app'].map((top, i) => ({
  n: i + 1, top, modules: moduleNames.filter(m => topOfModule[m] === top) }));
const num: Record<string, string> = {};            // feature id -> "3.2.1"
const modNum: Record<string, string> = {};         // module -> "3.2"
for (const c of chapters) c.modules.forEach((m, j) => { modNum[m] = `${c.n}.${j + 1}`;
  feats.filter(f => f.module === m).forEach((f, k) => { num[f.id] = `${c.n}.${j + 1}.${k + 1}`; }); });
const fa = (id: string) => 'f-' + id.toLowerCase();
const MODULE_DOC: Record<string, string> = { 'Appointments': 'appointments.md', 'Staff planning': 'appointments.md', 'Customer portal': 'customer-portal.md',
  'eCommerce sync': 'ecommerce.md', 'ESG and BRSR': 'esg.md', 'Fleet management': 'fleet.md', 'Labour law compliance': 'labour.md',
  'Licences and renewals': 'licences.md', 'Marketing': 'marketing.md', 'Product lifecycle': 'plm.md', 'Equipment rental': 'rental.md',
  'Subscriptions': 'subscriptions.md', 'Government tenders': 'tenders.md', 'Vendor management': 'vendor-management.md', 'WhatsApp': 'whatsapp.md',
  'Platform services': 'modules.md', 'Editions': 'apps.md' };
const ROLE: Record<string, string> = { Accounting: 'accountant', Compliance: 'compliance officer', Finance: 'finance manager', Sales: 'sales manager',
  Tenders: 'tender executive', Purchase: 'purchase manager', Vendors: 'purchase manager', Helpdesk: 'support agent', Marketing: 'marketing manager',
  WhatsApp: 'owner', Rental: 'rental manager', eCommerce: 'e-commerce executive', Inventory: 'store keeper', Fleet: 'fleet manager',
  ESG: 'ESG officer', Production: 'production manager', HRMS: 'HR manager', Reports: 'owner', Settings: 'administrator', 'Across the app': 'owner' };
const MOD_ROLE: Record<string, string> = { 'TDS/TCS': 'accountant', 'GST compliance': 'accountant', 'Payroll and HR': 'HR manager', 'Customer portal': 'customer',
  'Vendor portal': 'supplier', 'Front desk': 'front desk guard', 'Internal audit': 'internal auditor', 'Company secretarial': 'company secretary', 'Editions': 'user' };

// ---------------------------------------------------------------- specs
type Spec = { title: string; purpose: string; body: string; bullets: string[]; caPoints: string[] };
function spec(id: string): Spec | null {
  const p = join(ROOT, 'docs/specs', id + '.md');
  if (!existsSync(p)) return null;
  const lines = readFileSync(p, 'utf8').replace(/\r/g, '').split('\n');
  const title = (lines[0] || '').replace(/^#\s*/, '');
  const rest = lines.slice(1).filter(l => !/^_Written from/.test(l));
  const sections: Record<string, string[]> = {}; let cur = '';
  for (const l of rest) { const h = /^##\s+(.*)/.exec(l); if (h) { cur = h[1].trim(); sections[cur] = []; } else (sections[cur] ||= []).push(l); }
  const pre = (sections[''] || []).join('\n').trim();
  const bulletsOf = (k: string) => (sections[k] || []).filter(l => /^\s*[-*]\s+/.test(l) && !/^\s{2,}/.test(l)).map(l => l.replace(/^\s*[-*]\s+/, '').trim());
  const mainKey = Object.keys(sections).find(k => /^(What it does|Rules)/.test(k)) || Object.keys(sections).find(k => k && !/Not yet|Not covered|CA panel|Tests|Files|sold on its own/.test(k)) || '';
  const purpose = (sections['Purpose'] || []).join(' ').trim() || pre.split('\n\n')[0]?.replace(/\n/g, ' ') || '';
  const body = rest.join('\n').replace(/^## /gm, '#### ').replace(/^### /gm, '##### ').trim();
  return { title, purpose, body, bullets: bulletsOf(mainKey), caPoints: bulletsOf(Object.keys(sections).find(k => /CA panel/.test(k)) || '_') };
}
const specs: Record<string, Spec | null> = Object.fromEntries(feats.map(f => [f.id, spec(f.id)]));

// ---------------------------------------------------------------- database facts
const q = async (sql: string, a: any[] = []) => (await pool.query(sql, a)).rows;
const cols = await q(`select c.table_name t, c.column_name c, c.udt_name ty, c.is_nullable = 'NO' nn, c.column_default d, c.ordinal_position o
  from information_schema.columns c join information_schema.tables t on t.table_name = c.table_name and t.table_schema = c.table_schema
  where c.table_schema = 'public' and t.table_type = 'BASE TABLE' order by c.table_name, c.ordinal_position`);
const pks = await q(`select tc.table_name t, kcu.column_name c from information_schema.table_constraints tc
  join information_schema.key_column_usage kcu on kcu.constraint_name = tc.constraint_name and kcu.table_schema = tc.table_schema
  where tc.constraint_type = 'PRIMARY KEY' and tc.table_schema = 'public'`);
const fks = await q(`select cl.relname t, a.attname c, fr.relname rt, fa.attname rc
  from pg_constraint co join pg_class cl on cl.oid = co.conrelid join pg_namespace n on n.oid = cl.relnamespace
  join pg_class fr on fr.oid = co.confrelid
  join lateral unnest(co.conkey) with ordinality k(attnum, i) on true join pg_attribute a on a.attrelid = co.conrelid and a.attnum = k.attnum
  join lateral unnest(co.confkey) with ordinality fk(attnum, i) on fk.i = k.i join pg_attribute fa on fa.attrelid = co.confrelid and fa.attnum = fk.attnum
  where co.contype = 'f' and n.nspname = 'public'`);
const dbv = (await q(`select current_setting('server_version') v, pg_size_pretty(pg_database_size(current_database())) size,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prokind = 'f') fns,
  (select count(*) from pg_trigger where not tgisinternal) trg, (select count(*) from schema_migrations) migs`))[0];
const settings = await q(`select key, section, label, help, value from setting_default order by section, key`);
await pool.end();

const tables = [...new Set(cols.map(r => r.t as string))].sort();
const colsOf: Record<string, any[]> = {}; for (const r of cols) (colsOf[r.t] ||= []).push(r);
const pkOf: Record<string, Set<string>> = {}; for (const r of pks) (pkOf[r.t] ||= new Set()).add(r.c);
const fkOf: Record<string, { c: string; rt: string; rc: string }[]> = {}; for (const r of fks) (fkOf[r.t] ||= []).push(r);
const migFiles = readdirSync(join(ROOT, 'db/migrations')).filter(f => f.endsWith('.sql')).sort();
const madeIn: Record<string, string> = {};
for (const f of migFiles) for (const m of rd('db/migrations/' + f).matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?([a-z_0-9]+)"?/gi)) madeIn[m[1].toLowerCase()] ||= f;

// table -> area (feature module); prefix tables fall into the module that owns most of that prefix
const areaOf: Record<string, string> = {};
const CORE = new Set(['tenant', 'company', 'app_user', 'role', 'user_company', 'app_session', 'audit_log', 'schema_migrations', 'setting_default',
  'company_setting', 'branch', 'fiscal_year', 'state', 'uqc', 'currency', 'gst_rate', 'ledger', 'account_group', 'voucher', 'voucher_line', 'item', 'godown']);
const claims: Record<string, Set<string>> = {};
for (const f of feats) for (const t of f.evidence.db || []) (claims[t] ||= new Set()).add(f.module);
for (const t of tables) if (CORE.has(t) || (claims[t]?.size ?? 0) >= 3) areaOf[t] = 'Core and shared';
for (const f of feats) for (const t of f.evidence.db || []) if (!areaOf[t]) areaOf[t] = f.module;
const prefixVotes: Record<string, Record<string, number>> = {};
for (const [t, m] of Object.entries(areaOf)) { if (m === 'Core and shared') continue; const p = t.split('_')[0]; ((prefixVotes[p] ||= {})[m] = (prefixVotes[p][m] || 0) + 1); }
for (const t of tables) if (!areaOf[t]) {
  const v = prefixVotes[t.split('_')[0]]; const best = v && Object.entries(v).sort((a, b) => b[1] - a[1])[0];
  areaOf[t] = best && best[1] >= 2 ? best[0] : 'Core and shared';
}

// ---------------------------------------------------------------- git releases
let gitLog: { h: string; d: string; s: string; b: string; merge: boolean }[] = [];
try {
  const out = execFileSync('git', ['log', '--first-parent', '--format=%h%x1f%ad%x1f%s%x1f%b%x1f%P%x1e', '--date=short'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
  gitLog = out.split('\x1e').map(x => x.trim()).filter(Boolean).map(x => { const [h, d, s, b, p] = x.split('\x1f'); return { h, d, s, b: (b || '').trim(), merge: (p || '').trim().includes(' ') }; });
} catch { /* no git */ }
const head = gitLog[0] ? `${gitLog[0].h} (${gitLog[0].d})` : 'unknown';

// ================================================================= FUNCTIONAL
const all = feats.length, built = builtCount(feats);
const legend = `Status: **Done** = built and signed off by a CA · **Built** = spec, tables, API, screen and passing tests all proven by the app, waiting for CA review · **In progress (n%)** = some steps proven (what is missing is named) · **Not started**. Status is worked out from the code each time these documents are made, never typed by hand (the same rules as the Build Progress screen BP01).`;
const F: string[] = [];
F.push(`# Numera — Functional specification`, '',
  `What each module does, for whom, and the rules it follows, arranged as one numbered feature tree. The same numbers are used in the technical design and the user stories. Each feature's text is its spec (\`docs/specs/<ID>.md\`), written from the rules as built and tested.`, '',
  `${legend}`, '',
  `Last made: ${today}, from \`main\` at ${head}. **${built} of ${all} features built** (${P.summary?.overallPct ?? P.overallPct ?? ''}${P.summary?.overallPct != null || P.overallPct != null ? '% overall' : ''}). Release notes: \`docs/RELEASES.md\`.`, '',
  `## Feature tree`, '', `- [0 The product](#f-0)`);
for (const c of chapters) {
  const cf = feats.filter(f => c.modules.includes(f.module));
  F.push(`- [${c.n} ${c.top}](#f-${c.n}) — ${builtCount(cf)} of ${cf.length} built`);
  for (const m of c.modules) {
    const mf = feats.filter(f => f.module === m);
    F.push(`  - [${modNum[m]} ${m}](#f-${modNum[m].replace(/\./g, '-')}) — ${builtCount(mf)} of ${mf.length} built`);
    F.push('    - ' + mf.map(f => `[${num[f.id]} ${f.name}](#${fa(f.id)})`).join(' · '));
  }
}
F.push(`- [${chapters.length + 1} Open questions for the CA panel](#f-ca)`, '');
F.push(`<a id="f-0"></a>`, '', `# 0 The product`, '', rd('docs/parts/product.md').trim(), '');
F.push(`## 0.1 The menus`, '', `| Top menu | Groups | Screens |`, `|---|---|---|`);
for (const m of MENU) if (m.groups.length) F.push(`| ${m.name} | ${m.groups.map(g => g.name).join(', ')} | ${m.groups.reduce((s, g) => s + g.items.length, 0)} |`);
F.push('', `## 0.2 Sellable modules`, '', `Each can be switched on or off for a company from the Console (Module Activation, CNS4). "Needs" are switched on with it.`, '',
  `| Module | Area | What it covers | Needs |`, `|---|---|---|---|`);
for (const d of MODULE_DEFS) F.push(`| ${d.name}${d.core ? ' (always on)' : ''} | ${d.area} | ${esc(d.about)} | ${(d.needs || []).map(k => MODULE_DEFS.find(x => x.key === k)?.name || k).join(', ')} |`);
F.push('', `## 0.3 Apps`, '', `| App | Kind | Who uses it | What it is for | Link |`, `|---|---|---|---|---|`);
for (const a of APPS) F.push(`| ${a.name} | ${a.kind} | ${esc(a.who)} | ${esc(a.what)} | \`/app/${a.key}/\` |`);
F.push('');
for (const c of chapters) {
  const cf = feats.filter(f => c.modules.includes(f.module));
  F.push(`<a id="f-${c.n}"></a>`, '', `# ${c.n} ${c.top} — ${builtCount(cf)} of ${cf.length} built`, '');
  const menu = MENU.find(m => m.name === c.top);
  if (menu) F.push(`Menu groups: ${menu.groups.map(g => `**${g.name}** (${g.items.map(i => i.code).join(', ')})`).join(' · ')}.`, '');
  for (const m of c.modules) {
    const mf = feats.filter(f => f.module === m);
    F.push(`<a id="f-${modNum[m].replace(/\./g, '-')}"></a>`, '', `## ${modNum[m]} ${m} — ${builtCount(mf)} of ${mf.length} built`, '');
    if (MODULE_DOC[m]) F.push(`Module notes: \`docs/${MODULE_DOC[m]}\`.`, '');
    for (const f of mf) {
      const s = specs[f.id], w = whereOf(f), st = statusWord(f);
      F.push(`<a id="${fa(f.id)}"></a>`, '', `### ${num[f.id]} ${f.id} ${f.name} — ${st}`, '', `_${f.desc.replace(/\.+$/, "")}._ Phase ${f.phase}.`, '');
      if (w.length) F.push(`**Where:** ${[...new Map(w.map(x => [x.code, x])).values()].slice(0, 8).map(x => `${x.top} › ${x.group} › \`${x.code}\` ${x.title}`).join(' · ')}`, '');
      if (!/^(Built|Done)/.test(st)) F.push(`**Still to prove:** ${missingNote(f) || 'CA review'}.`, '');
      F.push(s ? s.body : '_No written spec yet._', '');
    }
  }
}
F.push(`<a id="f-ca"></a>`, '', `# ${chapters.length + 1} Open questions for the CA panel`, '', `Points each spec asks the CA panel to confirm. Answer them in the spec; they become rules or settings.`, '');
for (const f of feats) { const s = specs[f.id]; if (s?.caPoints.length) { F.push(`**[${f.id} ${f.name}](#${fa(f.id)})**`, ''); for (const p of s.caPoints) F.push(`- ${p}`); F.push(''); } }

// ================================================================= USER STORIES
const U: string[] = [];
U.push(`# Numera — User stories`, '',
  `One story per feature, with how we will know it is done, filed under the same numbered feature tree as the functional specification. Story IDs are the feature IDs and never change. Acceptance points are the rules in each feature's spec.`, '',
  legend, '', `Last made: ${today}, from \`main\` at ${head}. ${built} of ${all} stories built.`, '', `## Story tree`, '');
for (const c of chapters) U.push(`- [${c.n} ${c.top}](#s-${c.n}): ` + c.modules.map(m => { const mf = feats.filter(f => f.module === m);
  return `${modNum[m]} ${m} US-${mf[0].id}${mf.length > 1 ? ' to ' + mf[mf.length - 1].id.split('-').pop() : ''}`; }).join(' · '));
U.push('');
for (const c of chapters) {
  U.push(`<a id="s-${c.n}"></a>`, '', `# ${c.n} ${c.top}`, '');
  for (const m of c.modules) {
    U.push(`## ${modNum[m]} ${m}`, '');
    const role = MOD_ROLE[m] || ROLE[c.top] || 'user';
    for (const f of feats.filter(x => x.module === m)) {
      const s = specs[f.id];
      U.push(`<a id="s-${f.id.toLowerCase()}"></a>`, '', `### US-${f.id} · ${f.name} — ${statusWord(f)}`, '');
      U.push(`As the ${role}, I want ${lc1(f.name)}: ${lc1(f.desc).replace(/\.+$/, '')}.`, '', 'Done when:', '');
      const acc = (s?.bullets || []).slice(0, 10);
      for (const b of acc) U.push(`- ${b}`);
      if (!acc.length) U.push(`- ${s?.purpose || 'Acceptance points to be written in the spec.'}`);
      U.push('');
    }
  }
}

// ================================================================= TECHNICAL
const T: string[] = [];
const testsJson = existsSync(join(ROOT, 'progress/out/tests.json')) ? JSON.parse(rd('progress/out/tests.json')) : { ranAt: null, results: [] };
const passN = testsJson.results.filter((t: any) => t.ok).length;
T.push(`# Numera — Technical design`, '',
  `How Numera is built, filed under the same numbered feature tree as the functional specification: the architecture first, then for each module the tables, API routes, screens and tests that prove each feature. The module tables are made from \`progress/features.json\` and checked against the live database, the registered routes and the last test run.`, '',
  `Last made: ${today}, from \`main\` at ${head}. Database: PostgreSQL ${dbv.v}, ${tables.length} tables, ${dbv.fns} functions, ${dbv.trg} triggers, ${dbv.migs} migrations applied. Tests: ${passN} of ${testsJson.results.length} pass (run ${testsJson.ranAt ? new Date(testsJson.ranAt).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata' }) : 'not yet'}).`, '',
  `## Design tree`, '', `- [0 Architecture](#t-0)`);
for (const c of chapters) T.push(`- [${c.n} ${c.top}](#t-${c.n}): ` + c.modules.map(m => `[${modNum[m]} ${m}](#t-${modNum[m].replace(/\./g, '-')})`).join(' · '));
T.push(`- [${chapters.length + 1} Apps and links](#t-apps)`, `- [${chapters.length + 2} Operations](#t-ops)`, '');
T.push(`<a id="t-0"></a>`, '', `# 0 Architecture`, '', rd('docs/parts/architecture.md').trim(), '');
const list = (a?: string[]) => (a || []).map(x => '`' + x + '`').join(', ') || '—';
for (const c of chapters) {
  T.push(`<a id="t-${c.n}"></a>`, '', `# ${c.n} ${c.top}`, '');
  for (const m of c.modules) {
    const mf = feats.filter(f => f.module === m);
    T.push(`<a id="t-${modNum[m].replace(/\./g, '-')}"></a>`, '', `## ${modNum[m]} ${m}`, '');
    const groups = new Set(mf.flatMap(f => whereOf(f).map(w => `${w.top}/${w.group}`)));
    const defs = MODULE_DEFS.filter(d => d.groups.some(g => groups.has(g)));
    if (defs.length) T.push(`Sellable module${defs.length > 1 ? 's' : ''}: ${defs.map(d => `**${d.name}** (\`${d.key}\`${d.api?.length ? '; API ' + d.api.map(a => '`' + a + '`').join(', ') : ''}${d.needs?.length ? '; needs ' + d.needs.join(', ') : ''})`).join(' · ')}.`, '');
    const tbls = [...new Set(mf.flatMap(f => f.evidence.db || []))];
    const migs = [...new Set(tbls.map(t => madeIn[t]).filter(Boolean))].sort();
    if (migs.length) T.push(`Migrations: ${migs.map(x => '`' + x + '`').join(', ')}.`, '');
    T.push(`| Feature | Tables | API routes | Screens | Tests | Status |`, `|---|---|---|---|---|---|`);
    for (const f of mf) T.push(`| [${f.id}](#${fa(f.id)}) ${esc(f.name)} | ${list(f.evidence.db)} | ${esc(list(f.evidence.api))} | ${(f.evidence.screen || []).map(s => '`web/src/screens/' + s + '.tsx`').join(', ') || '—'} | ${(f.evidence.tests || []).map(t => '`' + t + '`').join(', ') || '—'}${f.steps.tests?.detail?.length ? ` (${f.steps.tests.detail.filter((d: string) => d.startsWith('pass')).length} pass)` : ''} | ${statusWord(f)} |`);
    T.push('');
  }
}
T.push(`<a id="t-apps"></a>`, '', `# ${chapters.length + 1} Apps and links`, '', `From \`shared/apps.ts\`. Each app is served at \`/app/<key>/\` with its own manifest and icon (\`server/src/routes/apps.ts\`).`, '',
  `| Key | App | Kind | Opens | Demo sign-in |`, `|---|---|---|---|---|`);
for (const a of APPS) T.push(`| \`${a.key}\` | ${a.name} | ${a.kind} | ${a.tabs ? 'phone tabs: ' + a.tabs.join(', ') : a.module ? 'top menu: ' + a.module : a.start || '—'} | ${a.login} |`);
T.push('', `<a id="t-ops"></a>`, '', `# ${chapters.length + 2} Operations`, '', `## ${chapters.length + 2}.1 Migrations`, '',
  `${migFiles.length} files in \`db/migrations\`, applied once each in name order by \`npm run db:migrate\` (\`db/migrator.ts\`, recorded in \`schema_migrations\`), then the seeds in \`db/seed\` (safe to re-run). Never edit an applied file; add a new one in your range (0.9).`, '');
const ranges: [number, number, string][] = [[1, 149, 'Core'], [150, 199, 'Build'], [200, 249, 'Misc'], [250, 299, 'Phone'], [300, 349, 'Sales'], [350, 399, 'Screen numbers'], [400, 449, 'Six features'], [450, 499, 'Vendors'], [500, 549, 'Users and access'], [550, 599, 'Console (early)'], [600, 649, 'Marketing'], [650, 699, 'Fleet'], [700, 749, 'Rental'], [750, 799, 'Other'], [800, 849, 'Subscriptions'], [850, 899, 'Helpdesk and timesheets'], [900, 949, 'Console'], [950, 999, 'Other'], [1000, 1049, 'eCommerce'], [1050, 1099, 'ESG'], [1100, 1149, 'PLM'], [1150, 1199, 'Customer portal'], [1200, 1249, 'WhatsApp'], [1250, 1299, 'Tenders'], [1300, 1349, 'Licences'], [1350, 1399, 'Labour'], [1400, 1449, 'Appointments and staff planning'], [1450, 99999, 'Later']];
T.push(`| Range | For | Files |`, `|---|---|---|`);
for (const [a, b, name] of ranges) { const fs = migFiles.filter(f => { const n = parseInt(f, 10); return n >= a && n <= b; }); if (fs.length) T.push(`| ${a}–${b > 9999 ? '' : b} | ${name} | ${fs.map(f => '`' + f + '`').join(', ')} |`); }
const prefixes: Record<string, number> = {}; for (const t of testsJson.results) { const p = String(t.name).split(/[:. ]/)[0]; prefixes[p] = (prefixes[p] || 0) + 1; }
T.push('', `## ${chapters.length + 2}.2 Tests and checks`, '', `\`npm test\` runs \`tests/*.test.ts\` with \`node --test\` against the database in \`DATABASE_URL\` and saves \`progress/out/tests.json\`. Last run: ${passN} of ${testsJson.results.length} pass.`, '');
const failing = testsJson.results.filter((t: any) => !t.ok);
if (failing.length) T.push(`Failing in the last run: ${failing.map((t: any) => '`' + t.name + '`').join(', ')}.`, '');
T.push(`Other checks: \`npm run typecheck\` (server and screens), \`scripts/keys-check.mjs\`, \`menu-keys-check.mjs\` and \`enter-check.mjs\` (keyboard on every screen), \`npm run screens:number\` (screen numbers), the Build Progress screen BP01 (theme file only, evidence per feature).`, '',
  `Tests by prefix: ${Object.entries(prefixes).sort().map(([p, n]) => `\`${p}\` ${n}`).join(' · ')}.`, '',
  `## ${chapters.length + 2}.3 Progress and documents`, '', `\`progress/features.json\` lists every feature and its evidence; \`server/src/progress.ts\` checks it against the live database, routes, screens, tests, specs and \`progress/reviews.json\`. \`npm run progress:snapshot\` writes the one-file progress page, \`npm run features:xlsx\` the features Excel, \`npm run apps:xlsx\` the apps Excel and \`npm run docs\` these documents.`, '');

// ================================================================= ER
const E: string[] = [];
const areas = [...new Set(tables.map(t => areaOf[t]))].sort((a, b) => {
  const ia = a === 'Core and shared' ? -1 : (modNum[a] ? modNum[a].split('.').map(Number).reduce((s, x) => s * 100 + x, 0) : 99999);
  const ib = b === 'Core and shared' ? -1 : (modNum[b] ? modNum[b].split('.').map(Number).reduce((s, x) => s * 100 + x, 0) : 99999);
  return ia - ib;
});
const ea = (a: string) => 'er-' + a.toLowerCase().replace(/[^a-z0-9]+/g, '-');
E.push(`# Numera — ER diagram`, '', `Every table in the Numera database, grouped by area, with how they link. Generated from the live database by \`npm run docs\` — regenerate after every migration; never edit by hand.`, '',
  `Source: PostgreSQL ${dbv.v} (${dbv.migs} migrations). ${tables.length} tables, ${fks.length} links. Last made: ${today}.`, '',
  `Reading the diagrams (they show keys and links only; every column is in the table list under each diagram): \`PK\` primary key · \`FK\` link to another table · a line \`}o--||\` means "many … belong to one …". Business tables carry \`company_id\` (the company they belong to); account-wide tables carry \`tenant_id\`. Each area is the module whose features declare the table, or whose table prefix it shares.`, '', `## Areas`, '');
for (const a of areas) { const ts = tables.filter(t => areaOf[t] === a); E.push(`- [${modNum[a] ? modNum[a] + ' ' : ''}${a}](#${ea(a)}) (${ts.length}) — ${ts.map(t => '`' + t + '`').join(', ')}`); }
E.push('');
const mty = (t: string) => t.replace(/^_/, '').replace(/[^a-zA-Z0-9_]/g, '') + (t.startsWith('_') ? '_array' : '');
for (const a of areas) {
  const ts = tables.filter(t => areaOf[t] === a); const set = new Set(ts);
  E.push(`<a id="${ea(a)}"></a>`, '', `# ${modNum[a] ? modNum[a] + ' ' : ''}${a}`, '', '```mermaid', 'erDiagram');
  for (const t of ts) {
    E.push(`  ${t} {`);
    for (const c of colsOf[t]) { const key = pkOf[t]?.has(c.c) ? ' PK' : (fkOf[t] || []).some(f => f.c === c.c) ? ' FK' : ''; if (key) E.push(`    ${mty(c.ty)} ${c.c}${key}`); }
    E.push('  }');
  }
  const seen = new Set<string>();
  for (const t of ts) for (const f of fkOf[t] || []) if (set.has(f.rt)) { const k = `${t}>${f.rt}>${f.c}`; if (seen.has(k)) continue; seen.add(k); E.push(`  ${t} }o--|| ${f.rt} : "${f.c}"`); }
  E.push('```', '');
  const outside = [...new Set(ts.flatMap(t => (fkOf[t] || []).filter(f => !set.has(f.rt)).map(f => f.rt)))].sort();
  if (outside.length) E.push(`Links to tables in other areas: ${outside.map(t => '`' + t + '`').join(', ')}.`, '');
  for (const t of ts) {
    E.push(`## ${t}`, '', madeIn[t] ? `Made in \`${madeIn[t]}\`.` : '', '', `| Column | Type | Null | Key | Links to |`, `|---|---|---|---|---|`);
    for (const c of colsOf[t]) { const fk = (fkOf[t] || []).find(f => f.c === c.c); E.push(`| ${c.c} | ${c.ty.replace(/^_/, '') + (c.ty.startsWith('_') ? '[]' : '')} | ${c.nn ? 'no' : 'yes'} | ${pkOf[t]?.has(c.c) ? 'PK' : fk ? 'FK' : ''} | ${fk ? `\`${fk.rt}.${fk.rc}\`` : ''} |`); }
    E.push('');
  }
}

// ================================================================= CONFIGURATION
const ENV: Record<string, [string, string]> = {
  DATABASE_URL: ['The PostgreSQL database the server, migrations, tests and scripts use', 'postgresql://numera:numera_dev@localhost:5432/numera'],
  API_PORT: ['Port the server listens on (screens and API together)', '4310'],
  PORT: ['When set (hosts), the server listens on this port on 0.0.0.0 instead of API_PORT', '—'],
  HOST: ['Address to listen on', '127.0.0.1 (0.0.0.0 when PORT is set)'],
  SESSION_SECRET: ['Secret that signs links and keys (booking links, payment test hooks, signing keys, benchmark sharing); any long random string', 'numera-local (set your own)'],
  NODE_ENV: ['production = secure cookies, cached app pages, no test codes shown, db:reset refused', 'development'],
  DEMO_PASSWORD: ['Sets the password of demo@numera.local once, while it has none', '—'],
  OWNER_EMAIL: ['Adds your own owner sign-in with the demo company and roles (with OWNER_PASSWORD)', '—'],
  OWNER_NAME: ['Name for OWNER_EMAIL', 'Owner'],
  OWNER_PASSWORD: ['Password for OWNER_EMAIL (10+ characters, letters and numbers); used once', '—'],
  DEMO_USERS: ['off = do not add the demo sign-ins per app', 'on'],
  DEMO_USERS_PASSWORD: ['Password of the demo sign-ins per app (owner@, accounts@ ... @numera.ai)', 'public default (change it)'],
  CONSOLE_ADMINS: ['Comma-separated e-mails made Console staff by db:migrate (OWNER_EMAIL is added too)', '—'],
  ANTHROPIC_API_KEY: ['Key for AI features (Ask, reading paper books, notice replies, voice invoices)', '— (AI features say "not set up")'],
  ANTHROPIC_AUTH_TOKEN: ['Alternative to ANTHROPIC_API_KEY', '—'],
  LOCAL_AI_URL: ['Address of a free OpenAI-compatible AI server for Ask Numera (Ollama: http://localhost:11434/v1); companies can also set services on AIK1 AI Services', '— (Ask Numera searches only)'],
  LOCAL_AI_MODEL: ['Model on LOCAL_AI_URL that writes Ask Numera answers (e.g. qwen2.5:7b)', '—'],
  LOCAL_EMBED_MODEL: ['Model on LOCAL_AI_URL for Ask Numera search by meaning (e.g. nomic-embed-text)', '— (search by words only)'],
  LOCAL_AI_KEY: ['Key for LOCAL_AI_URL when it needs one', '—'],
  VOYAGE_API_KEY: ['Voyage AI key for Ask Numera search by meaning', '—'],
  VOYAGE_MODEL: ['Voyage embedding model', 'voyage-4-lite'],
  ASK_DEBUG: ['Print Ask Numera search and embedding errors to the server log', '—'],
  NUMERA_AI_MODEL: ['Claude model used by the AI features', 'claude-opus-5-5'],
  APP_URL: ['Address used in links that leave the app (WhatsApp, booking and helpdesk links)', 'the address of the request'],
  PUBLIC_URL: ['Address used in marketing mail links and booking links when APP_URL is not set', 'http://localhost:4310'],
  LOCAL_URL: ['Base for links in the apps Excel, the Pages recorder and the sample-books seeder', 'http://localhost:4310'],
  PUSH_CONTACT: ['Contact sent with web push messages', 'the Pages demo address'],
  NUMERA_MAIL_ALLOW_PRIVATE: ['1 = allow SMTP servers on private addresses (testing only)', 'off'],
  NUMERA_WEBHOOK_ALLOW_PRIVATE: ['1 = allow webhooks to private addresses (testing only)', 'off'],
  NUMERA_ROOT: ['Folder of the app (scripts and the desktop edition)', 'the app folder'],
  NUMERA_DATA: ['Desktop edition: where the local database and files are kept', 'the user data folder'],
  APPDATA: ['Windows user data folder (desktop edition)', 'system'],
  XDG_DATA_HOME: ['Linux user data folder (desktop edition)', 'system'],
  FEATURES_XLSX_OUT: ['npm run features:xlsx also writes the Excel here', '—'],
  APPS_XLSX_OUT: ['npm run apps:xlsx also writes the Excel here', '—'],
  PAGES_USER: ['Demo sign-in used while recording the GitHub Pages demo', '—'],
  PAGES_PASSWORD: ['Password for PAGES_USER', '—'],
  DOCS_OUT: ['npm run docs also writes the documents here', '—'],
};
const envUsed = new Set<string>(['DOCS_OUT']);
const walk = (d: string): string[] => readdirSync(join(ROOT, d), { withFileTypes: true }).flatMap(e => e.name === 'node_modules' ? [] : e.isDirectory() ? walk(join(d, e.name)) : /\.(ts|tsx|mjs|cjs|js)$/.test(e.name) ? [join(d, e.name)] : []);
for (const f of ['server', 'db', 'scripts', 'shared', 'desktop', 'pages'].flatMap(walk)) for (const m of rd(f).matchAll(/process\.env\.([A-Z_0-9]+)/g)) envUsed.add(m[1]);
const pkg = JSON.parse(rd('package.json'));
const CMD: Record<string, string> = { 'db:migrate': 'Apply new migrations and seeds; add the demo, owner and per-app sign-ins', 'db:reset': 'Drop everything and rebuild (development only)',
  dev: 'Server and screens with live reload', build: 'Build the screens', pages: 'Record the GitHub Pages demo (needs a running server with sample books)', start: 'Build the screens and start the server',
  test: 'Run all tests; results go to the progress screen', progress: 'Progress summary in the terminal', 'progress:snapshot': 'One-file HTML copy of the progress screen',
  'screens:number': 'Renumber screens, tabs and boxes (docs/screen-numbers.md/.csv)', typecheck: 'Type-check server and screens', desktop: 'Run the desktop edition server',
  'features:xlsx': 'Write Numera features.xlsx', 'apps:icons': 'Make the PNG icons of every app', 'apps:xlsx': 'Write Numera apps and links.xlsx', docs: 'Write these documents and the docs page' };
const C: string[] = [];
C.push(`# Numera — Configuration`, '', `Everything needed to find, run and configure Numera: links, the machine, databases, environment settings, application settings and where each secret lives. Made from the code by \`npm run docs\`; last made: ${today}, from \`main\` at ${head}.`, '',
  `# 1 Links`, '', `## 1.1 The apps (on the Mac)`, '', `| App | Link | Demo sign-in |`, `|---|---|---|`, `| Numera (everything) | http://localhost:4310 | demo@numera.local (password in \`.env\`) |`);
for (const a of APPS) C.push(`| ${a.name} | http://localhost:4310/app/${a.key}/ | ${a.login} |`);
C.push('', `Phone app: http://localhost:4310/#/m · Build progress: http://localhost:4310/#/progress (BP01) · Console: http://localhost:4310/#/console.`, '',
  `## 1.2 Documents and tracking`, '', `| What | Where |`, `|---|---|`,
  `| Code | https://github.com/ManasPradhan-Lab/Numera (public), real app in \`app/\` |`,
  `| Online demo (sample books, nothing saved) | https://manaspradhan-lab.github.io/Numera/ and /mobile/ |`,
  `| These documents | \`app/docs/*.md\`, the docs page \`app/docs/site/numera-docs.html\`; copy in \`Smart Accounting/Numera documentation/\` |`,
  `| Feature specs | \`app/docs/specs/<ID>.md\` (one per feature) |`,
  `| Module notes | \`app/docs/<module>.md\` |`,
  `| Screen numbers | \`app/docs/screen-numbers.md\`, \`.csv\` |`,
  `| Features Excel | \`Smart Accounting/Numera features.xlsx\` (\`npm run features:xlsx\`) |`,
  `| Apps and links Excel | \`Smart Accounting/Numera apps and links.xlsx\` (\`npm run apps:xlsx\`) |`,
  `| Benchmarks | \`Smart Accounting/Numera <module> benchmark.xlsx\` |`,
  `| Demo videos | \`Smart Accounting/Numera demo videos/\` |`, '',
  `# 2 The machine`, '', rd('docs/parts/machine.md').trim(), '',
  `# 3 Databases`, '', `| Database | What | Where |`, `|---|---|---|`,
  `| \`numera\` | The live books (demo company and real companies) | Homebrew PostgreSQL on the Mac, \`DATABASE_URL\` |`,
  `| Desktop edition | Each desktop install has its own embedded PostgreSQL | \`NUMERA_DATA\` |`, '',
  `Now: PostgreSQL ${dbv.v}, ${dbv.size}, ${tables.length} tables, ${dbv.fns} functions, ${dbv.trg} triggers, ${dbv.migs} migrations applied. Tables and links: \`docs/ER.md\`. Seeds: ${readdirSync(join(ROOT, 'db/seed')).filter(f => f.endsWith('.sql')).map(f => '`' + f + '`').join(', ')}. Backups: Settings › Backup (\`scripts/backup-db.sh\`).`, '',
  `# 4 Environment settings`, '', `Set in \`app/.env\` on the Mac (template \`.env.example\`). Read by the code:`, '', `| Setting | What it does | Default |`, `|---|---|---|`);
for (const k of [...envUsed].sort()) C.push(`| \`${k}\` | ${ENV[k]?.[0] || '—'} | ${ENV[k]?.[1] || '—'} |`);
C.push('', `# 5 Application settings`, '', `Defaults in \`setting_default\` (seeded); each company changes them in Settings. ${settings.length} settings:`, '');
let sec = '';
for (const s of settings) { if (s.section !== sec) { sec = s.section; C.push('', `## ${sec}`, '', `| Key | Setting | Default | Help |`, `|---|---|---|---|`); }
  C.push(`| \`${s.key}\` | ${esc(s.label)} | \`${esc(JSON.stringify(s.value))}\` | ${esc(s.help || '')} |`); }
C.push('', `# 6 Where credentials live`, '', rd('docs/parts/credentials.md').trim(), '', `# 7 Commands`, '', `Run in \`app/\`:`, '', `| Command | What it does |`, `|---|---|`);
for (const k of Object.keys(pkg.scripts)) C.push(`| \`npm run ${k}\` | ${CMD[k] || '`' + esc(pkg.scripts[k]) + '`'} |`);
C.push('', `Scripts: \`scripts/setup-mac.sh\` (first-time setup), \`scripts/start-mac.sh\` (restart on the Mac), \`scripts/backup-db.sh\` (database backup), \`node pages/seed-demo.mjs\` (sample books for the Pages demo).`, '');

// ================================================================= RELEASES
const R: string[] = [];
R.push(`# Numera — Releases`, '', `What reached \`main\`, newest first, from the git history (merged pull requests and direct commits). Every change on \`main\` reaches the Mac at the next double-click of \`Start Numera.command\`. Last made: ${today}.`, '');
let day = '';
for (const g of gitLog) {
  if (g.d !== day) { day = g.d; R.push('', `## ${new Date(g.d + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-')}`, ''); }
  const pr = /#(\d+)/.exec(g.s)?.[1] || /PR (\d+)/.exec(g.s)?.[1];
  const title = g.merge ? (/^Merge pull request/.test(g.s) ? (g.b.split('\n')[0] || g.s) : g.s.replace(/^Merge (PR \d+|branch '[^']*'):?\s*/, '')) : g.s;
  R.push(`- ${pr ? `**PR ${pr}** · ` : ''}${title.replace(/\s*\(#\d+\)$/, '')} (\`${g.h}\`)`);
}
R.push('');

// ================================================================= write
const DOCS = { functional: ['FUNCTIONAL.md', 'Functional', F], technical: ['TECHNICAL.md', 'Technical', T], stories: ['USER-STORIES.md', 'User stories', U],
  er: ['ER.md', 'ER diagram', E], config: ['CONFIGURATION.md', 'Configuration', C], releases: ['RELEASES.md', 'Releases', R] } as const;
const outs = [join(ROOT, 'docs'), ...(process.env.DOCS_OUT ? [process.env.DOCS_OUT] : [])];
const html = page();
for (const o of outs) {
  mkdirSync(o === outs[0] ? join(o, 'site') : o, { recursive: true });
  for (const [, [file, , lines]] of Object.entries(DOCS)) writeFileSync(join(o, file), lines.join('\n').replace(/\n{3,}/g, '\n\n') + '\n');
  writeFileSync(join(o, o === outs[0] ? 'site/numera-docs.html' : 'Numera docs.html'), html);
}
console.log(`docs: ${Object.values(DOCS).map(([f, , l]) => `${f} ${l.length} lines`).join(', ')}; ${built}/${all} built; ${tables.length} tables -> ${outs.join(', ')}`);
process.exit(0);

// ================================================================= the docs page (markdown to HTML, one tab per document)
function inline(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/`([^`]+)`/g, (_, c) => `<code>${c}</code>`)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])_([^_]+)_(?=[\s.,;:)]|$)/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, h) => `<a href="${h.startsWith('#') ? '#' + docPrefix + h.slice(1) : h}">${t}</a>`)
    .replace(/(^|[\s(])(https?:\/\/[^\s)<|]+)/g, '$1<a href="$2">$2</a>');
}

function md(src: string, key: string) {
  docPrefix = key + '-';
  const lines = src.split('\n'); const out: string[] = []; const toc: { lvl: number; id: string; text: string }[] = [];
  let i = 0, pend = '', hn = 0;
  const para: string[] = [];
  const flush = () => { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para.length = 0; } };
  while (i < lines.length) {
    const l = lines[i];
    const a = /^<a id="([^"]+)"><\/a>$/.exec(l.trim());
    if (a) { flush(); pend = key + '-' + a[1]; i++; continue; }
    if (/^```mermaid/.test(l)) { flush(); const b: string[] = []; i++; while (i < lines.length && !/^```/.test(lines[i])) b.push(lines[i++]); i++;
      out.push(`<div class="diagram"><pre class="mermaid">${b.join('\n').replace(/</g, '&lt;')}</pre></div>`); continue; }
    if (/^```/.test(l)) { flush(); const b: string[] = []; i++; while (i < lines.length && !/^```/.test(lines[i])) b.push(lines[i++]); i++;
      out.push(`<pre><code>${b.join('\n').replace(/&/g, '&amp;').replace(/</g, '&lt;')}</code></pre>`); continue; }
    const h = /^(#{1,5})\s+(.*)/.exec(l);
    if (h) { flush(); const lvl = h[1].length; const id = pend || `${key}-h${hn++}`; pend = '';
      const tag = Math.min(lvl + 1, 6); out.push(`<h${tag} id="${id}">${inline(h[2])}</h${tag}>`);
      if (lvl <= 2) toc.push({ lvl, id, text: h[2].replace(/\*\*/g, '').replace(/`/g, '') }); i++; continue; }
    if (/^\|/.test(l) && /^\|[\s:|-]+\|$/.test(lines[i + 1] || '')) { flush();
      const cells = (r: string) => r.replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => inline(c.trim().replace(/\\\|/g, '|')));
      const hd = cells(l); i += 2; const rows: string[] = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push('<tr>' + cells(lines[i++]).map(c => `<td>${c}</td>`).join('') + '</tr>');
      out.push(`<div class="table"><table><thead><tr>${hd.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`); continue; }
    if (/^\s*[-*]\s+/.test(l) || /^\s*\d+\.\s+/.test(l)) { flush();
      const items: { d: number; t: string; ol: boolean }[] = [];
      while (i < lines.length && (/^\s*[-*]\s+/.test(lines[i]) || /^\s*\d+\.\s+/.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
        const m = /^(\s*)([-*]|\d+\.)\s+(.*)/.exec(lines[i]);
        if (m) items.push({ d: Math.floor(m[1].length / 2), t: m[3], ol: /\d/.test(m[2]) }); else items[items.length - 1].t += ' ' + lines[i].trim();
        i++; }
      let html = ''; const stack: string[] = []; const has: boolean[] = [];
      for (const it of items) {
        const d = Math.min(it.d, stack.length);            // never skip a level
        while (stack.length - 1 < d) { const t = it.ol ? 'ol' : 'ul'; html += `<${t}>`; stack.push(t); has.push(false); }
        while (stack.length - 1 > d) { html += `</li></${stack.pop()}>`; has.pop(); }
        if (has[d]) html += '</li>';
        html += `<li>${inline(it.t)}`; has[d] = true;
      }
      while (stack.length) { html += `</li></${stack.pop()}>`; has.pop(); }
      out.push(html); continue; }
    if (/^>\s?/.test(l)) { flush(); const b: string[] = []; while (i < lines.length && /^>\s?/.test(lines[i])) b.push(lines[i++].replace(/^>\s?/, '')); out.push(`<blockquote>${inline(b.join(' '))}</blockquote>`); continue; }
    if (!l.trim()) { flush(); i++; continue; }
    para.push(l.trim()); i++;
  }
  flush();
  // contents: # level open groups, ## inside
  let nav = '<ul>', open = false;
  for (const t of toc) { if (t.lvl === 1) { if (open) nav += '</ul></details></li>'; nav += `<li><details><summary><a href="#${t.id}">${inline(t.text)}</a></summary><ul>`; open = true; }
    else nav += (open ? '' : '') + `<li><a href="#${t.id}">${inline(t.text)}</a></li>`; }
  if (open) nav += '</ul></details></li>';
  nav += '</ul>';
  return { body: out.join('\n'), nav };
}
function page() {
  const tabs = Object.entries(DOCS).map(([k, [, label]]) => `<a class="tab" href="#${k}" data-tab="${k}">${label}</a>`).join('\n');
  const secs = Object.entries(DOCS).map(([k, [, label, lines]]) => { const r = md(lines.join('\n'), k);
    return `<section id="${k}" class="doc" hidden><nav class="toc" aria-label="${label} contents"><input class="find" type="search" placeholder="Find in contents" aria-label="Find in ${label} contents">${r.nav}</nav><article>${r.body}</article></section>`; }).join('\n');
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Numera Docs</title>
<meta name="claude:search" content="Documentation for Numera, accounting and compliance software for Indian businesses: functional specification, technical design, user stories, ER diagram, configuration and release notes on one page with a tab for each. A contents panel on the left lists every module and feature, with a finder. Like a product spec site or developer handbook.">
<style>
:root{--ground:#f5f6f8;--paper:#fff;--ink:#0b1220;--soft:#5b6474;--rule:#e3e6eb;--blue:#1f63e0;--navy:#1f2a44;--code:#eef1f5;--wash:#eaf1fd}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--ground:#0d1117;--paper:#151b24;--ink:#e8ecf2;--soft:#9aa4b2;--rule:#263040;--blue:#6ea0ff;--navy:#a9bde6;--code:#1d2532;--wash:#17233a;color-scheme:dark}}
:root[data-theme=dark]{--ground:#0d1117;--paper:#151b24;--ink:#e8ecf2;--soft:#9aa4b2;--rule:#263040;--blue:#6ea0ff;--navy:#a9bde6;--code:#1d2532;--wash:#17233a;color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:var(--ground);color:var(--ink);font:15px/1.6 Inter,"Segoe UI",system-ui,-apple-system,sans-serif;padding-inline:16px}
.top{position:sticky;top:0;z-index:2;background:var(--ink);color:#fff;display:flex;flex-wrap:wrap;align-items:center;gap:8px 24px;padding:12px 20px;margin-inline:-16px}
.brand{font-weight:800;font-size:17px;display:flex;align-items:center;gap:8px}
.mark{background:var(--blue);color:#fff;font-size:13px;padding:1px 7px;border-radius:3px}
.brand small{color:#aeb7c6;font-weight:400;font-size:13px}
.tabs{display:flex;gap:4px;flex-wrap:wrap}
.tab{color:#cfd6e2;text-decoration:none;padding:6px 12px;border-radius:999px;font-weight:600;font-size:14px}
.tab:hover{color:#fff;background:#ffffff1a}
.tab[aria-current=page]{color:var(--ink);background:#fff}
.theme{margin-left:auto;background:none;border:1px solid #ffffff40;color:#fff;border-radius:6px;padding:4px 10px;cursor:pointer;font:inherit;font-size:13px}
a:focus-visible,.tab:focus-visible,button:focus-visible,input:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.doc{display:grid;grid-template-columns:260px minmax(0,1fr);gap:32px;max-width:1240px;margin:24px auto 64px}
.doc[hidden]{display:none!important}
.toc{position:sticky;top:72px;align-self:start;font-size:13px;max-height:calc(100vh - 96px);overflow:auto;padding-right:6px}
.find{width:100%;margin:0 0 8px;padding:6px 8px;border:1px solid var(--rule);border-radius:6px;background:var(--paper);color:var(--ink);font:inherit}
.toc ul{list-style:none;margin:0;padding:0;display:grid;gap:1px}
.toc ul ul{padding-left:12px;border-left:1px solid var(--rule);margin:2px 0 6px 6px}
.toc a{color:var(--soft);text-decoration:none;padding:2px 0;line-height:1.35;display:inline-block}
.toc a:hover{color:var(--blue)}
.toc summary{cursor:pointer;list-style:none}
.toc summary::-webkit-details-marker{display:none}
.toc summary::before{content:"▸";display:inline-block;width:12px;color:var(--soft);transition:transform .15s}
.toc details[open]>summary::before{transform:rotate(90deg)}
.toc summary a{color:var(--ink);font-weight:600}
article{background:var(--paper);border:1px solid var(--rule);border-radius:6px;padding:32px clamp(18px,4vw,44px);min-width:0}
article>*{max-width:80ch}
article>.table,article>.diagram{max-width:none}
h2,h3,h4,h5,h6{line-height:1.25;scroll-margin-top:80px}
article h2{font-size:26px;font-weight:800;letter-spacing:-.02em;margin:40px 0 8px}
article h2:first-child{margin-top:0}
h3{font-size:20px;margin:36px 0 8px;padding-top:18px;border-top:1px solid var(--rule)}
h4{font-size:16px;margin:24px 0 6px;color:var(--navy)}
h5{font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:var(--soft);margin:18px 0 4px}
h6{font-size:13px;margin:14px 0 4px}
ul,ol{padding-left:22px;display:grid;gap:4px}
code{font-family:"IBM Plex Mono",ui-monospace,Menlo,monospace;font-size:.86em;background:var(--code);padding:1px 5px;border-radius:3px;overflow-wrap:anywhere}
pre{background:var(--code);padding:12px;border-radius:6px;overflow:auto}
pre code{background:none;padding:0}
a{color:var(--blue)}
blockquote{margin:12px 0;padding:8px 14px;border-left:3px solid var(--blue);background:var(--wash)}
.table{overflow-x:auto;margin:12px 0 20px}
table{border-collapse:collapse;width:100%;font-size:13.5px;font-variant-numeric:tabular-nums}
th{text-align:left;font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--soft);font-weight:600;border-bottom:2px solid var(--ink);padding:6px 12px 6px 0}
td{border-bottom:1px solid var(--rule);padding:7px 12px 7px 0;vertical-align:top}
td:first-child{font-weight:600}
.diagram{overflow:auto;margin:12px 0 20px;max-height:80vh;border:1px solid var(--rule);border-radius:6px}
.diagram pre{margin:0;font-size:12px;max-height:420px}
.diagram pre[data-processed]{background:none;max-height:none}
@media (max-width:860px){.doc{grid-template-columns:1fr;gap:16px}.toc{position:static;max-height:none}}
@media (prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}
</style></head><body>
<header class="top"><div class="brand"><span class="mark">N</span> Numera <small>Specs · ER diagram · Configuration · Releases · made ${today}</small></div>
<nav class="tabs" aria-label="Documents">${tabs}</nav><button class="theme" type="button" aria-label="Switch light or dark">◐</button></header>
${secs}
<script>
const docs=[...document.querySelectorAll('.doc')];
let mer=null;
async function drawDiagrams(sec){const nodes=[...sec.querySelectorAll('pre.mermaid:not([data-processed])')];if(!nodes.length)return;
 try{if(!mer){mer=(await import('https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs')).default;mer.initialize({startOnLoad:false,theme:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'neutral',maxTextSize:900000,er:{useMaxWidth:false}});}
  for(const n of nodes){try{await mer.run({nodes:[n]});}catch(e){n.setAttribute('data-processed','failed');}}}catch(e){/* offline: diagrams stay as text */}}
function show(){const h=decodeURIComponent(location.hash.slice(1))||'functional';const key=h.split('-')[0];const sec=document.getElementById(key)&&document.getElementById(key).classList.contains('doc')?key:'functional';
 docs.forEach(d=>d.hidden=d.id!==sec);document.querySelectorAll('.tab').forEach(t=>t.toggleAttribute('aria-current',t.dataset.tab===sec)||t.dataset.tab===sec&&t.setAttribute('aria-current','page'));
 const el=document.getElementById(h);if(el&&!el.classList.contains('doc')){let p=el.closest('details');el.scrollIntoView();}else window.scrollTo(0,0);
 if(sec==='er')drawDiagrams(document.getElementById('er'));}
addEventListener('hashchange',show);show();
document.querySelectorAll('.find').forEach(inp=>inp.addEventListener('input',()=>{const v=inp.value.trim().toLowerCase();const nav=inp.parentElement;
 nav.querySelectorAll('li').forEach(li=>{li.hidden=v&&!li.textContent.toLowerCase().includes(v);});nav.querySelectorAll('details').forEach(d=>{if(v)d.open=true;});}));
document.querySelector('.theme').addEventListener('click',()=>{const r=document.documentElement;const dark=r.dataset.theme?r.dataset.theme==='dark':matchMedia('(prefers-color-scheme: dark)').matches;r.dataset.theme=dark?'light':'dark';});
</script></body></html>`;
}
