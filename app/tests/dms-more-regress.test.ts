// Round 15 regression probes for DMS-05..08 (deeper dealer management).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const pub = async (method: string, url: string, payload?: any) => { const r = await S.app.inject({ method: method as any, url, payload }); let body: any; try { body = JSON.parse(r.body); } catch { body = r.body; } return { status: r.statusCode, body }; };
const T = todayIst(), M = T.slice(0, 7);
const pdfOf = (bytes: number) => Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(bytes, 32), Buffer.from('\n%%EOF')]).toString('base64');

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  const sd = await S.group('sd');
  id.led = ok(await S.call('POST', '/api/ledgers', { name: 'Closing Dealer Traders', group_id: sd, state_code: '27', is_bill_wise: true })).id;
  id.dealer = ok(await S.call('POST', '/api/dealers', { ledger_id: id.led, tier: 'dealer' })).id;
  d.link = ok(await S.call('POST', `/api/dealers/${id.dealer}/link`, { days: 30 }));
  d.apply = ok(await S.call('POST', '/api/dealer-apply-link', {}));
});
after(async () => { await S.done(); });

test('dms15.apply: a 1.5 MB GST certificate (under the 2 MB limit) can be sent on the application link', async () => {
  const r = await pub('POST', '/api/portal/dealer-apply/' + d.apply.token, { firm: 'Big Scan Traders', phone: '9876501234', docs: [{ kind: 'gst', name: 'gst.pdf', file: pdfOf(1500000) }] });
  assert.equal(r.status, 200, 'big document refused: ' + r.status + ' ' + JSON.stringify(r.body).slice(0, 150));
});

test('dms15.closed: a closed dealer\'s link no longer reports payments or returns, or shows the account', async () => {
  ok(await S.call('PUT', `/api/dealers/${id.dealer}`, { status: 'closed' }));
  const acc = await pub('GET', `/api/portal/dealer/${d.link.token}/account`);
  const pay = await pub('POST', `/api/portal/dealer/${d.link.token}/payment`, { amount: 5000, mode: 'neft', utr: 'UTR12345' });
  assert.notEqual(pay.status, 200, 'closed dealer reported a payment');
  assert.notEqual(acc.status, 200, 'closed dealer still sees the account');
});

test('dms15.copy: Copy Last Month with a big cut does not make negative targets', async () => {
  const prev = new Date(Date.UTC(+M.slice(0, 4), +M.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
  const sd = await S.group('sd'); const l2 = ok(await S.call('POST', '/api/ledgers', { name: 'Target Dealer', group_id: sd, state_code: '27' })).id;
  const dd = ok(await S.call('POST', '/api/dealers', { ledger_id: l2, tier: 'dealer' })).id;
  ok(await S.call('PUT', '/api/dms/targets', { month: prev, rows: [{ dealer_id: dd, primary_value: 100000, secondary_value: 50000 }] }));
  const r = await S.call('POST', '/api/dms/targets/copy', { month: M, growth_pct: -150 });
  const neg = (await S.db.query(`select count(*)::int n from dms_target where company_id = $1 and (primary_value < 0 or secondary_value < 0)`, [S.company])).rows[0].n;
  assert.equal(neg, 0, 'negative targets made: ' + JSON.stringify(r.body));
});

test('dms15.approve: an approval that fails half-way leaves no stray customer ledger behind', async () => {
  const a = ok(await pub('POST', '/api/portal/dealer-apply/' + d.apply.token, { firm: 'Half Way Agencies', phone: '9876505678' }));
  const list = ok(await S.call('GET', '/api/dealer-applications')); const ap = list.find((x: any) => x.number === a.number);
  const r = await S.call('POST', `/api/dealer-applications/${ap.id}/approve`, { override: true, note: 'known party', parent_id: '00000000-0000-0000-0000-000000000000' });
  assert.notEqual(r.status, 200);
  const n = (await S.db.query(`select count(*)::int n from ledger where company_id = $1 and name = 'Half Way Agencies'`, [S.company])).rows[0].n;
  assert.equal(n, 0, 'ledger made although the dealer was not: ' + JSON.stringify(r.body));
});

test('dms15.backup: restore as copy works with a dealer application link', async () => {
  const b = ok(await S.call('POST', '/api/backups'));
  const r = await S.call('POST', '/api/backups/restore', { backup_id: b.id });
  assert.equal(r.status, 200, 'restore failed: ' + JSON.stringify(r.body));
  const x = await pub('GET', '/api/portal/dealer-apply/' + d.apply.token); assert.equal(x.body.company, 'Api Test Co', 'apply link now opens the copy');
  // BUG-87: files come back byte for byte
  const q = `select md5(x.bytes) h, octet_length(x.bytes) n from dealer_application_doc x join dealer_application a on a.id = x.application_id where a.company_id = $1`;
  const orig = (await S.db.query(q, [S.company])).rows[0], copy = (await S.db.query(q, [r.body.id || r.body.company_id])).rows[0];
  assert.ok(orig && copy); assert.deepEqual(copy, orig, 'file changed in the restored copy');
});
