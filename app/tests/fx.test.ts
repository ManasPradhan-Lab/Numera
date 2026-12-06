// Multi-currency: foreign-currency ledgers, rates, bills in the foreign currency and exchange difference.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
before(async () => {
  S = await signedIn('accountant');
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { const r = await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra }); assert.equal(r.status, 200, JSON.stringify(r.body)); id[k] = r.body.id; };
  await mk('acme', 'Acme Inc (USA)', 'sd', { currency: 'USD', is_bill_wise: true });
  await mk('exp', 'Export Sales', 'sales'); await mk('bank', 'HDFC Bank 7193', 'bank');
  for (const [d, r] of [['2026-05-01', 83], ['2026-05-31', 84.5], ['2026-06-15', 85]] as const)
    assert.equal((await S.call('PUT', '/api/fx/rates', { currency: 'USD', on_date: d, rate: r })).status, 200);
});
after(async () => { await S.done(); });

test('fx.rates: the rate on a date is the latest entered on or before it', async () => {
  assert.equal((await S.call('GET', '/api/fx/rate/USD?date=2026-05-20')).body.rate, 83);
  assert.equal((await S.call('GET', '/api/fx/rate/USD?date=2026-06-01')).body.rate, 84.5);
  assert.equal((await S.call('PUT', '/api/fx/rates', { currency: 'INR', on_date: '2026-05-01', rate: 1 })).status, 400);
});

test('fx.voucher: a foreign-currency party needs the amount and rate; rupees = amount x rate; bills kept in dollars', async () => {
  const bad = await S.call('POST', '/api/vouchers', { type: 'sales', date: '2026-05-10', lines: [{ ledger_id: id.acme, dr: 83000 }, { ledger_id: id.exp, cr: 83000 }] });
  assert.equal(bad.status, 400); assert.match(bad.body.error, /kept in USD/);
  const bad2 = await S.call('POST', '/api/vouchers', { type: 'sales', date: '2026-05-10', lines: [{ ledger_id: id.acme, dr: 1, fx: { currency: 'USD', amount: 1000, rate: 83 } }, { ledger_id: id.exp, cr: 83000, fx: { currency: 'USD', amount: 1000, rate: 83 } }] });
  assert.equal(bad2.status, 400); assert.match(bad2.body.error, /kept in rupees/);
  const v = await S.call('POST', '/api/vouchers', { type: 'sales', date: '2026-05-10', lines: [
    { ledger_id: id.acme, dr: 1, fx: { currency: 'USD', amount: 1000, rate: 83 }, bills: [{ ref_type: 'new', bill_name: 'EXP-01', amount: 1000 }] }, { ledger_id: id.exp, cr: 83000 }] });
  assert.equal(v.status, 200, JSON.stringify(v.body));
  const full = (await S.call('GET', '/api/vouchers/' + v.body.id)).body;
  assert.equal(full.lines[0].dr, 83000); assert.deepEqual(full.lines[0].fx, { currency: 'USD', amount: 1000, rate: 83 });
  const L = (await S.call('GET', `/api/reports/ledger/${id.acme}?from=2026-04-01&to=2026-05-31`)).body;
  assert.equal(L.closing, 83000); assert.deepEqual(L.fx, { currency: 'USD', opening: 0, closing: 1000 });
  const ch = await S.call('PUT', '/api/ledgers/' + id.acme, { name: 'Acme Inc (USA)', group_id: await S.group('sd'), currency: 'EUR', is_bill_wise: true });
  assert.equal(ch.status, 400); assert.match(ch.body.error, /cannot change/);
});

test('fx.revalue: month-end restates at the closing rate; settlement leaves the realised gain', async () => {
  const p = (await S.call('GET', '/api/fx/position?to=2026-05-31')).body;
  assert.deepEqual(p.rows.map((r: any) => [r.fx, r.inr, r.rate, r.value, r.diff]), [[1000, 83000, 84.5, 84500, 1500]]);
  const rv = await S.call('POST', '/api/fx/revalue', { date: '2026-05-31' });
  assert.equal(rv.status, 200, JSON.stringify(rv.body)); assert.equal(rv.body.gain, 1500);
  const again = await S.call('POST', '/api/fx/revalue', { date: '2026-05-31' });
  assert.equal(again.status, 400); assert.match(again.body.error, /Nothing to post/);
  // Receiving more dollars than the bill is refused; the full 1,000 at 85 is accepted although it is more rupees than booked.
  const rc = (usd: number) => S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-06-15', lines: [{ ledger_id: id.bank, dr: usd * 85 },
    { ledger_id: id.acme, cr: 1, fx: { currency: 'USD', amount: usd, rate: 85 }, bills: [{ ref_type: 'against', bill_name: 'EXP-01', amount: usd }] }] });
  const over = await rc(1200); assert.equal(over.status, 400); assert.match(over.body.error, /only USD 1000 is pending/);
  assert.equal((await rc(1000)).status, 200);
  assert.equal((await S.call('GET', `/api/ledgers/${id.acme}/pending-bills`)).body.length, 0);
  const q = (await S.call('GET', '/api/fx/position?to=2026-06-30')).body.rows[0];
  assert.equal(q.fx, 0); assert.equal(q.inr, -500); assert.equal(q.diff, 500);
  assert.equal((await S.call('POST', '/api/fx/revalue', { date: '2026-06-30' })).body.gain, 500);
  const tb = (await S.call('GET', '/api/reports/trial-balance?from=2026-04-01&to=2026-06-30')).body;
  const gl = tb.ledgers.find((l: any) => l.ledger === 'Exchange Gain or Loss');
  assert.equal(gl.closing, -2000);                                    // 1,000 dollars x (85 - 83) = 2,000 gain in all
  assert.equal(tb.ledgers.find((l: any) => l.ledger === 'Acme Inc (USA)')?.closing ?? 0, 0);
});
