// Reverse charge: tax on notified services (here a goods transport agency) is paid by the buyer, in cash, and taken back as credit.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const v: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  const mk = async (k: string, name: string, g: string, extra: any) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('gta', 'Sai Roadways (GTA)', 'sc', { state_code: '27', gst_treatment: 'unregistered', is_bill_wise: true });
  await mk('mum', 'Patil Constructions', 'sd', { gstin: '27AAACP1234Q1Z5' });
  id.freight = ok(await S.call('POST', '/api/items', { name: 'Freight by road (GTA)', is_service: true, hsn: '996511', gst_rate: 5, rcm: true })).id;
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile', hsn: '690721', uqc: 'BOX', gst_rate: 18 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.tile, qty: 100, rate: 500 }));
  v.bill = ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-05-08', ref_no: 'LR-221', party_id: id.gta, lines: [{ item_id: id.freight, qty: 1, rate: 20000 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-10', party_id: id.mum, lines: [{ item_id: id.tile, qty: 10, rate: 1000 }] })); // CGST 900 + SGST 900
});
after(async () => { await S.done(); });

test('gst.rcm: the transporter is paid without GST; the buyer books RCM payable and input credit', async () => {
  assert.equal(v.bill.total, 20000);
  const tb = ok(await S.call('GET', '/api/reports/trial-balance?from=2026-04-01&to=2026-05-31'));
  const bal = (n: string) => tb.ledgers.find((l: any) => l.ledger === n)?.closing ?? 0;
  assert.equal(bal('Sai Roadways (GTA)'), -20000);
  assert.deepEqual([bal('CGST Payable (RCM)'), bal('SGST Payable (RCM)'), bal('Input CGST'), bal('Input SGST')], [-500, -500, 500, 500]);
  assert.equal(tb.totals.debit, tb.totals.credit);
});

test('gst.rcm: GSTR-3B shows 3.1(d) and 4(A)(3); RCM is paid in cash even with credit available; the set-off clears it', async () => {
  const r = ok(await S.call('GET', '/api/gst/gstr3b?period=2026-05'));
  const d = r.t31.find((x: any) => x.key === 'd');
  assert.deepEqual([d.txval, d.camt, d.samt], [20000, 500, 500]);
  const a3 = r.t4.a.find((x: any) => x.key === 'rc'); assert.deepEqual([a3.camt, a3.samt], [500, 500]);
  // Output 900 + 900 is met from the 500 + 500 credit (the RCM credit itself); RCM 500 + 500 and the rest of output tax go in cash.
  assert.deepEqual([r.setoff.cash.camt, r.setoff.cash.samt], [400 + 500, 400 + 500]);
  assert.deepEqual(r.blockers, []);
  const p = ok(await S.call('POST', '/api/gst/gstr3b/setoff', { period: '2026-05' }));
  assert.equal(p.cash, 1800);
  const tb = ok(await S.call('GET', '/api/reports/trial-balance?from=2026-04-01&to=2026-05-31'));
  const bal = (n: string) => tb.ledgers.find((l: any) => l.ledger === n)?.closing ?? 0;
  assert.deepEqual([bal('CGST Payable (RCM)'), bal('Output CGST'), bal('Input CGST'), bal('GST Payable')], [0, 0, 0, -1800]);
});

test('gst.rcm: returning part of an RCM service reverses the payable and the credit, not the supplier’s tax', async () => {
  const dn = ok(await S.call('POST', '/api/returns', { against_id: v.bill.id, date: '2026-06-02', reason: 'Short delivery charged', lines: [{ line_no: 1, qty: 0.5 }] }));
  assert.equal(dn.total, 10000);
  const tb = ok(await S.call('GET', '/api/reports/trial-balance?from=2026-06-01&to=2026-06-30'));
  const l = (n: string) => tb.ledgers.find((x: any) => x.ledger === n);
  assert.deepEqual([l('CGST Payable (RCM)').debit, l('Input CGST').credit], [250, 250]);
});
