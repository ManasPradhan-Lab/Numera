// VPT-01..04 Vendor portal with its own sign-in: invitations, sign-in and lockout, PO acceptance, dispatch notices received
// into goods receipts, bills with TDS and MSME due dates, payments with remittance, statement, balance confirmation,
// queries and bank changes approved by the buyer. A supplier sees only its own account.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { dueOn, leftToShip } from '../server/src/routes/vendorportal.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const day = (n: number) => new Date(Date.parse(todayIst() + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF').toString('base64');
let jar: Record<string, string> = {};
/** A supplier's browser: keeps its own cookie, no staff session. */
const V = async (method: string, url: string, payload?: any, who = 'a') => {
  const r = await S.app.inject({ method: method as any, url, payload, headers: jar[who] ? { cookie: 'nm_vsid=' + jar[who] } : {} });
  const c = ([] as string[]).concat(r.headers['set-cookie'] as any ?? []).find(x => x.startsWith('nm_vsid=')); if (c) jar[who] = c.split(';')[0].slice(8);
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null };
};

before(async () => { S = await signedIn('owner');
  const sc = await S.group('sc');
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Kalinga Castings', group_id: sc, state_code: '21', is_bill_wise: true, credit_days: 60, msme_type: 'micro', udyam_no: 'UDYAM-OD-05-0012345' })).id;
  id.other = ok(await S.call('POST', '/api/ledgers', { name: 'Other Supplier', group_id: sc, state_code: '27', is_bill_wise: true })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'Pump Casing', hsn: '8413', uqc: 'NOS', gst_rate: 18 })).id;
  id.bank = await S.ledger('cash');
  d.po = ok(await S.call('POST', '/api/orders', { kind: 'purchase_order', date: day(-10), party_id: id.sup, lines: [{ item_id: id.item, qty: 100, rate: 500 }] }));
  d.po2 = ok(await S.call('POST', '/api/orders', { kind: 'purchase_order', date: day(-10), party_id: id.other, lines: [{ item_id: id.item, qty: 5, rate: 500 }] }));
});
after(async () => { await S.done(); });

test('vpt.rules: MSME due date caps at 45 days; left to ship', () => {
  assert.equal(dueOn('2026-10-01', 60, 'micro'), '2026-11-15');
  assert.equal(dueOn('2026-10-01', null, 'small'), '2026-10-16');
  assert.equal(dueOn('2026-10-01', 60, 'medium'), '2026-11-30');
  assert.equal(dueOn('2026-10-01', null, null), null);
  assert.equal(leftToShip(100, 30, 50), 20); assert.equal(leftToShip(10, 8, 5), 0);
});

test('vpt.login: invitation sets the password; sign-in, wrong password lockout; own account only', async () => {
  const inv = ok(await S.call('POST', '/api/vendor-logins', { ledger_id: id.sup, email: 'Rath@Kalinga.example', name: 'P. Rath' })); d.inv = inv;
  assert.equal((await S.call('POST', '/api/vendor-logins', { ledger_id: id.sup, email: 'rath@kalinga.example', name: 'Dup' })).status, 409);
  assert.equal((await S.call('POST', '/api/vendor-logins', { ledger_id: await S.ledger('cash'), email: 'x@y.example', name: 'X' })).status, 400);
  const tok = inv.invite_token; assert.equal(ok(await V('GET', '/api/vp/invite/' + tok)).supplier, 'Kalinga Castings');
  assert.equal((await V('POST', '/api/vp/invite/' + tok, { password: 'short1' })).status, 400);
  ok(await V('POST', '/api/vp/invite/' + tok, { password: 'Castings2026' }));
  assert.equal((await V('POST', '/api/vp/invite/' + tok, { password: 'Castings2026' })).status, 404);   // used once
  assert.equal((await V('GET', '/api/vp/me')).status, 401);
  assert.equal((await V('POST', '/api/vp/login', { email: 'rath@kalinga.example', password: 'wrong12345' })).status, 401);
  ok(await V('POST', '/api/vp/login', { email: 'rath@kalinga.example', password: 'Castings2026' }));
  assert.deepEqual(ok(await V('GET', '/api/vp/me')), { name: 'P. Rath', email: 'rath@kalinga.example', is_admin: true, company: 'Api Test Co', supplier: 'Kalinga Castings' });
  // The supplier cookie is not a staff session.
  const r = await S.app.inject({ method: 'GET', url: '/api/ledgers', headers: { cookie: 'nm_vsid=' + jar.a } }); assert.equal(r.statusCode, 401);
  // Another supplier's order is not visible or usable.
  assert.equal(ok(await V('GET', '/api/vp/orders')).orders.some((o: any) => o.id === d.po2.id), false);
  assert.equal((await V('POST', `/api/vp/orders/${d.po2.id}/ack`, { status: 'accepted', promised_on: day(5) })).status, 404);
  // Lockout after 5 wrong tries.
  const ok2 = ok(await S.call('POST', '/api/vendor-logins', { ledger_id: id.other, email: 'lock@other.example', name: 'L' }));
  ok(await V('POST', '/api/vp/invite/' + ok2.invite_token, { password: 'Lockout2026' }, 'b'));
  for (let k = 0; k < 5; k++) await V('POST', '/api/vp/login', { email: 'lock@other.example', password: 'nope' + k }, 'b');
  assert.equal((await V('POST', '/api/vp/login', { email: 'lock@other.example', password: 'Lockout2026' }, 'b')).status, 423);
});

test('vpt.orders: accept with a promised date; dispatch notice limited to what is left; received into a goods receipt', async () => {
  let o = ok(await V('GET', '/api/vp/orders')).orders.find((x: any) => x.id === d.po.id); assert.equal(o.ack, null); assert.equal(o.lines[0].to_ship, 100);
  assert.equal(ok(await S.call('GET', '/api/vendor-portal/summary')).po_unacked, 2);
  assert.equal((await V('POST', `/api/vp/orders/${d.po.id}/ack`, { status: 'accepted' })).status, 400);
  ok(await V('POST', `/api/vp/orders/${d.po.id}/ack`, { status: 'accepted', promised_on: day(7), note: 'Two lots' }));
  assert.equal(ok(await S.call('GET', '/api/vendor-acks')).find((x: any) => x.id === d.po.id).ack, 'accepted');
  assert.equal((await V('POST', '/api/vp/asn', { po_id: d.po.id, ship_date: todayIst(), lines: [{ line_no: 1, qty: 120 }] })).status, 400);
  assert.equal((await V('POST', '/api/vp/asn', { po_id: d.po.id, ship_date: todayIst(), eway_bill: '123', lines: [{ line_no: 1, qty: 60 }] })).status, 400);
  const a1 = ok(await V('POST', '/api/vp/asn', { po_id: d.po.id, ship_date: todayIst(), expected_on: day(2), invoice_no: 'kc/101', vehicle_no: 'OD 02 AB 1234', lr_no: 'LR778', eway_bill: '331000123456', lines: [{ line_no: 1, qty: 60 }] }));
  assert.equal(a1.number, 'ASN/0001');
  o = ok(await V('GET', '/api/vp/orders')).orders.find((x: any) => x.id === d.po.id); assert.deepEqual([o.lines[0].in_transit, o.lines[0].to_ship], [60, 40]);
  assert.equal((await V('POST', '/api/vp/asn', { po_id: d.po.id, ship_date: todayIst(), lines: [{ line_no: 1, qty: 41 }] })).status, 400);
  assert.equal((await V('POST', `/api/vp/orders/${d.po.id}/ack`, { status: 'declined', note: 'x' })).status, 409);
  const g = ok(await S.call('POST', `/api/vendor-asns/${a1.id}/receive`, { qty: { 1: 58 } })); assert.match(g.grn, /^GRN|\//);
  const as = ok(await S.call('GET', '/api/vendor-asns')).find((x: any) => x.id === a1.id); assert.equal(as.status, 'received'); assert.equal(as.grn, g.grn);
  o = ok(await V('GET', '/api/vp/orders')).orders.find((x: any) => x.id === d.po.id); assert.deepEqual([o.lines[0].received, o.lines[0].in_transit, o.lines[0].to_ship], [58, 0, 42]);
  const grnLine = (await S.db.query(`select l.qty::float qty, l.from_doc_id from trade_doc_line l where l.doc_id = $1`, [g.grn_id])).rows[0]; assert.deepEqual(grnLine, { qty: 58, from_doc_id: d.po.id });
  assert.equal((await S.call('POST', `/api/vendor-asns/${a1.id}/receive`, {})).status, 409);
});

test('vpt.money: invoice sent and booked; TDS, MSME due date; payment with remittance; statement; balance confirmation', async () => {
  const up = ok(await V('POST', '/api/vp/bills', { bill_no: 'kc/101', bill_date: day(-1), amount: 34220, file: PDF, name: 'kc101.pdf', po_id: d.po.id }));
  assert.equal((await V('POST', '/api/vp/bills', { bill_no: 'KC/101', bill_date: day(-1), amount: 34220, file: PDF })).status, 409);
  assert.ok(ok(await S.call('GET', '/api/vendors/uploads')).some((u: any) => u.id === up.id));
  const bdate = day(-50);
  ok(await S.call('POST', '/api/vouchers', { type: 'journal', date: bdate, narration: 'Castings bill KC/090', lines: [{ ledger_id: await S.ledger('purchase') ?? id.bank, dr: 50000 }, { ledger_id: id.sup, cr: 50000, bills: [{ ref_type: 'new', bill_name: 'KC/090', amount: 50000 }] }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: day(-2), narration: 'Part payment', lines: [{ ledger_id: id.sup, dr: 20000, bills: [{ ref_type: 'against', bill_name: 'KC/090', amount: 20000 }] }, { ledger_id: id.bank, cr: 20000 }] }));
  const b = ok(await V('GET', '/api/vp/bills')); assert.equal(b.msme, 'micro'); assert.equal(b.sent[0].bill_no, 'KC/101');
  const kc = b.booked.find((x: any) => x.bill_no === 'KC/090' || x.number); assert.ok(kc);
  const k90 = b.booked.find((x: any) => x.amount === 50000); assert.deepEqual([k90.pending, k90.paid, k90.state], [30000, 20000, 'overdue']);
  assert.equal(k90.due_on, day(-5));   // micro: 45 days, not the 60 agreed
  const pays = ok(await V('GET', '/api/vp/payments')); assert.equal(pays[0].amount, 20000); assert.deepEqual(pays[0].bills.map((x: any) => [x.bill, x.amount]), [['KC/090', 20000]]);
  const st = ok(await V('GET', `/api/vp/statement?from=${day(-60)}&to=${todayIst()}`)); assert.equal(st.opening, 0); assert.equal(st.closing, 30000); assert.equal(st.rows.length, 2);
  const home = ok(await V('GET', '/api/vp/home')); assert.equal(home.owed, 30000); assert.equal(home.overdue, 30000);
  // Balance confirmation
  assert.deepEqual(ok(await S.call('POST', '/api/vendor-confirmations', { as_on: todayIst(), ledger_ids: [id.sup] })), { asked: 1 });
  const cf = ok(await V('GET', '/api/vp/confirmations'))[0]; assert.equal(cf.our_balance, 30000);
  assert.equal((await V('POST', `/api/vp/confirmations/${cf.id}`, { agree: false, their_balance: 64220 })).status, 400);
  ok(await V('POST', `/api/vp/confirmations/${cf.id}`, { agree: false, their_balance: 64220, note: 'Our bill KC/101 of 34,220 is not in your books yet' }));
  assert.equal(ok(await S.call('GET', '/api/vendor-confirmations'))[0].status, 'disputed');
  assert.equal((await V('POST', `/api/vp/confirmations/${cf.id}`, { agree: true })).status, 409);
});

test('vpt.queries and changes: query answered; bank change needs a cheque and the owner approval; colleagues by the supplier admin', async () => {
  const q = ok(await V('POST', '/api/vp/queries', { about: 'payment', ref: 'KC/090', subject: 'Balance of KC/090', text: 'When will the balance 30,000 be paid?' })); assert.equal(q.number, 'VQ/0001');
  ok(await S.call('POST', `/api/vendor-queries/${q.id}/reply`, { text: 'In this week\'s payment run.' }));
  const vq = ok(await V('GET', '/api/vp/queries'))[0]; assert.equal(vq.status, 'answered'); assert.deepEqual(vq.messages.map((m: any) => m.by), ['vendor', 'buyer']);
  assert.equal((await V('POST', '/api/vp/changes', { kind: 'bank', acno: '123456789012', ifsc: 'SBIN0001234', holder: 'Kalinga Castings' })).status, 400);
  assert.equal((await V('POST', '/api/vp/changes', { kind: 'bank', acno: '123456789012', ifsc: 'SBIN01234', holder: 'Kalinga Castings', file: PDF })).status, 400);
  const ch = ok(await V('POST', '/api/vp/changes', { kind: 'bank', acno: '123456789012', ifsc: 'SBIN0001234', holder: 'Kalinga Castings', bank: 'SBI', file: PDF, name: 'cheque.pdf' }));
  assert.equal((await V('POST', '/api/vp/changes', { kind: 'bank', acno: '999999999', ifsc: 'SBIN0001234', holder: 'K', file: PDF })).status, 409);
  const mine = ok(await V('GET', '/api/vp/changes')); assert.equal(mine.changes[0].data.acno, '••••9012');
  let l = (await S.db.query('select bank from ledger where id = $1', [id.sup])).rows[0]; assert.equal(l.bank, null);   // not until approved
  assert.equal((await S.call('POST', `/api/vendor-changes/${ch.id}/reject`, {})).status, 400);
  ok(await S.call('POST', `/api/vendor-changes/${ch.id}/approve`, {}));
  l = (await S.db.query('select bank from ledger where id = $1', [id.sup])).rows[0]; assert.deepEqual([l.bank.acno, l.bank.ifsc], ['123456789012', 'SBIN0001234']);
  const k = ok(await V('POST', '/api/vp/users', { email: 'dispatch@kalinga.example', name: 'Dispatch Desk' })); assert.ok(k.invite_token);
  ok(await V('POST', '/api/vp/invite/' + k.invite_token, { password: 'Dispatch2026' }, 'c')); ok(await V('POST', '/api/vp/login', { email: 'dispatch@kalinga.example', password: 'Dispatch2026' }, 'c'));
  assert.equal((await V('POST', '/api/vp/users', { email: 'x@kalinga.example', name: 'X' }, 'c')).status, 403);
  assert.equal(ok(await V('GET', '/api/vp/users')).length, 2);
  // Disabling a login ends its session.
  ok(await S.call('POST', `/api/vendor-logins/${k.id}/disable`, {})); assert.equal((await V('GET', '/api/vp/me', undefined, 'c')).status, 401);
  const s = ok(await S.call('GET', '/api/vendor-portal/summary')); assert.equal(s.queries_open, 0); assert.equal(s.changes_pending, 0); assert.equal(s.disputed, 1);
  ok(await V('POST', '/api/vp/logout')); assert.equal((await V('GET', '/api/vp/me')).status, 401);
});
