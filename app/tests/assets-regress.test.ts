// Regression (6 Dec 2026): opening asset sold before any depreciation run; asset linked to an existing entry.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let s: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
let cash = '', furn = '', off = '';
before(async () => {
  s = await signedIn('owner'); cash = await s.ledger('cash');
  const k = ok(await s.call('GET', '/api/assets/classes'));
  furn = k.find((x: any) => x.code === 'FURN').id; off = k.find((x: any) => x.code === 'OFF').id;
});
after(async () => { await s.done(); });

test('fa.regress: opening asset sold with no run is depreciated only from the books start', async () => {
  const a = ok(await s.call('POST', '/api/assets', { name: 'Old Counter', class_id: furn, bought_on: '2022-04-01', cost: 100000, opening_dep: 38000, pay: { mode: 'opening' } }));
  const d = ok(await s.call('POST', `/api/assets/${a.id}/dispose`, { date: '2026-10-01', sale_value: 50000, ledger_id: cash }));
  assert.equal(d.depreciation, 4763.01);   // 95,000 / 10 years x 183 days / 365, from 1-4-2026
  assert.equal(d.profit, -7236.99);
});

test('fa.regress: an existing entry can only cover what it put into fixed asset accounts', async () => {
  const a = ok(await s.call('POST', '/api/assets', { name: 'Printer', class_id: off, bought_on: '2026-05-01', cost: 30000, pay: { mode: 'bank', ledger_id: cash } }));
  const twice = await s.call('POST', '/api/assets', { name: 'AC', class_id: off, bought_on: '2026-05-01', cost: 42000, pay: { mode: 'existing', voucher_number: a.voucher } });
  assert.equal(twice.status, 400); assert.match(twice.body.error, /already used by FA/);
  const v = ok(await s.call('POST', '/api/vouchers', { type: 'payment', date: '2026-05-02', lines: [{ ledger_id: await s.ledger('cash'), cr: 500 }, { ledger_id: (ok(await s.call('GET', '/api/ledgers')) as any[]).find(l => l.group_code === 'ie' || l.group_code === 'de')!.id, dr: 500 }] }));
  const noFa = await s.call('POST', '/api/assets', { name: 'Fan', class_id: off, bought_on: '2026-05-02', cost: 500, pay: { mode: 'existing', voucher_number: v.number } });
  assert.equal(noFa.status, 400); assert.match(noFa.body.error, /does not put anything/);
});

test('rb.regress: entries in the Profit & Loss A/c (no group) are kept; "is not" keeps blanks', async () => {
  ok(await s.call('POST', '/api/vouchers', { type: 'journal', date: '2026-06-01', narration: 'P&L test', lines: [{ ledger_id: await s.ledger('pl'), dr: 350 }, { ledger_id: cash, cr: 350 }] }));
  const all = ok(await s.call('POST', '/api/reports/builder/run', { source: 'entries', columns: ['ledger', 'dr', 'cr'] }));
  assert.equal(all.totals.dr, all.totals.cr); assert.ok(all.rows.some((r: any) => r.ledger === 'Profit & Loss A/c'));
  const ne = ok(await s.call('POST', '/api/reports/builder/run', { source: 'entries', columns: ['party', 'dr'], filters: [{ column: 'party', op: 'ne', value: 'ZZZ none' }] }));
  assert.equal(ne.rows.length, all.rows.length);
  const lg = ok(await s.call('POST', '/api/reports/builder/run', { source: 'ledgers', columns: ['name', 'closing'] }));
  assert.equal(lg.totals.closing, 0);
});
