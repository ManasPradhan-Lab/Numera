// PM-01..03 Plant maintenance: machines, preventive plans by days or hours, breakdown jobs with spares from stock, downtime analysis.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { planDue, reliability } from '../server/src/routes/maintenance.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => {
  S = await signedIn('owner');
  id.belt = ok(await S.call('POST', '/api/items', { name: 'V-Belt B52', hsn: '4010', uqc: 'NOS', gst_rate: 18 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.belt, qty: 20, rate: 450 }));
});
after(async () => { await S.done(); });

test('maint.calc: due by days or hours, MTBF / MTTR / availability', () => {
  const p = planDue({ every_days: 30, every_hours: null, last_done_on: '2026-05-01', last_done_hours: null }, 0, '2026-05-28', '2026-04-01');
  assert.equal(p.due_on, '2026-05-31'); assert.equal(p.state, 'due');
  assert.equal(planDue({ every_days: 30, every_hours: null, last_done_on: '2026-05-01', last_done_hours: null }, 0, '2026-06-05', '2026-04-01').state, 'overdue');
  const hrs = planDue({ every_days: null, every_hours: 500, last_done_on: null, last_done_hours: 1000 }, 1300, '2026-05-01', '2026-04-01');
  assert.equal(hrs.due_hours, 1500); assert.equal(hrs.hours_left, 200); assert.equal(hrs.state, 'ok');
  assert.equal(planDue({ every_days: 90, every_hours: 500, last_done_on: '2026-05-01', last_done_hours: 1000 }, 1520, '2026-05-02', '2026-04-01').state, 'overdue');   // hours run out first
  assert.deepEqual(reliability(240, 600, 2), { planned_hours: 240, downtime_hours: 10, breakdowns: 2, mtbf: 115, mttr: 5, availability: 95.8 });
  assert.equal(reliability(240, 0, 0).mtbf, null);
});

test('maint.machine: register with auto code, specs, meter readings that cannot go back', async () => {
  assert.equal((await S.call('POST', '/api/maintenance/machines', { name: '' })).status, 400);
  const m = ok(await S.call('POST', '/api/maintenance/machines', { name: 'CNC Lathe 1', make: 'Ace', model: 'LT-20', criticality: 'A', hours_per_day: 16, warranty_until: '2027-03-31',
    specs: [{ name: 'Power', value: '15 kW' }, { name: '' }] }));
  assert.equal(m.code, 'M0001'); id.m = m.id;
  id.m2 = ok(await S.call('POST', '/api/maintenance/machines', { name: 'Air Compressor', criticality: 'B' })).id;
  ok(await S.call('POST', `/api/maintenance/machines/${id.m}/reading`, { date: '2026-05-01', reading: 1000 }));
  ok(await S.call('POST', `/api/maintenance/machines/${id.m}/reading`, { date: '2026-05-20', reading: 1300 }));
  assert.equal((await S.call('POST', `/api/maintenance/machines/${id.m}/reading`, { date: '2026-05-25', reading: 1200 })).status, 400);
  const g = ok(await S.call('GET', '/api/maintenance/machines/' + id.m));
  assert.equal(g.meter, 1300); assert.equal(g.specs.length, 1); assert.equal(g.readings.length, 2);
  assert.equal((await S.call('POST', '/api/maintenance/machines', { name: 'Dup', code: 'M0001' })).status, 409);
});

test('maint.pm: plan by hours, job copies the checklist, closing it moves the plan on', async () => {
  assert.equal((await S.call('POST', '/api/maintenance/plans', { machine_id: id.m, title: 'Oil change' })).status, 400);
  const p = ok(await S.call('POST', '/api/maintenance/plans', { machine_id: id.m, title: 'Oil change', every_hours: 250, last_done_hours: 1000, checklist: 'Drain oil\nReplace filter\nRefill 20 L' }));
  let pl = ok(await S.call('GET', '/api/maintenance/plans')).find((x: any) => x.id === p.id); assert.equal(pl.state, 'overdue'); assert.equal(pl.due_hours, 1250);
  const j = ok(await S.call('POST', '/api/maintenance/jobs', { plan_id: p.id, reported_at: '2026-05-21T09:00' })); assert.match(j.number, /^MJ\/0001$/);
  assert.equal((await S.call('POST', '/api/maintenance/jobs', { plan_id: p.id })).status, 409);
  const job = ok(await S.call('GET', '/api/maintenance/jobs/' + j.id)); assert.equal(job.kind, 'preventive'); assert.equal(job.checklist.length, 3);
  assert.equal((await S.call('POST', `/api/maintenance/jobs/${j.id}/close`, { finished_at: '2026-05-21T11:00' })).status, 400);   // checklist not ticked
  ok(await S.call('POST', `/api/maintenance/jobs/${j.id}/close`, { started_at: '2026-05-21T09:30', finished_at: '2026-05-21T11:00', labour_cost: 600, checklist: [{ ok: true }, { ok: true }, { ok: false, note: 'Filter out of stock' }] }));
  pl = ok(await S.call('GET', '/api/maintenance/plans')).find((x: any) => x.id === p.id);
  assert.equal(pl.last_done_on, '2026-05-21'); assert.equal(pl.last_done_hours, 1300); assert.equal(pl.due_hours, 1550); assert.equal(pl.state, 'ok');
});

test('maint.breakdown: report, spares from stock at cost, close with cause; downtime counted from the report', async () => {
  assert.equal((await S.call('POST', '/api/maintenance/jobs', { machine_id: id.m, kind: 'breakdown' })).status, 400);
  const j = ok(await S.call('POST', '/api/maintenance/jobs', { machine_id: id.m, problem: 'Spindle not turning', reported_at: '2026-06-02T10:00' }));
  const sp = ok(await S.call('POST', `/api/maintenance/jobs/${j.id}/spares`, { date: '2026-06-02', lines: [{ item_id: id.belt, qty: 2 }] }));
  assert.equal(sp.value, 900); assert.match(sp.journal, /^SJ\//);
  assert.equal((await S.db.query(`select sum(qty)::float q from stock_move where item_id = $1`, [id.belt])).rows[0].q, 18);
  assert.equal((await S.call('POST', `/api/maintenance/jobs/${j.id}/cancel`, {})).status, 400);
  assert.equal((await S.call('POST', `/api/maintenance/jobs/${j.id}/close`, { finished_at: '2026-06-02T14:00', cause: 'Belt snapped' })).status, 400);
  assert.equal((await S.call('POST', `/api/maintenance/jobs/${j.id}/close`, { finished_at: '2026-06-02T09:00', cause: 'Belt snapped', action: 'Replaced' })).status, 400);
  const c = ok(await S.call('POST', `/api/maintenance/jobs/${j.id}/close`, { started_at: '2026-06-02T11:00', finished_at: '2026-06-02T14:00', cause: 'Belt snapped', action: 'Replaced both belts', outside_cost: 1500, technician: 'Ravi' }));
  assert.equal(c.downtime_min, 240);
  const j2 = ok(await S.call('POST', '/api/maintenance/jobs', { machine_id: id.m, problem: 'Noise', reported_at: '2026-06-10T08:00' }));
  ok(await S.call('POST', `/api/maintenance/jobs/${j2.id}/close`, { finished_at: '2026-06-10T10:00', cause: 'belt snapped', action: 'Replaced' }));
  const j3 = ok(await S.call('POST', '/api/maintenance/jobs', { machine_id: id.m2, problem: 'Pressure low', reported_at: '2026-06-11T08:00' }));
  ok(await S.call('POST', `/api/maintenance/jobs/${j3.id}/cancel`, {}));
  const a = ok(await S.call('GET', '/api/maintenance/analysis?from=2026-06-01&to=2026-06-30'));
  const r = a.rows[0]; assert.equal(r.code, 'M0001'); assert.equal(r.breakdowns, 2); assert.equal(r.downtime_hours, 6); assert.equal(r.planned_hours, 480);
  assert.equal(r.mttr, 3); assert.equal(r.mtbf, 237); assert.equal(r.availability, 98.8); assert.equal(r.total_cost, 2400);
  assert.equal(a.rows.find((x: any) => x.code === 'M0002').breakdowns, 0);
  assert.deepEqual(a.causes[0], { cause: 'Belt snapped', count: 2, hours: 6 }); assert.equal(a.spares[0].value, 900);
  const m = ok(await S.call('GET', '/api/maintenance/machines/' + id.m)); assert.equal(m.history.length, 3);
});

test('maint.roles: viewer reads, cannot write', async () => {
  const V = await signedIn('viewer');
  try { ok(await V.call('GET', '/api/maintenance/machines')); assert.equal((await V.call('POST', '/api/maintenance/machines', { name: 'X' })).status, 403); }
  finally { await V.done(); }
});
