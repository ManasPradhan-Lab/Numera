// CAR1 CA review checklist: built-in checks seeded once, CA marks Done / Needs Change with a comment, team marks Fixed,
// roles enforced, own checks can be added and removed, export for the progress page.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { signedIn } from './session.ts';
import { CHECKS } from '../server/src/routes/careview.ts';

let O: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => { O = await signedIn('owner'); });
after(async () => { await O.done(); });

const as = async (role: string) => {
  // A second user of the same company in another role, sharing O's company.
  const S = await signedIn(role);
  await S.db.query(`update app_session set company_id = $1 where user_id = $2`, [O.company, S.user]);
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code=$3))`, [S.user, O.company, role]);
  return S;
};

test('careview: built-in checks seeded once, keys unique, screens are menu codes', async () => {
  assert.equal(new Set(CHECKS.map(c => c.key)).size, CHECKS.length);
  const feats = new Set(JSON.parse(readFileSync(new URL('../progress/features.json', import.meta.url), 'utf8')).features.map((f: any) => f.id));
  for (const k of CHECKS) if (k.feature_id) assert.ok(feats.has(k.feature_id), k.key + ' ' + k.feature_id);
  const { CODES } = await import('../web/src/lib/menu.ts');
  for (const c of CHECKS) assert.ok(CODES[c.screen], `${c.key}: unknown screen ${c.screen}`);
  const a = ok(await O.call('GET', '/api/ca-review')); const b = ok(await O.call('GET', '/api/ca-review'));
  assert.equal(a.rows.length, CHECKS.length); assert.equal(b.rows.length, CHECKS.length);
  assert.deepEqual(a.totals, { all: CHECKS.length, open: CHECKS.length, done: 0, change: 0, fixed: 0 });
  assert.deepEqual(a.can, { review: true, fix: true, add: true });
});

test('careview: CA marks done and needs change; team marks fixed; history kept; export', async () => {
  const CA = await as('ca_reviewer'); const AC = await as('accountant');
  try {
    const list = ok(await CA.call('GET', '/api/ca-review')); assert.deepEqual(list.can, { review: true, fix: false, add: true });
    const [tb, gst] = [list.rows.find((x: any) => x.key === 'rep-tb'), list.rows.find((x: any) => x.key === 'gst-b2b')];
    let x = ok(await CA.call('POST', `/api/ca-review/${tb.id}/mark`, { status: 'done', comment: 'Ties.' }));
    assert.equal(x.status, 'done'); assert.equal(x.reviewer, 'Api Tester'); assert.ok(x.reviewed_at);
    assert.equal((await CA.call('POST', `/api/ca-review/${gst.id}/mark`, { status: 'change' })).status, 400);   // comment needed
    ok(await CA.call('POST', `/api/ca-review/${gst.id}/mark`, { status: 'change', comment: 'Show place of supply on the print' }));
    assert.equal((await CA.call('POST', `/api/ca-review/${gst.id}/mark`, { status: 'fixed' })).status, 403);   // CA cannot mark fixed
    assert.equal((await AC.call('POST', `/api/ca-review/${gst.id}/mark`, { status: 'done' })).status, 403);   // accountant cannot sign off
    assert.equal((await AC.call('POST', `/api/ca-review/${tb.id}/mark`, { status: 'fixed' })).status, 400);   // only after Needs Change
    x = ok(await AC.call('POST', `/api/ca-review/${gst.id}/mark`, { status: 'fixed', comment: 'Added in print' }));
    assert.equal(x.status, 'fixed'); assert.equal(x.comment, 'Added in print');
    x = ok(await CA.call('POST', `/api/ca-review/${gst.id}/mark`, { status: 'done', comment: 'Rechecked' }));
    assert.deepEqual(x.history.map((e: any) => e.status), ['change', 'fixed', 'done']);
    const t = ok(await O.call('GET', '/api/ca-review')).totals; assert.equal(t.done, 2); assert.equal(t.open, CHECKS.length - 2);
    const ex = ok(await CA.call('GET', '/api/ca-review/export')).reviews;
    assert.deepEqual(ex.map((e: any) => e.key), ['gst-b2b', 'rep-tb']); assert.equal(ex[0].reviewer, 'Api Tester');
    assert.equal((await CA.call('POST', `/api/ca-review/${tb.id}/mark`, { status: 'maybe' })).status, 400);
  } finally { await CA.done(); await AC.done(); }
});

test('careview: own checks added and removed; built-ins stay; viewer reads only; other roles refused', async () => {
  const V = await as('viewer'); const SL = await as('sales');
  try {
    assert.equal((await O.call('POST', '/api/ca-review', { area: 'GST', title: '' })).status, 400);
    const id = ok(await O.call('POST', '/api/ca-review', { area: 'GST', screen: 'g101', title: 'Amendments table', steps: 'Amend an invoice', expected: 'Shows in 9A' })).id;
    const rows = ok(await V.call('GET', '/api/ca-review')).rows; const mine = rows.find((x: any) => x.id === id);
    assert.equal(mine.screen, 'G101'); assert.equal(mine.sort, Math.max(...rows.map((x: any) => x.sort)));
    assert.equal((await V.call('POST', `/api/ca-review/${id}/mark`, { status: 'done' })).status, 403);
    assert.equal((await V.call('POST', '/api/ca-review', { title: 'x' })).status, 403);
    assert.equal((await SL.call('GET', '/api/ca-review')).status, 403);
    assert.equal((await O.call('DELETE', `/api/ca-review/${rows[0].id}`)).status, 409);
    ok(await O.call('DELETE', `/api/ca-review/${id}`));
    assert.equal(ok(await O.call('GET', '/api/ca-review')).rows.length, CHECKS.length);
  } finally { await V.done(); await SL.done(); }
});
