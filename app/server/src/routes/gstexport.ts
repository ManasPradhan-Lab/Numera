// GST-12 Return files: GSTR-1 and GSTR-3B as the JSON the GST portal accepts for upload, and GSTR-1 as an Excel workbook laid out like the GST offline tool's sheets.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import ExcelJS from 'exceljs';
import { companyOf, h } from './common.ts';
import { gstr1, gstr3b } from './gst.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round((n || 0) * 100) / 100;
const dmy = (d: string) => d.split('-').reverse().join('-');            // 2026-05-10 → 10-05-2026
const fp = (period: string) => period.slice(5, 7) + period.slice(0, 4);  // 2026-05 → 052026
const det = (r: any, inter: boolean) => inter ? { rt: r.rt, txval: r2(r.txval), iamt: r2(r.iamt), csamt: r2(r.csamt) } : { rt: r.rt, txval: r2(r.txval), camt: r2(r.camt), samt: r2(r.samt), csamt: r2(r.csamt) };
const itms = (rows: any[], inter: boolean) => rows.map((r, i) => ({ num: i + 1, itm_det: det(r, inter) }));
const group = <T,>(rows: T[], key: (x: T) => string) => { const m = new Map<string, T[]>(); for (const x of rows) { const k = key(x); if (!m.has(k)) m.set(k, []); m.get(k)!.push(x); } return m; };

/** GSTR-1 in the portal's JSON layout. */
export async function gstr1Json(db: Db, c: string, q: any) {
  const r = await gstr1(db, c, q); const T = r.tables; const st = r.gstin.slice(0, 2);
  const inter = (pos: string) => pos !== st;
  const out: any = { gstin: r.gstin, fp: fp(r.period), version: 'GST3.2.1', hash: 'hash' };
  if (T.b2b.rows.length) out.b2b = [...group(T.b2b.rows, (x: any) => x.ctin)].map(([ctin, inv]) => ({ ctin, inv: inv.map((x: any) => ({
    inum: x.inum, idt: dmy(x.idt), val: r2(x.val), pos: x.pos, rchrg: 'N', inv_typ: x.inv_typ, itms: itms(x.itms, x.inv_typ.startsWith('SEW') || inter(x.pos)) })) }));
  if (T.b2cl.rows.length) out.b2cl = [...group(T.b2cl.rows, (x: any) => x.pos)].map(([pos, inv]) => ({ pos, inv: inv.map((x: any) => ({ inum: x.inum, idt: dmy(x.idt), val: r2(x.val), itms: itms(x.itms, true) })) }));
  if (T.b2cs.rows.length) out.b2cs = T.b2cs.rows.map((x: any) => ({ sply_ty: x.sply_ty, pos: x.pos, typ: 'OE', ...det(x, x.sply_ty === 'INTER') }));
  if (T.exp.rows.length) out.exp = [...group(T.exp.rows, (x: any) => x.exp_typ)].map(([exp_typ, inv]) => ({ exp_typ, inv: inv.map((x: any) => ({ inum: x.inum, idt: dmy(x.idt), val: r2(x.val),
    itms: x.itms.map((t: any) => ({ rt: t.rt, txval: r2(t.txval), iamt: r2(t.iamt), csamt: r2(t.csamt) })) })) }));
  if (T.nil.rows.length) out.nil = { inv: T.nil.rows.map((x: any) => ({ sply_ty: x.sply_ty, nil_amt: r2(x.nil_amt), expt_amt: r2(x.expt_amt), ngsup_amt: r2(x.ngsup_amt) })) };
  if (T.cdnr.rows.length) out.cdnr = [...group(T.cdnr.rows, (x: any) => x.ctin)].map(([ctin, nt]) => ({ ctin, nt: nt.map((x: any) => ({
    ntty: 'C', nt_num: x.nt_num, nt_dt: dmy(x.nt_dt), val: r2(x.val), pos: x.pos, rchrg: 'N', inv_typ: x.treat === 'sez' ? (x.itms.some((t: any) => t.iamt) ? 'SEWP' : 'SEWOP') : x.treat === 'deemed_export' ? 'DE' : 'R',
    itms: itms(x.itms, x.treat === 'sez' || inter(x.pos)) })) }));
  if (T.cdnur.rows.length) out.cdnur = T.cdnur.rows.map((x: any) => ({ typ: x.typ, ntty: 'C', nt_num: x.nt_num, nt_dt: dmy(x.nt_dt), val: r2(x.val), ...(x.typ === 'B2CL' ? { pos: x.pos } : {}), itms: itms(x.itms, true) }));
  const hsn = (rows: any[]) => rows.map((x: any, i: number) => ({ num: i + 1, hsn_sc: x.hsn_sc, uqc: x.uqc, qty: x.qty, rt: x.rt, txval: r2(x.txval), iamt: r2(x.iamt), camt: r2(x.camt), samt: r2(x.samt), csamt: r2(x.csamt) }));
  if (r.hsn.b2b.length || r.hsn.b2c.length) out.hsn = { ...(r.hsn.b2b.length ? { hsn_b2b: hsn(r.hsn.b2b) } : {}), ...(r.hsn.b2c.length ? { hsn_b2c: hsn(r.hsn.b2c) } : {}) };
  if (r.docs.length) out.doc_issue = { doc_det: [...group(r.docs, (d: any) => String(d.doc_num))].map(([n, ds]) => ({ doc_num: Number(n), doc_typ: ds[0].doc_typ,
    docs: ds.map((d: any, i: number) => ({ num: i + 1, from: d.from, to: d.to, totnum: d.totnum, cancel: d.cancel, net_issue: d.net_issue })) })) };
  return { r, json: out };
}

/** GSTR-3B in the portal's JSON layout. */
export async function gstr3bJson(db: Db, c: string, q: any) {
  const r = await gstr3b(db, c, q); const t = (k: string): any => r.t31.find((x: any) => x.key === k);
  const amt = (x: any) => ({ txval: r2(x.txval), iamt: r2(x.iamt), camt: r2(x.camt), samt: r2(x.samt), csamt: r2(x.csamt) });
  const tax = (x: any) => ({ iamt: r2(x.iamt), camt: r2(x.camt), samt: r2(x.samt), csamt: r2(x.csamt) });
  const a = (k: string) => tax(r.t4.a.find((x: any) => x.key === k));
  return { r, json: {
    gstin: r.gstin, ret_period: fp(r.period),
    sup_details: { osup_det: amt(t('a')), osup_zero: { txval: r2(t('b').txval), iamt: r2(t('b').iamt), csamt: r2(t('b').csamt) }, osup_nil_exmp: { txval: r2(t('c').txval) }, isup_rev: amt(t('d')), osup_nongst: { txval: r2(t('e').txval) } },
    inter_sup: { unreg_details: r.t32.filter((x: any) => x.unreg.txval).map((x: any) => ({ pos: x.pos, txval: r2(x.unreg.txval), iamt: r2(x.unreg.iamt) })),
      comp_details: r.t32.filter((x: any) => x.comp.txval).map((x: any) => ({ pos: x.pos, txval: r2(x.comp.txval), iamt: r2(x.comp.iamt) })), uin_details: [] },
    itc_elg: { itc_avl: [{ ty: 'IMPG', ...a('impg') }, { ty: 'IMPS', ...a('imps') }, { ty: 'ISRC', ...a('rc') }, { ty: 'ISD', ...a('isd') }, { ty: 'OTH', ...a('other') }],
      itc_rev: [{ ty: 'RUL', ...tax(r.t4.reversed[0]) }, { ty: 'OTH', ...tax(r.t4.reversed[1]) }], itc_net: tax(r.t4.net),
      itc_inelg: [{ ty: 'RUL', ...tax(r.t4.ineligible) }, { ty: 'OTH', iamt: 0, camt: 0, samt: 0, csamt: 0 }] },
    inward_sup: { isup_details: [{ ty: 'GST', inter: r2(r.t5.comp_nil.inter), intra: r2(r.t5.comp_nil.intra) }, { ty: 'NONGST', inter: r2(r.t5.ngsup.inter), intra: r2(r.t5.ngsup.intra) }] },
  } };
}

/** GSTR-1 workbook: one sheet per table, columns as in the GST offline tool's Excel template. */
export async function gstr1Xlsx(db: Db, c: string, q: any) {
  const r = await gstr1(db, c, q); const T = r.tables;
  const names = new Map((await db.query('select code, name from state')).rows.map((s: any) => [s.code, `${s.code}-${s.name}`]));
  const wb = new ExcelJS.Workbook(); wb.creator = 'Numera';
  const sheet = (name: string, cols: [string, number][], rows: any[][]) => {
    const ws = wb.addWorksheet(name); ws.columns = cols.map(([header, width]) => ({ header, width }));
    ws.getRow(1).font = { bold: true }; for (const row of rows) ws.addRow(row); return ws; };
  const d = (s: string) => new Date(s + 'T00:00:00Z');
  const pos = (p: string) => names.get(p) || p;
  const B2B_TYPE: Record<string, string> = { R: 'Regular B2B', SEWP: 'SEZ supplies with payment', SEWOP: 'SEZ supplies without payment', DE: 'Deemed Exp' };
  sheet('b2b', [['GSTIN/UIN of Recipient', 18], ['Receiver Name', 28], ['Invoice Number', 18], ['Invoice date', 12], ['Invoice Value', 14], ['Place Of Supply', 22], ['Reverse Charge', 9], ['Applicable % of Tax Rate', 9], ['Invoice Type', 24], ['E-Commerce GSTIN', 16], ['Rate', 7], ['Taxable Value', 14], ['Cess Amount', 11]],
    T.b2b.rows.flatMap((x: any) => x.itms.map((t: any) => [x.ctin, x.party, x.inum, d(x.idt), x.val, pos(x.pos), 'N', '', B2B_TYPE[x.inv_typ] || x.inv_typ, '', t.rt, t.txval, t.csamt])));
  sheet('b2cl', [['Invoice Number', 18], ['Invoice date', 12], ['Invoice Value', 14], ['Place Of Supply', 22], ['Applicable % of Tax Rate', 9], ['Rate', 7], ['Taxable Value', 14], ['Cess Amount', 11], ['E-Commerce GSTIN', 16]],
    T.b2cl.rows.flatMap((x: any) => x.itms.map((t: any) => [x.inum, d(x.idt), x.val, pos(x.pos), '', t.rt, t.txval, t.csamt, ''])));
  sheet('b2cs', [['Type', 8], ['Place Of Supply', 22], ['Applicable % of Tax Rate', 9], ['Rate', 7], ['Taxable Value', 14], ['Cess Amount', 11], ['E-Commerce GSTIN', 16]],
    T.b2cs.rows.map((x: any) => ['OE', pos(x.pos), '', x.rt, x.txval, x.csamt, '']));
  sheet('cdnr', [['GSTIN/UIN of Recipient', 18], ['Receiver Name', 28], ['Note Number', 16], ['Note Date', 12], ['Note Type', 9], ['Place Of Supply', 22], ['Reverse Charge', 9], ['Note Supply Type', 18], ['Note Value', 13], ['Applicable % of Tax Rate', 9], ['Rate', 7], ['Taxable Value', 14], ['Cess Amount', 11]],
    T.cdnr.rows.flatMap((x: any) => x.itms.map((t: any) => [x.ctin, x.party, x.nt_num, d(x.nt_dt), 'C', pos(x.pos), 'N', 'Regular B2B', x.val, '', t.rt, t.txval, t.csamt])));
  sheet('cdnur', [['UR Type', 9], ['Note Number', 16], ['Note Date', 12], ['Note Type', 9], ['Place Of Supply', 22], ['Note Value', 13], ['Applicable % of Tax Rate', 9], ['Rate', 7], ['Taxable Value', 14], ['Cess Amount', 11]],
    T.cdnur.rows.flatMap((x: any) => x.itms.map((t: any) => [x.typ, x.nt_num, d(x.nt_dt), 'C', x.typ === 'B2CL' ? pos(x.pos) : '', x.val, '', t.rt, t.txval, t.csamt])));
  sheet('exp', [['Export Type', 10], ['Invoice Number', 18], ['Invoice date', 12], ['Invoice Value', 14], ['Port Code', 10], ['Shipping Bill Number', 14], ['Shipping Bill Date', 12], ['Rate', 7], ['Taxable Value', 14], ['Cess Amount', 11]],
    T.exp.rows.flatMap((x: any) => x.itms.map((t: any) => [x.exp_typ, x.inum, d(x.idt), x.val, '', '', '', t.rt, t.txval, t.csamt])));
  const NIL: Record<string, string> = { INTRB2B: 'Inter-State supplies to registered persons', INTRAB2B: 'Intra-State supplies to registered persons', INTRB2C: 'Inter-State supplies to unregistered persons', INTRAB2C: 'Intra-State supplies to unregistered persons' };
  sheet('exemp', [['Description', 44], ['Nil Rated Supplies', 14], ['Exempted (other than nil rated/non GST supply)', 14], ['Non-GST Supplies', 14]],
    T.nil.rows.map((x: any) => [NIL[x.sply_ty], x.nil_amt, x.expt_amt, x.ngsup_amt]));
  const hsnCols: [string, number][] = [['HSN', 10], ['Description', 24], ['UQC', 10], ['Total Quantity', 12], ['Total Value', 14], ['Rate', 7], ['Taxable Value', 14], ['Integrated Tax Amount', 13], ['Central Tax Amount', 13], ['State/UT Tax Amount', 13], ['Cess Amount', 11]];
  const hsnRow = (x: any) => [x.hsn_sc, '', x.uqc, x.qty, r2(x.txval + x.iamt + x.camt + x.samt + x.csamt), x.rt, x.txval, x.iamt, x.camt, x.samt, x.csamt];
  sheet('hsn(b2b)', hsnCols, r.hsn.b2b.map(hsnRow)); sheet('hsn(b2c)', hsnCols, r.hsn.b2c.map(hsnRow));
  sheet('docs', [['Nature of Document', 44], ['Sr. No. From', 18], ['Sr. No. To', 18], ['Total Number', 10], ['Cancelled', 10]], r.docs.map((x: any) => [x.doc_typ, x.from, x.to, x.totnum, x.cancel]));
  for (const ws of wb.worksheets) ws.eachRow((row, n) => { if (n > 1) row.eachCell(cell => { if (cell.value instanceof Date) cell.numFmt = 'dd-mmm-yy'; else if (typeof cell.value === 'number') cell.numFmt = '#,##0.00'; }); });
  return { r, buf: Buffer.from(await wb.xlsx.writeBuffer()) };
}

export function registerGstExport(app: FastifyInstance, db: pg.Pool) {
  const file = (reply: any, name: string, type: string, body: any) => { reply.header('content-type', type); reply.header('content-disposition', `attachment; filename="${name}"`); return body; };
  app.get('/api/gst/gstr1/json', h(async (req, reply) => { const { r, json } = await gstr1Json(db, companyOf(req), req.query);
    return file(reply, `GSTR1_${r.gstin}_${fp(r.period)}.json`, 'application/json', JSON.stringify(json)); }));
  app.get('/api/gst/gstr3b/json', h(async (req, reply) => { const { r, json } = await gstr3bJson(db, companyOf(req), req.query);
    return file(reply, `GSTR3B_${r.gstin}_${fp(r.period)}.json`, 'application/json', JSON.stringify(json)); }));
  app.get('/api/gst/gstr1/xlsx', h(async (req, reply) => { const { r, buf } = await gstr1Xlsx(db, companyOf(req), req.query);
    return file(reply, `GSTR1_${r.gstin}_${fp(r.period)}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buf); }));
}
