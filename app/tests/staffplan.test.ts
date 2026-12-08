// STP-01..05 Staff planning: conflict rules and auto-plan, roles and staff, shifts with conflicts (overlap, leave, weekly
// limit, appointments), open shifts, templates, copy week, auto-plan, publish, self-service take/swap/drop with approval,
// push to the HRMS roster, analysis, and the module switch.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';
import { forget } from '../server/src/lib/console.ts';
import { at, addDays, weekStart } from '../server/src/apt/core.ts';
import { conflicts, autoPlan, shiftHours, weekOf, utilisation } from '../server/src/pln/core.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const bad = async (p: Promise<any>, re?: RegExp, code = 400) => { const r = await p; assert.equal(r.status, code, JSON.stringify(r.body)); if (re) assert.match(r.body.error, re); return r.body; };
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const WK = addDays(weekStart(today), 14); const NEXT = addDays(WK, 7);   // a Monday two weeks ahead
let asRamesh: (m: string, u: string, b?: any) => Promise<any>;

before(async () => {
  S = await signedIn('owner');
  const emp = async (code: string, name: string, extra: any = {}) => ok(await S.call('POST', '/api/hr/employees', { code, name, doj: '2025-04-01', weekly_off: [0], ...extra })).id;
  id.ramesh = await emp('T1', 'Ramesh Technician', { phone: '9876511111' }); id.suresh = await emp('T2', 'Suresh Technician'); id.anita = await emp('A1', 'Anita Agent', { weekly_off: [6] });
  // Ramesh signs in as an employee to use My Schedule
  const u = (await S.db.query(`insert into app_user (tenant_id, email, name) select tenant_id, $2, 'Ramesh' from company where id = $1 returning id`, [S.company, `ramesh${Date.now()}@numera.test`])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code = 'employee'))`, [u, S.company]);
  await S.db.query(`update employee set user_id = $1 where id = $2`, [u, id.ramesh]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, S.company]);
  asRamesh = async (method, url, payload) => { const r = await S.app.inject({ method: method as any, url, payload, headers: { cookie: 'nm_sid=' + tok } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };
});
after(async () => { await S.done(); });

test('stp.rules: hours, conflicts and auto-plan', () => {
  assert.equal(shiftHours(at('2026-12-14', '09:00'), at('2026-12-14', '17:30'), 30), 8); assert.equal(weekOf(at('2026-12-20', '23:00')), '2026-12-14'); assert.equal(utilisation(24, 48), 50);
  const p = { id: 'p', name: 'P', weekly_off: [0], roles: ['r'], max_week_hours: 16 };
  const s = (d: string, f: string, t: string, emp: string | null = 'p', sid = 'x' + d + f) => ({ id: sid, employee_id: emp, starts: at(d, f), ends: at(d, t), break_min: 0 });
  const ctx = { shifts: [s('2026-12-14', '09:00', '17:00')], leave: [{ employee_id: 'p', from: '2026-12-16', to: '2026-12-16' }], holidays: ['2026-12-17'], bookings: [{ employee_id: 'p', starts: at('2026-12-18', '10:00'), ends: at('2026-12-18', '10:30') }] };
  const k = (d: string, f: string, t: string) => conflicts(p, { starts: at(d, f), ends: at(d, t), break_min: 0, role_id: 'r' }, ctx).map(x => x.kind);
  assert.deepEqual(k('2026-12-14', '16:00', '20:00'), ['overlap']); assert.deepEqual(k('2026-12-15', '09:00', '13:00'), []);
  assert.deepEqual(k('2026-12-16', '09:00', '13:00'), ['leave']); assert.deepEqual(k('2026-12-17', '09:00', '13:00'), ['holiday']); assert.deepEqual(k('2026-12-20', '09:00', '13:00'), ['weekly_off']);
  assert.deepEqual(k('2026-12-18', '09:00', '13:00'), ['appointment']); assert.deepEqual(k('2026-12-15', '09:00', '18:00'), ['week_hours']);
  assert.deepEqual(conflicts(p, { starts: at('2026-12-14', '18:00'), ends: at('2026-12-14', '22:00'), break_min: 0 }, ctx).map(x => x.kind), ['spread']);
  assert.deepEqual(conflicts(p, { starts: at('2026-12-15', '09:00'), ends: at('2026-12-15', '10:00'), break_min: 0, role_id: 'other' }, ctx).map(x => x.kind), ['role']);
  assert.deepEqual(conflicts({ ...p, weekly_off: [2] }, { starts: at('2026-12-15', '09:00'), ends: at('2026-12-15', '10:00'), break_min: 0 }, { ...ctx, roster: [{ employee_id: 'p', date: '2026-12-15', off: false }] }).map(x => x.kind), [], 'roster working day beats weekly off');
  const people = [{ id: 'a', name: 'A', weekly_off: [0], roles: ['r'], max_week_hours: 8 }, { id: 'b', name: 'B', weekly_off: [1], roles: ['r'], max_week_hours: 48 }, { id: 'c', name: 'C', weekly_off: [0], roles: [], max_week_hours: 48 }];
  const open = [{ id: 's1', starts: at('2026-12-14', '09:00'), ends: at('2026-12-14', '17:00'), break_min: 0, role_id: 'r' }, { id: 's2', starts: at('2026-12-15', '09:00'), ends: at('2026-12-15', '17:00'), break_min: 0, role_id: 'r' },
    { id: 's3', starts: at('2026-12-15', '09:00'), ends: at('2026-12-15', '17:00'), break_min: 0, role_id: 'r' }];
  // Monday: B is off (soft), A takes it; Tuesday: A is at the 8-hour limit, B takes one; nobody for the third
  assert.deepEqual(autoPlan(open, people, { shifts: [], leave: [], holidays: [] }), { s1: 'a', s2: 'b' });
});

test('stp01.setup: roles, staff with limits', async () => {
  id.tech = ok(await S.call('POST', '/api/pln/roles', { name: 'Service Technician', color: '#1E7A4C' })).id; id.agent = ok(await S.call('POST', '/api/pln/roles', { name: 'Support Agent' })).id;
  await bad(S.call('POST', '/api/pln/roles', { name: 'Service Technician' }), /already/, 409);
  await bad(S.call('PUT', `/api/pln/members/${id.ramesh}`, { role_ids: [id.tech], max_week_hours: 90 }), /84/);
  ok(await S.call('PUT', `/api/pln/members/${id.ramesh}`, { role_ids: [id.tech], cost_rate: 250, max_week_hours: 48 }));
  ok(await S.call('PUT', `/api/pln/members/${id.suresh}`, { role_ids: [id.tech], cost_rate: 200, max_week_hours: 16 }));
  ok(await S.call('PUT', `/api/pln/members/${id.anita}`, { role_ids: [id.agent], cost_rate: 180 }));
  const L = ok(await S.call('GET', '/api/pln/lists')); assert.equal(L.roles.length, 2); assert.deepEqual(L.people.find((p: any) => p.id === id.ramesh).roles, [id.tech]); assert.ok(L.work.project && L.work.rental);
});

test('stp02.board: shifts, night shift, conflicts, force, open shifts, work links', async () => {
  const proj = ok(await S.call('POST', '/api/projects', { name: 'Chakan Plant AMC', billing: 'none' })).id;
  await bad(S.call('POST', '/api/pln/shifts', { employee_id: id.ramesh, date: WK, from: '09:00', to: '17:00', work_kind: 'project', work_id: '11111111-1111-1111-1111-111111111111' }), /not in this company/);
  id.s1 = ok(await S.call('POST', '/api/pln/shifts', { employee_id: id.ramesh, role_id: id.tech, date: WK, from: '09:00', to: '17:30', break_min: 30, work_kind: 'project', work_id: proj, work_label: 'Chakan AMC visit' })).id;
  await bad(S.call('POST', '/api/pln/shifts', { employee_id: id.ramesh, date: WK, from: '17:00', to: '20:00' }), /already has a shift/, 409);
  await bad(S.call('POST', '/api/pln/shifts', { employee_id: id.ramesh, date: WK, from: '17:00', to: '20:00', force: true }), /already has a shift/, 409);
  const night = ok(await S.call('POST', '/api/pln/shifts', { employee_id: id.anita, role_id: id.agent, date: WK, from: '22:00', to: '06:00', break_min: 30, work_kind: 'other', work_label: 'Night support' }));
  // leave blocks unless forced
  ok(await S.call('GET', '/api/hr/leave-types'));
  const lv = ok(await S.call('POST', '/api/hr/leaves', { employee_id: id.suresh, type: 'CL', from_date: addDays(WK, 1), to_date: addDays(WK, 1), reason: 'Wedding' })); ok(await S.call('POST', `/api/hr/leaves/${lv.id}/approve`));
  await bad(S.call('POST', '/api/pln/shifts', { employee_id: id.suresh, date: addDays(WK, 1), from: '09:00', to: '13:00' }), /on approved leave.*Plan anyway/, 409);
  const forced = ok(await S.call('POST', '/api/pln/shifts', { employee_id: id.suresh, date: addDays(WK, 1), from: '09:00', to: '13:00', force: true })); assert.ok(forced.warnings.some((w: string) => /leave/.test(w)));
  ok(await S.call('DELETE', `/api/pln/shifts/${forced.id}`));
  // weekly limit 16 for Suresh
  ok(await S.call('POST', '/api/pln/shifts', { employee_id: id.suresh, role_id: id.tech, date: WK, from: '08:00', to: '16:00' }));
  ok(await S.call('POST', '/api/pln/shifts', { employee_id: id.suresh, role_id: id.tech, date: addDays(WK, 2), from: '08:00', to: '16:00' }));
  await bad(S.call('POST', '/api/pln/shifts', { employee_id: id.suresh, date: addDays(WK, 3), from: '08:00', to: '10:00' }), /limit 16/, 409);
  // open shifts: three technician slots on Thursday
  const op = ok(await S.call('POST', '/api/pln/shifts', { role_id: id.tech, date: addDays(WK, 3), from: '09:00', to: '17:00', copies: 3, work_kind: 'service', work_label: 'Breakdown calls' })); assert.equal(op.ids.length, 3);
  await bad(S.call('POST', '/api/pln/shifts', { employee_id: id.ramesh, date: WK, from: '09:00', to: '10:00', copies: 2 }), /open shifts/);
  const B = ok(await S.call('GET', `/api/pln/board?week=${addDays(WK, 2)}`)); assert.equal(B.week, WK); assert.equal(B.open.length, 3); assert.equal(B.days.length, 7);
  const r = B.rows.find((x: any) => x.id === id.ramesh); assert.equal(r.hours, 8); assert.equal(r.cost, 2000);
  const n = B.shifts.find((s: any) => s.id === night.id); assert.equal(n.ends, '06:00'); assert.equal(n.hours, 7.5);
  assert.ok(B.rows.find((x: any) => x.id === id.suresh).leave.includes(addDays(WK, 1)));
  const byRole = ok(await S.call('GET', `/api/pln/board?week=${WK}&role=${id.agent}`)); assert.deepEqual(byRole.rows.map((x: any) => x.id), [id.anita]);
});

test('stp03.plan: auto-plan, templates, copy week, publish', async () => {
  const a = ok(await S.call('POST', '/api/pln/auto-plan', { week: WK })); assert.equal(a.filled, 1, 'only Ramesh is free: Suresh is at his limit'); assert.equal(a.still_open, 2);
  id.tpl = ok(await S.call('POST', '/api/pln/templates', { name: 'Helpdesk morning', role_id: id.agent, dows: [1, 2, 3, 4, 5], starts: '09:00', ends: '17:00', break_min: 60, need: 1, work_kind: 'other', work_label: 'Support desk', employee_id: id.anita })).id;
  await bad(S.call('POST', '/api/pln/templates', { name: 'Bad', dows: [], starts: '09:00', ends: '17:00' }), /Tick the days/);
  const g = ok(await S.call('POST', '/api/pln/templates/generate', { week: WK })); assert.equal(g.made, 5);
  assert.equal(ok(await S.call('POST', '/api/pln/templates/generate', { week: WK })).made, 0, 'not twice');
  const B = ok(await S.call('GET', `/api/pln/board?week=${WK}`));
  // Monday morning overlaps Anita's night shift? No: the night shift starts 22:00. All five are hers
  assert.equal(B.shifts.filter((s: any) => s.template_id === id.tpl && s.employee_id === id.anita).length, 5);
  assert.ok(B.drafts > 0);
  // publish: people with mobiles told on WhatsApp (test mode)
  await S.call('POST', '/api/wa/templates/starter', {});
  const pb = ok(await S.call('POST', '/api/pln/publish', { week: WK })); assert.ok(pb.published >= 10); assert.equal(pb.told.whatsapp, 1); assert.ok(pb.told.none >= 1);
  await bad(S.call('POST', '/api/pln/publish', { week: WK }), /Nothing new/, 409);
  const c = ok(await S.call('POST', '/api/pln/copy-week', { from_week: WK, to_week: NEXT })); assert.ok(c.made >= 10);
  const N = ok(await S.call('GET', `/api/pln/board?week=${NEXT}`)); assert.equal(N.drafts, c.made);
});

test('stp04.self: my schedule, take an open shift, swap, approvals', async () => {
  const my = await asRamesh('GET', `/api/me/schedule?week=${WK}`); assert.equal(my.status, 200, JSON.stringify(my.body)); assert.equal(my.body.me.id, id.ramesh); assert.ok(my.body.mine.length >= 2); assert.ok(my.body.open.length >= 1, 'open technician shifts are offered');
  const sh = my.body.open[0];
  const t = await asRamesh('POST', '/api/me/shift-requests', { shift_id: sh.id, kind: 'take' });
  // Ramesh already has the Thursday shift from auto-plan at the same time, so taking another is refused
  assert.equal(t.status, 409); assert.match(t.body.error, /already has a shift/);
  const mine = my.body.mine.find((s: any) => s.date === WK);
  const sw = await asRamesh('POST', '/api/me/shift-requests', { shift_id: mine.id, kind: 'swap', to_employee: id.suresh, note: 'Doctor visit' }); assert.equal(sw.status, 200, JSON.stringify(sw.body));
  assert.equal((await asRamesh('POST', '/api/me/shift-requests', { shift_id: mine.id, kind: 'drop' })).status, 409);
  const q = ok(await S.call('GET', '/api/pln/requests?status=pending')); assert.equal(q.length, 1); assert.equal(q[0].to_name, 'Suresh Technician');
  // Suresh already works Monday 08-16: the swap clashes and cannot be approved
  await bad(S.call('POST', `/api/pln/requests/${sw.body.id}/decide`, { approve: true }), /already has a shift|limit/, 409);
  ok(await S.call('POST', `/api/pln/requests/${sw.body.id}/decide`, { approve: false, answer: 'Nobody free' }));
  const dr = await asRamesh('POST', '/api/me/shift-requests', { shift_id: mine.id, kind: 'drop', note: 'Unwell' }); assert.equal(dr.status, 200);
  ok(await S.call('POST', `/api/pln/requests/${dr.body.id}/decide`, { approve: true }));
  assert.equal((await S.db.query(`select employee_id from pln_shift where id = $1`, [mine.id])).rows[0].employee_id, null, 'dropped shift is open again');
  const no = await S.app.inject({ method: 'GET', url: '/api/me/schedule', headers: { cookie: '' } }); assert.equal(no.statusCode, 401);
  await bad(S.call('GET', '/api/me/schedule'), /not linked/, 404);
});

test('stp05.analysis, roster push and module switch', async () => {
  const hs = ok(await S.call('POST', '/api/hrms/shifts', { code: 'GEN', name: 'General', starts: '09:00', ends: '17:30', break_min: 30 }).catch(() => ({ status: 0 })) as any).id
    ?? (await S.db.query(`insert into shift (company_id, code, name, starts, ends) values ($1,'GEN','General','09:00','17:30') returning id`, [S.company])).rows[0].id;
  const s = ok(await S.call('POST', '/api/pln/shifts', { employee_id: id.ramesh, date: addDays(WK, 4), from: '09:00', to: '17:30', break_min: 30, hr_shift_id: hs }));
  ok(await S.call('POST', '/api/pln/publish', { week: WK, notify: false }));
  const pr = ok(await S.call('POST', '/api/pln/push-roster', { week: WK })); assert.equal(pr.written, 1); assert.ok(pr.skipped > 0);
  assert.equal((await S.db.query(`select shift_id from roster where employee_id = $1 and date = $2`, [id.ramesh, addDays(WK, 4)])).rows[0].shift_id, hs);
  const A = ok(await S.call('GET', `/api/pln/analysis?from=${WK}&to=${addDays(WK, 6)}`));
  const r = A.people.find((x: any) => x.id === id.ramesh); assert.ok(r.hours >= 16); assert.equal(r.capacity, 48); assert.ok(r.utilisation > 30); assert.equal(r.cost, Math.round(r.hours * 250));
  assert.ok(A.byWork.some((w: any) => /Project: Chakan AMC visit/.test(w.name))); assert.ok(A.byRole.some((w: any) => w.name === 'Service Technician')); assert.ok(A.totals.open >= 2);
  assert.equal(A.people.find((x: any) => x.id === id.suresh).capacity, 8, '16 hours less a day of leave');
  await S.db.query(`insert into company_module (company_id, module_key, enabled) values ($1,'staffplan',false) on conflict (company_id, module_key) do update set enabled = false`, [S.company]); forget();
  assert.equal((await S.call('GET', '/api/pln/board')).status, 403);
  await S.db.query(`delete from company_module where company_id = $1 and module_key = 'staffplan'`, [S.company]); forget();
  void s;
});
