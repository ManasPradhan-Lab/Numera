// Releasing a BOM revision: the earlier released revision is superseded, the part takes the new revision letter, and, when the
// Manufacturing module is on and every part has a stock item, the revision becomes the default manufacturing BOM of the item.
// Open production orders that have nothing made yet can be moved to it. Used by a direct first release and by a change order.
import { Bad, audit, todayIst } from '../routes/common.ts';
import { moduleOn } from '../lib/console.ts';
import { loadBom, childMap, type Db } from './common.ts';
import { makesLoop } from './core.ts';

export async function checkBom(db: Db, c: string, b: any) {
  if (!b.lines.length) throw new Bad(`Rev ${b.rev} has no parts`);
  const obs = b.lines.filter((l: any) => l.lifecycle === 'obsolete'); if (obs.length) throw new Bad(`Obsolete parts are in rev ${b.rev}: ${obs.map((l: any) => l.number).join(', ')}`);
  const kids = await childMap(db, c);
  for (const l of b.lines) if (l.part_id === b.part_id || makesLoop(b.part_id, l.part_id, kids)) throw new Bad(`${l.number} contains ${b.part_number}: that would make a loop`);
}

export async function releaseBom(cl: Db, req: any, c: string, bomId: string, o: { eco_id?: string | null; moveOrders?: boolean; lifecycle?: string | null } = {}) {
  const b = await loadBom(cl, c, bomId); await checkBom(cl, c, b);
  const on = todayIst(); const notes: string[] = []; const old = (await cl.query(`select id, rev, mfg_bom_id from plm_bom where part_id = $1 and status = 'released'`, [b.part_id])).rows[0];
  if (old) await cl.query(`update plm_bom set status = 'superseded' where id = $1`, [old.id]);
  await cl.query(`update plm_bom set status = 'released', released_on = $2, eco_id = coalesce($3, eco_id) where id = $1`, [b.id, on, o.eco_id ?? null]);
  await cl.query(`update plm_part set revision = $2, lifecycle = coalesce($3, lifecycle), updated_at = now() where id = $1`, [b.part_id, b.rev, o.lifecycle ?? null]);
  const life = (await cl.query(`select lifecycle from plm_part where id = $1`, [b.part_id])).rows[0].lifecycle;
  await cl.query(`insert into plm_part_rev (part_id, rev, lifecycle, eco_id, on_date, note, by_user) values ($1,$2,$3,$4,$5,$6,$7)`, [b.part_id, b.rev, life, o.eco_id ?? null, on, `BOM rev ${b.rev} released`, req.user.id]);
  let mfg: { id: string; name: string } | null = null; const moved: string[] = [];
  if (!(await moduleOn(cl, c, 'manufacturing'))) notes.push('Manufacturing is not switched on: the BOM is kept in PLM only');
  else if (!b.part_item_id) notes.push(`${b.part_number} has no stock item: link one to send BOMs to manufacturing`);
  else {
    const noItem = b.lines.filter((l: any) => !l.item_id);
    const items = (await cl.query(`select id, is_service from item where id = any($1)`, [[b.part_item_id, ...b.lines.map((l: any) => l.item_id).filter(Boolean)]])).rows;
    const svc = items.filter((i: any) => i.is_service).length;
    if (noItem.length) notes.push(`Not sent to manufacturing: ${noItem.map((l: any) => l.number).join(', ')} ${noItem.length > 1 ? 'have' : 'has'} no stock item`);
    else if (svc) notes.push('Not sent to manufacturing: a part is linked to a service item');
    else {
      const seen = new Map<string, any>(); for (const l of b.lines) { const x = seen.get(l.item_id); if (x) { x.qty += l.qty; } else seen.set(l.item_id, { ...l }); }
      let name = `${b.part_number} Rev ${b.rev}`.slice(0, 80);
      if ((await cl.query(`select 1 from bom where company_id = $1 and name = $2`, [c, name])).rowCount) name = `${name} (${on})`.slice(0, 80);
      await cl.query(`update bom set is_default = false where item_id = $1 and company_id = $2`, [b.part_item_id, c]);
      const id = (await cl.query(`insert into bom (company_id, item_id, name, output_qty, is_default, is_active, notes, created_by) values ($1,$2,$3,$4,true,true,$5,$6) returning id`,
        [c, b.part_item_id, name, b.output_qty, `From PLM rev ${b.rev}${o.eco_id ? ' by change order' : ''}`, req.user.id])).rows[0].id;
      let n = 0; for (const l of seen.values()) await cl.query(`insert into bom_line (bom_id, line_no, kind, item_id, qty, wastage_pct) values ($1,$2,'input',$3,$4,$5)`, [id, ++n, l.item_id, Math.round(l.qty * 1000) / 1000 || 0.001, l.wastage_pct]);
      await cl.query(`update plm_bom set mfg_bom_id = $2 where id = $1`, [b.id, id]); mfg = { id, name };
      await audit(cl, req, 'bom', id, 'insert', null, { name, from: 'plm', rev: b.rev });
      if (o.moveOrders) {
        const os = (await cl.query(`select o.id, o.number from production_order o where o.company_id = $1 and o.item_id = $2 and o.status = 'open' and o.bom_id <> $3
          and not exists (select 1 from stock_doc d where d.production_order_id = o.id and d.status = 'posted')`, [c, b.part_item_id, id])).rows;
        for (const x of os) { await cl.query(`update production_order set bom_id = $2 where id = $1`, [x.id, id]); moved.push(x.number); }
        if (moved.length) await audit(cl, req, 'production_order', os[0].id, 'update', null, { moved_to_bom: name, orders: moved });
      }
    }
  }
  await audit(cl, req, 'plm_bom', b.id, 'update', { status: b.status, superseded: old?.rev ?? null }, { status: 'released', rev: b.rev, eco: o.eco_id ?? null });
  return { rev: b.rev, superseded: old?.rev ?? null, mfg_bom: mfg?.name ?? null, moved_orders: moved, notes };
}
