// Voucher entry through the API: numbering, the rules for each voucher type, bills, cost centres, lock date.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
let cash: string, bank: string, sales: string, pur: string, rent: string, cust: string, supp: string;
before(async () => {
  S = await signedIn();
  cash = await S.ledger('cash'); sales = await S.ledger('sales'); pur = await S.ledger('purchase');
  bank = (await S.call('POST', '/api/ledgers', { name: 'HDFC Bank', group_id: await S.group('bank') })).body.id;
  rent = (await S.call('POST', '/api/ledgers', { name: 'Rent', group_id: await S.group('ie') })).body.id;
  cust = (await S.call('POST', '/api/ledgers', { name: 'Gupta Traders', group_id: await S.group('sd'), party_type: 'customer', is_bill_wise: true })).body.id;
  supp = (await S.call('POST', '/api/ledgers', { name: 'Ankit Polymers', group_id: await S.group('sc'), party_type: 'supplier', is_bill_wise: true })).body.id;
});
after(async () => { await S.done(); });

const V = (type: string, date: string, lines: any[], extra: any = {}) => S.call('POST', '/api/vouchers', { type, date, lines, ...extra });

test('acc.series: a balanced payment is saved and numbered from its series (PY/0001, PY/0002)', async () => {
  const a = await V('payment', '2026-04-05', [{ ledger_id: rent, dr: 25000 }, { ledger_id: bank, cr: 25000, bank: { mode: 'neft', instrument_no: 'UTR123' } }], { narration: 'April rent' });
  assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.equal(a.body.number, 'PY/0001'); assert.equal(a.body.lines.length, 2); assert.equal(a.body.lines[1].bank.mode, 'neft');
  const b = await V('payment', '2026-04-06', [{ ledger_id: rent, dr: 100 }, { ledger_id: cash, cr: 100 }]);
  assert.equal(b.body.number, 'PY/0002');
});

test('acc.voucher: debit must equal credit; the difference is shown', async () => {
  const r = await V('journal', '2026-04-07', [{ ledger_id: rent, dr: 1000 }, { ledger_id: cust, cr: 900 }]);
  assert.equal(r.status, 400); assert.match(r.body.error, /difference 100/);
});

test('acc.voucher: contra only with cash and bank; payment must credit cash/bank; receipt must debit cash/bank', async () => {
  assert.match((await V('contra', '2026-04-08', [{ ledger_id: rent, dr: 10 }, { ledger_id: cash, cr: 10 }])).body.error, /Contra is only/);
  assert.equal((await V('contra', '2026-04-08', [{ ledger_id: bank, dr: 5000 }, { ledger_id: cash, cr: 5000 }])).status, 200);
  assert.match((await V('payment', '2026-04-08', [{ ledger_id: rent, dr: 10 }, { ledger_id: cust, cr: 10 }])).body.error, /must credit a cash or bank/);
  assert.match((await V('receipt', '2026-04-08', [{ ledger_id: cash, cr: 10 }, { ledger_id: cust, dr: 10 }])).body.error, /must debit a cash or bank/);
  assert.match((await V('journal', '2026-04-08', [{ ledger_id: bank, dr: 10 }, { ledger_id: cash, cr: 10 }])).body.error, /contra voucher/);
});

test('acc.voucher: sales must credit Sales Accounts; purchase must debit Purchase or Fixed Assets', async () => {
  assert.match((await V('sales', '2026-04-09', [{ ledger_id: cust, dr: 10 }, { ledger_id: rent, cr: 10 }])).body.error, /Sales Accounts/);
  assert.match((await V('purchase', '2026-04-09', [{ ledger_id: rent, dr: 10 }, { ledger_id: supp, cr: 10 }])).body.error, /Purchase Accounts/);
});

test('acc.bills: a sale opens a bill; a receipt against it settles it; over-settling is refused', async () => {
  const s = await V('sales', '2026-04-10', [{ ledger_id: cust, dr: 11800, bills: [{ ref_type: 'new', bill_name: 'INV-1', due_date: '2026-05-10', amount: 11800 }] }, { ledger_id: sales, cr: 11800 }]);
  assert.equal(s.status, 200, JSON.stringify(s.body));
  let pend = (await S.call('GET', `/api/ledgers/${cust}/pending-bills`)).body;
  assert.deepEqual(pend.map((p: any) => [p.bill_name, p.pending]), [['INV-1', 11800]]);
  const over = await V('receipt', '2026-04-20', [{ ledger_id: bank, dr: 12000 }, { ledger_id: cust, cr: 12000, bills: [{ ref_type: 'against', bill_name: 'INV-1', amount: 12000 }] }]);
  assert.match(over.body.error, /only 11800 is pending/);
  const part = await V('receipt', '2026-04-20', [{ ledger_id: bank, dr: 5000 }, { ledger_id: cust, cr: 5000, bills: [{ ref_type: 'against', bill_name: 'INV-1', amount: 5000 }] }]);
  assert.equal(part.status, 200, JSON.stringify(part.body));
  pend = (await S.call('GET', `/api/ledgers/${cust}/pending-bills`)).body;
  assert.equal(pend[0].pending, 6800);
});

test('acc.bills: bill-wise split must add up to the line; a bill-wise party without details gets a default reference', async () => {
  const bad = await V('purchase', '2026-04-11', [{ ledger_id: pur, dr: 5000 }, { ledger_id: supp, cr: 5000, bills: [{ ref_type: 'new', bill_name: 'B-9', amount: 4000 }] }]);
  assert.match(bad.body.error, /must add up/);
  const ok = await V('purchase', '2026-04-11', [{ ledger_id: pur, dr: 5000 }, { ledger_id: supp, cr: 5000 }]);
  assert.equal(ok.body.lines[1].bills[0].bill_name, ok.body.number);
});

test('acc.costcentre: cost centre split must add up to the line amount', async () => {
  const cc = (await S.call('POST', '/api/cost-centres', { name: 'Showroom', category: 'Branches' })).body.id;
  assert.match((await V('payment', '2026-04-12', [{ ledger_id: rent, dr: 900, cost: [{ cost_centre_id: cc, amount: 500 }] }, { ledger_id: cash, cr: 900 }])).body.error, /cost centre amounts/);
  const ok = await V('payment', '2026-04-12', [{ ledger_id: rent, dr: 900, cost: [{ cost_centre_id: cc, amount: 900 }] }, { ledger_id: cash, cr: 900 }]);
  assert.equal(ok.body.lines[0].cost[0].cost_centre, 'Showroom');
});

test('acc.series: drafts need not balance and get no number; posting gives the next number', async () => {
  const d = await V('journal', '2026-04-13', [{ ledger_id: rent, dr: 300 }], { status: 'draft' });
  assert.equal(d.status, 200, JSON.stringify(d.body)); assert.equal(d.body.number, null);
  assert.equal((await S.call('POST', `/api/vouchers/${d.body.id}/post`)).status, 400);
  await S.call('PUT', `/api/vouchers/${d.body.id}`, { date: '2026-04-13', status: 'draft', lines: [{ ledger_id: rent, dr: 300 }, { ledger_id: cust, cr: 300 }] });
  const p = await S.call('POST', `/api/vouchers/${d.body.id}/post`);
  assert.equal(p.status, 200, JSON.stringify(p.body)); assert.equal(p.body.number, 'JV/0001');
});

test('acc.voucher: posted vouchers are cancelled with a reason (not deleted) and drop out of the books', async () => {
  const v = (await V('payment', '2026-04-14', [{ ledger_id: rent, dr: 777 }, { ledger_id: cash, cr: 777 }])).body;
  assert.equal((await S.call('DELETE', `/api/vouchers/${v.id}`)).status, 409);
  assert.equal((await S.call('POST', `/api/vouchers/${v.id}/cancel`, {})).status, 400);
  const c = await S.call('POST', `/api/vouchers/${v.id}/cancel`, { reason: 'Entered twice' });
  assert.equal(c.body.status, 'cancelled');
  const tb = (await S.db.query(`select debit::float d from trial_balance($1,'2026-04-14','2026-04-14') where ledger_id = $2`, [S.company, rent])).rows[0];
  assert.equal(tb?.d ?? 0, 0);
});

test('acc.optional: optional vouchers stay out of the books until made regular; reversing journals need a date', async () => {
  const o = (await V('journal', '2026-04-15', [{ ledger_id: rent, dr: 50 }, { ledger_id: cust, cr: 50 }], { is_optional: true })).body;
  const d = async () => (await S.db.query(`select debit::float d from trial_balance($1,'2026-04-15','2026-04-15') where ledger_id = $2`, [S.company, rent])).rows[0].d;
  assert.equal(await d(), 0);
  assert.equal((await S.call('POST', `/api/vouchers/${o.id}/regular`)).status, 200);
  assert.equal(await d(), 50);
  assert.match((await V('revjournal', '2026-04-30', [{ ledger_id: rent, dr: 10 }, { ledger_id: cust, cr: 10 }])).body.error, /reverses on/);
  assert.equal((await V('revjournal', '2026-04-30', [{ ledger_id: rent, dr: 10 }, { ledger_id: cust, cr: 10 }], { reverse_on: '2026-05-01' })).status, 200);
});

test('acc.lock: vouchers on or before the lock date cannot be added or changed', async () => {
  const v = (await V('payment', '2026-04-16', [{ ledger_id: rent, dr: 1 }, { ledger_id: cash, cr: 1 }])).body;
  await S.db.query(`insert into company_setting (company_id, key, value) values ($1,'acc.lock_date','"2026-04-30"') on conflict (company_id, key) do update set value = excluded.value`, [S.company]);
  const r = await V('payment', '2026-04-20', [{ ledger_id: rent, dr: 1 }, { ledger_id: cash, cr: 1 }]);
  assert.equal(r.status, 409); assert.match(r.body.error, /locked up to 2026-04-30/);
  assert.equal((await S.call('POST', `/api/vouchers/${v.id}/cancel`, { reason: 'x' })).status, 409);
  assert.equal((await V('payment', '2026-05-02', [{ ledger_id: rent, dr: 1 }, { ledger_id: cash, cr: 1 }])).status, 200);
  await S.db.query(`update company_setting set value = '""' where company_id = $1 and key = 'acc.lock_date'`, [S.company]);
});

test('acc.voucher: a viewer cannot enter vouchers; dates outside the financial year are refused', async () => {
  assert.match((await V('payment', '2027-06-01', [{ ledger_id: rent, dr: 1 }, { ledger_id: cash, cr: 1 }])).body.error, /outside every financial year/);
  const W = await signedIn('viewer');
  try { assert.equal((await W.call('POST', '/api/vouchers', { type: 'payment', date: '2026-04-05', lines: [] })).status, 403); }
  finally { await W.done(); }
});
