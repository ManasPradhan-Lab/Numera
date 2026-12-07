// PUR-07 Vendor portal and PUR-08 Vendor management.
// Supplier side (no sign-in, private link from portal_link): open purchase orders, bills the business has booked, payments made,
// what is still owed bill by bill; upload an invoice (PDF or photo) and onboarding documents.
// Business side: VE01 Vendors (onboarding status, documents, GST compliance score, portal link, block / approve) and
// VUP1 Bills from Vendors (uploaded invoices: view, read with AI into a draft bill, mark booked, reject with a reason).
// A blocked vendor cannot be given a new purchase order (orders.ts checks vendorBlocked).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { createHash } from 'node:crypto';
import { audit, Bad, companyOf, h, mustEdit, num, str } from './common.ts';
import { pendingBills } from './vouchers.ts';
import { supplierScores } from '../lib/supplierscore.ts';

const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const MIME = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX = 5 * 1024 * 1024;
export const DOCS: Record<string, string> = { gst: 'GST registration certificate', pan: 'PAN card', cheque: 'Cancelled cheque / bank letter', msme: 'Udyam (MSME) certificate', agreement: 'Agreement / rate contract', iso: 'Quality certificate (ISO etc.)', other: 'Other document' };
const NEEDED = ['gst', 'pan', 'cheque'];
export const VENDOR_OPEN = ['/api/portal/s/:token', '/api/portal/s/:token/bill', '/api/portal/s/:token/doc'];

/** File sent as base64 (data URL allowed): checked type by its first bytes, at most 5 MB. */
export function fileOf(b: any) {
  const raw = String(b?.file || '').replace(/^data:[^,]*,/, ''); if (!raw) throw new Bad('Attach the file');
  const buf = Buffer.from(raw, 'base64'); if (!buf.length) throw new Bad('The file is empty'); if (buf.length > MAX) throw new Bad('The file is larger than 5 MB');
  const sig = buf.subarray(0, 12).toString('hex');
  const mime = sig.startsWith('25504446') ? 'application/pdf' : sig.startsWith('ffd8ff') ? 'image/jpeg' : sig.startsWith('89504e47') ? 'image/png' : sig.startsWith('52494646') && buf.subarray(8, 12).toString() === 'WEBP' ? 'image/webp' : '';
  if (!MIME.includes(mime)) throw new Bad('Send a PDF, JPG, PNG or WEBP file');
  const name = (str(b?.name, 120) || 'file').replace(/[^\w.\- ()]/g, '_');
  return { buf, mime, name };
}

export async function vendorBlocked(db: pg.Pool | pg.PoolClient, c: string, ledger: string) {
  return (await db.query(`select blocked_reason from vendor_profile where company_id = $1 and ledger_id = $2 and status = 'blocked'`, [c, ledger])).rows[0] ?? null;
}

export function registerVendors(app: FastifyInstance, db: pg.Pool) {
  const linkOf = async (token: string) => {
    if (!/^[A-Za-z0-9_-]{30,60}$/.test(token || '')) throw new Bad('This link is not valid', 404);
    const l = (await db.query(`select p.*, to_char(p.expires_on,'YYYY-MM-DD') expires, l.name party, l.gstin, l.is_bill_wise, l.opening_balance::float ob, c.name company, g.code grp, l.party_type
      from portal_link p join ledger l on l.id = p.ledger_id join account_group g on g.id = l.group_id join company c on c.id = p.company_id where p.token_hash = $1`, [hash(token)])).rows[0];
    if (!l || l.revoked_at) throw new Bad('This link is not valid or has been withdrawn. Ask for a new one.', 404);
    if (l.expires < today()) throw new Bad('This link has expired. Ask for a new one.', 410);
    if (l.grp !== 'sc' && !['supplier', 'both'].includes(l.party_type)) throw new Bad('This link is for a customer, not a supplier', 404);
    return l;
  };
  const ledgerOf = async (c: string, id: string) => {
    const l = (await db.query(`select l.id, l.name, l.gstin, l.pan, l.contact, l.bank, l.msme_type, l.udyam_no from ledger l join account_group g on g.id = l.group_id
      where l.id = $1 and l.company_id = $2 and (g.code = 'sc' or l.party_type in ('supplier','both'))`, [id, c])).rows[0];
    if (!l) throw new Bad('No such supplier', 404); return l;
  };
  const docsOf = async (c: string, l: string) => (await db.query(`select id, kind, file_name, mime, size, to_char(expires_on,'YYYY-MM-DD') expires_on, source, verified, to_char(uploaded_at at time zone 'Asia/Kolkata','YYYY-MM-DD') uploaded_on
    from vendor_doc where company_id = $1 and ledger_id = $2 order by uploaded_at desc`, [c, l])).rows;
  const saveDoc = async (c: string, l: string, b: any, source: 'staff' | 'vendor', user: string | null) => {
    const kind = DOCS[b?.kind] ? b.kind : null; if (!kind) throw new Bad('Choose which document this is');
    const f = fileOf(b); const exp = isDate(b?.expires_on) ? b.expires_on : null;
    return (await db.query(`insert into vendor_doc (company_id, ledger_id, kind, file_name, mime, size, data, expires_on, source, uploaded_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [c, l, kind, f.name, f.mime, f.buf.length, f.buf, exp, source, user])).rows[0].id;
  };
  const profile = async (c: string, l: string) => (await db.query(`insert into vendor_profile (company_id, ledger_id) values ($1,$2) on conflict (company_id, ledger_id) do update set updated_at = vendor_profile.updated_at
    returning status, category, contact_name, notes, blocked_reason, to_char(approved_at at time zone 'Asia/Kolkata','YYYY-MM-DD') approved_on`, [c, l])).rows[0];

  // ---------------- supplier side ----------------
  app.get('/api/portal/s/:token', h(async (req) => {
    const L = await linkOf(req.params.token); const c = L.company_id;
    await db.query('update portal_link set views = views + 1, last_seen_at = now() where id = $1', [L.id]);
    const orders = (await db.query(`select d.id, d.number, to_char(d.date,'YYYY-MM-DD') date, to_char(d.due_date,'YYYY-MM-DD') due_date, d.status, (d.doc #>> '{totals,total}')::float total,
        coalesce((select json_agg(json_build_object('item', i.name, 'qty', dl.qty::float, 'unit', dl.uqc, 'rate', dl.rate::float) order by dl.line_no) from trade_doc_line dl join item i on i.id = dl.item_id where dl.doc_id = d.id), '[]') lines
      from trade_doc d where d.company_id = $1 and d.party_ledger_id = $2 and d.kind = 'purchase_order' and d.status <> 'cancelled' and d.approval = 'approved' and d.date >= $3::date - 365 order by d.date desc limit 50`, [c, L.ledger_id, today()])).rows;
    const bills = (await db.query(`select v.number, v.ref_no bill_no, to_char(coalesce(v.ref_date, v.date),'YYYY-MM-DD') bill_date, to_char(v.date,'YYYY-MM-DD') booked_on, coalesce((v.doc #>> '{totals,total}')::float, (select sum(vl.cr + vl.dr)::float from voucher_line vl where vl.voucher_id = v.id and vl.ledger_id = $2)) total
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and v.party_ledger_id = $2 and vt.base_type in ('purchase','debitnote') and v.status = 'posted' and not v.is_optional
      and v.date >= $3::date - 400 order by v.date desc limit 100`, [c, L.ledger_id, today()])).rows;
    const payments = (await db.query(`select to_char(v.date,'YYYY-MM-DD') date, v.number, (select sum(dr)::float from voucher_line vl where vl.voucher_id = v.id and vl.ledger_id = $2) amount, v.narration
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and v.party_ledger_id = $2 and vt.base_type = 'payment' and v.status = 'posted' and not v.is_optional
      and v.date >= $3::date - 400 order by v.date desc limit 100`, [c, L.ledger_id, today()])).rows;
    const owed = r2(-(await db.query(`select ($2::numeric + coalesce(sum(dr - cr), 0))::float v from book_line where ledger_id = $1`, [L.ledger_id, L.ob])).rows[0].v);
    const due = L.is_bill_wise ? (await pendingBills(db, L.ledger_id)).filter(b => b.pending < -0.004).map(b => ({ bill: b.bill_name, date: b.bill_date, due_date: b.due_date, amount: r2(-b.pending) })) : [];
    const uploads = (await db.query(`select id, bill_no, to_char(bill_date,'YYYY-MM-DD') bill_date, amount::float amount, status, reason, to_char(created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') sent_on
      from vendor_upload where ledger_id = $1 order by created_at desc limit 50`, [L.ledger_id])).rows;
    const p = await profile(c, L.ledger_id); const docs = await docsOf(c, L.ledger_id);
    // Payments made on account (not against a bill) lower the balance but not the bills listed.
    const onAccount = due.length ? r2(due.reduce((a, b) => a + b.amount, 0) - owed) : 0;
    return { company: L.company, supplier: L.party, gstin: L.gstin, expires: L.expires, owed, due, on_account: onAccount > 0.004 ? onAccount : 0, orders, bills, payments, uploads,
      onboarding: { status: p.status, needed: NEEDED.map(k => ({ kind: k, name: DOCS[k], sent: docs.some(d => d.kind === k) })), docs: docs.map(d => ({ kind: d.kind, name: DOCS[d.kind], file_name: d.file_name, uploaded_on: d.uploaded_on, verified: d.verified })) },
      doc_kinds: DOCS };
  }));
  app.post('/api/portal/s/:token/bill', { bodyLimit: 8 * 1024 * 1024 }, h(async (req) => {
    const L = await linkOf(req.params.token); const b: any = req.body || {};
    const bill_no = str(b.bill_no, 16).toUpperCase(); if (!/^[A-Z0-9/-]{1,16}$/.test(bill_no)) throw new Bad('Enter your invoice number (up to 16 letters, numbers, / or -)');
    if (!isDate(b.bill_date) || b.bill_date > today()) throw new Bad('Enter the invoice date (not a future date)');
    const amount = num(b.amount); if (!(amount > 0)) throw new Bad('Enter the invoice total');
    const n = (await db.query(`select count(*)::int n from vendor_upload where link_id = $1 and created_at > now() - interval '1 day'`, [L.id])).rows[0].n; if (n >= 20) throw new Bad('Too many invoices sent today; please call us', 429);
    const old = (await db.query('select id, status from vendor_upload where company_id = $1 and ledger_id = $2 and bill_no = $3', [L.company_id, L.ledger_id, bill_no])).rows[0];
    if (old && old.status !== 'rejected') throw new Bad(`Invoice ${bill_no} has already been sent`, 409);
    const po = b.po_id ? (await db.query(`select id from trade_doc where id = $1 and company_id = $2 and party_ledger_id = $3 and kind = 'purchase_order'`, [b.po_id, L.company_id, L.ledger_id])).rows[0]?.id ?? null : null;
    const f = fileOf(b);
    if (old) await db.query('delete from vendor_upload where id = $1', [old.id]);   // a corrected copy of a rejected invoice
    const r = (await db.query(`insert into vendor_upload (company_id, ledger_id, link_id, po_id, bill_no, bill_date, amount, file_name, mime, size, data, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
      [L.company_id, L.ledger_id, L.id, po, bill_no, b.bill_date, amount, f.name, f.mime, f.buf.length, f.buf, str(b.note, 300) || null])).rows[0];
    return { id: r.id, message: `Thank you. Invoice ${bill_no} has reached ${L.company}.` };
  }));
  app.post('/api/portal/s/:token/doc', { bodyLimit: 8 * 1024 * 1024 }, h(async (req) => {
    const L = await linkOf(req.params.token);
    const n = (await db.query(`select count(*)::int n from vendor_doc where company_id = $1 and ledger_id = $2 and source = 'vendor' and uploaded_at > now() - interval '1 day'`, [L.company_id, L.ledger_id])).rows[0].n;
    if (n >= 15) throw new Bad('Too many documents sent today; please call us', 429);
    await saveDoc(L.company_id, L.ledger_id, req.body, 'vendor', null);
    await db.query(`update vendor_profile set status = 'documents', updated_at = now() where company_id = $1 and ledger_id = $2 and status = 'new'`, [L.company_id, L.ledger_id]);
    return { ok: true, message: 'Thank you. The document has been sent.' };
  }));

  // ---------------- business side ----------------
  app.get('/api/vendors', h(async (req) => {
    const c = companyOf(req);
    const rows = (await db.query(`select l.id, l.name, l.gstin, l.contact->>'phone' phone, l.contact->>'city' city, coalesce(p.status, 'new') status, p.category,
        (select count(*)::int from vendor_doc d where d.company_id = $1 and d.ledger_id = l.id) docs,
        (select array_agg(distinct d.kind) from vendor_doc d where d.company_id = $1 and d.ledger_id = l.id) kinds,
        (select count(*)::int from vendor_doc d where d.company_id = $1 and d.ledger_id = l.id and d.expires_on < $2::date) expired,
        (select count(*)::int from vendor_upload u where u.company_id = $1 and u.ledger_id = l.id and u.status = 'new') new_bills,
        (select count(*)::int from trade_doc d where d.company_id = $1 and d.party_ledger_id = l.id and d.kind = 'purchase_order' and d.status = 'open') open_pos,
        exists (select 1 from portal_link k where k.ledger_id = l.id and k.revoked_at is null and k.expires_on >= $2::date) has_link
      from ledger l join account_group g on g.id = l.group_id left join vendor_profile p on p.company_id = l.company_id and p.ledger_id = l.id
      where l.company_id = $1 and (g.code = 'sc' or l.party_type in ('supplier','both')) order by l.name`, [c, today()])).rows;
    const sc = new Map((await supplierScores(db, c)).scores.map(s => [s.id, s]));
    for (const r of rows) { const s: any = sc.get(r.id); r.score = s?.score ?? null; r.grade = s?.grade ?? 'none'; r.missing = NEEDED.filter(k => !(r.kinds || []).includes(k)).map(k => DOCS[k]); delete r.kinds; }
    const n = (s: string) => rows.filter(r => r.status === s).length;
    return { vendors: rows, counts: { all: rows.length, approved: n('approved'), waiting: n('new') + n('documents'), blocked: n('blocked'), new_bills: rows.reduce((a, r) => a + r.new_bills, 0) }, doc_kinds: DOCS, needed: NEEDED };
  }));
  app.get('/api/vendors/:id', h(async (req) => {
    const c = companyOf(req); const l = await ledgerOf(c, req.params.id); const p = await profile(c, l.id);
    const sc = (await supplierScores(db, c, l.id)).scores[0] ?? null;
    const buy = (await db.query(`select count(*)::int bills, coalesce(sum((v.doc #>> '{totals,total}')::numeric), 0)::float total, to_char(max(v.date),'YYYY-MM-DD') last
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and v.party_ledger_id = $2 and vt.base_type = 'purchase' and v.status = 'posted' and v.date >= $3::date - 365`, [c, l.id, today()])).rows[0];
    const ret = (await db.query(`select coalesce(sum((v.doc #>> '{totals,total}')::numeric), 0)::float total from voucher v join voucher_type vt on vt.id = v.voucher_type_id
      where v.company_id = $1 and v.party_ledger_id = $2 and vt.base_type = 'debitnote' and v.status = 'posted' and v.date >= $3::date - 365`, [c, l.id, today()])).rows[0].total;
    const late = (await db.query(`select count(*) filter (where gr.date > po.due_date)::int late, count(*)::int n from trade_doc po
        join lateral (select min(g.date) date from trade_doc g join trade_doc_line gl on gl.doc_id = g.id where g.kind = 'goods_receipt' and g.status <> 'cancelled' and gl.from_doc_id = po.id) gr on gr.date is not null
      where po.company_id = $1 and po.party_ledger_id = $2 and po.kind = 'purchase_order' and po.due_date is not null and po.date >= $3::date - 365`, [c, l.id, today()])).rows[0];
    return { ...l, profile: p, docs: await docsOf(c, l.id), needed: NEEDED, doc_kinds: DOCS, score: sc,
      performance: { bills: buy.bills, purchases: r2(buy.total), last_bill: buy.last, returns: r2(ret), return_pct: buy.total ? r2(ret / buy.total * 100) : 0, deliveries: late.n, late: late.late } };
  }));
  app.put('/api/vendors/:id', h(async (req) => {
    mustEdit(req, 'pur'); const c = companyOf(req); const l = await ledgerOf(c, req.params.id); const b: any = req.body || {}; const before = await profile(c, l.id);
    const status = b.status ?? before.status; if (!['new', 'documents', 'approved', 'blocked'].includes(status)) throw new Bad('Unknown status');
    if (status === 'blocked' && !str(b.blocked_reason ?? before.blocked_reason, 200)) throw new Bad('Give the reason for blocking this vendor');
    // BUG-22: lifting a block is the owner's or the accountant's call, like approving.
    if (before.status === 'blocked' && status !== 'blocked' && !['owner', 'accountant'].includes(req.user.role)) throw new Bad('Only the owner or the accountant can lift a block', 403);
    if (status === 'approved' && before.status !== 'approved') {
      if (!['owner', 'accountant'].includes(req.user.role)) throw new Bad('Only the owner or the accountant can approve a vendor', 403);
      const have = new Set((await docsOf(c, l.id)).map(d => d.kind)); const miss = NEEDED.filter(k => !have.has(k) && !(k === 'gst' && !l.gstin));
      if (miss.length && !b.without_docs) throw new Bad(`Documents missing: ${miss.map(k => DOCS[k]).join(', ')}. Tick "approve without them" to go ahead anyway.`);
    }
    await db.query(`update vendor_profile set status = $3, category = $4, contact_name = $5, notes = $6, blocked_reason = $7, updated_at = now(),
        approved_by = case when $3 = 'approved' and status <> 'approved' then $8::uuid else approved_by end, approved_at = case when $3 = 'approved' and status <> 'approved' then now() else approved_at end
      where company_id = $1 and ledger_id = $2`, [c, l.id, status, str(b.category ?? before.category, 60) || null, str(b.contact_name ?? before.contact_name, 80) || null, str(b.notes ?? before.notes, 500) || null,
      status === 'blocked' ? str(b.blocked_reason ?? before.blocked_reason, 200) : null, req.user.id]);
    await audit(db, req, 'vendor_profile', l.id, 'update', { status: before.status }, { status });
    return { ok: true, profile: await profile(c, l.id) };
  }));
  app.post('/api/vendors/:id/docs', { bodyLimit: 8 * 1024 * 1024 }, h(async (req) => {
    mustEdit(req, 'pur'); const c = companyOf(req); const l = await ledgerOf(c, req.params.id);
    const id = await saveDoc(c, l.id, req.body, 'staff', req.user.id); await audit(db, req, 'vendor_doc', id, 'insert', null, { ledger: l.name, kind: req.body?.kind });
    return { id, docs: await docsOf(c, l.id) };
  }));
  app.post('/api/vendors/docs/:doc/:act', h(async (req) => {
    mustEdit(req, 'pur'); const c = companyOf(req); const act = String(req.params.act);
    if (act === 'verify') { const r = await db.query('update vendor_doc set verified = true where id = $1 and company_id = $2 returning ledger_id', [req.params.doc, c]); if (!r.rowCount) throw new Bad('No such document', 404); }
    else if (act === 'delete') { const r = await db.query('delete from vendor_doc where id = $1 and company_id = $2 returning ledger_id', [req.params.doc, c]); if (!r.rowCount) throw new Bad('No such document', 404); }
    else throw new Bad('Unknown action', 404);
    await audit(db, req, 'vendor_doc', String(req.params.doc), act === 'delete' ? 'delete' : 'update', null, { act }); return { ok: true };
  }));
  const fileOut = async (reply: any, table: 'vendor_doc' | 'vendor_upload', c: string, id: string) => {
    const f = (await db.query(`select file_name, mime, data from ${table} where id = $1 and company_id = $2`, [id, c])).rows[0]; if (!f) throw new Bad('No such file', 404);
    reply.header('content-type', f.mime).header('content-disposition', `inline; filename="${f.file_name.replace(/"/g, '')}"`).header('x-content-type-options', 'nosniff').header('content-security-policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
    return reply.send(f.data);
  };
  app.get('/api/vendors/docs/:doc/file', h(async (req, reply) => fileOut(reply, 'vendor_doc', companyOf(req), req.params.doc)));

  // Bills sent by vendors through the portal.
  app.get('/api/vendors/uploads', h(async (req) => {
    const c = companyOf(req); const st = ['new', 'booked', 'rejected'].includes(req.query?.status) ? req.query.status : null;
    return (await db.query(`select u.id, u.ledger_id, l.name vendor, u.bill_no, to_char(u.bill_date,'YYYY-MM-DD') bill_date, u.amount::float amount, u.file_name, u.mime, u.size, u.note, u.status, u.reason,
        u.voucher_id, v.number voucher_no, u.draft_id, po.number po_number, to_char(u.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') sent_at,
        (select v2.number from voucher v2 join voucher_type vt on vt.id = v2.voucher_type_id where v2.company_id = u.company_id and v2.party_ledger_id = u.ledger_id and vt.base_type = 'purchase'
          and v2.status = 'posted' and upper(v2.ref_no) = u.bill_no limit 1) booked_as
      from vendor_upload u join ledger l on l.id = u.ledger_id left join voucher v on v.id = u.voucher_id left join trade_doc po on po.id = u.po_id
      where u.company_id = $1 and ($2::text is null or u.status = $2) order by u.status = 'new' desc, u.created_at desc limit 300`, [c, st])).rows;
  }));
  app.get('/api/vendors/uploads/:id/file', h(async (req, reply) => fileOut(reply, 'vendor_upload', companyOf(req), req.params.id)));
  app.post('/api/vendors/uploads/:id/:act', h(async (req) => {
    mustEdit(req, 'pur'); const c = companyOf(req); const act = String(req.params.act);
    const u = (await db.query('select * from vendor_upload where id = $1 and company_id = $2', [req.params.id, c])).rows[0]; if (!u) throw new Bad('No such invoice', 404);
    if (u.status !== 'new' && act !== 'reopen') throw new Bad('This invoice has already been dealt with');
    if (act === 'reject') {
      const reason = str(req.body?.reason, 200); if (!reason) throw new Bad('Give the reason, so the vendor can send a corrected invoice');
      await db.query(`update vendor_upload set status = 'rejected', reason = $2, checked_by = $3 where id = $1`, [u.id, reason, req.user.id]);
    } else if (act === 'booked') {
      // Booked by hand in Purchase Bill: link the bill with the same supplier bill number.
      const v = (await db.query(`select v.id, v.number, coalesce((v.doc #>> '{totals,total}')::float, (select sum(vl.cr)::float from voucher_line vl where vl.voucher_id = v.id and vl.ledger_id = v.party_ledger_id)) total
        from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and v.party_ledger_id = $2 and vt.base_type = 'purchase' and v.status = 'posted' and upper(v.ref_no) = $3 limit 1`,
        [c, u.ledger_id, u.bill_no])).rows[0];
      if (!v) throw new Bad(`No purchase bill with supplier bill no. ${u.bill_no} for this vendor yet. Book it in Purchase Bill (PI01) first.`);
      // UX-27: the bill booked should be for what the vendor sent; a difference needs a yes and is shown to the vendor.
      const sent = Number(u.amount), booked = Math.round(Number(v.total || 0) * 100) / 100, diff = Math.round((booked - sent) * 100) / 100;
      const inr = (n: number) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      if (Math.abs(diff) >= 1 && !req.body?.accept_difference)
        throw new Bad(`${v.number} is booked at ${inr(booked)} but the vendor sent ${inr(sent)} (${inr(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'}). Mark it booked anyway?`, 409);
      await db.query(`update vendor_upload set status = 'booked', voucher_id = $2, checked_by = $3, reason = $4 where id = $1`,
        [u.id, v.id, req.user.id, Math.abs(diff) >= 1 ? `Booked at ${inr(booked)} against ${inr(sent)} sent` : null]);
    } else if (act === 'read') {
      // AI reads the invoice into a draft purchase bill (AI-01): the draft is checked and posted in Scan Purchase Bills.
      const x = await app.inject({ method: 'POST', url: '/api/ai/bills', payload: { file: u.data.toString('base64'), mime: u.mime },
        headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
      const body = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(body.error || 'The invoice could not be read', x.statusCode);
      await db.query('update vendor_upload set draft_id = $2 where id = $1', [u.id, body.id ?? body.draft?.id ?? null]);
      return { ok: true, draft: body };
    } else if (act === 'reopen') {
      await db.query(`update vendor_upload set status = 'new', reason = null, voucher_id = null where id = $1`, [u.id]);
    } else throw new Bad('Unknown action', 404);
    await audit(db, req, 'vendor_upload', u.id, 'update', { status: u.status }, { act });
    return { ok: true };
  }));
}
