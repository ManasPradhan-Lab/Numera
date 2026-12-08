// CPT-01..08 Full customer portal: sign-ins, account, online payment through the test gateway, quotations and orders,
// Form 16A, balance confirmations, documents, disputes (and reminders), one place for tickets/subscriptions, module switch.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { signedIn } from './session.ts';
import { todayIst } from '../server/src/routes/common.ts';
import { reminderList } from '../server/src/routes/reminders.ts';
import { bucketOf } from '../server/src/cportal/account.ts';
import { parseRazorpayEvent, testSecret, razorpayGateway } from '../server/src/cportal/gateway.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const T = todayIst();
const ago = (n: number) => new Date(Date.parse(T) - n * 864e5).toISOString().slice(0, 10);
const PDF = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF').toString('base64');

/** A customer's browser: keeps the portal cookie. */
const browser = () => { let cookie = '';
  const call = async (method: string, url: string, payload?: any, headers: Record<string, string> = {}) => {
    const r = await S.app.inject({ method: method as any, url, payload, headers: { cookie, ...headers } });
    const sc = r.headers['set-cookie']; for (const x of ([] as string[]).concat((sc as any) ?? [])) { const m = /nm_csid=([^;]*)/.exec(x); if (m) cookie = m[1] ? 'nm_csid=' + m[1] : ''; }
    let body: any; try { body = r.body ? JSON.parse(r.body) : null; } catch { body = r.body; } return { status: r.statusCode, body, headers: r.headers }; };
  return { call, get cookie() { return cookie; } };
};
const pending = async (ledger: string, bill: string) => (await S.db.query(`select coalesce(sum((case when vl.dr > 0 then 1 else -1 end) * b.amount), 0)::float p from bill_ref b join voucher_line vl on vl.id = b.voucher_line_id join voucher v on v.id = vl.voucher_id
  where vl.ledger_id = $1 and b.bill_name = $2 and v.status = 'posted'`, [ledger, bill])).rows[0].p;

let A: ReturnType<typeof browser>;
before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  id.c1 = ok(await S.call('POST', '/api/ledgers', { name: 'Kulkarni Hardware', group_id: await S.group('sd'), state_code: '27', is_bill_wise: true, credit_days: 30, contact: { email: 'accounts@kulkarni.test' } })).id;
  id.c2 = ok(await S.call('POST', '/api/ledgers', { name: 'Other Customer', group_id: await S.group('sd'), state_code: '27', is_bill_wise: true })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'Steel Hinge', hsn: '83021010', uqc: 'NOS', gst_rate: 18 })).id;
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Hinge Maker', group_id: await S.group('sc'), state_code: '27', is_bill_wise: true })).id;
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: ago(90), party_id: id.sup, ref_no: 'HM-1', lines: [{ item_id: id.item, qty: 500, rate: 60 }] }));
  const inv = async (date: string, qty: number, party = id.c1) => ok(await S.call('POST', '/api/invoices', { kind: 'sales', date, party_id: party, lines: [{ item_id: id.item, qty, rate: 100 }] }));
  const i1 = await inv(ago(75), 100); id.i1 = i1.id; id.n1 = i1.number;   // 11,800, overdue 45 days
  const i2 = await inv(ago(5), 50); id.i2 = i2.id; id.n2 = i2.number;     // 5,900, not yet due
  const i3 = await inv(ago(10), 10, id.c2); id.i3 = i3.id;
  A = browser();
});
after(async () => { await S.done(); });

test('cpt01.signin: invite, set password, sign in, wrong tries lock, colleagues, disable ends the session', async () => {
  const pub = browser();
  assert.equal((await pub.call('GET', '/api/cp/me')).status, 401);
  assert.match((await S.call('POST', '/api/cportal/logins', { ledger_id: id.c2 + 'x', name: 'X' })).body.error, /customer/);
  const inv = ok(await S.call('POST', '/api/cportal/logins', { ledger_id: id.c1, name: 'Anil Kulkarni' }));   // e-mail from the ledger's contact
  assert.match(inv.invite_path, /^#\/customer-invite\//);
  assert.equal((await S.call('POST', '/api/cportal/logins', { ledger_id: id.c1, name: 'Again', email: 'accounts@kulkarni.test' })).status, 409);
  const who = ok(await pub.call('GET', `/api/cp/invite/${inv.invite_token}`)); assert.equal(who.customer, 'Kulkarni Hardware'); assert.equal(who.email, 'accounts@kulkarni.test');
  assert.equal((await pub.call('POST', `/api/cp/invite/${inv.invite_token}`, { password: 'short' })).status, 400);
  ok(await pub.call('POST', `/api/cp/invite/${inv.invite_token}`, { password: 'Kulkarni2026pass' }));
  assert.equal((await pub.call('GET', `/api/cp/invite/${inv.invite_token}`)).status, 404);   // used once
  assert.equal((await A.call('POST', '/api/cp/login', { email: 'accounts@kulkarni.test', password: 'wrong-password' })).status, 401);
  ok(await A.call('POST', '/api/cp/login', { email: 'ACCOUNTS@kulkarni.test', password: 'Kulkarni2026pass' }));
  const me = ok(await A.call('GET', '/api/cp/me')); assert.equal(me.customer, 'Kulkarni Hardware'); assert.equal(me.is_admin, true); assert.equal(me.show.pay, true);
  // the session's own link is not in the staff list of links
  assert.equal(ok(await S.call('GET', '/api/portal/links')).length, 0);
  // colleague added by the customer admin; five wrong tries lock that sign-in
  const col = ok(await A.call('POST', '/api/cp/users', { name: 'Priya', email: 'priya@kulkarni.test' }));
  ok(await pub.call('POST', `/api/cp/invite/${col.invite_token}`, { password: 'PriyaPass2026x' }));
  const P = browser(); for (let k = 0; k < 5; k++) assert.equal((await P.call('POST', '/api/cp/login', { email: 'priya@kulkarni.test', password: 'nope-nope-nope' })).status, 401);
  assert.equal((await P.call('POST', '/api/cp/login', { email: 'priya@kulkarni.test', password: 'PriyaPass2026x' })).status, 423);
  const list = ok(await S.call('GET', '/api/cportal/logins')); assert.equal(list.length, 2); const pl = list.find((x: any) => x.email === 'priya@kulkarni.test');
  ok(await S.call('POST', `/api/cportal/logins/${pl.id}/disable`, {})); ok(await S.call('POST', `/api/cportal/logins/${pl.id}/enable`, {}));   // enable clears the lock
  ok(await P.call('POST', '/api/cp/login', { email: 'priya@kulkarni.test', password: 'PriyaPass2026x' }));
  assert.equal((await P.call('POST', '/api/cp/users', { name: 'Z', email: 'z@k.test' })).status, 403);   // not an admin
  ok(await A.call('POST', `/api/cp/users/${pl.id}/disable`, {}));
  assert.equal((await P.call('GET', '/api/cp/me')).status, 401);
  const acts = ok(await S.call('GET', '/api/cportal/activity')); assert.ok(acts.some((a: any) => a.what === 'sign_in'));
});

test('cpt02.account: home, ageing buckets, invoices, PDF, statement and CSV, only own data', async () => {
  assert.deepEqual([0, 1, 30, 31, 61, 91].map(bucketOf), ['current', 'd30', 'd30', 'd60', 'd90', 'd90p']);
  const h = ok(await A.call('GET', '/api/cp/home'));
  assert.equal(h.balance, 17700); assert.equal(h.overdue, 11800); assert.equal(h.ageing.d60, 11800); assert.equal(h.ageing.current, 5900); assert.equal(h.next_due.bill, id.n2);
  const list = ok(await A.call('GET', '/api/cp/invoices')); assert.equal(list.length, 2);
  assert.equal(list.find((x: any) => x.number === id.n1).status, 'overdue'); assert.equal(list.find((x: any) => x.number === id.n2).status, 'due');
  assert.equal(ok(await A.call('GET', `/api/cp/invoices?q=${encodeURIComponent(id.n2)}`)).length, 1);
  const d = ok(await A.call('GET', `/api/cp/invoices/${id.i1}`)); assert.equal(d.lines.length, 1); assert.equal(d.due, 11800);
  assert.equal((await A.call('GET', `/api/cp/invoices/${id.i3}`)).status, 404);   // another customer's invoice
  const pdf = ok(await A.call('GET', `/api/cp/invoices/${id.i1}/pdf`)); assert.equal(Buffer.from(pdf.pdf, 'base64').subarray(0, 4).toString(), '%PDF');
  const st = ok(await A.call('GET', `/api/cp/statement?from=${ago(100)}&to=${T}`)); assert.equal(st.rows.length, 2); assert.equal(st.closing, 17700); assert.equal(st.opening, 0);
  const csv = await A.call('GET', `/api/cp/statement?from=${ago(100)}&to=${T}&format=csv`); assert.equal(csv.status, 200); assert.match(String(csv.headers['content-type']), /text\/csv/); assert.match(String(csv.body), /Closing balance,,17700\.00,0\.00,17700\.00/);
  assert.equal((await A.call('GET', `/api/cp/statement?from=${T}&to=${ago(3)}`)).status, 400);
  const ag = ok(await A.call('GET', '/api/cp/ageing')); assert.equal(ag.total, 17700);
});

test('cpt03.pay: test gateway pays part of a bill, receipt posted against it with charges, no double posting, bad signature refused', async () => {
  const o = ok(await A.call('GET', '/api/cp/pay/options')); assert.equal(o.test, true); assert.equal(o.bills.length, 2);
  assert.match((await A.call('POST', '/api/cp/pay', { bills: [{ bill: id.n1, amount: 20000 }] })).body.error, /only ₹11800\.00 is due/);
  assert.match((await A.call('POST', '/api/cp/pay', { bills: [{ bill: 'NOPE', amount: 1 }] })).body.error, /nothing due/);
  const p = ok(await A.call('POST', '/api/cp/pay', { bills: [{ bill: id.n1, amount: 10000 }], on_account: 500 }));
  assert.equal(p.amount, 10500); assert.equal(p.checkout.provider, 'test'); assert.match(p.number, /^OPY\/0001$/);
  const done = ok(await A.call('POST', `/api/cp/pay/${p.id}/test`, { result: 'success', method: 'upi' }));
  assert.equal(done.status, 'posted', JSON.stringify(done)); assert.ok(done.receipt);
  assert.equal(await pending(id.c1, id.n1), 1800);
  const fee = ok(await S.call('GET', '/api/cportal/payments'))[0]; assert.equal(fee.fee, 210); assert.equal(fee.status, 'posted');   // 2% test charges
  const gw = (await S.db.query(`select l.name, (select sum(dr) from voucher_line where ledger_id = l.id)::float dr from ledger l where l.company_id = $1 and l.system_code in ('pg_account','pg_charges') order by l.system_code`, [S.company])).rows;
  assert.deepEqual(gw.map((x: any) => x.dr), [10290, 210]);
  // the same event again does nothing; a wrong signature is refused
  const hook = (await S.db.query(`select hook_key from cp_setting where company_id = $1`, [S.company])).rows[0].hook_key;
  const ev = JSON.stringify({ id: 'evt_x1', event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1', order_id: 'order_none', amount: 100, method: 'upi' } } } });
  assert.equal((await S.app.inject({ method: 'POST', url: `/api/cp/gateway/${hook}`, payload: ev, headers: { 'content-type': 'application/json', 'x-razorpay-signature': 'bad' } })).statusCode, 401);
  const sig = createHmac('sha256', testSecret(hook)).update(ev).digest('hex');
  for (let k = 0; k < 2; k++) assert.equal((await S.app.inject({ method: 'POST', url: `/api/cp/gateway/${hook}`, payload: ev, headers: { 'content-type': 'application/json', 'x-razorpay-signature': sig } })).statusCode, 200);
  assert.equal((await S.db.query(`select count(*)::int n from cp_webhook where company_id = $1 and event_id = 'evt_x1'`, [S.company])).rows[0].n, 1);
  assert.equal((await A.call('POST', `/api/cp/pay/${p.id}/test`, { result: 'success' })).status, 409);
  assert.equal((await S.db.query(`select count(*)::int n from cp_payment where company_id = $1 and voucher_id is not null`, [S.company])).rows[0].n, 1);
  // a failed payment
  const f = ok(await A.call('POST', '/api/cp/pay', { bills: [{ bill: id.n2, amount: 100 }] }));
  const fd = ok(await A.call('POST', `/api/cp/pay/${f.id}/test`, { result: 'failed' })); assert.equal(fd.status, 'failed'); assert.match(fd.error, /declined/);
  assert.equal(await pending(id.c1, id.n2), 5900);
  // Razorpay event shape and an order call through a stub
  const e = parseRazorpayEvent({ id: 'evt', event: 'payment.captured', payload: { payment: { entity: { id: 'pay', order_id: 'ord', amount: 12345, fee: 290, method: 'card' } } } });
  assert.deepEqual([e?.amount, e?.fee, e?.status], [123.45, 2.9, 'paid']);
  const rz = razorpayGateway('rzp_test_k', 's', 'w', (async (_u: any, init: any) => ({ ok: true, json: async () => ({ id: 'order_R1', amount: JSON.parse(init.body).amount }) })) as any);
  assert.equal((await rz.createOrder({ amount: 10, receipt: 'OPY/1', notes: {}, company: 'X' })).order_id, 'order_R1');
  ok(await S.call('PUT', '/api/cportal/settings', { pay_on: false }));
  assert.equal((await A.call('POST', '/api/cp/pay', { bills: [{ bill: id.n2, amount: 100 }] })).status, 409);
  ok(await S.call('PUT', '/api/cportal/settings', { pay_on: true }));
});

test('cpt04.quotes: accept with name and PO, staff make the order, order status, reorder answered with a quotation', async () => {
  const q = ok(await S.call('POST', '/api/orders', { kind: 'quotation', date: T, due_date: ago(-15), party_id: id.c1, lines: [{ item_id: id.item, qty: 40, rate: 95 }] }));
  const mine = ok(await A.call('GET', '/api/cp/quotes')); assert.equal(mine.length, 1); assert.equal(mine[0].answer, 'awaiting'); assert.equal(mine[0].can_answer, true);
  assert.match((await A.call('POST', `/api/cp/quotes/${q.id}/reply`, { status: 'accepted', signed_name: '' })).body.error, /full name/);
  assert.match((await A.call('POST', `/api/cp/quotes/${q.id}/reply`, { status: 'declined' })).body.error, /why/);
  ok(await A.call('POST', `/api/cp/quotes/${q.id}/reply`, { status: 'accepted', signed_name: 'Anil Kulkarni', po_number: 'KH/PO/77' }));
  assert.equal((await A.call('POST', `/api/cp/quotes/${q.id}/reply`, { status: 'declined', note: 'x' })).status, 409);
  assert.equal(ok(await S.call('GET', '/api/cportal/inbox')).quotes, 1);
  const o = ok(await S.call('POST', `/api/cportal/quotes/${q.id}/order`, {})); assert.match(o.number, /SO/);
  assert.equal((await S.call('POST', `/api/cportal/quotes/${q.id}/order`, {})).status, 409);
  const so = ok(await S.call('GET', `/api/orders/${o.id}`)); assert.equal(so.ref_no, 'KH/PO/77'); assert.equal(so.lines[0].qty, 40);
  const orders = ok(await A.call('GET', '/api/cp/orders')); assert.equal(orders.length, 1); assert.equal(orders[0].pending, 40);
  assert.equal(ok(await A.call('GET', '/api/cp/quotes'))[0].answer, 'accepted');
  // order again
  assert.match((await A.call('POST', '/api/cp/reorders', { from_doc_id: o.id, lines: [] })).body.error, /quantity/);
  const r = ok(await A.call('POST', '/api/cp/reorders', { from_doc_id: o.id, lines: [{ line_no: 1, qty: 25 }], note: 'Same as last time' }));
  const nq = ok(await S.call('POST', `/api/cportal/reorders/${r.id}/quote`, {}));
  const qd = ok(await S.call('GET', `/api/orders/${nq.id}`)); assert.equal(qd.lines[0].qty, 25); assert.equal(qd.lines[0].rate, 95);
  assert.equal(ok(await A.call('GET', '/api/cp/reorders'))[0].quote_no, nq.number);
});

test('cpt05.docs: Form 16A booked against the bill, balance confirmation, documents both ways', async () => {
  const bad = { fy: '2026-28', quarter: 'Q3', cert_no: 'ABCDEFG', tds: 100, file: PDF, name: '16a.pdf' };
  assert.match((await A.call('POST', '/api/cp/tds', bad)).body.error, /financial year/);
  assert.match((await A.call('POST', '/api/cp/tds', { ...bad, fy: '2026-27', tan: 'BAD' })).body.error, /TAN/);
  assert.match((await A.call('POST', '/api/cp/tds', { ...bad, fy: '2026-27', file: 'data:text/plain;base64,aGVsbG8=' })).body.error, /PDF/);
  const t = ok(await A.call('POST', '/api/cp/tds', { fy: '2026-27', quarter: 'Q3', cert_no: 'QWERTY12', tan: 'PNEK12345A', section: '393', amount_paid: 5000, tds: 100, bills: [{ bill: id.n2, tds: 100 }], file: PDF, name: '16a.pdf' }));
  assert.equal((await A.call('POST', '/api/cp/tds', { fy: '2026-27', quarter: 'Q3', cert_no: 'QWERTY12', tds: 5, file: PDF, name: 'x.pdf' })).status, 409);
  const f = ok(await S.call('GET', `/api/cportal/tds/${t.id}/file`)); assert.equal(f.mime, 'application/pdf');
  const b = ok(await S.call('POST', `/api/cportal/tds/${t.id}/book`, {})); assert.ok(b.voucher);
  assert.equal(await pending(id.c1, id.n2), 5800);
  assert.equal(ok(await A.call('GET', '/api/cp/tds'))[0].status, 'booked');
  // balance confirmation
  assert.match((await S.call('POST', '/api/cportal/confirmations', { as_on: T, ledger_ids: [id.c2] })).body.error, /no portal sign-in/);
  ok(await S.call('POST', '/api/cportal/confirmations', { as_on: T, all: true }));
  const k = ok(await A.call('GET', '/api/cp/confirmations'))[0]; assert.equal(k.status, 'sent');
  assert.match((await A.call('POST', `/api/cp/confirmations/${k.id}`, { agree: false, their_balance: '' })).body.error, /balance/);
  ok(await A.call('POST', `/api/cp/confirmations/${k.id}`, { agree: false, their_balance: 7000, note: 'TDS of Q3 not in your books' }));
  assert.equal(ok(await S.call('GET', '/api/cportal/confirmations'))[0].status, 'disputed');
  // documents
  const sd = ok(await S.call('POST', '/api/cportal/docs', { title: 'Price List 2026', kind: 'price_list', file: PDF, name: 'prices.pdf' }));   // to every customer
  ok(await A.call('POST', '/api/cp/docs', { title: 'Our PO 78', kind: 'po', file: PDF, name: 'po78.pdf' }));
  const ds = ok(await A.call('GET', '/api/cp/docs')); assert.equal(ds.length, 2);
  assert.equal(ok(await A.call('GET', `/api/cp/docs/${sd.id}/file`)).name, 'prices.pdf');
  assert.equal(ok(await S.call('GET', '/api/cportal/inbox')).uploads, 1);
});

test('cpt06.disputes: a disputed bill leaves the reminders until it is resolved with a credit note', async () => {
  const before = (await reminderList(S.db, S.company, T)).find((x: any) => x.id === id.c1); assert.equal(before?.overdue, 1300);   // 1,800 left on the bill less the 500 paid on account
  const d = ok(await A.call('POST', '/api/cp/disputes', { invoice_id: id.i1, reason: 'short_supply', amount: 1180, text: '10 hinges short in the box' }));
  assert.equal((await A.call('POST', '/api/cp/disputes', { invoice_id: id.i1, reason: 'rate', amount: 10, text: 'again here' })).status, 409);
  assert.equal((await A.call('POST', '/api/cp/disputes', { invoice_id: id.i3, reason: 'rate', amount: 10, text: 'not mine' })).body.error, 'Choose the invoice');
  assert.equal((await reminderList(S.db, S.company, T)).find((x: any) => x.id === id.c1), undefined);
  ok(await S.call('POST', `/api/cportal/disputes/${d.id}/reply`, { text: 'Checking with the warehouse' }));
  assert.equal(ok(await A.call('GET', '/api/cp/disputes'))[0].status, 'answered');
  ok(await A.call('POST', `/api/cp/disputes/${d.id}/reply`, { text: 'Photo sent on WhatsApp' }));
  const cn = ok(await S.call('POST', '/api/returns', { date: T, against_id: id.i1, reason: 'Short supply', lines: [{ line_no: 1, qty: 10 }] }));
  const cns = ok(await S.call('GET', `/api/cportal/disputes/${d.id}/credit-notes`)); assert.ok(cns.some((x: any) => x.id === cn.id));
  ok(await S.call('POST', `/api/cportal/disputes/${d.id}/resolve`, { outcome: 'Credit note for 10 hinges', credit_id: cn.id }));
  const mine = ok(await A.call('GET', '/api/cp/disputes'))[0]; assert.equal(mine.status, 'resolved'); assert.equal(mine.credit_no, cn.number); assert.equal(mine.messages.length, 4);
  assert.ok((await reminderList(S.db, S.company, T)).find((x: any) => x.id === id.c1));
});

test('cpt07.hub: tickets in the same sign-in, subscriptions and rentals through the session link', async () => {
  const t = ok(await A.call('POST', '/api/cp/tickets', { subject: 'Hinge rusting', description: 'Batch of November rusts in a week' }));
  const list = ok(await A.call('GET', '/api/cp/tickets')); assert.equal(list.length, 1); assert.equal(list[0].number, t.number);
  ok(await A.call('POST', `/api/cp/tickets/${t.id}/reply`, { body: 'Photos attached by mail' }));
  const one = ok(await A.call('GET', `/api/cp/tickets/${t.id}`)); assert.equal(one.messages.filter((m: any) => m.kind === 'customer').length, 2);
  ok(await A.call('POST', `/api/cp/tickets/${t.id}/solved`, {}));
  const subs = ok(await A.call('GET', '/api/cp/via/subs')); assert.deepEqual(subs.subscriptions, []);
  const rent = ok(await A.call('GET', '/api/cp/via/rent')); assert.ok(Array.isArray(rent.bookings));
  assert.equal((await A.call('GET', '/api/cp/via/subs/x/y')).status, 404);
  assert.equal((await A.call('GET', '/api/cp/via/hr')).status, 404);
});

test('cpt08.modules: switching the portal off closes it for customers and the staff API; portal off in settings too', async () => {
  await S.db.query(`insert into company_module (company_id, module, enabled) values ($1, 'customerportal', false) on conflict (company_id, module) do update set enabled = false`, [S.company]).catch(async () =>
    S.db.query(`insert into company_module (company_id, module_key, enabled) values ($1, 'customerportal', false)`, [S.company]));
  const { forget } = await import('../server/src/lib/console.ts') as any; forget?.();
  assert.equal((await A.call('GET', '/api/cp/me')).status, 404);
  assert.equal((await S.call('GET', '/api/cportal/inbox')).status, 403);
  await S.db.query(`delete from company_module where company_id = $1`, [S.company]); forget?.();
  ok(await A.call('GET', '/api/cp/me'));
  ok(await S.call('PUT', '/api/cportal/settings', { portal_on: false }));
  assert.equal((await A.call('GET', '/api/cp/home')).status, 404);
  ok(await S.call('PUT', '/api/cportal/settings', { portal_on: true }));
  ok(await A.call('POST', '/api/cp/logout', {}));
  assert.equal((await A.call('GET', '/api/cp/me')).status, 401);
});
