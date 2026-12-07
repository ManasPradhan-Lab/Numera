// Regression (test thread, 7 Dec 2026): BUG-27 the loan pack counted bounce charges, deposit refunds and income-tax-return fees as cheque returns.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isChequeReturn } from '../server/src/routes/loanpack.ts';
test('loanpack.regress: only the bounce itself is a cheque return', () => {
  for (const t of ['CHQ RETURN INSUFFICIENT FUNDS 004512', 'INWARD CHQ RETURN 004512 FUNDS INSUFFICIENT', 'I/W CHQ DISHONOURED', 'ECS RTN 77812 A/C CLOSED', 'CHEQUE BOUNCED 1123'])
    assert.equal(isChequeReturn(t), true, t);
  for (const t of ['CHQ RTN CHGS 004512', 'CHEQUE RETURN CHARGES INCL GST', 'RETURN OF SECURITY DEPOSIT', 'INCOME TAX RETURN FILING FEE', 'GST RETURN PAYMENT', 'ITR REFUND', 'RETURNS DEPT RENT', 'ECS BOUNCE PENALTY'])
    assert.equal(isChequeReturn(t), false, t);
});

test('loanpack.regress: UX-31 largest customers count sales booked by journal, less credit notes', async () => {
  const { signedIn } = await import('./session.ts');
  const S = await signedIn('owner');
  try {
    const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
    const cust = ok(await S.call('POST', '/api/ledgers', { name: 'Journal Billed Ltd', group_id: await S.group('sd') })).id;
    const other = ok(await S.call('POST', '/api/ledgers', { name: 'Small Buyer', group_id: await S.group('sd') })).id;
    const inc = ok(await S.call('POST', '/api/ledgers', { name: 'Job Work Income', group_id: await S.group('sales') })).id;
    ok(await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-07-10', lines: [{ ledger_id: cust, dr: 40000 }, { ledger_id: inc, cr: 40000 }] }));
    ok(await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-07-20', lines: [{ ledger_id: inc, dr: 5000 }, { ledger_id: cust, cr: 5000 }] }));
    ok(await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-08-10', lines: [{ ledger_id: other, dr: 15000 }, { ledger_id: inc, cr: 15000 }] }));
    const p = ok(await S.call('GET', '/api/loan-pack?to=2026-09-30'));
    assert.deepEqual(p.customers.map((x: any) => [x.name, x.sales, x.share]), [['Journal Billed Ltd', 35000, 70], ['Small Buyer', 15000, 30]]);
  } finally { await S.done(); }
});
