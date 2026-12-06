// Exception reports find the problems a CA looks for.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
before(async () => {
  S = await signedIn('accountant');
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { const r = await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra }); assert.equal(r.status, 200, JSON.stringify(r.body)); id[k] = r.body.id; };
  await mk('till', 'Shop Cash', 'cash', { opening: 5000, opening_dc: 'Dr' });
  await mk('cust', 'Kumar Stores', 'sd', { gst_treatment: 'regular', state_code: '27' });
  await mk('supp', 'Deccan Paper', 'sc', { state_code: '27' });
  await mk('rep', 'Repairs', 'ie');
  id.sales = await S.ledger('sales');
  const V = async (type: string, date: string, l: any[], extra: any = {}) => { const r = await S.call('POST', '/api/vouchers', { type, date, lines: l, ...extra }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  await V('payment', '2026-04-03', [{ ledger_id: id.rep, dr: 12000 }, { ledger_id: id.till, cr: 12000 }]);                     // cash negative, cash > 10,000
  await V('receipt', '2026-04-05', [{ ledger_id: id.till, dr: 250000 }, { ledger_id: id.cust, cr: 250000 }]);                 // cash ≥ 2 lakh; customer in credit
  await V('journal', '2026-04-06', [{ ledger_id: id.rep, dr: 100 }, { ledger_id: id.supp, cr: 100 }]);                       // no narration
  await V('journal', '2026-04-06', [{ ledger_id: id.rep, dr: 100 }, { ledger_id: id.supp, cr: 100 }], { narration: 'again' }); // duplicate
});
after(async () => { await S.done(); });

test('acc.exceptions: finds negative cash, large cash dealings, GST gaps, wrong-side parties, missing narration and duplicates', async () => {
  const r = (await S.call('GET', '/api/reports/exceptions?from=2026-04-01&to=2026-04-30')).body;
  const k = (key: string) => r.checks.find((c: any) => c.key === key).items;
  assert.equal(k('negcash').length, 1); assert.equal(k('negcash')[0].date, '2026-04-03');
  assert.equal(k('cash10k').length, 1); assert.equal(k('cash2l').length, 1);
  assert.equal(k('gstin')[0].label, 'Kumar Stores');
  assert.equal(k('wrongside')[0].label, 'Kumar Stores');
  assert.equal(k('narration').length, 1); assert.equal(k('dupes').length, 1);
  assert.equal(k('gaps').length, 0); assert.equal(k('opening').length, 1);   // the 5,000 cash opening has no matching credit
});
