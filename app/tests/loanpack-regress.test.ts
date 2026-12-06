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
