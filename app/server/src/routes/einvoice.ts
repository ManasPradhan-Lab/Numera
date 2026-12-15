// GST-20 e-invoice practice mode and GST-19 30-day reporting alert (with the e-invoice flow of GST-14 and GST-16 in practice).
// Numera builds the IRP request (schema 1.1) from the invoice, checks it the way the IRP does, and in practice mode issues
// the IRN as the IRP would (SHA-256 of GSTIN, financial year, document type and number) with an unsigned QR, marked PRACTICE.
// Live IRNs need a GST Suvidha Provider: not connected yet.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { createHash } from 'node:crypto';
import { Bad, companyOf, mustEdit, audit, h, str, todayIst } from './common.ts';
import { setting } from './settings.ts';
import { linesOf } from './gst.ts';
import { gstinProblem } from '../../../shared/gstin.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
const dmy = (d: string) => d.split('-').reverse().join('/');
const fyOf = (d: string) => { const y = +d.slice(0, 4), m = +d.slice(5, 7); const s = m >= 4 ? y : y - 1; return `${s}-${String(s + 1).slice(2)}`; };
const DOCNO = /^[A-Za-z1-9][A-Za-z0-9/-]{0,15}$/;
const PIN = /^[1-9][0-9]{5}$/;
export const CANCEL_REASONS: Record<string, string> = { '1': 'Duplicate', '2': 'Data entry mistake', '3': 'Order cancelled', '4': 'Others' };
export const ELIGIBLE = `v.doc is not null and v.doc->>'kind' in ('tax_invoice','export_invoice','credit_note') and (vt.base_type = 'sales' or vt.base_type = 'creditnote')
  and (coalesce(v.doc->'party'->>'gstin','') <> '' or v.doc->'party'->>'treatment' in ('overseas','sez','deemed_export'))`;

/** The IRP request for an invoice or credit note, and what the IRP would refuse. */
export async function buildEinvoice(db: Db, v: any) {
  const d = v.doc, us = d.supplier || {}, p = d.party || {}, treat = p.treatment;
  const errors: string[] = [];
  const exp = treat === 'overseas', sez = treat === 'sez';
  const supTyp = exp ? (d.lut ? 'EXPWOP' : 'EXPWP') : sez ? (d.lut ? 'SEZWOP' : 'SEZWP') : treat === 'deemed_export' ? 'DEXP' : 'B2B';
  const typ = d.kind === 'credit_note' ? 'CRN' : 'INV';
  const a = us.address || {};
  if (!us.gstin) errors.push('The company has no GSTIN for this invoice (GS01)'); else if (gstinProblem(us.gstin)) errors.push('Company GSTIN: ' + gstinProblem(us.gstin));
  if (!a.line1 || a.line1.length < 3) errors.push('Company address line 1 is missing (CP01 Company Profile)');
  if (!a.city || a.city.length < 3) errors.push('Company city is missing (CP01)');
  if (!PIN.test(a.pin || '')) errors.push('Company PIN code is missing or wrong (CP01)');
  if (!exp) {
    if (p.gstin && gstinProblem(p.gstin)) errors.push(`Buyer GSTIN: ${gstinProblem(p.gstin)}`);
    if (!p.address || p.address.length < 3) errors.push(`Address of ${p.name} is missing (LD01 Ledgers)`);
    if (!p.city || p.city.length < 3) errors.push(`City of ${p.name} is missing (LD01)`);
    if (!PIN.test(p.pin || '')) errors.push(`PIN code of ${p.name} is missing or wrong (LD01)`);
  }
  if (!DOCNO.test(v.number)) errors.push(`Document number ${v.number} cannot be e-invoiced: up to 16 letters, digits, / and -, not starting with 0, / or -`);
  const ls = await linesOf(db, v);
  const items = ls.map((l: any, i: number) => {
    if (!l.hsn) errors.push(`${l.item}: no HSN/SAC`);
    const qty = l.charge ? 1 : l.qty; const tot = l.charge ? l.taxable : r2(l.qty * (l.rate ?? 0));
    const igst = l.igst, cgst = l.cgst, sgst = l.sgst, ces = l.cess || 0;
    return { SlNo: String(i + 1), PrdDesc: String(l.item).slice(0, 300), IsServc: l.charge || l.is_service ? 'Y' : 'N', HsnCd: l.hsn || '', Qty: qty, Unit: l.uqc || 'OTH',
      UnitPrice: l.charge ? l.taxable : (l.rate ?? r2(l.taxable / (qty || 1))), TotAmt: l.charge ? l.taxable : Math.max(tot, l.taxable), Discount: l.charge ? 0 : r2(Math.max(0, tot - l.taxable)), AssAmt: l.taxable,
      GstRt: l.gst_rate, IgstAmt: igst, CgstAmt: cgst, SgstAmt: sgst, CesRt: 0, CesAmt: ces, CesNonAdvlAmt: 0, StateCesRt: 0, StateCesAmt: 0, StateCesNonAdvlAmt: 0, OthChrg: 0,
      TotItemVal: r2(l.taxable + igst + cgst + sgst + ces) };
  });
  const sum = (k: string) => r2(items.reduce((s: number, x: any) => s + x[k], 0));
  const t = d.totals || {};
  const json: any = {
    Version: '1.1',
    TranDtls: { TaxSch: 'GST', SupTyp: supTyp, RegRev: d.rcm ? 'Y' : 'N', IgstOnIntra: 'N' },
    DocDtls: { Typ: typ, No: v.number, Dt: dmy(v.date) },
    SellerDtls: { Gstin: us.gstin, LglNm: us.name, TrdNm: us.trade, Addr1: a.line1 || '', ...(a.line2 ? { Addr2: a.line2 } : {}), Loc: a.city || '', Pin: Number(a.pin) || 0, Stcd: us.state, ...(us.phone ? { Ph: String(us.phone).replace(/\D/g, '').slice(0, 12) } : {}), ...(us.email ? { Em: us.email } : {}) },
    BuyerDtls: exp ? { Gstin: 'URP', LglNm: p.name, Pos: '96', Addr1: p.address || 'Outside India', Loc: p.city || 'Outside India', Pin: 999999, Stcd: '96' }
      : { Gstin: p.gstin || 'URP', LglNm: p.name, Pos: d.pos, Addr1: p.address || '', Loc: p.city || '', Pin: Number(p.pin) || 0, Stcd: p.state || d.pos, ...(p.phone ? { Ph: String(p.phone).replace(/\D/g, '').slice(0, 12) } : {}) },
    // FLW-04: goods delivered somewhere other than the buyer's address
    ...(d.ship_to ? { ShipDtls: { ...(d.ship_to.gstin ? { Gstin: d.ship_to.gstin } : {}), LglNm: d.ship_to.name || p.name, Addr1: String(d.ship_to.line1 || d.ship_to.address || '').slice(0, 100), ...(d.ship_to.line2 ? { Addr2: String(d.ship_to.line2).slice(0, 100) } : {}), Loc: d.ship_to.city, Pin: Number(d.ship_to.pin) || 0, Stcd: d.ship_to.state } } : {}),
    ItemList: items,
    ValDtls: { AssVal: sum('AssAmt'), CgstVal: sum('CgstAmt'), SgstVal: sum('SgstAmt'), IgstVal: sum('IgstAmt'), CesVal: sum('CesAmt'), StCesVal: 0, Discount: 0, OthChrg: 0, RndOffAmt: t.round || 0, TotInvVal: t.total ?? r2(sum('TotItemVal') + (t.round || 0)) },
    ...(typ === 'CRN' && d.against ? { RefDtls: { PrecDocDtls: [{ InvNo: d.against.number, InvDt: dmy(d.against.date) }] } } : {}),
  };
  if (Math.abs(r2(sum('TotItemVal') + (t.round || 0)) - json.ValDtls.TotInvVal) > 1) errors.push('Line totals do not add up to the invoice value');
  return { json, errors, irn: us.gstin ? createHash('sha256').update(`${us.gstin}${fyOf(v.date)}${typ}${v.number}`.toUpperCase()).digest('hex') : null };
}

const b64 = (o: any) => Buffer.from(JSON.stringify(o)).toString('base64url');
async function loadDoc(db: Db, c: string, id: string) {
  const v = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, v.status, v.doc, vt.base_type from voucher v join voucher_type vt on vt.id = v.voucher_type_id
    where v.id = $1 and v.company_id = $2 and ${ELIGIBLE}`, [id, c])).rows[0];
  if (!v) throw new Bad('Only tax invoices, export invoices and credit notes to registered buyers, SEZ units and exports are e-invoiced', 404);
  return v;
}
/** Is e-invoicing on for the GSTIN on this document? */
const isOn = async (db: Db, c: string, gstin: string) => !!(await db.query(`select 1 from gst_registration where company_id = $1 and gstin = $2 and einvoice_on`, [c, gstin])).rowCount;

export function registerEinvoice(app: FastifyInstance, db: pg.Pool) {
  /** Documents to e-invoice in a period, with their status and the days left under the 30-day rule. */
  app.get('/api/einvoice', h(async (req) => {
    const c = companyOf(req); const q: any = req.query || {};
    const from = /^\d{4}-\d{2}-\d{2}$/.test(q.from) ? q.from : '2000-01-01', to = /^\d{4}-\d{2}-\d{2}$/.test(q.to) ? q.to : '2999-12-31';
    const asOn = /^\d{4}-\d{2}-\d{2}$/.test(q.as_on) ? q.as_on : todayIst();
    const limit30 = (await setting(db, c, 'gst.einv_30day')) === true;
    const regs = (await db.query(`select gstin, einvoice_on from gst_registration where company_id = $1`, [c])).rows;
    const rows = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, v.status, v.doc->>'kind' kind, v.doc->'party'->>'name' party, v.doc->'party'->>'gstin' gstin, v.doc->'supplier'->>'gstin' our_gstin,
        (v.doc #>> '{totals,total}')::float total, e.irn, e.ack_no, to_char(e.ack_dt,'YYYY-MM-DD HH24:MI') ack_dt, e.mode, e.status e_status, e.cancel_reason,
        (select count(*) from einvoice x where x.voucher_id = v.id and x.status = 'cancelled')::int cancelled_irns
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id
      left join lateral (select * from einvoice e where e.voucher_id = v.id order by (e.status = 'active') desc, e.ack_dt desc limit 1) e on true
      where v.company_id = $1 and v.date between $2 and $3 and ${ELIGIBLE} order by v.date, v.number`, [c, from, to])).rows;
    const on = new Set(regs.filter((r: any) => r.einvoice_on).map((r: any) => r.gstin));
    for (const r of rows as any[]) {
      r.applies = on.has(r.our_gstin);
      r.days = Math.round((Date.parse(asOn) - Date.parse(r.date)) / 864e5);
      r.state = r.e_status === 'active' ? 'Generated' : r.status === 'cancelled' ? 'Invoice cancelled' : !r.applies ? 'Not required' : r.cancelled_irns ? 'IRN cancelled' : 'Pending';
      r.alert = r.state === 'Pending' && limit30 ? (r.days > 30 ? 'late' : r.days >= 25 ? 'soon' : null) : null;
    }
    const pend = rows.filter((r: any) => r.state === 'Pending');
    return { from, to, as_on: asOn, limit30, registrations: regs, rows, counts: { all: rows.length, generated: rows.filter((r: any) => r.state === 'Generated').length, pending: pend.length,
      soon: pend.filter((r: any) => r.alert === 'soon').length, late: pend.filter((r: any) => r.alert === 'late').length } };
  }));

  app.get('/api/einvoice/:id', h(async (req) => {
    const c = companyOf(req); const v = await loadDoc(db, c, (req.params as any).id);
    const b = await buildEinvoice(db, v);
    const e = (await db.query(`select id, mode, irn, ack_no, to_char(ack_dt,'YYYY-MM-DD HH24:MI:SS') ack_dt, signed_qr, status, cancel_reason, cancel_remark, to_char(cancelled_at,'YYYY-MM-DD HH24:MI') cancelled_at
      from einvoice where voucher_id = $1 order by ack_dt desc`, [v.id])).rows;
    return { id: v.id, number: v.number, date: v.date, applies: await isOn(db, c, v.doc.supplier?.gstin), ...b, history: e, active: e.find((x: any) => x.status === 'active') || null };
  }));

  /** Practice mode: issue the IRN, acknowledgement and QR as the IRP would; nothing is sent anywhere. */
  const generate = async (req: any, c: string, docId: string) => {
    const v = await loadDoc(db, c, docId);
    if (v.status !== 'posted') throw new Bad(`${v.number} is ${v.status}`, 409);
    if (!(await isOn(db, c, v.doc.supplier?.gstin))) throw new Bad(`e-Invoicing is not switched on for ${v.doc.supplier?.gstin} (GS01)`, 409);
    const days = Math.round((Date.now() - Date.parse(v.date)) / 864e5);
    if ((await setting(db, c, 'gst.einv_30day')) === true && days > 30) throw new Bad(`${v.number} is ${days} days old: the IRP does not accept invoices more than 30 days old for turnover of ₹10 crore or more. Issue a new invoice`, 409);
    const b = await buildEinvoice(db, v); if (b.errors.length) throw new Bad(b.errors.join('; '), 400);
    const old = (await db.query(`select status from einvoice where voucher_id = $1`, [v.id])).rows;
    if (old.some((x: any) => x.status === 'active')) throw new Bad(`${v.number} already has an IRN`, 409);
    if (old.length) throw new Bad(`The IRN of ${v.number} was cancelled; the IRP does not accept the same number again. Cancel this invoice and issue a new one`, 409);
    const ack = '9' + String(Date.now()).slice(-13) + String(Math.floor(Math.random() * 10));
    const ackDt = new Date();
    const qr = b64({ alg: 'none', typ: 'JWT', practice: true }) + '.' + b64({ data: JSON.stringify({ SellerGstin: b.json.SellerDtls.Gstin, BuyerGstin: b.json.BuyerDtls.Gstin, DocNo: v.number, DocTyp: b.json.DocDtls.Typ,
      DocDt: b.json.DocDtls.Dt, TotInvVal: b.json.ValDtls.TotInvVal, ItemCnt: b.json.ItemList.length, MainHsnCode: b.json.ItemList[0]?.HsnCd, Irn: b.irn, IrnDt: ackDt.toISOString().slice(0, 19).replace('T', ' ') }) }) + '.PRACTICE';
    const r = (await db.query(`insert into einvoice (company_id, voucher_id, mode, irn, ack_no, ack_dt, signed_qr, payload, created_by) values ($1,$2,'practice',$3,$4,$5,$6,$7,$8) returning id, irn, ack_no`,
      [c, v.id, b.irn, ack, ackDt, qr, b.json, req.user.id])).rows[0];
    await audit(db, req, 'einvoice', v.id, 'insert', null, { irn: r.irn, mode: 'practice' });
    return { ...r, number: v.number, mode: 'practice' };
  };
  app.post('/api/einvoice/:id/generate', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    if ((req.body as any)?.mode === 'live') throw new Bad('Live e-invoicing needs a GST Suvidha Provider, which is not connected yet. Use practice mode', 409);
    return generate(req, c, (req.params as any).id);
  }));
  /** GST-15 bulk: many documents at once; each one succeeds or fails on its own, with the IRP-style reason. */
  app.post('/api/einvoice/bulk', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const ids: string[] = Array.isArray((req.body as any)?.ids) ? (req.body as any).ids.slice(0, 500) : [];
    if (!ids.length) throw new Bad('Choose the documents to e-invoice');
    if ((req.body as any)?.mode === 'live') throw new Bad('Live e-invoicing needs a GST Suvidha Provider, which is not connected yet. Use practice mode', 409);
    const results: any[] = [];
    for (const id of ids) { try { const r = await generate(req, c, id); results.push({ id, number: r.number, ok: true, irn: r.irn, ack_no: r.ack_no }); }
      catch (e: any) { results.push({ id, ok: false, error: e.message }); } }
    return { done: results.filter(r => r.ok).length, failed: results.filter(r => !r.ok).length, results };
  }));

  /** Cancel an IRN within 24 hours of its acknowledgement, with the IRP's reason code and a remark. */
  app.post('/api/einvoice/:id/cancel', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const v = await loadDoc(db, c, (req.params as any).id); const b: any = req.body || {};
    const e = (await db.query(`select * from einvoice where voucher_id = $1 and status = 'active'`, [v.id])).rows[0]; if (!e) throw new Bad(`${v.number} has no active IRN`, 409);
    if (!CANCEL_REASONS[String(b.reason)]) throw new Bad('Choose the reason: duplicate, data entry mistake, order cancelled or others');
    const remark = str(b.remark, 100); if (!remark) throw new Bad('Give a remark for the cancellation');
    const hours = (Date.now() - new Date(e.ack_dt).getTime()) / 36e5;
    if (hours > 24) throw new Bad(`The IRN was generated ${Math.floor(hours)} hours ago; an IRN can be cancelled only within 24 hours. Issue a credit note instead`, 409);
    await db.query(`update einvoice set status = 'cancelled', cancel_reason = $2, cancel_remark = $3, cancelled_at = now() where id = $1`, [e.id, String(b.reason), remark]);
    await audit(db, req, 'einvoice', v.id, 'cancel', { irn: e.irn }, { reason: CANCEL_REASONS[String(b.reason)], remark });
    return { irn: e.irn, cancelled: true };
  }));
}

/** An invoice with an active IRN cannot be changed or cancelled in the books until the IRN is cancelled. */
export async function irnGuard(db: Db, voucherId: string, number: string) {
  if ((await db.query(`select 1 from einvoice where voucher_id = $1 and status = 'active'`, [voucherId])).rowCount)
    throw new Bad(`${number} has an e-invoice (IRN). Cancel the IRN first (within 24 hours, EI01), or issue a credit note`, 409);
}
