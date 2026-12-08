// LNC-01 App launcher tiles: every menu group belongs to exactly one tile, and tiles follow module switches and profiles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODULES, CODES } from '../web/src/lib/menu.ts';
import { TILES, CATS, tileOfGroup, tileOfCode, tileMenu, visibleTiles } from '../web/src/lib/launcher.ts';

test('launcher. every menu group is in exactly one tile', () => {
  for (const m of MODULES) for (const g of m.groups) {
    const owners = TILES.filter(t => t.menu === m.name && (!t.groups || t.groups.includes(g.name)));
    assert.equal(owners.length, 1, `${m.name}/${g.name} is in ${owners.map(t => t.key).join(', ') || 'no tile'}`);
  }
});
test('launcher. tile groups and categories exist, keys unique', () => {
  assert.equal(new Set(TILES.map(t => t.key)).size, TILES.length);
  for (const t of TILES) {
    assert.ok(CATS.includes(t.cat), t.key + ' category');
    if (t.href) continue;
    const m = MODULES.find(x => x.name === t.menu); assert.ok(m, t.key + ' menu ' + t.menu);
    for (const g of t.groups || []) assert.ok(m!.groups.some(x => x.name === g), `${t.key}: no group ${g}`);
  }
});
test('launcher. codes map to their tile', () => {
  assert.equal(tileOfCode('HOME')?.key, 'dashboard');
  assert.equal(tileOfCode('JV01')?.key, 'accounting');
  assert.equal(tileOfCode('G3B1')?.key, 'gst');
  assert.equal(tileOfCode('PY01')?.key, 'payroll');
  assert.equal(tileOfCode('LE01')?.key, 'crm');
  assert.equal(tileOfGroup('Production', 'Product Lifecycle')?.key, 'plm');
  assert.deepEqual(tileMenu(TILES.find(t => t.key === 'banking')!)!.groups.map(g => g.name), ['Banking']);
});
test('launcher. switched-off modules and profiles hide tiles', () => {
  const all = visibleTiles(MODULES, () => true, () => true);
  assert.ok(all.some(t => t.tile.key === 'fleet') && !all.some(t => t.tile.key === 'console'));
  const noFleet = visibleTiles(MODULES.filter(m => m.name !== 'Fleet'), () => true, () => true);
  assert.ok(!noFleet.some(t => t.tile.key === 'fleet'));
  const hrOnly = visibleTiles(MODULES, c => CODES[c]?.module === 'HRMS', () => true);
  assert.deepEqual(hrOnly.map(t => t.tile.key).sort(), ['dashboard', 'hrms', 'payroll', 'staffplan']);
  assert.ok(visibleTiles(MODULES, () => true, () => true, { console: true }).some(t => t.tile.key === 'console'));
});
test('launcher. a group no tile claims gets a More Apps tile', () => {
  const menus = [...MODULES, { name: 'Compliance', groups: [{ name: 'Licences', items: [{ code: 'LIC1', title: 'Licences', screen: 'x' }] }] }];
  const v = visibleTiles(menus, () => true, () => true);
  const t = v.find(x => x.tile.cat === 'more'); assert.ok(t); assert.equal(t!.tile.name, 'Licences'); assert.deepEqual(t!.codes, ['LIC1']);
});
