// WhatsApp Business WA-01..10: numbers and webhook, templates and Meta approval, opt-in/opt-out by reply, the shared send
// service (invoice, reminder, payslip, approval, OTP, helpdesk reply, broadcast), the team inbox with the 24-hour window,
// routing to helpdesk and CRM, chat orders to sales orders, payment links to receipts, auto-replies and the self-service
// bot from the books, costs per category with the free allowance, and the dashboard. Everything in test mode or through
// a fake HTTP call: nothing leaves the machine.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';
import { setMktHttpForTests } from '../server/src/mkt/providers.ts';
import { parseOrder, officeOpen, windowOpen, ruleHit, cleanHours } from '../server/src/wa/common.ts';
import { metaBody, parseInbound } from '../server/src/wa/adapters.ts';
import { forget } from '../server/src/lib/console.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const id: Record<string, string> = {};
let hook = '';
/** A customer writes to us (Meta's webhook shape). */
const inbound = async (from: string, text: string, extra: any = {}) => ok(await S.call('POST', hook, { object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: {
  contacts: [{ wa_id: from, profile: { name: extra.name ?? 'Ravi Kumar' } }], messages: [{ from, id: 'wamid.' + randomBytes(6).toString('hex'), type: extra.type ?? 'text', ...(extra.type ? extra.body : { text: { body: text } }) }] } }] }] }));
const lastOut = async (phone: string) => (await S.db.query(`select m.* from wa_message m join wa_conversation k on k.id = m.conversation_id where k.company_id = $1 and k.phone = $2 and m.dir = 'out' order by m.created_at desc limit 1`, [S.company, phone])).rows[0];
const convId = async (phone: string) => (await S.db.query(`select id from wa_conversation where company_id = $1 and phone = $2`, [S.company, phone])).rows[0]?.id;

before(async () => {
  S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  await S.db.query(`update app_user set phone = '+91 99000 11111' where id = $1`, [S.user]);
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Gupta Traders', group_id: await S.group('sd'), is_bill_wise: true, contact: { mobile: '98765 43210' } })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'HDFC Current', group_id: await S.group('bank') })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'Cement OPC 53', code: 'C53', hsn: '2523', uqc: 'BAG', gst_rate: 28, sale_rate: 380 })).id;
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Ultra Cement Ltd', group_id: await S.group('sc') })).id;
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-09-01', party_id: id.sup, ref_no: 'UC/1', lines: [{ item_id: id.item, qty: 1000, rate: 300 }] }));
  id.inv = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-10-01', party_id: id.cus, lines: [{ item_id: id.item, qty: 100, rate: 380 }] })).id;
});
after(async () => { await S.done(); });

test('wa.rules: window, hours, orders, keywords, Meta body', () => {
  assert.equal(windowOpen(new Date(Date.now() - 23 * 3600e3)), true); assert.equal(windowOpen(new Date(Date.now() - 25 * 3600e3)), false); assert.equal(windowOpen(null), false);
  const h = cleanHours({ mon: ['09:30', '18:30'], sun: null, tue: ['bad', '1'] }); assert.deepEqual(h.tue, null);
  assert.equal(officeOpen(h, [], new Date('2026-12-07T05:00:00Z')), true);    // Monday 10:30 IST
  assert.equal(officeOpen(h, [], new Date('2026-12-07T14:00:00Z')), false);   // Monday 19:30 IST
  assert.equal(officeOpen(h, ['2026-12-07'], new Date('2026-12-07T05:00:00Z')), false);
  assert.deepEqual(parseOrder('ORDER C53 10, b7 x 2'), [{ code: 'C53', qty: 10 }, { code: 'B7', qty: 2 }]);
  assert.deepEqual(parseOrder('order please'), []);
  assert.ok(ruleHit('Balance', 'balance, bal', 'exact')); assert.ok(!ruleHit('my balance please', 'balance', 'exact')); assert.ok(ruleHit('my balance please', 'balance', 'contains'));
  assert.deepEqual(metaBody('Dear {{name}}, ₹{{amount}} due.', { name: 'Ravi' }), { text: 'Dear {{1}}, ₹{{2}} due.', examples: ['Ravi', 'amount'] });
  const p = parseInbound('gupshup_wa', { type: 'message', payload: { source: '919876543210', type: 'text', payload: { text: 'hi' }, sender: { phone: '919876543210', name: 'R' } } });
  assert.equal(p.messages[0].from, '919876543210'); assert.equal(p.messages[0].text, 'hi');
});

test('wa01.setup: numbers on the shared provider table, health, webhook verify, settings, module switch', async () => {
  assert.equal((await S.call('POST', '/api/wa/numbers', { kind: 'smtp', name: 'x' })).status, 400);
  id.num = ok(await S.call('POST', '/api/wa/numbers', { kind: 'test', name: 'Sales WhatsApp', team: 'sales' })).id;
  const n = ok(await S.call('GET', '/api/wa/numbers')).rows[0];
  assert.equal(n.is_default, true); assert.match(n.hook_url, /\/api\/wa-pub\/hook\/[0-9a-f]{32}$/); hook = new URL(n.hook_url).pathname;
  assert.equal((await S.db.query(`select channel from mkt_provider where id = $1`, [id.num])).rows[0].channel, 'whatsapp');   // one table with Marketing
  const sy = ok(await S.call('POST', `/api/wa/numbers/${id.num}/sync`)); assert.equal(sy.ok, true); assert.equal(sy.health.quality, 'green');
  // Meta's subscribe check
  const v = await S.app.inject({ method: 'GET', url: `${hook}?hub.mode=subscribe&hub.verify_token=${n.verify_token}&hub.challenge=12345` }); assert.equal(v.body, '12345');
  const m = ok(await S.call('POST', '/api/wa/numbers', { kind: 'meta', name: 'Meta number', config: { phone_number_id: '1111' } }));
  assert.equal(ok(await S.call('POST', `/api/wa/numbers/${m.id}/sync`)).ok, false);   // token missing: told, nothing sent
  ok(await S.call('DELETE', `/api/wa/numbers/${m.id}`));
  const s = ok(await S.call('GET', '/api/wa/settings')); assert.equal(s.rates.marketing, 0.8631); assert.equal(s.free_service, 1000);
  assert.equal((await S.call('PUT', '/api/wa/settings', { rates: { marketing: 99 } })).status, 400);
  assert.equal((await S.call('PUT', '/api/wa/settings', { pay_kind: 'razorpay' })).status, 400);
  ok(await S.call('PUT', '/api/wa/settings', { hours: { mon: ['00:00', '23:59'], tue: ['00:00', '23:59'], wed: ['00:00', '23:59'], thu: ['00:00', '23:59'], fri: ['00:00', '23:59'], sat: ['00:00', '23:59'], sun: ['00:00', '23:59'] }, assign_mode: 'round_robin', assign_users: [S.user] }));
  // switched off: API refused, webhook refused
  await S.db.query(`insert into company_module (company_id, module_key, enabled) values ($1,'whatsapp',false) on conflict (company_id, module_key) do update set enabled = false`, [S.company]); forget();
  assert.equal((await S.call('GET', '/api/wa/numbers')).status, 403); assert.equal((await S.call('POST', hook, {})).status, 403);
  await S.db.query(`update company_module set enabled = true where company_id = $1 and module_key = 'whatsapp'`, [S.company]); forget();
});

test('wa02.templates: starter set linked to purposes, Meta submit and sync, edits go back to draft, Meta rules checked', async () => {
  assert.equal(ok(await S.call('POST', '/api/wa/templates/starter')).made, 10);
  assert.equal(ok(await S.call('POST', '/api/wa/templates/starter')).made, 0);
  const all = ok(await S.call('GET', '/api/wa/templates')).rows; const inv = all.find((t: any) => t.wa_name === 'numera_invoice');
  assert.deepEqual(inv.purposes, ['invoice']); assert.equal(inv.wa_status, 'draft'); assert.equal(inv.wa_category, 'utility');
  assert.equal((await S.call('POST', '/api/wa/templates', { name: 'x', wa_name: 'x', body: 'Hi {{unknown_field}} there' })).status, 400);
  assert.equal((await S.call('POST', '/api/wa/templates', { name: 'x', wa_name: 'x', body: 'Pay here {{link}}' })).status, 400);   // ends with a field
  assert.equal((await S.call('POST', '/api/wa/templates', { name: 'x', wa_name: 'Bad Name', body: 'Hello' })).status, 400);
  for (const t of all) { ok(await S.call('POST', `/api/wa/templates/${t.id}/submit`)); assert.equal(ok(await S.call('POST', `/api/wa/templates/${t.id}/sync`)).status, 'approved'); }
  const e = ok(await S.call('PUT', `/api/wa/templates/${inv.id}`, { ...inv, body: inv.body + ' Regards.' })); assert.equal(e.back_to_draft, true);
  ok(await S.call('POST', `/api/wa/templates/${inv.id}/submit`)); ok(await S.call('POST', `/api/wa/templates/${inv.id}/sync`));
  // a marketing template cannot serve a business message
  id.offer = ok(await S.call('POST', '/api/wa/templates', { name: 'Diwali offer', wa_name: 'diwali_offer', wa_category: 'marketing', body: 'Hi {{name}}, 10% off on cement this week.', buttons: [{ type: 'url', text: 'See prices', url: 'https://shop.example.in' }] })).id;
  assert.equal((await S.call('PUT', '/api/wa/purposes', [{ purpose: 'invoice', template_id: id.offer }])).status, 400);
  ok(await S.call('POST', `/api/wa/templates/${id.offer}/submit`)); ok(await S.call('POST', `/api/wa/templates/${id.offer}/sync`));
  // Meta direct: the body sent to Meta uses numbered fields with samples
  const calls: any[] = []; const undo = setMktHttpForTests(async (url, init) => { calls.push({ url, body: init.body }); return { status: 200, text: JSON.stringify({ id: '9988', status: 'PENDING' }) }; });
  try {
    const mp = ok(await S.call('POST', '/api/wa/numbers', { kind: 'meta', name: 'Meta live', config: { phone_number_id: '1111', waba_id: '2222' }, secret: 'EAAtoken' })).id;
    const t2 = ok(await S.call('POST', '/api/wa/templates', { name: 'Due notice', wa_name: 'due_notice', body: 'Dear {{name}}, ₹{{amount}} is due. Thank you.', wa_footer: 'Gupta Cement' })).id;
    const r = ok(await S.call('POST', `/api/wa/templates/${t2}/submit`, { provider_id: mp })); assert.equal(r.status, 'submitted');
    const sent = JSON.parse(calls[0].body); assert.match(calls[0].url, /graph\.facebook\.com\/v\d+\.\d\/2222\/message_templates$/);
    assert.equal(sent.category, 'UTILITY'); assert.equal(sent.components.find((x: any) => x.type === 'BODY').text, 'Dear {{1}}, ₹{{2}} is due. Thank you.');
    ok(await S.call('DELETE', `/api/wa/numbers/${mp}`));
  } finally { undo(); }
  // template status from Meta's webhook
  await S.call('POST', hook, { entry: [{ changes: [{ field: 'message_template_status_update', value: { event: 'REJECTED', message_template_name: 'due_notice', reason: 'INVALID_FORMAT' } }] }] });
  assert.equal((await S.db.query(`select wa_status, wa_reject_reason from mkt_template where wa_name = 'due_notice' and company_id = $1`, [S.company])).rows[0].wa_reject_reason, 'INVALID_FORMAT');
});

test('wa03.consent: STOP and START by reply, offers need a yes, proof needed for staff opt-in, opt-in link', async () => {
  await inbound('919812300001', 'hello');   // a new number: welcome message, contact made from the reply
  const k = (await S.db.query(`select * from mkt_contact where company_id = $1 and phone = '919812300001'`, [S.company])).rows[0]; assert.equal(k.source, 'reply'); assert.equal(k.consent_whatsapp, 'unknown');
  const offer = ok(await S.call('POST', '/api/wa/send', { to: '+919812300001', template_id: id.offer })); assert.equal(offer.status, 'skipped'); assert.match(offer.error, /opt-in/);
  await inbound('919812300001', 'START');
  assert.equal((await S.db.query(`select consent_whatsapp from mkt_contact where id = $1`, [k.id])).rows[0].consent_whatsapp, 'yes');
  assert.match((await lastOut('919812300001')).body, /Reply STOP/);
  assert.equal(ok(await S.call('POST', '/api/wa/send', { to: '+919812300001', template_id: id.offer })).status, 'sent');
  await inbound('919812300001', 'STOP');
  assert.equal((await S.db.query(`select consent_whatsapp from mkt_contact where id = $1`, [k.id])).rows[0].consent_whatsapp, 'no');
  assert.ok((await S.db.query(`select 1 from mkt_suppression where company_id = $1 and value = '919812300001' and channel = 'whatsapp'`, [S.company])).rows[0]);
  // opted out: even a business message is held
  assert.equal(ok(await S.call('POST', '/api/wa/send', { to: '+919812300001', purpose: 'order', text: 'x', template_id: null })).status, 'skipped');
  assert.equal((await S.call('POST', '/api/wa/contacts', { name: 'Meena', phone: '9812300002', consent: 'yes' })).status, 400);   // proof needed
  const c2 = ok(await S.call('POST', '/api/wa/contacts', { name: 'Meena', phone: '9812300002', consent: 'yes', proof: 'Signed form at counter' }));
  assert.equal(ok(await S.call('GET', '/api/wa/contacts?consent=yes')).rows.some((r: any) => r.id === c2.id), true);
  assert.ok(ok(await S.call('GET', '/api/wa/consent-log')).length >= 3);
  assert.match(ok(await S.call('GET', '/api/wa/optin-link')).link, /^https:\/\/wa\.me\/\d+\?text=START$/);
});

test('wa04.send: invoice with customer link, reminder logged in RM01, payslip, OTP, broadcast, closed window needs a template', async () => {
  const r = ok(await S.call('POST', `/api/wa/send/invoice/${id.inv}`, {}));
  assert.equal(r.status, 'sent'); assert.equal(r.category, 'utility'); assert.equal(r.cost, 0.115);
  const m = await lastOut('919876543210'); assert.equal(m.purpose, 'invoice'); assert.match(m.body, /Dear Gupta Traders, your invoice .* for ₹[\d,.]+ is ready\. View or download it here: http.*#\/portal\//);
  assert.equal((await S.db.query(`select ledger_id from wa_conversation where id = $1`, [m.conversation_id])).rows[0].ledger_id, id.cus);   // found by the mobile in the ledger
  const rem = ok(await S.call('POST', `/api/wa/send/reminder/${id.cus}`, {})); assert.equal(rem.status, 'sent'); assert.ok(rem.overdue > 0);
  assert.equal((await S.db.query(`select channel from party_reminder where ledger_id = $1 order by created_at desc limit 1`, [id.cus])).rows[0].channel, 'whatsapp');
  // no template for a purpose and the window closed: refused with the fix
  await S.db.query(`update wa_purpose set template_id = null where company_id = $1 and purpose = 'receipt'`, [S.company]);
  const rcpt = ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-11-02', lines: [{ ledger_id: id.bank, dr: 10000 }, { ledger_id: id.cus, cr: 10000, bills: [{ ref_type: 'on_account', bill_name: 'On account', amount: 10000 }] }] }));
  const bad = await S.call('POST', `/api/wa/send/receipt/${rcpt.id}`, {}); assert.equal(bad.status, 400); assert.match(bad.body.error, /WAS1/);
  ok(await S.call('POST', '/api/wa/templates/starter'));
  assert.equal(ok(await S.call('POST', `/api/wa/send/receipt/${rcpt.id}`, {})).status, 'sent');
  assert.match((await lastOut('919876543210')).body, /received ₹10,000\.00/);
  // OTP: sent with an authentication template, checked once, wrong codes counted
  const o = ok(await S.call('POST', '/api/wa/otp/send', { phone: '9811100000', purpose: 'portal' })); assert.equal(o.sent, true); assert.match(o.test_code, /^\d{6}$/);
  assert.equal((await S.call('POST', '/api/wa/otp/verify', { phone: '9811100000', purpose: 'portal', code: '000000' === o.test_code ? '111111' : '000000' })).status, 400);
  ok(await S.call('POST', '/api/wa/otp/verify', { phone: '9811100000', purpose: 'portal', code: o.test_code }));
  assert.equal((await S.call('POST', '/api/wa/otp/verify', { phone: '9811100000', purpose: 'portal', code: o.test_code })).status, 400);   // used
  assert.equal((await lastOut('919811100000')).category, 'authentication');
  // payslip to an employee
  const emp = (await S.db.query(`insert into employee (company_id, code, name, phone, doj) values ($1,'E01','Sunil Yadav','9811122222','2026-04-01') returning id`, [S.company])).rows[0].id;
  const run = (await S.db.query(`insert into payroll_run (company_id, month, status) values ($1,'2026-11','posted') returning id`, [S.company])).rows[0].id;
  const slip = (await S.db.query(`insert into payslip (run_id, company_id, employee_id, month_days, paid_days, gross, deductions, net) values ($1,$2,$3,30,30,25000,1800,23200) returning id`, [run, S.company, emp])).rows[0].id;
  assert.equal(ok(await S.call('POST', `/api/wa/send/payslip/${slip}`, {})).status, 'sent');
  assert.match((await lastOut('919811122222')).body, /November 2026 is ₹23,200\.00/);
  // broadcast: only opted-in people, asks to confirm the count first
  const b1 = ok(await S.call('POST', '/api/wa/broadcast', { template_id: id.offer, list_id: 'all' })); assert.equal(b1.confirm_needed, 1);
  assert.equal(ok(await S.call('POST', '/api/wa/broadcast', { template_id: id.offer, list_id: 'all', confirm: 1 })).sent, 1);
});

test('wa05.inbox: window, reply, template outside window, notes, assign, labels, resolve', async () => {
  await inbound('919876543210', 'Do you have cement in stock?', { name: 'Ramesh Gupta' });
  const list = ok(await S.call('GET', '/api/wa/conversations?status=open'));
  const row = list.rows.find((r: any) => r.phone === '919876543210'); assert.ok(row.window); assert.equal(row.customer, 'Gupta Traders'); assert.ok(row.unread >= 1);
  assert.equal(row.assigned_to, S.user);   // round robin of one
  const d = ok(await S.call('GET', `/api/wa/conversations/${row.id}`)); assert.equal(d.customer.name, 'Gupta Traders'); assert.ok(d.customer.invoices.length); assert.ok(d.window_hours > 23);
  assert.equal(ok(await S.call('GET', `/api/wa/conversations/${row.id}`)).unread, 0);
  const rp = ok(await S.call('POST', `/api/wa/conversations/${row.id}/reply`, { text: 'Yes, 500 bags ready.' })); assert.equal(rp.category, 'service'); assert.equal(rp.cost, 0);   // inside the free allowance
  assert.equal((await lastOut('919876543210')).free, true);
  ok(await S.call('POST', `/api/wa/conversations/${row.id}/note`, { text: 'Called him too' }));
  ok(await S.call('PUT', `/api/wa/conversations/${row.id}`, { labels: ['Dealer', 'urgent'], status: 'resolved' }));
  assert.deepEqual(ok(await S.call('GET', '/api/wa/conversations?label=dealer')).rows.map((r: any) => r.id), [row.id]);
  // window closed: free text refused, template allowed
  await S.db.query(`update wa_conversation set last_in_at = now() - interval '2 days' where id = $1`, [row.id]);
  assert.equal((await S.call('POST', `/api/wa/conversations/${row.id}/reply`, { text: 'Hello?' })).status, 400);
  const inv = (await S.db.query(`select id from mkt_template where company_id = $1 and wa_name = 'numera_order'`, [S.company])).rows[0].id;
  assert.equal(ok(await S.call('POST', `/api/wa/conversations/${row.id}/reply`, { template_id: inv, values: { number: 'SO/1', amount: '100' } })).status, 'sent');
  // start a chat with a new number: template only
  assert.equal((await S.call('POST', '/api/wa/conversations', { phone: '9822200000', name: 'New Dealer' })).status, 400);
  assert.equal(ok(await S.call('POST', '/api/wa/conversations', { phone: '9822200000', name: 'New Dealer', template_id: inv, values: { number: 'X', amount: '1' } })).status, 'sent');
  // delivery and read reports, never stepping back
  const out = await lastOut('919822200000');
  for (const st of ['delivered', 'read', 'delivered']) await S.call('POST', hook, { entry: [{ changes: [{ field: 'messages', value: { statuses: [{ id: out.provider_ref, status: st }] } }] }] });
  const after = (await S.db.query(`select status, read_at from wa_message where id = $1`, [out.id])).rows[0]; assert.equal(after.status, 'read'); assert.ok(after.read_at);
  // same inbound message twice: one row
  const dup = { entry: [{ changes: [{ field: 'messages', value: { messages: [{ from: '919822200000', id: 'wamid.SAME', type: 'text', text: { body: 'ok' } }] } }] }] };
  await S.call('POST', hook, dup); await S.call('POST', hook, dup);
  assert.equal((await S.db.query(`select count(*)::int n from wa_message where provider_ref = 'wamid.SAME'`)).rows[0].n, 1);
});

test('wa06.routing: complaint words open a helpdesk ticket, agent reply goes back on WhatsApp, lead for unknown number', async () => {
  await inbound('919833300000', 'My machine is not working since yesterday', { name: 'Anil' });
  const conv = (await S.db.query(`select * from wa_conversation where company_id = $1 and phone = '919833300000'`, [S.company])).rows[0]; assert.ok(conv.ticket_id);
  const t = (await S.db.query(`select * from hd_ticket where id = $1`, [conv.ticket_id])).rows[0]; assert.equal(t.channel, 'whatsapp'); assert.equal(t.contact_phone, '9833300000');
  await inbound('919833300000', 'Please send someone today');   // joins the open ticket
  assert.ok((await S.db.query(`select count(*)::int n from hd_message where ticket_id = $1`, [t.id])).rows[0].n >= 1);
  const rep = ok(await S.call('POST', `/api/hd/tickets/${t.id}/reply`, { body: 'Our engineer will visit at 3 pm.' })); assert.equal(rep.whatsapp, 'sent');
  assert.equal((await lastOut('919833300000')).body, 'Our engineer will visit at 3 pm.');
  ok(await S.call('PUT', '/api/wa/settings', { route_unknown: 'lead' }));
  await inbound('919844400000', 'Need price for 200 bags', { name: 'Suresh' });
  const c2 = (await S.db.query(`select lead_id from wa_conversation where company_id = $1 and phone = '919844400000'`, [S.company])).rows[0]; assert.ok(c2.lead_id);
  assert.equal((await S.db.query(`select source from lead where id = $1`, [c2.lead_id])).rows[0].source, 'whatsapp');
  assert.equal((await S.call('POST', `/api/wa/conversations/${await convId('919844400000')}/lead`)).status, 409);
});

test('wa07.commerce: catalogue, ORDER message, sales order, UPI payment link, customer reports UTR, receipt posted', async () => {
  ok(await S.call('PUT', '/api/settings/sales.upi_id', { value: 'gupta@hdfcbank' }));
  ok(await S.call('POST', '/api/wa/catalogue', { item_id: id.item, code: 'c53' }));
  assert.equal(ok(await S.call('GET', '/api/wa/catalogue'))[0].rate, 380);
  await inbound('919876543210', 'PRICE'); assert.match((await lastOut('919876543210')).body, /C53: Cement OPC 53, ₹380\.00/);
  await inbound('919876543210', 'ORDER C53 50, ZZ9 1');
  const o = ok(await S.call('GET', '/api/wa/orders?status=new'))[0]; assert.equal(o.total, 19000); assert.equal(o.customer, 'Gupta Traders');
  assert.match((await lastOut('919876543210')).body, /Not found: ZZ9/);
  const cv = ok(await S.call('POST', `/api/wa/orders/${o.id}/convert`, { date: '2026-11-20' })); assert.ok(cv.number); assert.equal(cv.told.status, 'sent');
  assert.equal((await S.db.query(`select kind, ref_no from trade_doc where id = $1`, [cv.sales_order_id])).rows[0].kind, 'sales_order');
  assert.equal((await S.call('POST', `/api/wa/orders/${o.id}/convert`, {})).status, 409);
  const conv = await convId('919876543210');
  const pl = ok(await S.call('POST', '/api/wa/pay-links', { conversation_id: conv, amount: 19000, note: 'Order WO/0001' })); assert.match(pl.url, /#\/pay\/[A-Za-z0-9_-]+$/); assert.equal(pl.sent.status, 'sent');
  const token = pl.url.split('/pay/')[1];
  const pub = await S.app.inject({ method: 'GET', url: `/api/wa-pub/pay/${token}` }); const pj = JSON.parse(pub.body); assert.equal(pj.amount, 19000); assert.match(pj.upi.link, /^upi:\/\/pay\?pa=gupta%40hdfcbank/);
  assert.equal((await S.app.inject({ method: 'POST', url: `/api/wa-pub/pay/${token}/paid`, payload: { utr: 'x' } })).statusCode, 400);
  assert.equal((await S.app.inject({ method: 'POST', url: `/api/wa-pub/pay/${token}/paid`, payload: { utr: '412345678901' } })).statusCode, 200);
  const post = ok(await S.call('POST', `/api/wa/pay-links/${pl.id}/post`, { bank_ledger_id: id.bank, date: '2026-11-21' })); assert.ok(post.number);
  assert.equal((await S.db.query(`select status, receipt_id from wa_pay_link where id = $1`, [pl.id])).rows[0].status, 'paid');
  assert.match((await lastOut('919876543210')).body, /received ₹19,000\.00/);
  assert.equal((await S.call('POST', `/api/wa/pay-links/${pl.id}/post`, { bank_ledger_id: id.bank })).status, 409);
});

test('wa09.bot: balance, statement and last invoice from the books, menu, human hand-over, away message, approvals by reply', async () => {
  await inbound('919876543210', 'balance'); assert.match((await lastOut('919876543210')).body, /^Your balance with us is ₹[\d,.]+ due\.$/);
  await inbound('919876543210', 'Statement'); assert.match((await lastOut('919876543210')).body, /Your recent entries:/);
  await inbound('919876543210', 'invoice'); assert.match((await lastOut('919876543210')).body, /Your recent invoices:/);
  await inbound('919876543210', 'menu'); const menu = await lastOut('919876543210'); assert.equal(menu.kind, 'interactive'); assert.equal(menu.media.buttons.length, 3);
  await inbound('919876543210', '', { type: 'interactive', body: { interactive: { type: 'button_reply', button_reply: { id: 'act:human', title: 'Talk to a person' } } } });
  assert.ok((await S.db.query(`select labels from wa_conversation where phone = '919876543210' and company_id = $1`, [S.company])).rows[0].labels.includes('needs reply'));
  await inbound('919855500000', 'balance'); assert.match((await lastOut('919855500000')).body, /could not find an account/);
  const rule = ok(await S.call('POST', '/api/wa/rules', { name: 'Timings', keywords: 'timing, time', match: 'contains', action: 'reply', reply: 'We are open 9:30 to 6:30.' }));
  await inbound('919855500000', 'what is your timing?'); assert.equal((await lastOut('919855500000')).body, 'We are open 9:30 to 6:30.');
  assert.equal((await S.db.query(`select hits from wa_auto_rule where id = $1`, [rule.id])).rows[0].hits, 1);
  // away message outside office hours, once
  ok(await S.call('PUT', '/api/wa/settings', { hours: { mon: null, tue: null, wed: null, thu: null, fri: null, sat: null, sun: null } }));
  await inbound('919855500000', 'are you there'); await inbound('919855500000', 'hello??');
  assert.equal((await S.db.query(`select count(*)::int n from wa_message m join wa_conversation k on k.id = m.conversation_id where k.phone = '919855500000' and m.purpose = 'away'`)).rows[0].n, 1);
  // approvals: an approver answers from their own mobile
  ok(await S.call('POST', '/api/approval-rules', { doc_type: 'payment', min_amount: 10000, approver_role: 'owner' }));
  const u2 = (await S.db.query(`insert into app_user (tenant_id, email, name, phone) select tenant_id, $1, 'Second Owner', '9877700000' from company where id = $2 returning id`, [`own${Date.now()}@numera.test`, S.company])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code='owner'))`, [u2, S.company]);
  const sup = id.sup;
  const big = ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-11-05', lines: [{ ledger_id: sup, dr: 25000 }, { ledger_id: id.bank, cr: 25000 }] })); assert.equal(big.approval, 'pending');
  const q = (await S.db.query(`select id from approval_request where doc_id = $1`, [big.id])).rows[0].id;
  const ask = ok(await S.call('POST', `/api/wa/send/approval/${q}`)); assert.equal(ask.sent.length, 1); assert.equal(ask.sent[0].to, 'Second Owner');
  await inbound('919877700000', `REJECT ${ask.code}`); assert.match((await lastOut('919877700000')).body, /give the reason/i);
  await inbound('919877700000', `APPROVE ${ask.code}`);
  assert.equal((await S.db.query(`select status from approval_request where id = $1`, [q])).rows[0].status, 'approved');
  assert.match((await lastOut('919877700000')).body, /approved/);
  assert.equal((await S.db.query(`select count(*)::int n from app_session where user_id = $1`, [u2])).rows[0].n, 0);   // the one-time session is gone
  // a stranger cannot approve
  await inbound('919899900000', `APPROVE ${ask.code}`); assert.match((await lastOut('919899900000')).body, /not linked to a user/);
});

test('wa08.costs: cost by category and purpose, free allowance, spend limit holds offers', async () => {
  const c = ok(await S.call('GET', '/api/wa/costs'));
  const util = c.by_category.find((r: any) => r.category === 'utility'); assert.ok(util.n >= 5); assert.ok(Math.abs(util.cost - util.n * 0.115) < 0.001);
  assert.ok(c.by_category.find((r: any) => r.category === 'service').free >= 1);
  assert.ok(c.by_purpose.some((r: any) => r.purpose === 'invoice' && r.label === 'Invoice sent'));
  assert.equal(c.test_mode, true);
  ok(await S.call('PUT', '/api/wa/settings', { monthly_limit: 0.5 }));
  assert.equal(ok(await S.call('GET', '/api/wa/costs')).alert, true);
  await S.db.query(`update mkt_contact set consent_whatsapp = 'yes' where company_id = $1 and phone = '919812300002'`, [S.company]);
  const held = ok(await S.call('POST', '/api/wa/send', { to: '9812300002', template_id: id.offer })); assert.equal(held.status, 'skipped'); assert.match(held.error, /spend limit/);
  assert.equal(ok(await S.call('POST', '/api/wa/send/invoice/' + id.inv, {})).status, 'sent');   // business messages still go
});

test('wa10.dashboard: messages, read rate, orders, 14 days, spend alert, message log', async () => {
  const d = ok(await S.call('GET', '/api/wa/dashboard'));
  assert.ok(d.messages.received >= 10); assert.ok(d.messages.sent >= 10); assert.ok(d.rates.read > 0); assert.equal(d.orders.converted, 1); assert.equal(d.days.length, 14); assert.equal(d.alert, true);
  assert.ok(ok(await S.call('GET', '/api/wa/messages?dir=out')).length >= 10);
});
