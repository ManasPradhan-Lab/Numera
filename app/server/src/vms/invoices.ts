// VMS-03 Invoice integration (Vendors › Invoices: VIN2 Supplier Invoices; supplier login: Invoices tab).
// Suppliers send invoices into Numera instead of e-mailing PDFs:
//  - PO flip: in its portal login the supplier picks an open purchase order, the quantities it is billing and its invoice
//    number; rates and GST come from the PO, so nothing is retyped and nothing can be overbilled.
//  - e-invoice: the supplier (or the buyer, from an e-mail) gives the IRP's signed QR text or the e-invoice JSON. Numera
//    reads the IRN, GSTINs, number, date, items and totals and checks them: buyer GSTIN is ours, seller GSTIN is the supplier's,
//    the IRN is the hash of seller GSTIN + year + type + number, totals add up, CGST+SGST or IGST fits the states, no duplicate
//    number or IRN. The IRP's signature itself is not verified (that needs NIC's public key through a GSP).
// The buyer books an invoice as a purchase bill in one step: each line is taken from the goods receipt of that PO line when
// one is waiting to be billed (so stock is not counted twice), else from the PO line.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { createHash } from 'node:crypto';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst, GSTIN } from '../routes/common.ts';
import { fileOf } from '../routes/vendors.ts';
import { vpSession } from '../routes/vendorportal.ts';
import { doneQty } from '../routes/orders.ts';
import { books } from './books.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
export const normNo = (s: string) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^0+/, '');
const fyOf = (d: string) => { const y = +d.slice(0, 4), m = +d.slice(5, 7); const s = m >= 4 ? y : y - 1; return `${s}-${String(s + 1).slice(2)}`; };
/** The IRN as the IRP makes it: SHA-256 of seller GSTIN, financial year (2026-27), document type and number. */
export const irnOf = (gstin: string, date: string, typ: string, no: string) => createHash('sha256').update(`${gstin}${fyOf(date)}${typ}${no}`.toUpperCase()).digest('hex');
export const VMS_INV_OPEN = ['/api/vp/invoiceable', '/api/vp/invoices'];

const dmy = (s: any) => { const t = String(s || ''); const m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? `${m[3]}-${m[2]}-${m[1]}` : isDate(t) ? t : null; };
const b64 = (s: string) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
const jwtData = (t: string) => { const p = t.trim().split('.'); if (p.length !== 3) return null; try { const o = JSON.parse(b64(p[1])); return typeof o.data === 'string' ? JSON.parse(o.data) : o.data ?? o; } catch { return null; } };

export type Einv = { irn: string | null; ack_no: string | null; ack_date: string | null; seller_gstin: string | null; buyer_gstin: string | null; doc_type: string; doc_no: string | null; doc_date: string | null;
  total: number | null; taxable: number | null; cgst: number; sgst: number; igst: number; items: { desc: string; hsn: string; qty: number; uqc: string; rate: number; taxable: number; gst_rate: number; total: number }[]; item_count: number | null; signed_qr: string | null; source: 'qr' | 'json' };
/** Reads the IRP's signed QR text (a JWT) or the e-invoice JSON (IRP request schema 1.1, or the IRP's reply with SignedInvoice). */
export function readEinvoice(input: unknown): Einv {
  let o: any = input; let qr: string | null = null;
  if (typeof o === 'string') { const t = o.trim(); if (t.startsWith('{')) { try { o = JSON.parse(t); } catch { throw new Bad('This is not valid JSON'); } } else { const d = jwtData(t); if (!d) throw new Bad('Paste the e-invoice JSON or the signed QR code text (three parts separated by dots)'); qr = t;
    return { irn: d.Irn ?? null, ack_no: d.AckNo != null ? String(d.AckNo) : null, ack_date: dmy(String(d.AckDt ?? d.IrnDt ?? '').slice(0, 10)), seller_gstin: d.SellerGstin ?? null, buyer_gstin: d.BuyerGstin ?? null, doc_type: d.DocTyp ?? 'INV', doc_no: d.DocNo ?? null,
      doc_date: dmy(d.DocDt), total: d.TotInvVal != null ? +d.TotInvVal : null, taxable: null, cgst: 0, sgst: 0, igst: 0, items: [], item_count: d.ItemCnt != null ? +d.ItemCnt : null, signed_qr: qr, source: 'qr' }; } }
  if (!o || typeof o !== 'object') throw new Bad('Give the e-invoice JSON or QR text');
  if (Array.isArray(o)) o = o[0];
  if (o.Data && typeof o.Data === 'object') o = o.Data;          // some GSPs wrap the reply
  const inv = typeof o.SignedInvoice === 'string' ? jwtData(o.SignedInvoice) ?? o : o;
  qr = typeof o.SignedQRCode === 'string' ? o.SignedQRCode : null;
  const items = (Array.isArray(inv.ItemList) ? inv.ItemList : []).map((x: any) => ({ desc: String(x.PrdDesc ?? ''), hsn: String(x.HsnCd ?? ''), qty: +x.Qty || 0, uqc: String(x.Unit ?? 'NOS'), rate: +x.UnitPrice || 0, taxable: +x.AssAmt || 0, gst_rate: +x.GstRt || 0, total: +x.TotItemVal || 0 }));
  const v = inv.ValDtls ?? {};
  return { irn: o.Irn ?? inv.Irn ?? null, ack_no: o.AckNo != null ? String(o.AckNo) : inv.AckNo != null ? String(inv.AckNo) : null, ack_date: (o.AckDt ?? inv.AckDt) ? String(o.AckDt ?? inv.AckDt).slice(0, 10) : null,
    seller_gstin: inv.SellerDtls?.Gstin ?? null, buyer_gstin: inv.BuyerDtls?.Gstin ?? null, doc_type: inv.DocDtls?.Typ ?? 'INV', doc_no: inv.DocDtls?.No ?? null, doc_date: dmy(inv.DocDtls?.Dt),
    total: v.TotInvVal != null ? +v.TotInvVal : null, taxable: v.AssVal != null ? +v.AssVal : null, cgst: +v.CgstVal || 0, sgst: +v.SgstVal || 0, igst: +v.IgstVal || 0, items, item_count: items.length || null, signed_qr: qr, source: 'json' };
}

type Check = { key: string; ok: boolean; text: string };
/** Checks on an invoice from a supplier. ours: the company's GSTINs; supplier: the supplier ledger's GSTIN; dupNo / dupIrn: where the same number / IRN already is. */
export function invoiceChecks(e: Partial<Einv> & { doc_no: string | null; doc_date: string | null; total: number | null }, o: { ours: string[]; supplier: string | null; dupNo?: string | null; dupIrn?: string | null; poTotal?: number | null; lineTotal?: number | null }): Check[] {
  const out: Check[] = [];
  if (e.buyer_gstin !== undefined && e.buyer_gstin !== null) out.push({ key: 'buyer', ok: o.ours.includes(e.buyer_gstin), text: o.ours.includes(e.buyer_gstin) ? `Billed to our GSTIN ${e.buyer_gstin}` : `Billed to ${e.buyer_gstin}, which is not our GSTIN (${o.ours.join(', ') || 'none set'})` });
  if (e.seller_gstin) out.push({ key: 'seller', ok: !!o.supplier && e.seller_gstin === o.supplier, text: !o.supplier ? `Seller GSTIN ${e.seller_gstin}: the supplier has no GSTIN with us` : e.seller_gstin === o.supplier ? `From the supplier's GSTIN ${e.seller_gstin}` : `Seller GSTIN ${e.seller_gstin} is not the supplier's ${o.supplier}` });
  if (e.irn !== undefined && e.irn !== null) { const fmt = /^[0-9a-f]{64}$/i.test(e.irn);
    const want = fmt && e.seller_gstin && e.doc_no && e.doc_date ? irnOf(e.seller_gstin, e.doc_date, e.doc_type || 'INV', e.doc_no) : null;
    out.push({ key: 'irn', ok: fmt && (!want || want === e.irn.toLowerCase()), text: !fmt ? `IRN ${e.irn} is not 64 hex characters` : want && want !== e.irn.toLowerCase() ? 'IRN does not match the seller GSTIN, year, type and number on the invoice' : 'IRN matches the invoice details' }); }
  if (e.items?.length && e.total != null) { const sum = r2(e.items.reduce((a, x) => a + x.total, 0)); const ok = Math.abs(sum - e.total) <= 1;
    out.push({ key: 'total', ok, text: ok ? `Items add up to the total ₹${e.total}` : `Items add up to ₹${sum}, invoice total is ₹${e.total}` }); }
  if (e.seller_gstin && e.buyer_gstin && (e.cgst || e.sgst || e.igst)) { const intra = e.seller_gstin.slice(0, 2) === e.buyer_gstin.slice(0, 2); const ok = intra ? !e.igst && Math.abs((e.cgst ?? 0) - (e.sgst ?? 0)) <= 1 : !e.cgst && !e.sgst;
    out.push({ key: 'tax', ok, text: ok ? (intra ? 'CGST and SGST: same state' : 'IGST: other state') : intra ? 'Same state, so CGST and SGST are due, not IGST' : 'Different states, so IGST is due, not CGST and SGST' }); }
  if (o.lineTotal != null && e.total != null) { const ok = Math.abs(o.lineTotal - e.total) <= 1; out.push({ key: 'po', ok, text: ok ? `Matches the PO lines billed (₹${o.lineTotal})` : `PO lines billed come to ₹${o.lineTotal}, invoice says ₹${e.total}` }); }
  out.push({ key: 'dup', ok: !o.dupNo && !o.dupIrn, text: o.dupIrn ? `The same IRN is already ${o.dupIrn}` : o.dupNo ? `Invoice ${e.doc_no} from this supplier is already ${o.dupNo}` : 'Not a duplicate' });
  if (e.doc_date && e.doc_date > todayIst()) out.push({ key: 'date', ok: false, text: `Invoice date ${e.doc_date} is in the future` });
  return out;
}

/** Spreads a billed quantity over the GRN lines of that PO line still to be billed (oldest first), then the PO line itself. */
export function sourcesFor(qty: number, grn: { doc_id: string; line_no: number; left: number }[], poLeft: number, po: { doc_id: string; line_no: number }) {
  let need = r3(qty); const out: { from_doc_id: string; from_line_no: number; qty: number }[] = [];
  for (const g of grn) { if (need <= 0.0005) break; const q = r3(Math.min(need, g.left)); if (q > 0) { out.push({ from_doc_id: g.doc_id, from_line_no: g.line_no, qty: q }); need = r3(need - q); } }
  if (need > 0.0005) { if (need - poLeft > 0.0005) return { out, short: r3(need - poLeft) }; out.push({ from_doc_id: po.doc_id, from_line_no: po.line_no, qty: need }); }
  return { out, short: 0 };
}

export function registerVmsInvoices(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  const ours = async (c: string) => (await db.query(`select gstin from gst_registration where company_id = $1`, [c])).rows.map((r: any) => r.gstin as string);
  const nextNo = async (c: string) => `SIV/${String(+(await db.query(`select coalesce(max((regexp_match(number, '(\\d+)$'))[1]::int), 0) n from vms_invoice where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0')}`;
  /** Billed so far against each PO line by supplier invoices not rejected (booked ones are also in doneQty, so only unbooked count here). */
  const pendingInv = async (po: string) => { const m = new Map<number, number>();
    for (const r of (await db.query(`select lines from vms_invoice where po_id = $1 and status = 'submitted'`, [po])).rows) for (const l of r.lines) if (l.po_line_no) m.set(l.po_line_no, r3((m.get(l.po_line_no) ?? 0) + l.qty));
    return m; };
  /** Open PO lines this supplier can still bill. */
  const invoiceable = async (c: string, ledger: string) => {
    const pos = (await db.query(`select d.id, d.number, to_char(d.date,'YYYY-MM-DD') date from trade_doc d where d.company_id = $1 and d.party_ledger_id = $2 and d.kind = 'purchase_order' and d.status = 'open' and d.approval = 'approved' order by d.date, d.number`, [c, ledger])).rows;
    for (const p of pos) { const done = await doneQty(db, p.id); const inv = await pendingInv(p.id);
      p.lines = (await db.query(`select l.line_no, l.item_id, i.name item, coalesce(l.description, i.name) description, i.hsn, l.qty::float qty, l.uqc, l.rate::float rate, l.discount_pct::float discount_pct, l.gst_rate::float gst_rate from trade_doc_line l join item i on i.id = l.item_id where l.doc_id = $1 order by l.line_no`, [p.id])).rows
        .map((l: any) => ({ ...l, left: r3(l.qty - (done.get(l.line_no) ?? 0) - (inv.get(l.line_no) ?? 0)) })).filter((l: any) => l.left > 0.0005); }
    return pos.filter(p => p.lines.length); };
  const dupOf = async (c: string, ledger: string, no: string | null, irn: string | null, except: string | null) => {
    const n = no ? normNo(no) : null;
    const dupIrn = irn ? (await db.query(`select number from vms_invoice where company_id = $1 and lower(irn) = lower($2) and status <> 'rejected' and id is distinct from $3 limit 1`, [c, irn, except])).rows[0]?.number ?? null : null;
    const dupNo = n ? ((await db.query(`select number from vms_invoice where company_id = $1 and ledger_id = $2 and no_norm = $3 and status <> 'rejected' and id is distinct from $4 limit 1`, [c, ledger, n, except])).rows[0]?.number
      ?? (await db.query(`select v.number from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and v.party_ledger_id = $2 and vt.base_type = 'purchase' and v.status <> 'cancelled' and regexp_replace(regexp_replace(upper(coalesce(v.ref_no,'')), '[^A-Z0-9]', '', 'g'), '^0+', '') = $3 limit 1`, [c, ledger, n])).rows[0]?.number) ?? null : null;
    return { dupNo: dupNo ? `entered as ${dupNo}` : null, dupIrn: dupIrn ? `in ${dupIrn}` : null };
  };
  /** Lines of a PO flip, priced from the PO. */
  const flipLines = async (c: string, ledger: string, poId: string, want: { line_no: number; qty: number }[]) => {
    const po = (await invoiceable(c, ledger)).find(p => p.id === poId); if (!po) throw new Bad('Choose one of your open purchase orders');
    const lines = []; for (const w of want) { const l = po.lines.find((x: any) => x.line_no === +w.line_no); const q = r3(+w.qty); if (!(q > 0)) continue;
      if (!l) throw new Bad(`Line ${w.line_no} of ${po.number} has nothing left to bill`); if (q - l.left > 0.0005) throw new Bad(`Line ${w.line_no} (${l.item}): only ${l.left} ${l.uqc} left to bill on ${po.number}`);
      const taxable = r2(q * l.rate * (1 - l.discount_pct / 100)); const tax = r2(taxable * l.gst_rate / 100);
      lines.push({ po_line_no: l.line_no, item_id: l.item_id, description: l.description, hsn: l.hsn, qty: q, uqc: l.uqc, rate: l.rate, discount_pct: l.discount_pct, taxable, gst_rate: l.gst_rate, tax }); }
    if (!lines.length) throw new Bad('Give the quantity you are billing on at least one line');
    return { po, lines }; };
  const save = async (c: string, ledger: string, x: any) => { for (let k = 0; k < 5; k++) { const number = await nextNo(c);
    try { return { number, id: (await db.query(`insert into vms_invoice (company_id, ledger_id, number, source, po_id, invoice_no, no_norm, invoice_date, irn, ack_no, ack_date, signed_qr, einv, lines, taxable, tax, total, file_name, file_mime, file_data, checks, login_id, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23) returning id`,
      [c, ledger, number, x.source, x.po_id ?? null, x.invoice_no, normNo(x.invoice_no), x.invoice_date, x.irn ?? null, x.ack_no ?? null, x.ack_date ?? null, x.signed_qr ?? null, x.einv ? JSON.stringify(x.einv) : null, JSON.stringify(x.lines), x.taxable, x.tax, x.total,
        x.file?.name ?? null, x.file?.mime ?? null, x.file?.buf ?? null, JSON.stringify(x.checks), x.login_id ?? null, x.by ?? null])).rows[0].id }; }
    catch (e: any) { if (e.code !== '23505') throw e; if (/irn/.test(e.constraint || '')) throw new Bad('An invoice with this IRN is already in', 409); if (/no_norm/.test(e.constraint || '')) throw new Bad('This invoice number from you is already in', 409); } }
    throw new Bad('Could not number it, send again', 409); };

  /** Builds an invoice record from what the supplier or the buyer sent. */
  const build = async (c: string, ledger: { id: string; gstin: string | null }, b: any, source: string) => {
    let e: Einv | null = null; if (b.einvoice) e = readEinvoice(b.einvoice);
    const invoice_no = str(b.invoice_no, 30) || e?.doc_no || ''; if (!invoice_no) throw new Bad('Give your invoice number');
    const invoice_date = isDate(b.invoice_date) ? b.invoice_date : e?.doc_date ?? null; if (!invoice_date) throw new Bad('Give the invoice date');
    let lines: any[] = [], po: any = null;
    if (b.po_id) { const f = await flipLines(c, ledger.id, b.po_id, Array.isArray(b.lines) ? b.lines : []); lines = f.lines; po = f.po; }
    else if (e?.items.length) lines = e.items.map(x => ({ po_line_no: null, item_id: null, description: x.desc, hsn: x.hsn, qty: x.qty, uqc: x.uqc, rate: x.rate, discount_pct: 0, taxable: r2(x.taxable), gst_rate: x.gst_rate, tax: r2(x.total - x.taxable) }));
    else if (!e) throw new Bad('Choose the purchase order you are billing, or attach the e-invoice');
    const taxable = r2(lines.reduce((a, l) => a + l.taxable, 0)), tax = r2(lines.reduce((a, l) => a + l.tax, 0));
    const total = e?.total ?? r2(taxable + tax);
    const d = await dupOf(c, ledger.id, invoice_no, e?.irn ?? null, null);
    const checks = invoiceChecks({ ...(e ?? {}), doc_no: invoice_no, doc_date: invoice_date, total }, { ours: await ours(c), supplier: ledger.gstin, ...d, lineTotal: po ? r2(taxable + tax) : null });
    if (d.dupNo || d.dupIrn) throw new Bad(checks.find(x => x.key === 'dup')!.text, 409);
    const file = b.file ? fileOf(b) : null;
    return { source, po_id: po?.id ?? null, invoice_no, invoice_date, irn: e?.irn ?? null, ack_no: e?.ack_no ?? null, ack_date: e?.ack_date ?? null, signed_qr: e?.signed_qr ?? null, einv: e, lines, taxable, tax: e && !lines.length ? r2(e.cgst + e.sgst + e.igst) : tax, total, file, checks };
  };

  // ---------- supplier side ----------
  app.get('/api/vp/invoiceable', h(async (req) => { const v = await vpSession(req); return invoiceable(v.company_id, v.ledger_id); }));
  app.get('/api/vp/invoices', h(async (req) => { const v = await vpSession(req);
    return (await db.query(`select i.number, i.invoice_no, to_char(i.invoice_date,'YYYY-MM-DD') invoice_date, d.number po, i.total::float total, i.irn is not null einvoice, i.status, i.reason, x.number bill
      from vms_invoice i left join trade_doc d on d.id = i.po_id left join voucher x on x.id = i.voucher_id where i.company_id = $1 and i.ledger_id = $2 order by i.created_at desc limit 100`, [v.company_id, v.ledger_id])).rows; }));
  app.post('/api/vp/invoices', { bodyLimit: 8 * 1024 * 1024 }, h(async (req) => { const v = await vpSession(req);
    const l = (await db.query(`select id, gstin from ledger where id = $1`, [v.ledger_id])).rows[0];
    const x = await build(v.company_id, l, req.body || {}, req.body?.einvoice ? 'portal_einv' : 'portal_po');
    const r = await save(v.company_id, v.ledger_id, { ...x, login_id: v.login_id });
    await db.query(`insert into audit_log (company_id, entity, entity_id, action, after) values ($1,'vms_invoice',$2,'insert',$3)`, [v.company_id, r.id, JSON.stringify({ number: r.number, invoice_no: x.invoice_no, total: x.total, by: v.email })]);
    return { number: r.number, total: x.total, checks: x.checks }; }));

  // ---------- buyer side ----------
  const list = async (c: string, id?: string) => (await db.query(`select i.id, i.number, i.source, i.ledger_id, l.name supplier, l.gstin supplier_gstin, i.po_id, d.number po, i.invoice_no, to_char(i.invoice_date,'YYYY-MM-DD') invoice_date, i.irn, i.ack_no, i.ack_date,
      i.lines, i.taxable::float taxable, i.tax::float tax, i.total::float total, i.file_name, i.checks, i.status, i.reason, i.voucher_id, x.number bill, to_char(i.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') received_on ${id ? ', i.einv' : ''}
    from vms_invoice i join ledger l on l.id = i.ledger_id left join trade_doc d on d.id = i.po_id left join voucher x on x.id = i.voucher_id where i.company_id = $1 ${id ? 'and i.id = $2' : ''} order by i.status = 'submitted' desc, i.created_at desc limit 300`, id ? [c, id] : [c])).rows;
  const invOf = async (c: string, id: string) => { const r = (await list(c, id).catch(() => []))[0]; if (!r) throw new Bad('No supplier invoice like that', 404); return r; };
  app.get('/api/vms/invoices', h(async (req) => { const c = companyOf(req); const all = await list(c);
    return { invoices: all.map(i => ({ ...i, lines: i.lines.length, flags: i.checks.filter((x: any) => !x.ok).length })), counts: { waiting: all.filter(i => i.status === 'submitted').length, amount: r2(all.filter(i => i.status === 'submitted').reduce((a, i) => a + i.total, 0)), einv: all.filter(i => i.status === 'submitted' && i.irn).length } }; }));
  app.get('/api/vms/invoices/:id', h(async (req) => invOf(companyOf(req), req.params.id)));
  app.get('/api/vms/invoices/:id/file', h(async (req, reply) => { const c = companyOf(req); const r = (await db.query(`select file_name, file_mime, file_data from vms_invoice where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!r?.file_data) throw new Bad('No file with this invoice', 404);
    reply.header('content-type', r.file_mime).header('content-disposition', `inline; filename="${String(r.file_name).replace(/"/g, '')}"`).header('x-content-type-options', 'nosniff').header('content-security-policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox"); return reply.send(r.file_data); }));
  app.post('/api/vms/invoices/read', h(async (req) => { const c = companyOf(req); const e = readEinvoice(req.body?.einvoice);
    const sup = e.seller_gstin ? (await db.query(`select id, name from ledger where company_id = $1 and gstin = $2 limit 1`, [c, e.seller_gstin])).rows[0] ?? null : null; return { ...e, supplier: sup }; }));
  app.post('/api/vms/invoices/import', { bodyLimit: 8 * 1024 * 1024 }, h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const b: any = req.body || {};
    const e = readEinvoice(b.einvoice);
    const l = (await db.query(`select id, name, gstin from ledger where company_id = $1 and (($2::uuid is not null and id = $2) or ($2::uuid is null and gstin = $3)) limit 1`, [c, /^[0-9a-f-]{36}$/.test(b.ledger_id || '') ? b.ledger_id : null, e.seller_gstin])).rows[0];
    if (!l) throw new Bad(`No supplier with GSTIN ${e.seller_gstin ?? '(none)'}: onboard it or choose the supplier`);
    const x = await build(c, l, b, 'buyer_einv'); const r = await save(c, l.id, { ...x, by: req.user?.id });
    await audit(db, req, 'vms_invoice', r.id, 'insert', null, { number: r.number, supplier: l.name, invoice_no: x.invoice_no, irn: x.irn }); return { id: r.id, number: r.number, checks: x.checks }; }));
  app.post('/api/vms/invoices/:id/reject', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const i = await invOf(c, req.params.id); if (i.status !== 'submitted') throw new Bad(`${i.number} is ${i.status}`, 409);
    const why = str(req.body?.reason, 300); if (!why) throw new Bad('Tell the supplier why'); await db.query(`update vms_invoice set status = 'rejected', reason = $2, updated_at = now() where id = $1`, [i.id, why]);
    await audit(db, req, 'vms_invoice', i.id, 'update', { status: i.status }, { status: 'rejected', reason: why }); return { ok: true }; }));
  app.post('/api/vms/invoices/:id/book', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const i = await invOf(c, req.params.id); const b: any = req.body || {};
    if (i.status !== 'submitted') throw new Bad(`${i.number} is ${i.status}`, 409);
    const bad = i.checks.filter((x: any) => !x.ok && x.key !== 'dup'); if (bad.length && b.override !== true) throw new Bad('Look at these first, or book anyway: ' + bad.map((x: any) => x.text).join('; '), 422);
    const map: Record<string, string> = b.items && typeof b.items === 'object' ? b.items : {};
    const lines: any[] = [];
    for (const [k, l] of i.lines.entries()) {
      const item = l.item_id ?? map[String(k)]; if (!item) throw new Bad(`Line ${k + 1} (${l.description}): choose our item for it`);
      if (!i.po_id || !l.po_line_no) { lines.push({ item_id: item, qty: l.qty, rate: l.rate, discount_pct: l.discount_pct ?? 0 }); continue; }
      const grn = (await db.query(`select g.doc_id, g.line_no, g.qty::float qty from trade_doc_line g join trade_doc d on d.id = g.doc_id where g.from_doc_id = $1 and g.from_line_no = $2 and d.kind = 'goods_receipt' and d.status = 'open' order by d.date, d.number`, [i.po_id, l.po_line_no])).rows;
      const left = []; for (const g of grn) { const done = await doneQty(db, g.doc_id); const lf = r3(g.qty - (done.get(g.line_no) ?? 0)); if (lf > 0.0005) left.push({ doc_id: g.doc_id, line_no: g.line_no, left: lf }); }
      const poDone = await doneQty(db, i.po_id); const poLine = (await db.query(`select qty::float qty from trade_doc_line where doc_id = $1 and line_no = $2`, [i.po_id, l.po_line_no])).rows[0];
      const s = sourcesFor(l.qty, left, r3(poLine.qty - (poDone.get(l.po_line_no) ?? 0)), { doc_id: i.po_id, line_no: l.po_line_no });
      if (s.short) throw new Bad(`Line ${k + 1} (${l.description}): ${s.short} more than is left on the PO`);
      for (const x of s.out) lines.push({ item_id: item, qty: x.qty, rate: l.rate, discount_pct: l.discount_pct ?? 0, from_doc_id: x.from_doc_id, from_line_no: x.from_line_no });
    }
    const bill = await B.createPurchaseBill(req, { date: isDate(b.date) ? b.date : todayIst(), party_id: i.ledger_id, ref_no: i.invoice_no, ref_date: i.invoice_date, lines, narration: `${i.number}${i.irn ? ` IRN ${i.irn.slice(0, 12)}…` : ''} from the vendor portal` });
    await db.query(`update vms_invoice set status = 'booked', voucher_id = $2, updated_at = now() where id = $1`, [i.id, bill.id]);
    await audit(db, req, 'vms_invoice', i.id, 'update', { status: 'submitted' }, { status: 'booked', bill: bill.number }); return { bill_id: bill.id, bill: bill.number }; }));
}
