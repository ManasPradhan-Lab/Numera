// VMS-02 Supplier compliance and risk (Vendors › Compliance: VCP1 Supplier Compliance, VAL1 Approved Vendor List).
// For every supplier: categories and the approved vendor list, documents expired / expiring / missing, documents asked of
// the supplier (uploaded from its portal login), yearly re-KYC review, GSTIN status as last checked on the GST portal, and a
// risk rating with its reasons (GSTIN status, PAN, documents, re-KYC, related party, GST filing score, dependence on one
// supplier) that a person can override with a note. A blocked supplier cannot be paid (vouchers.ts calls paymentStops).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { fileOf, DOCS } from '../routes/vendors.ts';
import { vpSession } from '../routes/vendorportal.ts';
import { supplierScores } from '../lib/supplierscore.ts';
import { DEFAULT_CATEGORIES } from './onboarding.ts';

type Db = pg.Pool | pg.PoolClient;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const r1 = (n: number) => Math.round(n * 10) / 10;
export const RISK_OPEN = ['/api/vp/doc-requests', '/api/vp/doc-requests/:id'];

/** Documents a supplier must have: PAN and cancelled cheque always, GST certificate when registered, Udyam certificate when MSME. */
export const neededDocs = (s: { gstin?: string | null; udyam_no?: string | null }) => ['pan', 'cheque', ...(s.gstin ? ['gst'] : []), ...(s.udyam_no ? ['msme'] : [])];

export type RiskIn = { blocked?: boolean; gstin?: string | null; pan?: string | null; gstin_status?: string | null; expired: string[]; missing: string[]; kyc_overdue_days: number | null; related?: boolean; grade?: string | null; share_pct?: number | null; override?: string | null };
/** Risk rating from points: 50 or more high, 20 or more medium, else low. A block is always high; a person's override wins over the points. */
export function riskOf(x: RiskIn) {
  const why: { pts: number; text: string }[] = []; const add = (pts: number, text: string) => why.push({ pts, text });
  if (x.blocked) add(100, 'Blocked');
  if (x.gstin_status === 'cancelled') add(60, 'GSTIN cancelled on the GST portal: no input tax credit on its bills');
  else if (x.gstin_status === 'suspended') add(40, 'GSTIN suspended on the GST portal');
  if (!x.gstin) add(10, 'Not registered under GST');
  if (!x.pan && !x.gstin) add(20, 'No PAN: higher TDS, identity not checked');
  if (x.expired.length) add(Math.min(30, 15 * x.expired.length), `Expired: ${x.expired.map(k => DOCS[k] ?? k).join(', ')}`);
  if (x.missing.length) add(Math.min(30, 10 * x.missing.length), `Missing: ${x.missing.map(k => DOCS[k] ?? k).join(', ')}`);
  if (x.kyc_overdue_days != null && x.kyc_overdue_days > 0) add(15, `Re-KYC overdue by ${x.kyc_overdue_days} days`);
  if (x.related) add(20, 'Related party / conflict of interest declared');
  if (x.grade === 'C') add(25, 'Poor GST filing record (score C): credit at risk');
  else if (x.grade === 'B') add(10, 'GST filing record only fair (score B)');
  if (x.share_pct != null && x.share_pct >= 40) add(10, `${x.share_pct}% of all purchases in the last 12 months: dependence on one supplier`);
  const points = why.reduce((a, w) => a + w.pts, 0);
  const worked = points >= 50 ? 'high' : points >= 20 ? 'medium' : 'low';
  return { rating: (x.blocked ? 'high' : x.override || worked) as 'low' | 'medium' | 'high', worked, points, reasons: why.map(w => w.text) };
}

/** Why a payment to these ledgers must not go: a blocked supplier. Called from checkVoucher for payment vouchers. */
export async function paymentStops(db: Db, c: string, ledgers: string[]) {
  if (!ledgers.length) return null;
  const b = (await db.query(`select l.name, p.blocked_reason from vendor_profile p join ledger l on l.id = p.ledger_id where p.company_id = $1 and p.ledger_id = any($2::uuid[]) and p.status = 'blocked' limit 1`, [c, ledgers])).rows[0];
  return b ? `${b.name} is blocked (${b.blocked_reason || 'see Vendors'}): it cannot be paid until the block is lifted in Vendors (VE01)` : null;
}

export function registerVmsCompliance(app: FastifyInstance, db: pg.Pool) {
  const categoriesOf = async (c: string) => { const s = (await db.query(`select categories from vms_setting where company_id = $1`, [c])).rows[0]; return s?.categories?.length ? s.categories as string[] : DEFAULT_CATEGORIES; };
  /** Every supplier with its compliance facts and risk. */
  const rows = async (c: string, only?: string) => {
    const T = todayIst();
    const list = (await db.query(`select l.id, l.name, l.gstin, l.pan, l.udyam_no, l.msme_type, coalesce(p.status, 'new') status, p.blocked_reason,
        coalesce((select json_agg(json_build_object('category', sc.category, 'approved', sc.approved) order by sc.category) from supplier_category sc where sc.company_id = l.company_id and sc.ledger_id = l.id), '[]') categories,
        coalesce((select json_agg(json_build_object('kind', d.kind, 'expires_on', to_char(d.expires_on,'YYYY-MM-DD'), 'verified', d.verified)) from vendor_doc d where d.company_id = l.company_id and d.ledger_id = l.id), '[]') docs,
        (select json_build_object('reviewed_on', to_char(k.reviewed_on,'YYYY-MM-DD'), 'next_due', to_char(k.next_due,'YYYY-MM-DD'), 'outcome', k.outcome) from vms_kyc_review k where k.company_id = l.company_id and k.ledger_id = l.id order by k.reviewed_on desc, k.created_at desc limit 1) kyc,
        to_char(coalesce(p.approved_at, l.created_at) at time zone 'Asia/Kolkata','YYYY-MM-DD') since,
        r.gstin_status, to_char(r.gstin_checked_on,'YYYY-MM-DD') gstin_checked_on, r.rating_override, r.override_note,
        exists (select 1 from supplier_application a where a.company_id = l.company_id and a.ledger_id = l.id and a.related) related,
        (select count(*)::int from vms_doc_request q where q.company_id = l.company_id and q.ledger_id = l.id and q.status = 'open') asked
      from ledger l join account_group g on g.id = l.group_id left join vendor_profile p on p.company_id = l.company_id and p.ledger_id = l.id
        left join vms_supplier_risk r on r.company_id = l.company_id and r.ledger_id = l.id
      where l.company_id = $1 and (g.code = 'sc' or l.party_type in ('supplier','both')) and ($2::uuid is null or l.id = $2) order by l.name`, [c, only ?? null])).rows;
    const spend = new Map((await db.query(`select v.party_ledger_id id, sum(vi.taxable)::float amt from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_item vi on vi.voucher_id = v.id
      where v.company_id = $1 and vt.base_type = 'purchase' and v.status = 'posted' and not v.is_optional and v.date > $2::date - 365 group by v.party_ledger_id`, [c, T])).rows.map((r: any) => [r.id, +r.amt]));
    const total = [...spend.values()].reduce((a, b) => a + b, 0);
    const grades = new Map((await supplierScores(db, c, only)).scores.map(s => [s.id, s.grade]));
    return list.map((s: any) => {
      const have = new Set<string>(s.docs.map((d: any) => d.kind));
      const live = (k: string) => s.docs.some((d: any) => d.kind === k && (!d.expires_on || d.expires_on >= T));
      const expired = [...have].filter(k => !live(k)); const expiring = s.docs.filter((d: any) => d.expires_on && d.expires_on >= T && d.expires_on <= addDays(T, 30)).map((d: any) => ({ kind: d.kind, expires_on: d.expires_on }));
      const missing = neededDocs(s).filter(k => !have.has(k));
      const due = s.kyc?.next_due ?? addDays(s.since, 365); const overdue = due < T ? Math.round((Date.parse(T) - Date.parse(due)) / 864e5) : null;
      const share = total > 0 && spend.get(s.id) ? r1(spend.get(s.id)! / total * 100) : null;
      const risk = riskOf({ blocked: s.status === 'blocked', gstin: s.gstin, pan: s.pan, gstin_status: s.gstin_status, expired, missing, kyc_overdue_days: overdue, related: s.related, grade: grades.get(s.id) ?? null, share_pct: share, override: s.rating_override });
      return { ...s, docs: undefined, expired, expiring, missing, kyc_due: due, kyc_overdue: overdue, spend_12m: Math.round(spend.get(s.id) ?? 0), share_pct: share, grade: grades.get(s.id) ?? 'none', ...risk };
    });
  };
  const one = async (c: string, id: string) => { const r = (await rows(c, id).catch(() => []))[0]; if (!r) throw new Bad('No such supplier', 404); return r; };

  app.get('/api/vms/compliance', h(async (req) => { const c = companyOf(req); const all = await rows(c); const T = todayIst();
    return { suppliers: all, categories: await categoriesOf(c), counts: { high: all.filter(s => s.rating === 'high').length, medium: all.filter(s => s.rating === 'medium').length,
      expiring: all.filter(s => s.expiring.length).length, expired: all.filter(s => s.expired.length).length, kyc_due: all.filter(s => s.kyc_due <= addDays(T, 30)).length, asked: all.reduce((a, s) => a + s.asked, 0) } }; }));
  app.get('/api/vms/compliance/:id', h(async (req) => { const c = companyOf(req); const s = await one(c, req.params.id);
    const reviews = (await db.query(`select to_char(k.reviewed_on,'YYYY-MM-DD') reviewed_on, k.outcome, k.note, to_char(k.next_due,'YYYY-MM-DD') next_due, u.name by from vms_kyc_review k left join app_user u on u.id = k.by_user where k.company_id = $1 and k.ledger_id = $2 order by k.reviewed_on desc, k.created_at desc`, [c, s.id])).rows;
    const requests = (await db.query(`select q.id, q.kind, q.note, q.status, to_char(q.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') asked_on, to_char(q.done_at at time zone 'Asia/Kolkata','YYYY-MM-DD') done_on, q.doc_id from vms_doc_request q where q.company_id = $1 and q.ledger_id = $2 order by q.created_at desc`, [c, s.id])).rows;
    const docs = (await db.query(`select id, kind, file_name, to_char(expires_on,'YYYY-MM-DD') expires_on, verified, source from vendor_doc where company_id = $1 and ledger_id = $2 order by uploaded_at desc`, [c, s.id])).rows;
    return { ...s, reviews, requests, docs, doc_kinds: DOCS, categories_all: await categoriesOf(c) }; }));

  app.put('/api/vms/compliance/:id/categories', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const s = await one(c, req.params.id); const all = await categoriesOf(c);
    const list = (Array.isArray(req.body?.categories) ? req.body.categories : []).map((x: any) => ({ category: str(x?.category, 60), approved: x?.approved !== false })).filter((x: any) => x.category);
    const bad = list.find((x: any) => !all.includes(x.category)); if (bad) throw new Bad(`"${bad.category}" is not one of the categories in Registration Links and Settings`);
    if (list.some((x: any) => x.approved) && s.status === 'blocked') throw new Bad(`${s.name} is blocked: it cannot be on the approved vendor list`);
    await db.query(`delete from supplier_category where company_id = $1 and ledger_id = $2`, [c, s.id]);
    for (const x of list) await db.query(`insert into supplier_category (company_id, ledger_id, category, approved) values ($1,$2,$3,$4) on conflict do nothing`, [c, s.id, x.category, x.approved]);
    await audit(db, req, 'supplier_category', s.id, 'update', s.categories, list); return { ok: true }; }));

  app.post('/api/vms/compliance/:id/gstin-status', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const s = await one(c, req.params.id); const b: any = req.body || {};
    if (!s.gstin) throw new Bad(`${s.name} has no GSTIN`); if (!['active', 'suspended', 'cancelled'].includes(b.status)) throw new Bad('Say active, suspended or cancelled, as the GST portal shows it');
    const on = isDate(b.checked_on) ? b.checked_on : todayIst(); if (on > todayIst()) throw new Bad('The check date cannot be in the future');
    await db.query(`insert into vms_supplier_risk (company_id, ledger_id, gstin_status, gstin_checked_on, updated_by) values ($1,$2,$3,$4,$5)
      on conflict (company_id, ledger_id) do update set gstin_status = $3, gstin_checked_on = $4, updated_by = $5, updated_at = now()`, [c, s.id, b.status, on, req.user?.id ?? null]);
    await audit(db, req, 'vms_supplier_risk', s.id, 'update', { gstin_status: s.gstin_status }, { gstin_status: b.status, checked_on: on }); return one(c, s.id); }));

  app.post('/api/vms/compliance/:id/rating', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const s = await one(c, req.params.id); const b: any = req.body || {};
    const r = b.rating == null || b.rating === '' ? null : b.rating; if (r && !['low', 'medium', 'high'].includes(r)) throw new Bad('Rating is low, medium or high');
    const note = str(b.note, 300); if (r && !note) throw new Bad('Say why the rating is set by hand');
    await db.query(`insert into vms_supplier_risk (company_id, ledger_id, rating_override, override_note, updated_by) values ($1,$2,$3,$4,$5)
      on conflict (company_id, ledger_id) do update set rating_override = $3, override_note = $4, updated_by = $5, updated_at = now()`, [c, s.id, r, r ? note : null, req.user?.id ?? null]);
    await audit(db, req, 'vms_supplier_risk', s.id, 'update', { rating: s.rating_override }, { rating: r, note }); return one(c, s.id); }));

  app.post('/api/vms/compliance/:id/review', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const s = await one(c, req.params.id); const b: any = req.body || {};
    if (!['ok', 'issues', 'blocked'].includes(b.outcome)) throw new Bad('Choose the outcome: all fine, issues to follow up, or block');
    const note = str(b.note, 500); if (b.outcome !== 'ok' && !note) throw new Bad('Say what the issues are');
    if (b.outcome === 'blocked' && !['owner', 'accountant'].includes(req.user?.role)) throw new Bad('Only the owner or the accountant can block a supplier', 403);
    const on = isDate(b.reviewed_on) ? b.reviewed_on : todayIst(); if (on > todayIst()) throw new Bad('The review date cannot be in the future');
    const next = isDate(b.next_due) ? b.next_due : addDays(on, b.outcome === 'issues' ? 90 : 365); if (next <= on) throw new Bad('The next review must be after this one');
    await db.query(`insert into vms_kyc_review (company_id, ledger_id, reviewed_on, outcome, note, next_due, by_user) values ($1,$2,$3,$4,$5,$6,$7)`, [c, s.id, on, b.outcome, note || null, next, req.user?.id ?? null]);
    if (b.outcome === 'blocked') {
      await db.query(`insert into vendor_profile (company_id, ledger_id, status, blocked_reason) values ($1,$2,'blocked',$3) on conflict (company_id, ledger_id) do update set status = 'blocked', blocked_reason = $3, updated_at = now()`, [c, s.id, `Re-KYC ${on}: ${note}`]);
      await db.query(`update supplier_category set approved = false where company_id = $1 and ledger_id = $2`, [c, s.id]); }
    await audit(db, req, 'vms_kyc_review', s.id, 'insert', null, { outcome: b.outcome, note, next_due: next }); return one(c, s.id); }));

  app.post('/api/vms/compliance/:id/doc-request', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const s = await one(c, req.params.id); const b: any = req.body || {};
    if (!DOCS[b.kind]) throw new Bad('Choose the document to ask for');
    if ((await db.query(`select 1 from vms_doc_request where company_id = $1 and ledger_id = $2 and kind = $3 and status = 'open'`, [c, s.id, b.kind])).rowCount) throw new Bad(`${DOCS[b.kind]} is already asked for`, 409);
    const r = (await db.query(`insert into vms_doc_request (company_id, ledger_id, kind, note, created_by) values ($1,$2,$3,$4,$5) returning id`, [c, s.id, b.kind, str(b.note, 300) || null, req.user?.id ?? null])).rows[0];
    await audit(db, req, 'vms_doc_request', r.id, 'insert', null, { supplier: s.name, kind: b.kind });
    const login = (await db.query(`select count(*)::int n from vendor_login where company_id = $1 and ledger_id = $2 and status = 'active'`, [c, s.id])).rows[0].n;
    return { id: r.id, portal: login > 0 }; }));
  app.post('/api/vms/doc-requests/:id/cancel', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req);
    const r = await db.query(`update vms_doc_request set status = 'cancelled', done_at = now() where id = $1 and company_id = $2 and status = 'open' returning id`, [req.params.id, c]).catch(() => ({ rowCount: 0 }));
    if (!r.rowCount) throw new Bad('No open request like that', 404); return { ok: true }; }));
  app.post('/api/vms/docs/:id/verify', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req);
    const r = await db.query(`update vendor_doc set verified = true where id = $1 and company_id = $2 returning ledger_id`, [req.params.id, c]).catch(() => ({ rowCount: 0, rows: [] }));
    if (!r.rowCount) throw new Bad('No document like that', 404); await audit(db, req, 'vendor_doc', req.params.id, 'update', null, { verified: true }); return { ok: true }; }));

  app.get('/api/vms/avl', h(async (req) => { const c = companyOf(req); const cat = str((req.query as any)?.category, 60); const all = await rows(c);
    const cats = await categoriesOf(c);
    return { categories: cats, list: cats.filter(k => !cat || k === cat).map(k => ({ category: k, suppliers: all.filter(s => s.categories.some((x: any) => x.category === k && x.approved) && s.status !== 'blocked')
      .map(s => ({ id: s.id, name: s.name, gstin: s.gstin, msme_type: s.msme_type, rating: s.rating, grade: s.grade, spend_12m: s.spend_12m, kyc_due: s.kyc_due })) })) }; }));

  // ---------- supplier side (portal login) ----------
  app.get('/api/vp/doc-requests', h(async (req) => { const v = await vpSession(req);
    return { requests: (await db.query(`select id, kind, note, status, to_char(created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') asked_on from vms_doc_request where company_id = $1 and ledger_id = $2 and status = 'open' order by created_at`, [v.company_id, v.ledger_id])).rows,
      docs: (await db.query(`select kind, file_name, to_char(expires_on,'YYYY-MM-DD') expires_on, verified from vendor_doc where company_id = $1 and ledger_id = $2 order by uploaded_at desc`, [v.company_id, v.ledger_id])).rows, kinds: DOCS }; }));
  app.post('/api/vp/doc-requests/:id', { bodyLimit: 8 * 1024 * 1024 }, h(async (req) => { const v = await vpSession(req);
    const q = (await db.query(`select id, kind from vms_doc_request where id = $1 and company_id = $2 and ledger_id = $3 and status = 'open'`, [req.params.id, v.company_id, v.ledger_id]).catch(() => ({ rows: [] }))).rows[0];
    if (!q) throw new Bad('This request is not open', 404); const f = fileOf(req.body); const exp = isDate(req.body?.expires_on) ? req.body.expires_on : null;
    if (exp && exp < todayIst()) throw new Bad('This document has already expired: send the renewed one');
    const d = (await db.query(`insert into vendor_doc (company_id, ledger_id, kind, file_name, mime, size, data, expires_on, source) values ($1,$2,$3,$4,$5,$6,$7,$8,'vendor') returning id`, [v.company_id, v.ledger_id, q.kind, f.name, f.mime, f.buf.length, f.buf, exp])).rows[0];
    await db.query(`update vms_doc_request set status = 'received', doc_id = $2, done_at = now() where id = $1`, [q.id, d.id]);
    await db.query(`insert into audit_log (company_id, entity, entity_id, action, after) values ($1,'vendor_doc',$2,'insert',$3)`, [v.company_id, d.id, JSON.stringify({ kind: q.kind, by: v.email, request: q.id })]);
    return { ok: true }; }));
}
