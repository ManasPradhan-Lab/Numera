// HR-12..17 deeper HRMS: organisation (departments, grades, designations, positions, chart); attendance regularisation
// from the employee to the manager; training with skills and mandatory compliance; HR letters and assets with people;
// exit with notice, clearance and leaving date; HR analytics.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { signedIn } from './session.ts';
import { mergeLetter, lastDay, attrition, trainingValid } from '../server/src/routes/hrmsplus.ts';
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
  U.meena = await as('employee', 'Meena Iyer'); U.ravi = await as('employee', 'Ravi Kumar');
  id.meena = ok(await S.call('POST', '/api/hr/employees', { name: 'Meena Iyer', doj: '2022-04-01', gender: 'female', dob: '1988-05-10', department: 'Sales', designation: 'Sales Manager', pf_on: false, esi_on: false, user_id: U.meena.id })).id;
  id.ravi = ok(await S.call('POST', '/api/hr/employees', { name: 'Ravi Kumar', doj: '2025-06-01', gender: 'male', dob: '1999-01-20', department: 'Sales', designation: 'Sales Executive', pf_on: false, esi_on: false, user_id: U.ravi.id, manager_id: id.meena })).id;
  id.amit = ok(await S.call('POST', '/api/hr/employees', { name: 'Amit Shah', doj: '2026-05-01', department: 'Stores', designation: 'Storekeeper', pf_on: false, esi_on: false })).id;
});
after(async () => { await S.done(); });

test('hrms.more-rules: letter merge, last day, attrition, training validity', () => {
  assert.deepEqual(mergeLetter('Dear {{name}}, from {{ doj }} as {{designation}}', { name: 'Ravi', doj: '01-06-2025' }), { text: 'Dear Ravi, from 01-06-2025 as {{designation}}', missing: ['designation'] });
  assert.equal(lastDay('2026-12-01', 30), '2026-12-31'); assert.equal(lastDay('2026-12-01', 30, 10), '2026-12-21'); assert.equal(lastDay('2026-12-01', 30, 50), '2026-12-01');
  assert.equal(attrition(2, 10, 10, 365), 20); assert.equal(attrition(1, 0, 0, 365), null);
  assert.equal(trainingValid('2025-01-10', 12, '2026-01-09'), true); assert.equal(trainingValid('2025-01-10', 12, '2026-01-10'), false); assert.equal(trainingValid(null, null, T), false); assert.equal(trainingValid('2020-01-01', null, T), true);
});

test('hrms.org: departments, grades, designations, positions with vacancies, chart', async () => {
  assert.equal((await S.call('POST', '/api/hrms/org/departments', { code: 'S' })).status, 400);
  id.dSales = ok(await S.call('POST', '/api/hrms/org/departments', { code: 'sal', name: 'Sales', head_id: id.meena })).id;
  id.dStores = ok(await S.call('POST', '/api/hrms/org/departments', { code: 'STR', name: 'Stores', parent_id: id.dSales })).id;
  assert.equal((await S.call('POST', '/api/hrms/org/departments', { code: 'X', name: 'sales' })).status, 409);
  assert.equal((await S.call('PUT', `/api/hrms/org/departments/${id.dStores}`, { parent_id: id.dStores })).status, 400);
  const ds = ok(await S.call('GET', '/api/hrms/org/departments')); const sal = ds.find((d: any) => d.id === id.dSales);
  assert.deepEqual([sal.code, sal.head, sal.people], ['SAL', 'Meena Iyer', 2]);
  assert.equal((await S.call('DELETE', `/api/hrms/org/departments/${id.dSales}`)).status, 409);
  assert.equal((await S.call('POST', '/api/hrms/org/grades', { code: 'M1', name: 'Manager', min_ctc: 900000, max_ctc: 600000 })).status, 400);
  id.gM = ok(await S.call('POST', '/api/hrms/org/grades', { code: 'm1', name: 'Manager', rank: 2, min_ctc: 600000, max_ctc: 1200000, notice_days: 60 })).id;
  id.gE = ok(await S.call('POST', '/api/hrms/org/grades', { code: 'E1', name: 'Executive', rank: 1, notice_days: 30 })).id;
  id.desMgr = ok(await S.call('POST', '/api/hrms/org/designations', { name: 'Sales Manager', grade_id: id.gM })).id;
  id.desExe = ok(await S.call('POST', '/api/hrms/org/designations', { name: 'Sales Executive', grade_id: id.gE })).id;
  ok(await S.call('PUT', `/api/hrms/org/designations/${id.desExe}`, { apply_grade: true }));
  ok(await S.call('PUT', '/api/hrms/org/employee', { employee_id: id.meena, grade_id: id.gM }));
  const gs = ok(await S.call('GET', '/api/hrms/org/grades')); assert.deepEqual(gs.map((g: any) => [g.code, g.people]), [['E1', 1], ['M1', 1]]);
  ok(await S.call('PUT', '/api/hrms/org/positions', { department_id: id.dSales, designation_id: id.desExe, sanctioned: 3 }));
  ok(await S.call('PUT', '/api/hrms/org/positions', { department_id: id.dSales, designation_id: id.desMgr, sanctioned: 1 }));
  ok(await S.call('POST', '/api/hrms/openings', { title: 'Sales Executive', department: 'Sales', openings: 1 }));
  const ps = ok(await S.call('GET', '/api/hrms/org/positions')); const exe = ps.positions.find((p: any) => p.designation === 'Sales Executive');
  assert.deepEqual([exe.sanctioned, exe.filled, exe.vacant, exe.openings], [3, 1, 2, 1]);
  assert.deepEqual(ps.unplaced.map((e: any) => e.name), ['Amit Shah']); // Stores exists, Storekeeper is not a designation
  const ch = ok(await S.call('GET', '/api/hrms/org/chart')); const m = ch.find((e: any) => e.id === id.meena), r = ch.find((e: any) => e.id === id.ravi);
  assert.deepEqual([m.depth, m.reports, r.depth], [0, 1, 1]); assert.ok(ch.indexOf(r) === ch.indexOf(m) + 1);
});

test('hrms.att: employee asks, manager approves, day becomes present; limits', async () => {
  const d = day(-3);
  assert.equal((await U.ravi.call('POST', '/api/me/att-requests', { date: day(2), kind: 'wfh', reason: 'x' })).status, 400);
  assert.equal((await U.ravi.call('POST', '/api/me/att-requests', { date: day(-40), kind: 'wfh', reason: 'x' })).status, 400);
  assert.equal((await U.ravi.call('POST', '/api/me/att-requests', { date: d, kind: 'missed_punch', reason: 'Card at home' })).status, 400);
  id.ar = ok(await U.ravi.call('POST', '/api/me/att-requests', { date: d, kind: 'missed_punch', in_time: '09:40', reason: 'Card at home' })).id;
  assert.equal((await U.ravi.call('POST', '/api/me/att-requests', { date: d, kind: 'wfh', reason: 'again' })).status, 409);
  assert.equal((await U.ravi.call('POST', `/api/me/att-requests/${id.ar}/approve`)).status, 403);
  const team = ok(await U.meena.call('GET', '/api/me/att-requests')).team; assert.equal(team.length, 1);
  assert.equal((await U.meena.call('POST', `/api/me/att-requests/${id.ar}/reject`)).status, 400);
  ok(await U.meena.call('POST', `/api/me/att-requests/${id.ar}/approve`));
  const a = (await S.db.query(`select status, to_char(in_time,'HH24:MI') t, source from attendance where employee_id = $1 and date = $2`, [id.ravi, d])).rows[0];
  assert.deepEqual([a.status, a.t, a.source], ['P', '09:40', 'manual']);
  assert.equal((await U.meena.call('POST', `/api/me/att-requests/${id.ar}/approve`)).status, 409);
  const mine = ok(await U.ravi.call('GET', '/api/me/att-requests')).mine[0]; assert.deepEqual([mine.status, mine.marked], ['approved', 'P']);
  // office can raise and decide too
  const o = ok(await S.call('POST', '/api/hrms/att-requests', { employee_id: id.amit, date: day(-1), kind: 'on_duty', reason: 'Bank visit' })).id;
  ok(await S.call('POST', `/api/hrms/att-requests/${o}/reject`, { note: 'Not approved by manager' }));
  assert.equal(ok(await S.call('GET', '/api/hrms/att-requests?status=rejected')).length, 1);
});

test('hrms.training: seats, done with scores raises skills, compliance, my trainings', async () => {
  id.forklift = ok(await S.call('POST', '/api/hrms/skills', { name: 'Forklift' })).id;
  assert.equal((await S.call('POST', '/api/hrms/skills', { name: 'forklift' })).status, 409);
  const fire = ok(await S.call('POST', '/api/hrms/trainings', { title: 'Fire Safety', kind: 'safety', starts_on: day(-400), hours: 2, cost: 3000, mandatory: true, valid_months: 12 }));
  ok(await S.call('PUT', `/api/hrms/trainings/${fire.id}`, { employee_ids: [id.ravi, id.amit] }));
  ok(await S.call('POST', `/api/hrms/trainings/${fire.id}/done`, { results: [{ employee_id: id.amit, attended: false }] }));
  const fl = ok(await S.call('POST', '/api/hrms/trainings', { title: 'Forklift Operation', kind: 'technical', starts_on: day(-5), hours: 8, cost: 8000, skill_id: id.forklift, skill_level: 3, valid_months: 24, departments: ['Stores'] }));
  ok(await S.call('PUT', `/api/hrms/trainings/${fl.id}`, { employee_ids: [id.amit, id.ravi] }));
  ok(await S.call('POST', `/api/hrms/trainings/${fl.id}/done`, { results: [{ employee_id: id.amit, score: 80, feedback: 5 }, { employee_id: id.ravi, score: 30, feedback: 3 }] }));
  assert.equal((await S.call('POST', `/api/hrms/trainings/${fl.id}/done`, {})).status, 409);
  const list = ok(await S.call('GET', '/api/hrms/trainings')); const f = list.find((t: any) => t.id === fl.id);
  assert.deepEqual([f.number, f.attended, f.avg_feedback, f.cost_per_head], ['TR/0002', 2, 4, 4000]);
  const mx = ok(await S.call('GET', '/api/hrms/skill-matrix')); assert.deepEqual(mx.cells.map((c: any) => [c.employee_id === id.amit, c.level]), [[true, 3]]);
  ok(await S.call('PUT', '/api/hrms/employee-skills', { employee_id: id.ravi, skill_id: id.forklift, level: 1 }));
  assert.equal((await S.call('PUT', '/api/hrms/employee-skills', { employee_id: id.ravi, skill_id: id.forklift, level: 7 })).status, 400);
  // Fire Safety: mandatory for all; Ravi attended 400 days ago (lapsed after 12 months), Amit and Meena never
  const cp = ok(await S.call('GET', '/api/hrms/training-compliance')); const fs = cp.rows.filter((r: any) => r.training === 'Fire Safety');
  assert.equal(fs.length, 3); assert.equal(fs.every((r: any) => !r.ok), true); assert.ok(fs.find((r: any) => r.employee_id === id.ravi).last);
  const me = ok(await U.ravi.call('GET', '/api/me/trainings')); assert.equal(me.trainings.length, 2); assert.deepEqual(me.skills.map((s: any) => [s.name, s.level]), [['Forklift', 1]]);
});

test('hrms.letters-assets: templates, merge with missing fields refused, numbered letter, assets out and back', async () => {
  const ts = ok(await S.call('GET', '/api/hrms/letter-templates')); assert.equal(ts.length, 7); const warn = ts.find((t: any) => t.code === 'WARN');
  const pv = ok(await S.call('POST', '/api/hrms/letters/preview', { employee_id: id.ravi, template_id: warn.id })); assert.deepEqual(pv.missing, ['matter']);
  assert.equal((await S.call('POST', '/api/hrms/letters', { employee_id: id.ravi, template_id: warn.id })).status, 400);
  const l = ok(await S.call('POST', '/api/hrms/letters', { employee_id: id.ravi, template_id: warn.id, fields: { matter: 'you were late on 5 days in November' } })); assert.equal(l.number, 'HL/0001');
  const full = ok(await S.call('GET', `/api/hrms/letters/${l.id}`)); assert.match(full.body, /Ravi Kumar \(E\d+\)/); assert.match(full.body, /late on 5 days/);
  assert.equal(ok(await U.ravi.call('GET', '/api/me/letters')).length, 1); assert.equal(ok(await U.meena.call('GET', '/api/me/letters')).length, 0);
  ok(await S.call('PUT', '/api/hrms/letter-templates', { code: 'TRF', kind: 'transfer', title: 'Transfer Letter', body: 'Dear {{name}}, you move to {{place}} from {{effective}}.' }));
  assert.equal(ok(await S.call('GET', '/api/hrms/letter-templates')).length, 8);
  assert.equal((await S.call('POST', '/api/hrms/emp-assets', { employee_id: id.ravi, kind: 'car' })).status, 400);
  id.lap = ok(await S.call('POST', '/api/hrms/emp-assets', { employee_id: id.ravi, kind: 'laptop', description: 'Dell Latitude 5440', serial_no: 'DL123', value: 65000, issued_on: '2025-06-01' })).id;
  id.sim = ok(await S.call('POST', '/api/hrms/emp-assets', { employee_id: id.ravi, kind: 'sim', description: 'Jio 98xxxx', value: 0 })).id;
  assert.equal(ok(await U.ravi.call('GET', '/api/me/assets')).length, 2);
});

test('hrms.exit: resign, accept with buy-out and clearance, assets block, clear sets leaving date', async () => {
  ok(await S.call('PUT', '/api/hrms/org/employee', { employee_id: id.ravi, grade_id: id.gE }));
  const r = ok(await U.ravi.call('POST', '/api/me/resign', { reason: 'Higher studies', resign_on: T }));
  assert.equal(r.last_day, day(30));
  assert.equal((await U.ravi.call('POST', '/api/me/resign', { reason: 'again' })).status, 409);
  ok(await U.ravi.call('POST', '/api/me/exit/withdraw'));
  const r2 = ok(await U.ravi.call('POST', '/api/me/resign', { reason: 'Higher studies', resign_on: T }));
  assert.equal((await S.call('POST', `/api/hrms/exit-cases/${r2.id}/clear`)).status, 409);
  assert.equal((await S.call('POST', `/api/hrms/exit-cases/${r2.id}/accept`, { buyout_days: 40 })).status, 400);
  ok(await S.call('POST', `/api/hrms/exit-cases/${r2.id}/accept`, { buyout_days: 10 }));
  let x = ok(await S.call('GET', `/api/hrms/exit-cases/${r2.id}`));
  assert.equal(x.last_day, day(20)); assert.equal(x.assets_out.length, 2); assert.equal(x.items, 8); assert.equal(x.pending, 8);
  assert.equal((await S.call('POST', `/api/hrms/exit-cases/${r2.id}/clear`)).status, 409);
  const lapItem = x.clearance.find((k: any) => k.asset_id === id.lap);
  assert.equal((await S.call('PUT', `/api/hrms/exit-cases/${r2.id}/clearance/${lapItem.id}`, { status: 'cleared' })).status, 400);
  ok(await S.call('POST', `/api/hrms/emp-assets/${id.lap}/return`, { condition: 'damaged', recover: 5000 }));
  ok(await S.call('POST', `/api/hrms/emp-assets/${id.sim}/return`, {}));
  ok(await S.call('POST', `/api/hrms/exit-cases/${r2.id}/interview`, { answers: { why: 'Studies abroad', rejoin: 'Yes' } }));
  x = ok(await S.call('GET', `/api/hrms/exit-cases/${r2.id}`)); assert.equal(x.recover, 5000); assert.equal(x.pending, 5);
  for (const k of x.clearance.filter((k: any) => k.status === 'pending')) {
    if (k.area === 'it') assert.equal((await S.call('PUT', `/api/hrms/exit-cases/${r2.id}/clearance/${k.id}`, { status: 'waived' })).status, 400);
    ok(await S.call('PUT', `/api/hrms/exit-cases/${r2.id}/clearance/${k.id}`, k.area === 'it' ? { status: 'waived', note: 'No e-mail login' } : { status: 'cleared' }));
  }
  assert.equal(ok(await S.call('POST', `/api/hrms/exit-cases/${r2.id}/clear`)).dol, day(20));
  assert.equal((await S.db.query(`select to_char(dol,'YYYY-MM-DD') d from employee where id = $1`, [id.ravi])).rows[0].d, day(20));
  const me = ok(await U.ravi.call('GET', '/api/me/exit')); assert.equal(me.status, 'cleared');
  assert.equal((await S.call('POST', '/api/hrms/exit-cases', { employee_id: id.ravi, kind: 'termination', reason: 'x' })).status, 409);
});

test('hrms.analytics: headcount, joiners, leavers, bands and departments; office only', async () => {
  await S.db.query(`update employee set dol = $2 where id = $1`, [id.ravi, day(-1)]); // left within the period
  const a = ok(await S.call('GET', '/api/hrms/analytics'));
  assert.equal(a.headcount, 2); assert.equal(a.leavers, 1); assert.equal(a.joiners, 1); assert.ok(a.attrition_pct > 0);
  assert.equal(a.early_leavers, 0); assert.equal(a.months.length, 12);
  assert.deepEqual(a.departments.map((d: any) => [d.department, d.headcount, d.left]).sort(), [['Sales', 1, 1], ['Stores', 1, 0]]);
  assert.equal(a.exit_reasons[0].reason, 'resignation');
  assert.equal(a.gender.find((g: any) => g.gender === 'Female').n, 1); assert.equal(a.age_unknown, 1);
  assert.equal((await U.meena.call('GET', '/api/hrms/analytics')).status, 403);
  assert.equal((await U.meena.call('GET', '/api/hrms/org/departments')).status, 403);
});
