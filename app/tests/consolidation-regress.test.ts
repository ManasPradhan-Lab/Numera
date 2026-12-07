// Regression (BUG-19): a loan between group companies is taken out of the loan heads, not out of trade receivables/payables.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>; let B = '';
before(async () => {
  S = await signedIn('owner');
  const t = (await S.db.query('select tenant_id from company where id = $1', [S.company])).rows[0].tenant_id;
  B = (await S.db.query(`select create_company($1,'Loan Borrower Co','pvt_ltd','27','2026-04-01') id`, [t])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code='owner'))`, [S.user, B]);
  const lent = (await S.call('POST', '/api/ledgers', { name: 'Loan Borrower Co', group_id: await S.group('la') })).body.id;
  assert.equal((await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-05-05', lines: [{ ledger_id: lent, dr: 300000 }, { ledger_id: await S.ledger('cash'), cr: 300000 }] })).status, 200);
  assert.equal((await S.call('POST', '/api/session/company', { company_id: B })).status, 200);
  const g = (await S.db.query(`select id from account_group where company_id = $1 and code = 'uns'`, [B])).rows[0].id;
  const owed = (await S.call('POST', '/api/ledgers', { name: 'Api Test Co', group_id: g })).body.id;
  const cash = (await S.db.query(`select id from ledger where company_id = $1 and system_code = 'cash'`, [B])).rows[0].id;
  assert.equal((await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-05-05', lines: [{ ledger_id: cash, dr: 300000 }, { ledger_id: owed, cr: 300000 }] })).status, 200);
  assert.equal((await S.call('POST', '/api/session/company', { company_id: S.company })).status, 200);
});
after(async () => { await S.db.query('delete from company where id = $1', [B]).catch(() => {}); await S.done(); });

test('con.regress: inter-company loan leaves the loan heads; no head goes negative', async () => {
  const x = (await S.call('GET', `/api/reports/consolidated?companies=${S.company},${B}&to=2026-06-30`)).body;
  assert.equal(x.difference, 0);
  assert.deepEqual(x.heads.filter((h: any) => h.total < 0).map((h: any) => h.key), []);
  const lent = x.heads.find((h: any) => h.per[0] === 300000), owed = x.heads.find((h: any) => h.per[1] === 300000);
  assert.equal(lent.elim, 300000); assert.equal(lent.total, 0); assert.equal(owed.elim, 300000); assert.equal(owed.total, 0);
});
