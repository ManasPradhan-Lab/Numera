// Regression tests for the treasury bugs found on 7 Dec 2026 (BUG-40..43).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let s: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
let bank = '';
before(async () => { s = await signedIn('owner'); bank = await s.ledger('cash'); });
after(async () => { await s.done(); });

test('BUG-40: a cancelled cash credit interest journal can be booked again', async () => {
  const cc = ok(await s.call('POST', '/api/treasury/loans', { kind: 'cash_credit', lender: 'Regress CC Bank', sanction: 1000000, rate: 12, sanctioned_on: '2026-04-01' }));
  ok(await s.call('POST', '/api/vouchers', { type: 'contra', date: '2026-10-01', narration: 'Draw', lines: [{ ledger_id: bank, dr: 300000 }, { ledger_id: cc.ledger_id, cr: 300000 }] }));
  const b1 = ok(await s.call('POST', `/api/treasury/loans/${cc.id}/interest`, { month: '2026-10' }));
  assert.equal((await s.call('POST', `/api/treasury/loans/${cc.id}/interest`, { month: '2026-10' })).status, 409);
  ok(await s.call('POST', `/api/vouchers/${b1.voucher_id}/cancel`, { reason: 'Rate changed' }));
  assert.equal(ok(await s.call('GET', `/api/treasury/loans/${cc.id}/interest?month=2026-10`)).booked, null);
  ok(await s.call('POST', `/api/treasury/loans/${cc.id}/interest`, { month: '2026-10' }));
});

test('BUG-41/42: a loan drawn in part pays interest on what was drawn, and interest-only months count as interest', async () => {
  const tl = ok(await s.call('POST', '/api/treasury/loans', { kind: 'term_loan', lender: 'Regress TL Bank', sanction: 1200000, rate: 12, sanctioned_on: '2026-04-01', start_date: '2026-05-01', tenure_months: 24, moratorium_months: 2, repayment: 'emi' }));
  ok(await s.call('POST', `/api/treasury/loans/${tl.id}/disburse`, { bank_ledger_id: bank, amount: 600000, date: '2026-05-01' }));
  const m = ok(await s.call('POST', `/api/treasury/loans/${tl.id}/repay`, { bank_ledger_id: bank, date: '2026-06-01' }));
  assert.equal(m.principal, 0); assert.equal(m.interest, 6000);                       // 6 lakh x 1%, not 12 lakh x 1%
  const e = ok(await s.call('POST', `/api/treasury/loans/${tl.id}/repay`, { bank_ledger_id: bank, date: '2026-08-01' }));
  assert.equal(e.interest, 6000); assert.ok(e.principal > 20000 && e.principal < 25000, JSON.stringify(e));   // EMI on 6 lakh over 22 months
  const row = ok(await s.call('GET', '/api/treasury/loans')).find((x: any) => x.id === tl.id);
  assert.equal(row.interest_fy, 12000);
});

test('BUG-43: an FD already in the books uses its ledger, so maturity books only the interest', async () => {
  assert.equal((await s.call('POST', '/api/treasury/investments', { kind: 'fd', name: 'Old FD', amount: 100000, start_date: '2025-10-01', maturity_date: '2026-10-01', rate: 7 })).status, 400);
  const led = ok(await s.call('POST', '/api/ledgers', { name: 'Old FD Regress', group_id: await s.group('dep'), opening: 100000 })).id;
  const fd = ok(await s.call('POST', '/api/treasury/investments', { kind: 'fd', name: 'Old FD', amount: 100000, start_date: '2025-10-01', maturity_date: '2026-10-01', rate: 7, ledger_id: led }));
  assert.equal(fd.ledger_id, led);
  const c = ok(await s.call('POST', `/api/treasury/investments/${fd.id}/close`, { bank_ledger_id: bank, date: '2026-10-01', received: 107186 }));
  assert.equal(c.income, 7186);
  // a second lot of the same fund gets a ledger of its own
  ok(await s.call('POST', '/api/treasury/investments', { kind: 'mutual_fund', name: 'Liquid Fund', amount: 1000, units: 1, start_date: '2026-06-01', bank_ledger_id: bank }));
  ok(await s.call('POST', '/api/treasury/investments', { kind: 'mutual_fund', name: 'Liquid Fund', amount: 2000, units: 2, start_date: '2026-07-01', bank_ledger_id: bank }));
});
