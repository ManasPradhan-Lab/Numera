// Marketing MKT-08..10: surveys and NPS (personal and anonymous links, low-score CRM task, tag, journey), sign-up
// forms (consent proof, double opt-in by a button press, list, tags, robots, limits), marketing dashboard.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { runMktJobs } from '../server/src/mkt/index.ts';
import { cleanAnswers, cleanQuestions } from '../server/src/mkt/surveys.ts';
import { cleanFields } from '../server/src/mkt/forms.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const pub = async (m: string, u: string, p?: any, ip = '10.0.0.1') => { const r = await S.app.inject({ method: m as any, url: u, payload: p, headers: { 'x-forwarded-for': ip } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };
const jobs = () => runMktJobs(S.db as any, { company: S.company });

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01'); ok(await S.call('PUT', '/api/mkt/settings', { freq_cap_week: 0 })); });
after(async () => { await S.done(); });

test('mkt08.flow: NPS survey: questions, personal link from an email, anonymous answers, low score task, tag, journey, results', async () => {
  assert.throws(() => cleanQuestions([])); assert.throws(() => cleanQuestions([{ type: 'choice', text: 'x', options: ['one'] }]));
  const qs = cleanQuestions([{ type: 'nps', text: 'Recommend?', required: true }, { type: 'multi', text: 'What?', options: 'Tiles\nPaint\nTiles' }, { type: 'text', text: 'Why?' }]);
  assert.deepEqual(qs.map(q => q.id), ['q1', 'q2', 'q3']); assert.deepEqual(qs[1].options, ['Tiles', 'Paint']);
  assert.throws(() => cleanAnswers(qs, {})); assert.throws(() => cleanAnswers(qs, { q1: 11 })); assert.throws(() => cleanAnswers(qs, { q1: 5, q2: ['Wood'] }));
  assert.deepEqual(cleanAnswers(qs, { q1: '9', q2: 'Paint', q3: ' fast ' }), { answers: { q1: 9, q2: ['Paint'], q3: 'fast' }, score: 9, comment: 'fast' });
  // a lead in CRM, a contact for it
  ok(await S.call('POST', '/api/leads', { name: 'Harish Mehta', email: 'harish@mehta.in' })); ok(await S.call('POST', '/api/mkt/contacts/sync', { leads: true }));
  const k = ok(await S.call('GET', '/api/mkt/contacts?q=harish')).rows[0];
  const sv = ok(await S.call('POST', '/api/mkt/surveys', { name: 'NPS Dec', kind: 'nps', tag_answered: 'nps-dec' }));
  const d = ok(await S.call('GET', `/api/mkt/surveys/${sv.id}`)); assert.equal(d.questions.length, 2); assert.ok(d.email_link.endsWith('.{{contact_key}}'));
  const tok = d.token; const key = (await S.db.query(`select unsub_token from mkt_contact where id = $1`, [k.id])).rows[0].unsub_token;
  assert.equal((await pub('GET', `/api/mkt-pub/survey/${tok}`)).status, 404);   // still a draft
  ok(await S.call('PUT', `/api/mkt/surveys/${sv.id}`, { status: 'open' }));
  const page = ok(await pub('GET', `/api/mkt-pub/survey/${tok}.${key}`)); assert.equal(page.name, 'Harish'); assert.ok(page.questions[0].text.includes('Api Test Co'));
  // a journey that starts when this survey is answered
  const tpl = ok(await S.call('POST', '/api/mkt/templates', { channel: 'email', name: 'Thanks for answering', subject: 'Thank you', blocks: [{ type: 'text', text: 'Thanks {{first_name}}' }] })).id;
  const j = ok(await S.call('POST', '/api/mkt/journeys', { name: 'After NPS', trigger: 'survey', trigger_value: sv.id, steps: [{ type: 'send', template_id: tpl }] })); ok(await S.call('POST', `/api/mkt/journeys/${j.id}/activate`));
  assert.equal((await pub('POST', `/api/mkt-pub/survey/${tok}.${key}`, { answers: { q2: 'x' } })).status, 400);
  ok(await pub('POST', `/api/mkt-pub/survey/${tok}.${key}`, { answers: { q1: 4, q2: 'Late deliveries' } }));
  const task = (await S.db.query(`select title from crm_task where lead_id = (select lead_id from mkt_contact where id = $1)`, [k.id])).rows; assert.equal(task.length, 1); assert.match(task[0].title, /Low survey score 4/);
  assert.ok(ok(await S.call('GET', `/api/mkt/contacts/${k.id}`)).tags.includes('nps-dec'));
  assert.equal((await jobs()).sent, 1);
  // answering again changes the answer, no second task or journey
  ok(await pub('POST', `/api/mkt-pub/survey/${tok}.${key}`, { answers: { q1: 7 } }));
  assert.deepEqual(ok(await pub('GET', `/api/mkt-pub/survey/${tok}.${key}`)).previous, { q1: 7 });
  assert.equal((await S.db.query(`select count(*)::int n from crm_task where lead_id = (select lead_id from mkt_contact where id = $1)`, [k.id])).rows[0].n, 1);
  // anonymous answers, with a limit per network
  for (const s of [10, 9, 3]) ok(await pub('POST', `/api/mkt-pub/survey/${tok}`, { answers: { q1: s, q2: s > 8 ? 'Good rates' : '' } }, '10.0.0.' + s));
  const r = ok(await S.call('GET', `/api/mkt/surveys/${sv.id}`)).results;
  assert.equal(r.answers, 4); assert.equal(r.named, 1); assert.deepEqual([r.nps.promoters, r.nps.passives, r.nps.detractors, r.nps.score], [2, 1, 1, 25]);
  assert.equal(r.questions[0].spread[10], 1); assert.equal(r.questions[1].texts.length, 2);
  assert.equal(ok(await S.call('GET', '/api/mkt/surveys')).rows[0].nps, 25);
  // the kind of questions cannot change after answers; closing stops answers; cannot delete
  assert.equal((await S.call('PUT', `/api/mkt/surveys/${sv.id}`, { questions: [{ type: 'rating', text: 'x' }] })).status, 409);
  ok(await S.call('PUT', `/api/mkt/surveys/${sv.id}`, { status: 'closed' })); assert.equal((await pub('POST', `/api/mkt-pub/survey/${tok}`, { answers: { q1: 8 } })).status, 409);
  assert.equal((await S.call('DELETE', `/api/mkt/surveys/${sv.id}`)).status, 409);
  const cs = ok(await S.call('POST', '/api/mkt/surveys', { name: 'CSAT', kind: 'csat' })); ok(await S.call('DELETE', `/api/mkt/surveys/${cs.id}`));
});

test('mkt09.flow: sign-up form: fields, consent proof, double opt-in by button, list and tags, robots, limit, journey', async () => {
  assert.throws(() => cleanFields([{ key: 'name' }, { key: 'city' }])); assert.equal(cleanFields([{ key: 'email' }])[0].key, 'name');
  const list = ok(await S.call('POST', '/api/mkt/lists', { name: 'Website sign-ups' })).id;
  assert.equal((await S.call('POST', '/api/mkt/forms', { name: 'x', fields: [{ key: 'name' }, { key: 'email' }], consents: ['whatsapp'] })).status, 400);   // WhatsApp needs a mobile field
  const f = ok(await S.call('POST', '/api/mkt/forms', { name: 'Website', title: 'Get our price list', fields: [{ key: 'name' }, { key: 'email', required: true }, { key: 'phone' }, { key: 'city' }], consents: ['email', 'whatsapp'], list_id: list, tags: 'website' }));
  const d = ok(await S.call('GET', `/api/mkt/forms/${f.id}`)); assert.ok(d.embed.startsWith('<iframe')); assert.ok(d.link.includes('#/signup/'));
  const page = ok(await pub('GET', `/api/mkt-pub/form/${d.token}`)); assert.equal(page.consents.length, 2); assert.equal(page.double_optin, true);
  const tpl = ok(await S.call('POST', '/api/mkt/templates', { channel: 'email', name: 'Welcome aboard', subject: 'Welcome', blocks: [{ type: 'text', text: 'Hi' }] })).id;
  const j = ok(await S.call('POST', '/api/mkt/journeys', { name: 'New sign-ups', trigger: 'form', steps: [{ type: 'wait', days: 1 }, { type: 'send', template_id: tpl }] })); ok(await S.call('POST', `/api/mkt/journeys/${j.id}/activate`));
  assert.equal((await pub('POST', `/api/mkt-pub/form/${d.token}`, { name: 'Isha', email: 'not-an-email' })).status, 400);
  assert.equal((await pub('POST', `/api/mkt-pub/form/${d.token}`, { name: 'Isha' })).status, 400);
  const s1 = ok(await pub('POST', `/api/mkt-pub/form/${d.token}`, { name: 'Isha Kapoor', email: 'Isha@Kapoor.in', phone: '98111 22233', city: 'Delhi', consents: ['email', 'whatsapp', 'sms'] }));
  assert.equal(s1.confirm_email, true);
  const k = ok(await S.call('GET', '/api/mkt/contacts?q=isha')).rows[0];
  assert.deepEqual([k.source, k.consent_email, k.consent_whatsapp, k.consent_sms], ['form', 'unknown', 'yes', 'unknown']);   // SMS was not offered
  assert.ok(k.tags.includes('website')); assert.equal(ok(await S.call('GET', `/api/mkt/lists/${list}/members`)).count, 1);
  const proof = (await S.db.query(`select source, proof from mkt_consent_log where contact_id = $1`, [k.id])).rows; assert.equal(proof[0].source, 'form'); assert.match(proof[0].proof, /Form "Website"/);
  // the confirmation email went (test mode); opening the link does not confirm, the button does
  const m = (await S.db.query(`select status, body from mkt_message where contact_id = $1 and subject like 'Please confirm%'`, [k.id])).rows[0]; assert.equal(m.status, 'sent');
  const ctok = m.body.match(/#\/confirm\/([0-9a-f]{32})/)[1];
  assert.equal(ok(await pub('GET', `/api/mkt-pub/confirm/${ctok}`)).confirmed, false);
  assert.equal(ok(await S.call('GET', `/api/mkt/contacts/${k.id}`)).consent_email, 'unknown');
  ok(await pub('POST', `/api/mkt-pub/confirm/${ctok}`)); assert.equal(ok(await S.call('GET', `/api/mkt/contacts/${k.id}`)).consent_email, 'yes');
  assert.equal(ok(await pub('GET', `/api/mkt-pub/confirm/${ctok}`)).confirmed, true);
  assert.equal((await pub('GET', `/api/mkt-pub/confirm/${'0'.repeat(32)}`)).status, 404);
  // the journey started
  assert.equal((await S.db.query(`select count(*)::int n from mkt_journey_run where journey_id = $1`, [j.id])).rows[0].n, 1);
  // robots fill the hidden field: nothing saved; more than 10 from one network in an hour: refused
  ok(await pub('POST', `/api/mkt-pub/form/${d.token}`, { name: 'Bot', email: 'bot@spam.in', website: 'http://spam' }));
  assert.equal(ok(await S.call('GET', '/api/mkt/contacts?q=bot')).rows.length, 0);
  for (let i = 0; i < 9; i++) ok(await pub('POST', `/api/mkt-pub/form/${d.token}`, { name: 'P' + i, email: `p${i}@x.in` }, '10.9.9.9'));
  assert.equal((await pub('POST', `/api/mkt-pub/form/${d.token}`, { name: 'P10', email: 'p10@x.in' }, '10.9.9.9')).status, 200);
  assert.equal((await pub('POST', `/api/mkt-pub/form/${d.token}`, { name: 'P11', email: 'p11@x.in' }, '10.9.9.9')).status, 429);
  const lst = ok(await S.call('GET', '/api/mkt/forms')).rows[0]; assert.deepEqual([lst.entries, lst.unconfirmed], [11, 0]);
  // closed form; a form with entries cannot be deleted
  ok(await S.call('PUT', `/api/mkt/forms/${f.id}`, { status: 'closed' })); assert.equal((await pub('POST', `/api/mkt-pub/form/${d.token}`, { name: 'Late', email: 'late@x.in' })).status, 409);
  assert.equal((await S.call('DELETE', `/api/mkt/forms/${f.id}`)).status, 409);
});

test('mkt10.flow: dashboard: audience, channels, campaigns with sales, journeys, NPS, sign-ups, opt-outs; module off', async () => {
  const list = ok(await S.call('GET', '/api/mkt/lists')).find((l: any) => l.name === 'Website sign-ups').id;
  const tpl = ok(await S.call('GET', '/api/mkt/templates?channel=email')).rows[0].id;
  const cp = ok(await S.call('POST', '/api/mkt/campaigns', { name: 'Dashboard check', channel: 'email', template_id: tpl, list_ids: [list] }));
  ok(await S.call('POST', `/api/mkt/campaigns/${cp.id}/launch`)); await jobs();
  const d = ok(await S.call('GET', '/api/mkt/dashboard?days=30'));
  assert.ok(d.audience.contacts >= 12); assert.ok(d.audience.added >= 12); assert.ok(d.sources.find((s: any) => s.source === 'form').n >= 11);
  const email = d.channels.find((c: any) => c.channel === 'email'); assert.ok(email.sent >= 12); assert.ok(email.from_journeys >= 1);
  assert.equal(d.campaigns[0].name, 'Dashboard check'); assert.ok(d.campaigns[0].sent >= 11);
  assert.ok(d.journeys.active >= 2); assert.deepEqual([d.nps.answers, d.nps.score], [4, 25]); assert.equal(d.forms.signups, 11);
  assert.ok(d.consent.opted_in >= 2); assert.ok(d.weeks.length >= 1);
  assert.equal(ok(await S.call('GET', '/api/mkt/dashboard?days=9999')).days, 30);
  // module off: public pages close
  const tok = (await S.db.query(`select token from mkt_form where company_id = $1`, [S.company])).rows[0].token;
  await S.db.query(`insert into company_module (company_id, module_key, enabled) values ($1,'marketing',false)`, [S.company]);
  const { forget } = await import('../server/src/lib/console.ts'); forget();
  try { assert.equal((await pub('GET', `/api/mkt-pub/form/${tok}`)).status, 404); assert.equal((await S.call('GET', '/api/mkt/dashboard')).status, 403); }
  finally { await S.db.query(`delete from company_module where company_id = $1 and module_key = 'marketing'`, [S.company]); forget(); }
});
