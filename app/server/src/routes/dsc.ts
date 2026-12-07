// SAL-14 Digital signature on invoices: keep the company's signing certificate (.pfx), make an invoice PDF signed with it,
// keep a register of signed PDFs, and check whether a PDF someone sends back is one we signed and is unchanged.
// Class 3 certificates on a USB token cannot be copied out; those need the desktop signer (later, with the Windows app).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str } from './common.ts';
import { templateFor } from './printtemplates.ts';
import { invoicePdf, signPdf, readP12, verifyPdf, sealP12, openP12 } from '../lib/invoicepdf.ts';

const MAX = 200 * 1024;

export function registerDsc(app: FastifyInstance, db: pg.Pool) {
  const owner = (req: any) => { if (req.user?.role !== 'owner') throw new Bad('Only the owner can change the signing certificate', 403); };
  const info = async (c: string) => {
    const r = (await db.query(`select subject, org, issuer, serial, valid_from, valid_to, self_signed, uploaded_at, (valid_to::date - current_date) days_left from company_dsc where company_id = $1`, [c])).rows[0];
    return r ? { ...r, expired: r.days_left < 0 } : null;
  };
  app.get('/api/dsc', h(async (req) => info(companyOf(req))));
  app.post('/api/dsc', h(async (req) => {
    owner(req); const c = companyOf(req); const b: any = req.body || {};
    const buf = Buffer.from(String(b.file || ''), 'base64'); if (!buf.length) throw new Bad('Choose the certificate file (.pfx or .p12)'); if (buf.length > MAX) throw new Bad('That file is too large for a certificate');
    let x; try { x = readP12(buf, String(b.password ?? '')); } catch (e: any) { throw new Bad(e.message); }
    if (x.valid_to < new Date()) throw new Bad(`This certificate expired on ${x.valid_to.toISOString().slice(0, 10)}`);
    await db.query(`insert into company_dsc (company_id, subject, org, issuer, serial, valid_from, valid_to, self_signed, p12, uploaded_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      on conflict (company_id) do update set subject = excluded.subject, org = excluded.org, issuer = excluded.issuer, serial = excluded.serial, valid_from = excluded.valid_from, valid_to = excluded.valid_to,
        self_signed = excluded.self_signed, p12 = excluded.p12, uploaded_by = excluded.uploaded_by, uploaded_at = now()`,
      [c, x.subject, x.org, x.issuer, x.serial, x.valid_from, x.valid_to, x.self_signed, sealP12(buf), req.user.id]);
    await audit(db, req, 'company_dsc', c, 'update', null, { subject: x.subject, issuer: x.issuer, serial: x.serial, valid_to: x.valid_to });
    return info(c);
  }));
  app.delete('/api/dsc', h(async (req) => {
    owner(req); const c = companyOf(req); const r = await db.query('delete from company_dsc where company_id = $1', [c]); if (!r.rowCount) throw new Bad('No certificate kept', 404);
    await audit(db, req, 'company_dsc', c, 'delete', null, null); return { ok: true };
  }));

  // The invoice as PDF, signed when asked (password of the certificate needed each time).
  app.post('/api/invoices/:id/pdf', h(async (req) => {
    const c = companyOf(req); const b: any = req.body || {};
    const x = await app.inject({ method: 'GET', url: `/api/invoices/${req.params.id}`, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const v = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(v.error || 'No such invoice', x.statusCode);
    const tpl = await templateFor(db, c, v.id, b.template);
    if (!b.sign) { const pdf = await invoicePdf(v, null, tpl); return { name: `${v.number.replace(/[\\/]/g, '-')}.pdf`, signed: false, pdf: Buffer.from(await pdf.save()).toString('base64') }; }
    mustEdit(req, 'sales');
    if (v.status !== 'posted') throw new Bad('Only a posted invoice can be signed', 409);
    const row = (await db.query(`select subject, org, p12, valid_to from company_dsc where company_id = $1`, [c])).rows[0];
    if (!row) throw new Bad('Keep the signing certificate first (Settings, Digital Signature)', 409);
    if (new Date(row.valid_to) < new Date()) throw new Bad('The signing certificate has expired; keep the new one', 409);
    const p12 = openP12(row.p12); const pass = String(b.password ?? '');
    try { readP12(p12, pass); } catch { throw new Bad('Wrong certificate password', 400); }
    const at = new Date(); const pdf = await invoicePdf(v, { name: row.subject, at }, tpl);
    const sup = v.doc?.supplier || {};
    const signed = await signPdf(pdf, p12, pass, { name: row.subject, reason: `${v.kind === 'sales' ? 'Invoice' : 'Document'} ${v.number} issued by ${sup.trade || sup.name || row.org || ''}`.trim(), location: 'India', contact: '' }, at);
    const chk = verifyPdf(signed);
    await db.query(`insert into signed_doc (company_id, voucher_id, number, sha256, signer, signed_at, signed_by) values ($1,$2,$3,$4,$5,$6,$7)`, [c, v.id, v.number, chk.sha256, row.subject, at, req.user.id]);
    await audit(db, req, 'voucher', v.id, 'post', null, { signed_pdf: chk.sha256, signer: row.subject });
    return { name: `${v.number.replace(/[\\/]/g, '-')}-signed.pdf`, signed: true, signer: row.subject, sha256: chk.sha256, pdf: signed.toString('base64') };
  }));

  app.get('/api/dsc/signed', h(async (req) => (await db.query(`select s.id, s.number, s.voucher_id, s.signer, s.sha256, to_char(s.signed_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') signed_at, u.name signed_by
    from signed_doc s left join app_user u on u.id = s.signed_by where s.company_id = $1 order by s.signed_at desc limit 500`, [companyOf(req)])).rows));
  // Check a PDF: is the signature intact, and is it one this company signed?
  app.post('/api/dsc/verify', { bodyLimit: 30 * 1024 * 1024 }, h(async (req) => {
    const c = companyOf(req); const buf = Buffer.from(String((req.body as any)?.file || ''), 'base64'); if (!buf.length) throw new Bad('Choose the PDF to check'); if (buf.length > 20 * 1024 * 1024) throw new Bad('That PDF is too large');
    let r; try { r = verifyPdf(buf); } catch (e: any) { throw new Bad(e.message); }
    const ours = (await db.query(`select number, signer, to_char(signed_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') signed_at from signed_doc where company_id = $1 and sha256 = $2 limit 1`, [c, r.sha256])).rows[0] || null;
    return { ...r, ours, name: str((req.body as any)?.name, 120) || null };
  }));
}
