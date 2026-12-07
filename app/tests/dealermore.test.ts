// DMS-05..08 Dealer management, deeper: onboarding by application link with KYC checks; territories and monthly targets
// rolled up; dealer returns credited against the dealer's own invoices; payment notes from the dealer's link booked as receipts.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { kycChecks, allocateReturn, allocateReceipt, rollUp } from '../server/src/routes/dealerplus.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const pub = async (method: string, url: string, payload?: any) => { const r = await S.app.inject({ method: method as any, url, payload }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF').toString('base64');
const T = todayIst(), M = T.slice(0, 7);

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Paint Works', group_id: await S.group('sc'), state_code: '27' })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'SBI Current', group_id: await S.group('bank') })).id;
  id.paint = ok(await S.call('POST', '/api/items', { name: 'Wall Paint 20L', hsn: '3209', uqc: 'NOS', gst_rate: 18, sale_rate: 2000 })).id;
  id.primer = ok(await S.call('POST', '/api/items', { name: 'Primer 10L', hsn: '3209', uqc: 'NOS', gst_rate: 18, sale_rate: 800 })).id;
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-04-10', party_id: id.sup, ref_no: 'PW-1', lines: [{ item_id: id.paint, qty: 500, rate: 1200 }, { item_id: id.primer, qty: 500, rate: 400 }] }));
  id.ravi = ok(await S.call('POST', '/api/salesmen', { name: 'Ravi', commission_pct: 1, basis: 'billed' })).id;
});
after(async () => { await S.done(); });

test('dms.more-rules: KYC checks, return spread newest first, receipt over oldest bills, territory roll-up', () => {
  const k = kycChecks({ gstin: '27AABCS1234F1ZR', pan: 'AABCS1234F', state_code: '27', phone: '9876543210', bank: { ifsc: 'SBIN0001234' } }, { docs: ['gst', 'pan', 'cheque'] });
  assert.ok(k.every(x => x.ok), JSON.stringify(k));
  const bad = kycChecks({ gstin: '27AABCS1234F1Z5', pan: 'AABCT1234F', state_code: '21', phone: '12345', bank: { ifsc: 'SBIN1234' } }, { dupLedger: 'Om Hardware', docs: ['gst'] });
  assert.deepEqual(bad.filter(x => !x.ok).map(x => x.key).sort(), ['docs', 'dup', 'gstin', 'ifsc', 'pan', 'phone', 'state']);
  assert.equal(kycChecks({ phone: '9876543210' }, { docs: ['pan', 'cheque'] }).find(x => x.key === 'docs')!.ok, true);   // no GSTIN: no GST certificate needed
  const p = allocateReturn([{ item_id: 'a', qty: 12 }, { item_id: 'b', qty: 1 }], [{ id: 'i2', number: 'S/2', lines: [{ line_no: 1, item_id: 'a', left: 5 }] }, { id: 'i1', number: 'S/1', lines: [{ line_no: 1, item_id: 'a', left: 10 }, { line_no: 2, item_id: 'c', left: 3 }] }]);
  assert.deepEqual(p.plans, [{ invoice_id: 'i2', number: 'S/2', lines: [{ line_no: 1, qty: 5 }] }, { invoice_id: 'i1', number: 'S/1', lines: [{ line_no: 1, qty: 7 }] }]);
  assert.deepEqual(p.short, [{ item_id: 'b', qty: 1 }]);
  assert.deepEqual(allocateReceipt(1500, [{ bill_name: 'S/2', bill_date: '2026-05-02', pending: 1000 }, { bill_name: 'S/1', bill_date: '2026-05-01', pending: 800 }]),
    [{ ref_type: 'against', bill_name: 'S/1', amount: 800 }, { ref_type: 'against', bill_name: 'S/2', amount: 700 }]);
  assert.deepEqual(allocateReceipt(100, []), [{ ref_type: 'on_account', amount: 100 }]);
  const r = rollUp([{ id: 'z', parent_id: null }, { id: 'r', parent_id: 'z' }, { id: 'a', parent_id: 'r' }, { id: 'b', parent_id: 'z' }],
    [{ territory_id: 'a', primary: 100, secondary: 40, t_primary: 200, t_secondary: 50 }, { territory_id: 'b', primary: 50, secondary: 0, t_primary: 0, t_secondary: 0 }, { territory_id: null, primary: 9, secondary: 9, t_primary: 9, t_secondary: 9 }]);
  assert.deepEqual(r.z, { primary: 150, secondary: 40, t_primary: 200, t_secondary: 50, dealers: 2 }); assert.equal(r.r.primary, 100); assert.equal(r.b.dealers, 1);
});

test('dms.onboard: application link, KYC checks, approval makes the ledger and the dealer; duplicates and reasons', async () => {
  id.zone = ok(await S.call('POST', '/api/dms/territories', { code: 'E', name: 'East', level: 'zone' })).id;
  id.region = ok(await S.call('POST', '/api/dms/territories', { code: 'OD', name: 'Odisha', level: 'region', parent_id: id.zone })).id;
  id.area = ok(await S.call('POST', '/api/dms/territories', { code: 'BBSR', name: 'Bhubaneswar', level: 'area', parent_id: id.region, manager_id: id.ravi })).id;
  assert.equal((await S.call('POST', '/api/dms/territories', { code: 'X', name: 'X', level: 'area', parent_id: id.area })).status, 400);       // area under an area
  assert.equal((await S.call('PUT', `/api/dms/territories/${id.zone}`, { parent_id: id.region, level: 'zone' })).status, 400);
  const link = ok(await S.call('POST', '/api/dealer-apply-link', {})); assert.ok(link.path.startsWith('#/dealer-apply/'));
  const page = await pub('GET', `/api/portal/dealer-apply/${link.token}`); assert.equal(page.status, 200); assert.equal(page.body.territories[0].name, 'Bhubaneswar');
  assert.equal((await pub('POST', `/api/portal/dealer-apply/${link.token}`, { firm: 'Om Hardware', phone: '12345' })).status, 400);
  const docs = ['gst', 'pan', 'cheque'].map(kind => ({ kind, name: kind + '.pdf', file: PDF }));
  const a = await pub('POST', `/api/portal/dealer-apply/${link.token}`, { firm: 'Om Hardware', person: 'Om Prakash', phone: '98765 43210', gstin: '27AABCS1234F1ZR', address: 'Unit 4', city: 'Pune', pin: '411001',
    territory_id: id.area, monthly: 200000, bank: { holder: 'Om Hardware', acno: '12345678901', ifsc: 'SBIN0001234', bank: 'SBI' }, docs });
  assert.equal(a.status, 200, JSON.stringify(a.body)); assert.match(a.body.number, /^DAP\/0001$/);
  assert.equal((await pub('POST', `/api/portal/dealer-apply/${link.token}`, { firm: 'Om Again', phone: '9876543210' })).status, 409);
  const list = ok(await S.call('GET', '/api/dealer-applications')); id.app = list[0].id; assert.equal(list[0].docs, 3); assert.equal(list[0].flags, 0);
  const det = ok(await S.call('GET', `/api/dealer-applications/${id.app}`)); assert.ok(det.checks.every((x: any) => x.ok), JSON.stringify(det.checks)); assert.equal(det.pan, 'AABCS1234F');
  const f = await S.call('GET', `/api/dealer-applications/${id.app}/doc/${det.docs[0].id}`); assert.equal(f.status, 200); assert.equal(f.headers['content-type'], 'application/pdf');
  const ap = ok(await S.call('POST', `/api/dealer-applications/${id.app}/approve`, { credit_limit: 100000, credit_days: 30, salesman_id: id.ravi }));
  id.dealer = ap.dealer_id; id.dealL = ap.ledger_id;
  const l = (await S.db.query(`select l.gstin, l.credit_limit::float lim, l.contact->>'phone' phone, g.code from ledger l join account_group g on g.id = l.group_id where l.id = $1`, [id.dealL])).rows[0];
  assert.deepEqual(l, { gstin: '27AABCS1234F1ZR', lim: 100000, phone: '9876543210', code: 'sd' });
  assert.equal((await S.db.query(`select territory_id from dms_dealer_area where dealer_id = $1`, [id.dealer])).rows[0].territory_id, id.area);
  assert.equal((await S.call('POST', `/api/dealer-applications/${id.app}/approve`, {})).status, 409);
  // a second firm with a mistyped GSTIN and only the PAN: checks flag both; approval needs override and a note
  const b2 = await pub('POST', `/api/portal/dealer-apply/${link.token}`, { firm: 'Sai Traders', phone: '9123456780', gstin: '27AABCS1234F1Z5', docs: [docs[1]] }); assert.equal(b2.status, 200);
  const id2 = ok(await S.call('GET', '/api/dealer-applications')).find((x: any) => x.number === b2.body.number).id;
  const c2 = ok(await S.call('GET', `/api/dealer-applications/${id2}`)); assert.deepEqual(c2.checks.filter((x: any) => !x.ok).map((x: any) => x.key).sort(), ['docs', 'gstin']);
  assert.equal((await S.call('POST', `/api/dealer-applications/${id2}/approve`, {})).status, 422);
  assert.equal((await S.call('POST', `/api/dealer-applications/${id2}/reject`, {})).status, 400);
  ok(await S.call('POST', `/api/dealer-applications/${id2}/reject`, { reason: 'GSTIN does not pass the check' }));
  ok(await S.call('DELETE', '/api/dealer-apply-link')); assert.equal((await pub('GET', `/api/portal/dealer-apply/${link.token}`)).status, 404);
});

test('dms.targets: dealer and territory targets against primary billing and secondary sales; copy to next month', async () => {
  id.inv1 = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: T, party_id: id.dealL, lines: [{ item_id: id.paint, qty: 10, rate: 2000 }] })).id;
  ok(await S.call('POST', `/api/dealers/${id.dealer}/sales`, { date: T, retailer: 'Shop A', lines: [{ item_id: id.paint, qty: 4, value: 9000 }] }));
  ok(await S.call('PUT', '/api/dms/targets', { month: M, rows: [{ dealer_id: id.dealer, primary_value: 40000, secondary_value: 20000 }, { territory_id: id.zone, primary_value: 100000 }] }));
  const t = ok(await S.call('GET', `/api/dms/targets?month=${M}`)); const d = t.dealers.find((x: any) => x.dealer_id === id.dealer);
  assert.deepEqual([d.primary, d.secondary, d.t_primary, d.pct], [20000, 9000, 40000, 50]);
  const z = t.territories.find((x: any) => x.id === id.zone), a = t.territories.find((x: any) => x.id === id.area);
  assert.deepEqual([z.primary, z.t_primary, z.own_target, z.pct, z.dealers], [20000, 100000, true, 20, 1]); assert.deepEqual([a.t_primary, a.own_target, a.manager], [40000, false, 'Ravi']);
  assert.equal((await S.call('DELETE', `/api/dms/territories/${id.area}`)).status, 409);
  const next = new Date(Date.UTC(+M.slice(0, 4), +M.slice(5, 7), 1)).toISOString().slice(0, 7);
  assert.equal(ok(await S.call('POST', '/api/dms/targets/copy', { month: next, growth_pct: 10 })).rows, 2);
  assert.equal((await S.call('POST', '/api/dms/targets/copy', { month: next })).status, 409);
  assert.equal(ok(await S.call('GET', `/api/dms/targets?month=${next}`)).dealers.find((x: any) => x.dealer_id === id.dealer).t_primary, 44000);
  ok(await S.call('PUT', '/api/dms/dealer-area', { dealer_id: id.dealer, territory_id: id.region }));
  assert.equal((await S.db.query(`select territory from dealer where id = $1`, [id.dealer])).rows[0].territory, 'Odisha');
});

test('dms.returns: dealer asks on the link, office approves, credit notes are made against the newest invoices first', async () => {
  const tok = ok(await S.call('POST', `/api/dealers/${id.dealer}/link`, {})).token;
  id.inv2 = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: T, party_id: id.dealL, lines: [{ item_id: id.paint, qty: 5, rate: 2000 }, { item_id: id.primer, qty: 2, rate: 800 }] })).id;
  assert.equal((await pub('POST', `/api/portal/dealer/${tok}/return`, { lines: [] })).status, 400);
  const r = await pub('POST', `/api/portal/dealer/${tok}/return`, { lines: [{ item_id: id.paint, qty: 7, reason: 'damaged' }], note: 'Dented tins' }); assert.equal(r.status, 200); assert.equal(r.body.number, 'DR/0001');
  const rid = ok(await S.call('GET', '/api/dealer-returns'))[0].id;
  assert.equal((await S.call('POST', `/api/dealer-returns/${rid}/credit`, {})).status, 409);    // not approved yet
  ok(await S.call('POST', `/api/dealer-returns/${rid}/approve`, {}));
  const plan = ok(await S.call('GET', `/api/dealer-returns/${rid}/plan`)); assert.equal(plan.plans.length, 2); assert.deepEqual(plan.plans.map((p: any) => p.lines[0].qty), [5, 2]);
  const cr = ok(await S.call('POST', `/api/dealer-returns/${rid}/credit`, {})); assert.equal(cr.notes.length, 2);
  const back = (await S.db.query(`select sum(vi.qty)::float q from voucher_item vi join voucher v on v.id = vi.voucher_id where v.doc->'against'->>'id' in ($1, $2) and v.status = 'posted'`, [id.inv1, id.inv2])).rows[0].q; assert.equal(back, 7);
  // more than ever billed: refused at credit time
  const big = ok(await S.call('POST', '/api/dealer-returns', { dealer_id: id.dealer, lines: [{ item_id: id.paint, qty: 100, reason: 'excess' }] }));
  ok(await S.call('POST', `/api/dealer-returns/${big.id}/approve`, {})); const e = await S.call('POST', `/api/dealer-returns/${big.id}/credit`, {}); assert.equal(e.status, 409); assert.match(e.body.error, /Wall Paint 20L 92/);
  assert.equal((await S.call('POST', `/api/dealer-returns/${big.id}/reject`, {})).status, 409);
  id.tok = tok;
});

test('dms.payments: dealer reports a payment on the link; office books it as a receipt against the oldest bills; account page', async () => {
  const tok = id.tok;
  assert.equal((await pub('POST', `/api/portal/dealer/${tok}/payment`, { amount: 5000, mode: 'neft' })).status, 400);   // UTR needed
  const p = await pub('POST', `/api/portal/dealer/${tok}/payment`, { amount: 30000, mode: 'neft', utr: 'sbin 1234 5678', date: T }); assert.equal(p.status, 200);
  assert.equal((await pub('POST', `/api/portal/dealer/${tok}/payment`, { amount: 30000, mode: 'neft', utr: 'SBIN12345678' })).status, 409);
  const pid = ok(await S.call('GET', '/api/dealer-payments'))[0].id;
  const plan = ok(await S.call('GET', `/api/dealer-payments/${pid}/plan`)); assert.equal(plan.refs[0].ref_type, 'against');
  assert.equal((await S.call('POST', `/api/dealer-payments/${pid}/book`, { bank_ledger_id: id.dealL })).status, 400);
  const b = ok(await S.call('POST', `/api/dealer-payments/${pid}/book`, { bank_ledger_id: id.bank })); assert.ok(b.voucher);
  assert.equal(b.refs.reduce((a: number, r: any) => a + r.amount, 0), 30000);
  assert.equal((await S.call('POST', `/api/dealer-payments/${pid}/book`, { bank_ledger_id: id.bank })).status, 409);
  const acc = await pub('GET', `/api/portal/dealer/${tok}/account`); assert.equal(acc.status, 200);
  const s = acc.body.statement; assert.ok(s.rows.length >= 4); assert.equal(s.closing, s.rows[s.rows.length - 1].balance);
  const bal = (await S.db.query(`select sum(dr - cr)::float v from book_line where ledger_id = $1`, [id.dealL])).rows[0].v; assert.equal(s.closing, Math.round(bal * 100) / 100);
  assert.equal(acc.body.payments[0].status, 'booked'); assert.equal(acc.body.returns.length, 2);
  const sum = ok(await S.call('GET', '/api/dms/more-summary')); assert.deepEqual([sum.apps, sum.pays, sum.territories], [0, 0, 3]);
  assert.equal((await pub('GET', `/api/portal/dealer/${'x'.repeat(32)}/account`)).status, 404);
});
