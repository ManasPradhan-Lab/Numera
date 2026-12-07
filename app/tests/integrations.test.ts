// PLT-08 open API: API keys (read or write, revocable, kept as a hash) and signed webhooks for business events.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';
import { signedIn } from './session.ts';
import { sendWebhooks, privateIp, setWebhookPrivateForTests } from '../server/src/routes/integrations.ts';

let s: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const got: { headers: any; body: string }[] = []; let port = 0; let fail = false;
const srv = createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => { got.push({ headers: req.headers, body: b }); res.statusCode = fail ? 500 : 200; res.end('ok'); }); });
const withKey = (key: string, method: string, url: string, payload?: any) => s.app.inject({ method: method as any, url, payload, headers: { authorization: 'Bearer ' + key } }).then(r => ({ status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }));
before(async () => { s = await signedIn('owner'); await new Promise<void>(r => srv.listen(0, '127.0.0.1', () => { port = (srv.address() as any).port; r(); })); });
after(async () => { setWebhookPrivateForTests(false); srv.close(); await s.done(); });

test('api.keys: a read key reads, a write key writes, keys cannot manage keys, revoked keys stop', async () => {
  const rk = ok(await s.call('POST', '/api/integrations/keys', { name: 'Shop site', scope: 'read' })); assert.match(rk.token, /^nmk_/);
  const wk = ok(await s.call('POST', '/api/integrations/keys', { name: 'Bank feed', scope: 'write' }));
  assert.equal((await withKey(rk.token, 'GET', '/api/ledgers')).status, 200);
  assert.equal((await withKey(rk.token, 'POST', '/api/ledgers', { name: 'X', group_id: await s.group('sd') })).status, 403);
  const made = await withKey(wk.token, 'POST', '/api/ledgers', { name: 'Online Customer', group_id: await s.group('sd') }); assert.equal(made.status, 200, JSON.stringify(made.body));
  assert.equal((await withKey(wk.token, 'GET', '/api/integrations')).status, 403);
  assert.equal((await withKey('nmk_' + 'x'.repeat(32), 'GET', '/api/ledgers')).status, 401);
  ok(await s.call('POST', `/api/integrations/keys/${rk.id}/revoke`, {}));
  assert.equal((await withKey(rk.token, 'GET', '/api/ledgers')).status, 401);
  const list = ok(await s.call('GET', '/api/integrations')); assert.equal(list.keys.length, 2); assert.ok(!JSON.stringify(list).includes(wk.token));
});

test('api.webhooks: public https only; events are queued with the change, signed, and retried', async () => {
  assert.equal((await s.call('POST', '/api/integrations/webhooks', { url: 'http://example.com/x', events: ['voucher.insert'] })).status, 400);
  assert.equal((await s.call('POST', '/api/integrations/webhooks', { url: 'https://127.0.0.1/x', events: ['voucher.insert'] })).status, 400);
  assert.ok(privateIp('10.1.2.3') && privateIp('192.168.0.5') && privateIp('::1') && !privateIp('8.8.8.8'));
  setWebhookPrivateForTests(true);
  const w = ok(await s.call('POST', '/api/integrations/webhooks', { url: `http://127.0.0.1:${port}/hook`, events: ['voucher.insert', 'ledger.insert'] }));
  const rent = ok(await s.call('POST', '/api/ledgers', { name: 'Rent', group_id: await s.group('ie') })).id;
  ok(await s.call('POST', '/api/vouchers', { type: 'payment', date: '2026-06-01', lines: [{ ledger_id: rent, dr: 500 }, { ledger_id: await s.ledger('cash'), cr: 500 }] }));
  assert.equal((await s.call('POST', '/api/vouchers', { type: 'payment', date: '2026-06-01', lines: [{ ledger_id: rent, dr: 500 }, { ledger_id: await s.ledger('cash'), cr: 400 }] })).status, 400);  // refused: nothing queued
  await sendWebhooks(s.db);
  const events = got.map(g => JSON.parse(g.body).event); assert.deepEqual(events.sort(), ['ledger.insert', 'voucher.insert']);
  const v = got.find(g => JSON.parse(g.body).event === 'voucher.insert')!; const [t, sig] = String(v.headers['x-numera-signature']).split(',').map(x => x.split('=')[1]);
  assert.equal(sig, createHmac('sha256', w.secret).update(`${t}.${v.body}`).digest('hex'));
  fail = true; ok(await s.call('POST', `/api/integrations/webhooks/${w.id}/test`, {}));
  const d = ok(await s.call('GET', '/api/integrations')).deliveries.find((x: any) => x.event === 'test'); assert.equal(d.status, 'pending'); assert.equal(d.http_status, 500);
  fail = false; await s.db.query(`update webhook_delivery set next_at = now() where status = 'pending'`); await sendWebhooks(s.db);
  assert.equal(ok(await s.call('GET', '/api/integrations')).hooks[0].sent, 3);
});

test('api.keys regress: a write key cannot split the company, add or list companies, change godown access or the lock date', async () => {
  const wk = ok(await s.call('POST', '/api/integrations/keys', { name: 'Automation', scope: 'write' }));
  for (const [m, u, b] of [['POST', '/api/company/split', { at: '2026-04-01' }], ['POST', '/api/companies', { name: 'Key Co', constitution: 'llp', state: '27', books_from: '2026-04-01' }], ['GET', '/api/companies'],
    ['PUT', `/api/inventory/access/${s.user}`, { godowns: [] }], ['PUT', '/api/period/lock', { date: null }]] as [string, string, any][])
    assert.equal((await withKey(wk.token, m, u, b)).status, 403, `${m} ${u}`);
  setWebhookPrivateForTests(false); const ev = Object.keys(ok(await s.call('GET', '/api/integrations')).events);
  assert.match((await s.call('POST', '/api/integrations/webhooks', { url: 'https://[::1]/h', events: ev.slice(0, 1) })).body.error, /private network/);
});
