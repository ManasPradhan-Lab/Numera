// FA-01/02: asset register, Companies Act depreciation by the day, sale with loss, schedule, Income-tax blocks.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { depFor } from '../server/src/routes/assets.ts';

let s: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
let cash = '', comp = '', furn = '', pc = '';
before(async () => {
  s = await signedIn('owner'); cash = await s.ledger('cash');
  const k = ok(await s.call('GET', '/api/assets/classes')); assert.equal(k.length, 12);
  comp = k.find((x: any) => x.code === 'COMP').id; furn = k.find((x: any) => x.code === 'FURN').id;
  assert.equal(k.find((x: any) => x.code === 'COMP').life_years, 3); assert.equal(k.find((x: any) => x.code === 'COMP').it_rate, 40);
});
after(async () => { await s.done(); });

test('fa.depfor: straight line by the day; WDV rate from life and residual', () => {
  assert.equal(depFor({ cost: 60000, residual: 3000, life: 3, method: 'slm', put_to_use: '2026-04-01' }, 0, '2026-04-01', '2027-03-31'), 19000);
  const w = depFor({ cost: 100000, residual: 5000, life: 5, method: 'wdv', put_to_use: '2026-04-01' }, 0, '2026-04-01', '2027-03-31');
  assert.ok(Math.abs(w - 45072) < 2, String(w));
  assert.equal(depFor({ cost: 1000, residual: 50, life: 3, method: 'slm', put_to_use: '2026-04-01' }, 940, '2026-04-01', '2027-03-31'), 10);   // stops at residual
  assert.equal(depFor({ cost: 1000, residual: 0, life: null, method: 'slm', put_to_use: '2026-04-01' }, 0, '2026-04-01', '2027-03-31'), 0);    // land
});

test('fa.register: bought for cash, depreciation run, no second run for the same period', async () => {
  const a = ok(await s.call('POST', '/api/assets', { name: 'Dell Laptop', class_id: comp, bought_on: '2026-04-01', cost: 60000, location: 'Pune office', pay: { mode: 'bank', ledger_id: cash } }));
  pc = a.id; assert.equal(a.code, 'FA0001'); assert.match(a.voucher, /^PY\//);
  assert.equal((await s.call('POST', '/api/assets', { name: 'X', class_id: comp, bought_on: '2026-04-01', cost: 100, residual: 100 })).status, 400);
  const p = ok(await s.call('GET', '/api/assets/depreciation?to=2026-09-30')); assert.equal(p.preview.from, '2026-04-01'); assert.equal(p.preview.total, 9526.03);
  const r = ok(await s.call('POST', '/api/assets/depreciation', { to: '2026-09-30' })); assert.equal(r.amount, 9526.03); assert.match(r.voucher, /^JV\//);
  assert.equal((await s.call('POST', '/api/assets/depreciation', { to: '2026-09-30' })).status, 409);
  ok(await s.call('POST', `/api/assets/${pc}/move`, { date: '2026-10-05', to_location: 'Mumbai branch' }));
  const d = ok(await s.call('GET', `/api/assets/${pc}`)); assert.equal(d.acc_dep, 9526.03); assert.equal(d.book_value, 50473.97); assert.equal(d.moves.length, 1); assert.equal(d.location, 'Mumbai branch');
  const reg = ok(await s.call('GET', '/api/assets')); assert.equal(reg.totals.book_value, 50473.97);
});

test('fa.dispose: part-period depreciation, then loss on sale; schedule and tax block', async () => {
  assert.equal((await s.call('POST', `/api/assets/${pc}/dispose`, { date: '2026-09-15', sale_value: 1 , ledger_id: cash })).status, 409);   // before the last run
  const x = ok(await s.call('POST', `/api/assets/${pc}/dispose`, { date: '2026-12-01', sale_value: 45000, ledger_id: cash }));
  assert.equal(x.depreciation, 3175.34); assert.equal(x.profit, -2298.63); assert.match(x.voucher, /^RC\//);
  ok(await s.call('POST', '/api/assets', { name: 'Office Chairs', class_id: furn, bought_on: '2026-12-01', cost: 10000, pay: { mode: 'bank', ledger_id: cash } }));
  const sc = ok(await s.call('GET', '/api/assets/schedule?from=2026-04-01&to=2027-03-31'));
  const c = sc.rows.find((r: any) => r.code === 'COMP'); assert.equal(c.additions, 60000); assert.equal(c.deletions, 60000); assert.equal(c.dep_year, 12701.37); assert.equal(c.net_close, 0);
  const it = ok(await s.call('GET', '/api/assets/itblock?year=2026'));
  const b40 = it.blocks.find((b: any) => b.rate === 40), b10 = it.blocks.find((b: any) => b.rate === 10);
  assert.equal(b40.depreciation, 0); assert.equal(b40.short_term_loss, 15000);
  assert.equal(b10.additions_half, 10000); assert.equal(b10.depreciation, 500); assert.equal(b10.closing, 9500);
  ok(await s.call('PUT', '/api/assets/itblock/opening', { year: 2026, rate: 10, wdv: 20000 }));
  const it2 = ok(await s.call('GET', '/api/assets/itblock?year=2026')); assert.equal(it2.blocks.find((b: any) => b.rate === 10).depreciation, 2500);
  const nx = ok(await s.call('GET', '/api/assets/itblock?year=2027')); assert.equal(nx.blocks.find((b: any) => b.rate === 10).opening, 27500);
});
