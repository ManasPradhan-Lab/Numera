// PLM-03 documents and drawings: numbered documents (drawings, specs, CAD, datasheets, test reports, work instructions) on a part,
// with a revision letter and every uploaded file kept as a version. Check-out stops two people working on the same file;
// release freezes it; a released document of a released part is revised only through a change order.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str } from '../routes/common.ts';
import { edit, numbered, upload } from './common.ts';
import { DOC_KINDS, nextRev } from './core.ts';

const PREFIX: Record<string, string> = { drawing: 'DRW-', spec: 'SPC-', cad: 'CAD-', datasheet: 'DSH-', test_report: 'TST-', work_instruction: 'WI-', other: 'DOC-' };

export function registerPlmDocs(app: FastifyInstance, db: pg.Pool) {
  const one = async (c: string, id: unknown) => { const d = id ? (await db.query(`select d.*, p.number part_number, p.lifecycle part_lifecycle, cu.name checked_out_name, e.number eco_number
      from plm_doc d left join plm_part p on p.id = d.part_id left join app_user cu on cu.id = d.checked_out_by left join plm_eco e on e.id = d.eco_id where d.id = $1 and d.company_id = $2`, [id, c]).catch(() => ({ rows: [] as any[] }))).rows[0] : null;
    if (!d) throw new Bad('No such document', 404); return d; };
  const files = async (id: string) => (await db.query(`select f.version, f.rev, f.file_name, f.mime, f.size, f.note, u.name by_user, to_char(f.at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at
    from plm_doc_file f left join app_user u on u.id = f.by_user where f.doc_id = $1 order by f.version desc`, [id])).rows;

  app.get('/api/plm/docs', h(async (req) => { const c = companyOf(req); const q = str(req.query?.q, 80).toLowerCase(); const pid = req.query?.part_id || null;
    return (await db.query(`select d.id, d.number, d.title, d.kind, d.rev, d.status, d.part_id, p.number part_number, p.name part_name, cu.name checked_out_by, d.checked_out_by = $4 mine, e.number eco,
        (select count(*)::int from plm_doc_file f where f.doc_id = d.id) versions, (select max(f.at) from plm_doc_file f where f.doc_id = d.id) last_at,
        (select to_char(max(f.at) at time zone 'Asia/Kolkata','YYYY-MM-DD') from plm_doc_file f where f.doc_id = d.id) last_on
      from plm_doc d left join plm_part p on p.id = d.part_id left join app_user cu on cu.id = d.checked_out_by left join plm_eco e on e.id = d.eco_id
      where d.company_id = $1 and ($2::uuid is null or d.part_id = $2) and ($3 = '' or lower(d.number || ' ' || d.title || ' ' || coalesce(p.number,'') || ' ' || coalesce(p.name,'')) like '%' || $3 || '%')
      order by d.number`, [c, pid, q, req.user.id])).rows; }));
  app.get('/api/plm/docs/:id', h(async (req) => { const c = companyOf(req); const d = await one(c, req.params.id); return { ...d, files: await files(d.id) }; }));

  app.post('/api/plm/docs', { bodyLimit: 15 * 1024 * 1024 }, h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {};
    const title = str(b.title, 150); if (!title) throw new Bad('Give the document title');
    const kind = DOC_KINDS.includes(b.kind) ? b.kind : 'drawing';
    if (b.part_id && !(await db.query(`select 1 from plm_part where id = $1 and company_id = $2`, [b.part_id, c])).rowCount) throw new Bad('Choose the part');
    const f = b.file ? upload(b.file, b.file_name) : null;
    const ins = (n: string) => db.query(`insert into plm_doc (company_id, number, title, kind, part_id, note, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id, number`, [c, n, title, kind, b.part_id || null, str(b.note, 500) || null, req.user.id]);
    const number = str(b.number, 40).toUpperCase();
    const r = number ? (await ins(number).catch((e: any) => { if (e.code === '23505') throw new Bad('That document number is already used', 409); throw e; })).rows[0] : (await numbered(db, c, 'plm_doc', PREFIX[kind], ins)).rows[0];
    if (f) await db.query(`insert into plm_doc_file (doc_id, version, rev, file_name, mime, size, data, note, by_user) values ($1,1,'A',$2,$3,$4,$5,$6,$7)`, [r.id, f.name, f.mime, f.data.length, f.data, 'First upload', req.user.id]);
    await audit(db, req, 'plm_doc', r.id, 'insert', null, { number: r.number, title, kind }); return { id: r.id, number: r.number }; }));

  app.put('/api/plm/docs/:id', h(async (req) => { edit(req); const c = companyOf(req); const d = await one(c, req.params.id); const b: any = req.body || {};
    if (d.status !== 'draft') throw new Bad(`${d.number} is ${d.status}: revise it to change it`, 409);
    const title = str(b.title, 150) || d.title; const kind = DOC_KINDS.includes(b.kind) ? b.kind : d.kind;
    if (b.part_id && !(await db.query(`select 1 from plm_part where id = $1 and company_id = $2`, [b.part_id, c])).rowCount) throw new Bad('Choose the part');
    await db.query(`update plm_doc set title = $2, kind = $3, part_id = $4, note = $5 where id = $1`, [d.id, title, kind, b.part_id === undefined ? d.part_id : b.part_id || null, str(b.note, 500) || null]);
    await audit(db, req, 'plm_doc', d.id, 'update', { title: d.title }, { title }); return { ok: true }; }));

  app.post('/api/plm/docs/:id/checkout', h(async (req) => { edit(req); const c = companyOf(req); const d = await one(c, req.params.id);
    if (d.status !== 'draft') throw new Bad(`${d.number} rev ${d.rev} is ${d.status}: revise it first`, 409);
    if (d.checked_out_by && d.checked_out_by !== req.user.id) throw new Bad(`${d.checked_out_name} is working on ${d.number}`, 409);
    await db.query(`update plm_doc set checked_out_by = $2, checked_out_at = now() where id = $1`, [d.id, req.user.id]); return { ok: true }; }));
  /** Undo a check-out: the person who has it, or the owner or accountant (when someone has left it checked out). */
  app.post('/api/plm/docs/:id/undo-checkout', h(async (req) => { edit(req); const c = companyOf(req); const d = await one(c, req.params.id);
    if (!d.checked_out_by) throw new Bad('It is not checked out', 409);
    if (d.checked_out_by !== req.user.id && !['owner', 'accountant'].includes(req.user.role)) throw new Bad(`Only ${d.checked_out_name} or an owner can undo this`, 403);
    await db.query(`update plm_doc set checked_out_by = null, checked_out_at = null where id = $1`, [d.id]);
    await audit(db, req, 'plm_doc', d.id, 'update', { checked_out_by: d.checked_out_name }, { checked_out_by: null }); return { ok: true }; }));
  /** Check in: a new file version on the present revision; the check-out ends unless "keep" is ticked. */
  app.post('/api/plm/docs/:id/files', { bodyLimit: 15 * 1024 * 1024 }, h(async (req) => { edit(req); const c = companyOf(req); const d = await one(c, req.params.id); const b: any = req.body || {};
    if (d.status !== 'draft') throw new Bad(`${d.number} rev ${d.rev} is ${d.status}: revise it first`, 409);
    if (d.checked_out_by && d.checked_out_by !== req.user.id) throw new Bad(`${d.checked_out_name} has it checked out`, 409);
    const f = upload(b.file, b.file_name);
    const v = (await db.query(`select coalesce(max(version),0) + 1 v from plm_doc_file where doc_id = $1`, [d.id])).rows[0].v;
    await db.query(`insert into plm_doc_file (doc_id, version, rev, file_name, mime, size, data, note, by_user) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [d.id, v, d.rev, f.name, f.mime, f.data.length, f.data, str(b.note, 300) || null, req.user.id]);
    if (!b.keep) await db.query(`update plm_doc set checked_out_by = null, checked_out_at = null where id = $1`, [d.id]);
    await audit(db, req, 'plm_doc', d.id, 'update', null, { version: v, file: f.name }); return { version: v }; }));
  app.get('/api/plm/docs/:id/files/:v', h(async (req, reply) => { const c = companyOf(req); const d = await one(c, req.params.id);
    const f = (await db.query(`select file_name, mime, data from plm_doc_file where doc_id = $1 and version = $2`, [d.id, Number(req.params.v) || 0])).rows[0]; if (!f) throw new Bad('No such version', 404);
    reply.header('content-type', f.mime).header('content-disposition', `attachment; filename="${f.file_name.replace(/"/g, '')}"`); return f.data; }));

  /** Release a draft (needs at least one file of this revision, and not checked out). Change-order drafts are released by the change order. */
  app.post('/api/plm/docs/:id/release', h(async (req) => { edit(req); const c = companyOf(req); const d = await one(c, req.params.id);
    if (d.status !== 'draft') throw new Bad(`${d.number} is already ${d.status}`, 409);
    if (d.eco_id) throw new Bad(`Rev ${d.rev} is released by ${d.eco_number}`, 409);
    if (d.checked_out_by) throw new Bad(`${d.checked_out_name} has it checked out: check it in first`, 409);
    if (!(await db.query(`select 1 from plm_doc_file where doc_id = $1 and rev = $2`, [d.id, d.rev])).rowCount) throw new Bad(`Upload the file of rev ${d.rev} first`);
    await db.query(`update plm_doc set status = 'released' where id = $1`, [d.id]);
    await audit(db, req, 'plm_doc', d.id, 'update', { status: 'draft' }, { status: 'released', rev: d.rev }); return { ok: true }; }));
  /** Next revision of a released document. For a released part this needs a change order (made from Change Orders, kind Document). */
  app.post('/api/plm/docs/:id/revise', h(async (req) => { edit(req); const c = companyOf(req); const d = await one(c, req.params.id);
    if (d.status !== 'released') throw new Bad(`Only a released document is revised (${d.number} is ${d.status})`, 409);
    if (d.part_lifecycle === 'released') throw new Bad(`${d.part_number} is released: revise ${d.number} through a change order`, 409);
    const rev = nextRev(d.rev); await db.query(`update plm_doc set rev = $2, status = 'draft' where id = $1`, [d.id, rev]);
    await audit(db, req, 'plm_doc', d.id, 'update', { rev: d.rev, status: d.status }, { rev, status: 'draft' }); return { rev }; }));
  app.post('/api/plm/docs/:id/obsolete', h(async (req) => { edit(req); const c = companyOf(req); const d = await one(c, req.params.id);
    if (d.status === 'obsolete') throw new Bad('It is already obsolete', 409); if (d.eco_id) throw new Bad(`${d.eco_number} is working on it`, 409);
    if (d.part_lifecycle === 'released' && d.status === 'released') throw new Bad(`${d.part_number} is released: retire ${d.number} through a change order`, 409);
    await db.query(`update plm_doc set status = 'obsolete', checked_out_by = null where id = $1`, [d.id]);
    await audit(db, req, 'plm_doc', d.id, 'update', { status: d.status }, { status: 'obsolete' }); return { ok: true }; }));
}
