// TSH-01 weekly timesheet grid and timers; TSH-02 submit and approve weeks (locks the week everywhere).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { signedIn } from './session.ts';
import { checkWeek, lineKey, timerHours, utilisation } from '../server/src/timesheets/week.ts';
import { mondayOf } from '../server/src/lib/timelock.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const lastWeek = addDays(mondayOf(today), -7);
let asRavi: (m: string, u: string, p?: any) => Promise<{ status: number; body: any }>;

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  const tenant = (await S.db.query(`select tenant_id from company where id = $1`, [S.company])).rows[0].tenant_id;
  id.ravi = (await S.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,'Ravi Engineer') returning id`, [tenant, `ravi${Date.now()}@numera.test`])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code = 'sales'))`, [id.ravi, S.company]);
  const tok = randomBytes(24).toString('hex');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), id.ravi, S.company]);
  asRavi = async (m, u, p) => { const r = await S.app.inject({ method: m as any, url: u, payload: p, headers: { cookie: 'nm_sid=' + tok } }); return { status: r.statusCode, body: JSON.parse(r.body || 'null') }; };
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Desai Architects', group_id: await S.group('sd') })).id;
  id.svc = ok(await S.call('POST', '/api/items', { name: 'Consulting', hsn: '998311', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
  id.p = ok(await S.call('POST', '/api/projects', { name: 'Desai Office', billing: 'hourly', customer_ledger_id: id.cus, item_id: id.svc, hourly_rate: 2000, starts_on: '2026-04-01' })).id;
  id.task = ok(await S.call('POST', `/api/projects/${id.p}/tasks`, { name: 'Drawings', est_hours: 8 })).id;
  id.t = ok(await S.call('POST', '/api/hd/tickets', { subject: 'Plotter offline', customer_id: id.cus })).id;
});
after(async () => { await S.done(); });

test('tsh01.calc: line keys, timer rounding, week checks', () => {
  assert.equal(lineKey({ kind: 'project', id: 'p', task_id: null }), 'project:p:'); assert.equal(lineKey({ kind: 'activity', activity: 'Meeting' }), 'activity:Meeting');
  assert.equal(timerHours(60_000), 0.05); assert.equal(timerHours(50 * 60_000), 0.85); assert.equal(timerHours(30 * 3600_000), 24);
  assert.equal(mondayOf('2026-12-13'), '2026-12-07'); assert.equal(mondayOf('2026-12-07'), '2026-12-07');
  checkWeek([[8, 8, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0]], '2026-12-07', '2026-12-08');
  assert.throws(() => checkWeek([[20, 0, 0, 0, 0, 0, 0], [5, 0, 0, 0, 0, 0, 0]], '2026-12-07', '2026-12-08'), /More than 24/);
  assert.throws(() => checkWeek([[0, 0, 1, 0, 0, 0, 0]], '2026-12-07', '2026-12-08'), /future/);
  assert.throws(() => checkWeek([[0.33, 0, 0, 0, 0, 0, 0]], '2026-12-07', '2026-12-08'), /steps of 0.05/);
});

test('tsh01.flow: grid across project, ticket and activity; replaces cells; ticket time shows; timer logs time', async () => {
  const w0 = ok(await S.call('GET', `/api/tsx/week?start=${lastWeek}`)); assert.equal(w0.days.length, 7); assert.ok(w0.options.projects.some((p: any) => p.id === id.p)); assert.ok(w0.options.tickets.some((t: any) => t.id === id.t));
  assert.equal((await S.call('PUT', '/api/tsx/week', { start: addDays(lastWeek, 1), lines: [] })).status, 400);              // not a Monday
  assert.equal((await S.call('PUT', '/api/tsx/week', { start: lastWeek, lines: [{ kind: 'activity', activity: 'Golf', cells: [1] }] })).status, 400);
  let w = ok(await S.call('PUT', '/api/tsx/week', { start: lastWeek, lines: [
    { kind: 'project', id: id.p, task_id: id.task, cells: [4, 4, 4, 4, 4, 0, 0], note: 'Drawings' },
    { kind: 'ticket', id: id.t, cells: [1, 0, 0, 0, 1.5, 0, 0] },
    { kind: 'activity', activity: 'Meeting', cells: [2, 2, 2, 2, 2, 0, 0] }] }));
  assert.equal(w.total, 32.5); assert.deepEqual(w.totals, [7, 6, 6, 6, 7.5, 0, 0]);
  assert.equal(w.lines.find((l: any) => l.kind === 'activity').billable, false);
  // the project and the ticket see the time
  assert.equal(ok(await S.call('GET', `/api/hd/tickets/${id.t}/time`)).total, 2.5);
  // change one cell, drop the meeting line
  w = ok(await S.call('PUT', '/api/tsx/week', { start: lastWeek, lines: [{ kind: 'project', id: id.p, task_id: id.task, cells: [4, 4, 4, 4, 6, 0, 0] }, { kind: 'ticket', id: id.t, cells: [1, 0, 0, 0, 1.5, 0, 0] }] }));
  assert.equal(w.total, 24.5); assert.equal(w.lines.length, 2); assert.equal(w.changed, 6);
  assert.equal((await S.db.query(`select count(*)::int n from timesheet where project_id = $1 and date = $2`, [id.p, addDays(lastWeek, 4)])).rows[0].n, 1);
  // timer
  ok(await S.call('POST', '/api/tsx/timer/start', { kind: 'ticket', id: id.t, note: 'Remote session' }));
  assert.equal(ok(await S.call('GET', '/api/tsx/week')).timer.kind, 'ticket');
  await S.db.query(`update tsx_timer set started_at = now() - interval '50 minutes' where user_id = $1`, [S.user]);
  const st = ok(await S.call('POST', '/api/tsx/timer/stop')); assert.equal(st.hours, 0.85); assert.equal(st.date, today);
  assert.equal((await S.call('POST', '/api/tsx/timer/stop')).status, 409);
  assert.equal(ok(await S.call('GET', `/api/hd/tickets/${id.t}/time`)).total, 3.35);
  // someone else's week only for the approver
  assert.equal((await asRavi('GET', `/api/tsx/week?user=${S.user}`)).status, 403);
  assert.equal(ok(await S.call('GET', `/api/tsx/week?user=${id.ravi}&start=${lastWeek}`)).total, 0);
});

test('tsh02.flow: submit locks the week everywhere; approver sends back or approves; not their own; missing list; settings', async () => {
  ok(await asRavi('PUT', '/api/tsx/week', { start: lastWeek, lines: [{ kind: 'ticket', id: id.t, cells: [3, 3, 0, 0, 0, 0, 0] }] }));
  assert.equal((await asRavi('POST', '/api/tsx/week/submit', { start: mondayOf(addDays(today, 7)) })).status, 400);    // a future week
  const sub = ok(await asRavi('POST', '/api/tsx/week/submit', { start: lastWeek })); assert.equal(sub.status, 'submitted'); assert.equal(sub.hours, 6);
  assert.equal((await asRavi('POST', '/api/tsx/week/submit', { start: lastWeek })).status, 409);
  // locked: grid, ticket time, project time
  assert.equal((await asRavi('PUT', '/api/tsx/week', { start: lastWeek, lines: [{ kind: 'ticket', id: id.t, cells: [4, 3, 0, 0, 0, 0, 0] }] })).status, 409);
  assert.equal((await asRavi('POST', `/api/hd/tickets/${id.t}/time`, { hours: 1, date: lastWeek })).status, 409);
  assert.equal((await asRavi('POST', '/api/timesheets', { project_id: id.p, date: addDays(lastWeek, 2), hours: 1 })).status, 409);
  assert.equal((await asRavi('GET', '/api/tsx/approvals')).status, 403);
  let a = ok(await S.call('GET', '/api/tsx/approvals')); const wk = a.weeks.find((x: any) => x.user_id === id.ravi);
  assert.equal(wk.status, 'submitted'); assert.equal(wk.lines[0].hours, 6);
  assert.ok(a.missing.some((m: any) => m.id === S.user));                     // the owner filled time but did not submit
  assert.equal((await S.call('POST', `/api/tsx/approvals/${wk.id}/reject`, {})).status, 400);   // say why
  ok(await S.call('POST', `/api/tsx/approvals/${wk.id}/reject`, { note: 'Tuesday was a holiday' }));
  ok(await asRavi('PUT', '/api/tsx/week', { start: lastWeek, lines: [{ kind: 'ticket', id: id.t, cells: [3, 0, 0, 0, 0, 0, 0] }] }));   // open again
  ok(await asRavi('POST', '/api/tsx/week/submit', { start: lastWeek }));
  ok(await S.call('POST', `/api/tsx/approvals/${wk.id}/approve`)); assert.equal((await S.call('POST', `/api/tsx/approvals/${wk.id}/approve`)).status, 409);
  // a named approver cannot approve their own week
  ok(await S.call('PUT', '/api/tsx/settings', { activities: 'Meeting, Training, Site visit', week_hours: 40, approvals: true, approver_id: id.ravi }));
  assert.ok(ok(await asRavi('GET', '/api/tsx/approvals')).weeks.length >= 1);
  ok(await S.call('POST', '/api/tsx/week/submit', { start: lastWeek }));
  const mine = ok(await asRavi('GET', '/api/tsx/approvals')).weeks.find((x: any) => x.user_id === S.user);
  ok(await asRavi('POST', `/api/tsx/approvals/${mine.id}/approve`));
  assert.equal(ok(await S.call('GET', '/api/tsx/settings')).week_hours, 40);
  // approvals off: a submitted week is approved at once
  ok(await S.call('PUT', '/api/tsx/settings', { activities: 'Meeting', week_hours: 40, approvals: false }));
  const prev = addDays(lastWeek, -7); ok(await asRavi('PUT', '/api/tsx/week', { start: prev, lines: [{ kind: 'activity', activity: 'Meeting', cells: [1, 0, 0, 0, 0, 0, 0] }] }));
  assert.equal(ok(await asRavi('POST', '/api/tsx/week/submit', { start: prev })).status, 'approved');
});

test('tsh03.utilisation: available pro rata, billable share, by person and by work; cost for owner only', async () => {
  assert.deepEqual(utilisation({ project: 20, ticket: 5, activity: 5, billable: 22.5 }, 45, 7), { available: 45, logged: 30, billable: 22.5, non_billable: 7.5, logged_pct: 66.7, utilisation_pct: 50 });
  assert.equal(utilisation({ project: 0, ticket: 0, activity: 0, billable: 0 }, 40, 14).available, 80);
  const u = ok(await S.call('GET', `/api/tsx/utilisation?from=${addDays(lastWeek, -7)}&to=${today}`));
  const ravi = u.people.find((p: any) => p.name === 'Ravi Engineer'); assert.equal(ravi.ticket, 3); assert.equal(ravi.activity, 1); assert.equal(ravi.billable, 3);
  assert.ok(u.by.some((b: any) => b.label === 'Desai Office' && b.kind === 'project')); assert.ok(u.by.some((b: any) => b.label === 'Desai Architects' && b.kind === 'ticket'));
  assert.notEqual(u.total.cost, null);
  assert.equal((await asRavi('GET', '/api/tsx/utilisation')).status, 403);
  ok(await S.call('PUT', '/api/tsx/settings', { activities: 'Meeting', week_hours: 40, approvals: true, approver_id: id.ravi }));
  assert.equal((await asRavi('GET', '/api/tsx/utilisation')).body.total.cost, null);
  assert.equal((await S.call('GET', '/api/tsx/utilisation?from=2026-12-09&to=2026-12-01')).status, 400);
});
