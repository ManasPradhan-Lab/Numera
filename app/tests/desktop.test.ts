// EDN-03/04/05 desktop edition: first-run owner, office-network guard, desktop routes, encrypted cloud copy and restore
// into another account (a new computer). The built-in PostgreSQL itself is checked by hand (it will not run as root).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { signedIn } from './session.ts';
import { isPrivateIp, firstOwner, firstRunNeeded, type DesktopCtx } from '../server/src/routes/desktop.ts';
import { sealCopy, openCopy, newSyncKey } from '../server/src/lib/synccrypt.ts';

let cloud: Awaited<ReturnType<typeof signedIn>>; let desk: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
let saved = 0; let base = '';
const ctx: DesktopCtx = { dataDir: mkdtempSync(join(tmpdir(), 'nmdesk-')), version: 'test', port: () => 4320, save: () => { saved++; },
  config: { db_password: 'x', session_secret: 'y', pg_port: 1, app_port: 4320, mode: 'local', anthropic_api_key: '', sync: { on: false, url: '', key: '', company_id: null, every_hours: 6, last_at: null, last_marker: null, last_error: null, last_size: null } } };

before(async () => {
  cloud = await signedIn('owner');
  await cloud.app.listen({ port: 0, host: '127.0.0.1' }); base = `http://127.0.0.1:${(cloud.app.server.address() as any).port}`;
  desk = await signedIn('owner', 'proprietor', '2026-04-01', { desktop: ctx });
});
after(async () => { await desk.done(); await cloud.done(); });

test('desktop: office-network guard knows private addresses', () => {
  for (const ip of ['127.0.0.1', '::1', '10.1.2.3', '172.16.0.9', '172.31.255.1', '192.168.1.10', '::ffff:192.168.0.5', '100.64.1.1', 'fd12::1', 'fe80::1']) assert.ok(isPrivateIp(ip), ip);
  for (const ip of ['8.8.8.8', '172.32.0.1', '11.0.0.1', '203.0.113.5', '::ffff:49.36.1.2', '2401:4900::1']) assert.ok(!isPrivateIp(ip), ip);
});

test('desktop: cloud copy is encrypted with the sync key', () => {
  const k = newSyncKey(); const s = sealCopy(Buffer.from('books'), k);
  assert.ok(!s.includes(Buffer.from('books'))); assert.equal(openCopy(s, k).toString(), 'books');
  assert.throws(() => openCopy(s, newSyncKey()), /could not be opened/);
});

test('desktop: first run makes the owner and company once', async () => {
  const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  try {
    assert.equal(await firstRunNeeded(db), false);   // the shared test database already has users
    await assert.rejects(firstOwner(db, { name: 'A', email: 'a@b.in', password: 'Strong-pass-123', company: 'X' }), /already set up/);
    await assert.rejects(firstOwner(db, { name: 'A', email: 'bad', password: 'Strong-pass-123', company: 'X' }), /valid email/);
    await assert.rejects(firstOwner(db, { name: 'A', email: 'a@b.in', password: 'short', company: 'X' }), /password|characters/i);
  } finally { await db.end(); }
  const f = await desk.call('GET', '/api/first-run'); assert.equal(f.status, 200); assert.equal(f.body.needed, false);
  assert.equal((await cloud.call('GET', '/api/first-run')).status, 404);   // the online app has no first-run
});

test('desktop: this computer, office server mode, AI key', async () => {
  const d = ok(await desk.call('GET', '/api/desktop')); assert.equal(d.mode, 'local'); assert.equal(d.data_dir, ctx.dataDir); assert.equal(d.sync.on, false);
  assert.equal(ok(await cloud.call('GET', '/api/desktop')).desktop, false);
  const m = ok(await desk.call('PUT', '/api/desktop/mode', { mode: 'server' })); assert.equal(m.mode, 'server'); assert.equal(m.restart, true); assert.ok(saved > 0);
  ok(await desk.call('PUT', '/api/desktop/mode', { mode: 'local' }));
  assert.equal((await desk.call('PUT', '/api/desktop/mode', { mode: 'cloud' })).status, 400);
  assert.equal((await desk.call('PUT', '/api/desktop/ai-key', { key: 'hello' })).status, 400);
  const old = process.env.ANTHROPIC_API_KEY;
  try { assert.equal(ok(await desk.call('PUT', '/api/desktop/ai-key', { key: 'sk-ant-api03-' + 'a'.repeat(40) })).ai_key_set, true); }
  finally { ok(await desk.call('PUT', '/api/desktop/ai-key', { key: '' })); if (old) process.env.ANTHROPIC_API_KEY = old; }
});

test('desktop: cloud copy goes up encrypted and restores on a new computer', async () => {
  // some books on the desktop
  const cust = ok(await desk.call('POST', '/api/ledgers', { name: 'Desk Customer', group_id: await desk.group('sd'), opening: 12500, opening_dc: 'Dr' })).id;
  // the owner makes a key in the online app
  const k = ok(await cloud.call('POST', '/api/sync/keys', { label: 'Counter PC' })); assert.match(k.key, /^nsk_/);
  assert.equal((await cloud.db.query('select token_hash from sync_key where id = $1', [k.id])).rows[0].token_hash.length, 64);   // only the hash
  assert.equal((await desk.call('PUT', '/api/desktop/sync', { url: base, key: 'nsk_' + 'x'.repeat(43) })).status, 401);
  const on = ok(await desk.call('PUT', '/api/desktop/sync', { url: base, key: k.key, every_hours: 3 }));
  assert.equal(on.sync.on, true); assert.equal(on.sync.every_hours, 3); assert.equal(on.cloud_company, 'Api Test Co');
  const up = ok(await desk.call('POST', '/api/desktop/sync/now')); assert.ok(up.size > 100);
  const row = (await cloud.db.query('select data, source_name from sync_snapshot where key_id = $1', [k.id])).rows[0];
  assert.ok(!row.data.includes(Buffer.from('Desk Customer'))); assert.equal(row.source_name, 'Api Test Co');
  const copies = ok(await cloud.call('GET', '/api/sync/copies')); assert.equal(copies.length, 1);
  // a new computer = another account: restore the latest copy there
  const fresh = await signedIn('owner', 'proprietor', '2026-04-01', { desktop: { ...ctx, config: { ...ctx.config, sync: { ...ctx.config.sync, on: false, key: '', url: '' } } } });
  try {
    const r = ok(await fresh.call('POST', '/api/desktop/sync/restore', { url: base, key: k.key }));
    assert.match(r.name, /from cloud/);
    const l = (await fresh.db.query(`select l.opening_balance::float ob, c.tenant_id from ledger l join company c on c.id = l.company_id where l.company_id = $1 and l.name = 'Desk Customer'`, [r.company_id])).rows[0];
    assert.equal(l.ob, 12500);
    const t = (await fresh.db.query('select tenant_id from app_user where id = $1', [fresh.user])).rows[0].tenant_id; assert.equal(l.tenant_id, t);
    assert.equal((await fresh.db.query(`select count(*)::int n from user_company where company_id = $1`, [r.company_id])).rows[0].n, 1);
    await fresh.db.query('delete from company where id = $1', [r.company_id]).catch(() => {});
  } finally { await fresh.done(); }
  // revoked key stops working
  ok(await cloud.call('DELETE', `/api/sync/keys/${k.id}`));
  assert.equal((await desk.call('POST', '/api/desktop/sync/now')).status, 401);
  void cust;
});
