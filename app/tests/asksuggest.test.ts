// ASK-08 suggested questions in Ask Numera: the set follows the screen the panel was opened on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CODES } from '../web/src/lib/menu.ts';
import { AREAS, PAGE_AREAS, areaFor, suggestFor } from '../web/src/lib/asksuggest.ts';

test('ask08.suggest: the screen decides the area, GST screens inside Accounting get the GST set', () => {
  assert.equal(areaFor('SI01'), 'sales');
  assert.equal(areaFor('G101'), 'gst');
  assert.equal(areaFor('TD01'), 'gst');
  assert.equal(areaFor('BR01'), 'money');
  assert.equal(areaFor('JV01'), 'money');
  assert.equal(areaFor('DOC1'), 'docs');
  assert.equal(areaFor(undefined), null);
  assert.equal(suggestFor('SI01').title, 'Ask about Sales');
  assert.equal(suggestFor('NOPE').title, 'Try asking');
});

test('ask08.suggest: every screen gets up to five different questions, and none asks Numera to change anything', () => {
  for (const code of Object.keys(CODES)) {
    const s = suggestFor(code);
    assert.ok(s.questions.length >= 3 && s.questions.length <= 5, code);
    assert.equal(new Set(s.questions).size, s.questions.length, code);
  }
  const all = [...Object.values(AREAS).flatMap(a => a.questions), ...PAGE_AREAS.flatMap(a => a.questions)];
  for (const q of all) {
    assert.ok(q.length <= 70, q);
    assert.doesNotMatch(q, /^(post|delete|file my|send|create|pay)\b/i, q);
  }
});
