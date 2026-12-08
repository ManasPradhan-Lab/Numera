// CON-03: switching a module off must not break any screen that stays on. A screen file may call an /api path that a
// module owns (and blocks when off) only when every menu entry that opens that file belongs to that module, or the call
// is guarded in the screen by the module check (marked in ALLOWED below with the reason).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { MODULES } from '../web/src/lib/menu.ts';
import { MODULE_DEFS, moduleOfGroup, moduleOfApi, TOGGLEABLE, dependents, requirements, effectiveOff, PRESETS } from '../shared/modules.ts';

const WEB = join(import.meta.dirname, '../web/src');
// file -> screen keys it serves (from main.tsx imports and the screens map)
const main = readFileSync(join(WEB, 'main.tsx'), 'utf8');
const compFile: Record<string, string> = {};
for (const m of main.matchAll(/import \{([^}]+)\} from '\.\/screens\/([a-z0-9]+)'/g)) for (const n of m[1].split(',')) compFile[n.trim().split(' as ').pop()!.trim()] = m[2];
const fileScreens: Record<string, Set<string>> = {};
for (const m of main.matchAll(/\b([a-z0-9]+): c => <([A-Za-z0-9]+)/g)) { const f = compFile[m[2]]; if (f) (fileScreens[f] ??= new Set()).add(m[1]); }
// screen key (+tab) -> module
const itemModule: { screen: string; tab?: string; module: string }[] = [];
for (const top of MODULES) for (const g of top.groups) for (const it of g.items) if (it.screen) itemModule.push({ screen: it.screen, tab: it.tab, module: moduleOfGroup(top.name, g.name) });

// Calls that are fine although the file serves screens outside the owning module, with the reason.
const ALLOWED: Record<string, string[]> = {
  'mobile.tsx': ['*'],              // the phone app shows each tab only when its module is on (moduleOn in mobile.tsx)
  'Shell.tsx': ['*'],
  // each tab loads only its own data, and the Shell refuses a tab (JW01, JW02 or IT04) whose menu item is switched off
  'jobwork.tsx': ['/api/jobwork', '/api/jobwork/out', '/api/jobwork/in', '/api/itc04'],
  // public help centre pages: the server answers 404 when helpdesk is off (moduleOn)
  // WA-04: the shared Send on WhatsApp button shows only when the WhatsApp module is on (waOn reads /api/auth/me)
  'wa.tsx': ['/api/wa/send'],
  'helpcentre.tsx': ['/api/hd-portal/p', '/api/hd-portal/me', '/api/hd-portal/rate'],
};

test('modules: every menu group belongs to a module and every module names real groups', () => {
  const groups = new Set(MODULES.flatMap(m => m.groups.map(g => m.name + '/' + g.name)));
  for (const m of MODULE_DEFS) for (const g of m.groups) if (g !== 'Settings/Users and Access') assert.ok(groups.has(g), `${m.key}: no menu group ${g}`);
  for (const m of MODULE_DEFS) for (const n of m.needs || []) assert.ok(TOGGLEABLE.includes(n), `${m.key} needs unknown ${n}`);
  for (const p of PRESETS) for (const k of p.modules) assert.ok(TOGGLEABLE.includes(k), `${p.key}: unknown ${k}`);
  // a preset that has a module has what it needs
  for (const p of PRESETS) for (const k of p.modules) for (const r of requirements(k)) assert.ok(p.modules.includes(r), `${p.key}: ${k} needs ${r}`);
});

test('modules: dependents and effective switched-off set', () => {
  assert.deepEqual(dependents('hrms').sort(), ['claims', 'labour', 'payroll']);
  assert.ok(dependents('inventory').includes('pos') && dependents('inventory').includes('warehouse'));
  assert.deepEqual(effectiveOff(['hrms', 'core']).sort(), ['claims', 'hrms', 'labour', 'payroll']);
  assert.deepEqual(requirements('pos').sort(), ['inventory', 'sales']);
  assert.equal(moduleOfApi('/api/gst/notices/:id'), 'compliance');
  assert.equal(moduleOfApi('/api/gst/gstr1'), 'gst');
  assert.equal(moduleOfApi('/api/gst-registrations'), null);
  assert.equal(moduleOfApi('/api/hr/employees'), null);
  assert.equal(moduleOfApi('/api/hrms/shifts'), 'hrms');
  assert.equal(moduleOfApi('/api/bank/ledgers'), null);
});

test('modules: no screen calls an /api path owned by a module it does not belong to', () => {
  const bad: string[] = [];
  const files = [...readdirSync(join(WEB, 'screens')).map(f => 'screens/' + f), ...readdirSync(join(WEB, 'lib')).map(f => 'lib/' + f), 'shell/Shell.tsx'];
  for (const rel of files) {
    const name = rel.split('/').pop()!; if (ALLOWED[name]?.includes('*')) continue;
    const src = readFileSync(join(WEB, rel), 'utf8');
    const base = name.replace(/\.tsx?$/, '');
    const keys = fileScreens[base] || new Set<string>();
    const mods = new Set(itemModule.filter(x => keys.has(x.screen)).map(x => x.module));
    for (const m of src.matchAll(/\/api\/[a-z0-9-]+(?:\/[a-z0-9-]+)?/g)) {
      const owner = moduleOfApi(m[0]); if (!owner) continue;
      if (ALLOWED[name]?.includes(m[0])) continue;
      // fine when every screen of this file is in the owning module (or in one that needs it)
      if (mods.size && [...mods].every(x => x === owner || requirements(x).includes(owner))) continue;
      bad.push(`${rel}: ${m[0]} is owned by ${owner}, but the file also serves ${[...mods].filter(x => x !== owner).join(', ') || 'no menu screen'}`);
    }
  }
  assert.deepEqual([...new Set(bad)], []);
});
