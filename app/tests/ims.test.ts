// GST-03 IMS: accept, reject or keep pending each supplier document; suggestions from the match with the books; rejected bills still in the books are flagged.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const it = (txval: number) => [{ rt: 18, txval, igst: 0, cgst: txval * 0.09, sgst: txval * 0.09, cess: 0 }];

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  id.kaj = ok(await S.call('POST', '/api/ledgers', { name: 'Kajaria Depot', group_id: await S.group('sc'), gstin: '27AAACK1234Q1ZD' })).id;
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile', hsn: '690721', uqc: 'BOX', gst_rate: 18 })).id;
  const bill = (ref: string, qty: number) => S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-05-10', ref_no: ref, party_id: id.kaj, lines: [{ item_id: id.tile, qty, rate: 500 }] }).then(ok);
  await bill('KD-1', 20); await bill('KD-2', 10); await bill('KD-3', 4);
  ok(await S.call('POST', '/api/gst/gstr2b', { period: '2026-05', data: { data: { gstin: '27AABCS1234F1Z5', rtnprd: '052026', docdata: { b2b: [{ ctin: '27AAACK1234Q1ZD', trdnm: 'KAJARIA DEPOT', inv: [
    { inum: 'KD-1', dt: '10-05-2026', val: 11800, items: it(10000) },       // matches
    { inum: 'KD-2', dt: '10-05-2026', val: 6490, items: it(5500) },         // value differs
    { inum: 'KD-3', dt: '10-05-2026', val: 2360, items: it(2000) },         // matches, but we will reject it
    { inum: 'KD-9', dt: '12-05-2026', val: 1180, items: it(1000) }] }] } } } }));   // not in our books
});
after(async () => { await S.done(); });

test('gst.ims: each supplier document gets a suggested action; no action counts as accepted', async () => {
  const r = ok(await S.call('GET', '/api/gst/ims?period=2026-05'));
  const by = (no: string) => r.rows.find((x: any) => x.no === no);
  assert.deepEqual(['KD-1', 'KD-2', 'KD-9'].map(n => by(n).suggest.action), ['accept', 'pending', 'pending']);
  assert.match(by('KD-2').suggest.why, /differs/); assert.equal(by('KD-9').book, null);
  assert.deepEqual([r.counts.all, r.counts.none, r.itc.accepted], [4, 4, 1800 + 990 + 360 + 180]);
});

test('gst.ims: actions are saved; reject needs a reason; a rejected bill still in the books is flagged on GQ01', async () => {
  const k = (r: any, no: string) => r.rows.find((x: any) => x.no === no).key;
  let r = ok(await S.call('GET', '/api/gst/ims?period=2026-05'));
  const bad = await S.call('POST', '/api/gst/ims', { period: '2026-05', actions: [{ key: k(r, 'KD-9'), action: 'reject' }] });
  assert.equal(bad.status, 400); assert.match(bad.body.error, /reason/);
  r = ok(await S.call('POST', '/api/gst/ims', { period: '2026-05', actions: [{ key: k(r, 'KD-1'), action: 'accept' }, { key: k(r, 'KD-2'), action: 'pending' },
    { key: k(r, 'KD-9'), action: 'reject', reason: 'Not ordered' }, { key: k(r, 'KD-3'), action: 'reject', reason: 'Goods returned in full' }] }));
  assert.deepEqual([r.counts.accept, r.counts.pending, r.counts.reject, r.itc.accepted, r.itc.rejected, r.itc.pending], [1, 1, 2, 1800, 360 + 180, 990]);
  const g = ok(await S.call('GET', '/api/gst/checks?period=2026-05')).checks.find((x: any) => x.code === 'ims_rejected').rows;
  assert.equal(g.length, 1); assert.match(g[0].detail, /KD-3.*Goods returned/);
  // Clearing an action goes back to deemed accepted.
  r = ok(await S.call('POST', '/api/gst/ims', { period: '2026-05', actions: [{ key: k(r, 'KD-3'), action: null }] }));
  assert.equal(r.rows.find((x: any) => x.no === 'KD-3').action, null);
});
