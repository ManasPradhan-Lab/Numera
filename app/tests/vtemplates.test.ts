// ACC-17 Voucher templates: saved lines applied to an amount (fixed, percentage, balance).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { applyTemplate } from '../server/src/routes/vtemplates.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => {
  S = await signedIn('owner');
  const mk = async (k: string, name: string, g: string) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g) })).id; };
  await mk('sal', 'Salary Office', 'ie'); await mk('wag', 'Wages Factory', 'ie'); await mk('pf', 'PF Payable', 'cl'); await mk('bk', 'Salary Bank', 'bank'); await mk('rent', 'Rent Office', 'ie');
});
after(async () => { await S.done(); });

test('vtemplates: applyTemplate splits by percentage and balances', () => {
  const r = applyTemplate([{ ledger_id: 'a', side: 'dr', pct: 33.3333 }, { ledger_id: 'b', side: 'dr' }, { ledger_id: 'c', side: 'cr' }], 1000);
  assert.deepEqual(r, [{ ledger_id: 'a', dr: 333.33 }, { ledger_id: 'b', dr: 666.67 }, { ledger_id: 'c', cr: 1000 }]);
  assert.throws(() => applyTemplate([{ ledger_id: 'a', side: 'dr', amount: 500 }, { ledger_id: 'c', side: 'cr', amount: 400 }], 0), /do not match/);
  assert.throws(() => applyTemplate([{ ledger_id: 'a', side: 'dr', amount: 500 }, { ledger_id: 'b', side: 'dr' }, { ledger_id: 'c', side: 'cr', amount: 300 }], 0), /more than/);
});

test('vtemplates: salary split saved, applied, used on a voucher, then removed', async () => {
  assert.match((await S.call('POST', '/api/voucher-templates', { name: 'Bad', base_type: 'payment', lines: [{ ledger_id: id.sal, side: 'dr', amount: 100 }, { ledger_id: id.bk, side: 'cr', amount: 90 }] })).body.error, /do not match/);
  assert.match((await S.call('POST', '/api/voucher-templates', { name: 'Bad', base_type: 'payment', lines: [{ ledger_id: id.sal, side: 'dr', amount: 100 }] })).body.error, /two lines/);
  const t = ok(await S.call('POST', '/api/voucher-templates', { name: 'Monthly salary', base_type: 'payment', narration: 'Salary for the month',
    lines: [{ ledger_id: id.sal, side: 'dr', pct: 60 }, { ledger_id: id.wag, side: 'dr' }, { ledger_id: id.pf, side: 'cr', amount: 1800 }, { ledger_id: id.bk, side: 'cr' }] }));
  const list = ok(await S.call('GET', '/api/voucher-templates?type=payment'));
  assert.equal(list.find((x: any) => x.id === t.id).lines[0].ledger, 'Salary Office');
  assert.equal((await S.call('POST', `/api/voucher-templates/${t.id}/apply`, {})).status, 400);
  const a = ok(await S.call('POST', `/api/voucher-templates/${t.id}/apply`, { amount: 50000 }));
  assert.equal(a.narration, 'Salary for the month');
  assert.deepEqual(a.lines.map((l: any) => [l.ledger, l.dr || 0, l.cr || 0]), [['Salary Office', 30000, 0], ['Wages Factory', 20000, 0], ['PF Payable', 0, 1800], ['Salary Bank', 0, 48200]]);
  const v = ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-11-30', narration: a.narration, lines: a.lines.map((l: any) => ({ ledger_id: l.ledger_id, dr: l.dr || 0, cr: l.cr || 0 })) }));
  assert.ok(v.id);
  // saving again under the same name replaces it
  ok(await S.call('POST', '/api/voucher-templates', { name: 'Monthly salary', base_type: 'payment', lines: [{ ledger_id: id.rent, side: 'dr', amount: 25000 }, { ledger_id: id.bk, side: 'cr' }] }));
  const b = ok(await S.call('POST', `/api/voucher-templates/${t.id}/apply`, {}));
  assert.deepEqual(b.lines.map((l: any) => [l.ledger, l.dr || 0, l.cr || 0]), [['Rent Office', 25000, 0], ['Salary Bank', 0, 25000]]);
  ok(await S.call('DELETE', `/api/voucher-templates/${t.id}`));
  assert.equal((await S.call('POST', `/api/voucher-templates/${t.id}/apply`, { amount: 1 })).status, 404);
});
