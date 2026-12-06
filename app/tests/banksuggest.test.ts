// AI-05 Bank suggestions: statement lines not in the books get a suggested ledger with the reason, and post in one step.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { tokens } from '../server/src/lib/banksuggest.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const sug = async () => new Map((ok(await S.call('GET', `/api/bank/${id.bank}/suggest`)).rows as any[]).map(x => [x.ledger, x]));
const sid = async (desc: string) => (await S.db.query('select id from bank_statement_line where ledger_id = $1 and description = $2', [id.bank, desc])).rows[0].id;
before(async () => {
  S = await signedIn('owner');
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('bank', 'Axis Bank 4411', 'bank', { opening: 100000, opening_dc: 'Dr' });
  await mk('cus', 'Kulkarni Hardware', 'sd', { is_bill_wise: true });
  await mk('frt', 'Freight Inward', 'de');
  await mk('sales', 'Counter Sales', 'sales');
  ok(await S.call('POST', '/api/vouchers', { type: 'sales', date: '2026-05-02', lines: [{ ledger_id: id.cus, dr: 23600, bills: [{ ref_type: 'new', bill_name: 'KH-17', amount: 23600 }] }, { ledger_id: id.sales, cr: 23600 }] }));
  ok(await S.call('POST', `/api/bank/${id.bank}/statement`, { rows: [
    { date: '2026-05-04', description: 'NEFT CR KULKARNI HARDWARE UTR4471', ref: '', deposit: 23600 },
    { date: '2026-05-05', description: 'RAJ TRANSPORT FREIGHT', ref: '', withdrawal: 4200 },
    { date: '2026-05-06', description: 'ATM WDL 22981', ref: '', withdrawal: 10000 },
    { date: '2026-05-31', description: 'SMS CHARGES', ref: '', withdrawal: 17.70 },
    { date: '2026-05-31', description: 'INTEREST CREDIT', ref: '', deposit: 1250 }] }));
});
after(async () => { await S.done(); });

test('banksuggest: words that name nobody are dropped', () => {
  assert.deepEqual(tokens('NEFT CR-KULKARNI HARDWARE/UTR4471'), ['KULKARNI', 'HARDWARE']);
});

test('banksuggest: party with the bill it settles, bank words, cash; then post and learn', async () => {
  let m = await sug();
  const k = m.get('Kulkarni Hardware'); assert.equal(k.type, 'receipt'); assert.equal(k.bill, 'KH-17'); assert.equal(k.confidence, 'high');
  assert.equal(m.get('Cash').type, 'contra');
  assert.ok(m.get('Bank Charges')); assert.equal(m.get('Bank Charges').type, 'payment');
  const i = m.get('Interest Received'); assert.equal(i.ledger_id, null); assert.deepEqual(i.create, { name: 'Interest Received', group: 'ii' });
  assert.equal(m.size, 4);   // the freight line has nothing to go on yet

  // Post the receipt against the bill, the interest (creating its ledger) and the freight by hand.
  const a = ok(await S.call('POST', `/api/bank/statement/${k.sid}/post`, { ledger_id: k.ledger_id, bill: k.bill }));
  assert.equal(a.type, 'receipt');
  assert.deepEqual(ok(await S.call('GET', `/api/ledgers/${id.cus}/pending-bills`)), []);
  ok(await S.call('POST', `/api/bank/statement/${i.sid}/post`, { create: i.create }));
  ok(await S.call('POST', `/api/bank/statement/${await sid('RAJ TRANSPORT FREIGHT')}/post`, { ledger_id: id.frt }));
  const r = ok(await S.call('GET', `/api/bank/${id.bank}/reco?to=2026-05-31`));
  assert.equal(r.unmatchedStatement.length, 2);
  assert.equal(r.statementBalance, null);
  // Posting twice is refused.
  assert.equal((await S.call('POST', `/api/bank/statement/${k.sid}/post`, { ledger_id: id.cus })).status, 409);

  // Next month's freight line is suggested from what was done before.
  ok(await S.call('POST', `/api/bank/${id.bank}/statement`, { rows: [{ date: '2026-06-05', description: 'RAJ TRANSPORT FREIGHT JUNE', ref: '', withdrawal: 3900 }] }));
  m = await sug();
  const f = m.get('Freight Inward'); assert.equal(f.type, 'payment'); assert.match(f.reason, /Like 1 earlier line posted to Freight Inward/); assert.equal(f.confidence, 'high');
});
