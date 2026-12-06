// SAL-14: an invoice as a PDF (A4), and signing and checking it with a digital signature certificate (PKCS#12 / .pfx).
// Built with pdf-lib, @signpdf and node-forge (open source). Standard PDF fonts have no ₹ sign, so amounts show "Rs.".
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { pdflibAddPlaceholder } from '@signpdf/placeholder-pdf-lib';
import { SignPdf } from '@signpdf/signpdf';
import { P12Signer } from '@signpdf/signer-p12';
import forge from 'node-forge';
import { createHash, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const inr = (n: number) => (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dmy = (d: string) => (d || '').slice(0, 10).split('-').reverse().join('-');
const clean = (s: unknown) => String(s ?? '').replace(/[^\x20-\x7E]/g, (ch) => (ch === '₹' ? 'Rs.' : ch === '–' || ch === '—' ? '-' : ' '));
const addr = (a: any) => typeof a === 'string' ? a : a && typeof a === 'object' ? [a.line1, a.line2, a.city, a.pin, a.state].filter(Boolean).join(', ') : '';
const TITLE: Record<string, string> = { tax_invoice: 'Tax Invoice', bill_of_supply: 'Bill of Supply', export: 'Tax Invoice (Export)', creditnote: 'Credit Note', debitnote: 'Debit Note' };

export type Signed = { name: string; at: Date } | null;

/** Draws the invoice. `sig` adds the "digitally signed" block; the signature itself is added by signPdf. */
export async function invoicePdf(v: any, sig: Signed = null) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${v.number}`); pdf.setProducer('Numera'); pdf.setCreator('Numera');
  const font = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage([595.28, 841.89]); const W = 595.28, M = 40; let y = 800;
  const ink = rgb(0.1, 0.12, 0.16), soft = rgb(0.42, 0.45, 0.5), rule = rgb(0.85, 0.87, 0.9);
  const text = (p: PDFPage, s: string, x: number, yy: number, size = 9, f: PDFFont = font, color = ink) => p.drawText(clean(s), { x, y: yy, size, font: f, color });
  const right = (p: PDFPage, s: string, x: number, yy: number, size = 9, f: PDFFont = font) => { const t = clean(s); p.drawText(t, { x: x - f.widthOfTextAtSize(t, size), y: yy, size, font: f, color: ink }); };
  const fit = (s: string, w: number, size = 9, f: PDFFont = font) => { let t = clean(s); if (f.widthOfTextAtSize(t, size) <= w) return t; while (t.length > 1 && f.widthOfTextAtSize(t + '...', size) > w) t = t.slice(0, -1); return t + '...'; };
  const line = (yy: number) => page.drawLine({ start: { x: M, y: yy }, end: { x: W - M, y: yy }, thickness: 0.6, color: rule });
  const doc = v.doc || {}; const sup = doc.supplier || {}; const party = doc.party || doc.buyer || {};
  // Header
  text(page, sup.trade || sup.name || '', M, y, 15, bold); y -= 15;
  if (addr(sup.address)) { text(page, fit(addr(sup.address), 330), M, y, 8.5, font, soft); y -= 11; }
  if (sup.gstin) { text(page, `GSTIN ${sup.gstin}`, M, y, 8.5, font, soft); y -= 11; }
  right(page, TITLE[doc.kind] || (v.kind === 'sales' ? 'Tax Invoice' : TITLE[v.kind] || 'Invoice'), W - M, 800, 13, bold);
  right(page, `No. ${v.number}`, W - M, 784, 9.5, bold); right(page, `Date ${dmy(v.date)}`, W - M, 771);
  if (doc.due_date) right(page, `Due ${dmy(doc.due_date)}`, W - M, 758);
  y = Math.min(y, 750) - 6; line(y); y -= 16;
  text(page, 'Bill to', M, y, 8, font, soft); text(page, 'Place of supply', 330, y, 8, font, soft); y -= 12;
  text(page, fit(party.name || '', 280), M, y, 10, bold); text(page, String(v.pos_name || doc.pos || party.state || ''), 330, y, 10); y -= 12;
  if (addr(party.address)) { text(page, fit(addr(party.address), 280), M, y, 8.5, font, soft); y -= 11; }
  if (party.gstin) { text(page, `GSTIN ${party.gstin}`, M, y, 8.5, font, soft); y -= 11; }
  if (v.irn || v.einvoice?.irn) { text(page, `IRN ${v.irn || v.einvoice.irn}`, M, y, 7.5, font, soft); y -= 10; }
  y -= 8;
  // Lines
  const cols = [{ h: '#', x: M, w: 16 }, { h: 'Item', x: M + 18, w: 190 }, { h: 'HSN/SAC', x: M + 212, w: 52 }, { h: 'Qty', x: M + 300, r: true }, { h: 'Rate', x: M + 360, r: true }, { h: 'Taxable', x: M + 430, r: true }, { h: 'GST %', x: M + 465, r: true }, { h: 'Amount', x: W - M, r: true }];
  const head = () => { page.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: 16, color: rgb(0.95, 0.96, 0.98) }); for (const c of cols) c.r ? right(page, c.h, c.x, y, 8, bold) : text(page, c.h, c.x + 2, y, 8, bold); y -= 18; };
  head();
  (v.lines || []).forEach((l: any, i: number) => {
    if (y < 150) { page = pdf.addPage([595.28, 841.89]); y = 800; head(); }
    const tax = (l.cgst || 0) + (l.sgst || 0) + (l.igst || 0) + (l.cess || 0);
    text(page, String(i + 1), M + 2, y); text(page, fit(l.item || l.name || l.description || '', 188), M + 20, y); text(page, String(l.hsn || ''), M + 214, y);
    right(page, `${Number(l.qty).toLocaleString('en-IN')} ${l.uqc || ''}`, M + 300, y); right(page, inr(l.rate), M + 360, y); right(page, inr(l.taxable), M + 430, y);
    right(page, l.gst_rate != null ? String(l.gst_rate) : '', M + 465, y); right(page, inr((l.taxable || 0) + tax), W - M, y);
    y -= 14; page.drawLine({ start: { x: M, y: y + 9 }, end: { x: W - M, y: y + 9 }, thickness: 0.3, color: rule });
  });
  // Totals
  const t = doc.totals || {}; y -= 6;
  const row = (label: string, val: number, b = false) => { if (!val && !b) return; text(page, label, W - M - 200, y, 9, b ? bold : font); right(page, inr(val), W - M, y, b ? 10.5 : 9, b ? bold : font); y -= b ? 16 : 13; };
  row('Taxable value', t.taxable || 0); row('CGST', t.cgst); row('SGST', t.sgst); row('IGST', t.igst); row('Cess', t.cess); row('Round off', t.round);
  line(y + 8); row('Total (Rs.)', t.total || 0, true);
  if (doc.words) { text(page, fit(doc.words, W - 2 * M, 8.5), M, y, 8.5, font, soft); y -= 14; }
  if (doc.terms) { text(page, fit(`Terms: ${doc.terms}`, W - 2 * M, 8), M, y, 8, font, soft); y -= 12; }
  // Signature block
  const sy = Math.max(60, Math.min(y - 30, 140));
  right(page, `For ${sup.trade || sup.name || ''}`, W - M, sy + 50, 9, bold);
  if (sig) {
    page.drawRectangle({ x: W - M - 210, y: sy - 4, width: 210, height: 40, borderColor: rgb(0.12, 0.39, 0.88), borderWidth: 0.8, color: rgb(0.92, 0.95, 0.99) });
    text(page, fit(`Digitally signed by ${sig.name}`, 200, 8, bold), W - M - 204, sy + 22, 8, bold);
    const ist = new Date(sig.at.getTime() + 330 * 60000).toISOString(); text(page, `Date: ${dmy(ist)} ${ist.slice(11, 19)} IST`, W - M - 204, sy + 9, 7.5);
    text(page, 'Signature valid only in the PDF file', W - M - 204, sy - 1, 6.5, font, soft);
  } else right(page, 'Authorised Signatory', W - M, sy, 8.5, font);
  text(page, 'This is a computer-generated document.', M, 36, 7, font, soft);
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
