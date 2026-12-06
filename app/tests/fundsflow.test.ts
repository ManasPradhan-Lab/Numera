// Funds flow statement: sources less uses equals the change in working capital.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
before(async () => {
  S = await signedIn('accountant');
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { const r = await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra }); assert.equal(r.status, 200, JSON.stringify(r.body)); id[k] = r.body.id; };
  await mk('cap', 'Owner Capital', 'cap', { opening: 100000, opening_dc: 'Cr' }); await mk('cash', 'Main Cash', 'cash', { opening: 100000, opening_dc: 'Dr' });
  await mk('fa', 'Machinery', 'fa'); await mk('loan', 'SBI Term Loan', 'sec'); await mk('dep', 'Depreciation', 'ie'); await mk('supp', 'Mehta Steel', 'sc');
  id.sales = await S.ledger('sales'); id.pur = await S.ledger('purchase');
  const V = async (type: string, date: string, l: any[]) => { const r = await S.call('POST', '/api/vouchers', { type, date, lines: l }); assert.equal(r.status, 200, JSON.stringify(r.body)); };
  await V('payment', '2026-05-01', [{ ledger_id: id.fa, dr: 40000 }, { ledger_id: id.cash, cr: 40000 }]);
  await V('receipt', '2026-05-02', [{ ledger_id: id.cash, dr: 50000 }, { ledger_id: id.loan, cr: 50000 }]);
  await V('sales', '2026-06-01', [{ ledger_id: id.cash, dr: 30000 }, { ledger_id: id.sales, cr: 30000 }]);
  await V('purchase', '2026-06-02', [{ ledger_id: id.pur, dr: 10000 }, { ledger_id: id.supp, cr: 10000 }]);
  await V('journal', '2026-09-30', [{ ledger_id: id.dep, dr: 4000 }, { ledger_id: id.fa, cr: 4000 }]);
});
after(async () => { await S.done(); });

test('acc.fundsflow: funds from operations add back depreciation; sources less uses equal the working capital change', async () => {
  const r = (await S.call('GET', '/api/reports/funds-flow?from=2026-04-01&to=2026-12-31')).body;
  assert.deepEqual(r.sources.map((x: any) => [x.label, x.amount]), [['Funds from operations', 20000], ['Long-term borrowings raised', 50000]]);
  assert.deepEqual(r.uses.map((x: any) => [x.label, x.amount]), [['Fixed assets bought', 40000]]);
  assert.equal(r.workingCapital.opening, 100000); assert.equal(r.workingCapital.closing, 130000);   // cash 1,40,000 less creditor 10,000
  assert.equal(r.net, 30000); assert.equal(r.difference, 0);
});
