// AI-13 Margin guard: the selling price of each item on a sale, after line discount and any scheme (free goods count
// at nil), against its cost on that date (the item's own valuation method: weighted average, FIFO, last purchase or
// standard). Flags a sale below cost, or below the item's (or company's) minimum margin on the selling price.
import type pg from 'pg';
import { Bad } from '../routes/common.ts';
import { setting } from '../routes/settings.ts';
import { stockValuation } from '../routes/stock.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
export type MarginRow = { item_id: string; name: string; uqc: string; qty: number; sell: number; cost: number; margin: number; min: number; level: 'below_cost' | 'below_min'; loss: number };

/** Cost of one base unit of each item on a date; items with no stock history use the purchase rate. */
export async function costOn(db: Db, c: string, date: string, cache?: Map<string, Map<string, number>>) {
  const hit = cache?.get(date); if (hit) return hit;
  const m = new Map<string, number>();
  for (const r of await stockValuation(db, c, date)) if (r.rate > 0) m.set(r.item_id, r.rate);
  cache?.set(date, m); return m;
}

/** Lines of one sale: item, base quantity (qty × factor) and taxable value. Lines of the same item are taken together, so free goods lower the price. */
export async function marginOf(db: Db, c: string, date: string, lines: { item_id: string; qty: number; taxable: number }[], cache?: Map<string, Map<string, number>>): Promise<MarginRow[]> {
  const by = new Map<string, { qty: number; taxable: number }>();
  for (const l of lines) { const x = by.get(l.item_id) || { qty: 0, taxable: 0 }; x.qty += l.qty; x.taxable += l.taxable; by.set(l.item_id, x); }
  if (!by.size) return [];
  const items = (await db.query(`select id, name, uqc, is_service, purchase_rate::float prate, min_margin::float min_margin from item where company_id = $1 and id = any($2)`, [c, [...by.keys()]])).rows;
  const goods = items.filter((i: any) => !i.is_service); if (!goods.length) return [];
  const cost = new Map(await costOn(db, c, date, cache));
  // INV-11: a kit costs what its components cost.
  for (const k of (await db.query(`select k.kit_id, sum(k.qty * coalesce(i.purchase_rate, 0))::float pr, json_agg(json_build_object('id', k.component_id, 'q', k.qty::float, 'pr', i.purchase_rate::float)) parts
      from item_kit k join item i on i.id = k.component_id where k.kit_id = any($1) group by k.kit_id`, [[...by.keys()]])).rows)
    cost.set(k.kit_id, r2(k.parts.reduce((a: number, p: any) => a + (cost.get(p.id) ?? p.pr ?? 0) * p.q, 0)));
  const dflt = Number(await setting(db, c, 'sales.min_margin')) || 0;
  const out: MarginRow[] = [];
  for (const it of goods) {
    const x = by.get(it.id)!; if (!(x.qty > 0)) continue;
    const unit = cost.get(it.id) ?? (it.prate || 0); if (!(unit > 0)) continue;     // cost not known: nothing to compare
    const sell = x.taxable / x.qty; const margin = sell > 0 ? (sell - unit) / sell * 100 : -100; const min = it.min_margin ?? dflt;
    const level = sell < unit - 0.005 ? 'below_cost' : min > 0 && margin < min - 0.005 ? 'below_min' : null;
    if (level) out.push({ item_id: it.id, name: it.name, uqc: it.uqc, qty: x.qty, sell: r2(sell), cost: r2(unit), margin: Math.round(margin * 10) / 10, min, level, loss: r2(Math.max(0, unit - sell) * x.qty) });
  }
  return out;
}

export const marginText = (rows: MarginRow[]) => rows.map(r => `${r.name} at ₹${r.sell.toFixed(2)} a ${r.uqc} against cost ₹${r.cost.toFixed(2)} (${r.level === 'below_cost' ? 'below cost' : `margin ${r.margin}%, minimum ${r.min}%`})`).join('; ');

/** On saving a sale: nothing, a warning, or a refusal the owner can override, per the sales.below_margin setting. */
export async function marginCheck(db: Db, c: string, req: any, date: string, lines: any[], allow: boolean) {
  const mode = String(await setting(db, c, 'sales.below_margin') ?? 'warn').replace(/"/g, '');
  if (mode === 'allow') return null;
  const rows = await marginOf(db, c, date, lines.map((l: any) => ({ item_id: l.item.id, qty: l.qty * (l.factor || 1), taxable: l.taxable })));
  if (!rows.length) return null;
  const msg = 'Below cost or minimum margin: ' + marginText(rows);
  if (mode === 'warn' || (allow && req.user?.role === 'owner')) return msg;
  throw new Bad(msg + (req.user?.role === 'owner' ? '. Tick "Allow below margin" to go ahead' : '. Ask the owner to allow it'), 409);
}
