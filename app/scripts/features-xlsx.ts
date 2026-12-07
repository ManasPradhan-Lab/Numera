// npm run features:xlsx   writes progress/out/Numera features.xlsx: every feature in progress/features.json
// with its live status (same evidence rules as the progress page), % per module and phase, the build log,
// and features waiting in open branches. Run it after progress/features.json or a feature's evidence changes.
// Optional: FEATURES_XLSX_OUT=/some/folder/Numera features.xlsx to write somewhere else as well.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';
import ExcelJS from 'exceljs';
import pg from 'pg';
import { buildApp } from '../server/src/app.ts';
import { ROOT } from '../server/src/progress.ts';

const { app } = buildApp();
await app.ready();
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const tok = randomBytes(32).toString('base64url');
const sid = (await pool.query(`insert into app_session (token_hash, user_id, company_id, expires_at)
  select $1, uc.user_id, uc.company_id, now() + interval '5 minutes' from user_company uc join role r on r.id = uc.role_id
  where r.code = 'owner' order by uc.company_id limit 1 returning id`, [createHash('sha256').update(tok).digest('hex')])).rows[0]?.id;
const p = JSON.parse((await app.inject({ method: 'GET', url: '/api/progress', headers: { cookie: 'nm_sid=' + tok } })).body);
if (sid) await pool.query('update app_session set revoked_at = now() where id = $1', [sid]);
await pool.end();
await app.close();
if (!p?.features) throw new Error('No progress data: is the database running and migrated?');

// ---- features waiting in other branches (open pull requests): changed or new evidence vs this checkout
type Pending = { branch: string; title: string; ids: string[] };
const pending: Pending[] = [];
try {
  const git = (...a: string[]) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const here = Object.fromEntries(p.features.map((f: any) => [f.id, JSON.stringify(f.evidence || {})]));
  const branches = git('ls-remote', '--heads', 'origin').split('\n').map(l => l.split('refs/heads/')[1]).filter(b => b && b !== 'main');
  for (const b of branches) {
    try { git('fetch', '-q', '--depth', '20', 'origin', `${b}:refs/remotes/origin/${b}`); } catch { continue; }
    const title = git('log', '-1', '--format=%s', `origin/${b}`).trim();
    let theirs: any[] = [];
    try { theirs = JSON.parse(git('show', `origin/${b}:app/progress/features.json`)).features; } catch { /* no list there */ }
    // only evidence the branch ADDS counts (a branch cut before later work shows those features as empty)
    const ids = theirs.filter(f => { const h = here[f.id]; if (!h) return true; const e = f.evidence || {}, m = JSON.parse(h);
      return Object.keys(e).some(k => (e[k] || []).some((x: string) => !(m[k] || []).includes(x))); }).map(f => f.id);
    const subj = git('log', '-8', '--format=%s', `origin/${b}`).split('\n').find(s => s && !/^Merge /.test(s)) || title;
    pending.push({ branch: b, title: subj, ids });
  }
} catch { /* no git or no network: skip the branch sheet */ }
const pendingBy: Record<string, string[]> = {};
for (const x of pending) for (const id of x.ids) (pendingBy[id] ||= []).push(x.branch);

// ---- workbook
const INK = 'FF1F2A44', TEAL = 'FF0F766E', LIGHT = 'FFF1F5F9', LINE = 'FFD5DBE3';
const STATUS: Record<string, [string, string]> = { done: ['Done', 'FFDCFCE7'], in_progress: ['In progress', 'FFFEF3C7'], not_started: ['Not started', 'FFF1F5F9'], pr: ['Built, waiting for merge', 'FFDBEAFE'], built: ['Built, awaiting CA review', 'FFCCFBF1'] };
const PHASE: Record<number, string> = { 1: 'Phase 1: first sellable version', 2: 'Phase 2', 3: 'Phase 3', 4: 'Phase 4: enterprise operations' };
const wb = new ExcelJS.Workbook();
wb.creator = 'Numera'; wb.created = new Date();
const at = new Date(p.generatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) + ' IST';
const head = (ws: ExcelJS.Worksheet, row: number) => { const r = ws.getRow(row); r.font = { bold: true, color: { argb: 'FFFFFFFF' } }; r.alignment = { vertical: 'middle', wrapText: true };
  r.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INK } }; }); r.height = 30; };
const border = (c: ExcelJS.Cell) => { c.border = { bottom: { style: 'thin', color: { argb: LINE } } }; };
const reviewW = (p.steps.find((x: any) => x.key === 'review') || { weight: 0 }).weight;
const statusOf = (f: any) => f.status === 'done' ? 'done' : pendingBy[f.id] ? 'pr' : f.pct === 100 - reviewW && !f.steps.review?.done ? 'built' : f.status;
const steps: { key: string; label: string; weight: number }[] = p.steps;

// Summary
const sm = wb.addWorksheet('Summary', { views: [{ showGridLines: false }] });
sm.columns = [{ width: 34 }, { width: 14 }, { width: 12 }, { width: 13 }, { width: 14 }, { width: 13 }, { width: 12 }];
sm.addRow(['Numera: full features list']).font = { bold: true, size: 18, color: { argb: INK } };
sm.addRow([`Status as of ${at}. Worked out from evidence in the code (spec, database, API, screen, tests, CA review), not typed by hand.`]).font = { color: { argb: 'FF64748B' } };
sm.addRow([]);
const s = p.summary;
const kp = [['Overall', s.overallPct], ['Phase 1', s.phase1Pct], ['Phase 2', s.phase2Pct], ['Phase 3', s.phase3Pct], ['Phase 4', s.phase4Pct]];
const cnt = (k: string) => p.features.filter((f: any) => statusOf(f) === k).length;
sm.addRow(['Features', s.features]).font = { bold: true };
for (const k of ['done', 'built', 'pr', 'in_progress', 'not_started']) { const r = sm.addRow(['  ' + STATUS[k][0], cnt(k)]); r.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: STATUS[k][1] } }; }
sm.addRow(['Tests passing', `${p.tests.results.filter((t: any) => t.ok).length} of ${p.tests.results.length}`]).font = { bold: true };
sm.addRow([]);
sm.addRow(['Progress', '% complete']); head(sm, sm.rowCount);
for (const [k, v] of kp) { const r = sm.addRow([k, (+v || 0) / 100]); r.getCell(2).numFmt = '0%'; r.eachCell(border); }
sm.addRow([]);
sm.addRow(['Module', 'Phase', 'Features', 'Built (all but CA review) or done', 'Still being built', 'Not started', '% complete']); head(sm, sm.rowCount);
const mods: Record<string, any[]> = {};
for (const f of p.features) (mods[f.module + '|' + f.phase] ||= []).push(f);
const modStart = sm.rowCount + 1;
for (const k of Object.keys(mods).sort((a, b) => +a.split('|')[1] - +b.split('|')[1] || a.localeCompare(b))) {
  const fs = mods[k]; const [m, ph] = k.split('|');
  const r = sm.addRow([m, +ph, fs.length, fs.filter(f => ['done', 'built'].includes(statusOf(f))).length, fs.filter(f => ['in_progress', 'pr'].includes(statusOf(f))).length, fs.filter(f => f.status === 'not_started').length, fs.reduce((a, f) => a + f.pct, 0) / fs.length / 100]);
  r.getCell(7).numFmt = '0%'; r.eachCell(border);
}
sm.addConditionalFormatting({ ref: `G${modStart}:G${sm.rowCount}`, rules: [{ type: 'dataBar', priority: 1, cfvo: [{ type: 'num', value: 0 }, { type: 'num', value: 1 }], color: { argb: 'FF5EEAD4' } } as any] });
sm.addRow([]);
sm.addRow(['How % is counted: ' + steps.map(x => `${x.label} ${x.weight}%`).join(', ') + '. A step counts only when its evidence is in place now. "Built, awaiting CA review" means everything is in place except sign-off by a reviewing CA (the last 10%).']).font = { italic: true, color: { argb: 'FF64748B' } };

// All features
const ws = wb.addWorksheet('All features', { views: [{ state: 'frozen', xSplit: 3, ySplit: 1 }] });
ws.columns = [
  { header: 'Sr.', width: 6 }, { header: 'ID', width: 9 }, { header: 'Feature', width: 40 }, { header: 'What it does', width: 60 },
  { header: 'Module', width: 22 }, { header: 'Phase', width: 8 }, { header: 'Status', width: 16 }, { header: '% complete', width: 11 },
  ...steps.map(x => ({ header: x.label, width: 10 })), { header: 'Screens', width: 24 }, { header: 'Still missing', width: 40 }, { header: 'Waiting in branch', width: 26 },
];
head(ws, 1);
const order = [...p.features].sort((a: any, b: any) => a.phase - b.phase);
order.forEach((f: any, i: number) => {
  const st = statusOf(f);
  const missing = steps.filter(x => !f.steps[x.key].done).map(x => x.label + (f.steps[x.key].missing?.length ? ': ' + f.steps[x.key].missing.slice(0, 3).join(', ') : '')).join('; ');
  const r = ws.addRow([i + 1, f.id, f.name, f.desc, f.module, f.phase, STATUS[st][0], f.pct / 100, ...steps.map(x => f.steps[x.key].done ? '✓' : ''),
    (f.evidence?.screen || []).join(', '), f.pct === 100 ? '' : missing, (pendingBy[f.id] || []).join(', ')]);
  r.getCell(8).numFmt = '0%';
  r.getCell(7).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: STATUS[st][1] } };
  r.alignment = { vertical: 'top', wrapText: true };
  for (let c = 9; c < 9 + steps.length; c++) { r.getCell(c).alignment = { horizontal: 'center', vertical: 'top' }; r.getCell(c).font = { color: { argb: TEAL }, bold: true }; }
  r.eachCell(border);
});
ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columnCount } };
ws.addConditionalFormatting({ ref: `H2:H${ws.rowCount}`, rules: [{ type: 'dataBar', priority: 1, cfvo: [{ type: 'num', value: 0 }, { type: 'num', value: 1 }], color: { argb: 'FF5EEAD4' } } as any] });

// One sheet per phase, same columns, for printing
for (const ph of [1, 2, 3, 4]) {
  const fs = order.filter((f: any) => f.phase === ph); if (!fs.length) continue;
  const w = wb.addWorksheet(`Phase ${ph}`, { views: [{ state: 'frozen', ySplit: 2 }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  w.columns = [{ width: 6 }, { width: 9 }, { width: 40 }, { width: 64 }, { width: 22 }, { width: 16 }, { width: 11 }];
  w.addRow([PHASE[ph] || `Phase ${ph}`]).font = { bold: true, size: 14, color: { argb: INK } };
  w.addRow(['Sr.', 'ID', 'Feature', 'What it does', 'Module', 'Status', '% complete']); head(w, 2);
  fs.forEach((f: any, i: number) => { const st = statusOf(f); const r = w.addRow([i + 1, f.id, f.name, f.desc, f.module, STATUS[st][0], f.pct / 100]);
    r.getCell(7).numFmt = '0%'; r.getCell(6).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: STATUS[st][1] } }; r.alignment = { vertical: 'top', wrapText: true }; r.eachCell(border); });
}

// Build log (newest first)
const lg = wb.addWorksheet('Build log', { views: [{ state: 'frozen', ySplit: 1 }] });
lg.columns = [{ header: 'Sr.', width: 6 }, { header: 'Date', width: 12 }, { header: 'Stage', width: 8 }, { header: 'What was added', width: 120 }];
head(lg, 1);
(p.log || []).forEach((x: any, i: number) => { const r = lg.addRow([i + 1, x.date, x.stage, x.text]); r.alignment = { vertical: 'top', wrapText: true }; r.eachCell(border); });

// Open branches
if (pending.length) {
  const pr = wb.addWorksheet('Waiting for merge');
  pr.columns = [{ header: 'Branch', width: 34 }, { header: 'Latest change', width: 90 }, { header: 'Features it adds to', width: 30 }];
  head(pr, 1);
  for (const x of pending) { const r = pr.addRow([x.branch, x.title, x.ids.join(', ') || '(fixes and checks, no new feature evidence)']); r.alignment = { vertical: 'top', wrapText: true }; r.eachCell(border); }
}

const out = join(ROOT, 'progress/out/Numera features.xlsx');
mkdirSync(dirname(out), { recursive: true });
const buf = Buffer.from(await wb.xlsx.writeBuffer());
writeFileSync(out, buf);
console.log(`features: ${out} (${p.features.length} features, ${s.overallPct}% overall)`);
const extra = process.env.FEATURES_XLSX_OUT;
if (extra) { mkdirSync(dirname(extra), { recursive: true }); writeFileSync(extra, buf); console.log('also: ' + extra); }
