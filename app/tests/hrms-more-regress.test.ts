// Round 17 regression probes for HR-12..17 (deeper HRMS).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { signedIn } from './session.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const id: Record<string, string> = {}; const U: Record<string, any> = {};
const T = todayIst();
const day = (n: number) => new Date(Date.parse(T + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
async function as(role: string, name: string) {
  const t = (await S.db.query('select tenant_id from company where id = $1', [S.company])).rows[0].tenant_id;
  const u = (await S.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,$3) returning id`, [t, `hm${Date.now()}${Math.random()}@numera.test`, name])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code=$3))`, [u, S.company, role]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, S.company]);
  return { id: u, call: async (method: string, url: string, payload?: unknown) => { const r = await S.app.inject({ method: method as any, url, payload: payload as any, headers: { cookie: 'nm_sid=' + tok } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; } };
}


before(async () => {
  S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  U.ravi = await as('employee', 'Ravi Kumar');
  id.meena = ok(await S.call('POST', '/api/hr/employees', { name: 'Meena Iyer', doj: '2022-04-01', department: 'Sales', designation: 'Sales Manager', pf_on: false, esi_on: false })).id;
  id.ravi = ok(await S.call('POST', '/api/hr/employees', { name: 'Ravi Kumar', doj: '2025-06-01', department: 'Sales', designation: 'Sales Executive', pf_on: false, esi_on: false, user_id: U.ravi.id, manager_id: id.meena })).id;
  id.amit = ok(await S.call('POST', '/api/hr/employees', { name: 'Amit Shah', doj: '2026-05-01', department: 'Stores', designation: 'Storekeeper', pf_on: false, esi_on: false })).id;
});
after(async () => { await S.done(); });

test('hrms17.loop: a department cannot be put under one of its own sub-departments', async () => {
  const a = ok(await S.call('POST', '/api/hrms/org/departments', { code: 'OPS', name: 'Operations' })).id;
  const b = ok(await S.call('POST', '/api/hrms/org/departments', { code: 'LOG', name: 'Logistics', parent_id: a })).id;
  const c = ok(await S.call('POST', '/api/hrms/org/departments', { code: 'FLT', name: 'Fleet', parent_id: b })).id;
  const r = await S.call('PUT', `/api/hrms/org/departments/${a}`, { parent_id: c });
  assert.equal(r.status, 400, 'Operations put under its own grand-child Fleet: ' + r.status);
});

test('hrms17.training: a bad score on one seat saves nothing and raises no skill', async () => {
  const sk = ok(await S.call('POST', '/api/hrms/skills', { name: 'Forklift' })).id;
  const t = ok(await S.call('POST', '/api/hrms/trainings', { title: 'Forklift safety', kind: 'safety', starts_on: day(-1), skill_id: sk, skill_level: 2 })).id;
  ok(await S.call('PUT', `/api/hrms/trainings/${t}`, { employee_ids: [id.ravi, id.amit] }));
  const r = await S.call('POST', `/api/hrms/trainings/${t}/done`, { pass_score: 50, results: [{ employee_id: id.amit, score: 150 }, { employee_id: id.ravi, score: 90 }] });
  assert.equal(r.status, 400);
  const n = (await S.db.query(`select count(*)::int n from employee_skill where skill_id = $1`, [sk])).rows[0].n;
  assert.equal(n, 0, 'a skill was raised though the training was not saved');
});

test('hrms17.pass: a pass score of 0 is taken as 0 (not 50)', async () => {
  const sk = ok(await S.call('POST', '/api/hrms/skills', { name: 'First aid' })).id;
  const t = ok(await S.call('POST', '/api/hrms/trainings', { title: 'First aid basics', kind: 'safety', starts_on: day(-1), skill_id: sk })).id;
  ok(await S.call('PUT', `/api/hrms/trainings/${t}`, { employee_ids: [id.amit] }));
  const r = ok(await S.call('POST', `/api/hrms/trainings/${t}/done`, { pass_score: 0, results: [{ employee_id: id.amit, score: 30 }] }));
  assert.equal(r.skills_raised, 1);
});

test('hrms17.backdate: an employee cannot backdate their own resignation to cut the notice', async () => {
  const r = await U.ravi.call('POST', '/api/me/resign', { reason: 'Moving city', resign_on: day(-60) });
  assert.notEqual(r.status, 200, 'resigned 60 days back, last day ' + r.body?.last_day);
  if (r.status === 200) await S.call('POST', `/api/hrms/exit-cases/${r.body.id}/withdraw`);
});

test('hrms17.recover: a recovery amount in words is refused, not saved as NaN', async () => {
  const a = ok(await S.call('POST', '/api/hrms/emp-assets', { employee_id: id.amit, kind: 'phone', description: 'Redmi 13', value: 12000 })).id;
  const r = await S.call('POST', `/api/hrms/emp-assets/${a}/return`, { condition: 'damaged', recover: 'abc' });
  assert.equal(r.status, 400, 'saved: ' + JSON.stringify((await S.call('GET', '/api/hrms/emp-assets?employee_id=' + id.amit)).body?.[0]?.recover));
});

test('hrms17.interview: an exit interview cannot be written on a withdrawn exit', async () => {
  const x = ok(await S.call('POST', '/api/hrms/exit-cases', { employee_id: id.meena, reason: 'Better offer' })).id;
  ok(await S.call('POST', `/api/hrms/exit-cases/${x}/withdraw`));
  const r = await S.call('POST', `/api/hrms/exit-cases/${x}/interview`, { answers: { why: 'pay' } });
  assert.equal(r.status, 409);
});

test('hrms17.self-area: an employee login cannot open office HR lists (letters, exits, assets, analytics)', async () => {
  for (const u of ['/api/hrms/letters', '/api/hrms/exit-cases', '/api/hrms/emp-assets', '/api/hrms/analytics', '/api/hrms/att-requests', '/api/hrms/skill-matrix', '/api/hrms/org/chart'])
    assert.equal((await U.ravi.call('GET', u)).status, 403, u);
});

test('hrms17.copy: Restore as Copy works with letters, trainings and exits', async () => {
  const tp = ok(await S.call('GET', '/api/hrms/letter-templates')).find((t: any) => t.code === 'CONF');
  ok(await S.call('POST', '/api/hrms/letters', { employee_id: id.amit, template_id: tp.id, fields: { effective: '01-11-2026' } }));
  const b = ok(await S.call('POST', '/api/backups'));
  const r = await S.call('POST', '/api/backups/restore', { backup_id: b.id });
  assert.equal(r.status, 200, 'restore failed: ' + JSON.stringify(r.body));
});
