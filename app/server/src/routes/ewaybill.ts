// GST-17 e-way bill Part A and B, GST-18 vehicle update and validity extension, in practice mode.
// The request is built in the e-way bill portal's layout from an invoice or delivery challan and checked like the portal;
// practice mode issues a 12-digit number and works out validity (200 km a day, 20 for over-dimensional cargo) to midnight.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str } from './common.ts';
import { setting } from './settings.ts';
import { linesOf } from './gst.ts';
import { gstinProblem } from '../../../shared/gstin.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
const dmy = (d: string) => d.split('-').reverse().join('/');
const PIN = /^[1-9][0-9]{5}$/;
export const VEHICLE = /^([A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}|TR[A-Z0-9]{7,13}|BP[A-Z0-9]{7,13}|DF[A-Z0-9]{7,13})$/;
export const SUB_TYPES: Record<string, string> = { '1': 'Supply', '3': 'Export', '4': 'Job work', '5': 'For own use', '8': 'Others', '10': 'Line sales', '12': 'Exhibition or fairs' };
export const UPDATE_REASONS: Record<string, string> = { '1': 'Due to break down', '2': 'Due to transhipment', '3': 'Others', '4': 'First time' };
export const EXTEND_REASONS: Record<string, string> = { '1': 'Natural calamity', '2': 'Law and order', '4': 'Transhipment', '5': 'Accident', '99': 'Others' };
export const CANCEL_REASONS: Record<string, string> = { '1': 'Duplicate', '2': 'Order cancelled', '3': 'Data entry mistake', '4': 'Others' };
const IST = 330 * 60e3;
/** Validity: a day per 200 km (20 km over-dimensional), ending at midnight (IST) of the last day; the first day ends at midnight after the day of start. */
export function validUntil(start: Date, km: number, odc: boolean) {
  const days = Math.max(1, Math.ceil(km / (odc ? 20 : 200)));
  const ist = new Date(start.getTime() + IST); const d = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + days, 23, 59, 59);
  return new Date(d - IST);
}

const SALES = `v.doc is not null and vt.base_type in ('sales','creditnote') and v.doc->>'kind' in ('tax_invoice','export_invoice','bill_of_supply')`;
async function source(db: Db, c: string, b: any) {
  if (b?.voucher_id) {
    const v = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, v.status, v.doc from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.id = $1 and v.company_id = $2 and ${SALES}`, [b.voucher_id, c])).rows[0];
    if (!v) throw new Bad('Choose a sales invoice', 404);
    return { kind: 'voucher' as const, id: v.id, number: v.number, date: v.date, status: v.status, doc: v.doc, docType: v.doc.kind === 'bill_of_supply' ? 'BIL' : 'INV', lines: await linesOf(db, v) };
  }
  const d = (await db.query(`select id, number, to_char(date,'YYYY-MM-DD') date, status, doc from trade_doc where id = $1 and company_id = $2 and kind = 'delivery_challan'`, [b?.doc_id, c])).rows[0];
  if (!d) throw new Bad('Choose an invoice or a delivery challan', 404);
  const intra = !!d.doc?.intra;
  const lines = (await db.query(`select i.name item, i.hsn, i.is_service, l.uqc, l.qty::float qty, l.taxable::float taxable, l.gst_rate::float gst_rate, l.tax::float tax from trade_doc_line l join item i on i.id = l.item_id where l.doc_id = $1 order by l.line_no`, [d.id])).rows
    .map((l: any) => ({ ...l, cgst: intra ? r2(l.tax / 2) : 0, sgst: intra ? r2(l.tax / 2) : 0, igst: intra ? 0 : l.tax, cess: 0 }));
  return { kind: 'doc' as const, id: d.id, number: d.number, date: d.date, status: d.status === 'cancelled' ? 'cancelled' : 'posted', doc: d.doc, docType: 'CHL', lines };
}

/** The e-way bill request (portal layout) and what the portal would refuse. */
export async function buildEwb(db: Db, c: string, s: Awaited<ReturnType<typeof source>>, t: any) {
  const d = s.doc, us = d.supplier || {}, p = d.party || {}, a = us.address || {}; const errors: string[] = [];
  const exp = p.treatment === 'overseas'; const sh = d.ship_to || null;
  const goods = s.lines.filter((l: any) => !l.is_service && !l.charge);
  if (!goods.length) errors.push('Only services on this document: no e-way bill is needed');
  const sum = (k: string) => r2(s.lines.reduce((x: number, l: any) => x + (l[k] || 0), 0));
  const total = d.totals?.total ?? r2(sum('taxable') + sum('cgst') + sum('sgst') + sum('igst') + sum('cess'));
  const limit = Number(await setting(db, c, 'gst.eway_limit') ?? 50000) || 50000;
  const sub = SUB_TYPES[String(t?.sub_type ?? '')] ? String(t.sub_type) : exp ? '3' : s.docType === 'CHL' ? '8' : '1';
  if (us.gstin && gstinProblem(us.gstin)) errors.push('Company GSTIN: ' + gstinProblem(us.gstin));
  if (!us.gstin) errors.push('The company has no GSTIN (GS01)');
  if (!a.line1 || !a.city || !PIN.test(a.pin || '')) errors.push('Company address, city and PIN are needed (CP01 Company Profile)');
  if (!exp && !sh && (!p.address || !p.city || !PIN.test(p.pin || ''))) errors.push(`Address, city and PIN of ${p.name} are needed (LD01 Ledgers), then save the document again`);
  for (const l of goods) if (!l.hsn) errors.push(`${l.item}: no HSN`);
  const km = Math.round(Number(t?.distance_km)); if (!(km >= 1 && km <= 4000)) errors.push('Enter the distance in km (1 to 4000)');
  const mode = ['1', '2', '3', '4'].includes(String(t?.trans_mode)) ? String(t.trans_mode) : '1';
  const vehicle = str(t?.vehicle_no, 20).toUpperCase().replace(/[\s-]/g, '') || null;
  const tid = str(t?.transporter_id, 15).toUpperCase() || null;
  if (vehicle && mode === '1' && !VEHICLE.test(vehicle)) errors.push(`Vehicle number ${vehicle} is not in the right format (e.g. MH12AB1234)`);
  if (tid && gstinProblem(tid) && !/^[0-9]{2}[A-Z0-9]{13}$/.test(tid)) errors.push('Transporter ID is a GSTIN or a 15-character TRANSIN');
  if (!vehicle && !tid && mode === '1') errors.push('Give the vehicle number (Part B), or the transporter ID to leave Part B to the transporter');
  if (mode !== '1' && !str(t?.trans_doc_no, 15)) errors.push('Rail, air and ship need the transport document number (RR, airway bill or bill of lading)');
  const json = {
    supplyType: 'O', subSupplyType: sub, subSupplyDesc: sub === '8' ? str(t?.sub_desc, 20) || 'Delivery challan' : '', docType: s.docType, docNo: s.number, docDate: dmy(s.date),
    fromGstin: us.gstin, fromTrdName: us.trade || us.name, fromAddr1: a.line1 || '', fromAddr2: a.line2 || '', fromPlace: a.city || '', fromPincode: Number(a.pin) || 0, actFromStateCode: Number(us.state), fromStateCode: Number(us.state),
    // FLW-04: Bill to - Ship to (transaction type 2): goods go to the delivery address; the bill stays with the buyer.
    toGstin: exp ? 'URP' : p.gstin || 'URP', toTrdName: p.name, toAddr1: sh ? String(sh.line1 || sh.address || '').slice(0, 120) : p.address || '', toAddr2: sh?.line2 || '', toPlace: sh ? sh.city : p.city || '', toPincode: exp ? 999999 : Number(sh ? sh.pin : p.pin) || 0,
    actToStateCode: exp ? 99 : Number(sh ? sh.state : p.state || d.pos), toStateCode: exp ? 99 : Number(d.pos),
    transactionType: sh && !exp ? 2 : 1, totalValue: sum('taxable'), cgstValue: sum('cgst'), sgstValue: sum('sgst'), igstValue: sum('igst'), cessValue: sum('cess'), cessNonAdvolValue: 0, otherValue: r2(total - sum('taxable') - sum('cgst') - sum('sgst') - sum('igst') - sum('cess')), totInvValue: total,
    transporterId: tid || '', transporterName: str(t?.transporter_name, 100) || '', transDocNo: str(t?.trans_doc_no, 15) || '', transMode: mode, transDistance: String(km || 0),
    transDocDate: t?.trans_doc_dt ? dmy(String(t.trans_doc_dt)) : '', vehicleNo: vehicle || '', vehicleType: t?.odc ? 'O' : 'R',
    itemList: goods.map((l: any) => ({ productName: String(l.item).slice(0, 100), hsnCode: Number(l.hsn) || 0, quantity: l.qty, qtyUnit: l.uqc || 'OTH', taxableAmount: l.taxable,
      cgstRate: l.cgst ? l.gst_rate / 2 : 0, sgstRate: l.sgst ? l.gst_rate / 2 : 0, igstRate: l.igst ? l.gst_rate : 0, cessRate: 0 })),
  };
  return { json, errors, required: goods.length > 0 && total > limit, limit, total, vehicle, tid, km, mode };
}

const row = (db: Db, src: any) => db.query(`select *, to_char(generated_at,'YYYY-MM-DD HH24:MI') gen, to_char(valid_until at time zone 'Asia/Kolkata','DD-MM-YYYY HH24:MI') valid_ist from ewaybill where ${src.kind === 'voucher' ? 'voucher_id' : 'trade_doc_id'} = $1 order by generated_at desc`, [src.id]);

export function registerEwaybill(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/ewaybill', h(async (req) => {
    const c = companyOf(req); const q: any = req.query || {};
    const from = /^\d{4}-\d{2}-\d{2}$/.test(q.from) ? q.from : '2000-01-01', to = /^\d{4}-\d{2}-\d{2}$/.test(q.to) ? q.to : '2999-12-31';
    const limit = Number(await setting(db, c, 'gst.eway_limit') ?? 50000) || 50000;
    const rows = (await db.query(`
      select 'voucher' src, v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, v.status, v.doc->'party'->>'name' party, (v.doc #>> '{totals,total}')::float total,
        exists (select 1 from voucher_item vi join item i on i.id = vi.item_id where vi.voucher_id = v.id and not i.is_service) goods
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and v.date between $2 and $3 and ${SALES}
      union all
      select 'doc', d.id, d.number, to_char(d.date,'YYYY-MM-DD'), d.status, d.doc->'party'->>'name', (d.doc #>> '{totals,total}')::float,
        exists (select 1 from trade_doc_line l join item i on i.id = l.item_id where l.doc_id = d.id and not i.is_service)
      from trade_doc d where d.company_id = $1 and d.kind = 'delivery_challan' and d.date between $2 and $3 order by 4, 3`, [c, from, to])).rows;
    const ewbs = (await db.query(`select coalesce(voucher_id, trade_doc_id) src_id, ewb_no, status, valid_until, to_char(valid_until at time zone 'Asia/Kolkata','DD-MM-YYYY HH24:MI') valid_ist, vehicle_no from ewaybill where company_id = $1 order by generated_at`, [c])).rows;
    const now = Date.now();
    for (const r of rows as any[]) {
      const e = ewbs.filter((x: any) => x.src_id === r.id); const act = e.find((x: any) => x.status === 'active');
      r.required = r.goods && r.total > limit; r.ewb = act || null;
      r.state = r.status === 'cancelled' ? 'Document cancelled' : act ? (!act.valid_until ? 'Part B pending' : new Date(act.valid_until).getTime() < now ? 'Expired' : 'Active') : !r.required ? 'Not required' : e.length ? 'Cancelled' : 'Pending';
    }
    return { from, to, limit, rows, counts: { pending: rows.filter((r: any) => r.state === 'Pending').length, active: rows.filter((r: any) => r.state === 'Active').length, partb: rows.filter((r: any) => r.state === 'Part B pending').length, expired: rows.filter((r: any) => r.state === 'Expired').length, all: rows.length } };
  }));

  app.post('/api/ewaybill/check', h(async (req) => { const c = companyOf(req); const s = await source(db, c, req.body); const b = await buildEwb(db, c, s, req.body);
    return { ...b, source: { kind: s.kind, id: s.id, number: s.number, date: s.date }, history: (await row(db, s)).rows }; }));

  app.post('/api/ewaybill', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const t: any = req.body || {};
    if (t.mode === 'live') throw new Bad('Live e-way bills need a GST Suvidha Provider, which is not connected yet. Use practice mode', 409);
    const s = await source(db, c, t); if (s.status !== 'posted' && s.status !== 'open' && s.status !== 'closed') throw new Bad(`${s.number} is cancelled`, 409);
    const b = await buildEwb(db, c, s, t); if (b.errors.length) throw new Bad(b.errors.join('; '));
    if ((await row(db, s)).rows.some((x: any) => x.status === 'active')) throw new Bad(`${s.number} already has an e-way bill`, 409);
    const now = new Date(); const no = '9' + String(Date.now()).slice(-10) + String(Math.floor(Math.random() * 10));
    const valid = b.vehicle || b.mode !== '1' ? validUntil(now, b.km, !!t.odc) : null;
    const hist = valid ? [{ at: now.toISOString(), what: 'Part B', vehicle_no: b.vehicle, reason: 'First time', place: b.json.fromPlace }] : [];
    const r = (await db.query(`insert into ewaybill (company_id, ${s.kind === 'voucher' ? 'voucher_id' : 'trade_doc_id'}, mode, ewb_no, generated_at, valid_until, distance_km, odc, trans_mode, vehicle_no, transporter_id, transporter_name, trans_doc_no, trans_doc_dt, payload, history, created_by)
      values ($1,$2,'practice',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning id, ewb_no, valid_until`,
      [c, s.id, no, now, valid, b.km, !!t.odc, b.mode, b.vehicle, b.tid, b.json.transporterName || null, b.json.transDocNo || null, /^\d{4}-\d{2}-\d{2}$/.test(t.trans_doc_dt) ? t.trans_doc_dt : null, b.json, JSON.stringify(hist), req.user.id])).rows[0];
    await audit(db, req, 'ewaybill', r.id, 'insert', null, { ewb_no: no, doc: s.number, mode: 'practice' });
    return { ...r, mode: 'practice' };
  }));

  const active = async (c: string, id: string) => { const e = (await db.query(`select * from ewaybill where id = $1 and company_id = $2`, [id, c])).rows[0];
    if (!e) throw new Bad('No such e-way bill', 404); if (e.status !== 'active') throw new Bad(`E-way bill ${e.ewb_no} is cancelled`, 409); return e; };

  /** Part B: the vehicle carrying the goods; first time starts the validity, later changes keep it. */
  app.post('/api/ewaybill/:id/vehicle', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const e = await active(c, (req.params as any).id); const b: any = req.body || {};
    const v = str(b.vehicle_no, 20).toUpperCase().replace(/[\s-]/g, ''); if (!VEHICLE.test(v)) throw new Bad('Vehicle number is not in the right format (e.g. MH12AB1234)');
    const first = !e.valid_until; const reason = first ? '4' : String(b.reason);
    if (!UPDATE_REASONS[reason] || (!first && reason === '4')) throw new Bad('Choose the reason: break down, transhipment or others');
    if (e.valid_until && new Date(e.valid_until).getTime() < Date.now()) throw new Bad(`E-way bill ${e.ewb_no} has expired; extend it first`, 409);
    const place = str(b.place, 50); if (!place) throw new Bad('Give the place the goods are moving from');
    const now = new Date(); const valid = first ? validUntil(now, e.distance_km, e.odc) : e.valid_until;
    const hist = [...e.history, { at: now.toISOString(), what: 'Part B', vehicle_no: v, reason: UPDATE_REASONS[reason], place, remark: str(b.remark, 100) || null }];
    await db.query(`update ewaybill set vehicle_no = $2, valid_until = $3, history = $4 where id = $1`, [e.id, v, valid, JSON.stringify(hist)]);
    await audit(db, req, 'ewaybill', e.id, 'update', { vehicle_no: e.vehicle_no }, { vehicle_no: v, reason: UPDATE_REASONS[reason] });
    return { ewb_no: e.ewb_no, vehicle_no: v, valid_until: valid };
  }));

  /** Extension: from 8 hours before to 8 hours after expiry, for the distance still to go, counted from now. */
  app.post('/api/ewaybill/:id/extend', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const e = await active(c, (req.params as any).id); const b: any = req.body || {};
    if (!e.valid_until) throw new Bad('Part B is not given yet: add the vehicle first', 409);
    const hrs = (Date.now() - new Date(e.valid_until).getTime()) / 36e5;
    if (hrs < -8 || hrs > 8) throw new Bad(hrs < -8 ? `Too early: extension opens 8 hours before expiry (${Math.ceil(-hrs - 8)} hours from now)` : 'Too late: extension closes 8 hours after expiry; a new e-way bill is needed', 409);
    if (!EXTEND_REASONS[String(b.reason)]) throw new Bad('Choose the reason for extending');
    const km = Math.round(Number(b.remaining_km)); if (!(km >= 1 && km <= e.distance_km)) throw new Bad(`Enter the distance still to go (1 to ${e.distance_km} km)`);
    const place = str(b.place, 50); if (!place) throw new Bad('Give the current place of the goods');
    if (b.pin && !PIN.test(String(b.pin))) throw new Bad('PIN code has 6 digits and does not start with 0');
    const now = new Date(); const valid = validUntil(now, km, e.odc);
    const hist = [...e.history, { at: now.toISOString(), what: 'Extended', reason: EXTEND_REASONS[String(b.reason)], place, remaining_km: km, remark: str(b.remark, 100) || null, from: e.valid_until }];
    await db.query(`update ewaybill set valid_until = $2, history = $3 where id = $1`, [e.id, valid, JSON.stringify(hist)]);
    await audit(db, req, 'ewaybill', e.id, 'update', { valid_until: e.valid_until }, { valid_until: valid, reason: EXTEND_REASONS[String(b.reason)] });
    return { ewb_no: e.ewb_no, valid_until: valid };
  }));

  app.post('/api/ewaybill/:id/cancel', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const e = await active(c, (req.params as any).id); const b: any = req.body || {};
    if (!CANCEL_REASONS[String(b.reason)]) throw new Bad('Choose the reason: duplicate, order cancelled, data entry mistake or others');
    const remark = str(b.remark, 100); if (!remark) throw new Bad('Give a remark for the cancellation');
    if ((Date.now() - new Date(e.generated_at).getTime()) / 36e5 > 24) throw new Bad('An e-way bill can be cancelled only within 24 hours of generation', 409);
    await db.query(`update ewaybill set status = 'cancelled', cancel_reason = $2, cancel_remark = $3, cancelled_at = now() where id = $1`, [e.id, String(b.reason), remark]);
    await audit(db, req, 'ewaybill', e.id, 'cancel', { status: 'active' }, { reason: CANCEL_REASONS[String(b.reason)], remark });
    return { ewb_no: e.ewb_no, cancelled: true };
  }));
}

/** A document with an active e-way bill cannot be changed or cancelled until the e-way bill is cancelled. */
export async function ewbGuard(db: Db, col: 'voucher_id' | 'trade_doc_id', id: string, number: string) {
  const e = (await db.query(`select ewb_no from ewaybill where ${col} = $1 and status = 'active'`, [id])).rows[0];
  if (e) throw new Bad(`${number} has e-way bill ${e.ewb_no}. Cancel the e-way bill first (within 24 hours, EW01)`, 409);
}
