// PLT-10: invoice labels in 8 languages, Hindi menus, and the customer's print language kept on the ledger.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { LANGS, printLabel, regional } from '../web/src/lib/printlang.ts';
import { MENU_HI } from '../web/src/lib/uilang.ts';
import { MODULES } from '../web/src/lib/menu.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
before(async () => { S = await signedIn('owner'); });
after(async () => { await S.done(); });

test('lang.print: every language has every label; English alone, others "English / regional"', () => {
  const keys = ['tax_invoice', 'bill_to', 'place', 'item', 'qty', 'rate', 'taxable', 'total', 'words', 'signatory', 'certified', 'reverse'] as const;
  for (const l of Object.keys(LANGS)) for (const k of keys) { const t = printLabel(l)(k); assert.ok(t && !t.includes('undefined'), `${l}.${k}`); if (l !== 'en') assert.ok(t.startsWith(printLabel('en')(k) + ' / '), `${l}.${k} bilingual`); }
  assert.equal(printLabel('hi')('tax_invoice'), 'Tax Invoice / कर बीजक');
  assert.equal(regional('en', 'certified'), ''); assert.equal(printLabel('xx')('qty'), 'Qty');
});

test('lang.menu: every module, group and screen name has a Hindi name', () => {
  const missing: string[] = [];
  for (const m of MODULES) { if (!MENU_HI[m.name]) missing.push(m.name); for (const g of m.groups) { if (!MENU_HI[g.name]) missing.push(g.name);
    for (const it of g.items) if (!MENU_HI[it.title] && !/^GSTR-\d/.test(it.title)) missing.push(it.title); } }
  assert.deepEqual(missing, []);
});

test('lang.ledger: the customer language is kept on the ledger contact', async () => {
  const r = await S.call('POST', '/api/ledgers', { name: 'Murugan Stores', group_id: await S.group('sd'), contact: { city: 'Chennai', language: 'ta' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const l = (await S.call('GET', '/api/ledgers/' + r.body.id)).body; assert.equal(l.contact.language, 'ta');
});
