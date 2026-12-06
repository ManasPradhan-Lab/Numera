// PLT-20 split company by year: a new company from the next year with balances, pending bills and stock carried; same figures.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => {
  S = await signedIn('owner', 'pvt_ltd', '2025-04-01');
  id.cap = ok(await S.call('POST', '/api/ledgers', { name: 'Sp Capital', group_id: await S.group('cap'), opening: 500000, opening_dc: 'Cr' })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'Sp Bank', group_id: await S.group('bank'), opening: 500000, opening_dc: 'Dr' })).id;
  id.cust = ok(await S.call('POST', '/api/ledgers', { name: 'Sp Customer', group_id: await S.group('sd'), is_bill_wise: true, credit_days: 30 })).id;
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Sp Supplier', group_id: await S.group('sc'), is_bill_wise: true, credit_days: 45 })).id;
  id.rent = ok(await S.call('POST', '/api/ledgers', { name: 'Sp Rent', group_id: await S.group('ie') })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'Sp Widget', uqc: 'NOS', hsn: '8481', gst_rate: 18 })).id;
});
after(async () => { await S.done(); });

const figures = async (on: string) => {
  const tb = ok(await S.call('GET', `/api/reports/trial-balance?from=2026-04-01&to=${on}`));
  const rows = (tb.ledgers ?? tb.rows).filter((r: any) => Math.abs(r.closing) > 0.004 && (r.nature === 'A' || r.nature === 'L') && (r.name ?? r.ledger) !== 'Profit & Loss A/c' && r.name !== 'Opening Bills Carried' && r.ledger !== 'Opening Bills Carried');
  const bs = ok(await S.call('GET', `/api/reports/balance-sheet?to=${on}`));
  const pl = ok(await S.call('GET', `/api/reports/profit-loss?from=2026-04-01&to=${on}`));
  const ar = ok(await S.call('GET', `/api/reports/outstanding?side=receivable&to=${on}`));
  const ap = ok(await S.call('GET', `/api/reports/outstanding?side=payable&to=${on}`));
  const st = ok(await S.call('GET', `/api/stock/summary?to=${on}`));
  return { tb: Object.fromEntries(rows.map((r: any) => [r.name ?? r.ledger, Math.round(r.closing * 100) / 100])), assets: bs.assets, diff: bs.difference, profit: pl.profit,
    ar: ar.parties.map((p: any) => [p.name, p.items.map((i: any) => [i.bill, i.due, i.amount])]), ap: ap.parties.map((p: any) => [p.name, p.items.map((i: any) => [i.bill, i.amount])]),
    stock: st.rows.filter((r: any) => r.qty).map((r: any) => [r.name, r.qty, r.value]) };
};

test('split: refused before the year is closed; then the new company carries balances, bills and stock and shows the same figures', async () => {
  const buy = ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2025-06-01', party_id: id.sup, ref_no: 'SUP-11', lines: [{ item_id: id.item, qty: 100, rate: 500 }] }));
  const sale = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-02-15', party_id: id.cust, lines: [{ item_id: id.item, qty: 40, rate: 900 }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-03-10', lines: [{ ledger_id: id.bank, dr: 10000 }, { ledger_id: id.cust, cr: 10000, bills: [{ ref_type: 'against', bill_name: sale.number, amount: 10000 }] }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-03-20', lines: [{ ledger_id: id.rent, dr: 15000 }, { ledger_id: id.bank, cr: 15000 }] }));
  const plan0 = ok(await S.call('GET', '/api/company/split?at=2026-03-31')).plan;
  assert.equal(plan0.ready, false);
  assert.equal((await S.call('POST', '/api/company/split', { at: '2026-03-31' })).status, 409);
  // close 2025-26 with closing stock at the stock summary value
  const fy = ok(await S.call('GET', '/api/period')).years[0];
  const sv = ok(await S.call('GET', '/api/stock/summary?to=2026-03-31')).total;
  ok(await S.call('PUT', '/api/period/closing-stock', { date: fy.ends_on, value: sv }));
  ok(await S.call('POST', `/api/period/year-end/${fy.id}/close`));
  // next year: part of the old sale collected, part of the old purchase paid, a new sale
  ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-04-20', lines: [{ ledger_id: id.bank, dr: 20000 }, { ledger_id: id.cust, cr: 20000, bills: [{ ref_type: 'against', bill_name: sale.number, amount: 20000 }] }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-04-25', lines: [{ ledger_id: id.sup, dr: 30000, bills: [{ ref_type: 'against', bill_name: 'SUP-11', amount: 30000 }] }, { ledger_id: id.bank, cr: 30000 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-05', party_id: id.cust, lines: [{ item_id: id.item, qty: 10, rate: 950 }] }));
  const before = await figures('2026-09-30');
  const nOld = (await S.db.query('select count(*)::int n from voucher where company_id = $1', [S.company])).rows[0].n;
  const plan = ok(await S.call('GET', '/api/company/split?at=2026-03-31')).plan; assert.equal(plan.ready, true, JSON.stringify(plan.checks)); assert.equal(plan.name, 'Api Test Co (from FY 2026-27)');
  const r = ok(await S.call('POST', '/api/company/split', { at: '2026-03-31' }));
  assert.equal(r.starts, '2026-04-01'); assert.equal(r.bills, 2); assert.equal(r.stock_lines, 1);
  assert.equal((await S.call('POST', '/api/company/split', { at: '2026-03-31' })).status, 409);   // name taken
  // the old company is unchanged
  assert.equal((await S.db.query('select count(*)::int n from voucher where company_id = $1', [S.company])).rows[0].n, nOld);
  ok(await S.call('POST', '/api/session/company', { company_id: r.company_id }));
  assert.equal((await S.db.query('select count(*)::int n from voucher where company_id = $1 and date < $2', [r.company_id, '2026-04-01'])).rows[0].n, 0);
  const after = await figures('2026-09-30');
  assert.deepEqual(after.tb, before.tb); assert.equal(after.assets, before.assets); assert.equal(after.diff, 0); assert.equal(after.profit, before.profit);
  assert.deepEqual(after.ar, before.ar); assert.deepEqual(after.ap, before.ap); assert.deepEqual(after.stock, before.stock);
  // a later receipt against the carried bill works and settles it (ids are new in the new company)
  const L = async (n: string) => (await S.db.query('select id from ledger where company_id = $1 and name = $2', [r.company_id, n])).rows[0].id;
  const nb = await L('Sp Bank'), nc = await L('Sp Customer');
  const left = after.ar.find((x: any) => x[0] === 'Sp Customer')[1].find((i: any) => i[0] === sale.number)[2];
  ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-10-01', lines: [{ ledger_id: nb, dr: left }, { ledger_id: nc, cr: left, bills: [{ ref_type: 'against', bill_name: sale.number, amount: left }] }] }));
  const ar2 = ok(await S.call('GET', '/api/reports/outstanding?side=receivable&to=2026-10-01')).parties.find((p: any) => p.name === 'Sp Customer');
  assert.ok(!ar2 || !ar2.items.some((i: any) => i.bill === sale.number));
  assert.equal((await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-03-15', lines: [{ ledger_id: nb, dr: 1 }, { ledger_id: nc, cr: 1 }] })).status, 400);   // before its books
  ok(await S.call('POST', '/api/session/company', { company_id: S.company }));
});
