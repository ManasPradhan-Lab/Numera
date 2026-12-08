// Marketing MKT-05..07: campaigns (estimate, launch, approval by a second person, schedule, pause/cancel, A/B test and
// winner), tracking and results (open pixel, click counter, bounces, leads and sales after the campaign, cost and
// return), automation journeys (triggers, waits, sends, branches on opens, CRM tasks and stages, tags, manual entry).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';
import { runMktJobs } from '../server/src/mkt/index.ts';
import { cleanSteps } from '../server/src/mkt/journeys.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
let other: (m: string, u: string, p?: any) => Promise<{ status: number; body: any }>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const jobs = () => runMktJobs(S.db as any, { company: S.company });
const ids: Record<string, string> = {};

before(async () => {
  S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  // a second person in the same company, to approve large campaigns
  const u = (await S.db.query(`insert into app_user (tenant_id, email, name) select tenant_id, $1, 'Second Approver' from company where id = $2 returning id`, [`appr${Date.now()}@numera.test`, S.company])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code='owner'))`, [u, S.company]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, S.company]);
  other = async (m, u2, p) => { const r = await S.app.inject({ method: m as any, url: u2, payload: p, headers: { cookie: 'nm_sid=' + tok } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };
  ok(await S.call('PUT', '/api/mkt/settings', { freq_cap_week: 0, postal_address: 'Plot 4, MIDC, Pune 411019' }));
  const add = async (name: string, email: string, extra: any = {}) => ok(await S.call('POST', '/api/mkt/contacts', { name, email, ...extra })).id;
  ids.a = await add('Asha Patel', 'asha@patel.in'); ids.b = await add('Bhavesh Jain', 'bhavesh@jain.in'); ids.c = await add('Chitra Nair', 'chitra@nair.in');
  ids.d = await add('Deepak Rao', 'deepak@rao.in'); ids.e = await add('Esha Out', 'esha@out.in');
  ok(await S.call('POST', `/api/mkt/contacts/${ids.e}/consent`, { channel: 'email', value: 'no', source: 'staff', proof: 'asked on call' }));
  ids.list = ok(await S.call('POST', '/api/mkt/lists', { name: 'Dealers West' })).id;
  ok(await S.call('POST', `/api/mkt/lists/${ids.list}/members`, { ids: [ids.a, ids.b, ids.c, ids.d, ids.e] }));
  ids.ex = ok(await S.call('POST', '/api/mkt/lists', { name: 'Do not mail this month' })).id;
  ok(await S.call('POST', `/api/mkt/lists/${ids.ex}/members`, { ids: [ids.d] }));
  ids.tA = ok(await S.call('POST', '/api/mkt/templates', { channel: 'email', name: 'Winter offer A', subject: '{{first_name}}, winter prices', blocks: [{ type: 'text', text: 'Hello {{name}}' }, { type: 'button', text: 'See prices', url: 'https://shop.example.in/winter' }] })).id;
  ids.tB = ok(await S.call('POST', '/api/mkt/templates', { channel: 'email', name: 'Winter offer B', subject: 'Last week of winter prices', blocks: [{ type: 'text', text: 'Hi {{name}}' }, { type: 'button', text: 'Shop', url: 'https://shop.example.in/b' }] })).id;
  ids.wa = ok(await S.call('POST', '/api/mkt/templates', { channel: 'whatsapp', name: 'WA hello', wa_name: 'hello_v1', wa_category: 'marketing', wa_status: 'approved', body: 'Hi {{first_name}}' })).id;
});
after(async () => { await S.done(); });

test('mkt05.flow: campaign checks, estimate, launch, send queue, approval by a second person, schedule, cancel, A/B winner', async () => {
  assert.equal((await S.call('POST', '/api/mkt/campaigns', { name: 'x', channel: 'email', template_id: ids.tA, list_ids: [] })).status, 400);
  assert.equal((await S.call('POST', '/api/mkt/campaigns', { name: 'x', channel: 'sms', template_id: ids.tA, list_ids: [ids.list] })).status, 400);   // template is for email
  assert.equal((await S.call('POST', '/api/mkt/campaigns', { name: 'x', channel: 'email', template_id: ids.tA, template_b_id: ids.tA, list_ids: [ids.list] })).status, 400);
  assert.equal((await S.call('POST', '/api/mkt/campaigns', { name: 'x', channel: 'whatsapp', template_id: ids.wa, template_b_id: null, ab_metric: 'open', list_ids: [ids.list] })).status, 400);
  const cp = ok(await S.call('POST', '/api/mkt/campaigns', { name: 'Winter offer', channel: 'email', template_id: ids.tA, list_ids: [ids.list], exclude_list_ids: [ids.ex], attribution_days: 15, other_cost: 1500 }));
  assert.match(cp.number, /^MC\/\d{4}$/);
  const est = ok(await S.call('GET', `/api/mkt/campaigns/${cp.id}/estimate`));
  assert.deepEqual([est.audience, est.eligible, est.skipped, est.test_mode, est.needs_approval], [4, 3, 1, true, false]); assert.equal(est.reasons['opted out of email'], 1);
  const l = ok(await S.call('POST', `/api/mkt/campaigns/${cp.id}/launch`)); assert.deepEqual([l.status, l.queued, l.skipped], ['sending', 3, 1]);
  assert.equal((await S.call('POST', `/api/mkt/campaigns/${cp.id}/launch`)).status, 409);
  assert.equal((await S.call('DELETE', `/api/mkt/campaigns/${cp.id}`)).status, 409);
  const j = await jobs(); assert.equal(j.sent, 3);
  const d = ok(await S.call('GET', `/api/mkt/campaigns/${cp.id}`)); assert.equal(d.status, 'sent'); assert.deepEqual([d.counts.sent, d.counts.skipped], [3, 1]);
  const msg = (await S.db.query(`select subject, body, links, to_addr from mkt_message where campaign_id = $1 and contact_id = $2`, [cp.id, ids.a])).rows[0];
  assert.equal(msg.subject, 'Asha, winter prices'); assert.deepEqual(msg.links, ['https://shop.example.in/winter']);
  assert.equal(ok(await S.call('GET', `/api/mkt/campaigns/${cp.id}/recipients?status=skipped`))[0].skip_reason, 'opted out of email');
  // opted out between launch and send: checked again at send time
  const cp2 = ok(await S.call('POST', `/api/mkt/campaigns/${cp.id}/copy`)); ok(await S.call('PUT', `/api/mkt/campaigns/${cp2.id}`, { exclude_list_ids: [] }));
  ok(await S.call('POST', `/api/mkt/campaigns/${cp2.id}/launch`));
  ok(await S.call('POST', `/api/mkt/contacts/${ids.d}/consent`, { channel: 'email', value: 'no', source: 'staff', proof: 'phoned in' }));
  assert.equal((await jobs()).skipped, 1); ok(await S.call('POST', `/api/mkt/contacts/${ids.d}/consent`, { channel: 'email', value: 'yes', source: 'staff', proof: 'agreed again' }));
  // above the approval limit: a second person approves
  ok(await S.call('PUT', '/api/mkt/settings', { approval_above: 2 }));
  const big = ok(await S.call('POST', '/api/mkt/campaigns', { name: 'Big send', channel: 'email', template_id: ids.tA, list_ids: [ids.list] }));
  assert.equal(ok(await S.call('POST', `/api/mkt/campaigns/${big.id}/launch`)).status, 'waiting_approval');
  assert.equal((await jobs()).picked, 0);
  assert.equal((await S.call('POST', `/api/mkt/campaigns/${big.id}/approve`)).status, 403);
  ok(await other('POST', `/api/mkt/campaigns/${big.id}/reject`, { reason: 'Wrong list' }));
  assert.equal(ok(await S.call('GET', `/api/mkt/campaigns/${big.id}`)).status, 'draft');
  ok(await S.call('POST', `/api/mkt/campaigns/${big.id}/launch`));
  const ap = ok(await other('POST', `/api/mkt/campaigns/${big.id}/approve`)); assert.equal(ap.status, 'sending');
  assert.equal(ok(await S.call('GET', `/api/mkt/campaigns/${big.id}`)).approved_by_name, 'Second Approver');
  ok(await S.call('POST', `/api/mkt/campaigns/${big.id}/pause`)); assert.equal((await jobs()).picked, 0);
  ok(await S.call('POST', `/api/mkt/campaigns/${big.id}/resume`)); assert.equal((await jobs()).sent, 4);
  ok(await S.call('PUT', '/api/mkt/settings', { approval_above: 500 }));
  // scheduled, then cancelled: nothing goes
  const later = ok(await S.call('POST', '/api/mkt/campaigns', { name: 'Next week', channel: 'email', template_id: ids.tA, list_ids: [ids.list], scheduled_at: new Date(Date.now() + 7 * 864e5).toISOString() }));
  assert.equal(ok(await S.call('POST', `/api/mkt/campaigns/${later.id}/launch`)).status, 'scheduled'); assert.equal((await jobs()).picked, 0);
  ok(await S.call('POST', `/api/mkt/campaigns/${later.id}/cancel`));
  assert.equal((await S.db.query(`select count(*)::int n from mkt_message where campaign_id = $1 and skip_reason = 'campaign cancelled'`, [later.id])).rows[0].n, 4);
  assert.equal((await S.call('POST', `/api/mkt/campaigns/${later.id}/resume`)).status, 409);
  // A/B: half the audience tests A and B, the rest wait for the winner (by clicks)
  const ab = ok(await S.call('POST', '/api/mkt/campaigns', { name: 'A/B subject', channel: 'email', template_id: ids.tA, template_b_id: ids.tB, ab_percent: 50, ab_metric: 'click', ab_hours: 2, list_ids: [ids.list] }));
  ok(await S.call('POST', `/api/mkt/campaigns/${ab.id}/launch`));
  const v = (await S.db.query(`select variant, count(*)::int n from mkt_message where campaign_id = $1 and status = 'queued' group by 1 order by 1`, [ab.id])).rows;
  assert.deepEqual(v, [{ variant: 'A', n: 1 }, { variant: 'B', n: 1 }, { variant: 'W', n: 2 }]);
  assert.equal((await jobs()).sent, 2);
  const bTok = (await S.db.query(`select track_token from mkt_message where campaign_id = $1 and variant = 'B'`, [ab.id])).rows[0].track_token;
  assert.equal((await S.app.inject({ method: 'GET', url: `/api/mkt-pub/c/${bTok}/0` })).statusCode, 302);
  assert.equal((await jobs()).ab_winners, 0);   // test hours not over
  await S.db.query(`update mkt_message set sent_at = now() - interval '3 hours' where campaign_id = $1 and variant in ('A','B')`, [ab.id]);
  const j2 = await jobs(); assert.equal(j2.ab_winners, 1); assert.equal(j2.sent, 2);
  const rep = ok(await S.call('GET', `/api/mkt/campaigns/${ab.id}/report`)); assert.equal(rep.ab.winner, 'B');
  assert.equal((await S.db.query(`select count(*)::int n from mkt_message where campaign_id = $1 and variant = 'W' and subject = 'Last week of winter prices'`, [ab.id])).rows[0].n, 2);
  assert.equal((await S.call('POST', `/api/mkt/campaigns/${ab.id}/winner`, { variant: 'A' })).status, 409);
  const all = ok(await S.call('GET', '/api/mkt/campaigns')); assert.equal(all.length, 5); const abRow = all.find((x: any) => x.id === ab.id); assert.equal(abRow.status, 'sent', JSON.stringify(abRow));
});

test('mkt06.flow: open pixel, click counter, bounce, leads and sales after the campaign, cost and return, module off', async () => {
  // a customer in the books who gets the mail and buys within the window
  const cust = ok(await S.call('POST', '/api/ledgers', { name: 'Fatima Stores', group_id: await S.group('sd'), is_bill_wise: true, contact: { email: 'fatima@stores.in' } })).id;
  ok(await S.call('POST', '/api/mkt/contacts/sync', { customers: true }));
  const f = ok(await S.call('GET', '/api/mkt/contacts?q=fatima')).rows[0]; ok(await S.call('POST', `/api/mkt/lists/${ids.list}/members`, { ids: [f.id] }));
  const prov = ok(await S.call('POST', '/api/mkt/providers', { kind: 'test', channel: 'email', name: 'Test mail', rate_inr: 0 }));
  const cp = ok(await S.call('POST', '/api/mkt/campaigns', { name: 'Results check', channel: 'email', template_id: ids.tA, list_ids: [ids.list], provider_id: prov.id, attribution_days: 10, other_cost: 1000 }));
  ok(await S.call('POST', `/api/mkt/campaigns/${cp.id}/launch`)); assert.equal((await jobs()).sent, 5);
  const m = async (k: string) => (await S.db.query(`select id, track_token, provider_ref, to_addr from mkt_message where campaign_id = $1 and contact_id = $2`, [cp.id, k])).rows[0];
  const ma = await m(ids.a), mb = await m(ids.b), mc = await m(ids.c);
  // open pixel and click counter (no login)
  const px = await S.app.inject({ method: 'GET', url: `/api/mkt-pub/o/${ma.track_token}` }); assert.equal(px.statusCode, 200); assert.equal(px.headers['content-type'], 'image/gif');
  const cl = await S.app.inject({ method: 'GET', url: `/api/mkt-pub/c/${mb.track_token}/0` }); assert.equal(cl.statusCode, 302); assert.equal(cl.headers.location, 'https://shop.example.in/winter');
  await S.app.inject({ method: 'GET', url: `/api/mkt-pub/c/${mb.track_token}/0` });
  assert.equal((await S.app.inject({ method: 'GET', url: `/api/mkt-pub/c/${mb.track_token}/9` })).statusCode, 404);
  assert.equal((await S.app.inject({ method: 'GET', url: `/api/mkt-pub/c/nottoken/0` })).statusCode, 404);
  // a bounce report marks the address and stops later mail
  const hook = (await S.db.query(`select hook_token from mkt_provider where id = $1`, [prov.id])).rows[0].hook_token;
  ok(await S.app.inject({ method: 'POST', url: `/api/mkt-pub/hook/${hook}`, payload: { messageId: mc.provider_ref, status: 'bounced' } }).then(r => ({ status: r.statusCode, body: JSON.parse(r.body) })));
  assert.equal(ok(await S.call('GET', `/api/mkt/contacts/${ids.c}`)).email_status, 'bounced');
  // a lead from a recipient, and a sale to the customer recipient
  ok(await S.call('POST', '/api/leads', { name: 'Asha Patel', email: 'ASHA@patel.in', source: 'email' }));
  const sales = (await S.db.query(`select id from ledger where company_id = $1 and group_id = (select id from account_group where company_id = $1 and code = 'sales') limit 1`, [S.company])).rows[0].id;
  const vt = (await S.db.query(`select id from voucher_type where company_id = $1 and code = 'sales'`, [S.company])).rows[0].id;
  await S.db.query(`with v as (insert into voucher (company_id, voucher_type_id, date, party_ledger_id) values ($1,$2,$3,$4) returning id)
    insert into voucher_line (voucher_id, line_no, ledger_id, dr, cr) select id, 1, $4, 59000, 0 from v union all select id, 2, $5, 0, 59000 from v`, [S.company, vt, todayIst(), cust, sales]);
  const r = ok(await S.call('GET', `/api/mkt/campaigns/${cp.id}/report`));
  assert.deepEqual([r.sent, r.opened, r.clicked, r.bounced], [4, 2, 1, 1]);
  assert.equal(r.links[0].clicks, 2); assert.equal(r.links[0].people, 1);
  assert.equal(r.leads.length, 1); assert.equal(r.leads[0].name, 'Asha Patel');
  assert.deepEqual([r.revenue.amount, r.revenue.buyers], [59000, 1]); assert.equal(r.total_cost, 1000); assert.equal(r.roi, 58);
  assert.equal(r.rates.open, 50); assert.equal(r.rates.click, 25);
  // the bounced address is now skipped
  const again = ok(await S.call('POST', `/api/mkt/campaigns/${cp.id}/copy`)); const e = ok(await S.call('GET', `/api/mkt/campaigns/${again.id}/estimate`)); assert.equal(e.reasons['email bounced'], 1);
  // results settings can change after launch, the audience cannot
  assert.equal(ok(await S.call('PUT', `/api/mkt/campaigns/${cp.id}`, { other_cost: 2000, list_ids: [ids.ex] })).only_results, true);
  assert.deepEqual(ok(await S.call('GET', `/api/mkt/campaigns/${cp.id}`)).list_ids, [ids.list]);
  // module off: the link still goes on, nothing is recorded; signed-in routes refuse
  await S.db.query(`insert into company_module (company_id, module_key, enabled) values ($1,'marketing',false)`, [S.company]);
  const { forget } = await import('../server/src/lib/console.ts'); forget();
  try {
    assert.equal((await S.app.inject({ method: 'GET', url: `/api/mkt-pub/c/${ma.track_token}/0` })).statusCode, 302);
    assert.equal((await S.db.query(`select clicked_at from mkt_message where id = $1`, [ma.id])).rows[0].clicked_at, null);
    assert.equal((await S.call('GET', `/api/mkt/campaigns`)).status, 403);
  } finally { await S.db.query(`delete from company_module where company_id = $1 and module_key = 'marketing'`, [S.company]); forget(); }
});

test('mkt07.flow: journeys: step checks, presets, new-lead trigger, waits, branch on open, CRM task and stage, tags, manual entry', async () => {
  assert.throws(() => cleanSteps([{ type: 'branch', if: 'opened', yes: 0, no: 1 }]));   // no going back
  assert.throws(() => cleanSteps([{ type: 'wait', days: 0 }])); assert.throws(() => cleanSteps([{ type: 'send' }], true));
  assert.deepEqual(cleanSteps([{ type: 'stage', stage: 'contacted' }, { type: 'branch', if: 'read', yes: 2, no: 2 }]).length, 2);
  const pre = ok(await S.call('GET', '/api/mkt/journeys/presets')); assert.ok(pre.presets.length >= 4);
  const j = ok(await S.call('POST', '/api/mkt/journeys', { preset: 'welcome' }));
  assert.equal((await S.call('POST', `/api/mkt/journeys/${j.id}/activate`)).status, 400);   // templates not chosen
  const jd = ok(await S.call('GET', `/api/mkt/journeys/${j.id}`));
  const steps = jd.steps.map((s: any) => s.type === 'send' ? { ...s, template_id: ids.tA } : s);
  ok(await S.call('PUT', `/api/mkt/journeys/${j.id}`, { steps }));
  ok(await S.call('POST', `/api/mkt/journeys/${j.id}/activate`));
  assert.equal((await S.call('PUT', `/api/mkt/journeys/${j.id}`, { name: 'x' })).status, 409);
  // a lead comes in: welcome mail now, then wait 2 days
  const lead = ok(await S.call('POST', '/api/leads', { name: 'Gopal Verma', firm: 'Verma Tiles', email: 'gopal@verma.in', phone: '9811100000' })).id;
  const r1 = await jobs(); assert.equal(r1.journeys_started, 1); assert.equal(r1.sent, 1);
  const run = (await S.db.query(`select r.* from mkt_journey_run r where r.journey_id = $1`, [j.id])).rows[0];
  assert.equal(run.step, 2); assert.ok(new Date(run.next_at).getTime() > Date.now() + 47 * 3600e3);
  assert.equal((await jobs()).journey_steps, 0);
  // opens the mail; two days later the branch goes to "yes": CRM call task and lead marked contacted
  const tok = (await S.db.query(`select track_token from mkt_message where journey_id = $1`, [j.id])).rows[0].track_token;
  await S.app.inject({ method: 'GET', url: `/api/mkt-pub/o/${tok}` });
  await S.db.query(`update mkt_journey_run set next_at = now() where id = $1`, [run.id]);
  await jobs();
  const done = (await S.db.query(`select status, log from mkt_journey_run where id = $1`, [run.id])).rows[0]; assert.equal(done.status, 'done');
  assert.ok(done.log.some((x: any) => x.did === 'opened? yes'));
  assert.equal((await S.db.query(`select count(*)::int n from mkt_message where journey_id = $1`, [j.id])).rows[0].n, 1);   // the "no" mail was not sent
  const task = (await S.db.query(`select title, kind from crm_task where lead_id = $1`, [lead])).rows[0]; assert.equal(task.kind, 'call'); assert.match(task.title, /Gopal Verma/);
  assert.equal((await S.db.query(`select stage from lead where id = $1`, [lead])).rows[0].stage, 'contacted');
  const list = ok(await S.call('GET', '/api/mkt/journeys')); assert.deepEqual([list[0].done, list[0].sent], [1, 1]);
  // a tag journey, manual entry from a list, no second run, taking someone off
  const tj = ok(await S.call('POST', '/api/mkt/journeys', { name: 'VIP care', trigger: 'tag_added', trigger_value: 'VIP', steps: [{ type: 'wait', days: 1 }, { type: 'tag', tag: 'vip-cared' }] }));
  ok(await S.call('POST', `/api/mkt/journeys/${tj.id}/activate`));
  ok(await S.call('POST', '/api/mkt/contacts/tag', { ids: [ids.a, ids.b], tags: ['vip'] }));
  assert.equal((await jobs()).journeys_started, 2); assert.equal((await jobs()).journeys_started, 0);
  const en = ok(await S.call('POST', `/api/mkt/journeys/${tj.id}/enroll`, { list_id: ids.list })); assert.deepEqual([en.started, en.already], [4, 2]);
  const r = ok(await S.call('GET', `/api/mkt/journeys/${tj.id}`)); assert.equal(r.runs.length, 6); assert.equal(r.waiting_at.reduce((a: number, x: any) => a + x.n, 0), 6);
  ok(await S.call('POST', `/api/mkt/journeys/${tj.id}/runs/${r.runs[0].id}/exit`));
  await jobs(); await S.db.query(`update mkt_journey_run set next_at = now() where journey_id = $1`, [tj.id]); await jobs();
  assert.equal((await S.db.query(`select count(*)::int n from mkt_contact where company_id = $1 and 'vip-cared' = any(tags)`, [S.company])).rows[0].n, 5);
  ok(await S.call('POST', `/api/mkt/journeys/${tj.id}/pause`)); assert.equal((await S.call('DELETE', `/api/mkt/journeys/${tj.id}`)).status, 409);
  assert.equal((await S.call('POST', '/api/mkt/journeys', { name: 'bad', trigger: 'lead_stage', trigger_value: 'nowhere', steps: [] })).status, 400);
});
