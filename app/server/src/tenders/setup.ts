// GEM-01 tender profile and settings (GTS1), GEM-02 watch-lists, GEM-10 bid document library (GTL1), competitor register (GTK1).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str, todayIst } from '../routes/common.ts';
import { edit, settings, upload, users, n } from './common.ts';
import { DOC_KINDS, SOURCES, isMse, isStartup, avgTurnover, isDate } from './core.ts';

const PROFILE_KEYS = ['udyam_no', 'mse', 'owner_class', 'startup_no', 'startup_to', 'mii', 'local_pct', 'gem_seller_id', 'turnover', 'experience_years', 'products'];

export function registerTenderSetup(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/tenders/lists', h(async (req) => { const c = companyOf(req);
    const [us, banks, cust, items, docs, comps, states] = await Promise.all([users(db, c),
      db.query(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code in ('bank','cash','bod') and l.is_active order by l.name`, [c]),
      db.query(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code = 'sd' and l.is_active order by l.name`, [c]),
      db.query(`select id, name, gst_rate::float gst_rate from item where company_id = $1 and is_active order by name`, [c]).catch(() => ({ rows: [] })),
      db.query(`select id, kind, title, to_char(valid_to,'YYYY-MM-DD') valid_to from gt_doc where company_id = $1 order by kind, title`, [c]),
      db.query(`select id, name, mse from gt_competitor where company_id = $1 order by name`, [c]),
      db.query(`select code, name from state order by name`).catch(() => ({ rows: [] }))]);
    return { users: us.map((u: any) => ({ id: u.id, name: u.name })), banks: banks.rows, customers: cust.rows, items: items.rows, docs: docs.rows, competitors: comps.rows, states: states.rows, me: req.user.id, sources: SOURCES, doc_kinds: DOC_KINDS };
  }));

  // ---------- GEM-01 profile and settings ----------
  app.get('/api/tenders/settings', h(async (req) => { const c = companyOf(req); const s = await settings(db, c); const on = todayIst();
    return { ...s, mse_ok: isMse(s.profile), startup_ok: isStartup(s.profile, on), avg_turnover: avgTurnover(s.profile) }; }));
  app.put('/api/tenders/settings', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {}; const old = await settings(db, c);
    const p: any = {}; const bp = b.profile || {};
    for (const k of PROFILE_KEYS) if (bp[k] !== undefined && bp[k] !== '') p[k] = bp[k];
    if (p.udyam_no) { p.udyam_no = String(p.udyam_no).toUpperCase().trim(); if (!/^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/.test(p.udyam_no)) throw new Bad('Udyam number looks like UDYAM-MH-12-0012345'); }
    if (p.mse && !['micro', 'small', 'medium', 'none'].includes(p.mse)) throw new Bad('Choose micro, small, medium or none');
    if (p.mii && !['class1', 'class2', 'none'].includes(p.mii)) throw new Bad('Choose Class-I, Class-II or non-local');
    if (p.owner_class && !['general', 'sc_st', 'women'].includes(p.owner_class)) throw new Bad('Choose the owner category');
    if (p.startup_to && !isDate(p.startup_to)) throw new Bad('Give the startup recognition end date');
    if (p.local_pct != null) { p.local_pct = Number(p.local_pct); if (!(p.local_pct >= 0 && p.local_pct <= 100)) throw new Bad('Local content is 0 to 100%'); }
    if (p.experience_years != null) p.experience_years = Math.max(0, Math.round(Number(p.experience_years) || 0));
    if (p.turnover) { const t: Record<string, number> = {}; for (const [y, v] of Object.entries(p.turnover)) { if (!/^\d{4}-\d{2}$/.test(y)) throw new Bad('Turnover years look like 2025-26'); if (Number(v) > 0) t[y] = Math.round(Number(v)); } p.turnover = t; }
    for (const k of ['udyam_no', 'startup_no', 'gem_seller_id', 'products']) if (p[k] != null) p[k] = str(p[k], 200);
    const num = (k: string, lo: number, hi: number, d: number) => { const v = b[k] == null || b[k] === '' ? d : Number(b[k]); if (!(v >= lo && v <= hi)) throw new Bad(`${k.replace('_', ' ')} must be ${lo} to ${hi}`); return v; };
    const v = [num('crac_days', 1, 90, old.crac_days), num('pay_days', 1, 120, old.pay_days), num('ld_pct_week', 0, 10, old.ld_pct_week), num('ld_cap_pct', 0, 100, old.ld_cap_pct), num('bank_rate', 0, 30, old.bank_rate), num('margin_pct', -50, 500, old.margin_pct)];
    await db.query(`update gt_settings set profile = $2, crac_days = $3, pay_days = $4, ld_pct_week = $5, ld_cap_pct = $6, bank_rate = $7, margin_pct = $8, updated_at = now() where company_id = $1`, [c, JSON.stringify(p), ...v]);
    await audit(db, req, 'gt_settings', c, 'update', old, { profile: p }); return { ok: true }; }));

  // ---------- GEM-02 watch-lists ----------
  const arr = (v: any, max = 20) => (Array.isArray(v) ? v : String(v || '').split(',')).map((x: any) => str(x, 60)).filter(Boolean).slice(0, max);
  const cleanWatch = (b: any) => { const name = str(b.name, 80); if (!name) throw new Bad('Name the watch-list'); const keywords = arr(b.keywords, 30); if (!keywords.length) throw new Bad('Give at least one keyword');
    const sources = arr(b.sources).filter(s => (SOURCES as readonly string[]).includes(s)); const min = n(b.min_value), max = n(b.max_value);
    if (min != null && max != null && max < min) throw new Bad('The highest value is below the lowest');
    return [name, keywords, arr(b.states).filter(s => /^\d{2}$/.test(s)), sources, min, max, b.active !== false]; };
  app.get('/api/tenders/watch', h(async (req) => (await db.query(`select id, name, keywords, states, sources, min_value::float min_value, max_value::float max_value, active,
      (select count(*)::int from gt_tender t where t.company_id = w.company_id and w.name = any(t.watch_hits)) matches from gt_watch w where company_id = $1 order by name`, [companyOf(req)])).rows));
  app.post('/api/tenders/watch', h(async (req) => { edit(req); const c = companyOf(req); const v = cleanWatch(req.body || {});
    const r = await db.query(`insert into gt_watch (company_id, name, keywords, states, sources, min_value, max_value, active) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`, [c, ...v])
      .catch(e => { if (e.code === '23505') throw new Bad('A watch-list of that name exists', 409); throw e; });
    return { id: r.rows[0].id }; }));
  app.put('/api/tenders/watch/:id', h(async (req) => { edit(req); const c = companyOf(req); const v = cleanWatch(req.body || {});
    const r = await db.query(`update gt_watch set name = $3, keywords = $4, states = $5, sources = $6, min_value = $7, max_value = $8, active = $9 where id = $1 and company_id = $2`, [req.params.id, c, ...v]);
    if (!r.rowCount) throw new Bad('No such watch-list', 404); return { ok: true }; }));
  app.delete('/api/tenders/watch/:id', h(async (req) => { edit(req); await db.query(`delete from gt_watch where id = $1 and company_id = $2`, [req.params.id, companyOf(req)]); return { ok: true }; }));

  // ---------- GEM-10 bid document library ----------
  const docOut = (r: any, on = todayIst()) => ({ ...r, days_left: r.valid_to ? Math.round((Date.parse(r.valid_to) - Date.parse(on)) / 864e5) : null });
  app.get('/api/tenders/docs', h(async (req) => (await db.query(`select d.id, d.kind, d.title, d.number, to_char(d.issued_on,'YYYY-MM-DD') issued_on, to_char(d.valid_to,'YYYY-MM-DD') valid_to, d.file_name, d.file is not null has_file, d.note,
      (select count(*)::int from gt_check k where k.doc_id = d.id) used_in from gt_doc d where d.company_id = $1 order by d.valid_to nulls last, d.kind, d.title`, [companyOf(req)])).rows.map(r => docOut(r))));
  const cleanDoc = (b: any) => { const kind = (DOC_KINDS as readonly string[]).includes(b.kind) ? b.kind : null; if (!kind) throw new Bad('Choose the kind of document');
    const title = str(b.title, 150); if (!title) throw new Bad('Give the document title');
    const iss = isDate(b.issued_on) ? b.issued_on : null, to = isDate(b.valid_to) ? b.valid_to : null; if (iss && to && to < iss) throw new Bad('Valid-to is before the issue date');
    return [kind, title, str(b.number, 60) || null, iss, to, str(b.note, 300) || null]; };
  app.post('/api/tenders/docs', { bodyLimit: 8 * 1024 * 1024 }, h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {}; const v = cleanDoc(b); const f = b.file ? upload(b.file, b.file_name) : null;
    const id = (await db.query(`insert into gt_doc (company_id, kind, title, number, issued_on, valid_to, note, file, file_name, mime) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`, [c, ...v, f?.data ?? null, f?.name ?? null, f?.mime ?? null])).rows[0].id;
    await audit(db, req, 'gt_doc', id, 'insert', null, { kind: v[0], title: v[1], valid_to: v[4] }); return { id }; }));
  app.put('/api/tenders/docs/:id', { bodyLimit: 8 * 1024 * 1024 }, h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {}; const v = cleanDoc(b); const f = b.file ? upload(b.file, b.file_name) : null;
    const r = await db.query(`update gt_doc set kind = $3, title = $4, number = $5, issued_on = $6, valid_to = $7, note = $8, file = coalesce($9, file), file_name = coalesce($10, file_name), mime = coalesce($11, mime) where id = $1 and company_id = $2`,
      [req.params.id, c, ...v, f?.data ?? null, f?.name ?? null, f?.mime ?? null]);
    if (!r.rowCount) throw new Bad('No such document', 404); return { ok: true }; }));
  app.delete('/api/tenders/docs/:id', h(async (req) => { edit(req); await db.query(`delete from gt_doc where id = $1 and company_id = $2`, [req.params.id, companyOf(req)]); return { ok: true }; }));
  app.get('/api/tenders/docs/:id/file', h(async (req, reply) => { const d = (await db.query(`select file, file_name, mime from gt_doc where id = $1 and company_id = $2`, [req.params.id, companyOf(req)]).catch(() => ({ rows: [] as any[] }))).rows[0];
    if (!d?.file) throw new Bad('No file on this document', 404);
    reply.header('content-type', d.mime || 'application/octet-stream').header('content-disposition', `attachment; filename="${encodeURIComponent(d.file_name || 'file')}"`); return d.file; }));

  // ---------- GEM-06 competitor register ----------
  app.get('/api/tenders/competitors', h(async (req) => (await db.query(`select k.id, k.name, k.gstin, k.mse, k.note,
      count(b.id)::int bids, count(b.id) filter (where b.rank = 1)::int l1, count(distinct b.tender_id) filter (where t.status = 'won')::int we_won,
      round(avg(case when u.quoted > 0 and b.quoted > 0 then (b.quoted - u.quoted) / u.quoted * 100 end)::numeric, 1)::float vs_us_pct
    from gt_competitor k left join gt_bidder b on b.competitor_id = k.id left join gt_tender t on t.id = b.tender_id left join gt_bidder u on u.tender_id = b.tender_id and u.is_us
    where k.company_id = $1 group by k.id order by count(b.id) desc, k.name`, [companyOf(req)])).rows));
  app.post('/api/tenders/competitors', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {}; const name = str(b.name, 120); if (!name) throw new Bad('Give the competitor name');
    const r = await db.query(`insert into gt_competitor (company_id, name, gstin, mse, note) values ($1,$2,$3,$4,$5) returning id`, [c, name, str(b.gstin, 15).toUpperCase() || null, !!b.mse, str(b.note, 300) || null])
      .catch(e => { if (e.code === '23505') throw new Bad(`${name} is already in the register`, 409); throw e; });
    return { id: r.rows[0].id }; }));
  app.put('/api/tenders/competitors/:id', h(async (req) => { edit(req); const b: any = req.body || {}; const name = str(b.name, 120); if (!name) throw new Bad('Give the competitor name');
    const r = await db.query(`update gt_competitor set name = $3, gstin = $4, mse = $5, note = $6 where id = $1 and company_id = $2`, [req.params.id, companyOf(req), name, str(b.gstin, 15).toUpperCase() || null, !!b.mse, str(b.note, 300) || null]);
    if (!r.rowCount) throw new Bad('No such competitor', 404); return { ok: true }; }));
}
