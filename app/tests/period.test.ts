// Lock date, closing stock and year-end close.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>; let A: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
before(async () => {
  S = await signedIn('owner', 'pvt_ltd', '2025-04-01');
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = (await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).body.id; };
  await mk('cap', 'Capital', 'cap', { opening: 50000, opening_dc: 'Cr' });
  await mk('cash', 'Till', 'cash', { opening: 30000, opening_dc: 'Dr' });
  await mk('stock', 'Opening Stock', 'stock', { opening: 20000, opening_dc: 'Dr' });
  await mk('cust', 'Walk-in', 'sd');
  id.sales = await S.ledger('sales'); id.pur = await S.ledger('purchase');
  const V = (type: string, date: string, l: any[]) => S.call('POST', '/api/vouchers', { type, date, lines: l });
  await V('purchase', '2025-05-01', [{ ledger_id: id.pur, dr: 10000 }, { ledger_id: id.cash, cr: 10000 }]);
  await V('sales', '2025-08-01', [{ ledger_id: id.cash, dr: 25000 }, { ledger_id: id.sales, cr: 25000 }]);
});
after(async () => { await S.done(); await A?.done(); });

test('acc.lock: owner and accountant can lock; only the owner can move the lock back', async () => {
  assert.equal((await S.call('PUT', '/api/period/lock', { lock_date: '2025-06-30' })).status, 200);
  assert.equal((await S.call('GET', '/api/period')).body.lockDate, '2025-06-30');
  assert.equal((await S.call('POST', '/api/vouchers', { type: 'payment', date: '2025-06-10', lines: [{ ledger_id: id.pur, dr: 1 }, { ledger_id: id.cash, cr: 1 }] })).status, 409);
  A = await signedIn('accountant');
  // accountant of another test company cannot unlock in theirs once locked either
  await A.call('PUT', '/api/period/lock', { lock_date: '2026-05-31' });
  assert.equal((await A.call('PUT', '/api/period/lock', { lock_date: '2026-04-30' })).status, 403);
  assert.equal((await S.call('PUT', '/api/period/lock', { lock_date: '' })).status, 200);
});

test('acc.lock: closing stock cannot be changed inside a locked period', async () => {
  await S.call('PUT', '/api/period/lock', { lock_date: '2025-06-30' });
  assert.equal((await S.call('PUT', '/api/period/closing-stock', { date: '2025-06-30', value: 5 })).status, 409);
  assert.equal((await S.call('PUT', '/api/period/closing-stock', { date: '2025-09-30', value: 21000 })).status, 200);
  assert.deepEqual((await S.call('GET', '/api/period')).body.closingStock, [{ date: '2025-09-30', value: 21000 }]);
  await S.call('PUT', '/api/period/lock', { lock_date: '' });
});

test('acc.yearend: the year cannot close until checks pass (closing stock, drafts)', async () => {
  const fy = (await S.call('GET', '/api/period')).body.years[0];
  await S.call('POST', '/api/vouchers', { type: 'journal', date: '2025-10-01', status: 'draft', lines: [{ ledger_id: id.pur, dr: 5 }] });
  const chk = (await S.call('GET', '/api/period/year-end/' + fy.id)).body.checks;
  assert.equal(chk.find((c: any) => c.key === 'stock').ok, false); assert.equal(chk.find((c: any) => c.key === 'drafts').ok, false);
  const r = await S.call('POST', `/api/period/year-end/${fy.id}/close`);
  assert.equal(r.status, 409); assert.match(r.body.error, /closing stock/);
});

test('acc.yearend: closing carries stock forward, opens the next year, locks the old one; balance sheet still balances', async () => {
  const P = (await S.call('GET', '/api/period')).body; const fy = P.years[0];
  const drafts = (await S.call('GET', '/api/vouchers?status=draft')).body;
  for (const d of drafts) await S.call('DELETE', '/api/vouchers/' + d.id);
  await S.call('PUT', '/api/period/closing-stock', { date: fy.ends_on, value: 26000 });
  const pl = (await S.call('GET', `/api/reports/profit-loss?from=${fy.starts_on}&to=${fy.ends_on}`)).body;
  assert.equal(pl.profit, 25000 - 10000 - (20000 - 26000)); // 21,000
  const bsOld = (await S.call('GET', '/api/reports/balance-sheet?to=' + fy.ends_on)).body;
  const r = await S.call('POST', `/api/period/year-end/${fy.id}/close`);
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.opened, 'FY 2026-27'); assert.equal(r.body.stockCarried, 6000);
  const after = (await S.call('GET', '/api/period')).body;
  assert.equal(after.years[0].status, 'closed'); assert.equal(after.lockDate, fy.ends_on);
  // new year starts with the same net worth; stock opens at 26,000
  const bsNew = (await S.call('GET', '/api/reports/balance-sheet?to=2026-04-01')).body;
  assert.equal(bsNew.difference, 0); assert.equal(bsNew.assets, bsOld.assets);
  assert.equal(bsNew.heads.find((x: any) => x.key === 'invt').amount, 26000);
  assert.equal(bsNew.heads.find((x: any) => x.key === 'reserves').amount, 21000);
  // the closed year refuses new vouchers
  assert.equal((await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-03-01', lines: [{ ledger_id: id.pur, dr: 1 }, { ledger_id: id.cash, cr: 1 }] })).status, 400);
  assert.equal((await S.call('PUT', '/api/period/lock', { lock_date: '2025-12-31' })).status, 409);
});

test('acc.yearend: a year that has not ended yet cannot be closed', async () => {
  const fy = (await S.call('GET', '/api/period')).body.years.find((y: any) => y.status === 'open');
  const chk = (await S.call('GET', '/api/period/year-end/' + fy.id)).body.checks;
  assert.equal(chk.find((c: any) => c.key === 'ended').ok, false);
  assert.equal((await S.call('POST', `/api/period/year-end/${fy.id}/close`)).status, 409);
});

test('acc.comparatives: balance sheet and P&L show the previous year beside this one (Schedule III)', async () => {
  const bs = (await S.call('GET', '/api/reports/balance-sheet?to=2026-06-30')).body;
  assert.equal(bs.previous.asOn, '2026-03-31');
  assert.equal(bs.previous.assets, 30000 + 25000 - 10000 + 26000 - 20000 + 20000);   // cash 45,000 + stock 26,000
  assert.equal(bs.previous.heads.invt, 26000); assert.equal(bs.previous.heads.reserves, 21000);
  const pl = (await S.call('GET', '/api/reports/profit-loss?from=2026-04-01&to=2027-03-31')).body;
  assert.equal(pl.previous.from, '2025-04-01'); assert.equal(pl.previous.to, '2026-03-31'); assert.equal(pl.previous.profit, 21000);
  assert.equal(pl.previous.ledgers['rev|Sales'], 25000);
  // books that start this year have no comparatives
  const A2 = await signedIn('accountant');
  assert.equal((await A2.call('GET', '/api/reports/balance-sheet?to=2026-06-30')).body.previous, undefined);
  await A2.done();
});
