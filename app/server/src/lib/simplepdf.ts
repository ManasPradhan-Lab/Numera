// FLW-08/09: a plain A4 PDF for a statement of account or a receipt: our name on top, the party, a few lines of detail,
// one table that runs over as many pages as it needs, and closing lines. Standard PDF fonts have no ₹ sign, so "Rs." is used.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';

const clean = (s: unknown) => String(s ?? '').replace(/₹/g, 'Rs.').replace(/[–—]/g, '-').replace(/[^\x20-\x7E]/g, ' ');
export type Col = { h: string; w: number; right?: boolean };
export type SimpleDoc = { title: string; from: string[]; to: { label: string; lines: string[] }; meta: string[]; cols: Col[]; rows: string[][]; bold?: number[]; after: string[]; sign?: string; qr?: { png: Buffer; lines: string[] } };

export async function simplePdf(d: SimpleDoc): Promise<Buffer> {
  const pdf = await PDFDocument.create(); const F = await pdf.embedFont(StandardFonts.Helvetica), B = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 595.28, H = 841.89, M = 40; const ink = rgb(0.1, 0.12, 0.16), muted = rgb(0.38, 0.42, 0.48), line = rgb(0.85, 0.88, 0.92);
  let page: PDFPage = pdf.addPage([W, H]); let y = H - M; const pages: PDFPage[] = [page];
  const text = (s: string, x: number, size = 9, f: PDFFont = F, color = ink) => page.drawText(clean(s), { x, y, size, font: f, color });
  const fit = (s: string, w: number, size: number, f: PDFFont) => { let t = clean(s); while (t && f.widthOfTextAtSize(t, size) > w - 4) t = t.slice(0, -1); return t; };
  const newPage = () => { page = pdf.addPage([W, H]); pages.push(page); y = H - M; head(); };
  const head = () => { let x = M; for (const c of d.cols) { const t = fit(c.h, c.w, 8, B); page.drawText(t, { x: c.right ? x + c.w - B.widthOfTextAtSize(t, 8) - 2 : x + 2, y, size: 8, font: B, color: muted }); x += c.w; }
    y -= 4; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: line }); y -= 11; };
  // Our name and address, the title on the right
  text(d.from[0] || '', M, 15, B); page.drawText(clean(d.title), { x: W - M - B.widthOfTextAtSize(clean(d.title), 12), y, size: 12, font: B, color: ink }); y -= 15;
  let my = y; for (const m of d.meta) { page.drawText(clean(m), { x: W - M - F.widthOfTextAtSize(clean(m), 9), y: my, size: 9, font: F, color: ink }); my -= 12; }
  for (const l of d.from.slice(1)) { text(l, M); y -= 12; } y = Math.min(y, my) - 4;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1, color: ink }); y -= 16;
  text(d.to.label, M, 8, F, muted); y -= 12; d.to.lines.forEach((l, i) => { text(l, M, i ? 9 : 10.5, i ? F : B); y -= i ? 12 : 13; }); y -= 8;
  head();
  d.rows.forEach((r, k) => {
    if (y < M + 40) newPage();
    let x = M; const f = d.bold?.includes(k) ? B : F;
    d.cols.forEach((c, i) => { const t = fit(r[i] ?? '', c.w, 8.5, f); page.drawText(t, { x: c.right ? x + c.w - f.widthOfTextAtSize(t, 8.5) - 2 : x + 2, y, size: 8.5, font: f, color: ink }); x += c.w; });
    y -= 13;
  });
  y -= 6; for (const l of d.after) { if (y < M + 30) newPage(); text(l, M, 9); y -= 13; }
  // FLW-13 a UPI QR to pay the balance, with its words beside it.
  if (d.qr) { const q = await pdf.embedPng(d.qr.png).catch(() => null);
    if (q) { const s = 70; if (y - s < M + 30) newPage(); y -= 6; page.drawImage(q, { x: M, y: y - s, width: s, height: s });
      d.qr.lines.forEach((l, i) => page.drawText(clean(l), { x: M + s + 10, y: y - 14 - i * 12, size: i ? 8.5 : 9.5, font: i ? F : B, color: i ? muted : ink })); y -= s + 6; } }
  if (d.sign) { if (y < M + 60) newPage(); y -= 30; page.drawText(clean(d.sign), { x: W - M - F.widthOfTextAtSize(clean(d.sign), 9), y, size: 9, font: F, color: ink }); }
  pages.forEach((p, i) => { const s = `Page ${i + 1} of ${pages.length}`; p.drawText(s, { x: W - M - F.widthOfTextAtSize(s, 7.5), y: 22, size: 7.5, font: F, color: muted }); });
  return Buffer.from(await pdf.save());
}
