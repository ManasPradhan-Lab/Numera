// Return files: GSTR-1 and GSTR-3B JSON in the portal's layout; GSTR-1 workbook in the offline tool's sheets.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const v: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const sale = (party: string, lines: any[], extra: any = {}) => S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-10', party_id: id[party], lines, ...extra }).then(ok);

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('mum', 'Patil Constructions', 'sd', { gstin: '27AAACP1234Q1Z5' }); await mk('blr', 'Hegde Builders', 'sd', { gstin: '29AAACH4321R1Z2' });
  await mk('guj', 'Shah Walk-in', 'sd', { state_code: '24', gst_treatment: 'unregistered' }); await mk('uae', 'Gulf Tiles LLC', 'sd', { gst_treatment: 'overseas' });
  await mk('kaj', 'Kajaria Depot Pune', 'sc', { gstin: '27AAACK1234Q1Z1' });
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile', hsn: '690721', uqc: 'BOX', gst_rate: 18 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.tile, qty: 500, rate: 500 }));
  v.a = await sale('mum', [{ item_id: id.tile, qty: 10, rate: 1000 }]); v.b = await sale('blr', [{ item_id: id.tile, qty: 5, rate: 1000 }]);
  v.c = await sale('guj', [{ item_id: id.tile, qty: 120, rate: 1000 }]); v.d = await sale('uae', [{ item_id: id.tile, qty: 20, rate: 1000 }], { lut: true });
  ok(await S.call('POST', '/api/returns', { against_id: v.a.id, date: '2026-05-20', reason: 'Broken', lines: [{ line_no: 1, qty: 1 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-05-08', ref_no: 'K-1', party_id: id.kaj, lines: [{ item_id: id.tile, qty: 10, rate: 500 }] }));
});
after(async () => { await S.done(); });

test('gst.export: GSTR-1 JSON has the portal sections, dates as dd-mm-yyyy and intra/inter tax heads', async () => {
  const r = await S.call('GET', '/api/gst/gstr1/json?period=2026-05');
  assert.equal(r.status, 200); assert.match(String(r.headers['content-disposition']), /GSTR1_27AABCS1234F1Z5_052026\.json/);
  const j = r.body;
  assert.deepEqual([j.gstin, j.fp], ['27AABCS1234F1Z5', '052026']);
  const mum = j.b2b.find((x: any) => x.ctin === '27AAACP1234Q1Z5').inv[0];
  assert.deepEqual([mum.idt, mum.pos, mum.inv_typ, mum.itms[0].itm_det], ['10-05-2026', '27', 'R', { rt: 18, txval: 10000, camt: 900, samt: 900, csamt: 0 }]);
  assert.deepEqual(j.b2b.find((x: any) => x.ctin === '29AAACH4321R1Z2').inv[0].itms[0].itm_det, { rt: 18, txval: 5000, iamt: 900, csamt: 0 });
  assert.deepEqual([j.b2cl[0].pos, j.b2cl[0].inv[0].val], ['24', 141600]);
  assert.deepEqual([j.exp[0].exp_typ, j.exp[0].inv[0].itms[0]], ['WOPAY', { rt: 18, txval: 20000, iamt: 0, csamt: 0 }]);
  assert.deepEqual([j.cdnr[0].nt[0].ntty, j.cdnr[0].nt[0].itms[0].itm_det.txval], ['C', 1000]);
  assert.equal(j.hsn.hsn_b2b[0].qty, 14); assert.equal(j.doc_issue.doc_det[0].docs[0].totnum, 4);
});

test('gst.export: GSTR-3B JSON carries 3.1, 3.2, ITC and the period', async () => {
  const j = ok(await S.call('GET', '/api/gst/gstr3b/json?period=2026-05'));
  assert.equal(j.ret_period, '052026');
  assert.deepEqual(j.sup_details.osup_det, { txval: 9000 + 5000 + 120000, iamt: 900 + 21600, camt: 810, samt: 810, csamt: 0 });
  assert.deepEqual(j.sup_details.osup_zero, { txval: 20000, iamt: 0, csamt: 0 });
  assert.deepEqual(j.inter_sup.unreg_details, [{ pos: '24', txval: 120000, iamt: 21600 }]);
  assert.deepEqual(j.itc_elg.itc_avl.find((x: any) => x.ty === 'OTH'), { ty: 'OTH', iamt: 0, camt: 450, samt: 450, csamt: 0 });
  assert.deepEqual(j.itc_elg.itc_net, { iamt: 0, camt: 450, samt: 450, csamt: 0 });
});

test('gst.export: GSTR-1 workbook has the offline tool sheets with the rows', async () => {
  const r = await S.call('GET', '/api/gst/gstr1/xlsx?period=2026-05');
  assert.equal(r.status, 200); assert.match(String(r.headers['content-type']), /spreadsheetml/);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(r.body);
  assert.deepEqual(wb.worksheets.map(w => w.name), ['b2b', 'b2cl', 'b2cs', 'cdnr', 'cdnur', 'exp', 'exemp', 'hsn(b2b)', 'hsn(b2c)', 'docs']);
  const b2b = wb.getWorksheet('b2b')!;
  assert.equal(b2b.getRow(1).getCell(1).value, 'GSTIN/UIN of Recipient'); assert.equal(b2b.rowCount, 3);
  assert.equal(wb.getWorksheet('b2cl')!.getRow(2).getCell(4).value, '24-Gujarat');
});
