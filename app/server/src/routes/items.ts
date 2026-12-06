// Item masters: items with HSN/SAC and GST rate history, units and conversions, item groups and godowns.
import { scope } from '../lib/scope.ts';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, str, h } from './common.ts';

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const numOrNull = (v: unknown, what: string) => { if (v === '' || v == null) return null; const n = Number(v); if (!Number.isFinite(n) || n < 0) throw new Bad(what + ' must be a positive number'); return n; };
const marginOrNull = (v: unknown) => { if (v === '' || v == null) return null; const n = Number(v); if (!Number.isFinite(n) || n < 0 || n >= 100) throw new Bad('Minimum margin must be from 0 to 99%'); return Math.round(n * 100) / 100; };

/** GST rate of an item on a date (latest rate valid on or before it). */
export async function itemRate(db: pg.Pool | pg.PoolClient, itemId: string, d: string) {
  return (await db.query(`select gst_rate::float gst, cess_rate::float cess from item_tax where item_id = $1 and valid_from <= $2 order by valid_from desc limit 1`, [itemId, d])).rows[0] ?? null;
}

export function registerItems(app: FastifyInstance, db: pg.Pool) {
  const checkRate = async (rate: number, from: string) => {
    const ok = (await db.query(`select label from gst_rate where rate = $1 and valid_from <= $2 and (valid_to is null or valid_to >= $2)`, [rate, from])).rows[0];
    if (!ok) throw new Bad(`GST ${rate}% is not a rate in force on ${from.split('-').reverse().join('-')}` + (rate === 12 || rate === 28 ? ' (12% and most 28% items moved to 5%, 18% or 40% from 22-09-2025)' : ''));
  };

  // ---------- item groups and godowns ----------
  app.get('/api/item-groups', h(async (req) => (await db.query(`select g.id, g.name, g.parent_id, p.name parent, (select count(*)::int from item i where i.group_id = g.id) items
    from item_group g left join item_group p on p.id = g.parent_id where g.company_id = $1 order by g.name`, [companyOf(req)])).rows));
  app.post('/api/item-groups', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const name = str(req.body?.name, 80); if (!name) throw new Bad('Give the group a name');
    const parent = req.body?.parent_id || null;
    if (parent && !(await db.query('select 1 from item_group where id = $1 and company_id = $2', [parent, c])).rowCount) throw new Bad('Choose a group of this company');
    return (await db.query('insert into item_group (company_id, name, parent_id) values ($1,$2,$3) returning *', [c, name, parent])).rows[0];
  }));
  app.get('/api/godowns', h(async (req) => (await db.query(`select g.id, g.name, g.parent_id, p.name parent, g.branch_id, b.name branch from godown g left join godown p on p.id = g.parent_id
    left join branch b on b.id = g.branch_id where g.company_id = $1 and ($2::uuid[] is null or g.id = any($2)) order by coalesce(p.name, g.name), g.parent_id nulls first, g.name`, [companyOf(req), scope.getStore()?.godowns ?? null])).rows));
  app.post('/api/godowns', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const name = str(req.body?.name, 80); if (!name) throw new Bad('Give the godown a name');
    const parent = req.body?.parent_id || null, branch = req.body?.branch_id || null;
    if (parent && !(await db.query('select 1 from godown where id = $1 and company_id = $2', [parent, c])).rowCount) throw new Bad('Choose a godown of this company');
    if (branch && !(await db.query('select 1 from branch where id = $1 and company_id = $2', [branch, c])).rowCount) throw new Bad('Choose a branch of this company');
    return (await db.query('insert into godown (company_id, name, parent_id, branch_id) values ($1,$2,$3,$4) returning *', [c, name, parent, branch])).rows[0];
  }));

  // ---------- items ----------
  app.get('/api/items', h(async (req) => {
    const c = companyOf(req); const d = isDate(req.query?.date) ? req.query.date : new Date().toLocaleDateString('en-CA');
    return (await db.query(`select i.id, i.code, i.name, i.is_service, i.uqc, i.hsn, i.sale_rate::float sale_rate, i.purchase_rate::float purchase_rate, i.reorder_level::float reorder_level, i.reorder_qty::float reorder_qty, i.min_margin::float min_margin, i.supplier_id, i.warranty_months,
        i.valuation_method, i.batches_on, i.serials_on, i.itc_type, i.rcm, i.is_active, i.group_id, g.name group_name,
        (select gst_rate::float from item_tax t where t.item_id = i.id and t.valid_from <= $2 order by valid_from desc limit 1) gst_rate,
        (select cess_rate::float from item_tax t where t.item_id = i.id and t.valid_from <= $2 order by valid_from desc limit 1) cess_rate,
        coalesce((select json_agg(json_build_object('uqc', u.uqc, 'factor', u.factor::float, 'barcode', u.barcode) order by u.factor) from item_unit u where u.item_id = i.id), '[]') units
      from item i left join item_group g on g.id = i.group_id where i.company_id = $1 order by i.name`, [c, d])).rows;
  }));
  /** INV-06: a scanned code: an item's barcode (any unit), its code, or a serial number in stock. */
  app.get('/api/scan/:code', h(async (req) => {
    const c = companyOf(req); const code = String(req.params.code || '').trim(); if (!code) throw new Bad('Nothing scanned');
    const u = (await db.query(`select i.id item_id, i.name, u.uqc from item_unit u join item i on i.id = u.item_id where i.company_id = $1 and u.barcode = $2 and i.is_active limit 1`, [c, code])).rows[0];
    if (u) return { ...u, by: 'barcode' };
    const byCode = (await db.query(`select id item_id, name, uqc from item where company_id = $1 and lower(code) = lower($2) and is_active limit 1`, [c, code])).rows[0];
    if (byCode) return { ...byCode, by: 'code' };
    const s = (await db.query(`select i.id item_id, i.name, i.uqc, s.serial_no from serial s join item i on i.id = s.item_id where s.company_id = $1 and s.serial_no = upper($2) limit 1`, [c, code])).rows[0];
    if (s) return { ...s, by: 'serial' };
    throw new Bad(`No item or serial number matches ${code}`, 404);
  }));
  app.get('/api/items/:id', h(async (req) => {
    const c = companyOf(req);
    const it = (await db.query('select i.*, i.sale_rate::float sale_rate, i.purchase_rate::float purchase_rate, i.reorder_level::float reorder_level, i.reorder_qty::float reorder_qty, i.min_margin::float min_margin from item i where i.id = $1 and i.company_id = $2', [req.params.id, c])).rows[0];
    if (!it) throw new Bad('No such item', 404);
    it.taxes = (await db.query(`select to_char(valid_from,'YYYY-MM-DD') valid_from, gst_rate::float gst_rate, cess_rate::float cess_rate from item_tax where item_id = $1 order by valid_from`, [it.id])).rows;
    it.units = (await db.query(`select uqc, factor::float factor, barcode from item_unit where item_id = $1 order by factor`, [it.id])).rows;
    return it;
  }));

  const supplierOf = async (c: string, id: string) => {
    if (!(await db.query(`select 1 from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2`, [id, c])).rowCount) throw new Bad('Choose the usual supplier from your ledgers');
    return id;
  };
  const input = async (c: string, b: any) => {
    const name = str(b?.name, 120); if (!name) throw new Bad('Give the item a name');
    const is_service = !!b?.is_service;
    const hsn = str(b?.hsn, 8).replace(/\s/g, '') || null;
    if (hsn && !/^[0-9]{4,8}$/.test(hsn)) throw new Bad(is_service ? 'SAC is 6 digits (starting 99)' : 'HSN is 4, 6 or 8 digits');
    if (hsn && is_service && !hsn.startsWith('99')) throw new Bad('A service code (SAC) starts with 99');
    if (hsn && !is_service && hsn.startsWith('99')) throw new Bad('Codes starting with 99 are services (SAC); tick Service');
    const uqc = str(b?.uqc, 3).toUpperCase() || (is_service ? 'OTH' : 'NOS');
    if (!(await db.query('select 1 from uqc where code = $1', [uqc])).rowCount) throw new Bad('Unknown unit ' + uqc);
    const group_id = b?.group_id || null;
    if (group_id && !(await db.query('select 1 from item_group where id = $1 and company_id = $2', [group_id, c])).rowCount) throw new Bad('Choose an item group of this company');
    const vm = ['fifo', 'weighted_average', 'last_purchase', 'standard'].includes(b?.valuation_method) ? b.valuation_method : 'weighted_average';
    return { name, code: str(b?.code, 40) || null, is_service, hsn, uqc, group_id, valuation_method: vm,
      sale_rate: numOrNull(b?.sale_rate, 'Sale rate'), purchase_rate: numOrNull(b?.purchase_rate, 'Purchase rate'), reorder_level: numOrNull(b?.reorder_level, 'Reorder level'), reorder_qty: numOrNull(b?.reorder_qty, 'Reorder quantity'), min_margin: marginOrNull(b?.min_margin), warranty_months: b?.warranty_months === '' || b?.warranty_months == null ? null : Math.max(0, Math.min(240, Math.round(+b.warranty_months) || 0)),
      supplier_id: b?.supplier_id ? await supplierOf(c, b.supplier_id) : null,
      batches_on: !is_service && !!b?.batches_on, serials_on: !is_service && !!b?.serials_on, is_active: b?.is_active !== false,
      rcm: !!b?.rcm,
      itc_type: ['inputs', 'capital_goods', 'input_services', 'blocked'].includes(b?.itc_type) ? b.itc_type : is_service ? 'input_services' : 'inputs' };
  };
  /** Alternate units: 1 BOX = 12 NOS etc. The item's own unit is always factor 1. */
  const units = async (b: any, base: string) => {
    const list = Array.isArray(b?.units) ? b.units.filter((u: any) => u && u.uqc) : [];
    const out = new Map<string, { factor: number; barcode: string | null }>([[base, { factor: 1, barcode: str(b?.barcode, 40) || null }]]);
    for (const u of list) {
      const code = str(u.uqc, 3).toUpperCase(); const f = Number(u.factor);
      if (code === base) { out.get(base)!.barcode = str(u.barcode, 40) || out.get(base)!.barcode; continue; }
      if (!(await db.query('select 1 from uqc where code = $1', [code])).rowCount) throw new Bad('Unknown unit ' + code);
      if (!(f > 0)) throw new Bad(`Give how many ${base} make one ${code}`);
      out.set(code, { factor: f, barcode: str(u.barcode, 40) || null });
    }
    return out;
  };
  const save = async (cl: pg.PoolClient, id: string, b: any, base: string, creating: boolean) => {
    const U = await units(b, base);
    await cl.query('delete from item_unit where item_id = $1', [id]);
    for (const [k, u] of U) await cl.query('insert into item_unit (item_id, uqc, factor, barcode) values ($1,$2,$3,$4)', [id, k, u.factor, u.barcode]);
    // GST: a new rate is added with its start date; history is kept so old invoices stay right.
    if (b?.gst_rate !== undefined && b?.gst_rate !== '' && b?.gst_rate !== null) {
      const rate = Number(b.gst_rate); const from = isDate(b?.gst_from) ? b.gst_from : (creating ? '2017-07-01' : new Date().toLocaleDateString('en-CA'));
      await checkRate(rate, from);
      const cess = Number(b?.cess_rate || 0); if (!(cess >= 0 && cess <= 400)) throw new Bad('Cess rate is not valid');
      await cl.query(`insert into item_tax (item_id, valid_from, gst_rate, cess_rate) values ($1,$2,$3,$4) on conflict (item_id, valid_from) do update set gst_rate = excluded.gst_rate, cess_rate = excluded.cess_rate`, [id, from, rate, cess]);
    }
  };
  const tx = async <T>(fn: (cl: pg.PoolClient) => Promise<T>) => { const cl = await db.connect(); try { await cl.query('begin'); const r = await fn(cl); await cl.query('commit'); return r; } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); } };

  app.post('/api/items', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const v = await input(c, req.body);
    const r = await tx(async cl => {
      const cols = Object.keys(v);
      const it = (await cl.query(`insert into item (company_id, ${cols.join(',')}) values ($1, ${cols.map((_, i) => '$' + (i + 2)).join(',')}) returning *`, [c, ...Object.values(v)])).rows[0];
      await save(cl, it.id, req.body, v.uqc, true); return it;
    });
    await audit(db, req, 'item', r.id, 'insert', null, r);
    return r;
  }));
  app.put('/api/items/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const old = (await db.query('select * from item where id = $1 and company_id = $2', [req.params.id, c])).rows[0];
    if (!old) throw new Bad('No such item', 404);
    const v = await input(c, req.body);
    const r = await tx(async cl => {
      const cols = Object.keys(v);
      const it = (await cl.query(`update item set ${cols.map((k, i) => `${k} = $${i + 2}`).join(', ')} where id = $1 returning *`, [old.id, ...Object.values(v)])).rows[0];
      await save(cl, it.id, req.body, v.uqc, false); return it;
    });
    await audit(db, req, 'item', old.id, 'update', old, r);
    return r;
  }));
  app.get('/api/items-rate/:id', h(async (req) => {
    const c = companyOf(req);
    if (!(await db.query('select 1 from item where id = $1 and company_id = $2', [req.params.id, c])).rowCount) throw new Bad('No such item', 404);
    return (await itemRate(db, req.params.id, isDate(req.query?.date) ? req.query.date : new Date().toLocaleDateString('en-CA'))) ?? { gst: null, cess: null };
  }));
}
