// GST-07 Composition dealer: bills of supply without tax and within the state only, purchase tax as cost, CMP-08 at the rule 7 rate plus reverse charge.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const tb = async () => { const t = ok(await S.call('GET', '/api/reports/trial-balance?from=2026-04-01&to=2026-06-30')); return (n: string) => t.ledgers.find((l: any) => l.ledger === n)?.closing ?? 0; };

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01', reg_type: 'composition' }));
  const mk = async (k: string, b: any) => (id[k] = ok(await S.call('POST', '/api/ledgers', b)).id);
  await mk('sup', { name: 'Kajaria Depot', group_id: await S.group('sc'), gstin: '27AAACK1234Q1ZD', is_bill_wise: true });
  await mk('cus', { name: 'Ravi Builders', group_id: await S.group('sd'), state_code: '27' });
  await mk('far', { name: 'Goa Homes', group_id: await S.group('sd'), state_code: '30' });
  await mk('gta', { name: 'Sai Roadlines', group_id: await S.group('sc'), state_code: '27' });
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile', hsn: '690721', uqc: 'BOX', gst_rate: 18 })).id;
  id.sand = ok(await S.call('POST', '/api/items', { name: 'River Sand (exempt for the test)', hsn: '250510', uqc: 'TON', gst_rate: 0 })).id;
  id.trans = ok(await S.call('POST', '/api/items', { name: 'Goods Transport', hsn: '996511', uqc: 'OTH', gst_rate: 5, is_service: true, rcm: true })).id;
});
after(async () => { await S.done(); });

test('gst.composition: purchases carry GST as cost; sales are bills of supply without tax, within the state only', async () => {
  const p = ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-04-05', ref_no: 'KD-1', party_id: id.sup, lines: [{ item_id: id.tile, qty: 100, rate: 400 }, { item_id: id.sand, qty: 10, rate: 1000 }] }));
  assert.equal(p.total, 40000 + 7200 + 10000);
  let bal = await tb(); assert.deepEqual([bal('Purchase'), bal('Input CGST'), bal('Input SGST')], [57200, 0, 0]);
  const s = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-10', party_id: id.cus, lines: [{ item_id: id.tile, qty: 50, rate: 600 }, { item_id: id.sand, qty: 5, rate: 1500 }] }));
  assert.equal(s.total, 37500);
  const v = ok(await S.call('GET', `/api/invoices/${s.id}`)); assert.equal(v.doc.kind, 'bill_of_supply');
  assert.deepEqual(v.lines.map((l: any) => [l.gst_rate, l.cgst]), [[18, 0], [0, 0]]);
  const far = await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-11', party_id: id.far, lines: [{ item_id: id.tile, qty: 1, rate: 600 }] });
  assert.equal(far.status, 400); assert.match(far.body.error, /another state/);
  // A sales return of a bill of supply carries no tax either.
  const ret = ok(await S.call('POST', '/api/returns', { against_id: s.id, date: '2026-05-20', reason: 'Broken', lines: [{ line_no: 1, qty: 5 }] }));
  assert.equal(ret.total, 3000);
  bal = await tb(); assert.equal(bal('Output CGST'), 0);
});

test('gst.composition: CMP-08 taxes the turnover at the category rate and adds reverse-charge tax; GSTR-1 is not for this dealer', async () => {
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-06-02', ref_no: 'SR-9', party_id: id.gta, lines: [{ item_id: id.trans, qty: 1, rate: 2000 }] }));
  let r = ok(await S.call('GET', '/api/gst/cmp08?quarter=2026-04'));
  assert.deepEqual([r.from, r.to, r.due, r.category, r.rate], ['2026-04-01', '2026-06-30', '2026-07-18', 'trader', 1]);
  assert.deepEqual(r.turnover, { taxable: 30000 - 3000, exempt: 7500, base: 27000, documents: 2 });   // trader: taxable supplies only
  assert.deepEqual(r.table3.outward, { value: 34500, igst: 0, cgst: 135, sgst: 135, cess: 0 });
  assert.deepEqual(r.table3.rcm, { value: 2000, igst: 0, cgst: 50, sgst: 50, cess: 0 });
  assert.equal(r.table3.total, 370);
  ok(await S.call('PUT', '/api/settings/gst.composition_category', { value: 'manufacturer' }));
  r = ok(await S.call('GET', '/api/gst/cmp08?quarter=2026-04')); assert.deepEqual([r.turnover.base, r.table3.outward.cgst], [34500, 172.5]);
  assert.equal((await S.call('GET', '/api/gst/gstr1?period=2026-05')).status, 400);
  assert.equal((await S.call('GET', '/api/gst/cmp08?quarter=2026-05')).status, 400);
  const x = ok(await S.call('POST', '/api/gst/cmp08/post', { quarter: '2026-04' }));
  assert.equal(x.total, 445);
  const bal = await tb();
  assert.deepEqual([bal('Composition Tax'), bal('CGST Payable (RCM)'), bal('SGST Payable (RCM)'), bal('GST Payable')], [345, 0, 0, -445]);
  assert.equal((await S.call('POST', '/api/gst/cmp08/post', { quarter: '2026-04' })).status, 409);
  assert.equal(ok(await S.call('GET', '/api/gst/cmp08?quarter=2026-04')).posted.number, x.number);
});
