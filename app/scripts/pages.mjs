// Online demo on GitHub Pages (https://manaspradhan-lab.github.io/Numera/ and /mobile/).
// Pages has no server or database, so this records what the real app's screens read from the demo company
// and builds the screens with pages/demo-shim.js, which answers every /api read from that recording.
//
//   1. run Numera locally with the demo company (npm run db:migrate, then npm start; owner@numera.ai must sign in)
//   2. npm run pages            -> records every menu screen (desktop + phone), builds, writes the site into the repo root
//   3. commit the repo root files (index.html, assets/, demo-data.json, demo-shim.js, mobile/) and merge to main
//
// LOCAL_URL (default http://localhost:4310/), PAGES_USER / PAGES_PASSWORD (default owner@numera.ai / demo password).
import { createRequire } from 'module';
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = path.resolve(APP, '..');
const BASE = process.env.LOCAL_URL || 'http://localhost:4310/';
const USER = process.env.PAGES_USER || 'owner@numera.ai';
const PASS = process.env.PAGES_PASSWORD || process.env.DEMO_USERS_PASSWORD || 'myP@ssw0rd';
const sh = (c, cwd = APP) => execSync(c, { cwd, stdio: ['ignore', 'pipe', 'inherit'] }).toString();

// 1. every menu screen
const routes = JSON.parse(sh(`npx tsx -e "import { MODULES, hashFor } from './web/src/lib/menu.ts'; const s = new Set(['#/home', '#/apps', '#/settings']); for (const m of MODULES) for (const g of m.groups) for (const it of g.items) if (it.screen) s.add(hashFor(it)); console.log(JSON.stringify([...s]));"`));
console.log(routes.length, 'screens');

// 2. record what they read
const { chromium } = require('playwright');
const rec = {};
const browser = await chromium.launch();
async function ctx(mobile) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const r = await c.request.post(BASE + 'api/auth/login', { data: { email: USER, password: PASS } });
  if (!r.ok()) throw new Error(`sign-in as ${USER} failed: ${r.status()}`);
  return c;
}
function hook(p) {
  p.on('response', async res => {
    const req = res.request(); const u = new URL(res.url());
    if (req.method() !== 'GET' || !u.pathname.startsWith('/api/') || res.status() !== 200) return;
    if (!(res.headers()['content-type'] || '').includes('json')) return;
    try { rec[u.pathname + u.search] = await res.text(); } catch { /* page moved on */ }
  });
  p.on('dialog', d => d.dismiss().catch(() => {}));
}
async function visit(p, h, rows) {
  try {
    await p.goto(BASE + h, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(900);
    await p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    if (rows) {   // open the first rows too, so their detail views have data
      const r = p.locator('tr.click'); const n = Math.min(await r.count(), 3);
      for (let i = 0; i < n; i++) { await r.nth(i).click({ timeout: 2000 }).catch(() => {}); await p.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {}); }
    }
  } catch (e) { console.log('skipped', h, String(e.message).slice(0, 80)); }
}
const desk = await ctx(false); const queue = [...routes];
await Promise.all([0, 1, 2, 3, 4, 5].map(async () => { const p = await desk.newPage(); hook(p); while (queue.length) await visit(p, queue.shift(), true); }));
const mob = await ctx(true); const mp = await mob.newPage(); hook(mp);
for (const t of ['home', 'approve', 'add', 'ask', 'me', 'leads', 'stock', 'beat']) await visit(mp, '#/m/' + t, false);
await browser.close();
console.log(Object.keys(rec).length, 'answers recorded');

// 3. build and assemble the site in the repo root
sh('npx vite build --mode pages');
const dist = path.join(APP, 'pages', 'dist');
fs.rmSync(path.join(dist, 'sw.js'), { force: true });
const man = JSON.parse(fs.readFileSync(path.join(dist, 'manifest.webmanifest'), 'utf8'));
const rel = s => s.replace(/^\//, './');
man.id = './#/m'; man.start_url = './#/m'; man.scope = './';
man.icons = man.icons.map(i => ({ ...i, src: rel(i.src) }));
man.shortcuts = (man.shortcuts || []).map(s => ({ ...s, url: rel(s.url), icons: (s.icons || []).map(i => ({ ...i, src: rel(i.src) })) }));
fs.writeFileSync(path.join(dist, 'manifest.webmanifest'), JSON.stringify(man, null, 1));
fs.copyFileSync(path.join(APP, 'pages', 'demo-shim.js'), path.join(dist, 'demo-shim.js'));
fs.writeFileSync(path.join(dist, 'demo-data.json'), JSON.stringify(rec));
fs.mkdirSync(path.join(dist, 'mobile'), { recursive: true });
fs.writeFileSync(path.join(dist, 'mobile', 'index.html'), `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Numera phone app · online demo</title><script>location.replace('../#/m' + (location.hash.replace(/^#\\/?m?/, '') ? '/' + location.hash.replace(/^#\\/?m?\\/?/, '') : ''))</script></head>
<body><a href="../#/m">Open the Numera phone app</a></body></html>\n`);
for (const f of ['assets', 'apps']) fs.rmSync(path.join(ROOT, f), { recursive: true, force: true });
for (const f of fs.readdirSync(dist)) fs.cpSync(path.join(dist, f), path.join(ROOT, f), { recursive: true });
fs.writeFileSync(path.join(ROOT, '.nojekyll'), '');
console.log('site written to', ROOT);
