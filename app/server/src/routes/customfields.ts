// PLT-06 Custom fields: the company's own fields on ledgers, items, vouchers and invoices, orders and leads.
// Definitions (CF01) and values per record; values are checked against the field's type and choices.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, mustEdit, audit } from './common.ts';

type Db = pg.Pool | pg.PoolClient;
export const ENTITIES: Record<string, { table: string; name: string; label: string; area: 'acc' | 'inv' | 'sales' }> = {
  ledger: { table: 'ledger', name: 'name', label: 'Ledgers', area: 'acc' }, item: { table: 'item', name: 'name', label: 'Items', area: 'inv' },
  voucher: { table: 'voucher', name: 'number', label: 'Vouchers and invoices', area: 'acc' }, trade_doc: { table: 'trade_doc', name: 'number', label: 'Orders, quotations, challans', area: 'sales' },
  lead: { table: 'lead', name: 'name', label: 'Leads', area: 'sales' } };
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));

/** A value as the field wants it, or null for empty. Throws on a wrong value. */
export function cleanValue(f: any, v: unknown) {
  if (v === '' || v == null) { if (f.required) throw new Bad(`${f.label} is required`); return null; }
  switch (f.type) {
    case 'number': { const n = Number(v); if (!Number.isFinite(n)) throw new Bad(`${f.label} must be a number`); return n; }
    case 'date': if (!isDate(v)) throw new Bad(`${f.label} must be a date`); return v;
    case 'yes_no': return v === true || v === 'true' || v === 'yes';
    case 'choice': if (!f.options.includes(String(v))) throw new Bad(`${f.label} must be one of: ${f.options.join(', ')}`); return String(v);
    default: return String(v).slice(0, 500);
  }
}

export async function customValues(db: Db, c: string, entity: string, id: string) {
  return (await db.query(`select f.id, f.key, f.label, f.type, f.options, f.required, f.on_print, v.value from custom_field f left join custom_value v on v.field_id = f.id and v.record_id = $3
    where f.company_id = $1 and f.entity = $2 and f.is_active order by f.sort, f.label`, [c, entity, id])).rows;
}

export function registerCustomFields(app: FastifyInstance, db: pg.Pool) {
  const ent = (e: unknown) => { const x = ENTITIES[String(e)]; if (!x) throw new Bad('Unknown kind of record'); return x; };
  const record = async (c: string, e: string, id: string) => {
    const x = ent(e); const r = (await db.query(`select ${x.name} as name from ${x.table} where id = $1 and company_id = $2`, [id, c])).rows[0];
    if (!r) throw new Bad('No such record', 404); return r;
  };

  app.get('/api/custom-fields', h(async (req) => (await db.query(`select f.*, (select count(*)::int from custom_value v where v.field_id = f.id) used from custom_field f
    where f.company_id = $1 and ($2::text is null or f.entity = $2) order by f.entity, f.sort, f.label`, [companyOf(req), req.query?.entity || null])).rows));
  const save = async (req: any, id: string | null) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {}; ent(b.entity);
    const label = String(b.label || '').trim().slice(0, 60); if (!label) throw new Bad('Name the field');
    const key = String(b.key || label).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^(\d)/, 'f_$1').slice(0, 40);
    if (!/^[a-z][a-z0-9_]*$/.test(key)) throw new Bad('The field name needs a letter');
    if (!['text', 'number', 'date', 'choice', 'yes_no'].includes(b.type)) throw new Bad('Choose the kind of field');
    const options = b.type === 'choice' ? [...new Set((Array.isArray(b.options) ? b.options : String(b.options || '').split(',')).map((o: any) => String(o).trim()).filter(Boolean))] : [];
    if (b.type === 'choice' && options.length < 2) throw new Bad('Give at least two choices, separated by commas');
    if (id) {
      const old = (await db.query('select entity, type from custom_field where id = $1 and company_id = $2', [id, c])).rows[0]; if (!old) throw new Bad('No such field', 404);
      if (old.entity !== b.entity) throw new Bad('A field cannot move to another kind of record');
      if (old.type !== b.type && (await db.query('select 1 from custom_value where field_id = $1 limit 1', [id])).rowCount) throw new Bad('Values are already filled in: the kind of field cannot change', 409);
    }
    const vals = [c, b.entity, key, label, b.type, JSON.stringify(options), !!b.required, !!b.on_print, Math.round(Number(b.sort || 0)), b.is_active !== false];
    const r = id ? (await db.query(`update custom_field set entity=$2, key=$3, label=$4, type=$5, options=$6, required=$7, on_print=$8, sort=$9, is_active=$10 where id=$11 and company_id=$1 returning id`, [...vals, id])).rows[0]
      : (await db.query(`insert into custom_field (company_id, entity, key, label, type, options, required, on_print, sort, is_active) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
          on conflict (company_id, entity, key) do nothing returning id`, vals)).rows[0];
    if (!r) throw new Bad(`A field "${label}" already exists there`, 409);
    await audit(db, req, 'custom_field', r.id, id ? 'update' : 'insert', null, { entity: b.entity, label, type: b.type });
    return { id: r.id, key };
  };
  app.post('/api/custom-fields', h(async (req) => save(req, null)));
  app.put('/api/custom-fields/:id', h(async (req) => save(req, req.params.id)));
  app.delete('/api/custom-fields/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const used = (await db.query('select count(*)::int n from custom_value where field_id = $1', [req.params.id])).rows[0].n;
    if (used && req.query?.force !== 'yes') throw new Bad(`${used} record${used > 1 ? 's have' : ' has'} a value in this field: switch it off instead, or remove with its values`, 409);
    const r = (await db.query('delete from custom_field where id = $1 and company_id = $2 returning id', [req.params.id, c])).rows[0]; if (!r) throw new Bad('No such field', 404);
    await audit(db, req, 'custom_field', r.id, 'delete', null, { values_removed: used }); return { ok: true };
  }));

  app.get('/api/custom/:entity/:id', h(async (req) => { const c = companyOf(req); await record(c, req.params.entity, req.params.id); return customValues(db, c, req.params.entity, req.params.id); }));
  app.put('/api/custom/:entity/:id', h(async (req) => {
    const c = companyOf(req); const e = ent(req.params.entity); mustEdit(req, e.area); const rec = await record(c, req.params.entity, req.params.id);
    const fields = await customValues(db, c, req.params.entity, req.params.id); const vals = req.body?.values || {};
    const out: Record<string, unknown> = {};
    for (const f of fields) { const given = f.key in vals ? vals[f.key] : f.value; out[f.key] = cleanValue(f, given); }
    for (const k of Object.keys(vals)) if (!fields.some((f: any) => f.key === k)) throw new Bad(`No field ${k}`);
    for (const f of fields) {
      if (out[f.key] == null) await db.query('delete from custom_value where field_id = $1 and record_id = $2', [f.id, req.params.id]);
      else await db.query(`insert into custom_value (company_id, field_id, record_id, value, updated_by) values ($1,$2,$3,$4,$5) on conflict (field_id, record_id) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`,
        [c, f.id, req.params.id, JSON.stringify(out[f.key]), req.user.id]);
    }
    await audit(db, req, req.params.entity, req.params.id, 'update', null, { custom: out, record: rec.name });
    return customValues(db, c, req.params.entity, req.params.id);
  }));
  /** Records of a kind by a field's value (empty value = all with the field filled). */
  app.get('/api/custom/:entity', h(async (req) => {
    const c = companyOf(req); const e = ent(req.params.entity);
    const f = (await db.query('select id, type from custom_field where company_id = $1 and entity = $2 and key = $3', [c, req.params.entity, req.query?.field])).rows[0]; if (!f) throw new Bad('Choose the field');
    const want = req.query?.value; const q = want == null || want === '' ? null : String(want);
    return (await db.query(`select r.id, r.${e.name} as name, v.value from custom_value v join ${e.table} r on r.id = v.record_id where v.field_id = $1
      and ($2::text is null or lower(v.value #>> '{}') like '%' || lower($2) || '%') order by 2 limit 500`, [f.id, q])).rows;
  }));
}
