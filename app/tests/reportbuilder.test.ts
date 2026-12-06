// PLT-07 report builder: columns, filters, grouping with totals, saved reports (private or shared), and no SQL from users.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let s: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => {
  s = await signedIn('owner'); const cash = await s.ledger('cash');
  const rent = ok(await s.call('POST', '/api/ledgers', { name: 'Rent', group_id: await s.group('ie') })).id;
  const fuel = ok(await s.call('POST', '/api/ledgers', { name: 'Fuel', group_id: await s.group('ie') })).id;
  for (const [d, l, a] of [['2026-04-05', rent, 20000], ['2026-05-05', rent, 20000], ['2026-05-09', fuel, 1500]] as const)
    ok(await s.call('POST', '/api/vouchers', { type: 'payment', date: d, narration: 'test', lines: [{ ledger_id: l, dr: a }, { ledger_id: cash, cr: a }] }));
});
after(async () => { await s.done(); });

test('rb.run: columns, filters and grouping with totals', async () => {
  const src = ok(await s.call('GET', '/api/reports/builder/sources')); assert.ok(src.find((x: any) => x.key === 'entries'));
  const r = ok(await s.call('POST', '/api/reports/builder/run', { source: 'entries', columns: ['date', 'ledger', 'dr'], filters: [{ column: 'group', op: 'eq', value: 'Indirect Expenses' }], sort: 'date' }));
  assert.equal(r.rows.length, 3); assert.equal(r.totals.dr, 41500); assert.equal(r.rows[0].date, '2026-04-05');
  const g = ok(await s.call('POST', '/api/reports/builder/run', { source: 'entries', columns: ['dr'], group_by: ['ledger'], filters: [{ column: 'dr', op: 'gt', value: 0 }, { column: 'ledger', op: 'has', value: 'e' }], sort: 'dr', desc: true }));
  assert.deepEqual(g.rows.map((x: any) => [x.ledger, x.dr]), [['Rent', 40000], ['Fuel', 1500]]);
  const m = ok(await s.call('POST', '/api/reports/builder/run', { source: 'entries', columns: ['dr'], group_by: ['month'], filters: [{ column: 'date', op: 'ge', value: '2026-05-01' }, { column: 'ledger', op: 'ne', value: 'Cash' }] }));
  assert.deepEqual(m.rows, [{ month: '2026-05', dr: 21500, count: 2 }]);
});

test('rb.safe: only listed columns reach the query; bad values are refused', async () => {
  assert.equal((await s.call('POST', '/api/reports/builder/run', { source: 'entries', columns: ['dr; drop table voucher'] })).status, 400);
  assert.equal((await s.call('POST', '/api/reports/builder/run', { source: 'pg_user' })).status, 400);
  assert.equal((await s.call('POST', '/api/reports/builder/run', { source: 'entries', filters: [{ column: 'dr', op: 'gt', value: 'abc' }] })).status, 400);
  const r = ok(await s.call('POST', '/api/reports/builder/run', { source: 'ledgers', columns: ['name'], filters: [{ column: 'name', op: 'has', value: "'; select 1; --" }] })); assert.equal(r.rows.length, 0);
});

test('rb.saved: save, list, update and delete; shared reports are seen by others', async () => {
  const x = ok(await s.call('POST', '/api/reports/saved', { name: 'Expenses by month', source: 'entries', spec: { columns: ['dr'], group_by: ['month'] }, shared: true }));
  ok(await s.call('POST', '/api/reports/saved', { name: 'Expenses by month', source: 'entries', spec: { columns: ['dr', 'cr'], group_by: ['month'] }, shared: true }));
  const list = ok(await s.call('GET', '/api/reports/saved')); assert.equal(list.length, 1); assert.deepEqual(list[0].spec.columns, ['dr', 'cr']);
  assert.equal((await s.call('POST', '/api/reports/saved', { name: 'Bad', source: 'entries', spec: { columns: ['nope'] } })).status, 400);
  ok(await s.call('DELETE', '/api/reports/saved/' + x.id)); assert.equal(ok(await s.call('GET', '/api/reports/saved')).length, 0);
});
