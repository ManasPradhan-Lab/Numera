// MFG-07 quality checks: plans, pending receipts and production, inspection with rejection to Rejected Stock, rates.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => {
  S = await signedIn('owner');
  const item = async (k: string, name: string, uqc: string) => { id[k] = ok(await S.call('POST', '/api/items', { name, hsn: '6810', uqc, gst_rate: 18 })).id; };
  await item('cem', 'QC Cement', 'BAG'); await item('blk', 'QC Block', 'NOS');
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'QC Cement Dealer', group_id: await S.group('sc') })).id;
  d.bom = ok(await S.call('POST', '/api/boms', { name: 'QC Block BOM', item_id: id.blk, output_qty: 100, lines: [{ item_id: id.cem, qty: 2 }] }));
});
after(async () => { await S.done(); });

test('quality: plan validation', async () => {
  assert.equal((await S.call('PUT', `/api/qc/plans/${id.cem}`, { parameters: [] })).status, 400);
  assert.equal((await S.call('PUT', `/api/qc/plans/${id.cem}`, { parameters: [{ name: 'Moisture', min: 5, max: 2 }] })).status, 400);
  assert.equal((await S.call('PUT', `/api/qc/plans/${id.cem}`, { parameters: [{ name: 'Moisture' }] })).status, 400);
  ok(await S.call('PUT', `/api/qc/plans/${id.cem}`, { sample_pct: 10, parameters: [{ name: 'Setting time', min: 30, max: 600, unit: 'min' }, { name: 'Bags sealed', check: true }] }));
  ok(await S.call('PUT', `/api/qc/plans/${id.blk}`, { on_receipt: false, on_production: true, parameters: [{ name: 'Strength', min: 3.5, unit: 'N/mm2' }] }));
  assert.equal(ok(await S.call('GET', '/api/qc/plans')).filter((p: any) => [id.cem, id.blk].includes(p.item_id)).length, 2);
});

test('quality: receipt inspected, part rejected to Rejected Stock; production lot passes; rates by supplier', async () => {
  const bill = ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-08-01', party_id: id.sup, ref_no: 'QC-1', lines: [{ item_id: id.cem, qty: 100, rate: 400 }] }));
  const p = ok(await S.call('GET', '/api/qc/pending?from=2026-08-01')).find((x: any) => x.item_id === id.cem);
  assert.equal(p.source_id, bill.id); assert.equal(p.qty, 100); assert.equal(p.sample, 10); assert.equal(p.party, 'QC Cement Dealer');
  const base = { date: '2026-08-02', source_id: bill.id, item_id: id.cem };
  // result outside limits with nothing rejected needs a reason
  assert.equal((await S.call('POST', '/api/qc/inspections', { ...base, results: [{ name: 'Setting time', value: 20 }, { name: 'Bags sealed', ok: true }] })).status, 400);
  assert.equal((await S.call('POST', '/api/qc/inspections', { ...base, results: [{ name: 'Bags sealed', ok: true }] })).status, 400);
  const q = ok(await S.call('POST', '/api/qc/inspections', { ...base, qty_rejected: 8, reason: 'Torn bags, lumps', results: [{ name: 'Setting time', value: 45 }, { name: 'Bags sealed', ok: false }] }));
  assert.equal(q.verdict, 'fail'); assert.equal(q.outcome, 'part'); assert.ok(q.transfer_no);
  assert.equal((await S.call('POST', '/api/qc/inspections', base)).status, 409);
  const st = ok(await S.call('GET', '/api/stock/summary?to=2026-08-31'));
  const rows = Array.isArray(st) ? st : st.rows; assert.equal(rows.find((x: any) => x.item_id === id.cem).qty, 100);   // still in stock, only moved
  // production lot
  const j = ok(await S.call('POST', '/api/stock/journals', { date: '2026-08-03', bom_id: d.bom.id, consume: [{ item_id: id.cem, qty: 20 }], produce: [{ item_id: id.blk, qty: 1000 }] }));
  const pp = ok(await S.call('GET', '/api/qc/pending?from=2026-08-01'));
  assert.ok(pp.some((x: any) => x.source_id === j.id && x.stage === 'production'));
  assert.equal(pp.some((x: any) => x.item_id === id.cem), false);
  const q2 = ok(await S.call('POST', '/api/qc/inspections', { date: '2026-08-04', source_id: j.id, item_id: id.blk, qty_inspected: 10, results: [{ name: 'Strength', value: 4.1 }] }));
  assert.equal(q2.verdict, 'pass'); assert.equal(q2.outcome, 'accepted');
  const s = ok(await S.call('GET', '/api/qc/summary?from=2026-08-01&to=2026-08-31'));
  const sup = s.suppliers.find((x: any) => x.name === 'QC Cement Dealer'); assert.equal(sup.received, 100); assert.equal(sup.rejected, 8); assert.equal(sup.rate, 8);
  assert.equal(s.suppliers.find((x: any) => x.name === 'Own production').rejected, 0);
  // cancelling the inspection undoes the rejection transfer and puts the receipt back in the queue
  const list = ok(await S.call('GET', '/api/qc/inspections?from=2026-08-01&to=2026-08-31'));
  ok(await S.call('POST', `/api/qc/inspections/${list.find((x: any) => x.number === q.number).id}/cancel`, { reason: 'Entered wrongly' }));
  assert.ok(ok(await S.call('GET', '/api/qc/pending?from=2026-08-01')).some((x: any) => x.source_id === bill.id));
});
