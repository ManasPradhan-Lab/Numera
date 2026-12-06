// GSTR-2B match: the portal's 2B file uploaded for a month and matched to purchase bills by supplier GSTIN and bill number.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const v: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const bill = (party: string, ref: string, qty: number, date = '2026-05-10', extra: any = {}) => S.call('POST', '/api/invoices', { kind: 'purchase', date, ref_no: ref, party_id: id[party], lines: [{ item_id: id.tile, qty, rate: 500 }], ...extra }).then(ok);
const it = (txval: number, igst = 0) => [{ rt: 18, txval, igst, cgst: igst ? 0 : txval * 0.09, sgst: igst ? 0 : txval * 0.09, cess: 0 }];
const file = (prd: string, b2b: any[], cdnr: any[] = []) => ({ data: { gstin: '27AABCS1234F1Z5', rtnprd: prd, docdata: { b2b, cdnr } } });

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  const mk = async (k: string, name: string, gstin: string) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group('sc'), gstin })).id; };
  await mk('kaj', 'Kajaria Depot Pune', '27AAACK1234Q1Z1'); await mk('gran', 'Karnataka Granites', '29AAACG1234Q1Z3'); await mk('som', 'Somany Agencies', '27AAACS9999Q1Z2');
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile', hsn: '690721', uqc: 'BOX', gst_rate: 18 })).id;
  v.old = await bill('som', 'SA/88', 4, '2026-04-20');                        // April bill the supplier reports late
  v.a = await bill('kaj', 'KD/2026/0012', 20, '2026-05-10', { ref_date: '2026-05-08' }); // 10,000 + 1,800
  v.b = await bill('gran', 'G-9', 10);                                         // 5,000 + IGST 900
  v.c = await bill('kaj', 'KD/2026/0015', 6);                                  // not reported
  ok(await S.call('POST', '/api/returns', { against_id: v.a.id, date: '2026-05-20', reason: 'Cracked', lines: [{ line_no: 1, qty: 2 }] })); // 1,000 + 180
});
after(async () => { await S.done(); });

test('gst.gstr2b: upload checks the file; bills match by GSTIN and number, mismatches and missing ones are listed', async () => {
  const wrong = await S.call('POST', '/api/gst/gstr2b', { period: '2026-05', data: { data: { gstin: '29AAACG1234Q1Z3', docdata: { b2b: [] } } } });
  assert.equal(wrong.status, 400); assert.match(wrong.body.error, /not 27AABCS1234F1Z5/);
  assert.equal((await S.call('POST', '/api/gst/gstr2b', { period: '2026-05', data: { hello: 1 } })).status, 400);
  assert.equal((await S.call('POST', '/api/gst/gstr2b', { period: '2026-05', data: file('042026', []) })).status, 400);
  const r = ok(await S.call('POST', '/api/gst/gstr2b', { period: '2026-05', file_name: '2B_May.json', data: JSON.stringify(file('052026', [
    { ctin: '27AAACK1234Q1Z1', trdnm: 'KAJARIA DEPOT', inv: [{ inum: 'KD-2026-12', dt: '08-05-2026', val: 11800, rev: 'N', itcavl: 'Y', items: it(10000) }] },
    { ctin: '29AAACG1234Q1Z3', inv: [{ inum: 'G-9', dt: '10-05-2026', val: 5800, rev: 'N', itcavl: 'Y', items: it(5000, 850) }] },
    { ctin: '27AAACS9999Q1Z2', inv: [{ inum: 'SA/88', dt: '20-04-2026', val: 2360, rev: 'N', itcavl: 'Y', items: it(2000) }] },
    { ctin: '27AAACZ0000Q1Z0', inv: [{ inum: 'X-1', dt: '02-05-2026', val: 1180, rev: 'N', itcavl: 'N', rsn: 'POS', items: it(1000) }] },
  ], [{ ctin: '27AAACK1234Q1Z1', nt: [{ ntnum: 'CN-4', dt: '21-05-2026', typ: 'C', val: 1180, items: it(1000) }] }])) }));
  const by = (n: string) => r.rows.find((x: any) => (x.two?.no || x.book?.no) === n);
  assert.equal(by('KD-2026-12').status, 'Matched');           // 'KD/2026/0012' and 'KD-2026-12' are the same number
  assert.equal(by('KD-2026-12').book.number, v.a.number);
  assert.equal(by('G-9').status, 'Mismatch'); assert.match(by('G-9').why[0], /differs by ₹50.00/);
  assert.equal(by('SA/88').status, 'Matched');                // April bill reported in May's 2B
  assert.equal(by('X-1').status, 'In 2B only'); assert.match(by('X-1').why.join(), /not available \(POS\)/);
  assert.equal(by('CN-4').status, 'Matched'); assert.equal(by('CN-4').book.kind, 'debit_note');
  assert.equal(by('KD/2026/0015').status, 'In books only');
  assert.deepEqual(r.counts, { matched: 3, mismatch: 1, twoOnly: 1, booksOnly: 1 });
  assert.deepEqual(r.uploaded.count, 5);
  assert.deepEqual([r.itc.in2b.camt, r.itc.in2b.iamt], [900 + 180 - 90, 850]); // ITC available per 2B, net of the supplier's credit note
});

test('gst.gstr2b: a bill matched in one month is not shown as missing in the next', async () => {
  ok(await S.call('POST', '/api/gst/gstr2b', { period: '2026-06', data: file('062026', [{ ctin: '27AAACK1234Q1Z1', inv: [{ inum: 'KD/2026/0015', dt: '10-05-2026', val: 3540, rev: 'N', itcavl: 'Y', items: it(3000) }] }]) }));
  const jun = ok(await S.call('GET', '/api/gst/gstr2b?period=2026-06'));
  assert.deepEqual(jun.counts, { matched: 1, mismatch: 0, twoOnly: 0, booksOnly: 0 }); // G-9 and SA/88 were in May's 2B
  const may = ok(await S.call('GET', '/api/gst/gstr2b?period=2026-05'));
  assert.equal(may.counts.booksOnly, 0); // KD/2026/0015 is now reported in June
});
