// TRY-01..04 treasury: borrowings and limits, drawing power, LCs and guarantees, deposits and investments.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { schedule, dailyInterest, depositValue } from '../server/src/routes/treasury.ts';

let s: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
let bank = '', exp = '', income = '';
const bal = async (id: string, on = '2027-03-31') => +(await s.db.query(`select (l.opening_balance + coalesce((select sum(dr - cr) from book_line b where b.ledger_id = l.id and b.date <= $2), 0))::float b from ledger l where l.id = $1`, [id, on])).rows[0].b;

before(async () => {
  s = await signedIn('owner'); bank = await s.ledger('cash');
  exp = ok(await s.call('POST', '/api/ledgers', { name: 'Factory Rent', group_id: await s.group('ie') })).id;
  income = ok(await s.call('POST', '/api/ledgers', { name: 'Job Work Income', group_id: await s.group('ii') })).id;
});
after(async () => { await s.done(); });

test('treasury: repayment schedules, daily interest and deposit values', () => {
  const emi = schedule({ sanction: 1000000, rate: 12, start_date: '2026-04-15', tenure_months: 12, moratorium_months: 0, repayment: 'emi' });
  assert.equal(emi.length, 12); assert.equal(emi[0].emi, 88848.79); assert.equal(emi[0].date, '2026-05-15'); assert.equal(emi[11].closing, 0);
  assert.equal(Math.round(emi.reduce((a, r) => a + r.principal, 0) * 100) / 100, 1000000);
  const mor = schedule({ sanction: 600000, rate: 10, start_date: '2026-01-31', tenure_months: 9, moratorium_months: 3, repayment: 'equal_principal' });
  assert.equal(mor[0].principal, 0); assert.equal(mor[0].interest, 5000); assert.equal(mor[0].date, '2026-02-28'); assert.equal(mor[3].principal, 100000);
  const bullet = schedule({ sanction: 100000, rate: 12, start_date: '2026-04-01', tenure_months: 3, moratorium_months: 0, repayment: 'bullet' });
  assert.deepEqual(bullet.map(r => r.principal), [0, 0, 100000]);
  assert.equal(dailyInterest(100000, [], '2026-11-01', '2026-11-30', 12), 986.3);
  assert.equal(dailyInterest(0, [{ date: '2026-11-16', amount: 100000 }], '2026-11-01', '2026-11-30', 12), 493.15);
  assert.equal(depositValue(100000, 7, '2026-04-01', '2027-04-01', 'quarterly', 'cumulative'), 107185.9);
  assert.equal(depositValue(100000, 7, '2026-04-01', '2027-04-01', 'quarterly', 'quarterly'), 107000);
});

test('treasury: a term loan is disbursed, repaid by EMI and shows what is left', async () => {
  assert.equal((await s.call('POST', '/api/treasury/loans', { kind: 'term_loan', lender: 'SBI', sanction: 1000000, rate: 12, sanctioned_on: '2026-04-10' })).status, 400);  // no tenure
  const l = ok(await s.call('POST', '/api/treasury/loans', { kind: 'term_loan', lender: 'State Bank of India', account_no: '3912007755', sanction: 1000000, rate: 12, sanctioned_on: '2026-04-10', start_date: '2026-04-15', tenure_months: 12 }));
  ok(await s.call('POST', `/api/treasury/loans/${l.id}/disburse`, { bank_ledger_id: bank, amount: 1000000, date: '2026-04-15' }));
  assert.equal((await s.call('POST', `/api/treasury/loans/${l.id}/disburse`, { bank_ledger_id: bank, amount: 1000, date: '2026-04-16' })).status, 400);
  const r = ok(await s.call('POST', `/api/treasury/loans/${l.id}/repay`, { bank_ledger_id: bank, date: '2026-05-15' }));
  assert.equal(r.principal, 78848.79); assert.equal(r.interest, 10000);
  const d = ok(await s.call('GET', `/api/treasury/loans/${l.id}`));
  assert.equal(d.outstanding, 921151.21); assert.equal(d.schedule.length, 12); assert.equal(d.interest_fy > 0, true);
  assert.equal((await s.call('POST', `/api/treasury/loans/${l.id}/repay`, { bank_ledger_id: bank, date: '2026-06-15', principal: 2000000, interest: 0 })).status, 400);
  assert.equal(await bal(l.ledger_id), -921151.21);
});

test('treasury: cash credit interest on daily balances, drawing power and the bank statement', async () => {
  const cc = ok(await s.call('POST', '/api/treasury/loans', { kind: 'cash_credit', lender: 'HDFC Bank', sanction: 500000, rate: 10, sanctioned_on: '2026-04-01', margin_stock: 25, margin_debtors: 40, debtor_days: 90, renewal_due: '2027-03-31',
    covenants: [{ metric: 'current_ratio', kind: 'min', value: 1.33 }] }));
  ok(await s.call('POST', '/api/vouchers', { type: 'journal', date: '2026-11-01', narration: 'Rent paid from CC', lines: [{ ledger_id: exp, dr: 200000 }, { ledger_id: cc.ledger_id, cr: 200000 }] }));
  const pv = ok(await s.call('GET', `/api/treasury/loans/${cc.id}/interest?month=2026-11`)); assert.equal(pv.interest, 1643.84);
  ok(await s.call('POST', `/api/treasury/loans/${cc.id}/interest`, { month: '2026-11' }));
  assert.equal((await s.call('POST', `/api/treasury/loans/${cc.id}/interest`, { month: '2026-11' })).status, 409);
  assert.equal(ok(await s.call('GET', `/api/treasury/loans/${cc.id}/interest?month=2026-11`)).interest, 1643.84);   // the interest entry itself is left out
  const row = ok(await s.call('GET', '/api/treasury/loans?on=2026-11-30')).find((x: any) => x.id === cc.id); assert.equal(row.outstanding, 201643.84); assert.equal(row.available, 298356.16);
  // Debtors: one fresh bill (counts) and one older than 90 days (does not).
  const cust = ok(await s.call('POST', '/api/ledgers', { name: 'Mehta Engineering', group_id: await s.group('sd') })).id;
  ok(await s.call('POST', '/api/vouchers', { type: 'journal', date: '2026-06-01', narration: 'Job work billed', lines: [{ ledger_id: cust, dr: 100000 }, { ledger_id: income, cr: 100000 }] }));
  ok(await s.call('POST', '/api/vouchers', { type: 'journal', date: '2026-11-10', narration: 'Job work billed', lines: [{ ledger_id: cust, dr: 300000 }, { ledger_id: income, cr: 300000 }] }));
  const dp = ok(await s.call('GET', `/api/treasury/dp?borrowing_id=${cc.id}&on=2026-11-30`));
  assert.equal(dp.debtors_total, 400000); assert.equal(dp.debtors_eligible, 300000); assert.equal(dp.dp_debtors, 180000); assert.equal(dp.drawing_power, 180000);
  assert.equal(dp.allowed, 180000); assert.equal(dp.excess, 21643.84);
  // UX-41: a customer's advance comes off eligible debtors; an expense creditor does not cut paid stock.
  const adv = ok(await s.call('POST', '/api/ledgers', { name: 'Advance Customer', group_id: await s.group('sd') })).id;
  const rentCo = ok(await s.call('POST', '/api/ledgers', { name: 'Landlord', group_id: await s.group('sc') })).id;
  ok(await s.call('POST', '/api/vouchers', { type: 'journal', date: '2026-11-20', narration: 'Advance received', lines: [{ ledger_id: income, dr: 50000 }, { ledger_id: adv, cr: 50000 }] }));
  ok(await s.call('POST', '/api/vouchers', { type: 'journal', date: '2026-11-20', narration: 'Rent due', lines: [{ ledger_id: exp, dr: 30000 }, { ledger_id: rentCo, cr: 30000 }] }));
  const dp2 = ok(await s.call('GET', `/api/treasury/dp?borrowing_id=${cc.id}&on=2026-11-30`));
  assert.equal(dp2.customer_advances, 50000); assert.equal(dp2.debtors_eligible, 250000); assert.equal(dp2.creditors, 0); assert.equal(dp2.other_creditors, 30000);
  for (const v of (await s.db.query(`select v.id from voucher v where v.company_id = $1 and v.narration in ('Advance received','Rent due')`, [s.company])).rows) ok(await s.call('POST', `/api/vouchers/${v.id}/cancel`, { reason: 'test' }));
  const st = ok(await s.call('POST', '/api/treasury/dp-statements', { borrowing_id: cc.id, as_on: '2026-11-30' }));
  ok(await s.call('POST', `/api/treasury/dp-statements/${st.id}/submit`, { date: '2026-12-05' }));
  assert.equal((await s.call('POST', '/api/treasury/dp-statements', { borrowing_id: cc.id, as_on: '2026-11-30' })).status, 409);
  assert.equal(ok(await s.call('GET', '/api/treasury/dp-statements'))[0].status, 'submitted');
  const cv = ok(await s.call('GET', '/api/treasury/covenants?to=2026-11-30')); assert.equal(cv.rows.length, 1); assert.equal(cv.rows[0].name, 'Current ratio');
});

test('treasury: guarantees and LCs take margin money and release it', async () => {
  const bg = ok(await s.call('POST', '/api/treasury/instruments', { kind: 'bg', bank_ledger_id: bank, number: 'BG/26/0042', beneficiary: 'Maharashtra State Electricity Board', amount: 500000, issued_on: '2026-05-01', expiry: '2027-03-15', margin_pct: 10, commission: 2500 }));
  assert.ok(bg.margin_voucher); const ml = (await s.db.query(`select id from ledger where company_id = $1 and system_code = 'margin_money'`, [s.company])).rows[0].id; assert.equal(await bal(ml), 50000);
  assert.equal((await s.call('POST', '/api/treasury/instruments', { kind: 'bg', bank_ledger_id: bank, number: 'BG/26/0042', beneficiary: 'X', amount: 1, issued_on: '2026-05-01', expiry: '2027-04-30' })).status, 409);
  ok(await s.call('POST', `/api/treasury/instruments/${bg.id}/close`, { status: 'expired', date: '2027-03-16' })); assert.equal(await bal(ml, '2027-03-31'), 0);
  assert.equal((await s.call('POST', `/api/treasury/instruments/${bg.id}/close`, { status: 'closed' })).status, 409);
  const lc = ok(await s.call('POST', '/api/treasury/instruments', { kind: 'lc', bank_ledger_id: bank, number: 'LC-7781', beneficiary: 'Shenzhen Tools Co', amount: 300000, currency: 'USD', issued_on: '2026-10-01', expiry: '2026-12-31', margin_pct: 20 }));
  ok(await s.call('POST', `/api/treasury/instruments/${lc.id}/close`, { status: 'invoked', amount: 100000, date: '2026-12-20' }));
  assert.equal(await bal(ml, '2026-12-31'), 50000);   // only the guarantee's margin is still held then
  const list = ok(await s.call('GET', '/api/treasury/instruments')); assert.equal(list.length, 2); assert.equal(list.every((x: any) => x.status !== 'open'), true);
});

test('treasury: a fixed deposit earns interest, is accrued at year end and closes on maturity', async () => {
  const fd = ok(await s.call('POST', '/api/treasury/investments', { kind: 'fd', name: 'Axis Bank', ref_no: 'FD 99120', amount: 100000, start_date: '2026-04-01', maturity_date: '2027-03-31', rate: 7, compounding: 'quarterly', payout: 'cumulative', bank_ledger_id: bank }));
  assert.equal(await bal(fd.ledger_id), 100000);
  const a = ok(await s.call('POST', `/api/treasury/investments/${fd.id}/accrue`, { to: '2026-12-31' })); assert.ok(a.amount > 5000 && a.amount < 5400);
  assert.equal((await s.call('POST', `/api/treasury/investments/${fd.id}/accrue`, { to: '2026-12-31' })).status, 409);
  const row = ok(await s.call('GET', '/api/treasury/investments')).find((x: any) => x.id === fd.id); const due = row.at_maturity; assert.ok(due > 107100 && due < 107190);
  const tds = Math.round((due - 100000) * 10) / 100;
  const c = ok(await s.call('POST', `/api/treasury/investments/${fd.id}/close`, { bank_ledger_id: bank, date: '2027-03-31', received: Math.round((due - tds) * 100) / 100, tds }));
  assert.equal(c.income, Math.round((due - 100000 - a.amount) * 100) / 100);
  assert.equal(await bal(fd.ledger_id, '2027-03-31'), 0);
  const mf = ok(await s.call('POST', '/api/treasury/investments', { kind: 'mutual_fund', name: 'Liquid Fund', amount: 50000, units: 1000, start_date: '2026-06-01', bank_ledger_id: bank }));
  ok(await s.call('PUT', `/api/treasury/investments/${mf.id}/nav`, { nav: 52.5, on: '2026-11-30' }));
  assert.equal(ok(await s.call('GET', '/api/treasury/investments')).find((x: any) => x.id === mf.id).value, 52500);
  assert.equal(ok(await s.call('POST', `/api/treasury/investments/${mf.id}/close`, { bank_ledger_id: bank, date: '2026-12-01', received: 52400 })).income, 2400);
});

test('treasury: summary lists what is due and other roles cannot change it', async () => {
  const sm = ok(await s.call('GET', '/api/treasury/summary')); assert.ok(sm.borrowed > 0); assert.ok(Array.isArray(sm.due));
  const sales = await signedIn('sales');
  try { assert.equal((await sales.call('POST', '/api/treasury/loans', { kind: 'term_loan' })).status, 403); } finally { await sales.done(); }
});
