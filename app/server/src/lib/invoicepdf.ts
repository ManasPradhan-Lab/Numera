// SAL-14: an invoice as a PDF (A4), and signing and checking it with a digital signature certificate (PKCS#12 / .pfx).
// Built with pdf-lib, @signpdf and node-forge (open source). Standard PDF fonts have no ₹ sign, so amounts show "Rs.".
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { pdflibAddPlaceholder } from '@signpdf/placeholder-pdf-lib';
import { SignPdf } from '@signpdf/signpdf';
import { P12Signer } from '@signpdf/signer-p12';
import forge from 'node-forge';
import { createHash, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import { DEFAULT_LAYOUT, PDF_RGB, type Layout } from '../../../shared/printlayout.ts';

const inr = (n: number) => (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dmy = (d: string) => (d || '').slice(0, 10).split('-').reverse().join('-');
const clean = (s: unknown) => String(s ?? '').replace(/[^\x20-\x7E]/g, (ch) => (ch === '₹' ? 'Rs.' : ch === '–' || ch === '—' ? '-' : ' '));
const addr = (a: any) => typeof a === 'string' ? a : a && typeof a === 'object' ? [a.line1, a.line2, a.city, a.pin, a.state].filter(Boolean).join(', ') : '';
/** PRN-04: the same title as the printed sheet (IP01), including the export declaration Rule 46 asks for. */
export function pdfTitle(v: any) {
  const d = v.doc || {};
  if (d.kind === 'credit_note' || v.kind === 'creditnote') return 'Credit Note';
  if (d.kind === 'debit_note' || v.kind === 'debitnote') return 'Debit Note';
  if (d.kind === 'bill_of_supply') return 'Bill of Supply';
  if (d.kind === 'export_invoice') return d.lut ? 'Export Invoice (supply under LUT without payment of IGST)' : 'Export Invoice (with payment of IGST)';
  return v.kind === 'purchase' ? 'Purchase Bill' : 'Tax Invoice';
}
const qrPng = async (s: string) => QRCode.toBuffer(s, { type: 'png', margin: 1, errorCorrectionLevel: 'M', width: 220 });

export type Signed = { name: string; at: Date } | null;
/** SAL-11: the print template the PDF follows (see shared/printlayout.ts). */
export type PdfTemplate = { layout: Layout; logo: Buffer | null; logo_type: string | null; signature: Buffer | null; signature_type: string | null } | null;
const PAPER: Record<string, [number, number]> = { a4: [595.28, 841.89], a5: [419.53, 595.28], letter: [612, 792] };

/** Draws the invoice. `sig` adds the "digitally signed" block; the signature itself is added by signPdf. */
export async function invoicePdf(v: any, sig: Signed = null, tpl: PdfTemplate = null) {
  const L = tpl?.layout || DEFAULT_LAYOUT; const show = L.show;
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${v.number}`); pdf.setProducer('Numera'); pdf.setCreator('Numera');
  const serif = L.font === 'serif';
  const font = await pdf.embedFont(serif ? StandardFonts.TimesRoman : StandardFonts.Helvetica), bold = await pdf.embedFont(serif ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold);
  const [W, H] = PAPER[L.paper] || PAPER.a4; const M = L.paper === 'a5' ? 28 : 40; const CW = W - 2 * M;
  const k = (L.size === 'small' ? 0.92 : L.size === 'large' ? 1.07 : 1) * (L.paper === 'a5' ? 0.8 : 1);
  let page = pdf.addPage([W, H]); const TOP = H - 42; let y = TOP;
  const ink = rgb(0.1, 0.12, 0.16), soft = rgb(0.42, 0.45, 0.5), rule = rgb(0.85, 0.87, 0.9), accent = rgb(...PDF_RGB[L.accent]);
  const text = (p: PDFPage, s: string, x: number, yy: number, size = 9, f: PDFFont = font, color = ink) => p.drawText(clean(s), { x, y: yy, size: size * k, font: f, color });
  const right = (p: PDFPage, s: string, x: number, yy: number, size = 9, f: PDFFont = font, color = ink) => { const t = clean(s); p.drawText(t, { x: x - f.widthOfTextAtSize(t, size * k), y: yy, size: size * k, font: f, color }); };
  const fit = (s: string, w: number, size = 9, f: PDFFont = font) => { let t = clean(s); if (f.widthOfTextAtSize(t, size * k) <= w) return t; while (t.length > 1 && f.widthOfTextAtSize(t + '...', size * k) > w) t = t.slice(0, -1); return t + '...'; };
  const wrap = (s: string, w: number, size = 8.5) => { const out: string[] = []; for (const para of String(s).split(/\r?\n/).map(clean)) { let cur = ''; for (const word of para.split(' ')) { const t = cur ? cur + ' ' + word : word; if (font.widthOfTextAtSize(t, size * k) > w && cur) { out.push(cur); cur = word; } else cur = t; } out.push(cur); } return out; };
  const line = (yy: number) => page.drawLine({ start: { x: M, y: yy }, end: { x: W - M, y: yy }, thickness: 0.6, color: rule });
  const img = async (b: Buffer | null, type: string | null) => !b ? null : type === 'image/png' ? pdf.embedPng(b) : pdf.embedJpg(b);
  const doc = v.doc || {}; const sup = doc.supplier || {}; const party = doc.party || doc.buyer || {};
  // Header: logo (left of the name, top right, or centred above), our name and details; title block on the right.
  const logo = show.logo ? await img(tpl?.logo || null, tpl?.logo_type || null).catch(() => null) : null;
  let nameX = M; let titleTop = TOP;
  if (logo) {
    const s = Math.min(46 * k / logo.height, 120 * k / logo.width); const lw = logo.width * s, lh = logo.height * s;
    if (L.logo_pos === 'centre') { page.drawImage(logo, { x: (W - lw) / 2, y: TOP + 12 - lh, width: lw, height: lh }); y = TOP - lh - 4; titleTop = y; }
    else if (L.logo_pos === 'right') { page.drawImage(logo, { x: W - M - lw, y: TOP + 12 - lh, width: lw, height: lh }); titleTop = TOP - lh - 4; }
    else { page.drawImage(logo, { x: M, y: TOP + 12 - lh, width: lw, height: lh }); nameX = M + lw + 10; }
  }
  const headTop = y;
  text(page, sup.trade || sup.name || '', nameX, y, 15, bold, accent); y -= 15 * k;
  if (show.tagline && L.tagline) { text(page, fit(L.tagline, 330 - (nameX - M)), nameX, y, 8.5, font, soft); y -= 11 * k; }
  if (addr(sup.address)) { text(page, fit(addr(sup.address), 330 - (nameX - M)), nameX, y, 8.5, font, soft); y -= 11 * k; }
  if (show.contact && (sup.phone || sup.email)) { text(page, fit([sup.phone, sup.email].filter(Boolean).join(' | '), 330 - (nameX - M)), nameX, y, 8.5, font, soft); y -= 11 * k; }
  if (sup.gstin) { text(page, `GSTIN ${sup.gstin}`, nameX, y, 8.5, font, soft); y -= 11 * k; }
  if (sup.state) { text(page, `State ${v.state_names?.supplier ? v.state_names.supplier + ', ' : ''}code ${sup.state}`, nameX, y, 8.5, font, soft); y -= 11 * k; }
  let ty = Math.min(titleTop, headTop);
  const title = pdfTitle(v); const copyLbl = v.kind === 'sales' && !doc.against ? (v.copy_label || 'Original for Recipient') : '';
  if (copyLbl) { right(page, copyLbl.toUpperCase(), W - M, ty + 2, 7, bold, soft); ty -= 10 * k; }
  const tSize = title.length > 30 ? 9.5 : 13;
  right(page, title, W - M, ty, tSize, bold, accent); ty -= (tSize + 3) * k;
  if (doc.kind === 'bill_of_supply') { right(page, 'Composition taxable person, not eligible to collect tax on supplies', W - M, ty, 7, font, soft); ty -= 10 * k; }
  right(page, `No. ${v.number}`, W - M, ty, 9.5, bold); ty -= 13 * k; right(page, `Date ${dmy(v.date)}`, W - M, ty); ty -= 13 * k;
  if (doc.against) { right(page, `Against ${doc.against.number}${doc.against.ref_no && v.kind === 'debitnote' ? ' (' + doc.against.ref_no + ')' : ''} dated ${dmy(doc.against.date)}`, W - M, ty, 8.5); ty -= 12 * k; }
  if (doc.due_date && !doc.against) { right(page, `Due ${dmy(doc.due_date)}`, W - M, ty); ty -= 13 * k; }
  y = Math.min(y, ty + 4) - 6; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1, color: accent }); y -= 16 * k;
  const midX = M + CW * 0.56; const sn = v.state_names || {};
  const abroad = doc.kind === 'export_invoice' && !party.gstin && (doc.pos === '96' || v.party_treatment === 'overseas');
  text(page, v.kind === 'debitnote' ? 'To (supplier)' : 'Bill to', M, y, 8, font, soft); text(page, 'Place of supply', midX, y, 8, font, soft); y -= 12 * k;
  const py = y;
  text(page, fit(party.trade || party.name || '', CW * 0.54), M, y, 10, bold); y -= 12 * k;
  const pc = v.party_contact || {};
  const pa = addr(party.address) || [party.city, party.pin].filter(Boolean).join(' - ') || [pc.address, pc.city, pc.pin].filter(Boolean).join(', ');
  if (pa) { text(page, fit(pa, CW * 0.54), M, y, 8.5, font, soft); y -= 11 * k; }
  text(page, party.gstin ? `GSTIN ${party.gstin}` : abroad ? 'Outside India (export)' : 'Unregistered', M, y, 8.5, font, soft); y -= 11 * k;
  if (party.state && !abroad) { text(page, `State ${sn.party ? sn.party + ', ' : ''}code ${party.state}`, M, y, 8.5, font, soft); y -= 11 * k; }
  let ry = py;
  text(page, fit(`${doc.pos || ''} ${v.pos_name || ''}`.trim(), CW * 0.42), midX, ry, 10); ry -= 12 * k;
  if (doc.kind !== 'bill_of_supply') { text(page, `Tax payable on reverse charge: ${doc.rcm?.total ? 'Yes' : 'No'}`, midX, ry, 8.5, font, soft); ry -= 11 * k; }
  if (v.ref_no && v.kind === 'sales') { text(page, fit(`Order ref. ${v.ref_no}`, CW * 0.42), midX, ry, 8.5, font, soft); ry -= 11 * k; }
  y = Math.min(y, ry);
  // e-Invoice: IRN, acknowledgement and the signed QR code (Rule 48(4)); a practice IRN says so.
  const e = v.einvoice;
  if (e?.irn) {
    const q = e.signed_qr ? await pdf.embedPng(await qrPng(e.signed_qr)).catch(() => null) : null; const qs = 62 * k;
    y -= 4; const top = y; if (q) page.drawImage(q, { x: M, y: top - qs + 8, width: qs, height: qs });
    const tx = q ? M + qs + 8 : M;
    if (e.mode === 'practice') { text(page, 'PRACTICE: not a valid e-invoice', tx, y, 8, bold, rgb(0.7, 0.35, 0)); y -= 11 * k; }
    text(page, `IRN ${e.irn}`, tx, y, 7.5, font, ink); y -= 10 * k; text(page, `Ack No. ${e.ack_no || ''}  Ack Date ${e.ack_dt || ''}`, tx, y, 7.5, font, soft); y -= 10 * k;
    if (q) y = Math.min(y, top - qs + 4);
  }
  y -= 8;
  // Lines: columns are shares of the width, so A5 and Letter keep the same layout as A4.
  const X = (f: number) => M + CW * f;
  // PRN-04: rate and amount of tax on each line (Rule 46(i),(j)), then the line amount.
  const cols = [{ h: '#', x: M, w: 16 }, { h: 'Item', x: X(0.035), w: CW * 0.3 }, { h: 'HSN/SAC', x: X(0.335), w: CW * 0.09 }, { h: 'Qty', x: X(0.5), r: true }, { h: 'Rate', x: X(0.6), r: true }, { h: 'Taxable', x: X(0.715), r: true }, { h: 'GST %', x: X(0.775), r: true }, { h: doc.intra ? 'CGST+SGST' : 'IGST', x: X(0.88), r: true }, { h: 'Amount', x: W - M, r: true }];
  const head = () => { page.drawRectangle({ x: M, y: y - 4, width: CW, height: 16 * k, color: rgb(0.95, 0.96, 0.98) }); for (const c of cols) c.r ? right(page, c.h, c.x, y, 8, bold) : text(page, c.h, c.x + 2, y, 8, bold); y -= 18 * k; };
  head();
  (v.lines || []).forEach((l: any, i: number) => {
    if (y < 150) { page = pdf.addPage([W, H]); y = TOP; head(); }
    const tax = (l.cgst || 0) + (l.sgst || 0) + (l.igst || 0) + (l.cess || 0);
    text(page, String(i + 1), M + 2, y); text(page, fit(l.item || l.name || l.description || '', CW * 0.295), X(0.035) + 2, y); text(page, fit(String(l.hsn || ''), CW * 0.09), X(0.335) + 2, y);
    right(page, `${Number(l.qty).toLocaleString('en-IN')} ${l.uqc || ''}`, X(0.5), y); right(page, inr(l.rate), X(0.6), y); right(page, inr(l.taxable), X(0.715), y);
    right(page, doc.kind === 'bill_of_supply' ? '-' : l.gst_rate != null ? String(l.gst_rate) : '', X(0.775), y); right(page, inr(tax), X(0.88), y); right(page, inr((l.taxable || 0) + tax), W - M, y);
    if (show.description && l.description && l.item) { y -= 10 * k; text(page, fit(l.description, CW * 0.295, 7.5), X(0.035) + 2, y, 7.5, font, soft); }
    y -= 14 * k; page.drawLine({ start: { x: M, y: y + 9 * k }, end: { x: W - M, y: y + 9 * k }, thickness: 0.3, color: rule });
  });
  for (const x of doc.charges || []) {
    if (y < 150) { page = pdf.addPage([W, H]); y = TOP; head(); }
    const tax = (x.cgst || 0) + (x.sgst || 0) + (x.igst || 0);
    text(page, fit(x.name || '', CW * 0.295), X(0.035) + 2, y); text(page, String(x.hsn || ''), X(0.335) + 2, y); right(page, inr(x.taxable), X(0.715), y);
    right(page, x.gst_rate != null ? String(x.gst_rate) : '', X(0.775), y); right(page, inr(tax), X(0.88), y); right(page, inr((x.taxable || 0) + tax), W - M, y);
    y -= 14 * k; page.drawLine({ start: { x: M, y: y + 9 * k }, end: { x: W - M, y: y + 9 * k }, thickness: 0.3, color: rule });
  }
  // Totals (right) with the HSN summary beside them (left).
  const t = doc.totals || {}; y -= 6; const totTop = y;
  const row = (label: string, val: number, b = false) => { if (!val && !b) return; text(page, label, W - M - CW * 0.39, y, 9, b ? bold : font); right(page, inr(val), W - M, y, b ? 10.5 : 9, b ? bold : font); y -= (b ? 16 : 13) * k; };
  row('Taxable value', t.taxable || 0); row('CGST', t.cgst); row('SGST', t.sgst); row('IGST', t.igst); row('Cess', t.cess); row('Round off', t.round);
  line(y + 8); row(doc.against ? 'Note total (Rs.)' : 'Total (Rs.)', t.total || 0, true);
  if (doc.tcs?.tax) { row(`TCS @ ${doc.tcs.rate}%`, doc.tcs.tax); row('Total receivable (Rs.)', t.net || 0, true); }
  if (doc.fx) { text(page, `Invoice value ${doc.fx.currency} ${inr(doc.fx.total)} at Rs. ${doc.fx.rate} per ${doc.fx.currency}`, W - M - CW * 0.39, y, 8, font, soft); y -= 12 * k; }
  const hs = (v.hsnSummary || []) as any[];
  if (show.hsn_summary && hs.length && doc.kind !== 'bill_of_supply') {
    const hx = [M, M + CW * 0.2, M + CW * 0.27, M + CW * 0.4, M + CW * 0.53]; let hy = totTop;
    text(page, 'HSN/SAC', hx[0], hy, 7.5, bold, soft); right(page, 'Taxable', hx[1], hy, 7.5, bold, soft); right(page, 'Rate', hx[2], hy, 7.5, bold, soft);
    right(page, doc.intra ? 'CGST' : 'IGST', hx[3], hy, 7.5, bold, soft); if (doc.intra) right(page, 'SGST', hx[4], hy, 7.5, bold, soft); hy -= 11 * k;
    for (const x of hs.slice(0, 12)) { text(page, String(x.hsn || ''), hx[0], hy, 7.5); right(page, inr(x.taxable), hx[1], hy, 7.5); right(page, `${x.gst_rate}%`, hx[2], hy, 7.5);
      right(page, inr(doc.intra ? x.cgst : x.igst), hx[3], hy, 7.5); if (doc.intra) right(page, inr(x.sgst), hx[4], hy, 7.5); hy -= 10 * k; }
    y = Math.min(y, hy) - 4;
  }
  const note = (s: string, size = 8.5) => { for (const ln of wrap(s, CW, size)) { if (y < 120) { page = pdf.addPage([W, H]); y = TOP; } text(page, ln, M, y, size, font, soft); y -= (size + 3) * k; } };
  if (show.words && doc.words) note(`Amount in words: ${doc.words}`);
  if (show.bank && v.bank) note(`Bank: ${v.bank.name} | A/c ${v.bank.acno}${v.bank.ifsc ? ' | IFSC ' + v.bank.ifsc : ''}`);
  if (doc.reason) note(`Reason: ${doc.reason}`);
  if (show.upi && v.upi?.id) {
    const q = v.upi.link ? await pdf.embedPng(await qrPng(v.upi.link)).catch(() => null) : null; const qs = 56 * k;
    if (q && y - qs > 130) { page.drawImage(q, { x: M, y: y - qs + 6, width: qs, height: qs }); text(page, `Scan to pay Rs. ${inr(v.upi.amount)}`, M + qs + 8, y - 8, 8.5, bold); text(page, `UPI ${v.upi.id}`, M + qs + 8, y - 20, 8, font, soft); y -= qs + 4; }
    else note(`Pay by UPI to ${v.upi.id}`);
  }
  const terms = doc.terms || L.terms; if (show.terms && terms) note(`Terms: ${terms}`, 8);
  if (show.certified && v.kind !== 'purchase') note('Certified that the particulars given above are true and correct.', 8);

  // Signature block
  if (y < 110) { page = pdf.addPage([W, H]); y = TOP; }
  const sy = Math.max(60, Math.min(y - 30, 140));
  right(page, `For ${sup.trade || sup.name || ''}`, W - M, sy + 50, 9, bold);
  if (sig) {
    page.drawRectangle({ x: W - M - 210, y: sy - 4, width: 210, height: 40, borderColor: rgb(0.12, 0.39, 0.88), borderWidth: 0.8, color: rgb(0.92, 0.95, 0.99) });
    text(page, fit(`Digitally signed by ${sig.name}`, 200, 8, bold), W - M - 204, sy + 22, 8, bold);
    const ist = new Date(sig.at.getTime() + 330 * 60000).toISOString(); text(page, `Date: ${dmy(ist)} ${ist.slice(11, 19)} IST`, W - M - 204, sy + 9, 7.5);
    text(page, 'Signature valid only in the PDF file', W - M - 204, sy - 1, 6.5, font, soft);
  } else {
    const sg = show.signature ? await img(tpl?.signature || null, tpl?.signature_type || null).catch(() => null) : null;
    if (sg) { const s = Math.min(34 / sg.height, 130 / sg.width); page.drawImage(sg, { x: W - M - sg.width * s, y: sy + 10, width: sg.width * s, height: sg.height * s }); }
    if (L.signatory) right(page, L.signatory + (L.designation ? ', ' + L.designation : ''), W - M, sy, 8.5, bold);
    right(page, 'Authorised Signatory', W - M, L.signatory ? sy - 11 : sy, 8.5, font);
  }
  if (show.footer && L.footer) { const f = fit(L.footer, CW, 7.5); right(page, f, W / 2 + font.widthOfTextAtSize(f, 7.5 * k) / 2, 48, 7.5, font, soft); }
  text(page, 'This is a computer-generated document.', M, 34, 7, font, soft);
  return pdf;
}

/** Adds a PKCS#7 detached signature (adbe.pkcs7.detached) to the PDF with the certificate. */
export async function signPdf(pdf: PDFDocument, p12: Buffer, passphrase: string, meta: { name: string; reason: string; location: string; contact?: string }, at = new Date()) {
  pdflibAddPlaceholder({ pdfDoc: pdf, reason: meta.reason, contactInfo: meta.contact || '', name: meta.name, location: meta.location, signingTime: at, signatureLength: 16384 } as any);
  const bytes = Buffer.from(await pdf.save({ useObjectStreams: false }));
  const signer = new P12Signer(p12, { passphrase });
  return new SignPdf().sign(bytes, signer, at);
}

/** Reads a .pfx: the signer's name, issuer, serial and validity. Throws on a wrong password or a file without a key. */
export function readP12(p12: Buffer, passphrase: string) {
  let p: forge.pkcs12.Pkcs12Pfx;
  try { p = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(forge.util.createBuffer(p12.toString('binary'))), false, passphrase); }
  catch { throw new Error('Could not open the certificate file: wrong password or not a .pfx/.p12 file'); }
  const keys = [...(p.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] || []), ...(p.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] || [])];
  const certs = (p.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] || []).map(b => b.cert!).filter(Boolean);
  if (!keys.length || !certs.length) throw new Error('The file has no private key and certificate: export the signing certificate with its key as .pfx');
  const key = keys[0].key as forge.pki.rsa.PrivateKey;
  const cert = certs.find(c => (c.publicKey as forge.pki.rsa.PublicKey).n?.equals(key.n)) || certs[0];
  const attr = (o: any, n: string) => o.getField(n)?.value || null;
  return { subject: attr(cert.subject, 'CN') || 'Unknown', org: attr(cert.subject, 'O'), issuer: attr(cert.issuer, 'CN') || attr(cert.issuer, 'O') || 'Unknown', serial: cert.serialNumber,
    valid_from: cert.validity.notBefore, valid_to: cert.validity.notAfter, self_signed: cert.isIssuer(cert) };
}

/** Checks a signed PDF: the signed bytes are unchanged and the signature matches the certificate inside. */
export function verifyPdf(buf: Buffer) {
  const s = buf.toString('latin1'); const at = s.lastIndexOf('/ByteRange');
  if (at < 0) return { signed: false, valid: false, signer: null as string | null, signed_at: null as string | null, sha256: createHash('sha256').update(buf).digest('hex') };
  const m = s.slice(at).match(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/); if (!m) throw new Error('Signature not readable');
  const [a, b, c, d] = m.slice(1).map(Number);
  const signedPart = Buffer.concat([buf.subarray(a, a + b), buf.subarray(c, c + d)]);
  const hex = s.slice(a + b, c).replace(/[<>\s]/g, '').replace(/(00)+$/, '');
  let signer: string | null = null, signedAt: string | null = null, valid = false;
  try {
    const p7: any = forge.pkcs7.messageFromAsn1(forge.asn1.fromDer(forge.util.hexToBytes(hex.length % 2 ? hex + '0' : hex), { parseAllBytes: false } as any));
    const cert = p7.certificates[0]; signer = cert.subject.getField('CN')?.value ?? null;
    const attrs = p7.rawCapture.authenticatedAttributes as any[];
    const set = forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SET, true, attrs);
    let digestAttr = '', time = '';
    for (const at2 of attrs) {
      const oid = forge.asn1.derToOid(at2.value[0].value); const v = at2.value[1].value[0];
      if (oid === forge.pki.oids.messageDigest) digestAttr = v.value; if (oid === forge.pki.oids.signingTime) time = v.value;
    }
    const content = forge.md.sha256.create(); content.update(signedPart.toString('binary'));
    const md = forge.md.sha256.create(); md.update(forge.asn1.toDer(set).getBytes());
    valid = content.digest().getBytes() === digestAttr && (cert.publicKey as forge.pki.rsa.PublicKey).verify(md.digest().getBytes(), p7.rawCapture.signature);
    if (time) { const tt = forge.asn1.utcTimeToDate(time); signedAt = tt.toISOString(); }
  } catch { valid = false; }
  return { signed: true, valid, signer, signed_at: signedAt, sha256: createHash('sha256').update(buf).digest('hex') };
}

// The .pfx is kept encrypted (AES-256-GCM) with a key from the server secret; its password is never stored.
const keyOf = () => createHash('sha256').update(String(process.env.SESSION_SECRET || 'numera-local') + '|dsc').digest();
export function sealP12(p12: Buffer) { const iv = randomBytes(12); const c = createCipheriv('aes-256-gcm', keyOf(), iv); const enc = Buffer.concat([c.update(p12), c.final()]); return Buffer.concat([iv, c.getAuthTag(), enc]); }
export function openP12(sealed: Buffer) { const d = createDecipheriv('aes-256-gcm', keyOf(), sealed.subarray(0, 12)); d.setAuthTag(sealed.subarray(12, 28)); return Buffer.concat([d.update(sealed.subarray(28)), d.final()]); }
