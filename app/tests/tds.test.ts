// TDS-01/04/05/06 and TDS-02: TDS on bills (section 393) and TCS on sales (section 394), yearly limits per party with
// catch-up, higher rate without PAN, lower deduction certificates, edits and cancellations.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const bill = (party: string, ref: string, date: string, rate: number, extra: any = {}) =>
  S.call('POST', '/api/invoices', { kind: 'purchase', date, ref_no: ref, party_id: id[party], lines: [{ item_id: id.svc, qty: 1, rate }], ...extra }).then(ok);
const tdsOf = async (vid: string) => (await S.db.query(`select nature, pay_code, base::float base, rate::float rate, tax::float tax, reason from tds_entry where voucher_id = $1`, [vid])).rows[0];
const lines = async (vid: string) => (await S.db.query(`select l.name, vl.dr::float dr, vl.cr::float cr from voucher_line vl join ledger l on l.id = vl.ledger_id where vl.voucher_id = $1 order by l.name`, [vid])).rows;

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01' }));
  const sc = await S.group('sc'), sd = await S.group('sd');
  id.kale = ok(await S.call('POST', '/api/ledgers', { name: 'Kale Labour Contractor', group_id: sc, pan: 'ABCPK1234D', gst_treatment: 'unregistered', state_code: '27', tds_section: 'contract', is_bill_wise: true })).id;
  id.nopan = ok(await S.call('POST', '/api/ledgers', { name: 'Ravi Designs', group_id: sc, gst_treatment: 'unregistered', state_code: '27', tds_section: 'professional' })).id;
  id.ca = ok(await S.call('POST', '/api/ledgers', { name: 'Joshi and Co', group_id: sc, gstin: '27AAPFU0939F1ZV', tds_section: 'professional' })).id;
  id.scrap = ok(await S.call('POST', '/api/ledgers', { name: 'Metal Scrap Buyers', group_id: sd, gstin: '27AAACC1234Q1ZL', tcs_code: 'scrap' })).id;
  id.svc = ok(await S.call('POST', '/api/items', { name: 'Services', hsn: '998519', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
  id.scr = ok(await S.call('POST', '/api/items', { name: 'MS Scrap', hsn: '720449', uqc: 'KGS', gst_rate: 18 })).id;
  id.dealer = ok(await S.call('POST', '/api/ledgers', { name: 'Scrap Dealer', group_id: sc, gstin: '27AAACK1234Q1ZD' })).id;
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-04-10', ref_no: 'SD-1', party_id: id.dealer, lines: [{ item_id: id.scr, qty: 1000, rate: 80 }] }));
  const bad = await S.call('POST', '/api/ledgers', { name: 'Bad Nature', group_id: sc, tds_section: '194C' });
  assert.equal(bad.status, 400);
});
after(async () => { await S.done(); });

test('tds.contract: nothing below ₹30,000 a bill and ₹1 lakh a year; then 1% for an individual, with earlier bills caught up', async () => {
  const a = await bill('kale', 'K-1', '2026-05-05', 25000), b = await bill('kale', 'K-2', '2026-05-20', 20000);
  assert.deepEqual([(await tdsOf(a.id)).tax, (await tdsOf(b.id)).reason], [0, 'below_limit']);
  const c = await bill('kale', 'K-3', '2026-06-05', 40000);                 // over ₹30,000 in one bill: on this bill only
  assert.deepEqual(await tdsOf(c.id), { nature: 'contract', pay_code: '1023', base: 40000, rate: 1, tax: 400, reason: 'normal' });
  const d = await bill('kale', 'K-4', '2026-06-25', 20000);                 // year 1,05,000: crosses ₹1 lakh, catches up K-1 and K-2
  assert.deepEqual(await tdsOf(d.id), { nature: 'contract', pay_code: '1023', base: 65000, rate: 1, tax: 650, reason: 'limit_crossed' });
  assert.deepEqual(await lines(d.id), [{ name: 'Kale Labour Contractor', dr: 0, cr: 19350 }, { name: 'Purchase', dr: 20000, cr: 0 }, { name: 'TDS Payable', dr: 0, cr: 650 }]);
  const e = await bill('kale', 'K-5', '2026-07-05', 10000);
  assert.deepEqual([(await tdsOf(e.id)).base, (await tdsOf(e.id)).tax], [10000, 100]);
  // Changing a bill leaves it out of the year's total while working it out again; cancelling drops it.
  ok(await S.call('PUT', `/api/invoices/${e.id}`, { kind: 'purchase', date: '2026-07-05', ref_no: 'K-5', party_id: id.kale, lines: [{ item_id: id.svc, qty: 1, rate: 12000 }] }));
  assert.equal((await tdsOf(e.id)).tax, 120);
  ok(await S.call('POST', `/api/vouchers/${e.id}/cancel`, { reason: 'Duplicate' }));
  const lim = ok(await S.call('GET', '/api/tds/limits?on=2026-07-31')).rows.find((x: any) => x.party === 'Kale Labour Contractor');
  assert.deepEqual([lim.paid, lim.tax, lim.crossed, lim.rate], [105000, 1050, true, 1]);
});

test('tds.nopan: without a PAN the rate is 20%; professional fees go on the value before GST', async () => {
  const a = await bill('nopan', 'R-1', '2026-05-10', 60000);
  assert.deepEqual(await tdsOf(a.id), { nature: 'professional', pay_code: '1027', base: 60000, rate: 20, tax: 12000, reason: 'no_pan' });
  const b = await bill('ca', 'J-1', '2026-05-10', 60000);                  // 60,000 + 18% GST: TDS 10% on 60,000
  assert.equal((await tdsOf(b.id)).tax, 6000);
  assert.equal((await lines(b.id)).find((x: any) => x.name === 'Joshi and Co').cr, 70800 - 6000);
  const none = await bill('ca', 'J-2', '2026-05-12', 1000, { tds: 'none' }); // left out on purpose
  assert.equal(await tdsOf(none.id), undefined);
});

test('tds.cert: a lower deduction certificate applies up to its amount, then the normal rate', async () => {
  const bad = await S.call('POST', '/api/tds/certs', { party_id: id.nopan, nature: 'professional', cert_no: 'X', rate: 2, valid_from: '2026-04-01', valid_to: '2027-03-31', limit_amount: 100000 });
  assert.equal(bad.status, 400); assert.match(bad.body.error, /PAN/);
  ok(await S.call('POST', '/api/tds/certs', { party_id: id.ca, nature: 'professional', cert_no: 'LDC2026AAPFU0939F', rate: 2, valid_from: '2026-06-01', valid_to: '2027-03-31', limit_amount: 100000 }));
  const a = await bill('ca', 'J-3', '2026-06-10', 80000), b = await bill('ca', 'J-4', '2026-06-20', 50000);
  assert.deepEqual([(await tdsOf(a.id)).tax, (await tdsOf(a.id)).reason], [1600, 'lower_cert']);
  assert.equal((await tdsOf(b.id)).tax, 20000 * 0.02 + 30000 * 0.10);
  const certs = ok(await S.call('GET', '/api/tds/certs'));
  assert.equal(certs[0].used, 100000);
  assert.equal((await S.call('DELETE', `/api/tds/certs/${certs[0].id}`)).status, 409);
});

test('tds.tcs: TCS on scrap sales at 2% of the invoice value; the register adds up both', async () => {
  const s = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-15', party_id: id.scrap, lines: [{ item_id: id.scr, qty: 1000, rate: 100 }] }));
  const e = (await S.db.query(`select base::float base, rate::float rate, tax::float tax, pay_code from tds_entry where voucher_id = $1 and kind = 'tcs'`, [s.id])).rows[0];
  assert.deepEqual(e, { base: 118000, rate: 2, tax: 2360, pay_code: '1073' });
  assert.equal((await lines(s.id)).find((x: any) => x.name === 'Metal Scrap Buyers').dr, 120360);
  const r = ok(await S.call('GET', '/api/tds/register?from=2026-04-01&to=2027-03-31'));
  assert.deepEqual([r.tds, r.tcs, r.no_pan], [400 + 650 + 12000 + 6000 + 1600 + 3400, 2360, 1]);
  assert.ok(r.summary.find((x: any) => x.nature === 'contract' && x.tax === 1050));
});

test('tds.goods: TDS on purchase of goods only when switched on, and only on the part above ₹50 lakh', async () => {
  id.mill = ok(await S.call('POST', '/api/ledgers', { name: 'Steel Mill', group_id: await S.group('sc'), gstin: '27AAACK1234Q1ZD', tds_section: 'goods' })).id;
  const a = await bill('mill', 'M-1', '2026-05-01', 4000000);
  assert.equal(await tdsOf(a.id), undefined);
  ok(await S.call('PUT', '/api/settings/tds.goods_purchase', { value: true }));
  const b = await bill('mill', 'M-2', '2026-05-02', 2000000);              // year 60 lakh with M-1: TDS on the 10 lakh above 50 lakh
  assert.deepEqual([(await tdsOf(b.id)).base, (await tdsOf(b.id)).tax, (await tdsOf(b.id)).reason, (await tdsOf(b.id)).pay_code], [1000000, 1000, 'limit_crossed', '1031']);
  const c = await bill('mill', 'M-3', '2026-05-03', 500000);
  assert.deepEqual([(await tdsOf(c.id)).base, (await tdsOf(c.id)).tax], [500000, 500]);
});
