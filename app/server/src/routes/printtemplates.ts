// SAL-11 Invoice print templates (PT01): layout choices, logo and signature image, footer and terms, a default template
// and templates chosen for particular customers. The printed invoice and the invoice PDF (emailed or signed) both use them.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str } from './common.ts';
import { normLayout, DEFAULT_LAYOUT, type Layout } from '../../../shared/printlayout.ts';

const MAX_IMG = 300 * 1024;
const WHICH = ['logo', 'signature'] as const;
const isUuid = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f-]{36}$/i.test(s);

/** The image type from its first bytes: only PNG and JPEG are kept (they are what a PDF can carry). */
export function imageType(b: Buffer): 'image/png' | 'image/jpeg' | null {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  return null;
}

export type Template = { id: string | null; name: string; layout: Layout; logo: Buffer | null; logo_type: string | null; signature: Buffer | null; signature_type: string | null };

/** The template for an invoice: the customer's own, else the company default, else the built-in layout. */
export async function templateFor(db: pg.Pool | pg.PoolClient, c: string, voucherId: string | null, pick?: string | null): Promise<Template> {
  const cols = 'id, name, layout, logo, logo_type, signature, signature_type';
  let t = isUuid(pick) ? (await db.query(`select ${cols} from print_template where company_id = $1 and id = $2`, [c, pick])).rows[0] : null;
  // PRN-01: a quotation, order or challan (trade_doc) follows its party's template too.
  if (!t && voucherId) t = (await db.query(`select ${cols.split(', ').map(x => 't.' + x).join(', ')} from (select party_ledger_id, company_id from voucher where id = $1
      union all select party_ledger_id, company_id from trade_doc where id = $1) v join print_template_party p on p.ledger_id = v.party_ledger_id
    join print_template t on t.id = p.template_id where v.company_id = $2 limit 1`, [voucherId, c])).rows[0];
  if (!t) t = (await db.query(`select ${cols} from print_template where company_id = $1 and is_default`, [c])).rows[0];
  if (!t) return { id: null, name: 'Standard', layout: DEFAULT_LAYOUT, logo: null, logo_type: null, signature: null, signature_type: null };
  return { ...t, layout: normLayout(t.layout) };
}

export function registerPrintTemplates(app: FastifyInstance, db: pg.Pool) {
  const one = async (c: string, id: string) => {
    if (!isUuid(id)) throw new Bad('No such template', 404);
    const t = (await db.query('select id, name from print_template where company_id = $1 and id = $2', [c, id])).rows[0];
    if (!t) throw new Bad('No such template', 404); return t;
  };
  const list = async (c: string) => (await db.query(`select t.id, t.name, t.is_default, t.layout, t.logo is not null has_logo, t.signature is not null has_signature,
      to_char(t.updated_at,'YYYY-MM-DD HH24:MI') updated,
      coalesce((select json_agg(json_build_object('id', l.id, 'name', l.name) order by l.name) from print_template_party p join ledger l on l.id = p.ledger_id where p.template_id = t.id), '[]') parties
    from print_template t where t.company_id = $1 order by t.is_default desc, t.name`, [c])).rows.map((r: any) => ({ ...r, layout: normLayout(r.layout) }));
  /** Customers given this template (a customer has one template at most: giving it here takes it from another). */
  const setParties = async (cx: pg.PoolClient, c: string, id: string, parties: unknown) => {
    if (!Array.isArray(parties)) return;
    const ids = [...new Set(parties.filter(isUuid))].slice(0, 500);
    const ok = (await cx.query(`select l.id from ledger l where l.company_id = $1 and l.id = any($2::uuid[])`, [c, ids])).rows.map((r: any) => r.id);
    if (ok.length !== ids.length) throw new Bad('A chosen customer is not in this company');
    await cx.query('delete from print_template_party where template_id = $1', [id]);
    for (const l of ok) await cx.query(`insert into print_template_party (ledger_id, template_id, company_id) values ($1,$2,$3) on conflict (ledger_id) do update set template_id = excluded.template_id`, [l, id, c]);
  };
  const save = async (req: any, id: string | null) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const b = req.body || {};
    const name = str(b.name, 60); if (!name) throw new Bad('Give the template a name');
    const layout = normLayout(b.layout);
    const cx = await db.connect();
    try {
      await cx.query('begin');
      if (id) await one(c, id);
      const dup = (await cx.query('select id from print_template where company_id = $1 and lower(name) = lower($2) and id is distinct from $3', [c, name, id])).rows[0];
      if (dup) throw new Bad('Another template already has this name');
      const first = !(await cx.query('select 1 from print_template where company_id = $1', [c])).rowCount;
      const makeDefault = b.is_default === true || (first && !id);
      if (makeDefault) await cx.query('update print_template set is_default = false where company_id = $1 and is_default', [c]);
      const row = id
        ? (await cx.query(`update print_template set name = $3, layout = $4, is_default = case when $5 then true else is_default end, updated_at = now() where id = $1 and company_id = $2 returning id`, [id, c, name, layout, makeDefault])).rows[0]
        : (await cx.query(`insert into print_template (company_id, name, layout, is_default, created_by) values ($1,$2,$3,$4,$5) returning id`, [c, name, layout, makeDefault, req.user.id])).rows[0];
      await setParties(cx, c, row.id, b.parties);
      await audit(cx, req, 'print_template', row.id, id ? 'update' : 'insert', null, { name, layout, is_default: makeDefault });
      await cx.query('commit');
      return (await list(c)).find((t: any) => t.id === row.id);
    } catch (e) { await cx.query('rollback'); throw e; } finally { cx.release(); }
  };

  app.get('/api/print-templates', h(async (req) => ({ templates: await list(companyOf(req)), standard: DEFAULT_LAYOUT })));
  app.post('/api/print-templates', h(async (req) => save(req, null)));
  app.put('/api/print-templates/:id', h(async (req) => save(req, req.params.id)));
  app.delete('/api/print-templates/:id', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const t = await one(c, req.params.id);
    const was = (await db.query('delete from print_template where id = $1 returning is_default', [t.id])).rows[0];
    // The oldest remaining template becomes the default, so invoices keep a designed look.
    if (was?.is_default) await db.query(`update print_template set is_default = true where id = (select id from print_template where company_id = $1 order by created_at limit 1)`, [c]);
    await audit(db, req, 'print_template', t.id, 'delete', { name: t.name }, null); return { ok: true };
  }));

  /** The template a given invoice prints with (the customer's own, else the default). */
  app.get('/api/print-templates/for/:voucher', h(async (req) => {
    const c = companyOf(req); if (!isUuid(req.params.voucher)) throw new Bad('No such invoice', 404);
    const t = await templateFor(db, c, req.params.voucher);
    return { id: t.id, name: t.name, layout: t.layout, has_logo: !!t.logo, has_signature: !!t.signature };
  }));

  app.put('/api/print-templates/:id/:which', { bodyLimit: 2 * 1024 * 1024 }, h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const t = await one(c, req.params.id);
    const which = req.params.which; if (!(WHICH as readonly string[]).includes(which)) throw new Bad('Choose logo or signature', 404);
    const buf = Buffer.from(String(req.body?.file || ''), 'base64'); if (!buf.length) throw new Bad('Choose a PNG or JPEG picture');
    if (buf.length > MAX_IMG) throw new Bad('The picture is larger than 300 KB; make it smaller');
    const type = imageType(buf); if (!type) throw new Bad('Only PNG or JPEG pictures can go on the invoice');
    await db.query(`update print_template set ${which} = $2, ${which}_type = $3, updated_at = now() where id = $1`, [t.id, buf, type]);
    await audit(db, req, 'print_template', t.id, 'update', null, { [which]: `${type}, ${buf.length} bytes` });
    return { ok: true };
  }));
  app.delete('/api/print-templates/:id/:which', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const t = await one(c, req.params.id);
    const which = req.params.which; if (!(WHICH as readonly string[]).includes(which)) throw new Bad('Choose logo or signature', 404);
    await db.query(`update print_template set ${which} = null, ${which}_type = null, updated_at = now() where id = $1`, [t.id]);
    await audit(db, req, 'print_template', t.id, 'update', null, { [which]: null }); return { ok: true };
  }));
  app.get('/api/print-templates/:id/:which', h(async (req, reply) => {
    const c = companyOf(req); const which = req.params.which; if (!(WHICH as readonly string[]).includes(which) || !isUuid(req.params.id)) throw new Bad('No such picture', 404);
    const r = (await db.query(`select ${which} img, ${which}_type type from print_template where company_id = $1 and id = $2`, [c, req.params.id])).rows[0];
    if (!r?.img) throw new Bad('No picture kept', 404);
    reply.header('content-type', r.type).header('cache-control', 'private, no-cache').header('x-content-type-options', 'nosniff');
    return r.img;
  }));
}
