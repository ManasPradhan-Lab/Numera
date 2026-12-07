// Regression (test thread, 7 Dec 2026): BUG-28 a company restored as a copy (or split off) kept the owner's consent to share
// figures in peer benchmarks, so the copy joined the pool without being asked and the same business counted twice.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
let S: Awaited<ReturnType<typeof signedIn>>; let copy = '';
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => { S = await signedIn('owner'); });
after(async () => { if (copy) await S.db.query('delete from benchmark_consent where company_id = $1', [copy]); await S.call('POST', '/api/benchmarks/consent', { give: false }); await S.done(); });
test('benchmarks.regress: a restored copy does not inherit consent to share figures', async () => {
  ok(await S.call('POST', '/api/benchmarks/consent', { give: true }));
  const b = ok(await S.call('POST', '/api/backups')); const r = ok(await S.call('POST', '/api/backups/restore', { backup_id: b.id })); copy = r.company_id;
  assert.equal((await S.db.query('select count(*)::int n from benchmark_consent where company_id = $1', [copy])).rows[0].n, 0);
  assert.equal((await S.db.query('select count(*)::int n from benchmark_consent where company_id = $1', [S.company])).rows[0].n, 1);
});
