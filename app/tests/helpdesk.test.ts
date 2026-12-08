// HDK-01 Tickets and inbox, HDK-02 SLA and business hours, HDK-03 Assignment, rules and canned replies.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { addWorking, workingBetween, isOpen, type Cal } from '../server/src/helpdesk/hours.ts';
import { ruleMatches, applyActions, fillCanned, roundRobin, hdSweep } from '../server/src/helpdesk/desk.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const ist = (s: string) => Date.parse(s + '+05:30');
const W: Cal = { hours: { 1: ['09:30', '18:30'], 2: ['09:30', '18:30'], 3: ['09:30', '18:30'], 4: ['09:30', '18:30'], 5: ['09:30', '18:30'], 6: ['09:30', '14:00'] }, holidays: new Set(['2026-12-25']) };
const iso = (ms: number) => new Date(ms + 330 * 6e4).toISOString().slice(0, 16);

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  id.cust = ok(await S.call('POST', '/api/ledgers', { name: 'Shree Ganesh Hospital', group_id: await S.group('sd'), contact: { email: 'it@sgh.in', phone: '9876543210' } })).id;
  id.cust2 = ok(await S.call('POST', '/api/ledgers', { name: 'Om Clinic', group_id: await S.group('sd') })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'X-Ray Unit', hsn: '9022', uqc: 'NOS', gst_rate: 12 })).id;
  for (const n of ['Asha', 'Bimal', 'Chetan']) {
    const u = (await S.db.query(`insert into app_user (tenant_id, email, name) select tenant_id, $1, $2 from app_user where id = $3 returning id`, [`${n.toLowerCase()}${Date.now()}@t.in`, n, S.user])).rows[0].id;
    await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code = 'employee'))`, [u, S.company]); id[n] = u; }
  ok(await S.call('PUT', '/api/hd/settings', { always_open: true, hours: {}, auto_close_days: 2, prefix: 'HD/' }));
});
after(async () => { await S.done(); });

test('hdk02.rules: working-hours clock, holidays, weekends, pauses', () => {
  // Fri 4 Dec 2026 17:30 + 120 working minutes: 60 on Friday, rest on Saturday from 09:30
  assert.equal(iso(addWorking(ist('2026-12-04T17:30'), 120, W)), '2026-12-05T10:30');
  // Saturday half day: 13:30 + 60 = Monday 10:00 (Sunday closed)
  assert.equal(iso(addWorking(ist('2026-12-05T13:30'), 60, W)), '2026-12-07T10:00');
  // before opening starts at opening
  assert.equal(iso(addWorking(ist('2026-12-07T07:00'), 30, W)), '2026-12-07T10:00');
  // Christmas holiday skipped: Thu 24 Dec 18:00 + 60 = Sat 26 Dec 10:00
  assert.equal(iso(addWorking(ist('2026-12-24T18:00'), 60, W)), '2026-12-26T10:00');
  assert.equal(workingBetween(ist('2026-12-04T17:30'), ist('2026-12-05T10:30'), W), 120);
  assert.equal(workingBetween(ist('2026-12-06T08:00'), ist('2026-12-06T20:00'), W), 0);   // Sunday
  assert.equal(workingBetween(ist('2026-12-07T12:00'), ist('2026-12-07T11:00'), W), 0);
  assert.equal(isOpen(ist('2026-12-07T09:45'), W), true); assert.equal(isOpen(ist('2026-12-07T18:45'), W), false);
  assert.equal(iso(addWorking(ist('2026-12-06T08:00'), 90, { ...W, always: true })), '2026-12-06T09:30');
  assert.throws(() => addWorking(Date.now(), 10, { hours: {}, holidays: new Set() }));
});

test('hdk03.rules: conditions, actions, canned placeholders, round robin', () => {
  const t = { subject: 'Printer not working', description: 'Urgent: OPD billing stopped', channel: 'email', priority: 'medium', contact_email: 'a@sgh.in', tags: ['x'] };
  assert.equal(ruleMatches(t, []), true);
  assert.equal(ruleMatches(t, [{ field: 'text', op: 'contains', value: 'stopped, down' }]), true);
  assert.equal(ruleMatches(t, [{ field: 'text', op: 'contains', value: 'down' }]), false);
  assert.equal(ruleMatches(t, [{ field: 'email_domain', op: 'equals', value: 'SGH.in' }, { field: 'channel', op: 'not_equals', value: 'phone' }]), true);
  const r = applyActions(t, [{ do: 'set_priority', value: 'urgent' }, { do: 'add_tag', value: 'OPD' }, { do: 'add_tag', value: 'x' }, { do: 'set_priority', value: 'bogus' }, { do: 'add_note', value: 'Call the IT head' }]);
  assert.equal(r.ticket.priority, 'urgent'); assert.deepEqual(r.ticket.tags, ['x', 'opd']); assert.deepEqual(r.notes, ['Call the IT head']); assert.deepEqual(t.tags, ['x']);
  assert.equal(fillCanned('Dear {contact}, ticket {number} ({subject}) {bogus}. {agent}, {company}', { contact: 'Ravi', number: 'HD/0001', subject: 'Printer', agent: 'Asha', company: 'Acme' }), 'Dear Ravi, ticket HD/0001 (Printer) {bogus}. Asha, Acme');
  assert.equal(roundRobin(['a', 'b', 'c'], null), 'a'); assert.equal(roundRobin(['a', 'b', 'c'], 'c'), 'a'); assert.equal(roundRobin(['a', 'b', 'c'], 'gone'), 'a'); assert.equal(roundRobin([], 'a'), null);
});

test('hdk03.flow: teams assign round robin and least loaded; rules route by keyword; canned replies', async () => {
  assert.equal((await S.call('POST', '/api/hd/teams', { name: 'Support', assign_mode: 'round_robin', members: [] })).status, 400);
  id.team = ok(await S.call('POST', '/api/hd/teams', { name: 'Support', assign_mode: 'round_robin', escalate_to: S.user, members: [{ user_id: id.Asha }, { user_id: id.Bimal }, { user_id: id.Chetan, active: false }] })).id;
  id.billing = ok(await S.call('POST', '/api/hd/teams', { name: 'Billing', assign_mode: 'least_loaded', members: [{ user_id: id.Asha }, { user_id: id.Chetan }] })).id;
  ok(await S.call('POST', '/api/hd/rules', { name: 'Billing questions', conditions: [{ field: 'text', op: 'contains', value: 'invoice, gst, payment' }], actions: [{ do: 'set_team', value: id.billing }, { do: 'set_type', value: 'request' }, { do: 'add_tag', value: 'billing' }] }));
  ok(await S.call('POST', '/api/hd/rules', { name: 'Down = urgent', sort: 1, conditions: [{ field: 'text', op: 'contains', value: 'down, stopped' }], actions: [{ do: 'set_priority', value: 'urgent' }, { do: 'add_note', value: 'Call back within 30 minutes' }] }));
  assert.equal((await S.call('POST', '/api/hd/rules', { name: 'x', conditions: [{ field: 'nope', op: 'equals', value: 'a' }], actions: [{ do: 'add_tag', value: 'a' }] })).status, 400);
  assert.equal((await S.call('POST', '/api/hd/rules', { name: 'x', conditions: [], actions: [] })).status, 400);
  const a = [];
  for (const s of ['Login issue', 'Report slow', 'Screen blank']) a.push(ok(await S.call('POST', '/api/hd/tickets', { subject: s, team_id: id.team, customer_id: id.cust2 })));
  assert.deepEqual(a.map(x => x.agent_id), [id.Asha, id.Bimal, id.Asha]);                       // Chetan on leave is skipped
  const b = ok(await S.call('POST', '/api/hd/tickets', { subject: 'GST wrong on invoice', description: 'Server down too, billing stopped', customer_id: id.cust2 }));
  assert.equal(b.team_id, id.billing); assert.equal(b.priority, 'urgent'); assert.equal(b.agent_id, id.Chetan);     // Asha has 2 open, Chetan none
  const d = ok(await S.call('GET', `/api/hd/tickets/${b.id}`)); assert.deepEqual(d.tags, ['billing']); assert.equal(d.type, 'request');
  assert.ok(d.messages.some((m: any) => m.kind === 'note' && m.body.startsWith('Call back within 30 minutes'))); assert.ok(d.messages.some((m: any) => /Assigned automatically to Chetan/.test(m.body)));
  assert.equal(ok(await S.call('GET', '/api/hd/rules')).rules[0].runs, 1);
  const k = ok(await S.call('POST', '/api/hd/canned', { title: 'Restart steps', body: 'Dear {contact},\nPlease restart the unit. Ticket {number}.\n{agent}' }));
  const f = ok(await S.call('GET', `/api/hd/canned/${k.id}/fill?ticket=${a[0].id}`)); assert.equal(f.body, `Dear Om Clinic,\nPlease restart the unit. Ticket ${a[0].number}.\nApi Tester`);
  assert.equal(ok(await S.call('GET', '/api/hd/canned'))[0].uses, 1);
  const ag = ok(await S.call('GET', '/api/hd/agents')); assert.equal(ag.find((x: any) => x.id === id.Asha).open, 2);
});

test('hdk01.flow: ticket from a phone number finds the customer, replies, notes, customer reply reopens, merge, resolve, field service', async () => {
  assert.equal((await S.call('POST', '/api/hd/tickets', { subject: '' })).status, 400);
  assert.equal((await S.call('POST', '/api/hd/tickets', { subject: 'x', contact_email: 'bad' })).status, 400);
  const t = ok(await S.call('POST', '/api/hd/tickets', { subject: 'X-ray image not saving', description: 'Since morning', channel: 'phone', contact_name: 'Ravi', contact_phone: '+91 98765 43210', item_id: id.item, serial_no: 'xr-1001', priority: 'high' }));
  assert.match(t.number, /^HD\/\d{4}$/); assert.equal(t.cover, 'chargeable');
  let d = ok(await S.call('GET', `/api/hd/tickets/${t.id}`));
  assert.equal(d.customer_id, id.cust); assert.equal(d.status, 'new'); assert.equal(d.serial_no, 'XR-1001'); assert.equal(d.customer.balance, 0);
  assert.ok(d.messages.some((m: any) => m.kind === 'customer' && m.body === 'Since morning'));
  ok(await S.call('POST', `/api/hd/tickets/${t.id}/note`, { body: 'Checked: disk full' }));
  const r = ok(await S.call('POST', `/api/hd/tickets/${t.id}/reply`, { body: 'Please clear old images; we will call.' })); assert.equal(r.status, 'pending');
  d = ok(await S.call('GET', `/api/hd/tickets/${t.id}`)); assert.equal(d.agent_id, S.user); assert.ok(d.first_response); assert.equal(d.paused, true); assert.equal(d.first_late, false);
  ok(await S.call('POST', `/api/hd/tickets/${t.id}/customer`, { body: 'Still not saving' }));
  d = ok(await S.call('GET', `/api/hd/tickets/${t.id}`)); assert.equal(d.status, 'open'); assert.equal(d.paused, false);
  // second ticket from the same caller merges into the first
  const t2 = ok(await S.call('POST', '/api/hd/tickets', { subject: 'Same problem again', contact_phone: '9876543210', tags: ['repeat'] }));
  assert.equal((await S.call('POST', `/api/hd/tickets/${t2.id}/merge`, { into: t2.id })).status, 400);
  ok(await S.call('POST', `/api/hd/tickets/${t2.id}/merge`, { into: t.id }));
  d = ok(await S.call('GET', `/api/hd/tickets/${t.id}`)); assert.deepEqual(d.merged.map((m: any) => m.number), [t2.number]); assert.ok(d.tags.includes('repeat'));
  assert.equal(ok(await S.call('GET', `/api/hd/tickets/${t2.id}`)).status, 'merged');
  assert.equal((await S.call('POST', `/api/hd/tickets/${t2.id}/reply`, { body: 'x' })).status, 409);
  // field visit through the service module
  const fs = ok(await S.call('POST', `/api/hd/tickets/${t.id}/field-service`, { engineer: 'Suresh' })); assert.match(fs.number, /^ST\//);
  assert.equal((await S.call('POST', `/api/hd/tickets/${t.id}/field-service`, {})).status, 409);
  assert.equal(ok(await S.call('GET', `/api/service/tickets/${fs.id}`)).engineer, 'Suresh');
  // edits, search, views
  ok(await S.call('PUT', `/api/hd/tickets/${t.id}`, { category: 'Imaging', tags: 'disk, storage', agent_id: id.Bimal }));
  d = ok(await S.call('GET', `/api/hd/tickets/${t.id}`)); assert.deepEqual(d.tags, ['disk', 'storage']); assert.equal(d.agent, 'Bimal');
  assert.equal(ok(await S.call('GET', '/api/hd/tickets?q=xr-1001')).length, 1);
  assert.equal(ok(await S.call('GET', `/api/hd/tickets?view=all&customer_id=${id.cust}`)).length, 2);
  // resolve and close
  ok(await S.call('POST', `/api/hd/tickets/${t.id}/status`, { status: 'resolved', note: 'Archived old images' }));
  d = ok(await S.call('GET', `/api/hd/tickets/${t.id}`)); assert.equal(d.status, 'resolved'); assert.ok(d.resolved);
  ok(await S.call('POST', `/api/hd/tickets/${t.id}/status`, { status: 'closed' }));
  assert.equal((await S.call('POST', `/api/hd/tickets/${t.id}/status`, { status: 'open' })).status, 409);
  assert.equal((await S.call('POST', `/api/hd/tickets/${t.id}/customer`, { body: 'x' })).status, 409);
  const sm = ok(await S.call('GET', '/api/hd/summary')); assert.ok(sm.open >= 4, JSON.stringify(sm));
});

test('hdk01.roles: viewer reads but cannot work tickets; team member who is an employee can', async () => {
  const t = ok(await S.call('POST', '/api/hd/tickets', { subject: 'Role check', customer_id: id.cust2 }));
  await S.db.query(`update user_company set role_id = (select id from role where tenant_id is null and code = 'viewer') where user_id = $1 and company_id = $2`, [S.user, S.company]);
  try {
    assert.equal((await S.call('GET', '/api/hd/tickets')).status, 200);
    assert.equal((await S.call('POST', `/api/hd/tickets/${t.id}/note`, { body: 'x' })).status, 403);
    assert.equal((await S.call('PUT', '/api/hd/settings', { always_open: true })).status, 403);
    await S.db.query(`insert into hd_team_member (team_id, user_id) values ($1,$2)`, [id.team, S.user]);
    ok(await S.call('POST', `/api/hd/tickets/${t.id}/note`, { body: 'as team member' }));
  } finally { await S.db.query(`update user_company set role_id = (select id from role where tenant_id is null and code = 'owner') where user_id = $1 and company_id = $2`, [S.user, S.company]); }
});

test('hdk02.flow: SLA by customer and default; due times on working hours; pause pushes due; breach sweep escalates; auto-close', async () => {
  const T = { urgent: { first: 30, resolve: 120 }, high: { first: 60, resolve: 240 }, medium: { first: 120, resolve: 480 }, low: { first: 240, resolve: 960 } };
  assert.equal((await S.call('POST', '/api/hd/slas', { name: 'Bad', targets: { ...T, low: { first: 100, resolve: 50 } } })).status, 400);
  ok(await S.call('POST', '/api/hd/slas', { name: 'Standard', targets: T, is_default: true }));
  const vip = { ...T, high: { first: 15, resolve: 60 } };
  ok(await S.call('POST', '/api/hd/slas', { name: 'Hospital', targets: vip, customer_id: id.cust, escalate_l2: id.Chetan }));
  const a = ok(await S.call('POST', '/api/hd/tickets', { subject: 'VIP imaging issue', customer_id: id.cust, priority: 'high' }));
  const b = ok(await S.call('POST', '/api/hd/tickets', { subject: 'Normal', customer_id: id.cust2, priority: 'high' }));
  const row = async (x: string) => (await S.db.query(`select *, extract(epoch from first_due_at - created_at)/60 f, extract(epoch from resolve_due_at - created_at)/60 r from hd_ticket where id = $1`, [x])).rows[0];
  let A = await row(a.id), B = await row(b.id);
  assert.equal(Math.round(A.f), 15); assert.equal(Math.round(A.r), 60); assert.equal(Math.round(B.f), 60); assert.equal(Math.round(B.r), 240);   // 24x7 desk
  assert.equal(ok(await S.call('GET', `/api/hd/tickets/${a.id}`)).sla, 'Hospital');
  // priority change works the times out again
  ok(await S.call('PUT', `/api/hd/tickets/${b.id}`, { priority: 'urgent' })); B = await row(b.id); assert.equal(Math.round(B.r), 120);
  // waiting on the customer for 30 minutes pushes both due times on by 30
  await S.db.query(`update hd_ticket set status = 'pending', paused_at = now() - interval '30 minutes' where id = $1`, [a.id]);
  ok(await S.call('POST', `/api/hd/tickets/${a.id}/status`, { status: 'open' })); A = await row(a.id);
  assert.equal(Math.round(A.f), 45); assert.equal(Math.round(A.r), 90); assert.equal(A.paused_minutes, 30);
  // overdue: sweep flags and escalates once, then level 2
  await S.db.query(`update hd_ticket set created_at = now() - interval '200 minutes', first_due_at = now() - interval '150 minutes', resolve_due_at = now() - interval '20 minutes' where id = $1`, [a.id]);
  assert.equal(ok(await S.call('GET', '/api/hd/tickets?view=overdue')).some((x: any) => x.id === a.id), true);
  const s1 = await hdSweep(S.db as any, S.company); assert.ok(s1.first >= 1 && s1.resolve >= 1);
  const s2 = await hdSweep(S.db as any, S.company); assert.equal(s2.first + s2.resolve, 0);
  A = await row(a.id); assert.equal(A.first_breached, true); assert.equal(A.resolve_breached, true); assert.equal(A.escalation, 1);
  await S.db.query(`update hd_ticket set resolve_due_at = now() - interval '200 minutes', created_at = now() - interval '300 minutes' where id = $1`, [a.id]);
  ok(await S.call('POST', '/api/hd/sweep')); A = await row(a.id); assert.equal(A.escalation, 2);
  const msgs = ok(await S.call('GET', `/api/hd/tickets/${a.id}`)).messages.map((m: any) => m.body);
  assert.ok(msgs.includes('First response overdue: escalated to Api Tester') || msgs.some((m: string) => /First response overdue/.test(m)));
  assert.ok(msgs.some((m: string) => /level 2/.test(m) && /Chetan/.test(m)));
  // a reply after the due time records the first response as late
  const d = ok(await S.call('GET', `/api/hd/tickets/${a.id}`)); assert.equal(d.first_late, true); assert.equal(d.resolve_late, true);
  // resolved tickets close after the set days
  ok(await S.call('POST', `/api/hd/tickets/${b.id}/reply`, { body: 'Fixed', status: 'resolved' }));
  await S.db.query(`update hd_ticket set resolved_at = now() - interval '3 days' where id = $1`, [b.id]);
  assert.equal((await hdSweep(S.db as any, S.company)).closed, 1); assert.equal((await row(b.id)).status, 'closed');
  // working hours: a desk with hours (not 24x7) and holidays saves; bad hours refused
  assert.equal((await S.call('PUT', '/api/hd/settings', { hours: { 1: ['18:00', '09:00'] } })).status, 400);
  assert.equal((await S.call('PUT', '/api/hd/settings', { hours: {} })).status, 400);
  ok(await S.call('PUT', '/api/hd/settings', { hours: { 1: ['09:30', '18:30'], 2: ['09:30', '18:30'] }, auto_close_days: 3 }));
  ok(await S.call('POST', '/api/hd/holidays', { day: '2026-12-25', name: 'Christmas' }));
  const st = ok(await S.call('GET', '/api/hd/settings')); assert.equal(st.always_open, false); assert.equal(st.holidays[0].name, 'Christmas'); assert.equal(st.hours['3'], null);
});
