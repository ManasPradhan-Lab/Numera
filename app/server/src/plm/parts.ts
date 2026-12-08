// PLM-01 parts and products: part numbers, lifecycle, revision, make/buy, approved manufacturers, compliance tags, stock item link.
// PLM-02 where-used. PLM-08 product history (revisions, BOMs, documents, change requests and orders of one part).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str, todayIst } from '../routes/common.ts';
import { edit, part, numbered, users, costOf, partRates, releasedBoms } from './common.ts';
import { LIFECYCLES, lifecycleMove, validRev, type Lifecycle } from './core.ts';

const TAGS = ['RoHS', 'REACH', 'BIS', 'CE', 'UL', 'Food Grade', 'ISI', 'Conflict-free', 'Halogen-free', 'Export Controlled'];
const num = (v: any) => v === '' || v == null ? null : Number(v);

export function registerPlmParts(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/plm/lists', h(async (req) => { const c = companyOf(req);
    const [ps, its, us, sup] = await Promise.all([
      db.query(`select id, number, name, lifecycle, revision, uom, item_id from plm_part where company_id = $1 order by number`, [c]),
      db.query(`select i.id, i.name, i.code, i.uqc, exists (select 1 from plm_part p where p.item_id = i.id) linked from item i where i.company_id = $1 and not i.is_service and i.is_active order by i.name`, [c]).catch(() => ({ rows: [] })),
      users(db, c),
      db.query(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code = 'sc' order by l.name`, [c]).catch(() => ({ rows: [] }))]);
    return { parts: ps.rows, items: its.rows, users: us, suppliers: sup.rows, tags: TAGS, me: req.user.id };
  }));
  app.get('/api/plm/users', h(async (req) => users(db, companyOf(req))));

  app.get('/api/plm/parts', h(async (req) => { const c = companyOf(req); const q = str(req.query?.q, 80).toLowerCase(); const life = LIFECYCLES.includes(req.query?.lifecycle) ? req.query.lifecycle : null;
    const rows = (await db.query(`select p.id, p.number, p.name, p.category, p.uom, p.make_buy, p.lifecycle, p.revision, p.item_id, i.name item, p.tags, u.name owner, p.lead_days, p.unit_cost::float unit_cost,
        (select rev from plm_bom b where b.part_id = p.id and b.status = 'released') bom_rev,
        (select count(*)::int from plm_bom b where b.part_id = p.id and b.status in ('draft','review')) bom_drafts,
        (select count(*)::int from plm_bom_line l join plm_bom b on b.id = l.bom_id where l.part_id = p.id and b.status = 'released') used_in,
        (select count(*)::int from plm_doc d where d.part_id = p.id and d.status <> 'obsolete') docs,
        (select count(*)::int from plm_eco e where e.part_id = p.id and e.status in ('draft','in_review','approved')) open_ecos,
        to_char(p.updated_at at time zone 'Asia/Kolkata','YYYY-MM-DD') updated
      from plm_part p left join item i on i.id = p.item_id left join app_user u on u.id = p.owner_id
      where p.company_id = $1 and ($2::text is null or p.lifecycle = $2) and ($3 = '' or lower(p.number || ' ' || p.name || ' ' || coalesce(p.category,'') || ' ' || coalesce(p.description,'')) like '%' || $3 || '%')
      order by p.number`, [c, life, q])).rows;
    const rates = await partRates(db, c); const boms = await releasedBoms(db, c);
    for (const r of rows) { const x = await costOf(db, c, r.id, undefined, { boms, rates }); r.cost = x.cost || null; r.cost_missing = x.missing?.length ?? 0; }
    return rows;
  }));

  app.get('/api/plm/parts/:id', h(async (req) => { const c = companyOf(req); const p0 = await part(db, c, req.params.id);
    const p = (await db.query(`select p.*, p.unit_cost::float unit_cost, i.name item, u.name owner, to_char(p.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') created_on from plm_part p left join item i on i.id = p.item_id left join app_user u on u.id = p.owner_id where p.id = $1`, [p0.id])).rows[0];
    const [mf, bs, ds, rv, es, rs] = await Promise.all([
      db.query(`select m.line_no, m.maker, m.maker_part, m.supplier_id, l.name supplier, m.status, m.preferred from plm_part_mfr m left join ledger l on l.id = m.supplier_id where m.part_id = $1 order by m.line_no`, [p.id]),
      db.query(`select b.id, b.rev, b.status, to_char(b.released_on,'YYYY-MM-DD') released_on, e.number eco, (select count(*)::int from plm_bom_line l where l.bom_id = b.id) lines, m.name mfg_bom
        from plm_bom b left join plm_eco e on e.id = b.eco_id left join bom m on m.id = b.mfg_bom_id where b.part_id = $1 order by b.created_at desc`, [p.id]),
      db.query(`select d.id, d.number, d.title, d.kind, d.rev, d.status, cu.name checked_out_by from plm_doc d left join app_user cu on cu.id = d.checked_out_by where d.part_id = $1 order by d.number`, [p.id]),
      db.query(`select r.rev, r.lifecycle, to_char(r.on_date,'YYYY-MM-DD') on_date, r.note, e.number eco, u.name by_user from plm_part_rev r left join plm_eco e on e.id = r.eco_id left join app_user u on u.id = r.by_user where r.part_id = $1 order by r.at desc`, [p.id]),
      db.query(`select id, number, title, kind, status, to_char(created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') created_on, to_char(applied_on,'YYYY-MM-DD') applied_on from plm_eco where part_id = $1 order by created_at desc`, [p.id]),
      db.query(`select id, number, title, kind, status, to_char(created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') created_on from plm_ecr where part_id = $1 order by created_at desc`, [p.id])]);
    const cost = await costOf(db, c, p.id);
    return { ...p, makers: mf.rows, boms: bs.rows, docs: ds.rows, revisions: rv.rows, ecos: es.rows, ecrs: rs.rows, where_used: await whereUsed(c, p.id), cost: cost.cost || null, cost_missing: cost.missing?.length ?? 0 };
  }));

  const clean = async (c: string, b: any, old?: any) => {
    const name = str(b.name, 120); if (!name) throw new Bad('Give the part name');
    const number = str(b.number, 40).toUpperCase().replace(/\s+/g, '-');
    if (number && !/^[A-Z0-9][A-Z0-9._/-]*$/.test(number)) throw new Bad('Part numbers use letters, digits, dot, dash and slash');
    let item = b.item_id || null;
    if (item) { const it = (await db.query(`select id, name, is_service from item where id = $1 and company_id = $2`, [item, c])).rows[0]; if (!it) throw new Bad('No such stock item');
      const other = (await db.query(`select number from plm_part where item_id = $1 and company_id = $2 and id is distinct from $3`, [item, c, old?.id ?? null])).rows[0]; if (other) throw new Bad(`${it.name} is already part ${other.number}`); }
    const rev = str(b.revision ?? old?.revision ?? 'A', 3).toUpperCase(); if (!validRev(rev)) throw new Bad('Revision is a letter (A, B, ... skipping I, O, Q, S, X, Z) or a number like 01');
    const lead = num(b.lead_days); if (lead != null && !(Number.isInteger(lead) && lead >= 0 && lead <= 999)) throw new Bad('Lead time is whole days');
    const cost = num(b.unit_cost); if (cost != null && !(cost >= 0)) throw new Bad('Unit cost cannot be below nil');
    const tags = (Array.isArray(b.tags) ? b.tags : []).map((t: any) => str(t, 30)).filter(Boolean).slice(0, 12);
    const owner = b.owner_id || null; if (owner && !(await db.query(`select 1 from user_company where user_id = $1 and company_id = $2`, [owner, c])).rowCount) throw new Bad('The owner must be a user of this company');
    const makers = (Array.isArray(b.makers) ? b.makers : []).filter((m: any) => m && str(m.maker)).map((m: any, i: number) => {
      const st = ['approved', 'trial', 'blocked'].includes(m.status) ? m.status : 'approved'; return { maker: str(m.maker, 80), maker_part: str(m.maker_part, 60) || null, supplier_id: m.supplier_id || null, status: st, preferred: !!m.preferred && st === 'approved', n: i + 1 }; });
    if (makers.filter((m: any) => m.preferred).length > 1) throw new Bad('Only one maker can be preferred');
    for (const m of makers) if (m.supplier_id && !(await db.query(`select 1 from ledger where id = $1 and company_id = $2`, [m.supplier_id, c])).rowCount) throw new Bad('Choose the supplier from this company\'s ledgers');
    return { number, name, description: str(b.description, 1000) || null, category: str(b.category, 60) || null, uom: str(b.uom, 10).toUpperCase() || 'NOS', make_buy: b.make_buy === 'buy' ? 'buy' : 'make',
      item, rev, lead, cost, tags, owner, note: str(b.note, 1000) || null, makers };
  };
  const saveMakers = async (id: string, ms: any[]) => { await db.query(`delete from plm_part_mfr where part_id = $1`, [id]);
    for (const m of ms) await db.query(`insert into plm_part_mfr (part_id, line_no, maker, maker_part, supplier_id, status, preferred) values ($1,$2,$3,$4,$5,$6,$7)`, [id, m.n, m.maker, m.maker_part, m.supplier_id, m.status, m.preferred]); };
  const dup = (e: any) => { if (e.code === '23505') throw new Bad('That part number is already used', 409); throw e; };

  app.post('/api/plm/parts', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {}; const x = await clean(c, b);
    const life: Lifecycle = ['concept', 'design', 'prototype'].includes(b.lifecycle) ? b.lifecycle : 'design';
    const ins = (n: string) => db.query(`insert into plm_part (company_id, number, name, description, category, uom, make_buy, lifecycle, revision, item_id, owner_id, lead_days, unit_cost, tags, note, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning id, number`, [c, n, x.name, x.description, x.category, x.uom, x.make_buy, life, x.rev, x.item, x.owner ?? req.user.id, x.lead, x.cost, x.tags, x.note, req.user.id]);
    const r = x.number ? (await ins(x.number).catch(dup)).rows[0] : (await numbered(db, c, 'plm_part', 'PRT-', ins)).rows[0];
    await saveMakers(r.id, x.makers);
    await db.query(`insert into plm_part_rev (part_id, rev, lifecycle, on_date, note, by_user) values ($1,$2,$3,$4,'Part created',$5)`, [r.id, x.rev, life, todayIst(), req.user.id]);
    await audit(db, req, 'plm_part', r.id, 'insert', null, { number: r.number, name: x.name, lifecycle: life }); return { id: r.id, number: r.number }; }));

  app.put('/api/plm/parts/:id', h(async (req) => { edit(req); const c = companyOf(req); const old = await part(db, c, req.params.id); const b: any = req.body || {};
    const x = await clean(c, { ...b, revision: old.revision }, old);
    if (old.lifecycle === 'obsolete') throw new Bad(`${old.number} is obsolete and cannot be changed`, 409);
    if (old.lifecycle === 'released' && x.number && x.number !== old.number) throw new Bad('A released part keeps its number', 409);
    await db.query(`update plm_part set number = coalesce(nullif($3,''), number), name = $4, description = $5, category = $6, uom = $7, make_buy = $8, item_id = $9, owner_id = $10, lead_days = $11, unit_cost = $12, tags = $13, note = $14, updated_at = now()
      where id = $1 and company_id = $2`, [old.id, c, x.number, x.name, x.description, x.category, x.uom, x.make_buy, x.item, x.owner, x.lead, x.cost, x.tags, x.note]).catch(dup);
    await saveMakers(old.id, x.makers);
    await audit(db, req, 'plm_part', old.id, 'update', { number: old.number, name: old.name }, { number: x.number || old.number, name: x.name }); return { ok: true }; }));

  /** Lifecycle moves before release (concept, design, prototype). Release, changes to a released part and obsolete go through a change order. */
  app.post('/api/plm/parts/:id/lifecycle', h(async (req) => { edit(req); const c = companyOf(req); const p = await part(db, c, req.params.id); const to = req.body?.to;
    const why = lifecycleMove(p.lifecycle, to, false); if (why) throw new Bad(why, 409);
    await db.query(`update plm_part set lifecycle = $2, updated_at = now() where id = $1`, [p.id, to]);
    await db.query(`insert into plm_part_rev (part_id, rev, lifecycle, on_date, note, by_user) values ($1,$2,$3,$4,$5,$6)`, [p.id, p.revision, to, todayIst(), str(req.body?.note, 300) || `Moved to ${to}`, req.user.id]);
    await audit(db, req, 'plm_part', p.id, 'update', { lifecycle: p.lifecycle }, { lifecycle: to }); return { ok: true }; }));

  app.delete('/api/plm/parts/:id', h(async (req) => { edit(req); const c = companyOf(req); const p = await part(db, c, req.params.id);
    if (p.lifecycle === 'released' || p.lifecycle === 'obsolete') throw new Bad('A released part stays for history: make it obsolete with a change order instead', 409);
    const used = (await db.query(`select count(*)::int n from plm_bom_line where part_id = $1`, [p.id])).rows[0].n; if (used) throw new Bad(`${p.number} is used in ${used} BOM line${used > 1 ? 's' : ''}`, 409);
    if ((await db.query(`select 1 from plm_eco where part_id = $1 and status <> 'cancelled'`, [p.id])).rowCount) throw new Bad(`${p.number} has change orders`, 409);
    await db.query(`delete from plm_part where id = $1`, [p.id]); await audit(db, req, 'plm_part', p.id, 'delete', { number: p.number }, null); return { ok: true }; }));

  /** Start from what is already in Numera: every stock item that has a manufacturing BOM, with its inputs, becomes a part; the default BOM becomes released rev A. */
  app.post('/api/plm/parts/from-boms', h(async (req) => { edit(req); const c = companyOf(req);
    const ms = (await db.query(`select b.id, b.item_id, b.output_qty::float output_qty, b.name from bom b where b.company_id = $1 and b.is_active and (b.is_default or not exists (select 1 from bom x where x.item_id = b.item_id and x.is_default and x.is_active))
      and not exists (select 1 from plm_part p join plm_bom pb on pb.part_id = p.id where p.item_id = b.item_id) order by b.name`, [c]).catch(() => ({ rows: [] as any[] }))).rows;
    const done = new Set<string>(); let parts = 0, boms = 0;
    const partFor = async (item: string, make: boolean) => {
      const have = (await db.query(`select id from plm_part where item_id = $1 and company_id = $2`, [item, c])).rows[0]; if (have) return have.id;
      const it = (await db.query(`select id, name, code, uqc from item where id = $1`, [item])).rows[0];
      const num0 = str(it.code, 40).toUpperCase().replace(/\s+/g, '-');
      const ins = (n: string) => db.query(`insert into plm_part (company_id, number, name, uom, make_buy, lifecycle, revision, item_id, owner_id, created_by) values ($1,$2,$3,$4,$5,'released','A',$6,$7,$7) returning id`, [c, n, it.name, it.uqc || 'NOS', make ? 'make' : 'buy', it.id, req.user.id]);
      const r = num0 && /^[A-Z0-9][A-Z0-9._/-]*$/.test(num0) ? await ins(num0).catch(() => numbered(db, c, 'plm_part', 'PRT-', ins)) : await numbered(db, c, 'plm_part', 'PRT-', ins);
      await db.query(`insert into plm_part_rev (part_id, rev, lifecycle, on_date, note, by_user) values ($1,'A','released',$2,'Taken from the item master',$3)`, [r.rows[0].id, todayIst(), req.user.id]);
      parts++; return r.rows[0].id;
    };
    for (const m of ms) { if (done.has(m.item_id)) continue; done.add(m.item_id);
      const pid = await partFor(m.item_id, true);
      const ls = (await db.query(`select item_id, qty::float qty, wastage_pct::float wastage_pct from bom_line where bom_id = $1 and kind = 'input' order by line_no`, [m.id])).rows;
      const bid = (await db.query(`insert into plm_bom (company_id, part_id, rev, status, output_qty, released_on, mfg_bom_id, note, created_by) values ($1,$2,'A','released',$3,$4,$5,$6,$7) returning id`,
        [c, pid, m.output_qty, todayIst(), m.id, `Taken from manufacturing BOM ${m.name}`, req.user.id])).rows[0].id;
      let n = 0; for (const l of ls) await db.query(`insert into plm_bom_line (bom_id, line_no, part_id, qty, wastage_pct) values ($1,$2,$3,$4,$5)`, [bid, ++n, await partFor(l.item_id, false), l.qty, l.wastage_pct]);
      boms++; }
    await audit(db, req, 'plm_part', c, 'insert', null, { from_boms: boms, parts }); return { parts, boms }; }));

  /** PLM-02 where-used: every assembly a part goes into, level by level up to the top products (released revisions; drafts shown apart). */
  const whereUsed = async (c: string, id: string) => {
    const rows = (await db.query(`with recursive up as (
        select b.part_id parent, l.part_id child, l.qty::float qty, b.rev, b.status, 1 lvl, array[l.part_id] path from plm_bom_line l join plm_bom b on b.id = l.bom_id where l.part_id = $1 and b.company_id = $2 and b.status in ('released','draft','review')
        union all
        select b.part_id, l.part_id, l.qty::float, b.rev, b.status, up.lvl + 1, up.path || l.part_id from up join plm_bom_line l on l.part_id = up.parent join plm_bom b on b.id = l.bom_id
          where b.status = 'released' and up.status = 'released' and up.lvl < 12 and not (l.part_id = any(up.path)))
      select up.lvl, up.parent part_id, p.number, p.name, p.lifecycle, up.rev, up.status, up.qty, c.number child_number from up join plm_part p on p.id = up.parent join plm_part c on c.id = up.child order by up.lvl, p.number`, [id, c])).rows;
    return rows;
  };
  app.get('/api/plm/where-used/:id', h(async (req) => { const c = companyOf(req); const p = await part(db, c, req.params.id); return { part: p, rows: await whereUsed(c, p.id) }; }));
  return { whereUsed };
}
