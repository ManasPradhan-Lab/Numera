// ACC-09 Interest on overdue: customers at their rate after grace days; MSME suppliers at 3 × bank rate compounded monthly.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const V = (type: string, date: string, lines: any[]) => S.call('POST', '/api/vouchers', { type, date, lines }).then(ok);
before(async () => {
  S = await signedIn('owner');
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('a', 'Asha Constructions', 'sd', { is_bill_wise: true, credit_days: 30 });
  await mk('b', 'Bharat Interiors', 'sd', { is_bill_wise: true, credit_days: 30, interest_rate: 24, interest_grace: 10 });
  await mk('m', 'Mohan Packaging', 'sc', { is_bill_wise: true, credit_days: 45, msme_type: 'micro', udyam_no: 'UDYAM-MH-26-0011111' });
  await mk('sales', 'Sales Local', 'sales'); await mk('pur', 'Purchase Local', 'pur');
  await V('sales', '2026-05-01', [{ ledger_id: id.a, dr: 100000, bills: [{ ref_type: 'new', bill_name: 'INV-1', due_date: '2026-05-31', amount: 100000 }] }, { ledger_id: id.sales, cr: 100000 }]);
  await V('sales', '2026-05-01', [{ ledger_id: id.b, dr: 50000, bills: [{ ref_type: 'new', bill_name: 'INV-2', due_date: '2026-05-31', amount: 50000 }] }, { ledger_id: id.sales, cr: 50000 }]);
  await V('purchase', '2026-05-01', [{ ledger_id: id.pur, dr: 50000 }, { ledger_id: id.m, cr: 50000, bills: [{ ref_type: 'new', bill_name: 'MP-9', amount: 50000 }] }]);
  ok(await S.call('PUT', '/api/settings/acc.overdue_interest', { value: 18 }));
});
after(async () => { await S.done(); });

test('interest: customers at the company rate or their own, after grace days', async () => {
  const r = ok(await S.call('GET', '/api/interest?side=receivable&to=2026-07-30'));
  const by = (n: string) => r.parties.find((p: any) => p.name === n);
  assert.deepEqual(by('Asha Constructions').rows.map((x: any) => [x.bill, x.days, x.rate, x.interest]), [['INV-1', 60, 18, 2958.9]]);
  assert.deepEqual(by('Bharat Interiors').rows.map((x: any) => [x.days, x.rate, x.interest]), [[50, 24, 1643.84]]);
});

test('interest: MSME supplier at three times the bank rate, compounded monthly', async () => {
  const r = ok(await S.call('GET', '/api/interest?side=payable&to=2026-07-15'));
  assert.equal(r.rate, 18.75);
  const x = r.parties[0].rows[0]; assert.equal(x.from, '2026-06-16'); assert.equal(x.days, 30);
  assert.equal(x.interest, Math.round(50000 * (Math.pow(1 + 18.75 / 1200, 30 * 12 / 365) - 1) * 100) / 100);
});

test('interest: posting bills the customer once; the interest bill earns no interest itself', async () => {
  const p = ok(await S.call('POST', '/api/interest/post', { side: 'receivable', to: '2026-07-30', party_id: id.a }));
  assert.equal(p.amount, 2958.9);
  const bills = ok(await S.call('GET', `/api/ledgers/${id.a}/pending-bills`));
  assert.deepEqual(bills.map((b: any) => [b.bill_name, b.pending]), [['INV-1', 100000], ['INT/20260730', 2958.9]]);
  assert.equal((await S.call('POST', '/api/interest/post', { side: 'receivable', to: '2026-07-30', party_id: id.a })).status, 409);
  const r = ok(await S.call('GET', '/api/interest?side=receivable&to=2026-08-29'));
  assert.deepEqual(r.parties.find((x: any) => x.name === 'Asha Constructions').rows.map((x: any) => x.bill), ['INV-1']);
  // The MSME provision goes to a disallowed-expense ledger.
  const m = ok(await S.call('POST', '/api/interest/post', { side: 'payable', to: '2026-07-15', party_id: id.m }));
  const led = (await S.db.query(`select l.name from voucher_line vl join ledger l on l.id = vl.ledger_id where vl.voucher_id = $1 and vl.dr > 0`, [m.voucher_id])).rows[0].name;
  assert.equal(led, 'Interest on Delayed MSME Payments');
});
