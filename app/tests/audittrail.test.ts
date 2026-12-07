// PLT-02 Edit Log: changes are read back with who, when, before and after; only office roles see it. PLT-14: change own password.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => { S = await signedIn('owner'); });
after(async () => { await S.done(); });

test('audit.log: a ledger added and renamed shows both changes with before and after; sales role refused', async () => {
  const id = ok(await S.call('POST', '/api/ledgers', { name: 'Audit Test Party', group_id: await S.group('sd'), party_type: 'customer' })).id;
  const cur = ok(await S.call('GET', `/api/ledgers/${id}`));
  ok(await S.call('PUT', `/api/ledgers/${id}`, { ...cur, name: 'Audit Test Party Renamed' }));
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const r = ok(await S.call('GET', `/api/audit?from=${today}&to=${today}&entity=ledger&q=${id}`));
  const acts = r.rows.filter((x: any) => x.entity_id === id).map((x: any) => x.action);
  assert.deepEqual(acts.sort(), ['insert', 'update']);
  const upd = r.rows.find((x: any) => x.entity_id === id && x.action === 'update');
  assert.equal(upd.after.name, 'Audit Test Party Renamed'); assert.equal(upd.before.name, 'Audit Test Party'); assert.ok(upd.user_name);
  const ch = ok(await S.call('GET', '/api/audit/choices')); assert.ok(ch.entities.includes('ledger')); assert.ok(ch.actions.includes('update'));
  assert.equal((await S.call('GET', `/api/audit?from=${today}&to=2000-01-01`)).status, 400);

  const t = (await S.db.query('select tenant_id from company where id = $1', [S.company])).rows[0].tenant_id;
  const u = (await S.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,'Sales Person') returning id`, [t, `au${Date.now()}@numera.test`])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code='sales'))`, [u, S.company]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, S.company]);
  const res = await S.app.inject({ method: 'GET', url: '/api/audit', headers: { cookie: 'nm_sid=' + tok } });
  assert.equal(res.statusCode, 403);
});
