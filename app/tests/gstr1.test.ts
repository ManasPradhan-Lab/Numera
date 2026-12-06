// GSTR-1: invoices, credit notes and challans of a month sorted into the return's tables, tied to the output tax in the books.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const v: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const sale = (party: string, lines: any[], extra: any = {}) => S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-10', party_id: id[party], lines, ...extra }).then(ok);

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  const mk = async (k: string, name: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group('sd'), ...extra })).id; };
  await mk('mum', 'Patil Constructions', { gstin: '27AAACP1234Q1Z5' });
  await mk('blr', 'Hegde Builders', { gstin: '29AAACH4321R1Z2' });
  await mk('sez', 'Mahindra SEZ Unit', { gstin: '27AAACM1111A1Z1', gst_treatment: 'sez' });
  await mk('guj', 'Shah Walk-in (Gujarat)', { state_code: '24', gst_treatment: 'unregistered' });
  await mk('loc', 'Cash Customer Pune', { state_code: '27', gst_treatment: 'consumer' });
  await mk('uae', 'Gulf Tiles LLC', { gst_treatment: 'overseas' });
  id.freight = ok(await S.call('POST', '/api/ledgers', { name: 'Freight Collected', group_id: await S.group('di') })).id;
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile', hsn: '69072100', uqc: 'BOX', gst_rate: 18 })).id;
  id.rice = ok(await S.call('POST', '/api/items', { name: 'Rice loose', hsn: '1006', uqc: 'KGS', gst_rate: 0 })).id;
  id.fix = ok(await S.call('POST', '/api/items', { name: 'Tile fixing', is_service: true, hsn: '995469', gst_rate: 18 })).id;
  id.short = ok(await S.call('POST', '/api/items', { name: 'Grout', hsn: '3214', uqc: 'KGS', gst_rate: 18 })).id;
  ok(await S.call('PUT', '/api/settings/gst.hsn_digits', { value: '6' }));
  for (const [k, q] of [['tile', 500], ['rice', 500], ['short', 100]] as const) ok(await S.call('PUT', '/api/stock/opening', { item_id: id[k], qty: q, rate: 10 }));
  v.b2b = await sale('mum', [{ item_id: id.tile, qty: 10, rate: 1000 }, { item_id: id.rice, qty: 100, rate: 40 }], { charges: [{ ledger_id: id.freight, amount: 500 }] });
  v.inter = await sale('blr', [{ item_id: id.tile, qty: 5, rate: 1000 }, { item_id: id.fix, qty: 1, rate: 2000 }]);
  v.sez = await sale('sez', [{ item_id: id.tile, qty: 2, rate: 1000 }], { lut: true });
  v.b2cl = await sale('guj', [{ item_id: id.tile, qty: 100, rate: 1000 }]);
  v.b2cs1 = await sale('guj', [{ item_id: id.tile, qty: 10, rate: 1000 }]);
  v.b2cs2 = await sale('loc', [{ item_id: id.short, qty: 10, rate: 100 }]);
  v.exp = await sale('uae', [{ item_id: id.tile, qty: 20, rate: 1000 }], { lut: true });
  v.cn = ok(await S.call('POST', '/api/returns', { against_id: v.b2b.id, date: '2026-05-20', reason: 'Broken', lines: [{ line_no: 1, qty: 1 }] }));
  v.cn2 = ok(await S.call('POST', '/api/returns', { against_id: v.b2cs2.id, date: '2026-05-21', reason: 'Wrong shade', lines: [{ line_no: 1, qty: 2 }] }));
  v.cn3 = ok(await S.call('POST', '/api/returns', { against_id: v.b2cl.id, date: '2026-05-22', reason: 'Damaged', lines: [{ line_no: 1, qty: 5 }] }));
  v.x = await sale('loc', [{ item_id: id.short, qty: 1, rate: 100 }]);
  ok(await S.call('POST', `/api/vouchers/${v.x.id}/cancel`, { reason: 'Duplicate' }));
  await sale('mum', [{ item_id: id.tile, qty: 1, rate: 1000 }], { date: '2026-06-02' }); // next month: not in May
});
after(async () => { await S.done(); });

test('gst.gstr1: each supply lands in its table, with charges, nil-rated lines, credit notes and the B2C large limit', async () => {
  const r = ok(await S.call('GET', '/api/gst/gstr1?period=2026-05'));
  assert.equal(r.gstin, '27AABCS1234F1Z5'); assert.equal(r.from, '2026-05-01'); assert.equal(r.to, '2026-05-31');
  const T = r.tables;
  assert.deepEqual(T.b2b.rows.map((x: any) => [x.inum, x.inv_typ]), [[v.b2b.number, 'R'], [v.inter.number, 'R'], [v.sez.number, 'SEWOP']]);
  // Freight follows the tile at 18%; rice (nil) goes to table 8, not B2B.
  assert.deepEqual(T.b2b.rows[0].itms, [{ rt: 18, txval: 10500, iamt: 0, camt: 945, samt: 945, csamt: 0 }]);
  assert.deepEqual(T.b2b.rows[1].itms, [{ rt: 18, txval: 7000, iamt: 1260, camt: 0, samt: 0, csamt: 0 }]);
  assert.equal(T.b2b.rows[1].pos, '29');
  assert.deepEqual(T.nil.rows, [{ sply_ty: 'INTRAB2B', nil_amt: 4000, expt_amt: 0, ngsup_amt: 0 }]);
  assert.deepEqual(T.b2cl.rows.map((x: any) => [x.inum, x.pos, x.val]), [[v.b2cl.number, '24', 118000]]);
  assert.deepEqual(T.exp.rows.map((x: any) => [x.inum, x.exp_typ, x.itms[0].txval]), [[v.exp.number, 'WOPAY', 20000]]);
  // Table 7: inter-state small invoice to Gujarat; Pune sale less its credit note.
  assert.deepEqual(T.b2cs.rows.map((x: any) => [x.sply_ty, x.pos, x.rt, x.txval, x.iamt, x.camt]), [['INTER', '24', 18, 10000, 1800, 0], ['INTRA', '27', 18, 800, 0, 72]]);
  assert.deepEqual(T.cdnr.rows.map((x: any) => [x.nt_num, x.ctin, x.against, x.itms[0].txval]), [[v.cn.number, '27AAACP1234Q1Z5', v.b2b.number, 1000]]);
  assert.deepEqual(T.cdnur.rows.map((x: any) => [x.nt_num, x.typ, x.itms[0].txval]), [[v.cn3.number, 'B2CL', 5000]]);
  // HSN: B2B tab nets the credit note; services report no quantity; B2C tab has exports.
  const tile = r.hsn.b2b.find((x: any) => x.hsn_sc === '69072100');
  assert.deepEqual([tile.uqc, tile.qty, tile.txval], ['BOX', 16, 16500]); // 10 + 5 + 2 − 1 boxes; 10,000 + 500 freight + 5,000 + 2,000 − 1,000
  assert.deepEqual(r.hsn.b2b.find((x: any) => x.hsn_sc === '995469'), { hsn_sc: '995469', uqc: 'NA', rt: 18, qty: 0, txval: 2000, iamt: 360, camt: 0, samt: 0, csamt: 0 });
  assert.equal(r.hsn.b2c.find((x: any) => x.hsn_sc === '69072100').txval, 100000 + 10000 + 20000 - 5000);
  // Table 13: invoices with the cancelled one, credit notes.
  const inv = r.docs.find((d: any) => d.doc_num === 1);
  assert.deepEqual([inv.totnum, inv.cancel, inv.net_issue], [8, 1, 7]);
  assert.equal(r.docs.find((d: any) => d.doc_num === 5).totnum, 3);
  // Short HSN flagged against the 6-digit rule.
  assert.ok(r.issues.some((x: any) => /Grout: HSN 3214 has fewer than 6 digits/.test(x.what)));
  assert.ok(r.issues.some((x: any) => /Rice loose: HSN 1006/.test(x.what)));
  // Output tax in GSTR-1 equals the books.
  assert.equal(r.tie.diff, 0, JSON.stringify(r.tie));
  assert.ok(r.net.iamt > 0);
});

test('gst.gstr1: plain sales vouchers with output tax are flagged; period and GSTIN are checked', async () => {
  const cgst = (await S.call('GET', '/api/ledgers')).body.find((l: any) => l.name === 'Output CGST').id;
  const sgst = (await S.call('GET', '/api/ledgers')).body.find((l: any) => l.name === 'Output SGST').id;
  const sales = (await S.call('GET', '/api/ledgers')).body.find((l: any) => l.name === 'Sales').id;
  ok(await S.call('POST', '/api/vouchers', { type: 'sales', date: '2026-05-25', status: 'posted', lines: [{ ledger_id: id.loc, dr: 1180 }, { ledger_id: sales, cr: 1000 }, { ledger_id: cgst, cr: 90 }, { ledger_id: sgst, cr: 90 }] }));
  const r = ok(await S.call('GET', '/api/gst/gstr1?period=2026-05'));
  assert.ok(r.issues.some((x: any) => /no invoice lines/.test(x.what)));
  assert.deepEqual([r.tie.books.camt - r.tie.gstr1.camt, r.tie.diff], [90, 180]);
  assert.equal((await S.call('GET', '/api/gst/gstr1?period=May')).status, 400);
  assert.equal((await S.call('GET', '/api/gst/gstr1?period=2026-05&gstin=29AABCS1234F1Z1')).status, 400);
});
