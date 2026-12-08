// ESG-01 setup: settings (PPP rate, output measure, revenue and hours per year, commuting, Section A facts), sites,
// emission factor library, which bought items are fuel or power, which ledgers are Scope 3 spend, and the year lock.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str } from '../routes/common.ts';
import type { EsgDb } from './common.ts';
import { SCOPE3_CATS, fyMonths, isFy } from './core.ts';

const CATS = ['fuel', 'mobile', 'electricity', 'renewable', 'refrigerant', 'process', 'spend', 'travel', 'freight', 'commute', 'other'];
const SITE_KINDS = ['plant', 'office', 'warehouse', 'store', 'other'];
const n = (v: any) => v === '' || v == null ? null : Number(v);
/** Number per year map from the screen: { '2026-27': '1234' } -> numbers, dropping blanks; checks the year format. */
const perYear = (v: any, what: string) => { const o: Record<string, number> = {}; for (const [k, x] of Object.entries(v || {})) { if (x === '' || x == null) continue; if (!isFy(k)) throw new Bad(`${what}: year ${k} is not like 2026-27`); const y = Number(x); if (!(y >= 0)) throw new Bad(`${what} for ${k} must be a number`); o[k] = y; } return o; };

export function registerEsgSetup(app: FastifyInstance, db: pg.Pool, E: EsgDb) {
  app.get('/api/esg/settings', h(async (req) => { const c = companyOf(req); await E.ensure(c);
    const co = (await db.query(`select name, legal_name, cin, pan, email, phone, address, industry, to_char(books_from,'YYYY-MM-DD') books_from from company where id = $1`, [c])).rows[0];
    return { settings: await E.settings(c), company: co, locked: await E.locked(c) }; }));
  app.put('/api/esg/settings', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const ppp = n(b.ppp_rate); if (ppp != null && !(ppp > 0 && ppp < 1000)) throw new Bad('PPP rate is rupees per international dollar, like 20.4');
    const km = n(b.commute_km); if (km != null && !(km >= 0 && km <= 200)) throw new Bad('Commuting distance one way must be 0 to 200 km');
    const days = n(b.working_days); if (days != null && !(days >= 1 && days <= 366)) throw new Bad('Working days must be 1 to 366');
    const data = { ppp_rate: ppp, ppp_year: str(b.ppp_year, 20), output_unit: str(b.output_unit, 40), output: perYear(b.output, 'Output'), revenue: perYear(b.revenue, 'Revenue'), hours: perYear(b.hours, 'Hours worked'),
      commute_km: km ?? 0, working_days: days ?? 300, worker_departments: (Array.isArray(b.worker_departments) ? b.worker_departments : String(b.worker_departments ?? '').split(',')).map((x: any) => str(x, 60)).filter(Boolean),
      listed: !!b.listed, exchanges: str(b.exchanges), paid_up: n(b.paid_up), website: str(b.website), contact: str(b.contact, 300), boundary: b.boundary === 'consolidated' ? 'consolidated' : 'standalone',
      assurance_by: str(b.assurance_by), assurance_type: str(b.assurance_type, 60), nic: str(b.nic, 300) };
    const before = await E.settings(c);
    await db.query(`insert into esg_settings (company_id, data) values ($1,$2) on conflict (company_id) do update set data = excluded.data, updated_at = now()`, [c, JSON.stringify(data)]);
    await audit(db, req, 'esg_settings', c, 'update', before, data); return { ok: true }; }));

  // ---------- sites ----------
  app.get('/api/esg/sites', h(async (req) => (await db.query(`select s.id, s.name, s.kind, s.branch_id, b.name branch, s.state_code, s.address, s.active from esg_site s left join branch b on b.id = s.branch_id where s.company_id = $1 order by s.active desc, s.name`, [companyOf(req)])).rows));
  const cleanSite = async (c: string, b: any) => { const name = str(b.name, 120); if (!name) throw new Bad('Give the site name');
    const br = b.branch_id ? (await db.query(`select id from branch where id = $1 and company_id = $2`, [b.branch_id, c]).catch(() => ({ rows: [] }))).rows[0]?.id : null; if (b.branch_id && !br) throw new Bad('No branch like that');
    const st = str(b.state_code, 2) || null; if (st && !/^\d{2}$/.test(st)) throw new Bad('State code is two digits, like 27');
    return [name, SITE_KINDS.includes(b.kind) ? b.kind : 'plant', br, st, str(b.address, 500) || null, b.active !== false]; };
  const dupSite = (e: any) => { if (e.code === '23505') throw new Bad('There is already a site with that name', 409); throw e; };
  app.post('/api/esg/sites', h(async (req) => { mustEdit(req); const c = companyOf(req); const v = await cleanSite(c, req.body || {});
    const id = (await db.query(`insert into esg_site (company_id, name, kind, branch_id, state_code, address, active) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, ...v]).catch(dupSite)).rows[0].id;
    await audit(db, req, 'esg_site', id, 'insert', null, { name: v[0] }); return { id }; }));
  app.put('/api/esg/sites/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const id = await E.site(c, req.params.id); const v = await cleanSite(c, req.body || {});
    await db.query(`update esg_site set name=$3, kind=$4, branch_id=$5, state_code=$6, address=$7, active=$8 where id = $1 and company_id = $2`, [id, c, ...v]).catch(dupSite);
    await audit(db, req, 'esg_site', id!, 'update', null, { name: v[0], active: v[5] }); return { ok: true }; }));
  /** Sites made from the company's branches in one go (the usual start). */
  app.post('/api/esg/sites/from-branches', h(async (req) => { mustEdit(req); const c = companyOf(req);
    const r = await db.query(`insert into esg_site (company_id, name, kind, branch_id, state_code) select company_id, name, case when is_head_office then 'office' else 'plant' end, id, state_code from branch b
      where company_id = $1 and not exists (select 1 from esg_site s where s.company_id = b.company_id and (s.branch_id = b.id or s.name = b.name))`, [c]);
    return { added: r.rowCount }; }));

  // ---------- factors ----------
  app.get('/api/esg/factors', h(async (req) => { const c = companyOf(req); await E.ensure(c);
    return (await db.query(`select f.id, f.code, f.name, f.category, f.scope, f.unit, f.kg_per_unit::float kg_per_unit, f.gj_per_unit::float gj_per_unit, f.renewable, f.source, f.year, f.active,
      (select count(*)::int from esg_activity a where a.factor_id = f.id) used from esg_factor f where f.company_id = $1 order by f.scope, f.category, f.name`, [c])).rows; }));
  const cleanF = (b: any) => { const code = str(b.code, 12).toUpperCase().replace(/\s+/g, ''); if (!/^[A-Z0-9_-]{2,12}$/.test(code)) throw new Bad('Code: 2 to 12 letters or digits');
    const name = str(b.name, 120); if (!name) throw new Bad('Give the name'); if (!CATS.includes(b.category)) throw new Bad('Choose the kind');
    const scope = Number(b.scope); if (![1, 2, 3].includes(scope)) throw new Bad('Scope is 1, 2 or 3'); const unit = str(b.unit, 20); if (!unit) throw new Bad('Give the unit, like litre or kWh');
    const kg = Number(b.kg_per_unit); if (!(kg >= 0) || b.kg_per_unit === '' || b.kg_per_unit == null) throw new Bad('Give kg CO2e per unit (0 or more)');
    const gj = n(b.gj_per_unit); if (gj != null && !(gj >= 0)) throw new Bad('Energy per unit cannot be below 0');
    return [code, name, b.category, scope, unit, kg, gj, !!b.renewable, str(b.source, 300) || null, str(b.year, 20) || null, b.active !== false]; };
  const dupF = (e: any) => { if (e.code === '23505') throw new Bad('That code is already used', 409); throw e; };
  app.post('/api/esg/factors', h(async (req) => { mustEdit(req); const c = companyOf(req); await E.ensure(c); const v = cleanF(req.body || {});
    const id = (await db.query(`insert into esg_factor (company_id, code, name, category, scope, unit, kg_per_unit, gj_per_unit, renewable, source, year, active) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`, [c, ...v]).catch(dupF)).rows[0].id;
    await audit(db, req, 'esg_factor', id, 'insert', null, { code: v[0], kg: v[5] }); return { id }; }));
  /** A changed factor applies to new entries; "recalc" also works out again the open (not locked) entries that use it. */
  app.put('/api/esg/factors/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const f = await E.factor(c, req.params.id); const b: any = req.body || {}; const v = cleanF(b);
    await db.query(`update esg_factor set code=$3, name=$4, category=$5, scope=$6, unit=$7, kg_per_unit=$8, gj_per_unit=$9, renewable=$10, source=$11, year=$12, active=$13 where id = $1 and company_id = $2`, [f.id, c, ...v]).catch(dupF);
    let recalc = 0;
    if (b.recalc) { const locked = await E.locked(c);
      recalc = (await db.query(`update esg_activity set kg = round(quantity * $3::numeric, 4), gj = round(quantity * coalesce($4::numeric, 0), 4) where company_id = $1 and factor_id = $2
        and period <> all($5::text[])`, [c, f.id, v[5], v[6], locked.flatMap(fyMonths)])).rowCount ?? 0; }
    await audit(db, req, 'esg_factor', f.id, 'update', { kg: f.kg_per_unit }, { kg: v[5], recalc }); return { ok: true, recalc }; }));

  // ---------- item map (fuel and power bought) and spend map (Scope 3) ----------
  app.get('/api/esg/maps', h(async (req) => { const c = companyOf(req); await E.ensure(c);
    const [im, sm, items, ledgers] = await Promise.all([
      db.query(`select m.item_id, i.name item, i.uqc, m.factor_id, f.name factor, f.unit, m.per_unit::float per_unit from esg_item_map m join item i on i.id = m.item_id join esg_factor f on f.id = m.factor_id where m.company_id = $1 order by i.name`, [c]),
      db.query(`select m.ledger_id, l.name ledger, g.name group_name, m.category, m.factor_id, f.name factor from esg_spend_map m join ledger l on l.id = m.ledger_id join account_group g on g.id = l.group_id left join esg_factor f on f.id = m.factor_id where m.company_id = $1 order by l.name`, [c]),
      db.query(`select id, name, uqc from item where company_id = $1 and is_active order by name`, [c]),
      db.query(`with recursive g as (select id, code from account_group where company_id = $1 and code in ('pur','de','ie','fa') union all select a.id, g.code from account_group a join g on a.parent_id = g.id)
        select l.id, l.name, g.code root from ledger l join g on g.id = l.group_id where l.company_id = $1 and l.is_active order by l.name`, [c])]);
    return { items: im.rows, spend: sm.rows, item_list: items.rows, ledger_list: ledgers.rows, categories: SCOPE3_CATS }; }));
  app.put('/api/esg/maps/item', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const it = (await db.query(`select id from item where id = $1 and company_id = $2`, [b.item_id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!it) throw new Bad('Choose the item');
    if (!b.factor_id) { await db.query(`delete from esg_item_map where company_id = $1 and item_id = $2`, [c, it.id]); return { ok: true }; }
    const f = await E.factor(c, b.factor_id); if (f.scope === 3) throw new Bad('Items map to fuel or power (Scope 1 or 2). Scope 3 spend is mapped by ledger');
    const per = Number(b.per_unit ?? 1); if (!(per > 0)) throw new Bad(`How many ${f.unit} in one unit of the item?`);
    await db.query(`insert into esg_item_map (company_id, item_id, factor_id, per_unit) values ($1,$2,$3,$4) on conflict (company_id, item_id) do update set factor_id = excluded.factor_id, per_unit = excluded.per_unit`, [c, it.id, f.id, per]);
    await audit(db, req, 'esg_item_map', it.id, 'update', null, { factor: f.code, per }); return { ok: true }; }));
  app.put('/api/esg/maps/spend', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const l = (await db.query(`select id from ledger where id = $1 and company_id = $2`, [b.ledger_id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!l) throw new Bad('Choose the ledger');
    if (!b.category) { await db.query(`delete from esg_spend_map where company_id = $1 and ledger_id = $2`, [c, l.id]); return { ok: true }; }
    if (!SCOPE3_CATS[b.category]) throw new Bad('Choose the Scope 3 category');
    let fid: string | null = null; if (b.category !== 'excluded') { const f = await E.factor(c, b.factor_id); if (f.scope !== 3 || f.unit !== 'rupee') throw new Bad('Choose a Scope 3 factor per rupee'); fid = f.id; }
    await db.query(`insert into esg_spend_map (company_id, ledger_id, category, factor_id) values ($1,$2,$3,$4) on conflict (company_id, ledger_id) do update set category = excluded.category, factor_id = excluded.factor_id`, [c, l.id, b.category, fid]);
    await audit(db, req, 'esg_spend_map', l.id, 'update', null, { category: b.category }); return { ok: true }; }));
  /** Suggests Scope 3 maps for unmapped ledgers by their group and name: purchases -> 1, fixed assets -> 2, freight -> 4, travel -> 6. */
  app.post('/api/esg/maps/suggest', h(async (req) => { mustEdit(req); const c = companyOf(req); await E.ensure(c);
    const fac = Object.fromEntries((await db.query(`select code, id from esg_factor where company_id = $1 and code in ('S3GOODS','S3CAPEX','S3FRT','S3TRV','S3WST')`, [c])).rows.map((r: any) => [r.code, r.id]));
    const ls = (await db.query(`with recursive g as (select id, code from account_group where company_id = $1 and code in ('pur','de','ie','fa') union all select a.id, g.code from account_group a join g on a.parent_id = g.id)
      select l.id, l.name, g.code root from ledger l join g on g.id = l.group_id where l.company_id = $1 and l.is_active and not exists (select 1 from esg_spend_map m where m.company_id = l.company_id and m.ledger_id = l.id)`, [c])).rows;
    let added = 0;
    for (const l of ls) {
      const nm = l.name.toLowerCase(); let cat: string | null = null, f: string | null = null;
      if (/freight|cartage|transport|courier|carriage/.test(nm)) { cat = 'c4'; f = fac.S3FRT; }
      else if (/travel|conveyance|hotel|lodging|air ?fare|tour/.test(nm)) { cat = 'c6'; f = fac.S3TRV; }
      else if (/waste|scrap disposal|garbage/.test(nm)) { cat = 'c5'; f = fac.S3WST; }
      else if (/salar|wage|bonus|gratuity|provident|esi|depreciat|interest|bank charge|rent|tax|duty|gst|audit fee|director|insurance|donation|power|electric|fuel|diesel|petrol/.test(nm)) cat = 'excluded';
      else if (l.root === 'fa') { cat = 'c2'; f = fac.S3CAPEX; }
      else if (l.root === 'pur' || l.root === 'de' || l.root === 'ie') { cat = 'c1'; f = fac.S3GOODS; }
      if (!cat) continue;
      await db.query(`insert into esg_spend_map (company_id, ledger_id, category, factor_id) values ($1,$2,$3,$4) on conflict do nothing`, [c, l.id, cat, cat === 'excluded' ? null : f]); added++;
    }
    return { added }; }));

  // ---------- year lock ----------
  app.post('/api/esg/lock', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; if (!isFy(b.fy)) throw new Bad('Give the year like 2026-27');
    if (b.unlock) { if (req.user?.role !== 'owner') throw new Bad('Only the owner can unlock an approved year', 403); await db.query(`delete from esg_lock where company_id = $1 and fy = $2`, [c, b.fy]); await audit(db, req, 'esg_lock', c, 'update', { fy: b.fy, locked: true }, { locked: false }); return { ok: true }; }
    const months = fyMonths(b.fy);
    const drafts = (await db.query(`select (select count(*) from esg_activity where company_id = $1 and period = any($2) and status = 'draft') + (select count(*) from esg_water where company_id = $1 and period = any($2) and status = 'draft')
      + (select count(*) from esg_waste where company_id = $1 and period = any($2) and status = 'draft') n`, [c, months])).rows[0].n;
    if (+drafts > 0 && !b.approve_all) throw new Bad(`${drafts} entries of ${b.fy} are not approved yet. Approve them first, or lock with "approve all"`, 409);
    if (+drafts > 0) for (const t of ['esg_activity', 'esg_water', 'esg_waste']) await db.query(`update ${t} set status = 'approved'${t === 'esg_activity' ? ', approved_by = $3' : ''} where company_id = $1 and period = any($2) and status = 'draft'`, t === 'esg_activity' ? [c, months, req.user?.id] : [c, months]);
    await db.query(`insert into esg_lock (company_id, fy, locked_by) values ($1,$2,$3) on conflict do nothing`, [c, b.fy, req.user?.id]);
    await audit(db, req, 'esg_lock', c, 'lock', null, { fy: b.fy }); return { ok: true }; }));
}
