// PLT-11: one Balance Sheet and P&L for two companies, with sales/purchases and balances between them taken out.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>; let B = '';
before(async () => {
  S = await signedIn('owner');
  const t = (await S.db.query('select tenant_id from company where id = $1', [S.company])).rows[0].tenant_id;
  B = (await S.db.query(`select create_company($1,'Beta Traders','pvt_ltd','27','2026-04-01') id`, [t])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code='owner'))`, [S.user, B]);
  const L = async (name: string, g: string, extra: any = {}) => { const r = await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.id; };
  const V = async (type: string, lines: any[]) => { const r = await S.call('POST', '/api/vouchers', { type, date: '2026-05-05', lines }); assert.equal(r.status, 200, JSON.stringify(r.body)); };
  // Company A sells 1,000 to Beta Traders and 5,000 to an outsider.
  const beta = await L('Beta Traders', 'sd', { party_type: 'customer' }), out = await L('Outside Buyer', 'sd', { party_type: 'customer' });
  await V('sales', [{ ledger_id: beta, dr: 1000 }, { ledger_id: await S.ledger('sales'), cr: 1000 }]);
  await V('sales', [{ ledger_id: out, dr: 5000 }, { ledger_id: await S.ledger('sales'), cr: 5000 }]);
  // Company B books the purchase from A at 1,000.
  assert.equal((await S.call('POST', '/api/session/company', { company_id: B })).status, 200);
  const grp = async (code: string) => (await S.db.query('select id from account_group where company_id = $1 and code = $2', [B, code])).rows[0].id;
  const sup = (await S.call('POST', '/api/ledgers', { name: 'Api Test Co', group_id: await grp('sc'), party_type: 'supplier' })).body.id;
  const pur = (await S.db.query(`select id from ledger where company_id = $1 and system_code = 'purchase'`, [B])).rows[0].id;
  await V('purchase', [{ ledger_id: pur, dr: 1000 }, { ledger_id: sup, cr: 1000 }]);
  assert.equal((await S.call('POST', '/api/session/company', { company_id: S.company })).status, 200);
});
after(async () => { await S.db.query('delete from company where id = $1', [B]).catch(() => {}); await S.done(); });

test('con.combine: inter-company sale and balance are eliminated; the group balance sheet still balances', async () => {
  const r = await S.call('GET', `/api/reports/consolidated?companies=${S.company},${B}&to=2026-06-30`);
  assert.equal(r.status, 200, JSON.stringify(r.body)); const x = r.body;
  assert.equal(x.companies.length, 2);
  const rev = x.pl.heads.find((h: any) => h.key === 'rev'), pur = x.pl.heads.find((h: any) => h.key === 'pur');
  assert.deepEqual([rev.per[0], rev.elim, rev.total], [6000, 1000, 5000]);
  assert.deepEqual([pur.per[1], pur.elim, pur.total], [1000, 1000, 0]);
  const tr = x.heads.find((h: any) => h.key === 'tr'), tp = x.heads.find((h: any) => h.key === 'tp');
  assert.equal(tr.total, 5000); assert.equal(tp.total, 0);
  assert.equal(x.difference, 0); assert.equal(x.eliminations[0].trading, 1000); assert.equal(x.eliminations[0].balances, 1000);
  assert.equal(x.eliminations[0].tradingGap, 0);
});

test('con.access: a company the user cannot see is refused; one company alone is not a group', async () => {
  const other = (await S.db.query(`select id from company where id not in (select company_id from user_company where user_id = $1) limit 1`, [S.user])).rows[0]?.id;
  if (other) assert.equal((await S.call('GET', `/api/reports/consolidated?companies=${S.company},${other}`)).status, 403);
  assert.equal((await S.call('GET', `/api/reports/consolidated?companies=${S.company}`)).status, 400);
  await S.db.query(`update user_company set role_id = (select id from role where tenant_id is null and code='store') where user_id = $1 and company_id = $2`, [S.user, B]);
  const r = await S.call('GET', `/api/reports/consolidated?companies=${S.company},${B}`); assert.equal(r.status, 403); assert.match(r.body.error, /Beta Traders/);
  await S.db.query(`update user_company set role_id = (select id from role where tenant_id is null and code='owner') where user_id = $1 and company_id = $2`, [S.user, B]);
});

test('con.unrealised: profit still in the buyer\'s stock comes out of stock and reserves (UX-24)', async () => {
  const base = (await S.call('GET', `/api/reports/consolidated?companies=${S.company},${B}&to=2026-06-30`)).body;
  assert.equal(base.unrealised.lines.length, 1); assert.equal(base.unrealised.estimate, 0);   // Beta holds no stock: nothing unearned
  const r = await S.call('GET', `/api/reports/consolidated?companies=${S.company},${B}&to=2026-06-30&upr=200`);
  assert.equal(r.status, 200, JSON.stringify(r.body)); const x = r.body;
  assert.deepEqual([x.unrealised.used, x.unrealised.given, x.pl.unrealised], [200, true, 200]);
  const invt = x.heads.find((h: any) => h.key === 'invt'), res = x.heads.find((h: any) => h.key === 'reserves');
  const was = (k: string) => base.heads.find((h: any) => h.key === k);
  assert.equal(invt.elim, was('invt').elim + 200); assert.equal(res.elim, was('reserves').elim + 200);
  assert.equal(x.pl.profit, base.pl.profit - 200); assert.equal(x.difference, 0);
  assert.equal((await S.call('GET', `/api/reports/consolidated?companies=${S.company},${B}&to=2026-06-30&upr=-5`)).status, 400);
});
