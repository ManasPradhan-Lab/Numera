// ACC-10 Budgets: monthly amounts per ledger or group, filled from last year, and budget vs actual.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const V = (type: string, date: string, lines: any[]) => S.call('POST', '/api/vouchers', { type, date, lines }).then(ok);
before(async () => {
  S = await signedIn('owner');
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('bank', 'Canara Bank 1001', 'bank'); await mk('rent', 'Shop Rent', 'ie'); await mk('power', 'Electricity', 'ie'); await mk('sales', 'Counter Sales', 'sales');
  await V('payment', '2026-04-05', [{ ledger_id: id.rent, dr: 25000 }, { ledger_id: id.bank, cr: 25000 }]);
  await V('payment', '2026-05-05', [{ ledger_id: id.rent, dr: 25000 }, { ledger_id: id.bank, cr: 25000 }]);
  await V('payment', '2026-05-09', [{ ledger_id: id.power, dr: 6000 }, { ledger_id: id.bank, cr: 6000 }]);
  await V('receipt', '2026-05-20', [{ ledger_id: id.bank, dr: 90000 }, { ledger_id: id.sales, cr: 90000 }]);
  id.fy = (await S.db.query(`select id from fiscal_year where company_id = $1 and '2026-05-01' between starts_on and ends_on`, [S.company])).rows[0].id;
});
after(async () => { await S.done(); });

test('budgets: set amounts, compare with actual; over budget is flagged for expenses', async () => {
  const b = ok(await S.call('POST', '/api/budgets', { name: 'Plan 2026-27', fiscal_year_id: id.fy }));
  assert.equal((await S.call('POST', '/api/budgets', { name: 'plan 2026-27', fiscal_year_id: id.fy })).status, 409);
  const ie = (await S.db.query(`select id from account_group where company_id = $1 and code = 'ie'`, [S.company])).rows[0].id;
  // A ledger amount outside the year, and a balance-sheet ledger, are refused.
  assert.equal((await S.call('PUT', `/api/budgets/${b.id}/lines`, { rows: [{ key: id.rent, months: { '2027-04': 1 } }] })).status, 400);
  assert.equal((await S.call('PUT', `/api/budgets/${b.id}/lines`, { rows: [{ key: id.bank, months: { '2026-04': 1 } }] })).status, 400);
  ok(await S.call('PUT', `/api/budgets/${b.id}/lines`, { rows: [{ key: id.rent, months: { '2026-04': 25000, '2026-05': 25000 } }, { key: id.sales, months: { '2026-04': 50000, '2026-05': 100000 } }] }));
  ok(await S.call('PUT', `/api/budgets/${b.id}/lines`, { rows: [{ key: 'g:' + ie, months: { '2026-05': 1000 } }] }));
  const g = ok(await S.call('GET', `/api/budgets/${b.id}/lines`));
  assert.equal(g.months.length, 12); assert.deepEqual(g.rows.find((r: any) => r.key === id.rent).months, { '2026-04': 25000, '2026-05': 25000 });
  const v = ok(await S.call('GET', `/api/budgets/${b.id}/variance?from=2026-04&to=2026-05`));
  const by = (n: string) => v.rows.find((r: any) => r.name === n);
  assert.deepEqual([by('Shop Rent').budget, by('Shop Rent').actual, by('Shop Rent').status], [50000, 50000, 'within']);
  assert.deepEqual([by('Counter Sales').actual, by('Counter Sales').status, by('Counter Sales').pct], [90000, 'short', 60]);
  const grp = v.rows.find((r: any) => r.name.endsWith('(group)')); assert.equal(grp.actual, 56000); assert.equal(grp.status, 'over');
  assert.deepEqual(v.totals.income, { budget: 150000, actual: 90000 });
  // Nothing last year to start from.
  assert.match((await S.call('POST', `/api/budgets/${b.id}/fill`, { pct: 10 })).body.error, /No income or expense entries last year/);
});
