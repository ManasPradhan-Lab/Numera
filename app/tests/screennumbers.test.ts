// Screen numbers: every box (<h2>) on every screen has a number, unique on each screen it shows on (docs/screen-numbers.md).
// A new box without a number fails here: run `npm run screens:number`, which numbers it and rewrites the list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scan, problems, rows, EXTRA, SHELL_AND_PHONE } from '../scripts/screen-numbers.ts';
import { CODES } from '../web/src/lib/menu.ts';

test('screen numbers: every box numbered, no number used twice on a screen', () => {
  const s = scan();
  assert.ok(s.boxes.length > 300 && s.tabs.length > 20);
  assert.deepEqual(problems(s.boxes, s.tabs), []);
});

test('screen numbers: codes outside the menus do not clash with menu codes, and the list is unique', () => {
  for (const c of [...Object.keys(EXTRA), ...SHELL_AND_PHONE.map(x => x[0].split('-')[0])]) assert.ok(!CODES[c], c + ' is also a menu code');
  const s = scan(); const r = rows(s.boxes, s.tabs);
  const dup = r.map(x => x.no).filter((n, i, a) => a.indexOf(n) !== i);
  assert.deepEqual(dup, []);
});
