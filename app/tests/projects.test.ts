// PRJ-01..04 Projects, tasks, timesheets, billing (hourly, milestone, retainer) and profitability.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => {
  S = await signedIn('owner');
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Desai Architects', group_id: await S.group('sd'), is_bill_wise: true })).id;
  id.exp = ok(await S.call('POST', '/api/ledgers', { name: 'Freelancer Fees', group_id: await S.group('ie') })).id;
  id.cash = ok(await S.call('POST', '/api/ledgers', { name: 'Project Cash', group_id: await S.group('cash') })).id;
  id.svc = ok(await S.call('POST', '/api/items', { name: 'Design consultancy', hsn: '998391', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
  ok(await S.call('PUT', `/api/people/${S.user}/rate`, { cost_rate: 500 }));
});
after(async () => { await S.done(); });

test('projects: hourly project, tasks and time; billing hours once; profit with time cost and booked cost', async () => {
  assert.match((await S.call('POST', '/api/projects', { name: 'Desai Office', billing: 'hourly', customer_ledger_id: id.cus, item_id: id.svc })).body.error, /rate for an hour/);
  const p = ok(await S.call('POST', '/api/projects', { name: 'Desai Office', billing: 'hourly', customer_ledger_id: id.cus, item_id: id.svc, hourly_rate: 2000, budget_hours: 20, starts_on: '2026-10-01' }));
  id.p = p.id;
  ok(await S.call('POST', `/api/projects/${id.p}/tasks`, { name: 'Concept drawings', owner_id: S.user, est_hours: 8 }));
  const d = ok(await S.call('GET', `/api/projects/${id.p}`)); id.t = d.tasks[0].id;
  ok(await S.call('POST', '/api/timesheets', { project_id: id.p, task_id: id.t, date: '2026-11-03', hours: 6, note: 'Sketches' }));
  ok(await S.call('POST', '/api/timesheets', { project_id: id.p, date: '2026-11-04', hours: 4 }));
  ok(await S.call('POST', '/api/timesheets', { project_id: id.p, date: '2026-11-04', hours: 2, billable: false, note: 'Internal review' }));
  assert.match((await S.call('POST', '/api/timesheets', { project_id: id.p, date: '2026-11-04', hours: 20 })).body.error, /more than 24/);
  const tb = ok(await S.call('GET', `/api/projects/${id.p}/to-bill?upto=2026-11-30`));
  assert.equal(tb.total, 20000); assert.equal(tb.lines.length, 2);
  const inv = ok(await S.call('POST', `/api/projects/${id.p}/bill`, { date: '2026-11-30' }));
  assert.equal(inv.lines, 2);
  assert.equal((await S.call('POST', `/api/projects/${id.p}/bill`, { date: '2026-11-30' })).status, 400);
  // billed time cannot be changed
  const ts = ok(await S.call('GET', '/api/timesheets?from=2026-11-01&to=2026-11-30'));
  assert.equal((await S.call('DELETE', `/api/timesheets/${ts.find((x: any) => x.hours === 6).id}`)).status, 409);
  // a cost booked to the project's cost centre
  const cc = (await S.db.query('select cost_centre_id from project where id = $1', [id.p])).rows[0].cost_centre_id;
  ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-11-20', lines: [{ ledger_id: id.exp, dr: 3000, cost: [{ cost_centre_id: cc, amount: 3000 }] }, { ledger_id: id.cash, cr: 3000 }] }));
  const f = ok(await S.call('GET', `/api/projects/${id.p}`)).figures;
  assert.equal(f.hours, 12); assert.equal(f.hours_used, 60); assert.equal(f.time_cost, 6000); assert.equal(f.other_cost, 3000);
  assert.equal(f.billed, 20000); assert.equal(f.profit, 11000); assert.equal(f.unbilled_hours, 0);
  // cancelling the invoice frees the hours to bill again
  ok(await S.call('POST', `/api/vouchers/${inv.id}/cancel`, { reason: 'Wrong rate' }));
  assert.equal(ok(await S.call('GET', `/api/projects/${id.p}/to-bill?upto=2026-11-30`)).total, 20000);
});

test('projects: milestones billed when done; retainer billed month by month', async () => {
  const m = ok(await S.call('POST', '/api/projects', { name: 'Desai Villa', billing: 'milestone', customer_ledger_id: id.cus, item_id: id.svc }));
  assert.match((await S.call('POST', `/api/projects/${m.id}/tasks`, { name: 'Design approval', is_milestone: true })).body.error, /amount billed/);
  ok(await S.call('POST', `/api/projects/${m.id}/tasks`, { name: 'Design approval', is_milestone: true, milestone_amount: 50000 }));
  ok(await S.call('POST', `/api/projects/${m.id}/tasks`, { name: 'Handover', is_milestone: true, milestone_amount: 30000 }));
  assert.equal((await S.call('POST', `/api/projects/${m.id}/bill`, {})).status, 400);
  const t = ok(await S.call('GET', `/api/projects/${m.id}`)).tasks.find((x: any) => x.name === 'Design approval');
  ok(await S.call('POST', `/api/projects/${m.id}/tasks`, { id: t.id, name: t.name, is_milestone: true, milestone_amount: 50000, status: 'done' }));
  const b = ok(await S.call('POST', `/api/projects/${m.id}/bill`, { date: '2026-11-25' })); assert.equal(b.lines, 1);
  assert.equal((await S.call('POST', `/api/projects/${m.id}/tasks`, { id: t.id, name: t.name, is_milestone: true, milestone_amount: 60000, status: 'done' })).status, 409);
  const r = ok(await S.call('POST', '/api/projects', { name: 'Desai AMC', billing: 'retainer', customer_ledger_id: id.cus, item_id: id.svc, retainer_amount: 15000, starts_on: '2026-09-01' }));
  assert.equal(ok(await S.call('GET', `/api/projects/${r.id}/to-bill?upto=2026-11-30`)).lines.length, 3);
  ok(await S.call('POST', `/api/projects/${r.id}/bill`, { date: '2026-11-30', upto: '2026-11-30' }));
  assert.equal(ok(await S.call('GET', `/api/projects/${r.id}/to-bill?upto=2026-12-31`)).lines.length, 1);
  const list = ok(await S.call('GET', '/api/projects'));
  assert.equal(list.find((x: any) => x.name === 'Desai Villa').billed, 50000);
});
