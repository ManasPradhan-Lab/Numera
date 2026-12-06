// Bank reconciliation, statement import with auto-matching, cheque register.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
before(async () => {
  S = await signedIn('accountant');
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = (await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).body.id; };
  await mk('bank', 'Axis Bank 4411', 'bank', { opening: 100000, opening_dc: 'Dr' });
  await mk('cust', 'Rao and Sons', 'sd'); await mk('supp', 'Shree Logistics', 'sc'); await mk('rent', 'Rent', 'ie');
  const V = async (type: string, date: string, l: any[], extra: any = {}) => { const r = await S.call('POST', '/api/vouchers', { type, date, lines: l, ...extra }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  await V('receipt', '2026-05-02', [{ ledger_id: id.bank, dr: 40000, bank: { mode: 'cheque', instrument_no: '112233' } }, { ledger_id: id.cust, cr: 40000 }]);
  await V('payment', '2026-05-05', [{ ledger_id: id.supp, dr: 15000 }, { ledger_id: id.bank, cr: 15000, bank: { mode: 'cheque', instrument_no: '000451', favouring: 'Shree Logistics' } }]);
  await V('payment', '2026-05-06', [{ ledger_id: id.rent, dr: 20000 }, { ledger_id: id.bank, cr: 20000, bank: { mode: 'neft', instrument_no: 'UTR998877' } }]);
  await V('payment', '2026-05-28', [{ ledger_id: id.supp, dr: 5000 }, { ledger_id: id.bank, cr: 5000, bank: { mode: 'cheque', instrument_no: '000452' } }]);
});
after(async () => { await S.done(); });

test('bank.reco: unreconciled entries give the balance as per bank', async () => {
  const r = (await S.call('GET', `/api/bank/${id.bank}/reco?to=2026-05-31`)).body;
  assert.equal(r.books, 100000 + 40000 - 15000 - 20000 - 5000);   // 1,00,000
  assert.equal(r.lines.length, 4); assert.equal(r.notCredited, 40000); assert.equal(r.notPresented, 40000);
  assert.equal(r.asPerBank, 100000);
});

test('bank.import: statement lines import once (re-import skips) and auto-match by number, amount and date', async () => {
  const rows = [
    { date: '2026-05-04', description: 'CLG CHQ 112233 RAO AND SONS', ref: '112233', deposit: 40000, balance: 140000 },
    { date: '2026-05-06', description: 'NEFT UTR998877 RENT', ref: '', withdrawal: 20000, balance: 120000 },
    { date: '2026-05-09', description: 'CHQ PAID 000451', ref: '000451', withdrawal: 15000, balance: 105000 },
    { date: '2026-05-10', description: 'SMS CHARGES', ref: '', withdrawal: 17.70, balance: 104982.30 }];
  const a = (await S.call('POST', `/api/bank/${id.bank}/statement`, { rows })).body;
  assert.deepEqual(a, { added: 4, skipped: 0 });
  assert.deepEqual((await S.call('POST', `/api/bank/${id.bank}/statement`, { rows })).body, { added: 0, skipped: 4 });
  const m = (await S.call('POST', `/api/bank/${id.bank}/auto-match`)).body;
  assert.equal(m.matched, 3); assert.equal(m.left, 1);
  const r = (await S.call('GET', `/api/bank/${id.bank}/reco?to=2026-05-31`)).body;
  assert.equal(r.lines.length, 1); assert.equal(r.notPresented, 5000);           // cheque 000452 not yet presented
  assert.equal(r.unmatchedStatement.length, 1);                                    // SMS charges: not in books yet
  assert.equal(r.asPerBank, r.books + 5000);
  assert.equal(r.statementBalance.value, 104982.30); assert.equal(r.statementBalance.difference, 0);
});

test('bank.reco: bank date can be set by hand, not before the voucher date, and also inside a locked period', async () => {
  const r = (await S.call('GET', `/api/bank/${id.bank}/reco?to=2026-05-31`)).body;
  const line = r.lines[0];
  assert.equal((await S.call('PUT', '/api/bank/reco', { lines: [{ id: line.id, bank_date: '2026-05-01' }] })).status, 400);
  await S.db.query(`insert into company_setting (company_id, key, value) values ($1,'acc.lock_date','"2026-05-31"') on conflict (company_id, key) do update set value = excluded.value`, [S.company]);
  assert.equal((await S.call('PUT', '/api/bank/reco', { lines: [{ id: line.id, bank_date: '2026-06-02' }] })).status, 200);
  const after = (await S.call('GET', `/api/bank/${id.bank}/reco?to=2026-06-30`)).body;
  assert.equal(after.lines.length, 0);
  await S.db.query(`update company_setting set value = '""' where company_id = $1 and key = 'acc.lock_date'`, [S.company]);
});

test('bank.cheques: cheque register lists issued and received cheques with status', async () => {
  const r = (await S.call('GET', '/api/bank/cheques')).body;
  assert.equal(r.length, 3);
  const c451 = r.find((x: any) => x.cheque_no === '000451');
  assert.equal(c451.direction, 'issued'); assert.equal(c451.status, 'cleared'); assert.equal(c451.party, 'Shree Logistics');
  assert.equal(r.find((x: any) => x.cheque_no === '112233').direction, 'received');
});

test('bank.pdc: post-dated cheques are listed until their date and print with the amount in words', async () => {
  const v = (await S.call('POST', '/api/vouchers', { type: 'payment', date: '2027-01-15', is_postdated: true, lines: [{ ledger_id: id.supp, dr: 125000.5 }, { ledger_id: id.bank, cr: 125000.5, bank: { mode: 'cheque', instrument_no: '000460', favouring: 'Shree Logistics Pvt Ltd' } }] })).body;
  const p = (await S.call('GET', '/api/bank/pdc')).body;
  assert.equal(p.rows.length, 1); assert.equal(p.totals.issued, 125000.5);
  const line = v.lines.find((l: any) => l.cr > 0);
  const ch = (await S.call('GET', '/api/bank/cheque/' + line.id)).body;
  assert.equal(ch.words, 'Rupees One Lakh Twenty Five Thousand and Paise Fifty Only'); assert.equal(ch.ddmmyyyy, '15012027'); assert.equal(ch.payee, 'Shree Logistics Pvt Ltd');
  assert.equal((await S.call('PUT', `/api/bank/${id.bank}/cheque-layout`, { date: { x: 160, y: 9, spacing: 5 } })).status, 200);
  assert.equal((await S.call('GET', `/api/bank/${id.bank}/cheque-layout`)).body.date.x, 160);
});
