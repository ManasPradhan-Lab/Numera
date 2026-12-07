// Regression round 9 (plant maintenance PM-01..03, costing and MIS CST-01..03): BUG-51..55.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { downIn } from '../server/src/routes/maintenance.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => {
  S = await signedIn('owner');
  id.brg = ok(await S.call('POST', '/api/items', { name: 'Bearing 6205', hsn: '8482', uqc: 'NOS', gst_rate: 18 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.brg, qty: 20, rate: 250 }));
  id.m = ok(await S.call('POST', '/api/maintenance/machines', { name: 'Press', hours_per_day: 8, installed_on: '2026-04-01' })).id;
});
after(async () => { await S.done(); });

test('BUG-51: meter readings cannot be in the future or before the machine was installed', async () => {
  assert.equal((await S.call('POST', `/api/maintenance/machines/${id.m}/reading`, { date: '2099-01-01', reading: 5000 })).status, 400);
  assert.equal((await S.call('POST', `/api/maintenance/machines/${id.m}/reading`, { date: '2026-03-01', reading: 10 })).status, 400);
  ok(await S.call('POST', `/api/maintenance/machines/${id.m}/reading`, { date: '2026-05-01', reading: 100 }));
});

test('BUG-52: a paused plan cannot start a job; a job cannot be reported for a time to come', async () => {
  const p = ok(await S.call('POST', '/api/maintenance/plans', { machine_id: id.m, title: 'Lubrication', every_days: 7, active: false }));
  assert.equal((await S.call('POST', '/api/maintenance/jobs', { plan_id: p.id })).status, 400);
  assert.equal((await S.call('POST', '/api/maintenance/jobs', { machine_id: id.m, problem: 'Leak', reported_at: '2099-01-01T10:00' })).status, 400);
});

test('BUG-53: spares not before the report; a cancelled spares journal comes off the job, which can then be cancelled', async () => {
  const j = ok(await S.call('POST', '/api/maintenance/jobs', { machine_id: id.m, problem: 'Ram stuck', reported_at: '2026-06-10T10:00' }));
  assert.equal((await S.call('POST', `/api/maintenance/jobs/${j.id}/spares`, { date: '2026-06-01', lines: [{ item_id: id.brg, qty: 1 }] })).status, 400);
  const sp = ok(await S.call('POST', `/api/maintenance/jobs/${j.id}/spares`, { date: '2026-06-10', lines: [{ item_id: id.brg, qty: 2 }] }));
  ok(await S.call('POST', `/api/maintenance/jobs/${j.id}/spares`, { date: '2026-06-10', lines: [{ item_id: id.brg, qty: 1 }] }));
  assert.equal((await S.call('POST', `/api/maintenance/jobs/${j.id}/cancel`, {})).status, 400);
  const sj = (await S.db.query(`select id from stock_doc where company_id = $1 and number = $2`, [S.company, sp.journal])).rows[0].id;
  ok(await S.call('POST', `/api/stock/journals/${sj}/cancel`, { reason: 'Wrong machine' }));
  const x = ok(await S.call('GET', '/api/maintenance/jobs/' + j.id)); assert.equal(x.spares_cost, 250); assert.equal(x.spares.length, 1);
});

test('BUG-54: downtime counted inside the period and up to the working hours of each day', async () => {
  assert.equal(downIn({ reported_at: '2026-11-27T17:00', finished_at: '2026-12-02T11:00' }, '2026-11-24', '2026-11-30', 8), 7 * 60 + 8 * 60 * 3);   // 27th: 7 h, 28-30th: 8 h a day
  assert.equal(downIn({ reported_at: '2026-06-02T10:00', finished_at: '2026-06-02T14:00' }, '2026-06-01', '2026-06-30', 16), 240);
  assert.equal(downIn({ reported_at: '2026-05-30T10:00', finished_at: '2026-06-01T02:00' }, '2026-06-01', '2026-06-30', 8), 120);
});

test('BUG-55: saving the MIS pack without commentary keeps the commentary already written', async () => {
  ok(await S.call('POST', '/api/costing/mis/2026-05', { commentary: 'Board note' }));
  ok(await S.call('POST', '/api/costing/mis/2026-05', {}));
  assert.equal(ok(await S.call('GET', '/api/costing/mis/2026-05')).commentary, 'Board note');
});
