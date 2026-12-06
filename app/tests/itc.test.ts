// ITC: blocked credit (section 17(5)) goes into cost; GSTR-3B shows it in 4(A) and reverses it in 4(B)(1); the ITC register flags bills missing from 2B and unpaid after 180 days.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const v: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  const mk = async (k: string, name: string, gstin: string) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group('sc'), gstin, is_bill_wise: true })).id; };
  await mk('kaj', 'Kajaria Depot Pune', '27AAACK1234Q1Z1'); await mk('caf', 'Shree Caterers', '27AAACC1234Q1Z9');
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile', hsn: '690721', uqc: 'BOX', gst_rate: 18 })).id;
  id.gift = ok(await S.call('POST', '/api/items', { name: 'Diwali Gift Hamper', hsn: '210690', uqc: 'NOS', gst_rate: 18, itc_type: 'blocked' })).id;
  v.tile = ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-05-10', ref_no: 'KD-1', party_id: id.kaj, lines: [{ item_id: id.tile, qty: 20, rate: 500 }] }));
  v.gift = ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-05-12', ref_no: 'SC-7', party_id: id.caf, lines: [{ item_id: id.gift, qty: 10, rate: 1000 }] }));
  v.old = ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-04-02', ref_no: 'KD-0', party_id: id.kaj, lines: [{ item_id: id.tile, qty: 2, rate: 500 }] }));
});
after(async () => { await S.done(); });

test('gst.itc: blocked credit is added to the cost of the goods, not to input tax', async () => {
  const tb = ok(await S.call('GET', '/api/reports/trial-balance?from=2026-04-01&to=2026-05-31'));
  const bal = (n: string) => tb.ledgers.find((l: any) => l.ledger === n)?.closing ?? 0;
  assert.deepEqual([bal('Input CGST'), bal('Input SGST')], [990, 990]);  // tiles only: 9% of 11,000
  assert.equal(bal('Purchase'), 11000 + 11800);                          // hamper at 10,000 + 1,800 GST
  const s = ok(await S.call('GET', '/api/stock/summary?to=2026-05-31')).rows.find((r: any) => r.name === 'Diwali Gift Hamper');
  assert.deepEqual([s.qty, s.value], [10, 11800]);
  // Returning 2 hampers takes the cost (with its tax) back out of purchases.
  ok(await S.call('POST', '/api/returns', { against_id: v.gift.id, date: '2026-05-14', reason: 'Damaged', lines: [{ line_no: 1, qty: 2 }] }));
  const tb2 = ok(await S.call('GET', '/api/reports/trial-balance?from=2026-04-01&to=2026-05-31'));
  const b2 = (n: string) => tb2.ledgers.find((l: any) => l.ledger === n)?.closing ?? 0;
  assert.deepEqual([b2('Purchase'), b2('Input CGST')], [11000 + 9440, 990]);
});

test('gst.itc: GSTR-3B reports blocked credit in 4(A) and reverses it in 4(B)(1); books still tie', async () => {
  const r = ok(await S.call('GET', '/api/gst/gstr3b?period=2026-05'));
  assert.deepEqual([r.t4.availed.camt, r.t4.reversed[0].camt, r.t4.net.camt], [900 + 720, 720, 900]);
  assert.equal(r.books.itcDiff, 0);
});

test('gst.itc: the register shows credit by type, 2B status and bills unpaid after 180 days', async () => {
  ok(await S.call('POST', '/api/gst/gstr2b', { period: '2026-05', data: { data: { gstin: '27AABCS1234F1Z5', rtnprd: '052026', docdata: { b2b: [
    { ctin: '27AAACK1234Q1Z1', inv: [{ inum: 'KD-1', dt: '10-05-2026', val: 11800, items: [{ rt: 18, txval: 10000, cgst: 900, sgst: 900 }] }] }] } } } }));
  const r = ok(await S.call('GET', '/api/gst/itc-register?from=2026-04-01&to=2026-05-31&as_on=2026-11-15'));
  const by = (n: string) => r.rows.find((x: any) => x.no === n);
  assert.equal(by('KD-1').in2b, true); assert.equal(by('SC-7').in2b, false); assert.equal(by('KD-0').in2b, false);
  assert.deepEqual(by('SC-7').blocked, { iamt: 0, camt: 900, samt: 900, csamt: 0 }); assert.equal(by('SC-7').eligible.camt, 0);
  assert.equal(by('KD-0').rule37, true); assert.equal(by('KD-0').days, 227);       // 2 Apr to 15 Nov, unpaid
  assert.equal(by('KD-1').rule37, true); assert.equal(by('KD-1').days, 189);
  assert.deepEqual(r.totals.rule37, { iamt: 0, camt: 990, samt: 990, csamt: 0 });
  assert.deepEqual([r.totals.inputs.camt, r.totals.blocked.camt], [990, 720]);
  assert.equal(r.counts.notIn2b, 2);
});
