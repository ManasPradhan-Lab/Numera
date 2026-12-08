// HDK-04 Help centre, customer portal and e-mail / WhatsApp intake; HDK-05 Knowledge base.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { words, kbScore, quotedNumber, addrOf } from '../server/src/helpdesk/portal.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const P = async (m: string, u: string, p?: any) => { const r = await S.app.inject({ method: m as any, url: u, payload: p }); return { status: r.statusCode, body: JSON.parse(r.body || 'null') }; };

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  id.cust = ok(await S.call('POST', '/api/ledgers', { name: 'Lotus Diagnostics', group_id: await S.group('sd'), contact: { email: 'lab@lotus.in' } })).id;
  ok(await S.call('PUT', '/api/hd/settings', { always_open: true, hours: {}, auto_close_days: 3, prefix: 'HD/' }));
});
after(async () => { await S.done(); });

test('hdk04.rules: words, scores, quoted ticket number, sender address', () => {
  assert.deepEqual(words('How do I reset the Printer? printer!'), ['reset', 'printer']);
  assert.equal(kbScore({ title: 'Reset the printer', body: 'Hold power 10 s', tags: ['hardware'] }, ['printer', 'power', 'hardware']), 3 + 1 + 2);
  assert.equal(kbScore({ title: 'x', body: 'y' }, []), 0);
  assert.equal(quotedNumber('Re: [HD/0007] Printer', 'HD/'), 'HD/0007'); assert.equal(quotedNumber('re: hd/0012 again', 'HD/'), 'HD/0012'); assert.equal(quotedNumber('No number HD/12', 'HD/'), null);
  assert.equal(addrOf('Ravi Kumar <Ravi@Lotus.IN>'), 'ravi@lotus.in'); assert.equal(addrOf(' a@b.in '), 'a@b.in');
});

test('hdk05.flow: categories, articles draft/published, public/internal; search, suggest, help centre views and votes', async () => {
  const cat = ok(await S.call('POST', '/api/hd/kb/categories', { name: 'Billing', sort: 1 })).id;
  assert.equal((await S.call('POST', '/api/hd/kb/articles', { title: 'x', body: 'short' })).status, 400);
  id.pub = ok(await S.call('POST', '/api/hd/kb/articles', { title: 'How to download your GST invoice', body: 'Open the customer portal, choose the invoice and press Download. The PDF carries the IRN and QR code.', category_id: cat, status: 'published', tags: 'gst, invoice' })).id;
  id.int = ok(await S.call('POST', '/api/hd/kb/articles', { title: 'Reissue an invoice with corrected GSTIN', body: 'Cancel within 24 hours on the IRP, then issue a fresh invoice. After that, issue a credit note.', category_id: cat, status: 'published', visibility: 'internal' })).id;
  id.draft = ok(await S.call('POST', '/api/hd/kb/articles', { title: 'Printer setup draft', body: 'Not ready yet for customers.' })).id;
  assert.equal((await S.call('POST', '/api/hd/kb/articles', { title: 'how to download your gst invoice', body: 'duplicate title here' })).status, 409);
  const found = ok(await S.call('GET', '/api/hd/kb/articles?q=gstin invoice')); assert.equal(found[0].id, id.int); assert.equal(found.length, 2);
  // suggestions for a ticket include internal articles; the help centre never shows internal or draft ones
  const t = ok(await S.call('POST', '/api/hd/tickets', { subject: 'Wrong GSTIN on invoice', description: 'Please reissue the invoice', customer_id: id.cust }));
  const sug = ok(await S.call('GET', `/api/hd/kb/suggest?ticket=${t.id}`)); assert.equal(sug[0].id, id.int); assert.ok(sug.some((a: any) => a.id === id.pub));
  const key = ok(await S.call('POST', '/api/hd/portal/help-link')).public_key; id.key = key;
  const home = ok(await P('GET', `/api/hd-portal/p/${key}`)); assert.deepEqual(home.categories, [{ name: 'Billing', n: 1 }]);
  const list = ok(await P('GET', `/api/hd-portal/p/${key}/kb`)); assert.deepEqual(list.map((a: any) => a.id), [id.pub]); assert.equal(list[0].body, undefined);
  assert.equal(ok(await P('GET', `/api/hd-portal/p/${key}/kb?q=printer`)).length, 0);
  assert.equal((await P('GET', `/api/hd-portal/p/${key}/kb/${id.int}`)).status, 404);
  const art = ok(await P('GET', `/api/hd-portal/p/${key}/kb/${id.pub}`)); assert.match(art.body, /IRN/);
  ok(await P('POST', `/api/hd-portal/p/${key}/kb/${id.pub}/vote`, { helpful: true })); ok(await P('POST', `/api/hd-portal/p/${key}/kb/${id.pub}/vote`, { helpful: false }));
  const a = ok(await S.call('GET', '/api/hd/kb/articles')).find((x: any) => x.id === id.pub); assert.deepEqual([a.views, a.helpful, a.not_helpful], [1, 1, 1]);
  // unpublish hides it; bad key; closed help centre
  ok(await S.call('PUT', `/api/hd/kb/articles/${id.pub}`, { title: a.title, body: a.body, category_id: cat, status: 'draft' }));
  assert.equal(ok(await P('GET', `/api/hd-portal/p/${key}/kb`)).length, 0);
  ok(await S.call('PUT', `/api/hd/kb/articles/${id.pub}`, { title: a.title, body: a.body, category_id: cat, status: 'published' }));
  assert.equal((await P('GET', '/api/hd-portal/p/not-a-real-key-but-long-enough-xx')).status, 404);
  ok(await S.call('PUT', '/api/hd/portal', { portal_on: false })); assert.equal((await P('GET', `/api/hd-portal/p/${key}`)).status, 404);
  ok(await S.call('PUT', '/api/hd/portal', { portal_on: true }));
  ok(await S.call('DELETE', `/api/hd/kb/articles/${id.draft}`));
});

test('hdk04.flow: web form ticket gives a private link; contact sees replies not notes, answers, marks solved; staff links and revoke', async () => {
  const key = id.key;
  assert.equal((await P('POST', `/api/hd-portal/p/${key}/tickets`, { name: 'Ravi', subject: 'x' })).status, 400);               // no way to reply
  assert.equal((await P('POST', `/api/hd-portal/p/${key}/tickets`, { name: 'Ravi', email: 'lab@lotus.in', subject: 'x', website: 'spam' })).status, 400);
  const w = ok(await P('POST', `/api/hd-portal/p/${key}/tickets`, { name: 'Ravi', email: 'LAB@lotus.in', subject: 'Report PDF not opening', description: 'Since the update' }));
  assert.match(w.number, /^HD\//); assert.match(w.link, /^#\/help-me\//);
  const st = ok(await S.call('GET', '/api/hd/tickets?q=report pdf'))[0]; assert.equal(st.customer_id, id.cust); assert.equal(st.channel, 'web');   // found by the ledger e-mail
  ok(await S.call('POST', `/api/hd/tickets/${st.id}/note`, { body: 'SECRET internal' }));
  ok(await S.call('POST', `/api/hd/tickets/${st.id}/reply`, { body: 'Please update Adobe Reader.' }));
  let me = ok(await P('GET', `/api/hd-portal/me/${w.token}`)); assert.equal(me.name, 'Ravi'); assert.ok(me.tickets.length >= 2);   // customer-wide: also the GSTIN ticket
  const mine = me.tickets.find((x: any) => x.number === w.number); assert.equal(mine.state, 'Waiting for your reply');
  let d = ok(await P('GET', `/api/hd-portal/me/${w.token}/tickets/${st.id}`)); assert.deepEqual(d.messages.map((m: any) => m.kind), ['customer', 'reply']); assert.ok(!JSON.stringify(d).includes('SECRET'));
  ok(await P('POST', `/api/hd-portal/me/${w.token}/tickets/${st.id}/reply`, { body: 'Updated, still blank' }));
  assert.equal(ok(await S.call('GET', `/api/hd/tickets/${st.id}`)).status, 'open');
  ok(await P('POST', `/api/hd-portal/me/${w.token}/tickets/${st.id}/solved`)); assert.equal(ok(await S.call('GET', `/api/hd/tickets/${st.id}`)).status, 'resolved');
  assert.equal((await P('POST', `/api/hd-portal/me/${w.token}/tickets/${st.id}/solved`)).status, 409);
  const n = ok(await P('POST', `/api/hd-portal/me/${w.token}/tickets`, { subject: 'Need training for new staff' })); assert.equal(ok(await S.call('GET', `/api/hd/tickets/${n.id}`)).channel, 'portal');
  // a link without a customer sees only its own e-mail's tickets; another contact's ticket is not reachable
  const other = ok(await S.call('POST', '/api/hd/contact-links', { name: 'Walk-in', phone: '9000000001' }));
  assert.equal(ok(await P('GET', `/api/hd-portal/me/${other.token}`)).tickets.length, 0);
  assert.equal((await P('GET', `/api/hd-portal/me/${other.token}/tickets/${st.id}`)).status, 404);
  assert.equal((await S.call('POST', '/api/hd/contact-links', { name: 'Nobody' })).status, 400);
  const fromTicket = ok(await S.call('POST', '/api/hd/contact-links', { ticket_id: st.id })); assert.ok(ok(await P('GET', `/api/hd-portal/me/${fromTicket.token}`)).tickets.length >= 2);
  ok(await S.call('POST', `/api/hd/contact-links/${other.id}/revoke`)); assert.equal((await P('GET', `/api/hd-portal/me/${other.token}`)).status, 404);
  assert.equal(ok(await S.call('GET', '/api/hd/portal')).links.filter((l: any) => l.revoked).length, 1);
});

test('hdk04.intake: e-mail with the number joins the ticket only from its contact; WhatsApp threads by mobile; unknown key refused', async () => {
  assert.equal((await P('POST', '/api/hd-portal/inbound/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', { from: 'x@y.in', text: 'hi' })).status, 404);
  const k = ok(await S.call('POST', '/api/hd/portal/intake-key')).key;
  const e1 = ok(await P('POST', `/api/hd-portal/inbound/${k}`, { from: 'Sita <sita@lotus.in>', subject: 'Analyser error E42', text: 'Error E42 on the analyser' }));
  assert.equal(e1.outcome, 'new');
  const t = ok(await S.call('GET', `/api/hd/tickets?q=${encodeURIComponent('E42')}`))[0]; assert.equal(t.channel, 'email'); assert.equal(t.contact_email, 'sita@lotus.in');
  const e2 = ok(await P('POST', `/api/hd-portal/inbound/${k}`, { from: 'sita@lotus.in', subject: `Re: [${t.number}] Analyser error E42`, text: 'Photo attached' }));
  assert.deepEqual(e2, { outcome: 'reply', ticket: t.number });
  // someone else quoting the number gets a new ticket, not a reply on Sita's
  assert.equal(ok(await P('POST', `/api/hd-portal/inbound/${k}`, { from: 'eve@evil.in', subject: `Re: [${t.number}]`, text: 'let me in' })).outcome, 'new');
  const w1 = ok(await P('POST', `/api/hd-portal/inbound/${k}`, { channel: 'whatsapp', from: '+91 98111 22233', name: 'Mohan', text: 'Machine not starting' })); assert.equal(w1.outcome, 'new');
  const w2 = ok(await P('POST', `/api/hd-portal/inbound/${k}`, { channel: 'whatsapp', from: '919811122233', text: 'Any update?' })); assert.equal(w2.outcome, 'reply'); assert.equal(w2.ticket, w1.ticket);
  assert.equal((await P('POST', `/api/hd-portal/inbound/${k}`, { channel: 'whatsapp', from: '12', text: 'x' })).status, 400);
  const pv = ok(await S.call('GET', '/api/hd/portal')); assert.deepEqual(pv.inbound.slice(0, 5).map((i: any) => i.outcome), ['ignored', 'reply', 'new', 'new', 'reply']);
  assert.equal(pv.intake_set, true);
});

test('hdk04.mail: replies e-mailed when switched on; with no mail server the failure is logged on the ticket', async () => {
  ok(await S.call('PUT', '/api/hd/portal', { portal_on: true, email_replies: true }));
  const t = ok(await S.call('POST', '/api/hd/tickets', { subject: 'Mail test', contact_email: 'buyer@lotus.in' }));
  const r = ok(await S.call('POST', `/api/hd/tickets/${t.id}/reply`, { body: 'Hello' })); assert.equal(r.mailed, 'failed');
  const d = ok(await S.call('GET', `/api/hd/tickets/${t.id}`)); assert.ok(d.messages.some((m: any) => /could not be e-mailed to buyer@lotus.in/.test(m.body)));
  const o = (await S.db.query(`select * from hd_outbound where ticket_id = $1`, [t.id])).rows[0]; assert.equal(o.status, 'failed'); assert.equal(o.subject, `[${t.number}] Mail test`);
  ok(await S.call('PUT', '/api/hd/portal', { portal_on: true, email_replies: false }));
  assert.equal(ok(await S.call('POST', `/api/hd/tickets/${t.id}/reply`, { body: 'Again' })).mailed, null);
});
