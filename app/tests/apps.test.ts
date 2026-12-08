// APP-01/02: one link per app (/app/<key>/) and the demo sign-ins per job and module.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { APPS, DEMO_USERS, appFromPath, DEMO_USERS_PASSWORD } from '../shared/apps.ts';
import { appManifest, appPage, appIconSvg } from '../server/src/routes/apps.ts';
import { MODULES } from '../web/src/lib/menu.ts';
import { passwordProblem } from '../server/src/auth.ts';

const TABS = ['home', 'approve', 'add', 'beat', 'drive', 'leads', 'stock', 'gate', 'hire', 'ask', 'me'];

test('every app has a unique key, a known module or tabs, icons and a demo sign-in', () => {
  assert.equal(new Set(APPS.map(a => a.key)).size, APPS.length);
  for (const a of APPS) {
    assert.match(a.key, /^[a-z-]+$/);
    if (a.kind === 'module') assert.ok(MODULES.some(m => m.name === a.module && m.groups.length), `${a.key}: module ${a.module} is in the top menu`);
    for (const t of a.tabs || []) assert.ok(TABS.includes(t), `${a.key}: tab ${t}`);
    if (a.main) assert.ok(a.tabs?.includes(a.main));
    for (const n of [180, 192, 512]) assert.ok(existsSync(join(import.meta.dirname, '../web/public/apps', `${a.key}-${n}.png`)), `${a.key}-${n}.png (npm run apps:icons)`);
    assert.ok(DEMO_USERS.some(u => u.email === a.login), `${a.key}: demo sign-in ${a.login}`);
    assert.match(appIconSvg(a), /^<svg/);
  }
});

test('the app is read from the page address', () => {
  assert.equal(appFromPath('/app/gate/')?.key, 'gate');
  assert.equal(appFromPath('/app/hrms')?.key, 'hrms');
  assert.equal(appFromPath('/'), undefined);
  assert.equal(appFromPath('/app/nope/'), undefined);
});

test('each app installs as its own app: own id, scope, name and manifest link', () => {
  const ids = new Set<string>();
  for (const a of APPS) {
    const m = appManifest(a);
    assert.equal(m.id, `/app/${a.key}/`); assert.equal(m.start_url, m.scope); ids.add(m.id);
    assert.equal(m.name, a.name);
  }
  assert.equal(ids.size, APPS.length);
  const html = '<title>Numera</title>\n<meta name="theme-color" content="#0B1220">\n<link rel="manifest" href="/manifest.webmanifest">\n<link rel="icon" href="/icon.svg" type="image/svg+xml">\n<link rel="apple-touch-icon" href="/icon-180.png">\n<meta name="apple-mobile-web-app-title" content="Numera">';
  const out = appPage(html, APPS.find(a => a.key === 'gate')!);
  assert.match(out, /<title>Numera Gate<\/title>/);
  assert.match(out, /href="\/app\/gate\/manifest.webmanifest"/);
  assert.match(out, /href="\/apps\/gate-180.png"/);
  assert.match(out, /content="Gate"/);
});

test('demo sign-ins: unique, valid roles, password allowed', () => {
  assert.equal(new Set(DEMO_USERS.map(u => u.email)).size, DEMO_USERS.length);
  for (const u of DEMO_USERS) assert.ok(['owner', 'accountant', 'ca_reviewer', 'sales', 'purchase', 'store', 'viewer', 'guard', 'employee', 'vendor', 'customer'].includes(u.role), u.email);
  assert.equal(passwordProblem(DEMO_USERS_PASSWORD, 10), null);
});
