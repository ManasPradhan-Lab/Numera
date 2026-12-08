// PLM-02 BOM revisions: a part's engineering BOM kept as revisions (draft, in review, released, superseded). A draft is edited freely;
// the first release of a pre-release part is direct, later ones go through a change order. Compare two revisions; indented (multi-level) view.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str } from '../routes/common.ts';
import { edit, part, loadBom, costOf, childMap, partRates, releasedBoms } from './common.ts';
import { diffBom, directRelease, makesLoop, nextRev, r4 } from './core.ts';
import { releaseBom } from './release.ts';

export function registerPlmBoms(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/plm/boms', h(async (req) => { const c = companyOf(req); const pid = req.query?.part_id || null; const st = req.query?.status || null;
    return (await db.query(`select b.id, b.part_id, p.number part_number, p.name part_name, p.lifecycle, b.rev, b.status, b.output_qty::float output_qty, e.number eco, to_char(b.released_on,'YYYY-MM-DD') released_on,
        (select count(*)::int from plm_bom_line l where l.bom_id = b.id) lines, m.name mfg_bom, to_char(b.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') created_on
      from plm_bom b join plm_part p on p.id = b.part_id left join plm_eco e on e.id = b.eco_id left join bom m on m.id = b.mfg_bom_id
      where b.company_id = $1 and ($2::uuid is null or b.part_id = $2) and ($3::text is null or b.status = $3) order by p.number, b.created_at desc`, [c, pid, st])).rows; }));

  app.get('/api/plm/boms/compare', h(async (req) => { const c = companyOf(req); const a = await loadBom(db, c, req.query?.a), b = await loadBom(db, c, req.query?.b);
    const [ca, cb] = await Promise.all([costOf(db, c, a.part_id, { part_id: a.part_id, output_qty: a.output_qty, lines: a.lines }), costOf(db, c, b.part_id, { part_id: b.part_id, output_qty: b.output_qty, lines: b.lines })]);
    return { a: { id: a.id, part: a.part_number, rev: a.rev, status: a.status, cost: ca.cost }, b: { id: b.id, part: b.part_number, rev: b.rev, status: b.status, cost: cb.cost }, lines: diffBom(a.lines, b.lines), cost_change: r4(cb.cost - ca.cost) }; }));

  app.get('/api/plm/boms/:id', h(async (req) => { const c = companyOf(req); const b = await loadBom(db, c, req.params.id);
    const rates = await partRates(db, c); const boms = await releasedBoms(db, c, { part_id: b.part_id, output_qty: b.output_qty, lines: b.lines });
    for (const l of b.lines) { const x = await costOf(db, c, l.part_id, undefined, { boms, rates }); l.unit_cost = x.cost || null; l.cost = l.unit_cost != null ? r4(l.unit_cost * l.qty * (1 + l.wastage_pct / 100) / b.output_qty) : null; }
    const all = await costOf(db, c, b.part_id, { part_id: b.part_id, output_qty: b.output_qty, lines: b.lines });
    b.cost = all.cost; b.cost_missing = all.missing?.length ?? 0;
    b.others = (await db.query(`select id, rev, status from plm_bom where part_id = $1 and id <> $2 order by created_at desc`, [b.part_id, b.id])).rows;
    return b; }));

  /** Indented BOM: every level under a revision, using released revisions of the sub-assemblies. */
  app.get('/api/plm/boms/:id/tree', h(async (req) => { const c = companyOf(req); const b = await loadBom(db, c, req.params.id);
    const boms = await releasedBoms(db, c, { part_id: b.part_id, output_qty: b.output_qty, lines: b.lines });
    const parts = new Map((await db.query(`select id, number, name, lifecycle, revision, uom from plm_part where company_id = $1`, [c])).rows.map((p: any) => [p.id, p]));
    const out: any[] = []; const walk = (pid: string, mult: number, lvl: number, path: string[]) => { const s = boms.get(pid); if (!s || lvl > 12) return;
      for (const l of s.lines) { const p = parts.get(l.part_id); const q = r4(mult * l.qty / (s.output_qty || 1)); out.push({ level: lvl, part_id: l.part_id, number: p?.number, name: p?.name, lifecycle: p?.lifecycle, revision: p?.revision, uom: p?.uom, qty: q, loop: path.includes(l.part_id) });
        if (!path.includes(l.part_id)) walk(l.part_id, q, lvl + 1, [...path, l.part_id]); } };
    walk(b.part_id, b.output_qty, 1, [b.part_id]); return { bom: { id: b.id, part: b.part_number, rev: b.rev }, rows: out }; }));

  const cleanLines = async (c: string, parent: string, raw: any[]) => {
    const kids = await childMap(db, c); const out: any[] = [];
    for (const [i, l] of (Array.isArray(raw) ? raw : []).filter((l: any) => l && l.part_id).entries()) {
      const p = (await db.query(`select id, number, lifecycle from plm_part where id = $1 and company_id = $2`, [l.part_id, c]).catch(() => ({ rows: [] as any[] }))).rows[0];
      if (!p) throw new Bad(`Line ${i + 1}: choose a part`);
      if (p.lifecycle === 'obsolete') throw new Bad(`Line ${i + 1}: ${p.number} is obsolete`);
      if (p.id === parent || makesLoop(parent, p.id, kids)) throw new Bad(`Line ${i + 1}: ${p.number} contains this part, so it cannot go under it`);
      const qty = Number(l.qty); if (!(qty > 0)) throw new Bad(`Line ${i + 1}: enter the quantity of ${p.number}`);
      const w = Number(l.wastage_pct || 0); if (!(w >= 0 && w < 100)) throw new Bad(`Line ${i + 1}: wastage must be from 0 to 99%`);
      out.push({ part_id: p.id, qty: r4(qty), w, ref: str(l.ref_des, 200) || null, note: str(l.note, 200) || null });
    }
    return out;
  };
  const writeLines = async (bid: string, ls: any[]) => { await db.query(`delete from plm_bom_line where bom_id = $1`, [bid]);
    let n = 0; for (const l of ls) await db.query(`insert into plm_bom_line (bom_id, line_no, part_id, qty, wastage_pct, ref_des, note) values ($1,$2,$3,$4,$5,$6,$7)`, [bid, ++n, l.part_id, l.qty, l.w, l.ref, l.note]); };
  const outQty = (v: any) => { const q = Number(v ?? 1); if (!(q > 0)) throw new Bad('Enter the quantity this BOM makes'); return q; };

  /** New draft revision of a part, empty or copied from another revision. One revision is in work at a time. */
  app.post('/api/plm/boms', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {}; const p = await part(db, c, b.part_id, 'part this BOM makes');
    if (p.lifecycle === 'obsolete') throw new Bad(`${p.number} is obsolete`, 409);
    if (p.make_buy === 'buy' && !b.force) throw new Bad(`${p.number} is a bought-out part. Mark it "make" to give it a BOM`);
    const open = (await db.query(`select rev from plm_bom where part_id = $1 and status in ('draft','review')`, [p.id])).rows[0]; if (open) throw new Bad(`Rev ${open.rev} of ${p.number} is still in work: finish or delete it first`, 409);
    const has = (await db.query(`select 1 from plm_bom where part_id = $1 and status = 'released'`, [p.id])).rowCount;
    if (p.lifecycle === 'released' && has) throw new Bad(`${p.number} is released: start a change order to make a new BOM revision`, 409);
    const revs = (await db.query(`select rev from plm_bom where part_id = $1 order by created_at desc limit 1`, [p.id])).rows[0];
    const rev = revs ? nextRev(revs.rev) : p.revision;
    let lines: any[];
    if (b.copy_from) { const src = await loadBom(db, c, b.copy_from); lines = src.lines.map((l: any) => ({ part_id: l.part_id, qty: l.qty, w: l.wastage_pct, ref: l.ref_des, note: l.note })); }
    else lines = await cleanLines(c, p.id, b.lines);
    const id = (await db.query(`insert into plm_bom (company_id, part_id, rev, status, output_qty, note, created_by) values ($1,$2,$3,'draft',$4,$5,$6) returning id`, [c, p.id, rev, outQty(b.output_qty), str(b.note, 500) || null, req.user.id])).rows[0].id;
    await writeLines(id, lines);
    await audit(db, req, 'plm_bom', id, 'insert', null, { part: p.number, rev, lines: lines.length }); return { id, rev }; }));

  app.put('/api/plm/boms/:id', h(async (req) => { edit(req); const c = companyOf(req); const old = await loadBom(db, c, req.params.id); const b: any = req.body || {};
    if (!['draft', 'review'].includes(old.status)) throw new Bad(`Rev ${old.rev} is ${old.status}: it cannot be changed. Start a change order for a new revision`, 409);
    if (old.eco_id) { const e = (await db.query(`select number, status from plm_eco where id = $1`, [old.eco_id])).rows[0]; if (e && !['draft', 'in_review'].includes(e.status)) throw new Bad(`${e.number} is ${e.status}: the BOM is frozen`, 409); }
    const lines = await cleanLines(c, old.part_id, b.lines);
    await db.query(`update plm_bom set output_qty = $2, note = $3 where id = $1`, [old.id, outQty(b.output_qty ?? old.output_qty), str(b.note, 500) || null]); await writeLines(old.id, lines);
    await audit(db, req, 'plm_bom', old.id, 'update', { lines: old.lines.length }, { lines: lines.length }); return { ok: true }; }));

  app.delete('/api/plm/boms/:id', h(async (req) => { edit(req); const c = companyOf(req); const b = await loadBom(db, c, req.params.id);
    if (b.status !== 'draft' && b.status !== 'review') throw new Bad('Only a revision still in work can be deleted', 409); if (b.eco_id) throw new Bad(`It belongs to ${b.eco_number}: cancel the change order instead`, 409);
    await db.query(`delete from plm_bom where id = $1`, [b.id]); await audit(db, req, 'plm_bom', b.id, 'delete', { part: b.part_number, rev: b.rev }, null); return { ok: true }; }));

  /** Direct release: the first BOM of a part before it is released (concept, design, prototype), or of any part that has no released BOM yet. */
  app.post('/api/plm/boms/:id/release', h(async (req) => { edit(req); const c = companyOf(req); const b = await loadBom(db, c, req.params.id);
    if (b.status !== 'draft' && b.status !== 'review') throw new Bad(`Rev ${b.rev} is already ${b.status}`, 409); if (b.eco_id) throw new Bad(`Rev ${b.rev} is released by ${b.eco_number}`, 409);
    const has = (await db.query(`select 1 from plm_bom where part_id = $1 and status = 'released'`, [b.part_id])).rowCount;
    const why = directRelease(b.part_lifecycle, !!has); if (why) throw new Bad(why, 409);
    const cl = await db.connect();
    try { await cl.query('begin'); const r = await releaseBom(cl, req, c, b.id, { moveOrders: !!req.body?.move_orders }); await cl.query('commit'); return r; }
    catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); } }));
}
