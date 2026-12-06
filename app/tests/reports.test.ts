// Books and statements tie out: a small set of books with known answers.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const P = { from: '2026-04-01', to: '2026-06-30' };
before(async () => {
  S = await signedIn('owner');
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { const r = await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra }); assert.equal(r.status, 200, JSON.stringify(r.body)); id[k] = r.body.id; };
  await mk('cap', 'Owner Capital', 'cap', { opening: 100000, opening_dc: 'Cr' });
  await mk('cash', 'Cash Box', 'cash', { opening: 100000, opening_dc: 'Dr' });
  await mk('bank', 'SBI Current', 'bank');
  await mk('cust', 'Rao and Sons', 'sd', { party_type: 'customer' });
  await mk('supp', 'Shree Cements', 'sc', { party_type: 'supplier' });
  await mk('rent', 'Shop Rent', 'ie');
  id.sales = await S.ledger('sales'); id.pur = await S.ledger('purchase');
  const V = async (type: string, date: string, lines: any[]) => { const r = await S.call('POST', '/api/vouchers', { type, date, lines }); assert.equal(r.status, 200, JSON.stringify(r.body)); };
  await V('purchase', '2026-04-10', [{ ledger_id: id.pur, dr: 60000 }, { ledger_id: id.supp, cr: 60000 }]);
  await V('sales', '2026-05-05', [{ ledger_id: id.cust, dr: 90000 }, { ledger_id: id.sales, cr: 90000 }]);
  await V('receipt', '2026-05-20', [{ ledger_id: id.bank, dr: 50000 }, { ledger_id: id.cust, cr: 50000 }]);
  await V('payment', '2026-06-01', [{ ledger_id: id.rent, dr: 10000 }, { ledger_id: id.cash, cr: 10000 }]);
  await V('payment', '2026-07-01', [{ ledger_id: id.rent, dr: 999 }, { ledger_id: id.cash, cr: 999 }]); // after the period
  await S.db.query(`insert into company_setting (company_id, key, value) values ($1, 'acc.closing_stock', '{"2026-06-30": 15000}')
    on conflict (company_id, key) do update set value = excluded.value`, [S.company]);
});
after(async () => { await S.done(); });
const q = (u: string) => `${u}?from=${P.from}&to=${P.to}`;

test('rep.daybook: lists the vouchers of the period with equal debit and credit totals', async () => {
  const r = (await S.call('GET', q('/api/reports/daybook'))).body;
  assert.equal(r.totals.count, 4); assert.equal(r.totals.debit, 210000); assert.equal(r.totals.credit, 210000);
});

test('rep.ledger: opening, entries with running balance, and closing', async () => {
  const r = (await S.call('GET', q('/api/reports/ledger/' + id.cash))).body;
  assert.equal(r.opening, 100000); assert.equal(r.entries.length, 1);
  assert.equal(r.entries[0].particulars, 'Shop Rent'); assert.equal(r.entries[0].balance, 90000); assert.equal(r.closing, 90000);
  const c = (await S.call('GET', q('/api/reports/ledger/' + id.cust))).body;
  assert.deepEqual(c.entries.map((e: any) => e.balance), [90000, 40000]);
});

test('rep.tb: trial balance totals agree (debit = credit) and opening balances agree', async () => {
  const r = (await S.call('GET', q('/api/reports/trial-balance'))).body;
  assert.equal(r.totals.closingDr, 250000); assert.equal(r.totals.closingCr, 250000);
  assert.equal(r.totals.debit, r.totals.credit); assert.equal(r.totals.openingDifference, 0);
});

test('rep.pl: Schedule III profit and loss with change in inventories from the closing stock entered', async () => {
  const r = (await S.call('GET', q('/api/reports/profit-loss'))).body;
  const head = (k: string) => r.heads.find((x: any) => x.key === k).amount;
  assert.equal(head('rev'), 90000); assert.equal(head('pur'), 60000); assert.equal(head('oe'), 10000);
  assert.equal(r.stock.closing, 15000); assert.equal(r.stock.change, -15000);
  assert.equal(r.grossProfit, 45000); assert.equal(r.profit, 35000);
});

test('rep.bs: balance sheet balances and its profit equals the profit and loss account', async () => {
  const r = (await S.call('GET', '/api/reports/balance-sheet?to=' + P.to)).body;
  const head = (k: string) => r.heads.find((x: any) => x.key === k).amount;
  assert.equal(r.assets, 195000); assert.equal(r.liabilities, 195000); assert.equal(r.difference, 0);
  assert.equal(head('equity'), 100000); assert.equal(head('reserves'), 35000); assert.equal(head('tp'), 60000);
  assert.equal(head('invt'), 15000); assert.equal(head('tr'), 40000); assert.equal(head('cash'), 140000);
  const pl = (await S.call('GET', q('/api/reports/profit-loss'))).body;
  assert.equal(r.profit, pl.profit);
});

test('rep.bs: an opening balance difference shows as a difference, not hidden', async () => {
  await S.call('POST', '/api/ledgers', { name: 'Old Deposit', group_id: await S.group('dep'), opening: 5000, opening_dc: 'Dr' });
  const r = (await S.call('GET', '/api/reports/balance-sheet?to=' + P.to)).body;
  assert.equal(r.openingDifference, 5000); assert.equal(r.difference, 5000);
});

test('rep.cashflow: cash flow (indirect method) ties to the change in cash and bank', async () => {
  const r = (await S.call('GET', q('/api/reports/cash-flow'))).body;
  // cash 1,00,000 → 90,000; bank 0 → 50,000
  assert.equal(r.cashOpen, 100000); assert.equal(r.cashClose, 140000); assert.equal(r.net, 40000); assert.equal(r.difference, 0);
  assert.equal(r.profit, 35000);
  const wc = Object.fromEntries(r.operating.workingCapital.map((l: any) => [l.label, l.amount]));
  assert.equal(wc['(Increase) / decrease in trade receivables'], -40000); assert.equal(wc['(Increase) / decrease in inventories'], -15000);
  assert.equal(wc['Increase / (decrease) in trade payables'], 60000);
  assert.equal(r.operating.total, 40000);
});

test('rep.ratios: ratios come from the same balance sheet and profit and loss', async () => {
  const r = (await S.call('GET', q('/api/reports/ratios'))).body;
  const v = (n: string) => r.ratios.find((x: any) => x.name === n).value;
  assert.equal(v('Current ratio'), Math.round(200000 / 60000 * 100) / 100);   // CA 2,00,000 (cash+bank 1,40,000 + debtors 40,000 + stock 15,000 + deposit 5,000) ÷ CL 60,000
  assert.equal(v('Gross profit margin'), 50);                                  // 45,000 ÷ 90,000
  assert.equal(v('Debtor days'), Math.round(40000 / 90000 * 91));
});
