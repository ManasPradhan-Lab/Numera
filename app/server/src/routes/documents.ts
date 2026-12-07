// DOC-01..02 Documents: a vault of contracts, licences, certificates and policies with versions, expiry and reminders (DOC-01);
// approval routes with sign-off by named users in turn, each approval tied to the exact file (SHA-256) it approved (DOC-02).
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { createHash } from 'node:crypto';
import { Bad, audit, companyOf, h, str, todayIst } from './common.ts';

export const CATEGORY: Record<string, string> = { contract: 'Contract', agreement: 'Agreement', licence: 'Licence', certificate: 'Certificate', registration: 'Registration', insurance: 'Insurance policy', policy: 'Company policy', statutory: 'Statutory record', other: 'Other' };
const MAX = 10 * 1024 * 1024;
const NO_EDIT = ['viewer', 'employee', 'guard', 'ca_reviewer'];
const ALL_DOCS = ['owner', 'accountant'];
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/** Where a document stands on a day: archived, no expiry, expired, inside its reminder window, or valid. */
export function stateOf(d: { status: string; expires_on: string | null; remind_days: number }, on: string) {
  if (d.status === 'archived') return { state: 'archived', days_left: null as number | null };
  if (!d.expires_on) return { state: 'no_expiry', days_left: null };
  const left = days(on, d.expires_on); return { state: left < 0 ? 'expired' : left <= d.remind_days ? 'expiring' : 'valid', days_left: left };
}
/** File sent as base64 (a data URL is fine): type checked from its first bytes, at most 10 MB. */
export function fileOf(b: any) {
  const raw = String(b?.file || '').replace(/^data:[^,]*,/, ''); if (!raw) throw new Bad('Attach the file');
  const buf = Buffer.from(raw, 'base64'); if (!buf.length) throw new Bad('The file is empty'); if (buf.length > MAX) throw new Bad('The file is larger than 10 MB');
  const name = (str(b?.name, 120) || 'document').replace(/[^\w.\- ()]/g, '_'); const sig = buf.subarray(0, 4).toString('hex'); const ext = name.toLowerCase().split('.').pop();
  const mime = sig === '25504446' ? 'application/pdf' : sig.startsWith('ffd8ff') ? 'image/jpeg' : sig === '89504e47' ? 'image/png' : sig === '52494646' && buf.subarray(8, 12).toString() === 'WEBP' ? 'image/webp'
    : sig === '504b0304' && ext === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : sig === '504b0304' && ext === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : '';
  if (!mime) throw new Bad('Send a PDF, JPG, PNG, WEBP, Word (.docx) or Excel (.xlsx) file');
  return { buf, mime, name, sha256: createHash('sha256').update(buf).digest('hex') };
}

export function registerDocuments(app: FastifyInstance, db: pg.Pool) {
  const canEdit = (req: FastifyRequest) => { if (NO_EDIT.includes(req.user?.role || '')) throw new Bad('Your role can view but not change documents', 403); };
  const seeAll = (req: FastifyRequest) => ALL_DOCS.includes(req.user?.role || '');
  const nextNo = async (c: string, table: string, pre: string) => { const r = (await db.query(`select coalesce(max((regexp_match(number, '(\\d+)$'))[1]::int), 0) n from ${table} where company_id = $1`, [c])).rows[0].n; return `${pre}/${String(r + 1).padStart(4, '0')}`; };
  const users = async (c: string) => (await db.query(`select u.id, u.name, r.code role from user_company uc join app_user u on u.id = uc.user_id join role r on r.id = uc.role_id where uc.company_id = $1 and u.status = 'active' order by u.name`, [c])).rows;

  const list = async (req: FastifyRequest, id?: string) => { const c = companyOf(req); const on = todayIst();
    const rows = (await db.query(`select d.id, d.number, d.title, d.category, d.party, d.ref_no, to_char(d.issued_on,'YYYY-MM-DD') issued_on, to_char(d.expires_on,'YYYY-MM-DD') expires_on, d.remind_days, d.renewal_owner, d.confidential, d.tags, d.status, d.note,
        d.created_by, u.name created_by_name, v.version, v.file_name, v.size, v.mime, v.sha256, to_char(v.uploaded_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') uploaded_at,
        (select json_build_object('id', a.id, 'number', a.number, 'status', a.status, 'version', a.version) from doc_approval a where a.document_id = d.id order by a.requested_at desc limit 1) approval
      from doc_item d left join app_user u on u.id = d.created_by
      left join lateral (select version, file_name, size, mime, sha256, uploaded_at from doc_version where document_id = d.id order by version desc limit 1) v on true
      where d.company_id = $1 ${id ? 'and d.id = $2' : ''} order by d.expires_on nulls last, d.number`, id ? [c, id] : [c])).rows;
    return rows.filter((d: any) => !d.confidential || seeAll(req) || d.created_by === req.user?.id).map((d: any) => ({ ...d, category_name: CATEGORY[d.category], ...stateOf(d, on) })); };
  const one = async (req: FastifyRequest, id: string) => { const d = (await list(req, id).catch(() => []))[0]; if (!d) throw new Bad('No document like that', 404); return d; };
  const clean = (b: any) => { const title = str(b.title, 160); if (!title) throw new Bad('Give the document a title'); const category = CATEGORY[b.category] ? b.category : null; if (!category) throw new Bad('Choose the category');
    const issued = b.issued_on ? (isDate(b.issued_on) ? b.issued_on : (() => { throw new Bad('Issue date looks wrong'); })()) : null;
    const expires = b.expires_on ? (isDate(b.expires_on) ? b.expires_on : (() => { throw new Bad('Expiry date looks wrong'); })()) : null;
    if (issued && expires && expires < issued) throw new Bad('Expiry must be on or after the issue date');
    const remind = b.remind_days === '' || b.remind_days == null ? 30 : Math.round(+b.remind_days); if (!(remind >= 0 && remind <= 365)) throw new Bad('Remind 0 to 365 days before expiry');
    const tags = (Array.isArray(b.tags) ? b.tags : String(b.tags || '').split(',')).map((t: any) => str(t, 40).toLowerCase()).filter(Boolean).slice(0, 12);
    return { title, category, party: str(b.party, 160) || null, ref_no: str(b.ref_no, 80) || null, issued, expires, remind, owner: str(b.renewal_owner, 80) || null, confidential: !!b.confidential, tags: [...new Set(tags)], note: str(b.note, 1000) || null }; };

  // ---------- DOC-01 vault ----------
  app.get('/api/documents', h(async (req) => { const q = str(req.query?.q).toLowerCase(); const cat = req.query?.category; const st = req.query?.state;
    return (await list(req)).filter((d: any) => (!q || [d.number, d.title, d.party, d.ref_no, ...(d.tags || [])].some(x => x && String(x).toLowerCase().includes(q))) && (!CATEGORY[cat] || d.category === cat)
      && (st ? d.state === st : d.state !== 'archived')); }));
  app.get('/api/documents/users', h(async (req) => users(companyOf(req))));
  app.get('/api/documents/:id', h(async (req) => { const d = await one(req, req.params.id);
    const versions = (await db.query(`select v.version, v.file_name, v.size, v.mime, v.sha256, v.note, u.name uploaded_by, to_char(v.uploaded_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') uploaded_at from doc_version v left join app_user u on u.id = v.uploaded_by where v.document_id = $1 order by v.version desc`, [d.id])).rows;
    const approvals = (await db.query(`select a.id, a.number, a.version, a.sha256, a.purpose, a.steps, a.step, a.status, u.name requested_by, to_char(a.requested_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') requested_at, to_char(a.done_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') done_at
      from doc_approval a left join app_user u on u.id = a.requested_by where a.document_id = $1 order by a.requested_at desc`, [d.id])).rows;
    return { ...d, versions, approvals }; }));
  app.post('/api/documents', { bodyLimit: 15 * 1024 * 1024 }, h(async (req) => { canEdit(req); const c = companyOf(req); const b: any = req.body || {}; const v = clean(b); const f = fileOf(b);
    for (let k = 0; k < 5; k++) { const number = await nextNo(c, 'doc_item', 'DOC');
      const r = await db.query(`insert into doc_item (company_id, number, title, category, party, ref_no, issued_on, expires_on, remind_days, renewal_owner, confidential, tags, note, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) on conflict (company_id, number) do nothing returning id`,
        [c, number, v.title, v.category, v.party, v.ref_no, v.issued, v.expires, v.remind, v.owner, v.confidential, v.tags, v.note, req.user.id]);
      if (!r.rowCount) continue; const id = r.rows[0].id;
      await db.query(`insert into doc_version (document_id, version, file_name, mime, size, sha256, data, note, uploaded_by) values ($1,1,$2,$3,$4,$5,$6,$7,$8)`, [id, f.name, f.mime, f.buf.length, f.sha256, f.buf, str(b.version_note, 300) || null, req.user.id]);
      await audit(db, req, 'doc_item', id, 'insert', null, { number, title: v.title, sha256: f.sha256 }); return { id, number }; }
    throw new Bad('Could not number the document', 409); }));
  app.put('/api/documents/:id', h(async (req) => { canEdit(req); const d = await one(req, req.params.id); const v = clean({ ...d, ...(req.body || {}) });
    if (d.status === 'archived') throw new Bad('The document is archived');
    if (v.confidential && !d.confidential && d.approval?.status === 'pending') { const us = await users(companyOf(req));
      const a = (await db.query(`select steps from doc_approval where id = $1`, [d.approval.id])).rows[0];
      const out = (a?.steps ?? []).filter((s: any) => !s.decision && !ALL_DOCS.includes(us.find((x: any) => x.id === s.user_id)?.role)).map((s: any) => s.name);
      if (out.length) throw new Bad(`Approval ${d.approval.number} still waits on ${out.join(', ')}, who cannot see confidential documents: recall it first`); }
    await db.query(`update doc_item set title=$2, category=$3, party=$4, ref_no=$5, issued_on=$6, expires_on=$7, remind_days=$8, renewal_owner=$9, confidential=$10, tags=$11, note=$12 where id = $1`,
      [d.id, v.title, v.category, v.party, v.ref_no, v.issued, v.expires, v.remind, v.owner, v.confidential, v.tags, v.note]);
    await audit(db, req, 'doc_item', d.id, 'update', { expires_on: d.expires_on }, { expires_on: v.expires }); return { ok: true }; }));
  // New version (a renewal brings new dates); approvals still running on the old file are superseded.
  app.post('/api/documents/:id/versions', { bodyLimit: 15 * 1024 * 1024 }, h(async (req) => { canEdit(req); const d = await one(req, req.params.id); const b: any = req.body || {}; const f = fileOf(b);
    if (d.status === 'archived') throw new Bad('The document is archived'); if (f.sha256 === d.sha256) throw new Bad('This is the same file as the current version');
    const v = clean({ ...d, issued_on: b.issued_on ?? d.issued_on, expires_on: b.expires_on ?? d.expires_on }); const ver = (d.version ?? 0) + 1;
    await db.query(`insert into doc_version (document_id, version, file_name, mime, size, sha256, data, note, uploaded_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [d.id, ver, f.name, f.mime, f.buf.length, f.sha256, f.buf, str(b.note, 300) || null, req.user.id]);
    await db.query(`update doc_item set issued_on = $2, expires_on = $3 where id = $1`, [d.id, v.issued, v.expires]);
    const s = await db.query(`update doc_approval set status = 'superseded', done_at = now() where document_id = $1 and status = 'pending' returning number`, [d.id]);
    await audit(db, req, 'doc_item', d.id, 'update', { version: d.version, expires_on: d.expires_on }, { version: ver, expires_on: v.expires, sha256: f.sha256 }); return { version: ver, superseded: s.rows.map((r: any) => r.number) }; }));
  app.get('/api/documents/:id/versions/:v/file', h(async (req, reply) => { const d = await one(req, req.params.id);
    const r = (await db.query(`select file_name, mime, data from doc_version where document_id = $1 and version = $2`, [d.id, +req.params.v || 0])).rows[0]; if (!r) throw new Bad('No such version', 404);
    reply.header('content-type', r.mime).header('content-disposition', `${r.mime.startsWith('application/vnd') ? 'attachment' : 'inline'}; filename="${r.file_name}"`).header('x-content-type-options', 'nosniff'); return r.data; }));
  app.post('/api/documents/:id/archive', h(async (req) => { canEdit(req); const d = await one(req, req.params.id); const back = !!req.body?.restore;
    if (!back && !str(req.body?.reason)) throw new Bad('Give the reason');
    if (!back && d.approval?.status === 'pending') throw new Bad(`Approval ${d.approval.number} is still running: recall it first`);
    await db.query(`update doc_item set status = $2, note = case when $3::text is null then note else concat_ws(E'\\n', note, $3::text) end where id = $1`, [d.id, back ? 'active' : 'archived', back ? null : `Archived ${todayIst().split('-').reverse().join('-')}: ${str(req.body.reason)}`]);
    await audit(db, req, 'doc_item', d.id, back ? 'update' : 'cancel', { status: d.status }, { status: back ? 'active' : 'archived' }); return { ok: true }; }));

  // ---------- DOC-02 approvals ----------
  const apOf = async (c: string, id: string) => { const a = (await db.query(`select a.*, d.title, d.number doc_number from doc_approval a join doc_item d on d.id = a.document_id where a.id = $1 and a.company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!a) throw new Bad('No approval like that', 404); return a; };
  app.post('/api/documents/:id/approvals', h(async (req) => { canEdit(req); const c = companyOf(req); const d = await one(req, req.params.id); const b: any = req.body || {};
    if (d.status === 'archived') throw new Bad('The document is archived'); if (d.approval?.status === 'pending') throw new Bad(`Approval ${d.approval.number} is already running`, 409);
    const ids: string[] = Array.isArray(b.approvers) ? b.approvers.filter((x: any) => typeof x === 'string' && x) : []; if (!ids.length) throw new Bad('Choose who approves, in order');
    if (new Set(ids).size !== ids.length) throw new Bad('A person can be on the route once'); if (ids.includes(req.user.id)) throw new Bad('You cannot approve your own request');
    const us = await users(c); const steps = ids.map(id => { const u = us.find((x: any) => x.id === id); if (!u) throw new Bad('Approvers must be users of this company'); return { user_id: u.id, name: u.name, decision: null, at: null, note: null }; });
    if (d.confidential && steps.some(s => !ALL_DOCS.includes(us.find((x: any) => x.id === s.user_id).role))) throw new Bad('A confidential document can only go to owners and accountants');
    for (let k = 0; k < 5; k++) { const number = await nextNo(c, 'doc_approval', 'DA');
      const r = await db.query(`insert into doc_approval (company_id, document_id, number, version, sha256, purpose, steps, requested_by) values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (company_id, number) do nothing returning id`,
        [c, d.id, number, d.version, d.sha256, str(b.purpose, 300) || null, JSON.stringify(steps), req.user.id]);
      if (r.rowCount) { await audit(db, req, 'doc_approval', r.rows[0].id, 'insert', null, { number, document: d.number, version: d.version }); return { id: r.rows[0].id, number, next: steps[0].name }; } }
    throw new Bad('Could not number the approval', 409); }));
  app.get('/api/documents/approvals/list', h(async (req) => { const c = companyOf(req); const mine = req.query?.mine === '1';
    const rows = (await db.query(`select a.id, a.number, a.document_id, d.number doc_number, d.title, d.confidential, d.created_by, a.version, a.purpose, a.steps, a.step, a.status, u.name requested_by, a.requested_by requested_by_id,
        to_char(a.requested_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') requested_at, to_char(a.done_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') done_at
      from doc_approval a join doc_item d on d.id = a.document_id left join app_user u on u.id = a.requested_by where a.company_id = $1 order by a.requested_at desc limit 300`, [c])).rows
      .map((a: any) => ({ ...a, waiting_on: a.status === 'pending' ? a.steps[a.step]?.name : null, my_turn: a.status === 'pending' && a.steps[a.step]?.user_id === req.user.id }))
      .filter((a: any) => !a.confidential || seeAll(req) || a.created_by === req.user.id || a.steps.some((s: any) => s.user_id === req.user.id));
    return mine ? rows.filter((a: any) => a.my_turn) : rows; }));
  app.post('/api/documents/approvals/:id/decide', h(async (req) => { const c = companyOf(req); const a = await apOf(c, req.params.id); const b: any = req.body || {};
    if (a.status !== 'pending') throw new Bad(`The approval is ${a.status}`, 409); const s = a.steps[a.step]; if (s.user_id !== req.user.id) throw new Bad(`Waiting for ${s.name}`, 403);
    const decision = b.decision === 'approve' ? 'approved' : b.decision === 'reject' ? 'rejected' : null; if (!decision) throw new Bad('Approve or reject');
    const note = str(b.note, 500) || null; if (decision === 'rejected' && !note) throw new Bad('Say why it is rejected');
    // The approver signs off the file as it was sent: if a newer version exists the approval was superseded already.
    const steps = a.steps.map((x: any, i: number) => i === a.step ? { ...x, decision, at: new Date().toISOString(), note } : x);
    const last = a.step === steps.length - 1; const status = decision === 'rejected' ? 'rejected' : last ? 'approved' : 'pending';
    const r = await db.query(`update doc_approval set steps = $2, step = $3, status = $4, done_at = case when $4 = 'pending' then null else now() end where id = $1 and status = 'pending' and step = $5`, [a.id, JSON.stringify(steps), status === 'pending' ? a.step + 1 : a.step, status, a.step]);
    if (!r.rowCount) throw new Bad('Someone else changed this approval: open it again', 409);
    await audit(db, req, 'doc_approval', a.id, 'update', { step: a.step }, { decision, status, sha256: a.sha256 }); return { status, next: status === 'pending' ? steps[a.step + 1].name : null }; }));
  app.post('/api/documents/approvals/:id/recall', h(async (req) => { const c = companyOf(req); const a = await apOf(c, req.params.id);
    if (a.status !== 'pending') throw new Bad(`The approval is ${a.status}`, 409); if (a.requested_by !== req.user.id && !seeAll(req)) throw new Bad('Only the person who sent it can recall it', 403);
    await db.query(`update doc_approval set status = 'recalled', done_at = now() where id = $1`, [a.id]); await audit(db, req, 'doc_approval', a.id, 'cancel', { status: 'pending' }, { status: 'recalled' }); return { ok: true }; }));

  app.get('/api/documents/summary/all', h(async (req) => { const ds = await list(req); const live = ds.filter((d: any) => d.state !== 'archived');
    const mine = (await (await app.inject({ method: 'GET', url: '/api/documents/approvals/list?mine=1', headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } })).json?.()) ?? [];
    return { documents: live.length, expired: live.filter((d: any) => d.state === 'expired').length, expiring: live.filter((d: any) => d.state === 'expiring').length,
      pending: live.filter((d: any) => d.approval?.status === 'pending').length, my_turn: Array.isArray(mine) ? mine.length : 0,
      soon: live.filter((d: any) => ['expired', 'expiring'].includes(d.state)).slice(0, 5).map((d: any) => ({ id: d.id, number: d.number, title: d.title, expires_on: d.expires_on, days_left: d.days_left })) }; }));
}
