// AI-20 GST notice assistant. A copy of the notice (photo or PDF) is read by AI into the NT01 fields and the points it raises;
// the books then give, month by month for the notice period, what GSTR-1 and GSTR-3B show, the credit in the books and in GSTR-2B,
// the bills that do not match 2B and any invoices the notice names. From those figures AI drafts a reply for the CA, who edits it,
// marks it checked and records it as filed (a reply step on the notice). Nothing is filed on the portal from here.
import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str } from './common.ts';
import { aiJson, aiStatus, fileBlock } from '../lib/ai.ts';
import { FORMS, notices, today } from './notices.ts';
import { gstr3b, match2b } from './gst.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const tax4 = (x: any) => r2(Number(x?.iamt || 0) + Number(x?.camt || 0) + Number(x?.samt || 0) + Number(x?.csamt || 0));
const CHECKERS = ['owner', 'accountant', 'ca_reviewer'];
export const MAX_MONTHS = 24;

/** Months from one date to another (YYYY-MM), at most MAX_MONTHS: the latest ones (UX-30), as the recent months matter most. */
export function monthsOf(from: string | null, to: string | null) {
  if (!isDate(from) || !isDate(to) || to! < from!) return [];
  const out: string[] = []; let [y, m] = from!.split('-').map(Number); const end = to!.slice(0, 7);
  while (out.length < 1200) { const k = `${y}-${String(m).padStart(2, '0')}`; out.push(k); if (k >= end) break; m++; if (m > 12) { m = 1; y++; } }
  return out.slice(-MAX_MONTHS);
}

const READ_SYS = `You read notices, letters and orders from the Indian GST department (CBIC / state tax) for an accounting app.
Read exactly what is printed. Do not guess: leave a field null when the notice does not show it. Dates as YYYY-MM-DD. Amounts in rupees as numbers (no commas).
form: the GST form code printed on the notice, one of ${Object.keys(FORMS).join(', ')}; use OTHER for anything else (letters, summons, intimations without a form).
points: each separate discrepancy or demand the notice raises, in the notice's order, with the return and tax period it concerns and the amount if stated.
invoices: any invoice, bill or document numbers, and any GSTINs of other parties, that the notice names.`;
const READ_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['is_notice', 'form', 'ref_no', 'issued_on', 'gstin', 'section', 'period_from', 'period_to', 'subject', 'tax', 'interest', 'penalty', 'reply_by', 'hearing_on', 'officer', 'points', 'invoices', 'legible'],
  properties: {
    is_notice: { type: 'boolean' }, form: { type: 'string' }, ref_no: { type: ['string', 'null'] }, issued_on: { type: ['string', 'null'] }, gstin: { type: ['string', 'null'] },
    section: { type: ['string', 'null'] }, period_from: { type: ['string', 'null'] }, period_to: { type: ['string', 'null'] }, subject: { type: ['string', 'null'] },
    tax: { type: ['number', 'null'] }, interest: { type: ['number', 'null'] }, penalty: { type: ['number', 'null'] }, reply_by: { type: ['string', 'null'] }, hearing_on: { type: ['string', 'null'] },
    officer: { type: ['string', 'null'] },
    points: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['issue', 'return_name', 'period', 'amount'],
      properties: { issue: { type: 'string' }, return_name: { type: ['string', 'null'] }, period: { type: ['string', 'null'] }, amount: { type: ['number', 'null'] } } } },
    invoices: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['number', 'gstin'], properties: { number: { type: ['string', 'null'] }, gstin: { type: ['string', 'null'] } } } },
    legible: { type: 'string', enum: ['clear', 'partly', 'poor'] },
  },
};

const DRAFT_SYS = `You draft replies to Indian GST notices for a chartered accountant (CA) to check before anything is filed.
Use only the facts and figures given: the notice as logged, the points it raises, and the figures from the company's books and returns prepared in its accounting software.
Never invent figures, invoice numbers, dates, case law or circulars. Cite only the sections and rules named in the notice or in the form details given, or the plain provisions of the CGST Act 2017 and CGST Rules 2017 that obviously apply; mark any citation the CA should confirm with [CA to confirm].
For each point: say what the department says, what the books show, and the position to take: explain (books support the return), accept_and_pay (books agree with the department: pay through DRC-03 with interest), partly (part accepted), or need_info (the figures given cannot settle it).
Where the books show the department is right, say so plainly: a reply that denies a real short payment is worse than paying with interest.
The figures from the books are as the software computes them, which may differ from what was actually filed: where that matters, put it in questions_for_ca.
The reply letter: formal, short, numbered to match the notice's points, addressed to the proper officer, with the notice reference and date, ending with a list of annexures. Leave [signature] and [date] for the CA. Plain English.`;
const DRAFT_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['summary', 'points', 'to_pay', 'reply_letter', 'annexures', 'questions_for_ca'],
  properties: {
    summary: { type: 'string' },
    points: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['issue', 'department_says', 'books_show', 'position', 'amount_accepted', 'documents'],
      properties: { issue: { type: 'string' }, department_says: { type: 'string' }, books_show: { type: 'string' }, position: { type: 'string', enum: ['explain', 'accept_and_pay', 'partly', 'need_info'] },
        amount_accepted: { type: ['number', 'null'] }, documents: { type: 'array', items: { type: 'string' } } } } },
    to_pay: { type: 'object', additionalProperties: false, required: ['tax', 'note'], properties: { tax: { type: 'number' }, note: { type: 'string' } } },
    reply_letter: { type: 'string' }, annexures: { type: 'array', items: { type: 'string' } }, questions_for_ca: { type: 'array', items: { type: 'string' } },
  },
};

/** The figures from the books and returns for a notice: no AI, so the CA can check every number the draft uses. */
export async function evidence(db: Db, c: string, n: any, read: any = null) {
  // UX-30: months before the GSTIN was registered have no returns: start the figures at its registration.
  const reg = n.gstin ? (await db.query(`select to_char(valid_from,'YYYY-MM-DD') f from gst_registration where company_id = $1 and gstin = $2`, [c, n.gstin])).rows[0]?.f : null;
  const start = reg && isDate(n.period_from) && reg > n.period_from ? reg : n.period_from;
  const months = monthsOf(start, n.period_to);
  const rows: any[] = []; const mismatches: any[] = []; const notes: string[] = [];
  if (!months.length) notes.push('The notice has no period: add Period From and To on NT01 to bring in the return figures.');
  else {
    if (start !== n.period_from) notes.push(`The notice period starts before the GSTIN was registered (${start.split('-').reverse().join('-')}): figures start from registration.`);
    if (start.slice(0, 7) < months[0]) notes.push(`Only the latest ${MAX_MONTHS} months are shown (from ${months[0]}).`);
  }
  for (const m of months) {
    try {
      const b = await gstr3b(db, c, { gstin: n.gstin, period: m });
      const two = await match2b(db, c, { gstin: n.gstin, period: m });
      const out1 = tax4(b.books.outputTie?.gstr1 ?? b.liab); const outBooks = b.books.outputTie ? tax4(b.books.outputTie.books) : null;
      const row = { month: m, sales_taxable: r2(b.t31[0].txval + b.t31[1].txval), gstr1_tax: out1, books_output_tax: outBooks, gstr3b_liability: r2(tax4(b.liab) + tax4(b.rcmLiab)),
        itc_claimed: tax4(b.t4.net), itc_books: tax4(b.books.itc), itc_2b: two.uploaded ? tax4(two.itc.in2b) : null, twob_uploaded: !!two.uploaded,
        paid_cash: tax4(b.setoff.cash), set_off_posted: !!b.posted, not_in_2b: two.counts.booksOnly, mismatched: two.counts.mismatch };
      rows.push(row);
      for (const x of two.rows.filter((r: any) => r.status !== 'Matched').slice(0, 40)) {
        const s = x.book || x.two; mismatches.push({ month: m, status: x.status, party: x.book?.party || x.two?.trdnm || '', gstin: s.ctin, bill_no: x.book?.no || x.two?.no, date: x.book?.date || x.two?.date,
          tax: tax4(s), why: x.why.join('; ') });
      }
    } catch (e: any) { rows.push({ month: m, error: e?.message || String(e) }); }
  }
  const ok = rows.filter(r => !r.error);
  const sum = (k: string) => r2(ok.reduce((s, r) => s + Number(r[k] || 0), 0));
  const totals = { sales_taxable: sum('sales_taxable'), gstr1_tax: sum('gstr1_tax'), gstr3b_liability: sum('gstr3b_liability'), itc_claimed: sum('itc_claimed'), itc_books: sum('itc_books'),
    itc_2b: ok.some(r => r.twob_uploaded) ? sum('itc_2b') : null, paid_cash: sum('paid_cash') };
  const gaps = {
    gstr1_over_3b: r2(Math.max(0, totals.gstr1_tax - totals.gstr3b_liability)),
    itc_over_2b: totals.itc_2b == null ? null : r2(Math.max(0, totals.itc_claimed - totals.itc_2b)),
    months_without_2b: ok.filter(r => !r.twob_uploaded).map(r => r.month),
  };
  if (gaps.months_without_2b.length && months.length) notes.push(`GSTR-2B not uploaded for ${gaps.months_without_2b.join(', ')} (GR2B): credit cannot be compared with 2B for those months.`);
  // Invoices the notice names, found by our number, supplier bill number or party GSTIN within the period.
  const named: any[] = [];
  for (const x of (read?.invoices || []).slice(0, 30)) {
    const no = str(x.number, 60), g = str(x.gstin, 15).toUpperCase(); if (!no && !g) continue;
    // BUG-24: every parameter is used in the SQL, so a notice naming only a number or only a GSTIN works (an unused $n has no type in PostgreSQL).
    const found = (await db.query(`select v.id, v.number, v.ref_no, to_char(v.date,'YYYY-MM-DD') date, vt.base_type kind, l.name party, l.gstin, v.status, coalesce((v.doc->'totals'->>'total')::float, 0) total
        from voucher v join voucher_type vt on vt.id = v.voucher_type_id left join ledger l on l.id = v.party_ledger_id
        where v.company_id = $1 and (($2::text is not null and (upper(v.number) = upper($2::text) or upper(coalesce(v.ref_no,'')) = upper($2::text)))
          or ($3::text is not null and l.gstin = $3::text and ($4::date is null or v.date between $4::date and $5::date)))
        order by v.date limit 10`, [c, no || null, g || null, n.period_from || null, n.period_to || n.period_from || null])).rows;
    named.push({ asked: { number: no || null, gstin: g || null }, found });
  }
  const paid = (n.steps || []).filter((s: any) => s.kind === 'payment').map((s: any) => ({ on: s.on_date, ref: s.ref_no, amount: s.amount }));
  return { notice: { form: n.form, form_name: n.form_name, law: n.law, reply_form: n.reply_form, ref_no: n.ref_no, issued_on: n.issued_on, due_on: n.due_on, gstin: n.gstin, section: n.section,
      period_from: n.period_from, period_to: n.period_to, subject: n.subject, tax: n.tax, interest: n.interest, penalty: n.penalty },
    points: read?.points || [], months: rows, totals, gaps, mismatches, named, paid, notes };
}

async function noticeOf(db: Db, c: string, id: string) {
  const n = (await notices(db, c)).notices.find((x: any) => x.id === id); if (!n) throw new Bad('Notice not found', 404); return n;
}
async function paperOf(db: Db, c: string, noticeId: string) {
  return (await db.query(`select id, read, file_name, mime from gst_notice_paper where company_id = $1 and notice_id = $2 order by created_at desc limit 1`, [c, noticeId])).rows[0] || null;
}
const draftOut = (d: any) => ({ id: d.id, notice_id: d.notice_id, status: d.status, reply: d.reply, draft: d.draft, evidence: d.evidence, model: d.model, created_at: d.created_at, updated_at: d.updated_at,
  by: d.by_name ?? null, checked_by: d.checked_name ?? null, checked_at: d.checked_at });
const DRAFT_SQL = `select d.*, to_char(d.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') created_at, to_char(d.updated_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') updated_at,
  to_char(d.checked_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') checked_at, u.name by_name, k.name checked_name
  from gst_notice_draft d left join app_user u on u.id = d.created_by left join app_user k on k.id = d.checked_by`;

export function registerNoticeAi(app: FastifyInstance, db: pg.Pool) {
  // Read a copy of the notice: fields for NT01 and the points raised. The same file is read once.
  app.post('/api/gst/notice-ai/read', { bodyLimit: 16 * 1024 * 1024 }, h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const f = fileBlock(b.file, b.mime); const buf = Buffer.from(f.data, 'base64'); const sha = createHash('sha256').update(buf).digest('hex');
    const had = (await db.query(`select id, read, notice_id from gst_notice_paper where company_id = $1 and sha256 = $2`, [c, sha])).rows[0];
    if (had) return { id: had.id, read: had.read, notice_id: had.notice_id, again: true, fields: fieldsOf(had.read) };
    const { out, model } = await aiJson<any>(db, req, 'notice', { system: READ_SYS, content: [f.block, { type: 'text', text: 'Read this GST notice.' }], schema: READ_SCHEMA });
    if (!out.is_notice) throw new Bad('This does not look like a notice from the GST department. Use a clear copy of the whole notice.', 422);
    if (!FORMS[out.form]) out.form = 'OTHER';
    const id = (await db.query(`insert into gst_notice_paper (company_id, file_name, mime, data, sha256, read, model, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
      [c, str(b.name, 200) || null, b.mime, buf, sha, JSON.stringify(out), model, req.user.id])).rows[0].id;
    await audit(db, req, 'gst_notice_paper', id, 'insert', null, { form: out.form, ref_no: out.ref_no });
    return { id, read: out, notice_id: null, again: false, fields: fieldsOf(out) };
  }));

  // Log the notice from what was read (the person can change any field first), and keep the copy with it.
  app.post('/api/gst/notice-ai/papers/:id/log', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const p = (await db.query(`select id, read, notice_id from gst_notice_paper where company_id = $1 and id = $2`, [c, req.params.id])).rows[0]; if (!p) throw new Bad('Notice copy not found', 404);
    if (p.notice_id) throw new Bad('This copy is already logged as a notice', 409);
    const x = await app.inject({ method: 'POST', url: '/api/gst/notices', payload: { ...fieldsOf(p.read), ...b },
      headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const n = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(n.error || 'The notice could not be logged', x.statusCode);
    await db.query(`update gst_notice_paper set notice_id = $2 where id = $1`, [p.id, n.id]);
    return n;
  }));

  // Attach a copy to a notice already logged by hand.
  app.post('/api/gst/notice-ai/papers/:id/attach', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const n = await noticeOf(db, c, str(req.body?.notice_id, 40));
    const r = await db.query(`update gst_notice_paper set notice_id = $3 where company_id = $1 and id = $2 and notice_id is null`, [c, req.params.id, n.id]);
    if (!r.rowCount) throw new Bad('Copy not found or already attached', 404); return { ok: true };
  }));

  app.get('/api/gst/notice-ai/papers/:id/file', async (req: any, reply) => {
    try { const c = companyOf(req);
      const p = (await db.query(`select mime, data, file_name from gst_notice_paper where company_id = $1 and id = $2`, [c, req.params.id])).rows[0];
      if (!p) return reply.code(404).send({ error: 'Not found' });
      return reply.header('content-type', p.mime).header('content-disposition', `inline; filename="${String(p.file_name || 'notice').replace(/[^\w.\- ]/g, '')}"`)
        .header('x-content-type-options', 'nosniff').header('content-security-policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox").send(p.data);
    } catch (e: any) { return reply.code(e.code || 400).send({ error: e.message }); }
  });

  // Everything about one notice for the assistant screen: the notice, its copy, the figures, the drafts.
  app.get('/api/gst/notice-ai/:id', h(async (req) => {
    const c = companyOf(req); const n = await noticeOf(db, c, req.params.id); const p = await paperOf(db, c, n.id);
    const ev = await evidence(db, c, n, p?.read);
    const drafts = (await db.query(`${DRAFT_SQL} where d.company_id = $1 and d.notice_id = $2 order by d.created_at desc`, [c, n.id])).rows.map(draftOut);
    const st = await aiStatus(db, c);
    return { notice: n, paper: p ? { id: p.id, file_name: p.file_name, mime: p.mime, read: p.read } : null, evidence: ev, drafts, ai: { ready: st.ready, reason: st.reason } };
  }));

  // Draft a reply from the notice and the figures.
  app.post('/api/gst/notice-ai/:id/draft', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const n = await noticeOf(db, c, req.params.id);
    if (n.status === 'closed') throw new Bad('This notice is closed');
    const p = await paperOf(db, c, n.id); const ev = await evidence(db, c, n, p?.read);
    const extra = str(req.body?.notes, 3000);
    const content: any[] = [{ type: 'text', text: `Notice and figures (JSON):\n${JSON.stringify(ev)}${p?.read?.officer ? `\nProper officer: ${p.read.officer}` : ''}${extra ? `\n\nNotes from the company or CA (facts to rely on):\n${extra}` : ''}\n\nDraft the reply (${n.reply_form}).` }];
    const { out, model } = await aiJson<any>(db, req, 'notice_reply', { system: DRAFT_SYS, content, schema: DRAFT_SCHEMA, effort: 'high' });
    const d = (await db.query(`insert into gst_notice_draft (company_id, notice_id, evidence, draft, reply, model, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [c, n.id, JSON.stringify(ev), JSON.stringify({ ...out, notes: extra || null }), String(out.reply_letter || ''), model, req.user.id])).rows[0];
    await audit(db, req, 'gst_notice_draft', d.id, 'insert', null, { notice: `${n.form} ${n.ref_no}`, points: (out.points || []).length });
    return draftOut((await db.query(`${DRAFT_SQL} where d.id = $1`, [d.id])).rows[0]);
  }));

  // Edit the reply; mark it checked (owner, accountant or CA reviewer); a checked draft is locked until reopened.
  app.put('/api/gst/notice-ai/drafts/:id', h(async (req) => {
    const c = companyOf(req); const b: any = req.body || {}; const role = req.user.role;
    if (!CHECKERS.includes(role)) throw new Bad('Your role can view but not change this', 403);
    const d = (await db.query(`select * from gst_notice_draft where company_id = $1 and id = $2`, [c, req.params.id])).rows[0]; if (!d) throw new Bad('Draft not found', 404);
    if (d.status === 'filed') throw new Bad('This reply is recorded as filed and cannot be changed');
    let status = d.status, reply = d.reply;
    if (b.reply !== undefined) { if (d.status === 'checked') throw new Bad('Reopen the draft to change it'); reply = str(b.reply, 50000); if (!reply) throw new Bad('The reply is empty'); }
    if (b.status !== undefined) { if (!['draft', 'checked'].includes(b.status)) throw new Bad('Unknown status'); status = b.status; }
    await db.query(`update gst_notice_draft set reply = $2, status = $3, checked_by = case when $3 = 'checked' then $4::uuid else null end, checked_at = case when $3 = 'checked' then now() else null end, updated_at = now() where id = $1`,
      [d.id, reply, status, req.user.id]);
    await audit(db, req, 'gst_notice_draft', d.id, 'update', { status: d.status }, { status, edited: reply !== d.reply });
    return draftOut((await db.query(`${DRAFT_SQL} where d.id = $1`, [d.id])).rows[0]);
  }));

  // The CA filed it on the portal: record the reply on the notice with the acknowledgement number.
  app.post('/api/gst/notice-ai/drafts/:id/filed', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const d = (await db.query(`select * from gst_notice_draft where company_id = $1 and id = $2`, [c, req.params.id])).rows[0]; if (!d) throw new Bad('Draft not found', 404);
    if (d.status !== 'checked') throw new Bad(d.status === 'filed' ? 'Already recorded as filed' : 'Mark the draft checked before recording it as filed');
    const ref = str(b.ref_no, 60); if (!ref) throw new Bad('Give the acknowledgement (ARN) number of the reply filed');
    const on = isDate(b.on_date) ? b.on_date : today();
    const x = await app.inject({ method: 'POST', url: `/api/gst/notices/${d.notice_id}/steps`, payload: { kind: 'reply', on_date: on, ref_no: ref, text: 'Reply filed (drafted with the notice assistant and checked).' },
      headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const n = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(n.error || 'Could not record the reply', x.statusCode);
    await db.query(`update gst_notice_draft set status = 'filed', updated_at = now() where id = $1`, [d.id]);
    await audit(db, req, 'gst_notice_draft', d.id, 'update', { status: 'checked' }, { status: 'filed', ref_no: ref });
    return { ok: true, notice: n };
  }));
}

/** NT01 fields from what was read. */
export function fieldsOf(r: any) {
  const d = (v: any) => isDate(v) ? v : undefined; const a = (v: any) => Number.isFinite(Number(v)) && v !== null ? Number(v) : 0;
  return { form: FORMS[r?.form] ? r.form : 'OTHER', ref_no: r?.ref_no || '', issued_on: d(r?.issued_on), gstin: r?.gstin ? String(r.gstin).toUpperCase().replace(/\s/g, '') : undefined,
    section: r?.section || '', period_from: d(r?.period_from), period_to: d(r?.period_to), subject: r?.subject || '', tax: a(r?.tax), interest: a(r?.interest), penalty: a(r?.penalty),
    due_on: d(r?.reply_by) };
}
