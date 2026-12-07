// CRM-04..07 Full CRM: customer 360 with contacts and notes; tasks done into the lead's or customer's history with a next
// task; campaigns with a public enquiry form, import and ROI; forecast by expected close, salesman targets and win/loss.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { health, weighted, campaignRoi } from '../server/src/routes/crmplus.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const pub = async (method: string, url: string, payload?: any) => { const r = await S.app.inject({ method: method as any, url, payload }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };
const T = todayIst(), M = T.slice(0, 7);
const day = (n: number) => new Date(Date.parse(T + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  const sd = await S.group('sd');
  id.ravi = ok(await S.call('POST', '/api/salesmen', { name: 'Ravi', commission_pct: 1, basis: 'billed' })).id;
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Mehta Builders', group_id: sd, state_code: '27', is_bill_wise: true, credit_days: 30, salesman_id: id.ravi })).id;
  id.old = ok(await S.call('POST', '/api/ledgers', { name: 'Old Customer', group_id: sd, state_code: '27', is_bill_wise: true })).id;
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Paint Works', group_id: await S.group('sc'), state_code: '27' })).id;
  id.paint = ok(await S.call('POST', '/api/items', { name: 'Wall Paint 20L', hsn: '3209', uqc: 'NOS', gst_rate: 18, sale_rate: 2000 })).id;
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-04-10', party_id: id.sup, ref_no: 'PW-1', lines: [{ item_id: id.paint, qty: 500, rate: 1200 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-05', party_id: id.old, lines: [{ item_id: id.paint, qty: 1, rate: 2000 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: T, party_id: id.cus, lines: [{ item_id: id.paint, qty: 10, rate: 2000 }] }));
});
after(async () => { await S.done(); });

test('crm.more-rules: account health, weighted value, campaign ROI', () => {
  assert.deepEqual([health(null), health(10), health(90), health(200)], ['never', 'active', 'slowing', 'dormant']);
  assert.equal(weighted(100000, 'quoted', null), 60000); assert.equal(weighted(100000, 'quoted', 90), 90000); assert.equal(weighted(null, 'new', null), 0);
  assert.deepEqual(campaignRoi(10000, 20, 2, 60000), { cost_per_lead: 500, cost_per_win: 5000, conversion: 10, roi_pct: 500 });
  assert.deepEqual(campaignRoi(0, 0, 0, 0), { cost_per_lead: null, cost_per_win: null, conversion: null, roi_pct: null });
});

test('crm.accounts: list with health, 360 page with sales, dues, contacts, notes and history', async () => {
  const list = ok(await S.call('GET', '/api/crm/accounts')); const m = list.find((x: any) => x.id === id.cus), o = list.find((x: any) => x.id === id.old);
  assert.deepEqual([m.sales_fy, m.health, m.salesman, o.health], [20000, 'active', 'Ravi', 'dormant']);
  assert.equal((await S.call('POST', '/api/crm/contacts', { name: 'A' })).status, 400);
  id.c1 = ok(await S.call('POST', '/api/crm/contacts', { ledger_id: id.cus, name: 'Rakesh Mehta', designation: 'Owner', phone: '9876543210', birthday: '1980-' + T.slice(5), is_primary: true })).id;
  id.c2 = ok(await S.call('POST', '/api/crm/contacts', { ledger_id: id.cus, name: 'Sunita', designation: 'Accounts', is_primary: true })).id;
  ok(await S.call('POST', `/api/crm/accounts/${id.cus}/note`, { kind: 'visit', text: 'Site visit: needs 200 tins next month' }));
  const a = ok(await S.call('GET', `/api/crm/accounts/${id.cus}`));
  assert.equal(a.months.length, 12); assert.equal(a.months[11].value, 20000); assert.equal(a.total_12m, 20000); assert.equal(a.items[0].name, 'Wall Paint 20L');
  assert.equal(a.balance, 20000); assert.equal(a.overdue, 0); assert.equal(a.invoices.length, 1);
  assert.deepEqual(a.contacts.map((x: any) => [x.name, x.is_primary]), [['Sunita', true], ['Rakesh Mehta', false]]);
  assert.match(a.history[0].text, /Site visit/);
  const bd = ok(await S.call('GET', '/api/crm/birthdays')); assert.equal(bd[0].name, 'Rakesh Mehta'); assert.equal(bd[0].days_to, 0);
  ok(await S.call('DELETE', `/api/crm/contacts/${id.c2}`));
});

test('crm.tasks: my tasks, done with outcome into history, next task moves the follow-up', async () => {
  id.lead = ok(await S.call('POST', '/api/leads', { name: 'Anil', firm: 'Anil Paints', phone: '9000000001', value: 100000, salesman_id: id.ravi })).id;
  assert.equal((await S.call('POST', '/api/crm/tasks', { title: 'Call' })).status, 400);
  id.t1 = ok(await S.call('POST', '/api/crm/tasks', { title: 'Call Anil about rates', kind: 'call', due_on: day(-1), lead_id: id.lead, priority: 'high' })).id;
  id.t2 = ok(await S.call('POST', '/api/crm/tasks', { title: 'Send catalogue', kind: 'email', due_on: T, ledger_id: id.cus })).id;
  const ag = ok(await S.call('GET', '/api/crm/agenda')); assert.deepEqual([ag.overdue, ag.today], [1, 1]);
  assert.equal(ok(await S.call('GET', '/api/crm/tasks')).length, 2);
  assert.equal((await S.call('POST', `/api/crm/tasks/${id.t1}/done`, {})).status, 400);
  const d = ok(await S.call('POST', `/api/crm/tasks/${id.t1}/done`, { outcome: 'Wants 5% off on 100 tins', next: { title: 'Visit with samples', kind: 'visit', due_on: day(3) } })); assert.ok(d.next_id);
  const l = ok(await S.call('GET', `/api/leads/${id.lead}`)); assert.equal(l.stage, 'contacted'); assert.equal(l.next_follow_up, day(3)); assert.match(l.activities[0].text, /5% off/);
  ok(await S.call('POST', `/api/crm/tasks/${id.t2}/done`, { outcome: 'Mailed' }));
  assert.match(ok(await S.call('GET', `/api/crm/accounts/${id.cus}`)).history[0].text, /Send catalogue: Mailed/);
  assert.equal((await S.call('POST', `/api/crm/tasks/${id.t2}/done`, { outcome: 'x' })).status, 409);
  assert.equal(ok(await S.call('GET', '/api/crm/people')).length, 1);
});

test('crm.campaigns: enquiry form makes leads, same phone noted again, import, ROI', async () => {
  id.k = ok(await S.call('POST', '/api/crm/campaigns', { code: 'EXPO26', name: 'Build Expo 2026', channel: 'exhibition', start_on: day(-5), budget: 50000, cost: 40000 })).id;
  assert.equal((await S.call('POST', '/api/crm/campaigns', { code: 'expo26', name: 'X', channel: 'exhibition', start_on: T })).status, 409);
  const f = ok(await S.call('POST', `/api/crm/campaigns/${id.k}/form`, {})); assert.ok(f.path.startsWith('#/enquiry/'));
  assert.equal((await pub('GET', `/api/portal/enquiry/${f.token}`)).body.campaign, 'Build Expo 2026');
  assert.equal((await pub('POST', `/api/portal/enquiry/${f.token}`, { name: 'Raj', phone: '123' })).status, 400);
  ok(await pub('POST', `/api/portal/enquiry/${f.token}`, { name: 'Raj', firm: 'Raj Constructions', phone: '+91 98111 22233', need: '300 tins' }));
  ok(await pub('POST', `/api/portal/enquiry/${f.token}`, { name: 'Raj', phone: '9811122233', need: 'also primer' }));
  const im = ok(await S.call('POST', `/api/crm/campaigns/${id.k}/leads`, { rows: [{ name: 'Kiran', phone: '9822200001', value: 50000 }, { name: 'Dup Raj', phone: '98111 22233' }, { name: 'Bad' }] }));
  assert.deepEqual([im.added, im.again, im.bad.length], [1, 1, 1]);
  const leads = (await S.db.query(`select name, source, (select count(*) from lead_activity a where a.lead_id = l.id)::int acts from lead l where campaign_id = $1 order by name`, [id.k])).rows;
  assert.deepEqual(leads.map((l: any) => [l.name, l.source, l.acts]), [['Kiran', 'Build Expo 2026', 0], ['Raj', 'Build Expo 2026', 2]]);
  const kid = leads.length && (await S.db.query(`select id from lead where name = 'Kiran'`)).rows[0].id; ok(await S.call('POST', `/api/leads/${kid}/stage`, { stage: 'won' }));
  const k = ok(await S.call('GET', '/api/crm/campaigns'))[0]; assert.deepEqual([k.leads, k.won, k.won_value, k.cost_per_lead, k.roi_pct], [2, 1, 50000, 20000, 25]);
  ok(await S.call('PUT', `/api/crm/campaigns/${id.k}`, { status: 'closed' })); assert.equal((await pub('GET', `/api/portal/enquiry/${f.token}`)).status, 404);
});

test('crm.forecast: weighted by expected close, slipped and undated; salesman targets against invoiced; win/loss', async () => {
  ok(await S.call('PUT', `/api/leads/${id.lead}/forecast`, { expected_close: T, probability: '' }));
  const l2 = ok(await S.call('POST', '/api/leads', { name: 'Big Deal', phone: '9000000002', value: 200000, salesman_id: id.ravi })).id;
  ok(await S.call('PUT', `/api/leads/${l2}/forecast`, { expected_close: day(-40), probability: 80 }));
  assert.equal((await S.call('PUT', `/api/leads/${l2}/forecast`, { probability: 150 })).status, 400);
  const f = ok(await S.call('GET', `/api/crm/forecast?from=${M}&months=3`)); assert.equal(f.months.length, 3);
  assert.deepEqual([f.months[0].leads, f.months[0].best, f.months[0].weighted], [1, 100000, 20000]);   // contacted = 20%
  assert.equal(f.slipped.length, 1); assert.ok(f.no_date.length >= 1); assert.equal(f.by_salesman[0].salesman, 'Ravi');
  ok(await S.call('PUT', '/api/crm/targets', { month: M, rows: [{ salesman_id: id.ravi, value: 50000 }] }));
  const t = ok(await S.call('GET', `/api/crm/targets?month=${M}`)).rows[0]; assert.deepEqual([t.target, t.invoiced, t.pct, t.closing], [50000, 20000, 40, 1]);
  ok(await S.call('POST', `/api/leads/${l2}/stage`, { stage: 'lost', reason: 'Price' }));
  const w = ok(await S.call('GET', '/api/crm/winloss')); const r = w.rows.find((x: any) => x.salesman === 'Ravi'); assert.deepEqual([r.lost, r.top_reason], [1, 'Price']);
  assert.equal((await S.call('PUT', `/api/leads/${l2}/forecast`, { expected_close: T })).status, 409);
});
