// Regression (BUG-21): a held purchase bill in the what-if view also brings its goods into closing stock, so profit falls only by
// what was not left in stock; the balance sheet stays balanced and the books view is unchanged.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => { S = await signedIn('owner'); });
after(async () => { await S.done(); });

test('whatif.regress: held purchase bill counts its stock in the what-if closing stock', async () => {
  const sup = ok(await S.call('POST', '/api/ledgers', { name: 'Bracket Supplier', group_id: await S.group('sc'), state_code: '27' })).id;
  const item = ok(await S.call('POST', '/api/items', { name: 'Steel Bracket', hsn: '7326', uqc: 'NOS', gst_rate: 18 })).id;
  ok(await S.call('POST', '/api/approval-rules', { doc_type: 'purchase', min_amount: 1, approver_role: 'owner', levels: 1 }));
  const b = ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-08-10', party_id: sup, ref_no: 'SB-1', lines: [{ item_id: item, qty: 50, rate: 100 }] }));
  assert.equal(b.approval, 'pending');
  const books = ok(await S.call('GET', '/api/reports/profit-loss?from=2026-04-01&to=2027-03-31'));
  const wi = ok(await S.call('GET', '/api/reports/profit-loss?from=2026-04-01&to=2027-03-31&held=1'));
  assert.equal(books.stock.closing, 0); assert.equal(wi.stock.closing, 5000);
  assert.equal(wi.whatIf.withHeldProfit, wi.whatIf.booksProfit);          // bought and still in stock: no effect on profit
  const bs = ok(await S.call('GET', '/api/reports/balance-sheet?to=2027-03-31&held=1')); assert.equal(bs.difference, 0);
  assert.equal(bs.heads.find((h: any) => h.key === 'invt').amount, 5000);
  assert.equal(ok(await S.call('GET', '/api/stock/summary?to=2027-03-31')).total, 0);   // books: the held bill moves no stock
});
