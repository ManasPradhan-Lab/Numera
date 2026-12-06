// GST-08 GSTR-9 data: the year's outward supplies, credit availed and reversed, 2B comparison, tax paid and HSN summaries.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const it = (txval: number) => [{ rt: 18, txval, igst: 0, cgst: txval * 0.09, sgst: txval * 0.09, cess: 0 }];

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01' }));
  const L = async (k: string, b: any) => (id[k] = ok(await S.call('POST', '/api/ledgers', b)).id);
  await L('sup', { name: 'Kajaria Depot', group_id: await S.group('sc'), gstin: '27AAACK1234Q1ZD', is_bill_wise: true });
  await L('b2b', { name: 'Ravi Builders', group_id: await S.group('sd'), gstin: '27AAACC1234Q1ZL' });
  await L('b2c', { name: 'Walk-in', group_id: await S.group('sd'), state_code: '27' });
  await L('exp', { name: 'Gulf Tiles LLC', group_id: await S.group('sd'), gst_treatment: 'overseas', state_code: '97' });
  await L('caf', { name: 'Shree Caterers', group_id: await S.group('sc'), gstin: '27AAACR5055K1ZJ' });
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile', hsn: '690721', uqc: 'BOX', gst_rate: 18 })).id;
  id.gift = ok(await S.call('POST', '/api/items', { name: 'Diwali Gift Hamper', hsn: '210690', uqc: 'NOS', gst_rate: 18, itc_type: 'blocked' })).id;
  id.sand = ok(await S.call('POST', '/api/items', { name: 'River Sand', hsn: '250510', uqc: 'TON', gst_rate: 0 })).id;
  const inv = (kind: string, party: string, date: string, lines: any[], extra: any = {}) => S.call('POST', '/api/invoices', { kind, date, party_id: id[party], lines, ...extra }).then(ok);
  await inv('purchase', 'sup', '2026-04-05', [{ item_id: id.tile, qty: 200, rate: 400 }, { item_id: id.sand, qty: 10, rate: 1000 }], { ref_no: 'KD-1' });   // 80,000 + 14,400 credit
  await inv('purchase', 'caf', '2026-04-06', [{ item_id: id.gift, qty: 10, rate: 1000 }], { ref_no: 'SC-1' });                                         // 1,800 blocked
  await inv('sales', 'b2b', '2026-05-10', [{ item_id: id.tile, qty: 100, rate: 600 }]);           // 60,000 + 10,800
  await inv('sales', 'b2c', '2026-05-11', [{ item_id: id.tile, qty: 20, rate: 600 }]);            // 12,000 + 2,160
  await inv('sales', 'exp', '2026-05-12', [{ item_id: id.tile, qty: 10, rate: 600 }], { lut: true });   // 6,000 zero rated
  await inv('sales', 'b2c', '2026-05-13', [{ item_id: id.sand, qty: 5, rate: 1500 }]);            // 7,500 nil
  ok(await S.call('POST', '/api/gst/gstr2b', { period: '2026-04', data: { data: { gstin: '27AABCS1234F1ZR', rtnprd: '042026', docdata: { b2b: [{ ctin: '27AAACK1234Q1ZD', inv: [{ inum: 'KD-1', dt: '05-04-2026', val: 104400, items: it(80000) }] }] } } } }));
  ok(await S.call('POST', '/api/gst/gstr3b/setoff', { period: '2026-05' }));
});
after(async () => { await S.done(); });

test('gst.gstr9: outward tables 4 and 5 and turnover for the year', async () => {
  const r = ok(await S.call('GET', '/api/gst/gstr9?fy=2026-27'));
  const t = (tb: any[], no: string) => tb.find((x: any) => x.no === no);
  assert.deepEqual([t(r.t4, '4A').txval, t(r.t4, '4A').camt, t(r.t4, '4B').txval, t(r.t4, '4N').txval, t(r.t4, '4N').camt], [12000, 1080, 60000, 72000, 6480]);
  assert.deepEqual([t(r.t5, '5A').txval, t(r.t5, '5D').txval, t(r.t5, '5N').txval], [6000, 7500, 13500]);
  assert.equal(r.turnover, 85500);
  assert.equal((await S.call('GET', '/api/gst/gstr9?fy=2026')).status, 400);
});

test('gst.gstr9: credit availed, blocked reversal, 2B comparison, tax paid from the set-off, HSN tables', async () => {
  const r = ok(await S.call('GET', '/api/gst/gstr9?fy=2026-27'));
  const t = (tb: any[], no: string, i = 0) => tb.filter((x: any) => x.no === no)[i];
  assert.deepEqual([t(r.t6, '6A').camt, t(r.t6, '6B').camt, t(r.t6, '6O').camt, t(r.t6, '6J').camt], [7200 + 900, 7200 + 900, 8100, 0]);
  assert.deepEqual([t(r.t7, '7A').camt, t(r.t7, '7E').camt, t(r.t7, '7J').camt], [7200, 900, 0]);   // KD-1 still unpaid after 180 days (Rule 37)
  assert.deepEqual([t(r.t8, '8A').camt, t(r.t8, '8B').camt, t(r.t8, '8D').camt], [7200, 8100, -900]);
  const c9 = r.t9.find((x: any) => x.head === 'Central tax');
  assert.deepEqual([c9.payable, c9.settled, c9.itc_used, r.cash_paid], [6480, 6480, 6480, 0]);
  assert.deepEqual(r.t17.map((x: any) => [x.hsn, x.rt, x.txval]), [['250510', 0, 7500], ['690721', 18, 78000]]);
  assert.deepEqual(r.t18.map((x: any) => [x.hsn, x.txval]), [['210690', 10000], ['250510', 10000], ['690721', 80000]]);
  assert.deepEqual(r.months_2b, ['2026-04']);
});
