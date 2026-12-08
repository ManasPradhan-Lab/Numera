// Marketing MKT-01..04: contacts, import, CRM and customer sync, segments on books data, lists; consent with proof,
// do-not-contact list, unsubscribe page, export and erase; templates (email blocks, SMS DLT, WhatsApp); sending services
// in test mode, provider adapters (mocked HTTP), delivery reports and STOP replies; module switched off.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { normPhone, inQuiet, blockOf, isStop, quietEnds } from '../server/src/mkt/common.ts';
import { smsParts, fillMerge, emailHtml } from '../server/src/mkt/templates.ts';
import { cleanRules } from '../server/src/mkt/sources.ts';
import { parseHook, setMktHttpForTests } from '../server/src/mkt/providers.ts';
import { todayIst } from '../server/src/routes/common.ts';
import { forget } from '../server/src/lib/console.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const pub = async (m: string, u: string, p?: any, headers: Record<string, string> = {}) => { const r = await S.app.inject({ method: m as any, url: u, payload: p, headers }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };
const T = todayIst(); const day = (n: number) => new Date(Date.parse(T + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01'); });
after(async () => { await S.done(); });

test('mkt01.rules: phones, quiet hours, consent blocks, STOP words, SMS parts, merge, rules', () => {
  assert.equal(normPhone('98765 43210'), '919876543210'); assert.equal(normPhone('+91-98765-43210'), '919876543210'); assert.equal(normPhone('09876543210'), '919876543210');
  assert.equal(normPhone('+44 7911 123456'), '447911123456'); assert.equal(normPhone('12345'), null); assert.equal(normPhone('5876543210'), null);
  assert.equal(inQuiet('21:30', '21:00', '10:00'), true); assert.equal(inQuiet('09:59', '21:00', '10:00'), true); assert.equal(inQuiet('10:00', '21:00', '10:00'), false); assert.equal(inQuiet('13:00', '13:00', '14:00'), true);
  const end = quietEnds(new Date('2026-12-08T17:00:00Z'), '10:00'); assert.equal(end.toISOString(), '2026-12-09T04:30:00.000Z');   // 22:30 IST -> 10:00 IST next day
  const k = { id: 'x', email: 'a@b.in', phone: '919876543210', consent_email: 'unknown', consent_sms: 'unknown', consent_whatsapp: 'yes', email_status: 'ok', phone_status: 'ok' };
  assert.equal(blockOf(k, 'email', { email_needs_consent: false }, false), null); assert.equal(blockOf(k, 'email', { email_needs_consent: true }, false), 'no email consent');
  assert.equal(blockOf(k, 'sms', { email_needs_consent: false }, false), 'no SMS consent'); assert.equal(blockOf(k, 'whatsapp', { email_needs_consent: false }, false), null);
  assert.equal(blockOf(k, 'whatsapp', { email_needs_consent: false }, true), 'on the do-not-contact list'); assert.equal(blockOf({ ...k, consent_email: 'no' }, 'email', { email_needs_consent: false }, false), 'opted out of email');
  assert.ok(isStop(' stop ', 'STOP, UNSUBSCRIBE')); assert.ok(isStop('STOP please', 'STOP')); assert.ok(!isStop('stopped by the shop', 'STOP')); assert.ok(isStop('बंद', 'STOP, बंद'));
  assert.deepEqual(smsParts('a'.repeat(160)), { encoding: 'GSM', chars: 160, parts: 1 }); assert.equal(smsParts('a'.repeat(161)).parts, 2); assert.equal(smsParts('नमस्ते '.repeat(12)).encoding, 'Unicode'); assert.equal(smsParts('€'.repeat(80)).chars, 160);
  assert.equal(fillMerge('Hi {{first_name}}, {{ unknown }}', { first_name: 'Ravi' }), 'Hi Ravi, {{ unknown }}');
  const html = emailHtml({ subject: 's', blocks: [{ type: 'text', text: '<b>{{name}}</b>' }, { type: 'button', text: 'Shop', url: 'https://x.in/{{city}}' }] }, { name: 'A&B', city: 'Pune', sender: 'Co', company: 'Co', unsubscribe_url: 'https://u' }, { address: 'Pune 411001' });
  assert.ok(html.includes('&lt;b&gt;A&amp;B&lt;/b&gt;')); assert.ok(html.includes('https://x.in/Pune')); assert.ok(html.includes('Unsubscribe') && html.includes('Pune 411001'));
  assert.throws(() => cleanRules([{ field: 'city', op: 'gte', value: 'x' }])); assert.throws(() => cleanRules([{ field: 'sales_365', op: 'gte', value: 'abc' }]));
  assert.deepEqual(cleanRules([{ field: 'has_email', op: 'is', value: 'yes' }]), [{ field: 'has_email', op: 'is', value: true }]);
  assert.deepEqual(parseHook('meta', { entry: [{ changes: [{ value: { statuses: [{ id: 'w1', status: 'read' }], messages: [{ from: '919876543210', text: { body: 'STOP' } }] } }] }] }), { statuses: [{ ref: 'w1', status: 'read' }], replies: [{ from: '919876543210', text: 'STOP' }] });
});

test('mkt01.flow: contacts, duplicates, import with consent, sync from CRM and customers, segments, lists, tags', async () => {
  const a = ok(await S.call('POST', '/api/mkt/contacts', { name: 'Ravi Shah', firm: 'Shah Agencies', email: 'Ravi@Shah.in', phone: '98250 11111', city: 'Surat', tags: 'Diwali, wholesale' }));
  assert.equal((await S.call('POST', '/api/mkt/contacts', { name: 'Dup', email: 'ravi@shah.in' })).status, 409);
  assert.equal((await S.call('POST', '/api/mkt/contacts', { name: 'No address' })).status, 400);
  assert.equal((await S.call('POST', '/api/mkt/contacts', { name: 'Bad', phone: '123' })).status, 400);
  assert.equal((await S.call('POST', '/api/mkt/contacts', { name: 'Bad', email: 'x', tags: 'ok' })).status, 400);
  const k = ok(await S.call('GET', `/api/mkt/contacts/${a.id}`)); assert.equal(k.email, 'ravi@shah.in'); assert.equal(k.phone, '919825011111'); assert.deepEqual(k.tags, ['diwali', 'wholesale']); assert.equal(k.unsub_token, undefined);
  // import: merge by email/mobile, bad rows reported, consent needs "how"
  const rows = [{ name: 'Meena Iyer', email: 'meena@iyer.in', mobile: '9840022222', city: 'Chennai' }, { name: 'Ravi again', mobile: '+91 98250 11111', city: 'X' }, { name: 'Bad', email: 'nope' }, { name: 'Nothing' }];
  assert.equal((await S.call('POST', '/api/mkt/contacts/import', { rows, consent: { whatsapp: 'yes' } })).status, 400);
  const st = ok(await S.call('POST', '/api/mkt/lists', { name: 'Expo 2026' }));
  const im = ok(await S.call('POST', '/api/mkt/contacts/import', { rows, tags: 'expo', list_id: st.id, consent: { whatsapp: 'yes' }, consent_source: 'Expo stall form, Nov 2026' }));
  assert.deepEqual([im.added, im.updated, im.bad.length], [1, 1, 2]);
  const ravi = ok(await S.call('GET', `/api/mkt/contacts/${a.id}`)); assert.equal(ravi.city, 'Surat'); assert.ok(ravi.tags.includes('expo')); assert.equal(ravi.consent_whatsapp, 'yes'); assert.equal(ravi.consent[0].source, 'import');
  assert.equal(ok(await S.call('GET', `/api/mkt/lists/${st.id}/members`)).count, 2);
  // sync from CRM leads and customers in the books
  ok(await S.call('POST', '/api/leads', { name: 'Arjun Rao', firm: 'Rao Steels', phone: '9900033333', email: 'arjun@rao.in', city: 'Bengaluru', source: 'IndiaMART' }));
  const cust = ok(await S.call('POST', '/api/ledgers', { name: 'Kumar Traders', group_id: await S.group('sd'), is_bill_wise: true, contact: { email: 'accounts@kumar.in', phone: '9876500044', city: 'Pune' } })).id;
  const sy = ok(await S.call('POST', '/api/mkt/contacts/sync', { leads: true, customers: true, contacts: true })); assert.equal(sy.added, 2);
  assert.equal(ok(await S.call('POST', '/api/mkt/contacts/sync', { leads: true, customers: true })).added, 0);
  const list = ok(await S.call('GET', '/api/mkt/contacts?q=rao')); assert.equal(list.rows[0].source, 'lead'); assert.ok(list.rows[0].tags.includes('indiamart'));
  // a sale in the books makes the customer show in sales segments
  const sales = await S.ledger('sales') ?? (await S.db.query(`select id from ledger where company_id = $1 and group_id = (select id from account_group where company_id = $1 and code = 'sales') limit 1`, [S.company])).rows[0].id;
  const vt = (await S.db.query(`select id from voucher_type where company_id = $1 and code = 'sales'`, [S.company])).rows[0].id;
  await S.db.query(`with v as (insert into voucher (company_id, voucher_type_id, date, party_ledger_id) values ($1,$2,$3,$4) returning id)
    insert into voucher_line (voucher_id, line_no, ledger_id, dr, cr) select id, 1, $4, 150000, 0 from v union all select id, 2, $5, 0, 150000 from v`, [S.company, vt, day(-10), cust, sales]);
  const seg = ok(await S.call('POST', '/api/mkt/segments/preview', { rules: [{ field: 'sales_365', op: 'gte', value: 100000 }] })); assert.equal(seg.count, 1); assert.equal(seg.sample[0].name, 'Kumar Traders');
  assert.equal(ok(await S.call('POST', '/api/mkt/segments/preview', { rules: [{ field: 'last_purchase_days', op: 'within', value: 30 }] })).count, 1);
  assert.equal(ok(await S.call('POST', '/api/mkt/segments/preview', { rules: [{ field: 'outstanding', op: 'gte', value: 1 }] })).count, 1);
  assert.equal(ok(await S.call('POST', '/api/mkt/segments/preview', { rules: [{ field: 'lead_stage', op: 'is', value: 'new' }, { field: 'city', op: 'contains', value: 'bengal' }] })).count, 1);
  assert.equal(ok(await S.call('POST', '/api/mkt/segments/preview', { rules: [{ field: 'tag', op: 'has', value: 'Expo' }, { field: 'consent_whatsapp', op: 'is', value: 'yes' }] })).count, 2);
  assert.equal((await S.call('POST', '/api/mkt/lists', { name: 'Empty seg', kind: 'segment', rules: [] })).status, 400);
  const sg = ok(await S.call('POST', '/api/mkt/lists', { name: 'Big buyers', kind: 'segment', rules: [{ field: 'sales_365', op: 'gte', value: 100000 }] }));
  assert.equal(ok(await S.call('GET', '/api/mkt/lists')).find((l: any) => l.id === sg.id).members, 1);
  assert.equal((await S.call('POST', `/api/mkt/lists/${sg.id}/members`, { ids: [a.id] })).status, 409);
  assert.equal(ok(await S.call('GET', `/api/mkt/contacts?list=${sg.id}`)).rows.length, 1);
  // tags in bulk
  ok(await S.call('POST', '/api/mkt/contacts/tag', { ids: [a.id], tags: 'vip' })); assert.ok(ok(await S.call('GET', `/api/mkt/contacts/${a.id}`)).tags.includes('vip'));
  ok(await S.call('POST', '/api/mkt/contacts/tag', { ids: [a.id], tags: 'vip', remove: true })); assert.ok(!ok(await S.call('GET', `/api/mkt/contacts/${a.id}`)).tags.includes('vip'));
  assert.ok(ok(await S.call('GET', '/api/mkt/tags')).some((t: any) => t.tag === 'expo' && t.n === 2));
  const sum = ok(await S.call('GET', '/api/mkt/summary')); assert.equal(sum.contacts, 4); assert.equal(sum.customers, 1); assert.equal(sum.crm, true);
});

test('mkt02.flow: consent with proof, opt-out list, unsubscribe page and one-click, export and erase, settings', async () => {
  const id = ok(await S.call('POST', '/api/mkt/contacts', { name: 'Sunita Das', email: 'sunita@das.in', phone: '9830044444' })).id;
  assert.equal((await S.call('POST', `/api/mkt/contacts/${id}/consent`, { channel: 'sms', value: 'yes' })).status, 400);   // how they agreed
  ok(await S.call('POST', `/api/mkt/contacts/${id}/consent`, { channel: 'sms', value: 'yes', source: 'phone call', proof: 'Agreed on call 8 Dec' }));
  ok(await S.call('POST', `/api/mkt/contacts/${id}/consent`, { channel: 'email', value: 'no', source: 'asked in person' }));
  assert.ok(ok(await S.call('GET', '/api/mkt/suppression')).some((r: any) => r.value === 'sunita@das.in' && r.channel === 'email' && r.reason === 'unsubscribed'));
  ok(await S.call('POST', `/api/mkt/contacts/${id}/consent`, { channel: 'email', value: 'yes', source: 'asked again by email' }));
  assert.ok(!ok(await S.call('GET', '/api/mkt/suppression')).some((r: any) => r.value === 'sunita@das.in'));
  const log = ok(await S.call('GET', `/api/mkt/contacts/${id}`)).consent; assert.equal(log.length, 3); assert.equal(log[2].proof, 'Agreed on call 8 Dec');
  await assert.rejects(S.db.query(`update mkt_consent_log set value = 'yes' where contact_id = $1`, [id]), /cannot be changed/);
  await assert.rejects(S.db.query(`delete from mkt_consent_log where contact_id = $1`, [id]), /cannot be changed/);
  // unsubscribe page (no login)
  const tok = (await S.db.query(`select unsub_token from mkt_contact where id = $1`, [id])).rows[0].unsub_token;
  assert.equal((await pub('GET', '/api/mkt-pub/unsub/' + 'f'.repeat(32))).status, 404);
  const page = (await pub('GET', `/api/mkt-pub/unsub/${tok}`)).body; assert.equal(page.company, 'Api Test Co'); assert.equal(page.email, 's*****@das.in'); assert.equal(page.phone, '******4444');
  const u = await pub('POST', `/api/mkt-pub/unsub/${tok}`, { channels: ['sms'], reason: 'too many' }); assert.deepEqual(u.body.stopped, ['sms']);
  const oc = await S.app.inject({ method: 'POST', url: `/api/mkt-pub/unsub/${tok}`, payload: 'List-Unsubscribe=One-Click', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(oc.statusCode, 200, oc.body); assert.deepEqual(JSON.parse(oc.body).stopped, ['email']);
  const k = ok(await S.call('GET', `/api/mkt/contacts/${id}`)); assert.equal(k.consent_email, 'no'); assert.equal(k.consent_sms, 'no'); assert.equal(k.consent[0].source, 'unsubscribe link');
  // do-not-contact list: by hand, and opt-outs cannot be lifted by hand
  ok(await S.call('POST', '/api/mkt/suppression', { value: '98300 55555' })); assert.equal((await S.call('POST', '/api/mkt/suppression', { value: 'x' })).status, 400);
  ok(await S.call('DELETE', '/api/mkt/suppression?kind=phone&value=919830055555&channel=all'));
  assert.equal((await S.call('DELETE', '/api/mkt/suppression?kind=email&value=sunita@das.in&channel=email')).status, 409);
  // export and erase (DPDP)
  const ex = ok(await S.call('GET', `/api/mkt/contacts/${id}/export`)); assert.equal(ex.contact.email, 'sunita@das.in'); assert.equal(ex.consent.length, 5);
  assert.equal((await S.call('POST', `/api/mkt/contacts/${id}/erase`, { confirm: 'yes' })).status, 400);
  ok(await S.call('POST', `/api/mkt/contacts/${id}/erase`, { confirm: 'ERASE' }));
  assert.equal((await S.call('GET', `/api/mkt/contacts/${id}`)).status, 404);
  const sup = ok(await S.call('GET', '/api/mkt/suppression')); assert.ok(sup.some((r: any) => r.reason === 'erased' && r.value === '(erased person)'));
  assert.equal((await S.db.query(`select count(*)::int n from mkt_consent_log where address = 'sunita@das.in' and contact_id is null`)).rows[0].n, 3);
  // settings
  assert.equal((await S.call('PUT', '/api/mkt/settings', { quiet_from: '25:00' })).status, 400);
  assert.equal((await S.call('PUT', '/api/mkt/settings', { dlt_entity_id: 'abc' })).status, 400);
  const s = ok(await S.call('PUT', '/api/mkt/settings', { sender_name: 'Api Test Co', postal_address: 'Shop 4, MG Road, Pune 411001', freq_cap_week: 2, dlt_entity_id: '1201160000000012345' }));
  assert.equal(s.freq_cap_week, 2); assert.equal(ok(await S.call('GET', '/api/mkt/settings')).quiet_from, '21:00');
});

test('mkt03.flow: email blocks, SMS with DLT, WhatsApp templates, merge field checks, preview', async () => {
  assert.equal((await S.call('POST', '/api/mkt/templates', { channel: 'email', name: 'x', subject: 's', blocks: [] })).status, 400);
  assert.equal((await S.call('POST', '/api/mkt/templates', { channel: 'email', name: 'x', subject: 's {{nick}}', blocks: [{ type: 'text', text: 'hi' }] })).status, 400);
  assert.equal((await S.call('POST', '/api/mkt/templates', { channel: 'email', name: 'x', subject: 's', blocks: [{ type: 'button', text: 'Go', url: 'http://plain.in' }] })).status, 400);
  const e = ok(await S.call('POST', '/api/mkt/templates', { channel: 'email', name: 'Diwali offer', subject: '{{first_name}}, Diwali prices are here', blocks: [{ type: 'heading', text: 'Happy Diwali {{first_name}}' }, { type: 'text', text: 'Flat 10% off till 20 Oct.' }, { type: 'button', text: 'See prices', url: 'https://shop.example.in/diwali' }] }));
  assert.equal((await S.call('POST', '/api/mkt/templates', { channel: 'email', name: 'diwali OFFER', subject: 's', blocks: [{ type: 'text', text: 'a' }] })).status, 409);
  assert.equal((await S.call('POST', '/api/mkt/templates', { channel: 'sms', name: 's', body: 'x', sms_header: 'ABCDEF', sms_type: 'promotional' })).status, 400);   // promo header is digits
  assert.equal((await S.call('POST', '/api/mkt/templates', { channel: 'sms', name: 's', body: 'x', dlt_template_id: '12' })).status, 400);
  const s = ok(await S.call('POST', '/api/mkt/templates', { channel: 'sms', name: 'Stock arrived', sms_type: 'service_implicit', sms_header: 'apitst', dlt_template_id: '1207160000000098765', body: 'Dear {{name}}, new stock has arrived at {{company}}. -APITST' }));
  assert.equal(ok(await S.call('GET', `/api/mkt/templates/${s.id}`)).sms_header, 'APITST');
  assert.equal((await S.call('POST', '/api/mkt/templates', { channel: 'whatsapp', name: 'w', body: 'x', wa_name: 'Bad Name' })).status, 400);
  const w = ok(await S.call('POST', '/api/mkt/templates', { channel: 'whatsapp', name: 'Festive WA', wa_name: 'festive_offer_v2', wa_category: 'marketing', wa_status: 'approved', language: 'hi', body: 'नमस्ते {{first_name}}, {{company}} में दिवाली ऑफर!', buttons: [{ type: 'url', text: 'Shop now', url: 'https://shop.example.in' }, { type: 'quick_reply', text: 'STOP' }] }));
  const list = ok(await S.call('GET', '/api/mkt/templates')); assert.equal(list.rows.length, 3); assert.deepEqual(list.rows.find((r: any) => r.id === w.id).placeholders, ['first_name', 'company']);
  assert.equal(list.rows.find((r: any) => r.id === s.id).parts, 1);
  const pv = ok(await S.call('POST', '/api/mkt/templates/preview', { channel: 'email', name: 'p', subject: 'Hi {{first_name}}', blocks: [{ type: 'text', text: 'From {{company}}' }] }));
  assert.equal(pv.subject, 'Hi Ramesh'); assert.ok(pv.html.includes('From Api Test Co')); assert.ok(pv.text.includes('Unsubscribe')); assert.equal(pv.warnings.length, 0);   // address set in mkt02
  const pw = ok(await S.call('POST', '/api/mkt/templates/preview', { channel: 'whatsapp', name: 'p', wa_name: 'x', body: 'Hi {{first_name}}' })); assert.deepEqual(pw.params, ['Ramesh']); assert.equal(pw.warnings.length, 1);
  ok(await S.call('POST', `/api/mkt/templates/${e.id}/archive`)); assert.equal(ok(await S.call('GET', '/api/mkt/templates')).rows.length, 2);
  ok(await S.call('PUT', `/api/mkt/templates/${e.id}`, { name: 'Diwali offer', subject: 'Diwali {{first_name}}', blocks: [{ type: 'text', text: 'x' }] }));
});

test('mkt04.flow: test mode, providers with sealed keys, adapters, delivery reports, STOP replies, module off', async () => {
  const tpl = ok(await S.call('GET', '/api/mkt/templates?channel=whatsapp')).rows[0];
  // no service set up: test mode, nothing leaves
  const t1 = ok(await S.call('POST', '/api/mkt/test-send', { template_id: tpl.id, to: '98250 11111' })); assert.equal(t1.ok, true); assert.equal(t1.test_mode, true);
  assert.equal((await S.call('POST', '/api/mkt/test-send', { template_id: tpl.id, to: 'abc' })).status, 400);
  // a Meta Cloud API service: the token is sealed and never shown
  assert.equal((await S.call('POST', '/api/mkt/providers', { kind: 'nope', name: 'x' })).status, 400);
  assert.equal((await S.call('POST', '/api/mkt/providers', { kind: 'wati', name: 'w', config: { endpoint: 'https://evil.example.com' } })).status, 400);
  const p = ok(await S.call('POST', '/api/mkt/providers', { kind: 'meta', name: 'Meta WA', config: { phone_number_id: '1234567890' }, secret: 'EAAG-secret-token', rate_inr: 0.88 }));
  const pl = ok(await S.call('GET', '/api/mkt/providers')); const row = pl.rows.find((r: any) => r.id === p.id);
  assert.equal(row.secret, undefined); assert.equal(row.has_secret, true); assert.equal(row.is_default, true); assert.equal(pl.defaults.whatsapp, 'Meta WA'); assert.ok(row.hook_url.includes('/api/mkt-pub/hook/'));
  assert.equal(JSON.stringify((await S.db.query(`select secret from mkt_provider where id = $1`, [p.id])).rows[0].secret).includes('EAAG'), false);
  const ck = ok(await S.call('POST', `/api/mkt/providers/${p.id}/check`)); assert.equal(ck.ok, false); assert.ok(ck.message.includes('WhatsApp business account ID'));
  // the adapter's request, without sending anything
  const calls: any[] = []; const restore = setMktHttpForTests(async (url, init) => { calls.push({ url, init }); return { status: 200, text: JSON.stringify({ messages: [{ id: 'wamid.T1' }] }) }; });
  try {
    const t2 = ok(await S.call('POST', '/api/mkt/test-send', { template_id: tpl.id, to: '9825011111' })); assert.equal(t2.ok, true); assert.equal(t2.provider, 'Meta WA');
    assert.equal(calls[0].url, 'https://graph.facebook.com/v21.0/1234567890/messages'); assert.equal(calls[0].init.headers.authorization, 'Bearer EAAG-secret-token');
    const body = JSON.parse(calls[0].init.body); assert.equal(body.to, '919825011111'); assert.equal(body.template.name, 'festive_offer_v2'); assert.equal(body.template.language.code, 'hi');
    assert.deepEqual(body.template.components[0].parameters.map((x: any) => x.text), ['Api', 'Api Test Co']);
    const m = (await S.db.query(`select status, provider_ref, cost_inr::float from mkt_message where id = $1`, [t2.id])).rows[0]; assert.deepEqual(m, { status: 'sent', provider_ref: 'wamid.T1', cost_inr: 0.88 });
    // refused by the provider: logged as failed with its answer
    setMktHttpForTests(async () => ({ status: 401, text: JSON.stringify({ error: { message: 'Invalid OAuth access token' } }) }));
    const t3 = ok(await S.call('POST', '/api/mkt/test-send', { template_id: tpl.id, to: '9825011111' })); assert.equal(t3.ok, false); assert.ok(t3.error.includes('Invalid OAuth'));
    // SMS through MSG91 carries the DLT template ID
    const sms = ok(await S.call('GET', '/api/mkt/templates?channel=sms')).rows[0];
    ok(await S.call('POST', '/api/mkt/providers', { kind: 'msg91', name: 'MSG91', config: { sender: 'APITST' }, secret: 'k91' }));
    setMktHttpForTests(async (url, init) => { calls.push({ url, init }); return { status: 200, text: '{"message":"3763646c3058373530393831","type":"success"}' }; });
    ok(await S.call('POST', '/api/mkt/test-send', { template_id: sms.id, to: '9825011111' }));
    const c = calls.at(-1); assert.equal(c.url, 'https://api.msg91.com/api/v2/sendsms'); assert.equal(JSON.parse(c.init.body).DLT_TE_ID, '1207160000000098765'); assert.deepEqual(JSON.parse(c.init.body).sms[0].to, ['9825011111']);
  } finally { restore(); }
  // delivery report and a STOP reply from Meta
  const hook = (await S.db.query(`select hook_token from mkt_provider where id = $1`, [p.id])).rows[0].hook_token;
  assert.equal((await S.app.inject({ method: 'GET', url: `/api/mkt-pub/hook/${hook}?hub.mode=subscribe&hub.verify_token=${hook}&hub.challenge=42` })).body, '42');
  const contact = ok(await S.call('GET', '/api/mkt/contacts?q=ravi')).rows[0]; assert.equal(contact.consent_whatsapp, 'yes');
  const h1 = await pub('POST', `/api/mkt-pub/hook/${hook}`, { entry: [{ changes: [{ value: { statuses: [{ id: 'wamid.T1', status: 'read' }, { id: 'wamid.T1', status: 'delivered' }], messages: [{ from: '919825011111', text: { body: 'Stop' } }] } }] }] });
  assert.deepEqual([h1.body.updated, h1.body.stopped], [1, 1]);
  assert.equal((await S.db.query(`select status from mkt_message where provider_ref = 'wamid.T1'`)).rows[0].status, 'read');   // not stepped back
  const after1 = ok(await S.call('GET', `/api/mkt/contacts/${contact.id}`)); assert.equal(after1.consent_whatsapp, 'no'); assert.equal(after1.consent[0].source, 'stop reply');
  assert.equal((await pub('POST', '/api/mkt-pub/hook/' + '0'.repeat(32), {})).status, 404);
  assert.ok(ok(await S.call('GET', '/api/mkt/messages?test=1')).length >= 3);
  // the module switched off: signed-in API refused; public pages refuse too
  await S.db.query(`insert into company_module (company_id, module_key, enabled) values ($1,'marketing',false)`, [S.company]); forget();
  const off = await S.call('GET', '/api/mkt/contacts'); assert.equal(off.status, 403); assert.equal(off.body.module_off, 'marketing');
  assert.equal((await pub('POST', `/api/mkt-pub/hook/${hook}`, {})).status, 403);
  const tok = (await S.db.query(`select unsub_token from mkt_contact where company_id = $1 limit 1`, [S.company])).rows[0].unsub_token;
  assert.equal((await pub('GET', `/api/mkt-pub/unsub/${tok}`)).status, 404);
  await S.db.query(`delete from company_module where company_id = $1 and module_key = 'marketing'`, [S.company]); forget();
  assert.equal((await S.call('GET', '/api/mkt/contacts')).status, 200);
});
