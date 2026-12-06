// INV-11 Kits and composite items. A kit (gift hamper, bathroom set, starter pack) is an item sold as one line with its own
// price, HSN and GST rate, made of other items. It holds no stock: selling, delivering or taking back a kit moves its
// components (lib/stockmove.ts moveStock). This screen sets the components and shows how many kits stock allows and
// what one costs.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h } from './common.ts';
import { stockValuation } from './stock.ts';

const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function registerKits(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/kits', h(async (req) => {
    const c = companyOf(req); const on = new Date().toLocaleDateString('en-CA');
    const kits = (await db.query(`select i.id, i.name, i.uqc, i.hsn, i.sale_rate::float sale_rate from item i where i.company_id = $1 and i.is_kit order by i.name`, [c])).rows;
    if (!kits.length) return [];
    const parts = (await db.query(`select k.kit_id, k.component_id item_id, i.name, i.uqc, k.qty::float qty, i.purchase_rate::float prate from item_kit k join item i on i.id = k.component_id where k.kit_id = any($1) order by i.name`, [kits.map((k: any) => k.id)])).rows;
    const stock = new Map((await stockValuation(db, c, on)).map(r => [r.item_id, r]));
    return kits.map((k: any) => {
      const comps = parts.filter((p: any) => p.kit_id === k.id).map((p: any) => { const s = stock.get(p.item_id); const rate = s && s.rate > 0 ? s.rate : p.prate || 0;
        return { item_id: p.item_id, name: p.name, uqc: p.uqc, qty: p.qty, stock: r3(s?.qty || 0), rate: r2(rate), cost: r2(rate * p.qty), makes: Math.max(0, Math.floor((s?.qty || 0) / p.qty + 1e-9)) }; });
      const cost = r2(comps.reduce((a: number, x: any) => a + x.cost, 0));
      return { ...k, components: comps, cost, can_make: comps.length ? Math.min(...comps.map((x: any) => x.makes)) : 0,
        short: comps.filter((x: any) => x.makes === Math.min(...comps.map((y: any) => y.makes))).map((x: any) => x.name),
        margin: k.sale_rate && cost ? Math.round((k.sale_rate - cost) / k.sale_rate * 1000) / 10 : null };
    });
  }));

  app.put('/api/kits/:id', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req);
    const kit = (await db.query('select id, name, is_service, is_kit, batches_on, serials_on from item where id = $1 and company_id = $2', [req.params.id, c])).rows[0];
    if (!kit) throw new Bad('No such item', 404);
    if (kit.is_service) throw new Bad(`${kit.name} is a service; a kit is a set of goods`);
    if (kit.batches_on || kit.serials_on) throw new Bad(`${kit.name} keeps batches or serial numbers; a kit cannot (its components can)`);
    const raw: any[] = Array.isArray(req.body?.components) ? req.body.components : [];
    const comps = raw.filter(x => x && x.item_id).map(x => ({ item_id: String(x.item_id), qty: r3(Number(x.qty)) }));
    if (!comps.length) throw new Bad('Add the items the kit is made of');
    if (new Set(comps.map(x => x.item_id)).size !== comps.length) throw new Bad('An item is given twice');
    if (comps.some(x => !(x.qty > 0))) throw new Bad('Give each component a quantity');
    const items = (await db.query('select id, name, is_service, is_kit from item where company_id = $1 and id = any($2::uuid[])', [c, comps.map(x => x.item_id)])).rows;
    if (items.length !== comps.length) throw new Bad('Choose items of this company');
    for (const i of items) { if (i.id === kit.id) throw new Bad('A kit cannot contain itself'); if (i.is_kit) throw new Bad(`${i.name} is itself a kit; add its components instead`); if (i.is_service) throw new Bad(`${i.name} is a service; a kit holds goods`); }
    if ((await db.query(`select 1 from stock_move where item_id = $1 limit 1`, [kit.id])).rowCount && !kit.is_kit)
      throw new Bad(`${kit.name} already has stock entries of its own; make a new item for the kit`, 409);
    if ((await db.query(`select 1 from item_kit where component_id = $1 limit 1`, [kit.id])).rowCount) throw new Bad(`${kit.name} is a component of another kit`, 409);
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const before = (await cl.query('select component_id item_id, qty::float qty from item_kit where kit_id = $1', [kit.id])).rows;
      await cl.query('update item set is_kit = true where id = $1', [kit.id]);
      await cl.query('delete from item_kit where kit_id = $1', [kit.id]);
      for (const x of comps) await cl.query('insert into item_kit (kit_id, component_id, qty) values ($1,$2,$3)', [kit.id, x.item_id, x.qty]);
      await audit(cl, req, 'item', kit.id, 'update', { kit: before }, { kit: comps });
      await cl.query('commit');
    } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    return { ok: true };
  }));

  app.delete('/api/kits/:id', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req);
    const kit = (await db.query('select id, name from item where id = $1 and company_id = $2 and is_kit', [req.params.id, c])).rows[0];
    if (!kit) throw new Bad('No such kit', 404);
    if ((await db.query(`select 1 from voucher_item vi join voucher v on v.id = vi.voucher_id where vi.item_id = $1 and v.status <> 'cancelled' limit 1`, [kit.id])).rowCount)
      throw new Bad(`${kit.name} has been billed as a kit; it stays a kit (make it inactive instead)`, 409);
    await db.query('delete from item_kit where kit_id = $1', [kit.id]); await db.query('update item set is_kit = false where id = $1', [kit.id]);
    await audit(db, req, 'item', kit.id, 'update', { is_kit: true }, { is_kit: false }); return { ok: true };
  }));
}
