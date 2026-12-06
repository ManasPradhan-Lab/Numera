// PLT-12 Backup and restore: a backup holds every row of the company; restore makes a copy beside it with the same books.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { signedIn } from './session.ts';
import { runDailyBackups } from '../server/src/routes/backups.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01' }));
  const sub = ok(await S.call('POST', '/api/groups', { name: 'Pune Customers', parent_id: await S.group('sd') })).id;
  const sub2 = ok(await S.call('POST', '/api/groups', { name: 'Kothrud', parent_id: sub })).id;
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Patil Constructions', group_id: sub2, gstin: '27AAACP1234Q1Z5', is_bill_wise: true, credit_days: 30, opening: 5000, opening_dc: 'Dr' })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'HDFC Current', group_id: await S.group('bank') })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'Cement', hsn: '2523', uqc: 'BAG', gst_rate: 28, units: [{ uqc: 'TON', factor: 20 }] })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.item, qty: 100, rate: 350 }));
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-10', party_id: id.cus, lines: [{ item_id: id.item, qty: 10, rate: 420 }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-06-12', lines: [{ ledger_id: id.bank, dr: 3000 }, { ledger_id: id.cus, cr: 3000 }] }));
  await S.db.query(`insert into company_setting (company_id, key, value) values ($1, 'acc.lock_date', '"2026-06-30"') on conflict (company_id, key) do update set value = excluded.value`, [S.company]);
});
after(async () => { await S.done(); });

const tb = async () => ok(await S.call('GET', '/api/reports/trial-balance?from=2026-04-01&to=2026-12-31'));

test('backup: make, list, download, restore as a copy', async () => {
  const before = await tb();
  const b = ok(await S.call('POST', '/api/backups'));
  assert.ok(b.rows > 50 && b.bytes > 1000);
  const list = ok(await S.call('GET', '/api/backups'));
  assert.deepEqual(list.map((x: any) => x.kind), ['manual']);
  const dl = await S.call('GET', `/api/backups/${b.id}/download`);
  assert.equal(dl.status, 200); assert.match(String(dl.headers['content-disposition']), /Api-Test-Co-\d{12}\.numera-backup/);

  const r = ok(await S.call('POST', '/api/backups/restore', { backup_id: b.id }));
  assert.match(r.name, /^Api Test Co \(restored \d\d-\d\d-\d{4}\)$/);
  assert.notEqual(r.company_id, S.company);
  // Same books in the copy: switch to it and compare the trial balance.
  const cs = ok(await S.call('GET', '/api/companies'));
  assert.deepEqual(cs.map((c: any) => c.current), [true, false]);
  ok(await S.call('POST', '/api/session/company', { company_id: r.company_id }));
  const after = await tb();
  assert.deepEqual(after.totals, before.totals);
  assert.deepEqual(after.ledgers.map((l: any) => [l.ledger, l.closing]).sort(), before.ledgers.map((l: any) => [l.ledger, l.closing]).sort());
  const groups = (await S.db.query(`select g.name, p.name parent from account_group g join account_group p on p.id = g.parent_id where g.company_id = $1 and g.name = 'Kothrud'`, [r.company_id])).rows;
  assert.deepEqual(groups, [{ name: 'Kothrud', parent: 'Pune Customers' }]);
  const stock = ok(await S.call('GET', '/api/stock/summary?to=2026-12-31'));
  assert.equal(stock.rows[0].qty, 90);
  // The copy keeps its lock date, and changing the copy leaves the original alone.
  const lock = (await S.db.query(`select value #>> '{}' v from company_setting where company_id = $1 and key = 'acc.lock_date'`, [r.company_id])).rows[0]?.v;
  const lockOrig = (await S.db.query(`select value #>> '{}' v from company_setting where company_id = $1 and key = 'acc.lock_date'`, [S.company])).rows[0]?.v;
  assert.equal(lock, lockOrig);
  const cus2 = (await S.db.query(`select id from ledger where company_id = $1 and name = 'Patil Constructions'`, [r.company_id])).rows[0].id;
  assert.notEqual(cus2, id.cus);
  ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-07-12', lines: [{ ledger_id: (await S.db.query(`select id from ledger where company_id = $1 and name = 'HDFC Current'`, [r.company_id])).rows[0].id, dr: 1000 }, { ledger_id: cus2, cr: 1000 }] }));
  ok(await S.call('POST', '/api/session/company', { company_id: S.company }));
  assert.deepEqual((await tb()).totals, before.totals);
  // Same name twice is refused; a file that is not a backup is refused; another account's backup is refused.
  assert.equal((await S.call('POST', '/api/backups/restore', { backup_id: b.id, name: r.name })).status, 409);
  assert.equal((await S.call('POST', '/api/backups/restore', { content: Buffer.from('hello').toString('base64') })).status, 400);
  const other = gzipSync(Buffer.from(JSON.stringify({ format: 'numera-company-backup', version: 1, tenant_id: '00000000-0000-0000-0000-000000000000', company: { id: S.company, name: 'X' }, data: {} }))).toString('base64');
  assert.equal((await S.call('POST', '/api/backups/restore', { content: other })).status, 422);
  assert.equal((await S.call('POST', '/api/session/company', { company_id: '00000000-0000-0000-0000-000000000000' })).status, 403);
});

test('backup: daily automatic backups keep the last few', async () => {
  await S.db.query(`insert into company_setting (company_id, key, value) values ($1, 'sys.backup_keep', '2') on conflict (company_id, key) do update set value = excluded.value`, [S.company]);
  for (let i = 0; i < 3; i++) {
    await S.db.query(`update company_backup set created_at = created_at - interval '1 day' where company_id = $1`, [S.company]);
    await runDailyBackups(S.db as any, S.company);
  }
  const auto = (await S.db.query(`select count(*)::int n from company_backup where company_id = $1 and kind = 'auto'`, [S.company])).rows[0].n;
  assert.equal(auto, 2);
  const a = (await S.db.query(`select id from company_backup where company_id = $1 and kind = 'auto' limit 1`, [S.company])).rows[0].id;
  assert.equal((await S.call('DELETE', `/api/backups/${a}`)).status, 409);
});
