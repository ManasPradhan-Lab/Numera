// ACC-23: reports with and without held (optional) entries; the books stay as they are.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>; const id: Record<string, string> = {};
before(async () => {
  S = await signedIn('owner');
  const L = async (name: string, g: string, extra: any = {}) => (await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).body.id;
  id.cash = await L('Cash Box', 'cash', { opening: 50000, opening_dc: 'Dr' }); id.cap = await L('Capital', 'cap', { opening: 50000, opening_dc: 'Cr' }); id.rent = await L('Rent', 'ie');
  const V = async (date: string, amt: number, extra: any = {}) => { const r = await S.call('POST', '/api/vouchers', { type: 'payment', date, lines: [{ ledger_id: id.rent, dr: amt }, { ledger_id: id.cash, cr: amt }], ...extra }); assert.equal(r.status, 200, JSON.stringify(r.body)); };
  await V('2026-05-01', 10000); await V('2026-05-10', 4000, { is_optional: true }); // a provisional rent entry
});
after(async () => { await S.done(); });
const q = '?from=2026-04-01&to=2026-06-30';

test('whatif.pl: the held entry is listed but left out; with held=1 profit includes it', async () => {
  const books = (await S.call('GET', '/api/reports/profit-loss' + q)).body; assert.equal(books.profit, -10000); assert.equal(books.heldEntries.length, 1);
  assert.deepEqual(books.whatIf, { booksProfit: -10000, withHeldProfit: -14000 }); assert.equal(books.held, false);
  const w = (await S.call('GET', '/api/reports/profit-loss' + q + '&held=1')).body; assert.equal(w.profit, -14000); assert.equal(w.held, true);
});

test('whatif.tb_bs: trial balance and balance sheet stay balanced with and without held entries', async () => {
  for (const h of ['', '&held=1']) {
    const tb = (await S.call('GET', '/api/reports/trial-balance' + q + h)).body; assert.equal(tb.totals.closingDr, tb.totals.closingCr);
    assert.equal(tb.ledgers.find((r: any) => r.ledger_id === id.cash).closing, h ? 36000 : 40000);
    const bs = (await S.call('GET', '/api/reports/balance-sheet?to=2026-06-30' + h)).body; assert.equal(bs.difference, 0); assert.equal(bs.held, !!h);
  }
  // Nothing was posted: the books still leave the held entry out.
  assert.equal((await S.call('GET', '/api/reports/profit-loss' + q)).body.profit, -10000);
});
