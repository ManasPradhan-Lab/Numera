// MFG-01 Bill of materials (BOM1) and MFG-02 production orders (PRD1). Production is recorded as a stock journal made from a BOM (SJ01, purpose 'production').
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, str, h } from './common.ts';
import { stockValuation } from './stock.ts';

type Db = pg.Pool | pg.PoolClient;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const r2 = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000;
const today = () => new Date().toLocaleDateString('en-CA');
const KIND_NAME: Record<string, string> = { input: 'Input', byproduct: 'By-product', scrap: 'Scrap' };

export async function loadBom(db: Db, c: string, id: string) {
  const b = (await db.query(`select b.id, b.item_id, i.name item, i.uqc, b.name, b.output_qty::float output_qty, b.is_default, b.is_active, b.notes
    from bom b join item i on i.id = b.item_id where b.id = $1 and b.company_id = $2`, [id, c])).rows[0];
  if (!b) throw new Bad('No such bill of materials', 404);
  b.lines = (await db.query(`select l.line_no, l.kind, l.item_id, i.name item, i.uqc, l.qty::float qty, l.wastage_pct::float wastage_pct, l.rate::float rate,
      exists (select 1 from bom x where x.item_id = l.item_id and x.is_active and x.company_id = $2) has_bom
    from bom_line l join item i on i.id = l.item_id where l.bom_id = $1 order by l.line_no`, [id, c])).rows;
  return b;
}

/** Quantities for making `qty` of the product: inputs with wastage added, by-products and scrap scaled; stock in hand and shortage on `date`. */
export async function explode(db: Db, c: string, b: any, qty: number, date: string, godown: string | null) {
  const val = await stockValuation(db, c, date, godown);
  const all = godown ? await stockValuation(db, c, date) : val;
  const st = new Map(val.map(r => [r.item_id, r])); const rate = new Map(all.map(r => [r.item_id, r.rate]));
  const k = qty / b.output_qty;
  const consume = b.lines.filter((l: any) => l.kind === 'input').map((l: any) => {
    const need = r3(l.qty * k * (1 + l.wastage_pct / 100)); const have = st.get(l.item_id)?.qty ?? 0; const rt = rate.get(l.item_id) ?? 0;
    return { item_id: l.item_id, item: l.item, uqc: l.uqc, qty: need, in_stock: have, short: r3(Math.max(0, need - have)), rate: rt, value: r2(need * rt), has_bom: l.has_bom };
  });
  const side = b.lines.filter((l: any) => l.kind !== 'input').map((l: any) => ({ item_id: l.item_id, item: l.item, uqc: l.uqc, kind: l.kind, qty: r3(l.qty * k), fixed_rate: l.rate ?? 0, value: r2(l.qty * k * (l.rate ?? 0)) }));
  const cost = r2(consume.reduce((a: number, x: any) => a + x.value, 0)); const credit = r2(side.reduce((a: number, x: any) => a + x.value, 0));
  return { qty, consume, produce: [{ item_id: b.item_id, item: b.item, uqc: b.uqc, kind: 'main', qty: r3(qty) }, ...side],
    cost, credit, unit_cost: qty ? Math.round((cost - credit) / qty * 10000) / 10000 : 0, short: consume.filter((x: any) => x.short > 0).length };
}

/** What has been made and used against a production order, from its live production entries. */
export async function loadOrder(db: Db, c: string, id: string) {
  const o = (await db.query(`select o.id, o.number, to_char(o.date,'YYYY-MM-DD') date, to_char(o.due_date,'YYYY-MM-DD') due_date, o.bom_id, b.name bom, o.item_id, i.name item, i.uqc,
      o.qty::float qty, o.status, o.narration, o.close_reason from production_order o join bom b on b.id = o.bom_id join item i on i.id = o.item_id where o.id = $1 and o.company_id = $2`, [id, c])).rows[0];
  if (!o) throw new Bad('No such production order', 404);
  o.entries = (await db.query(`select id, number, to_char(date,'YYYY-MM-DD') date, lines from stock_doc where production_order_id = $1 and status = 'posted' and kind = 'journal' order by date, number`, [o.id])).rows;
  const used = new Map<string, number>(); let made = 0, value = 0;
  for (const e of o.entries) for (const l of e.lines) {
    const base = r3(l.qty * (l.factor || 1));
    if (l.side === 'consume') used.set(l.item_id, r3((used.get(l.item_id) || 0) + base));
    else if (l.item_id === o.item_id && !l.fixed) { made = r3(made + base); value = r2(value + l.value); }
  }
  const bom = await loadBom(db, c, o.bom_id);
  const plan = await explode(db, c, bom, o.qty, today(), null);
  o.materials = plan.consume.map((x: any) => ({ item_id: x.item_id, item: x.item, uqc: x.uqc, planned: x.qty, used: used.get(x.item_id) || 0, in_stock: x.in_stock,
    to_issue: r3(Math.max(0, x.qty * Math.max(0, o.qty - made) / o.qty)) }));
  for (const [item_id, q] of used) if (!o.materials.some((m: any) => m.item_id === item_id)) {
    const n = (await db.query('select name, uqc from item where id = $1', [item_id])).rows[0];
    o.materials.push({ item_id, item: n.name, uqc: n.uqc, planned: 0, used: q, in_stock: null, to_issue: 0 });
  }
  o.produced = made; o.pending = r3(Math.max(0, o.qty - made)); o.produced_value = value; o.unit_cost = made ? Math.round(value / made * 10000) / 10000 : null;
  o.state = o.status === 'cancelled' ? 'Cancelled' : o.status === 'closed' ? 'Closed' : made >= o.qty - 0.0005 ? 'Completed' : made > 0 ? 'Part done' : 'Open';
  return o;
}

export function registerManufacturing(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/boms', h(async (req) => {
    const c = companyOf(req); const ids = (await db.query('select id from bom where company_id = $1 order by name', [c])).rows;
    const out = []; for (const r of ids) { const b = await loadBom(db, c, r.id); const x = await explode(db, c, b, b.output_qty, today(), null); out.push({ ...b, unit_cost: x.unit_cost }); }
    return out;
  }));
  app.get('/api/boms/:id', h(async (req) => loadBom(db, companyOf(req), req.params.id)));
  app.get('/api/boms/:id/explode', h(async (req) => {
    const c = companyOf(req); const b = await loadBom(db, c, req.params.id); const q = Number(req.query?.qty ?? b.output_qty);
    if (!(q > 0)) throw new Bad('Enter the quantity to make');
    return explode(db, c, b, q, isDate(req.query?.date) ? req.query.date : today(), req.query?.godown || null);
  }));

  const saveBom = async (req: any, id: string | null) => {
    mustEdit(req, 'inv'); const c = companyOf(req); const b = req.body || {};
    const name = str(b.name, 80); if (!name) throw new Bad('Name the bill of materials');
    const it = (await db.query('select id, name, is_service from item where id = $1 and company_id = $2', [b.item_id, c])).rows[0];
    if (!it || it.is_service) throw new Bad('Choose the stock item this makes');
    const out = Number(b.output_qty); if (!(out > 0)) throw new Bad('Enter the quantity this recipe makes');
    const raw = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l && l.item_id);
    if (!raw.some((l: any) => (l.kind || 'input') === 'input')) throw new Bad('Add at least one input');
    const lines: any[] = []; const seen = new Set<string>();
    for (const [i, l] of raw.entries()) {
      const kind = l.kind || 'input'; if (!KIND_NAME[kind]) throw new Bad(`Line ${i + 1}: choose input, by-product or scrap`);
      const li = (await db.query('select id, name, is_service from item where id = $1 and company_id = $2', [l.item_id, c])).rows[0];
      if (!li || li.is_service) throw new Bad(`Line ${i + 1}: choose a stock item`);
      if (li.id === it.id) throw new Bad(`Line ${i + 1}: ${it.name} cannot go into its own recipe`);
      if (seen.has(kind + li.id)) throw new Bad(`Line ${i + 1}: ${li.name} is listed twice`); seen.add(kind + li.id);
      const qty = Number(l.qty); if (!(qty > 0)) throw new Bad(`Line ${i + 1}: enter the quantity of ${li.name}`);
      const w = kind === 'input' ? Number(l.wastage_pct || 0) : 0; if (!(w >= 0 && w < 100)) throw new Bad(`Line ${i + 1}: wastage must be from 0 to 99%`);
      const rate = kind === 'input' ? null : Number(l.rate || 0); if (rate != null && !(rate >= 0)) throw new Bad(`Line ${i + 1}: the rate cannot be below nil`);
      lines.push({ kind, item_id: li.id, qty: r3(qty), w, rate });
    }
    const cl = await db.connect();
    try {
      await cl.query('begin');
      if (b.is_default) await cl.query('update bom set is_default = false where item_id = $1 and company_id = $2 and id is distinct from $3', [it.id, c, id]);
      let bid = id; const fields = [name, it.id, r3(out), !!b.is_default, b.is_active !== false, str(b.notes, 300) || null];
      if (id) {
        const old = (await cl.query('select id from bom where id = $1 and company_id = $2', [id, c])).rows[0]; if (!old) throw new Bad('No such bill of materials', 404);
        await cl.query('update bom set name = $2, item_id = $3, output_qty = $4, is_default = $5, is_active = $6, notes = $7 where id = $1', [id, ...fields]);
        await cl.query('delete from bom_line where bom_id = $1', [id]);
      } else bid = (await cl.query('insert into bom (company_id, name, item_id, output_qty, is_default, is_active, notes, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id', [c, ...fields, req.user.id])).rows[0].id;
      for (const [i, l] of lines.entries()) await cl.query('insert into bom_line (bom_id, line_no, kind, item_id, qty, wastage_pct, rate) values ($1,$2,$3,$4,$5,$6,$7)', [bid, i + 1, l.kind, l.item_id, l.qty, l.w, l.rate]);
      await audit(cl, req, 'bom', bid!, id ? 'update' : 'insert', null, { name, item: it.name, output_qty: out, lines: lines.length });
      await cl.query('commit');
      return loadBom(db, c, bid!);
    } catch (e: any) { await cl.query('rollback').catch(() => {}); if (e.code === '23505') throw new Bad('A bill of materials with this name already exists'); throw e; } finally { cl.release(); }
  };
  app.post('/api/boms', h(async (req) => saveBom(req, null)));
  app.put('/api/boms/:id', h(async (req) => saveBom(req, req.params.id)));

  app.get('/api/production-orders', h(async (req) => {
    const c = companyOf(req); const ids = (await db.query('select id from production_order where company_id = $1 order by date desc, number desc limit 200', [c])).rows;
    const out = []; for (const r of ids) { const o = await loadOrder(db, c, r.id); out.push({ id: o.id, number: o.number, date: o.date, due_date: o.due_date, item: o.item, uqc: o.uqc, bom: o.bom, qty: o.qty, produced: o.produced, pending: o.pending, state: o.state }); }
    return out;
  }));
  app.get('/api/production-orders/:id', h(async (req) => loadOrder(db, companyOf(req), req.params.id)));
  app.post('/api/production-orders', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req); const b = req.body || {};
    if (!isDate(b.date)) throw new Bad('Enter the date');
    if (b.due_date && (!isDate(b.due_date) || b.due_date < b.date)) throw new Bad('The due date must be on or after the order date');
    const bom = (await db.query('select id, item_id, is_active, name from bom where id = $1 and company_id = $2', [b.bom_id, c])).rows[0];
    if (!bom) throw new Bad('Choose the bill of materials'); if (!bom.is_active) throw new Bad(`${bom.name} is inactive`);
    const qty = Number(b.qty); if (!(qty > 0)) throw new Bad('Enter the quantity to make');
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const fy = (await cl.query(`select to_char(starts_on,'YY') || '-' || to_char(ends_on,'YY') tag from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, b.date])).rows[0];
      if (!fy) throw new Bad('The date is outside every financial year of this company');
      await cl.query('select pg_advisory_xact_lock(hashtext($1))', [c + 'production_order']);
      const pre = `PRD/${fy.tag}/`;
      const n = +(await cl.query(`select coalesce(max(substring(number from '([0-9]+)$')::int), 0) n from production_order where company_id = $1 and number like $2`, [c, pre + '%'])).rows[0].n;
      const number = pre + String(n + 1).padStart(4, '0');
      const o = (await cl.query(`insert into production_order (company_id, number, date, due_date, bom_id, item_id, qty, narration, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
        [c, number, b.date, b.due_date || null, bom.id, bom.item_id, r3(qty), str(b.narration, 300) || null, req.user.id])).rows[0];
      await audit(cl, req, 'production_order', o.id, 'insert', null, { number, bom: bom.name, qty });
      await cl.query('commit');
      return { id: o.id, number };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
  }));
  /** Close: nothing more will be made against it. Cancel: only while nothing has been produced against it. */
  for (const act of ['close', 'cancel'] as const) app.post(`/api/production-orders/:id/${act}`, h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req); const o = await loadOrder(db, c, req.params.id);
    if (o.status !== 'open') throw new Bad(`${o.number} is already ${o.status}`, 409);
    if (act === 'cancel' && o.entries.length) throw new Bad(`${o.number} has production entries (${o.entries.map((e: any) => e.number).join(', ')}); cancel those first or close the order`, 409);
    const reason = str(req.body?.reason, 300); if (!reason) throw new Bad('Give a reason');
    await db.query(`update production_order set status = $2, close_reason = $3 where id = $1`, [o.id, act === 'close' ? 'closed' : 'cancelled', reason]);
    await audit(db, req, 'production_order', o.id, act, { status: 'open' }, { status: act === 'close' ? 'closed' : 'cancelled', reason });
    return { ok: true };
  }));
}
