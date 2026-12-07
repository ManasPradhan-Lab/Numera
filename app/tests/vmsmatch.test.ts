// VMS-04 Three-way match and payment hold: bill lines against PO rate and quantities, and against GRN quantities; tolerances;
// automatic hold on an exception; payment against a held bill refused; release with a note; manual hold by one person, released by another.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';
import { matchLines, DEFAULT_MATCH } from '../server/src/vms/match.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const T = todayIst(); const day = (n: number) => new Date(Date.parse(T + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
let other: (m: string, u: string, p?: any) => Promise<{ status: number; body: any }>;
const pay = (call: any, bill: string, amount: number) => call('POST', '/api/vouchers', { type: 'payment', date: T, lines: [{ ledger_id: id.sup, dr: amount, bills: [{ ref_type: 'against', bill_name: bill, amount }] }, { ledger_id: id.bank, cr: amount }] });

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  const tenant = (await S.db.query(`select tenant_id from company where id = $1`, [S.company])).rows[0].tenant_id;
  const u = (await S.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,'Second Accountant') returning id`, [tenant, `acc${Date.now()}@numera.test`])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code='accountant'))`, [u, S.company]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, S.company]);
  other = async (method, url, payload) => { const r = await S.app.inject({ method: method as any, url, payload, headers: { cookie: 'nm_sid=' + tok } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Kaveri Steel', group_id: await S.group('sc'), state_code: '27', is_bill_wise: true })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'Match Bank', group_id: await S.group('bank') })).id;
  id.plate = ok(await S.call('POST', '/api/items', { name: 'MS Plate 10mm', hsn: '7208', uqc: 'NOS', gst_rate: 18 })).id;
  id.po = ok(await S.call('POST', '/api/orders', { kind: 'purchase_order', date: day(-20), party_id: id.sup, lines: [{ item_id: id.plate, qty: 100, rate: 500 }] }));
  id.grn = ok(await S.call('POST', '/api/orders', { kind: 'goods_receipt', date: day(-10), party_id: id.sup, lines: [{ item_id: id.plate, qty: 60, from_doc_id: id.po.id, from_line_no: 1 }] }));
});
after(async () => { await S.done(); });

test('vms04.rules: rate over PO, over-billing the PO, billing more than received; tolerances', () => {
  const L = (qty: number, rate: number, po: any) => ({ line_no: 1, item: 'Plate', qty, rate, discount_pct: 0, taxable: qty * rate, po: po && { number: 'PO/1', line_no: 1, ordered: 100, rate: 500, discount_pct: 0, ...po } });
  assert.equal(matchLines(DEFAULT_MATCH, [L(60, 500, { received: 60, billed: 60 })]).result, 'matched');
  assert.equal(matchLines(DEFAULT_MATCH, [L(1, 500, null)]).result, 'no_po');
  const m = matchLines(DEFAULT_MATCH, [L(30, 520, { received: 60, billed: 90 })]);
  assert.deepEqual(m.issues.map(x => x.key), ['rate', 'not_received']); assert.equal(m.issues[0].amount, 600); assert.equal(m.issues[1].amount, 15600); assert.equal(m.at_risk, 16200);
  assert.deepEqual(matchLines(DEFAULT_MATCH, [L(20, 500, { received: 120, billed: 120 })]).issues.map(x => x.key), ['over_po']);
  // 4% rate and 5% quantity within tolerance; GRN not needed (the bill is the receipt)
  assert.equal(matchLines({ ...DEFAULT_MATCH, rate_tol_pct: 5, qty_tol_pct: 5 }, [L(30, 520, { received: 100, billed: 105 })]).result, 'matched');
  assert.equal(matchLines({ ...DEFAULT_MATCH, need_grn: false }, [L(30, 500, { received: 0, billed: 30 })]).result, 'matched');
  // a rate a few paise over is not an issue below the amount tolerance
  assert.equal(matchLines(DEFAULT_MATCH, [L(1, 500.5, { received: 60, billed: 60 })]).result, 'matched');
});

test('vms04.hold: matched bill is paid; exception bill is held, refused for payment, released with a note; GRN later clears it', async () => {
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: day(-5), party_id: id.sup, ref_no: 'KS/1', lines: [{ item_id: id.plate, qty: 60, rate: 500, from_doc_id: id.grn.id, from_line_no: 1 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: day(-4), party_id: id.sup, ref_no: 'KS/2', lines: [{ item_id: id.plate, qty: 30, rate: 500, from_doc_id: id.po.id, from_line_no: 1 }] }));
  const m = ok(await S.call('GET', '/api/vms/match'));
  const b1 = m.bills.find((b: any) => b.ref_no === 'KS/1'), b2 = m.bills.find((b: any) => b.ref_no === 'KS/2');
  assert.equal(b1.result, 'matched'); assert.equal(b2.result, 'exception'); assert.equal(b2.hold, 'held'); assert.match(b2.hold_reason, /90 billed up to this bill, 60 received/);
  assert.equal(m.counts.held, 1);
  ok(await pay(S.call, 'KS/1', 1000));
  const no = await pay(S.call, 'KS/2', 1000); assert.equal(no.status, 400); assert.match(no.body.error, /payment hold/);
  // the company decides bills need no GRN: the match clears and the hold lifts by itself
  ok(await S.call('PUT', '/api/vms/match/settings', { need_grn: false }));
  const d = ok(await S.call('GET', `/api/vms/match/${b2.id}`)); assert.equal(d.result, 'matched'); assert.equal(d.holds[0].status, 'released'); assert.match(d.holds[0].release_note, /Matched now/);
  ok(await pay(S.call, 'KS/2', 1000));
  ok(await S.call('PUT', '/api/vms/match/settings', { need_grn: true }));
  // a bill above the PO rate: held; the purchase user cannot release, the accountant can with a note
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: day(-1), party_id: id.sup, ref_no: 'KS/3', lines: [{ item_id: id.plate, qty: 10, rate: 540, from_doc_id: id.po.id, from_line_no: 1 }] }));
  const all = ok(await S.call('GET', '/api/vms/match')).bills; const b3 = all.find((b: any) => b.ref_no === 'KS/3');
  assert.deepEqual(b3.issues.map((x: any) => x.key), ['rate', 'not_received']); assert.equal(all.find((b: any) => b.ref_no === 'KS/2').hold, 'held');   // GRN needed again
  const h3 = ok(await S.call('GET', '/api/vms/holds')).find((x: any) => x.bill === b3.number);
  assert.equal((await other('POST', `/api/vms/holds/${h3.id}/release`, {})).status, 400);
  ok(await other('POST', `/api/vms/holds/${h3.id}/release`, { note: 'Rate revised by mail of 2 Dec; debit note for short supply' }));
  ok(await pay(S.call, 'KS/3', 1000));
  assert.equal(ok(await S.call('GET', '/api/vms/match')).bills.find((b: any) => b.ref_no === 'KS/3').hold, 'released');   // stays released while the bill is unchanged
});

test('vms04.manual: hold by hand, released only by another person; tolerances re-match', async () => {
  const b1 = ok(await S.call('GET', '/api/vms/match')).bills.find((b: any) => b.ref_no === 'KS/1');
  ok(await S.call('POST', '/api/vms/holds', { voucher_id: b1.id, reason: 'Quality complaint on lot 4' }));
  assert.equal((await S.call('POST', '/api/vms/holds', { voucher_id: b1.id, reason: 'again' })).status, 409);
  assert.equal((await pay(S.call, 'KS/1', 500)).status, 400);
  const h = ok(await S.call('GET', '/api/vms/holds')).find((x: any) => x.bill === b1.number);
  assert.equal((await S.call('POST', `/api/vms/holds/${h.id}/release`, { note: 'ok' })).status, 403);
  ok(await other('POST', `/api/vms/holds/${h.id}/release`, { note: 'Replacement received' }));
  ok(await pay(S.call, 'KS/1', 500));
  ok(await S.call('PUT', '/api/vms/match/settings', { qty_tol_pct: 0, rate_tol_pct: 10, amount_tol: 1, need_grn: true, auto_hold: true }));
  assert.equal(ok(await S.call('GET', '/api/vms/match')).bills.find((b: any) => b.ref_no === 'KS/3').issues.map((x: any) => x.key).join(), 'not_received');
  assert.equal((await S.call('PUT', '/api/vms/match/settings', { rate_tol_pct: 80 })).status, 400);
});
