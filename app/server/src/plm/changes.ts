// PLM-04 change requests (ECR): anyone raises a problem or idea on a part; engineering accepts, rejects or turns it into a change order.
// PLM-05 engineering change orders (ECO): BOM change (new revision, edited inside the ECO), document revision, lifecycle move, make obsolete;
// effectivity date, old stock disposition, moving open production orders, updating standard cost; apply on approval.
// PLM-06 impact of a change. PLM-07 stages and approvers per kind of change.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str, todayIst } from '../routes/common.ts';
import { moduleOn } from '../lib/console.ts';
import { stockValuation } from '../routes/stock.ts';
import { canEdit, edit, part, numbered, loadBom, costOf, users, type Db } from './common.ts';
import { DEFAULT_STAGES, DISPOSITIONS, ECO_KINDS, ECR_KINDS, LIFECYCLES, PRIORITIES, diffBom, isDate, lifecycleMove, mayApprove, nextRev, r2, r4, stagePassed, type EcoKind } from './core.ts';
import { releaseBom } from './release.ts';

export function registerPlmChanges(app: FastifyInstance, db: pg.Pool, whereUsed: (c: string, id: string) => Promise<any[]>) {
  // ---------- PLM-07 stages ----------
  const stages = async (c: string, kind?: EcoKind) => {
    const have = (await db.query(`select count(*)::int n from plm_stage where company_id = $1`, [c])).rows[0].n;
    if (!have) for (const k of ECO_KINDS) for (const [i, s] of DEFAULT_STAGES[k].entries())
      await db.query(`insert into plm_stage (company_id, eco_kind, seq, name, rule) values ($1,$2,$3,$4,$5) on conflict do nothing`, [c, k, i + 1, s.name, s.rule]);
    return (await db.query(`select id, eco_kind, seq, name, rule, approvers::text[] approvers from plm_stage where company_id = $1 and ($2::text is null or eco_kind = $2) order by eco_kind, seq`, [c, kind ?? null])).rows;
  };
  app.get('/api/plm/stages', h(async (req) => { const c = companyOf(req); return { stages: await stages(c), users: await users(db, c) }; }));
  app.put('/api/plm/stages/:kind', h(async (req) => { edit(req); const c = companyOf(req); const kind = req.params.kind as EcoKind; if (!ECO_KINDS.includes(kind)) throw new Bad('No such kind of change');
    const list = (Array.isArray(req.body?.stages) ? req.body.stages : []).filter((s: any) => s && str(s.name));
    if (!list.length) throw new Bad('Keep at least one stage'); if (list.length > 8) throw new Bad('Eight stages at most');
    const us = new Set((await users(db, c)).map((u: any) => u.id));
    const clean = list.map((s: any, i: number) => { const ap = [...new Set<string>((Array.isArray(s.approvers) ? s.approvers : []).filter(Boolean))];
      for (const a of ap) if (!us.has(a)) throw new Bad(`Stage ${i + 1}: approvers must be users of this company`);
      const rule = ['none', 'any', 'all'].includes(s.rule) ? s.rule : 'any'; return { name: str(s.name, 60), rule: i === 0 ? 'none' : rule, ap: rule === 'none' ? [] : ap }; });
    const old = await stages(c, kind);
    const busy = (await db.query(`select s.seq, e.number from plm_eco e join plm_stage s on s.id = e.stage_id where e.company_id = $1 and e.kind = $2 and e.status in ('draft','in_review')`, [c, kind])).rows;
    const gone = busy.filter((b: any) => b.seq > clean.length); if (gone.length) throw new Bad(`${gone.map((b: any) => b.number).join(', ')} ${gone.length > 1 ? 'are' : 'is'} at a stage being removed: move ${gone.length > 1 ? 'them' : 'it'} on first`, 409);
    for (const [i, s] of clean.entries()) await db.query(`insert into plm_stage (company_id, eco_kind, seq, name, rule, approvers) values ($1,$2,$3,$4,$5,$6)
      on conflict (company_id, eco_kind, seq) do update set name = excluded.name, rule = excluded.rule, approvers = excluded.approvers`, [c, kind, i + 1, s.name, s.rule, s.ap]);
    await db.query(`delete from plm_stage where company_id = $1 and eco_kind = $2 and seq > $3`, [c, kind, clean.length]);
    await audit(db, req, 'plm_stage', c, 'update', { kind, stages: old.map((s: any) => s.name) }, { kind, stages: clean.map((s: any) => s.name) }); return { ok: true }; }));

  // ---------- PLM-04 change requests ----------
  app.get('/api/plm/ecrs', h(async (req) => { const c = companyOf(req); const st = req.query?.status || null;
    return (await db.query(`select r.id, r.number, r.title, r.problem, r.kind, r.priority, r.part_id, p.number part_number, p.name part_name, r.source_ref, r.status, r.decision, e.number eco, r.eco_id, u.name raised_by,
        to_char(r.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') created_on
      from plm_ecr r left join plm_part p on p.id = r.part_id left join plm_eco e on e.id = r.eco_id left join app_user u on u.id = r.raised_by
      where r.company_id = $1 and ($2::text is null or r.status = $2) order by r.status = 'new' desc, r.created_at desc`, [c, st])).rows; }));
  /** Anyone signed in to the company can raise a change request (shop floor, quality, sales, purchase). */
  app.post('/api/plm/ecrs', h(async (req) => { const c = companyOf(req); const b: any = req.body || {};
    const title = str(b.title, 150); if (!title) throw new Bad('Say in a line what should change');
    if (b.part_id && !(await db.query(`select 1 from plm_part where id = $1 and company_id = $2`, [b.part_id, c])).rowCount) throw new Bad('Choose the part');
    const r = await numbered(db, c, 'plm_ecr', 'ECR-', n => db.query(`insert into plm_ecr (company_id, number, title, problem, kind, priority, part_id, source_ref, raised_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id, number`,
      [c, n, title, str(b.problem, 2000) || null, ECR_KINDS.includes(b.kind) ? b.kind : 'improvement', PRIORITIES.includes(b.priority) ? b.priority : 'normal', b.part_id || null, str(b.source_ref, 60) || null, req.user.id]));
    await audit(db, req, 'plm_ecr', r.rows[0].id, 'insert', null, { number: r.rows[0].number, title }); return r.rows[0]; }));
  app.post('/api/plm/ecrs/:id/decide', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {};
    const r = (await db.query(`select id, number, status from plm_ecr where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] as any[] }))).rows[0]; if (!r) throw new Bad('No such change request', 404);
    const to = b.decision === 'reject' ? 'rejected' : b.decision === 'accept' ? 'accepted' : b.decision === 'reopen' ? 'new' : null; if (!to) throw new Bad('Accept, reject or reopen');
    if (r.status === 'converted') throw new Bad(`${r.number} is already a change order`, 409);
    const note = str(b.note, 500); if (to === 'rejected' && !note) throw new Bad('Say why it is rejected');
    await db.query(`update plm_ecr set status = $2, decision = $3 where id = $1`, [r.id, to, note || null]);
    await audit(db, req, 'plm_ecr', r.id, 'update', { status: r.status }, { status: to, note }); return { ok: true }; }));

  // ---------- PLM-05 change orders ----------
  const ecoRow = async (c: string, id: unknown, d: Db = db) => { const e = id ? (await d.query(`select e.*, to_char(e.effective_on,'YYYY-MM-DD') effective_on, to_char(e.due_on,'YYYY-MM-DD') due_on, to_char(e.applied_on,'YYYY-MM-DD') applied_on,
      e.annual_qty::float annual_qty from plm_eco e where e.id = $1 and e.company_id = $2`, [id, c]).catch(() => ({ rows: [] as any[] }))).rows[0] : null;
    if (!e) throw new Bad('No such change order', 404); return e; };
  /** Decisions taken at the present stage since the change order last came to it. */
  const decisions = async (e: any, d: Db = db) => (await d.query(`select user_id::text, action from plm_eco_event where eco_id = $1 and stage_id = $2 and at >= coalesce((select max(at) from plm_eco_event where eco_id = $1 and action in ('move','create','reject')), '-infinity') and action in ('approve','reject') order by at`, [e.id, e.stage_id])).rows;
  const stageOf = async (e: any, d: Db = db) => e.stage_id ? (await d.query(`select id, seq, name, rule, approvers::text[] approvers from plm_stage where id = $1`, [e.stage_id])).rows[0] : null;
  const event = (d: Db, e: string, stage: string | null, user: string, action: string, comment?: string | null) => d.query(`insert into plm_eco_event (eco_id, stage_id, user_id, action, comment, at) values ($1,$2,$3,$4,$5, clock_timestamp())`, [e, stage, user, action, comment ?? null]);
  /** To the next stage; past the last one the change order is approved. */
  const advance = async (d: Db, c: string, e: any, user: string) => {
    const s = await stageOf(e, d); const next = (await d.query(`select id, name from plm_stage where company_id = $1 and eco_kind = $2 and seq > $3 order by seq limit 1`, [c, e.kind, s?.seq ?? 0])).rows[0];
    if (next) { await d.query(`update plm_eco set stage_id = $2, status = 'in_review' where id = $1`, [e.id, next.id]); await event(d, e.id, next.id, user, 'move', `To ${next.name}`); return next.name; }
    await d.query(`update plm_eco set status = 'approved' where id = $1`, [e.id]); return 'Approved';
  };

  const ecoList = async (c: string, user: string, q: any) => {
    const rows = (await db.query(`select e.id, e.number, e.title, e.kind, e.priority, e.status, e.part_id, p.number part_number, p.name part_name, d.number doc_number, s.name stage, s.seq, s.rule, s.approvers::text[] approvers, e.stage_id,
        to_char(e.due_on,'YYYY-MM-DD') due_on, to_char(e.effective_on,'YYYY-MM-DD') effective_on, to_char(e.applied_on,'YYYY-MM-DD') applied_on, o.name owner, e.old_rev, e.new_rev, r.number ecr,
        to_char(e.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') created_on
      from plm_eco e left join plm_part p on p.id = e.part_id left join plm_doc d on d.id = e.doc_id left join plm_stage s on s.id = e.stage_id left join app_user o on o.id = e.owner_id left join plm_ecr r on r.id = e.ecr_id
      where e.company_id = $1 and ($2::text is null or e.status = $2) and ($3::uuid is null or e.part_id = $3) order by e.status in ('applied','cancelled'), e.created_at desc limit 500`, [c, q?.status || null, q?.part_id || null])).rows;
    const today = todayIst();
    for (const r of rows) { r.overdue = !!r.due_on && r.due_on < today && !['applied', 'cancelled'].includes(r.status);
      r.waiting_me = false;
      if (r.status === 'in_review' && r.rule !== 'none') { const st = stagePassed(r.rule, r.approvers, await decisions({ id: r.id, stage_id: r.stage_id }));
        const mine = (await decisions({ id: r.id, stage_id: r.stage_id })).some((d: any) => d.user_id === user);
        r.waiting_me = !st.passed && !mine && (r.approvers.length ? r.approvers.includes(user) : false); r.waiting = st.waiting.length; } }
    return q?.mine === '1' ? rows.filter((r: any) => r.waiting_me) : rows;
  };
  app.get('/api/plm/ecos', h(async (req) => ecoList(companyOf(req), req.user.id, req.query || {})));

  app.get('/api/plm/ecos/:id', h(async (req) => { const c = companyOf(req); const e = await ecoRow(c, req.params.id);
    const p = e.part_id ? (await db.query(`select id, number, name, lifecycle, revision, item_id from plm_part where id = $1`, [e.part_id])).rows[0] : null;
    const d = e.doc_id ? (await db.query(`select id, number, title, rev, status, kind, checked_out_by, (select count(*)::int from plm_doc_file f where f.doc_id = plm_doc.id and f.rev = plm_doc.rev) files from plm_doc where id = $1`, [e.doc_id])).rows[0] : null;
    const all = await stages(c, e.kind); const cur = all.find((s: any) => s.id === e.stage_id); const dec = cur ? await decisions(e) : [];
    const st = cur ? stagePassed(cur.rule, cur.approvers, dec) : { passed: false, waiting: [] };
    const us = new Map((await users(db, c)).map((u: any) => [u.id, u.name]));
    const ev = (await db.query(`select v.action, v.comment, u.name by_user, s.name stage, to_char(v.at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at from plm_eco_event v left join app_user u on u.id = v.user_id left join plm_stage s on s.id = v.stage_id where v.eco_id = $1 order by v.at`, [e.id])).rows;
    const oldB = e.old_bom_id ? await loadBom(db, c, e.old_bom_id) : null, newB = e.new_bom_id ? await loadBom(db, c, e.new_bom_id) : null;
    const myDone = dec.some((x: any) => x.user_id === req.user.id);
    return { ...e, part: p, doc: d, ecr: e.ecr_id ? (await db.query(`select id, number, title from plm_ecr where id = $1`, [e.ecr_id])).rows[0] : null,
      owner: us.get(e.owner_id) ?? null, created_by_name: us.get(e.created_by) ?? null, applied_by_name: us.get(e.applied_by) ?? null,
      stages: all.map((s: any) => ({ ...s, approver_names: s.approvers.map((a: string) => us.get(a) ?? 'Removed user'), state: !cur ? 'todo' : e.status === 'approved' || e.status === 'applied' || s.seq < cur.seq ? 'done' : s.id === cur.id ? 'now' : 'todo' })),
      stage: cur ? { ...cur, passed: st.passed, waiting: st.waiting.map((a: string) => us.get(a) ?? a) } : null,
      can: { edit: canEdit(req) && ['draft', 'in_review'].includes(e.status), approve: e.status === 'in_review' && !!cur && cur.rule !== 'none' && !myDone && mayApprove(cur.approvers, req.user.id, canEdit(req)),
        move: canEdit(req) && ['draft', 'in_review'].includes(e.status) && !!cur && (cur.rule === 'none' || st.passed), apply: canEdit(req) && e.status === 'approved' },
      events: ev, old_bom: oldB, new_bom: newB, diff: newB ? diffBom(oldB?.lines ?? [], newB.lines) : [] }; }));

  const fields = async (c: string, b: any, e?: any) => {
    const title = str(b.title ?? e?.title, 150); if (!title) throw new Bad('Give the change order a title');
    const eff = b.effective_on ? b.effective_on : null; if (eff && !isDate(eff)) throw new Bad('Effective date looks wrong');
    const due = b.due_on ? b.due_on : null; if (due && !isDate(due)) throw new Bad('Due date looks wrong');
    const aq = b.annual_qty === '' || b.annual_qty == null ? null : Number(b.annual_qty); if (aq != null && !(aq >= 0)) throw new Bad('Yearly quantity cannot be below nil');
    const owner = b.owner_id || null; if (owner && !(await db.query(`select 1 from user_company where user_id = $1 and company_id = $2`, [owner, c])).rowCount) throw new Bad('The owner must be a user of this company');
    return { title, reason: str(b.reason, 2000) || null, priority: PRIORITIES.includes(b.priority) ? b.priority : 'normal', eff, due, aq, owner,
      disposition: DISPOSITIONS.includes(b.disposition) ? b.disposition : 'use_up', move: !!b.move_orders, cost: b.update_cost !== false };
  };

  const createEco = async (req: any, c: string, b: any, ecr?: { id: string } | null) => {
    edit(req); const kind = b.kind as EcoKind; if (!ECO_KINDS.includes(kind)) throw new Bad('Choose what the change is: BOM, document, lifecycle or obsolete');
    const f = await fields(c, b); let p: any = null, doc: any = null, toState: string | null = null;
    if (kind !== 'document') { p = await part(db, c, b.part_id); if (p.lifecycle === 'obsolete' && kind !== 'lifecycle') throw new Bad(`${p.number} is obsolete`, 409); }
    if (kind === 'bom' && p.make_buy === 'buy') throw new Bad(`${p.number} is a bought-out part with no BOM`);
    if (kind === 'lifecycle') { toState = b.to_state; const why = lifecycleMove(p.lifecycle, toState as any, true); if (why) throw new Bad(why); }
    if (kind === 'obsolete') toState = 'obsolete';
    if (kind === 'document') { doc = (await db.query(`select d.id, d.number, d.rev, d.status, d.eco_id, d.part_id from plm_doc d where d.id = $1 and d.company_id = $2`, [b.doc_id, c]).catch(() => ({ rows: [] as any[] }))).rows[0];
      if (!doc) throw new Bad('Choose the document'); if (doc.status === 'obsolete') throw new Bad(`${doc.number} is obsolete`, 409); if (doc.eco_id) throw new Bad(`${doc.number} already has an open change order`, 409);
      if (b.retire) toState = 'obsolete'; }
    const busy = (await db.query(`select number from plm_eco where company_id = $1 and status in ('draft','in_review','approved') and ((kind <> 'document' and part_id = $2) or (kind = 'document' and doc_id = $3)) limit 1`, [c, p?.id ?? null, doc?.id ?? null])).rows[0];
    if (busy && kind !== 'document' && kind !== 'lifecycle') throw new Bad(`${busy.number} is already open on ${p.number}: finish or cancel it first`, 409);
    const first = (await stages(c, kind))[0];
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const r = (await numbered(cl, c, 'plm_eco', 'ECO-', n => cl.query(`insert into plm_eco (company_id, number, title, kind, reason, priority, part_id, doc_id, ecr_id, to_state, stage_id, effective_on, disposition, move_orders, update_cost, annual_qty, owner_id, due_on, created_by)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) returning id, number`,
        [c, n, f.title, kind, f.reason, f.priority, p?.id ?? doc?.part_id ?? null, doc?.id ?? null, ecr?.id ?? null, toState, first.id, f.eff, f.disposition, f.move, f.cost, f.aq, f.owner ?? req.user.id, f.due, req.user.id]))).rows[0];
      if (kind === 'bom') {
        const old = (await cl.query(`select id, rev from plm_bom where part_id = $1 and status = 'released'`, [p.id])).rows[0];
        const draft = (await cl.query(`select id, rev, eco_id from plm_bom where part_id = $1 and status in ('draft','review')`, [p.id])).rows[0];
        let nb: string, rev: string;
        if (draft) { if (draft.eco_id) throw new Bad(`Rev ${draft.rev} belongs to another change order`, 409); nb = draft.id; rev = draft.rev; await cl.query(`update plm_bom set eco_id = $2, status = 'review' where id = $1`, [nb, r.id]); }
        else { const last = (await cl.query(`select rev from plm_bom where part_id = $1 order by created_at desc limit 1`, [p.id])).rows[0]; rev = last ? nextRev(last.rev) : p.revision;
          nb = (await cl.query(`insert into plm_bom (company_id, part_id, rev, status, output_qty, eco_id, note, created_by) select $1, $2, $3, 'review', coalesce((select output_qty from plm_bom where id = $4), 1), $5, $6, $7 returning id`,
            [c, p.id, rev, old?.id ?? null, r.id, `Proposed by ${r.number}`, req.user.id])).rows[0].id;
          if (old) await cl.query(`insert into plm_bom_line (bom_id, line_no, part_id, qty, wastage_pct, ref_des, note) select $2, line_no, part_id, qty, wastage_pct, ref_des, note from plm_bom_line where bom_id = $1`, [old.id, nb]); }
        await cl.query(`update plm_eco set old_bom_id = $2, new_bom_id = $3, old_rev = $4, new_rev = $5 where id = $1`, [r.id, old?.id ?? null, nb, old?.rev ?? null, rev]);
      } else if (kind === 'document') {
        const rev = doc.status === 'released' && !b.retire ? nextRev(doc.rev) : doc.rev;
        await cl.query(`update plm_doc set eco_id = $2, rev = $3, status = case when $4 then status else 'draft' end where id = $1`, [doc.id, r.id, rev, !!b.retire]);
        await cl.query(`update plm_eco set old_rev = $2, new_rev = $3 where id = $1`, [r.id, doc.rev, rev]);
      } else await cl.query(`update plm_eco set old_rev = $2, new_rev = $2 where id = $1`, [r.id, p.revision]);
      if (ecr) await cl.query(`update plm_ecr set status = 'converted', eco_id = $2 where id = $1`, [ecr.id, r.id]);
      await event(cl, r.id, first.id, req.user.id, 'create', f.reason);
      await audit(cl, req, 'plm_eco', r.id, 'insert', null, { number: r.number, kind, part: p?.number ?? null, doc: doc?.number ?? null });
      await cl.query('commit'); return r;
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
  };
  app.post('/api/plm/ecos', h(async (req) => createEco(req, companyOf(req), req.body || {})));
  app.post('/api/plm/ecrs/:id/convert', h(async (req) => { const c = companyOf(req);
    const r = (await db.query(`select id, number, status, part_id, title, problem, priority from plm_ecr where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] as any[] }))).rows[0]; if (!r) throw new Bad('No such change request', 404);
    if (r.status === 'converted' || r.status === 'rejected') throw new Bad(`${r.number} is ${r.status}`, 409);
    const b = req.body || {}; return createEco(req, c, { title: r.title, reason: r.problem, priority: r.priority, part_id: r.part_id, ...b }, r); }));

  app.put('/api/plm/ecos/:id', h(async (req) => { edit(req); const c = companyOf(req); const e = await ecoRow(c, req.params.id); const b: any = req.body || {};
    if (!['draft', 'in_review'].includes(e.status)) throw new Bad(`${e.number} is ${e.status}`, 409);
    const f = await fields(c, b, e);
    if (e.kind === 'lifecycle' && b.to_state && b.to_state !== e.to_state) { const p = await part(db, c, e.part_id); const why = lifecycleMove(p.lifecycle, b.to_state, true); if (why) throw new Bad(why); }
    await db.query(`update plm_eco set title = $2, reason = $3, priority = $4, effective_on = $5, due_on = $6, annual_qty = $7, owner_id = coalesce($8, owner_id), disposition = $9, move_orders = $10, update_cost = $11,
      to_state = case when kind = 'lifecycle' and $12::text is not null then $12 else to_state end where id = $1`, [e.id, f.title, f.reason, f.priority, f.eff, f.due, f.aq, f.owner, f.disposition, f.move, f.cost, LIFECYCLES.includes(b.to_state) ? b.to_state : null]);
    await audit(db, req, 'plm_eco', e.id, 'update', { title: e.title }, { title: f.title }); return { ok: true }; }));

  const inTx = async <T>(fn: (cl: pg.PoolClient) => Promise<T>) => { const cl = await db.connect();
    try { await cl.query('begin'); const r = await fn(cl); await cl.query('commit'); return r; } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); } };

  /** Move on from a stage that needs no approval (or whose approvals are in). From Draft this sends the change order for review. */
  app.post('/api/plm/ecos/:id/move', h(async (req) => { edit(req); const c = companyOf(req); return inTx(async cl => {
    const e = await ecoRow(c, req.params.id, cl); await cl.query('select 1 from plm_eco where id = $1 for update', [e.id]);
    if (!['draft', 'in_review'].includes(e.status)) throw new Bad(`${e.number} is ${e.status}`, 409);
    const s = await stageOf(e, cl); if (!s) throw new Bad('Set up the stages first', 409);
    if (s.rule !== 'none' && !stagePassed(s.rule, s.approvers, await decisions(e, cl)).passed) throw new Bad(`${s.name} still needs approval`, 409);
    if (e.kind === 'bom' && e.new_bom_id) { const nb = await loadBom(cl, c, e.new_bom_id); if (!nb.lines.length) throw new Bad(`Rev ${nb.rev} has no parts`); }
    if (e.kind === 'document' && e.to_state !== 'obsolete') { const n = (await cl.query(`select count(*)::int n from plm_doc_file f join plm_doc d on d.id = f.doc_id where d.id = $1 and f.rev = d.rev`, [e.doc_id])).rows[0].n; if (!n) throw new Bad(`Upload the file of rev ${e.new_rev} first`); }
    const to = await advance(cl, c, e, req.user.id); await audit(cl, req, 'plm_eco', e.id, 'update', { stage: s.name }, { stage: to }); return { stage: to }; }); }));

  for (const act of ['approve', 'reject'] as const) app.post(`/api/plm/ecos/:id/${act}`, h(async (req) => { const c = companyOf(req); return inTx(async cl => {
    const e = await ecoRow(c, req.params.id, cl); await cl.query('select 1 from plm_eco where id = $1 for update', [e.id]);
    if (e.status !== 'in_review') throw new Bad(`${e.number} is not waiting for approval`, 409);
    const s = await stageOf(e, cl); if (!s || s.rule === 'none') throw new Bad(`${s?.name ?? 'This stage'} needs no approval`, 409);
    if (!mayApprove(s.approvers, req.user.id, canEdit(req))) throw new Bad(`You are not an approver at ${s.name}`, 403);
    if ((await decisions(e, cl)).some((d: any) => d.user_id === req.user.id)) throw new Bad(`You have already decided at ${s.name}`, 409);
    const comment = str(req.body?.comment, 1000); if (act === 'reject' && !comment) throw new Bad('Say what must change');
    await event(cl, e.id, s.id, req.user.id, act, comment || null);
    let to = s.name;
    if (act === 'reject') { const first = (await stages(c, e.kind))[0]; await cl.query(`update plm_eco set status = 'draft', stage_id = $2 where id = $1`, [e.id, first.id]); to = first.name; }
    else if (stagePassed(s.rule, s.approvers, await decisions(e, cl)).passed) to = await advance(cl, c, e, req.user.id);
    await audit(cl, req, 'plm_eco', e.id, act === 'approve' ? 'approve' : 'update', { stage: s.name }, { stage: to, decision: act, comment }); return { stage: to }; }); }));

  app.post('/api/plm/ecos/:id/comment', h(async (req) => { const c = companyOf(req); const e = await ecoRow(c, req.params.id); const t = str(req.body?.comment, 1000); if (!t) throw new Bad('Write the comment');
    await event(db, e.id, e.stage_id, req.user.id, 'comment', t); return { ok: true }; }));

  app.post('/api/plm/ecos/:id/cancel', h(async (req) => { edit(req); const c = companyOf(req); return inTx(async cl => {
    const e = await ecoRow(c, req.params.id, cl); if (['applied', 'cancelled'].includes(e.status)) throw new Bad(`${e.number} is already ${e.status}`, 409);
    const why = str(req.body?.reason, 500); if (!why) throw new Bad('Give a reason');
    if (e.new_bom_id) await cl.query(`delete from plm_bom where id = $1 and status in ('draft','review')`, [e.new_bom_id]);
    if (e.doc_id) await cl.query(`update plm_doc set eco_id = null, rev = $2, status = case when $3::text is distinct from $2 then 'released' else status end, checked_out_by = null where id = $1 and eco_id = $4`, [e.doc_id, e.old_rev, e.new_rev, e.id]);
    if (e.ecr_id) await cl.query(`update plm_ecr set status = 'accepted', eco_id = null where id = $1`, [e.ecr_id]);
    await cl.query(`update plm_eco set status = 'cancelled', new_bom_id = null where id = $1`, [e.id]); await event(cl, e.id, e.stage_id, req.user.id, 'cancel', why);
    await audit(cl, req, 'plm_eco', e.id, 'cancel', { status: e.status }, { status: 'cancelled', reason: why }); return { ok: true }; }); }));

  /** Apply an approved change order on or after its effective date. */
  app.post('/api/plm/ecos/:id/apply', h(async (req) => { edit(req); const c = companyOf(req); const on = todayIst();
    const res = await inTx(async cl => {
      const e = await ecoRow(c, req.params.id, cl); await cl.query('select 1 from plm_eco where id = $1 for update', [e.id]);
      if (e.status !== 'approved') throw new Bad(`${e.number} is ${e.status === 'applied' ? 'already applied' : 'not approved yet'}`, 409);
      if (e.effective_on && e.effective_on > on) throw new Bad(`${e.number} takes effect from ${e.effective_on.split('-').reverse().join('-')}`, 409);
      const out: any = { notes: [] as string[] }; const p = e.part_id ? await part(cl, c, e.part_id) : null;
      if (e.kind === 'bom') {
        const before = await costOf(cl, c, p.id); out.cost_old = before.cost;
        const r = await releaseBom(cl, req, c, e.new_bom_id, { eco_id: e.id, moveOrders: e.move_orders }); Object.assign(out, r);
        out.cost_new = (await costOf(cl, c, p.id)).cost;
      } else if (e.kind === 'document') {
        const d = (await cl.query(`select id, number, rev, checked_out_by from plm_doc where id = $1`, [e.doc_id])).rows[0];
        if (d.checked_out_by) throw new Bad(`${d.number} is checked out: check it in first`, 409);
        await cl.query(`update plm_doc set status = $2, eco_id = null where id = $1`, [d.id, e.to_state === 'obsolete' ? 'obsolete' : 'released']); out.doc = `${d.number} rev ${d.rev} ${e.to_state === 'obsolete' ? 'retired' : 'released'}`;
      } else {
        const to = e.to_state as string; const why = lifecycleMove(p.lifecycle, to as any, true); if (why) throw new Bad(why, 409);
        await cl.query(`update plm_part set lifecycle = $2, updated_at = now() where id = $1`, [p.id, to]);
        await cl.query(`insert into plm_part_rev (part_id, rev, lifecycle, eco_id, on_date, note, by_user) values ($1,$2,$3,$4,$5,$6,$7)`, [p.id, p.revision, to, e.id, on, `${e.number}: ${p.lifecycle} to ${to}`, req.user.id]);
        if (to === 'obsolete') {
          await cl.query(`update plm_bom set status = 'superseded' where part_id = $1 and status = 'released'`, [p.id]);
          await cl.query(`delete from plm_bom where part_id = $1 and status in ('draft','review') and eco_id is null`, [p.id]);
          const ds = (await cl.query(`update plm_doc set status = 'obsolete', checked_out_by = null where part_id = $1 and status <> 'obsolete' and eco_id is null returning number`, [p.id])).rows; if (ds.length) out.notes.push(`Documents retired: ${ds.map((x: any) => x.number).join(', ')}`);
          if (p.item_id && await moduleOn(cl, c, 'manufacturing')) { const n = (await cl.query(`update bom set is_active = false, is_default = false where item_id = $1 and company_id = $2 and is_active returning name`, [p.item_id, c])).rows;
            if (n.length) out.notes.push(`Manufacturing BOMs made inactive: ${n.map((x: any) => x.name).join(', ')}`); }
        }
        out.lifecycle = to;
      }
      await cl.query(`update plm_eco set status = 'applied', applied_on = $2, applied_by = $3 where id = $1`, [e.id, on, req.user.id]);
      await event(cl, e.id, e.stage_id, req.user.id, 'apply', null);
      await audit(cl, req, 'plm_eco', e.id, 'post', { status: 'approved' }, { status: 'applied', ...out });
      return { e, p, out };
    });
    const { e, p, out } = res;
    // Standard cost (Costing module): a new standard from today with the released revision's materials at their rolled-up cost.
    if (e.kind === 'bom' && e.update_cost && p?.item_id) {
      if (!(await moduleOn(db, c, 'costing'))) out.notes.push('Costing is not switched on: standard cost not changed');
      else {
        const b = await loadBom(db, c, e.new_bom_id); const missing = b.lines.filter((l: any) => !l.item_id);
        if (missing.length) out.notes.push('Standard cost not changed: some parts have no stock item');
        else { const lines = []; for (const l of b.lines) lines.push({ item_id: l.item_id, qty: r4(l.qty * (1 + l.wastage_pct / 100) / b.output_qty), rate: (await costOf(db, c, l.part_id)).cost });
          const prev = (await db.query(`select labour::float labour, overhead::float overhead from std_cost where item_id = $1 and company_id = $2 order by from_date desc limit 1`, [p.item_id, c])).rows[0];
          const r = await app.inject({ method: 'POST', url: '/api/costing/standards', payload: { item_id: p.item_id, from_date: todayIst(), lines, labour: prev?.labour ?? 0, overhead: prev?.overhead ?? 0, note: `${e.number} rev ${b.rev}` },
            headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
          const body = r.body ? JSON.parse(r.body) : {}; if (r.statusCode === 200) out.std_cost = body.total; else out.notes.push(`Standard cost not changed: ${body.error || r.statusCode}`); }
      }
    }
    await db.query(`update plm_eco set result = $2 where id = $1`, [e.id, JSON.stringify(out)]);
    return out; }));

  // ---------- PLM-06 impact ----------
  app.get('/api/plm/ecos/:id/impact', h(async (req) => { const c = companyOf(req); const e = await ecoRow(c, req.params.id); return impact(c, e); }));
  const impact = async (c: string, e: any) => {
    const p = e.part_id ? (await db.query(`select id, number, name, item_id, lifecycle, revision from plm_part where id = $1`, [e.part_id])).rows[0] : null;
    const mfg = await moduleOn(db, c, 'manufacturing'), pur = await moduleOn(db, c, 'purchase');
    const out: any = { kind: e.kind, part: p, warnings: [] as string[], diff: [], cost: null, orders: [], removed: [], parents: [], docs: [], modules: { manufacturing: mfg, purchase: pur } };
    if (p) { out.parents = await whereUsed(c, p.id);
      out.docs = (await db.query(`select id, number, title, rev, status from plm_doc where part_id = $1 and status <> 'obsolete' order by number`, [p.id])).rows; }
    const stock = await stockValuation(db, c, todayIst()).catch(() => []); const sm = new Map(stock.map(s => [s.item_id, s]));
    const openPos = async (item: string) => pur ? (await db.query(`select d.number, to_char(d.date,'YYYY-MM-DD') date, l2.name party, sum(l.qty)::float qty from trade_doc d join trade_doc_line l on l.doc_id = d.id join ledger l2 on l2.id = d.party_ledger_id
      where d.company_id = $1 and d.kind = 'purchase_order' and d.status = 'open' and l.item_id = $2 group by d.id, d.number, d.date, l2.name order by d.date`, [c, item]).catch(() => ({ rows: [] }))).rows : [];
    const elsewhere = async (pid: string) => (await db.query(`select distinct p.number from plm_bom_line l join plm_bom b on b.id = l.bom_id join plm_part p on p.id = b.part_id where l.part_id = $1 and b.status = 'released' and b.part_id <> $2`, [pid, e.part_id])).rows.map((r: any) => r.number);
    if (e.kind === 'bom' && e.new_bom_id) {
      const nb = await loadBom(db, c, e.new_bom_id), ob = e.old_bom_id ? await loadBom(db, c, e.old_bom_id) : null;
      out.diff = diffBom(ob?.lines ?? [], nb.lines);
      const oldC = await costOf(db, c, p.id), newC = await costOf(db, c, p.id, { part_id: p.id, output_qty: nb.output_qty, lines: nb.lines });
      let yearly = e.annual_qty, basis = 'given';
      if (yearly == null && p.item_id && mfg) { yearly = (await db.query(`select coalesce(sum(qty),0)::float q from production_order where company_id = $1 and item_id = $2 and status <> 'cancelled' and date > current_date - 365`, [c, p.item_id])).rows[0].q; basis = 'production orders of the last 12 months'; }
      const per = r4(newC.cost - (ob ? oldC.cost : 0));
      out.cost = { old: ob ? oldC.cost : null, new: newC.cost, per_unit: ob ? per : null, pct: ob && oldC.cost ? r2(per / oldC.cost * 100) : null, yearly_qty: yearly ?? null, yearly_basis: yearly == null ? null : basis,
        yearly: ob && yearly ? r2(per * yearly) : null, missing: newC.missing?.length ?? 0 };
      if (newC.missing?.length) out.warnings.push(`${newC.missing.length} part${newC.missing.length > 1 ? 's have' : ' has'} no cost (no stock rate or unit cost): the cost shown is short`);
      const obs = nb.lines.filter((l: any) => l.lifecycle === 'obsolete'); if (obs.length) out.warnings.push(`Obsolete parts in the new revision: ${obs.map((l: any) => l.number).join(', ')}`);
      const early = nb.lines.filter((l: any) => l.lifecycle === 'concept' || l.lifecycle === 'design'); if (early.length && p.lifecycle === 'released') out.warnings.push(`Not yet released parts in the new revision: ${early.map((l: any) => l.number).join(', ')}`);
      for (const d of out.diff.filter((x: any) => x.change === 'removed' || (x.change === 'qty' && x.new_qty < x.old_qty))) {
        const pp = (await db.query(`select item_id, uom from plm_part where id = $1`, [d.part_id])).rows[0]; const s = pp.item_id ? sm.get(pp.item_id) : null;
        out.removed.push({ ...d, uom: pp.uom, stock_qty: s?.qty ?? null, stock_value: s ? r2(s.value) : null, purchase_orders: pp.item_id ? await openPos(pp.item_id) : [], used_elsewhere: await elsewhere(d.part_id) });
      }
      const atRisk = out.removed.filter((r: any) => r.change === 'removed' && !r.used_elsewhere.length).reduce((a: number, r: any) => a + (r.stock_value || 0), 0);
      out.stock_at_risk = r2(atRisk);
      if (atRisk > 0) out.warnings.push(`Stock of removed parts used nowhere else: ₹${Math.round(atRisk).toLocaleString('en-IN')} (${e.disposition.replace('_', ' ')})`);
    }
    if (e.kind === 'obsolete' || (e.kind === 'lifecycle' && e.to_state === 'obsolete')) {
      const s = p.item_id ? sm.get(p.item_id) : null; out.removed.push({ part_id: p.id, number: p.number, name: p.name, change: 'removed', stock_qty: s?.qty ?? null, stock_value: s ? r2(s.value) : null, purchase_orders: p.item_id ? await openPos(p.item_id) : [], used_elsewhere: [] });
      const live = out.parents.filter((x: any) => x.lvl === 1 && x.status === 'released'); if (live.length) out.warnings.push(`Still used in released BOMs of ${live.map((x: any) => x.number).join(', ')}: change those first or they will hold an obsolete part`);
    }
    if (p?.item_id && mfg && e.kind !== 'document') out.orders = (await db.query(`select o.number, to_char(o.date,'YYYY-MM-DD') date, o.qty::float qty, b.name bom,
        exists (select 1 from stock_doc d where d.production_order_id = o.id and d.status = 'posted') started from production_order o join bom b on b.id = o.bom_id where o.company_id = $1 and o.item_id = $2 and o.status = 'open' order by o.date`, [c, p.item_id])).rows;
    if (out.orders.length && e.kind === 'bom') out.warnings.push(`${out.orders.length} open production order${out.orders.length > 1 ? 's' : ''} use the present BOM${e.move_orders ? ' (those not started will move to the new one)' : ''}`);
    if (e.kind === 'bom' && out.docs.length) out.warnings.push(`Check whether ${out.docs.map((d: any) => d.number).join(', ')} need a new revision too`);
    if (!mfg) out.warnings.push('Manufacturing is not switched on: production orders are not checked');
    return out;
  };
  return { ecoList };
}
