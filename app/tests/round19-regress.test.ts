// Round 19 regression probes: modules added on 8 Dec under permission profiles and role reach (BUG-99); migrations by number (BUG-98).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';
import { byNumber } from '../db/migrator.ts';

let s: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const tag = Date.now() + '' + Math.floor(Math.random() * 1000);
async function user(role: string, profile?: string) {
  const t = (await s.db.query('select tenant_id from company where id = $1', [s.company])).rows[0].tenant_id;
  const u = (await s.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,$3) returning id`, [t, `r19${role}${Math.random()}${tag}@numera.test`, role])).rows[0].id;
  await s.db.query(`insert into user_company (user_id, company_id, role_id, profile_id) values ($1,$2,(select id from role where tenant_id is null and code=$3),$4)`, [u, s.company, role, profile ?? null]);
  const tok = randomBytes(32).toString('base64url');
  await s.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, s.company]);
  return async (method: string, url: string, payload?: unknown) => (await s.app.inject({ method: method as any, url, payload: payload as any, headers: { cookie: 'nm_sid=' + tok } })).statusCode;
}
const NEW = { Marketing: '/api/mkt/summary', Fleet: '/api/fleet/documents', WhatsApp: '/api/wa/numbers', ESG: '/api/esg/sites', PLM: '/api/plm/boms', Rental: '/api/rent/bookings', eCommerce: '/api/ecom/dashboard', 'Customer Portal': '/api/cportal/inbox' };
before(async () => { s = await signedIn('owner'); });
after(async () => { await s.done(); });

test('r19.migrations: run by number, so 1000+ come after 999 and 155a after 155', () => {
  const l = readdirSync('db/migrations').filter(f => f.endsWith('.sql')).sort(byNumber);
  assert.ok(l.indexOf('1200_whatsapp.sql') > l.indexOf('601_marketing_campaigns.sql'));
  assert.ok(l.indexOf('1000_ecommerce.sql') > l.indexOf('900_console.sql'));
  assert.equal(l.indexOf('155a_exim_receipts.sql'), l.indexOf('155_exim.sql') + 1);
});

test('r19.profile: an "HRMS only" profile does not reach the new modules', async () => {
  const p = ok(await s.call('POST', '/api/access/profiles', { name: 'HRMS only ' + tag, base_role: 'accountant', perms: { HRMS: 'vcedax' } })).id;
  const me = await user('accountant', p);
  assert.equal(await me('GET', '/api/hr/employees'), 200);
  for (const [m, u] of Object.entries(NEW)) assert.equal(await me('GET', u), 403, m);
});

test('r19.profile-own: a "Marketing only" profile keeps Marketing and nothing else new', async () => {
  const p = ok(await s.call('POST', '/api/access/profiles', { name: 'Mkt only ' + tag, base_role: 'accountant', perms: { Marketing: 'vcedax' } }));
  assert.equal(p.perms.Marketing, 'vcedax', 'Marketing right dropped from the profile');
  const me = await user('accountant', p.id);
  assert.equal(await me('GET', NEW.Marketing), 200);
  assert.equal(await me('GET', NEW.Fleet), 403);
});

test('r19.roles: store and purchase logins do not reach WhatsApp chats, Marketing, ESG or Helpdesk', async () => {
  const store = await user('store'), purchase = await user('purchase');
  for (const u of [NEW.WhatsApp, NEW.Marketing, NEW.ESG]) { assert.equal(await store('GET', u), 403, 'store ' + u); assert.equal(await purchase('GET', u), 403, 'purchase ' + u); }
  assert.equal(await purchase('GET', '/api/hd/agents'), 403);
  assert.equal(await store('GET', NEW.Fleet), 200);
});

test('r19.copy: Restore as Copy works with marketing, help-centre, customer-portal links and gives the copy new keys (BUG-101)', async () => {
  ok(await s.call('POST', '/api/mkt/contacts', { name: 'Copy Test', email: `copy${tag}@example.test` }));
  ok(await s.call('POST', '/api/mkt/surveys', { name: 'NPS copy', kind: 'nps' }));
  ok(await s.call('POST', '/api/mkt/forms', { name: 'Web', title: 'Price list', fields: [{ key: 'name' }, { key: 'email', required: true }], consents: ['email'] }));
  const key = ok(await s.call('POST', '/api/hd/portal/help-link')).public_key;
  ok(await s.call('PUT', '/api/cportal/settings', { portal_on: true }));
  const hook = (await s.db.query(`select hook_key from cp_setting where company_id = $1`, [s.company])).rows[0]?.hook_key;
  const b = ok(await s.call('POST', '/api/backups'));
  const r = await s.call('POST', '/api/backups/restore', { backup_id: b.id });
  assert.equal(r.status, 200, 'restore failed: ' + JSON.stringify(r.body));
  const nc = r.body.company_id;
  const k2 = (await s.db.query(`select public_key from hd_setting where company_id = $1`, [nc])).rows[0]?.public_key;
  assert.ok(k2 && k2 !== key, 'copy shares the help-centre link');
  if (hook) assert.notEqual((await s.db.query(`select hook_key from cp_setting where company_id = $1`, [nc])).rows[0]?.hook_key, hook);
});
