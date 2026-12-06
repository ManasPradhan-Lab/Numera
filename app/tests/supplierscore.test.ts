// AI-08 Supplier scores: from imported GSTR-2B, how reliably each supplier's bills reach 2B, and credit at risk.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const bill = (party: string, ref: string, qty: number, date = '2026-05-10') => S.call('POST', '/api/invoices', { kind: 'purchase', date, ref_no: ref, party_id: id[party], lines: [{ item_id: id.tile, qty, rate: 500 }] }).then(ok);
const it = (txval: number, igst = 0) => [{ rt: 18, txval, igst, cgst: igst ? 0 : txval * 0.09, sgst: igst ? 0 : txval * 0.09, cess: 0 }];
before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  const mk = async (k: string, name: string, gstin: string) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group('sc'), gstin })).id; };
  await mk('kaj', 'Kajaria Depot Pune', '27AAACK1234Q1ZD'); await mk('gran', 'Karnataka Granites', '27AAPFU0939F1ZV'); await mk('som', 'Somany Agencies', '27AAACP1234Q1Z8');
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile', hsn: '690721', uqc: 'BOX', gst_rate: 18 })).id;
  await bill('som', 'SA/88', 4, '2026-04-20');      // reported a month late
  await bill('kaj', 'KD/2026/0012', 20);            // reported
  await bill('kaj', 'KD/2026/0015', 6);             // never reported: 3,000 + 540
  await bill('gran', 'G-9', 10);                    // reported with a different tax
  ok(await S.call('POST', '/api/gst/gstr2b', { period: '2026-05', data: { data: { gstin: '27AABCS1234F1Z5', rtnprd: '052026', docdata: { b2b: [
    { ctin: '27AAACK1234Q1ZD', inv: [{ inum: 'KD-2026-12', dt: '10-05-2026', val: 11800, rev: 'N', itcavl: 'Y', items: it(10000) }] },
    { ctin: '27AAPFU0939F1ZV', inv: [{ inum: 'G-9', dt: '10-05-2026', val: 5800, rev: 'N', itcavl: 'Y', items: it(4900) }] },
    { ctin: '27AAACP1234Q1Z8', inv: [{ inum: 'SA/88', dt: '20-04-2026', val: 2360, rev: 'N', itcavl: 'Y', items: it(2000) }] }] } } } }));
});
after(async () => { await S.done(); });

test('supplierscore: reported, late, different and missing bills give the score and credit at risk', async () => {
  const r = ok(await S.call('GET', '/api/suppliers/scores'));
  assert.equal(r.covered, '2026-05');
  const by = (n: string) => r.scores.find((s: any) => s.name === n);
  const k = by('Kajaria Depot Pune');
  assert.deepEqual([k.due, k.reported, k.atRisk, k.grade, k.score], [2, 1, 540, 'B', 80]);
  assert.deepEqual(k.atRiskBills.map((b: any) => b.no), ['KD/2026/0015']);
  const g = by('Karnataka Granites'); assert.equal(g.mismatches, 1); assert.equal(g.score, 95); assert.equal(g.grade, 'A');
  const s = by('Somany Agencies'); assert.equal(s.late, 1); assert.equal(s.avgDelay, 1); assert.equal(s.score, 95);
  assert.equal(r.scores[0].name, 'Kajaria Depot Pune');    // lowest first
  // One supplier, as the payment screen asks before paying.
  const one = ok(await S.call('GET', `/api/suppliers/${id.kaj}/score`));
  assert.equal(one.score.atRisk, 540);
});
