// Round 16 regression probes for CRM-04..07 (full CRM).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const pub = async (method: string, url: string, payload?: any) => { const r = await S.app.inject({ method: method as any, url, payload }); let body: any; try { body = JSON.parse(r.body); } catch { body = r.body; } return { status: r.statusCode, body }; };
const T = todayIst();
const day = (n: number) => new Date(Date.parse(T + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  id.ravi = ok(await S.call('POST', '/api/salesmen', { name: 'Ravi', commission_pct: 1, basis: 'billed' })).id;
  id.camp = ok(await S.call('POST', '/api/crm/campaigns', { code: 'EXPO', name: 'Paint Expo', channel: 'exhibition', start_on: day(-5), budget: 50000 })).id;
  d.form = ok(await S.call('POST', `/api/crm/campaigns/${id.camp}/form`, {}));
});
after(async () => { await S.done(); });

test('crm16.mobile: a mobile typed as +91 98xxx or 098xxx is taken on the enquiry form and in Paste Leads', async () => {
  const a = await pub('POST', '/api/portal/enquiry/' + d.form.token, { name: 'Plus Ninety One', phone: '+91 98765 11111' });
  assert.equal(a.status, 200, '+91 mobile refused: ' + JSON.stringify(a.body));
  const r = ok(await S.call('POST', `/api/crm/campaigns/${id.camp}/leads`, { rows: [{ name: 'Zero Lead', phone: '09876522222' }, { name: 'Plain', phone: '9876533333' }] }));
  assert.equal(r.added, 2, 'paste refused 0-prefixed mobile: ' + JSON.stringify(r.bad));
});

test('crm16.flood: repeat enquiries from one known mobile are also limited', async () => {
  let last = 0; for (let i = 0; i < 70; i++) { last = (await pub('POST', '/api/portal/enquiry/' + d.form.token, { name: 'Spam', phone: '9876544444', need: 'x' + i })).status; if (last !== 200) break; }
  assert.equal(last, 429, 'seventy notes went onto one lead with no limit');
});

test('crm16.forecast: a bad or negative deal value is refused with a message, not a 500 or a negative forecast', async () => {
  const l = ok(await S.call('POST', '/api/leads', { name: 'Forecast Lead', phone: '9000011111', value: 100000, salesman_id: id.ravi })).id;
  const a = await S.call('PUT', `/api/leads/${l}/forecast`, { expected_close: day(10), probability: 50, value: 'abc' });
  assert.equal(a.status, 400, 'text value: ' + a.status + ' ' + JSON.stringify(a.body));
  const b = await S.call('PUT', `/api/leads/${l}/forecast`, { expected_close: day(10), probability: 50, value: -5000 });
  assert.equal(b.status, 400, 'negative value accepted');
});

test('crm16.targets: a bad row saves nothing (no half-saved targets)', async () => {
  const s2 = ok(await S.call('POST', '/api/salesmen', { name: 'Sita', commission_pct: 1, basis: 'billed' })).id;
  const M = T.slice(0, 7);
  const r = await S.call('PUT', '/api/crm/targets', { month: M, rows: [{ salesman_id: id.ravi, value: 300000 }, { salesman_id: s2, value: -10 }] });
  assert.equal(r.status, 400);
  const t = ok(await S.call('GET', '/api/crm/targets?month=' + M));
  assert.equal(t.rows.find((x: any) => x.salesman_id === id.ravi).target, 0, 'first row was saved before the error');
});

test('crm16.follow: finishing one task keeps the lead\'s follow-up when another task is still open', async () => {
  const l = ok(await S.call('POST', '/api/leads', { name: 'Two Tasks', phone: '9000022222', value: 50000 })).id;
  const t1 = ok(await S.call('POST', '/api/crm/tasks', { title: 'Call', kind: 'call', due_on: T, lead_id: l })).id;
  ok(await S.call('POST', '/api/crm/tasks', { title: 'Visit site', kind: 'visit', due_on: day(3), lead_id: l }));
  ok(await S.call('POST', `/api/crm/tasks/${t1}/done`, { outcome: 'Spoke, will visit' }));
  const lead = (await S.db.query(`select stage, to_char(next_follow_up,'YYYY-MM-DD') f from lead where id = $1`, [l])).rows[0];
  assert.equal(lead.stage, 'contacted');
  assert.equal(lead.f, day(3), 'follow-up cleared though the visit is still open');
});

test('crm16.tasks-filter: a bad person id in the task list gives a message, not a 500', async () => {
  const r = await S.call('GET', '/api/crm/tasks?user_id=nobody');
  assert.notEqual(r.status, 500);
});

test('crm16.closed: a closed or ended campaign form takes no enquiries', async () => {
  const k = ok(await S.call('POST', '/api/crm/campaigns', { code: 'ADS', name: 'Old Ads', channel: 'ads', start_on: day(-40), end_on: day(-1) })).id;
  const f = ok(await S.call('POST', `/api/crm/campaigns/${k}/form`, {}));
  assert.equal((await pub('POST', '/api/portal/enquiry/' + f.token, { name: 'Late', phone: '9876555555' })).status, 410);
  ok(await S.call('PUT', `/api/crm/campaigns/${k}`, { status: 'closed' }));
  assert.equal((await pub('GET', '/api/portal/enquiry/' + f.token)).status, 404);
});

test('crm16.copy: Restore as Copy works and the copy has no live enquiry form link', async () => {
  const b = ok(await S.call('POST', '/api/backups'));
  const r = await S.call('POST', '/api/backups/restore', { backup_id: b.id });
  assert.equal(r.status, 200, 'restore failed: ' + JSON.stringify(r.body));
  assert.equal((await pub('GET', '/api/portal/enquiry/' + d.form.token)).status, 200, 'original form stopped');
  const live = (await S.db.query(`select count(*)::int n from crm_campaign where code = 'EXPO' and name = 'Paint Expo' and token_hash = (select token_hash from crm_campaign where id = $1)`, [id.camp])).rows[0].n;
  assert.equal(live, 1, 'the copy shares the live form link');
});
