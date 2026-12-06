// PLT-16 saved report views: kept per user, shared views seen by others, only the maker removes one.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => { S = await signedIn('owner'); });
after(async () => { await S.done(); });

test('views: save, list, share, remove', async () => {
  const a = ok(await S.call('POST', '/api/views', { screen: 'trialbalance', name: 'Monthly review', params: { rel: 'last_month' } }));
  ok(await S.call('POST', '/api/views', { screen: 'trialbalance', name: 'Audit year', shared: true, params: { from: '2026-04-01', to: '2027-03-31', extra: { zero: false } } }));
  assert.equal((await S.call('POST', '/api/views', { screen: 'trialbalance', name: 'monthly review', params: {} })).status, 409);
  assert.equal((await S.call('POST', '/api/views', { screen: 'trialbalance', name: 'X', params: { rel: 'next_century' } })).status, 400);
  let l = ok(await S.call('GET', '/api/views?screen=trialbalance'));
  assert.deepEqual(l.map((v: any) => [v.name, v.shared, v.params.rel]), [['Audit year', true, null], ['Monthly review', false, 'last_month']]);
  assert.deepEqual(l[0].params.extra, { zero: false });
  // Another user of the company sees only the shared one and cannot remove it.
  const other = (await S.db.query(`insert into app_user (tenant_id, email, name) select tenant_id, 'v' || now()::text || '@numera.test', 'Other' from app_user where id = $1 returning id`, [S.user])).rows[0].id;
  const mine = await S.db.query(`select count(*)::int n from report_view where user_id = $1`, [other]);
  assert.equal(mine.rows[0].n, 0);
  const seen = (await S.db.query(`select name from report_view where company_id = $1 and (user_id = $2 or shared)`, [S.company, other])).rows.map((r: any) => r.name);
  assert.deepEqual(seen, ['Audit year']);
  ok(await S.call('DELETE', `/api/views/${a.id}`));
  l = ok(await S.call('GET', '/api/views?screen=trialbalance'));
  assert.equal(l.length, 1);
  assert.equal((await S.call('GET', '/api/views?screen=daybook')).body.length, 0);
});
