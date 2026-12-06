// GSTR-3B: outward supplies from GSTR-1, input tax from purchase bills, set-off in the Rule 88A order, and the set-off journal.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { setOff } from '../server/src/routes/gst.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const v: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const inv = (kind: string, party: string, lines: any[], extra: any = {}) => S.call('POST', '/api/invoices', { kind, date: '2026-05-10', party_id: id[party], lines, ...extra }).then(ok);
const pick = (r: any) => [r.iamt, r.camt, r.samt];

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('mum', 'Patil Constructions', 'sd', { gstin: '27AAACP1234Q1Z5' });
  await mk('blr', 'Hegde Builders', 'sd', { gstin: '29AAACH4321R1Z2' });
  await mk('guj', 'Shah Walk-in', 'sd', { state_code: '24', gst_treatment: 'unregistered' });
  await mk('uae', 'Gulf Tiles LLC', 'sd', { gst_treatment: 'overseas' });
  await mk('kaj', 'Kajaria Depot Pune', 'sc', { gstin: '27AAACK1234Q1Z1' });
  await mk('ksup', 'Karnataka Granites', 'sc', { gstin: '29AAACG1234Q1Z3' });
  await mk('comp', 'Small Hardware (composition)', 'sc', { gstin: '27AAACZ1234Q1Z7', gst_treatment: 'composition' });
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile', hsn: '690721', uqc: 'BOX', gst_rate: 18 })).id;
  id.rice = ok(await S.call('POST', '/api/items', { name: 'Rice loose', hsn: '100630', uqc: 'KGS', gst_rate: 0 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.tile, qty: 500, rate: 500 }));
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.rice, qty: 500, rate: 30 }));
  await inv('sales', 'mum', [{ item_id: id.tile, qty: 100, rate: 1000 }]);        // CGST 9,000 + SGST 9,000
  await inv('sales', 'blr', [{ item_id: id.tile, qty: 50, rate: 1000 }]);         // IGST 9,000
  await inv('sales', 'uae', [{ item_id: id.tile, qty: 20, rate: 1000 }], { lut: true });
  await inv('sales', 'mum', [{ item_id: id.rice, qty: 100, rate: 40 }]);          // nil 4,000
  await inv('sales', 'guj', [{ item_id: id.tile, qty: 10, rate: 1000 }]);         // IGST 1,800, unregistered inter-state
  await inv('purchase', 'kaj', [{ item_id: id.tile, qty: 100, rate: 500 }], { ref_no: 'K-1' });   // ITC CGST 4,500 + SGST 4,500
  v.ka = await inv('purchase', 'ksup', [{ item_id: id.tile, qty: 60, rate: 500 }], { ref_no: 'G-9' }); // ITC IGST 5,400
  await inv('purchase', 'comp', [{ item_id: id.tile, qty: 10, rate: 500 }], { ref_no: 'C-3' });
  ok(await S.call('POST', '/api/returns', { against_id: v.ka.id, date: '2026-05-15', reason: 'Cracked', lines: [{ line_no: 1, qty: 10 }] })); // IGST −900
});
after(async () => { await S.done(); });

test('gst.gstr3b: tables 3.1, 3.2, 4 and 5 from the month’s documents; set-off follows Rule 88A', async () => {
  const r = ok(await S.call('GET', '/api/gst/gstr3b?period=2026-05'));
  const t = (k: string) => r.t31.find((x: any) => x.key === k);
  assert.deepEqual([t('a').txval, ...pick(t('a'))], [160000, 10800, 9000, 9000]);
  assert.deepEqual([t('b').txval, t('b').iamt], [20000, 0]);
  assert.equal(t('c').txval, 4000);
  assert.deepEqual(r.t32, [{ pos: '24', unreg: { txval: 10000, iamt: 1800 }, comp: { txval: 0, iamt: 0 } }]);
  assert.deepEqual(pick(r.t4.net), [4500, 4500, 4500]);
  assert.equal(r.t5.comp_nil.intra, 5000);
  assert.equal(r.books.itcDiff, 0); assert.deepEqual(r.blockers, []);
  assert.deepEqual(pick(r.setoff.cash), [6300, 4500, 4500]);
  assert.deepEqual(r.setoff.use, [{ from: 'iamt', to: 'iamt', amt: 4500 }, { from: 'camt', to: 'camt', amt: 4500 }, { from: 'samt', to: 'samt', amt: 4500 }]);
});

test('gst.gstr3b: posting the set-off clears the month’s tax ledgers into GST Payable, once; GSTR-1 still ties', async () => {
  const p = ok(await S.call('POST', '/api/gst/gstr3b/setoff', { period: '2026-05' }));
  assert.equal(p.cash, 15300);
  assert.equal((await S.call('POST', '/api/gst/gstr3b/setoff', { period: '2026-05' })).status, 409);
  const tb = ok(await S.call('GET', '/api/reports/trial-balance?from=2026-04-01&to=2026-05-31'));
  const bal = (n: string) => tb.ledgers.find((l: any) => l.ledger === n)?.closing ?? 0;
  assert.deepEqual([bal('Output CGST'), bal('Output SGST'), bal('Output IGST'), bal('Input CGST'), bal('Input IGST')], [0, 0, 0, 0, 0]);
  assert.equal(bal('GST Payable'), -15300);
  const r1 = ok(await S.call('GET', '/api/gst/gstr1?period=2026-05')); assert.equal(r1.tie.diff, 0);
  const r = ok(await S.call('GET', '/api/gst/gstr3b?period=2026-05')); assert.equal(r.posted.number, p.number); assert.equal(r.books.itcDiff, 0);
});

test('gst.setoff: IGST credit is used up first, across CGST and SGST where their own credit falls short; the rest carries forward', () => {
  const r = setOff({ iamt: 1000, camt: 5000, samt: 3000, csamt: 0 }, { iamt: 8000, camt: 1000, samt: 4000, csamt: 0 });
  assert.deepEqual(r.cash, { iamt: 0, camt: 0, samt: 0, csamt: 0 });
  assert.deepEqual(r.carry, { iamt: 0, camt: 1000, samt: 3000, csamt: 0 });
  const c = setOff({ iamt: 5000, camt: 100, samt: 100, csamt: 50 }, { iamt: 0, camt: 3000, samt: 1000, csamt: 0 });
  assert.deepEqual(c.cash, { iamt: 1200, camt: 0, samt: 0, csamt: 50 }); // CGST 2,900 and SGST 900 credit go to IGST; cess only by cash
});
