// GSTINs, branches and number series.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const V = async (type: string, date: string, extra: any = {}) => {
  const lines = type === 'sales' ? [{ ledger_id: id.cust, dr: 100 }, { ledger_id: id.sales, cr: 100 }] : type === 'journal' ? [{ ledger_id: id.exp, dr: 100 }, { ledger_id: id.cust, cr: 100 }] : [{ ledger_id: id.exp, dr: 100 }, { ledger_id: id.cash, cr: 100 }];
  const r = await S.call('POST', '/api/vouchers', { type, date, lines, ...extra }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body;
};
before(async () => {
  S = await signedIn('owner', 'pvt_ltd', '2025-04-01');
  await S.db.query(`insert into fiscal_year (company_id, label, starts_on, ends_on) values ($1, 'FY 2026-27', '2026-04-01', '2027-03-31')`, [S.company]);
  id.cash = await S.ledger('cash'); id.sales = await S.ledger('sales');
  id.exp = (await S.call('POST', '/api/ledgers', { name: 'Travel', group_id: await S.group('ie') })).body.id;
  id.cust = (await S.call('POST', '/api/ledgers', { name: 'Iyer & Co', group_id: await S.group('sd') })).body.id;
});
after(async () => { await S.done(); });

test('acc.series: numbers restart every financial year', async () => {
  assert.equal((await V('payment', '2026-03-10')).number, 'PY/0001');
  assert.equal((await V('payment', '2026-03-11')).number, 'PY/0002');
  assert.equal((await V('payment', '2026-04-02')).number, 'PY/0001');
});

test('acc.series: {FY} in the prefix gives the year; longer than 16 characters is refused; next number never goes back', async () => {
  const list = (await S.call('GET', '/api/number-series')).body; const jv = list.find((s: any) => s.base_type === 'journal');
  assert.match((await S.call('PUT', '/api/number-series/' + jv.id, { prefix: 'JOURNALS/{FY}/', pad: 6 })).body.error, /at most 16/);
  assert.equal((await S.call('PUT', '/api/number-series/' + jv.id, { prefix: 'JV/{FY}/', pad: 4 })).status, 200);
  assert.equal((await V('journal', '2026-05-01')).number, 'JV/26-27/0001');
  assert.equal((await S.call('PUT', '/api/number-series/' + jv.id, { prefix: 'JV/{FY}/', pad: 4, next_no: 1 })).status, 409);
  assert.equal((await S.call('PUT', '/api/number-series/' + jv.id, { prefix: 'JV/{FY}/', pad: 4, next_no: 50 })).status, 200);
});

test('plat.multigstin: GSTINs of one company share a PAN; a branch takes its GSTIN and its own invoice series', async () => {
  const g1 = await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }); assert.equal(g1.status, 200, JSON.stringify(g1.body));
  assert.match((await S.call('POST', '/api/gst-registrations', { gstin: '29AAACX9999F1Z5', valid_from: '2025-04-01' })).body.error, /PAN/);
  const g2 = (await S.call('POST', '/api/gst-registrations', { gstin: '29AABCS1234F1Z3', valid_from: '2025-04-01' })).body;
  assert.match((await S.call('POST', '/api/branches', { code: 'BLR', name: 'Bengaluru', state_code: '27', gst_registration_id: g2.id })).body.error, /state/);
  const br = (await S.call('POST', '/api/branches', { code: 'BLR', name: 'Bengaluru', gst_registration_id: g2.id })).body;
  assert.equal(br.state_code, '29');
  const sales = (await S.call('GET', '/api/number-series')).body.find((s: any) => s.base_type === 'sales');
  assert.equal((await S.call('POST', '/api/number-series', { voucher_type_id: sales.voucher_type_id, branch_id: br.id, prefix: 'BLR/{FY}/', pad: 4 })).status, 200);
  const v = await V('sales', '2026-06-01', { branch_id: br.id });
  assert.equal(v.number, 'BLR/26-27/0001'); assert.equal(v.gst_registration_id, g2.id);
  assert.equal((await V('sales', '2026-06-01')).number, 'SI/0001');   // head office keeps the default series
});

test('plat.multigstin: only the owner changes company setup', async () => {
  const A = await signedIn('accountant');
  try { assert.equal((await A.call('POST', '/api/branches', { code: 'X', name: 'X' })).status, 403); } finally { await A.done(); }
});
