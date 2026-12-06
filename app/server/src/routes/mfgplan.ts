// MFG-05 Scrap and by-products register, MFG-06 Material planning (MRP), MFG-08 Product costing.
// Built on the bills of materials, production orders and production entries (stock journals made from a BOM).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h } from './common.ts';
import { stockValuation } from './stock.ts';
import { loadBom, explode, loadOrder } from './manufacturing.ts';
import { pendingLines } from './orders.ts';

const r2 = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const today = () => new Date().toLocaleDateString('en-CA');
type Db = pg.Pool | pg.PoolClient;

const entries = (db: Db, c: string, from: string, to: string) => db.query(`select d.id, d.number, to_char(d.date,'YYYY-MM-DD') date, d.lines, coalesce(d.extra_cost, 0)::float extra, d.bom_id
  from stock_doc d where d.company_id = $1 and d.kind = 'journal' and d.purpose = 'production' and d.status = 'posted' and d.date between $2 and $3 order by d.date, d.number`, [c, from, to]).then(r => r.rows);

/** MFG-08: actual cost per unit of each product made in the period, against its standard (default BOM at today's rates). */
export async function productCosting(db: Db, c: string, from: string, to: string) {
  const by = new Map<string, any>();
  for (const e of await entries(db, c, from, to)) {
    const cons = e.lines.filter((l: any) => l.side === 'consume'); const prod = e.lines.filter((l: any) => l.side === 'produce');
    const main = prod.filter((l: any) => !l.fixed); const side = prod.filter((l: any) => l.fixed);
    const material = r2(cons.reduce((a: number, l: any) => a + (l.value || 0), 0)); const credit = r2(side.reduce((a: number, l: any) => a + (l.value || 0), 0));
    const mainValue = r2(main.reduce((a: number, l: any) => a + (l.value || 0), 0)) || 1;
    for (const m of main) {   // costs shared between main products as their values were
      const k = (m.value || 0) / mainValue; const x = by.get(m.item_id) || { item_id: m.item_id, item: m.item, uqc: m.uqc, qty: 0, material: 0, extra: 0, credit: 0, total: 0, entries: 0 };
      x.qty = r3(x.qty + m.qty * (m.factor || 1)); x.material = r2(x.material + material * k); x.extra = r2(x.extra + e.extra * k); x.credit = r2(x.credit + credit * k); x.total = r2(x.total + (m.value || 0)); x.entries++;
      by.set(m.item_id, x);
    }
  }
  const out = [];
  for (const x of by.values()) {
    const uqc = (await db.query('select uqc from item where id = $1', [x.item_id])).rows[0]?.uqc; x.uqc = uqc;
    const unit = x.qty ? Math.round(x.total / x.qty * 100) / 100 : 0;
    const bid = (await db.query('select id from bom where item_id = $1 and company_id = $2 and is_active order by is_default desc, created_at limit 1', [x.item_id, c])).rows[0]?.id;
    let standard: number | null = null;
    if (bid) { const b = await loadBom(db, c, bid); standard = (await explode(db, c, b, b.output_qty, today(), null)).unit_cost; }
    out.push({ ...x, unit, per_unit: { material: x.qty ? r2(x.material / x.qty) : 0, extra: x.qty ? r2(x.extra / x.qty) : 0, credit: x.qty ? r2(x.credit / x.qty) : 0 },
      standard, variance: standard ? Math.round((unit - standard) / standard * 1000) / 10 : null });
  }
  return out.sort((a, b) => a.item.localeCompare(b.item));
}

/** MFG-05: scrap and by-products made in the period (at their set rate), sold in the period, and in stock now. */
export async function scrapRegister(db: Db, c: string, from: string, to: string) {
  const by = new Map<string, any>();
  for (const e of await entries(db, c, from, to)) for (const l of e.lines.filter((l: any) => l.side === 'produce' && l.fixed)) {
    const x = by.get(l.item_id) || { item_id: l.item_id, item: l.item, made: 0, made_value: 0, sold: 0, sold_value: 0, from: new Set<string>() };
    x.made = r3(x.made + l.qty * (l.factor || 1)); x.made_value = r2(x.made_value + (l.value || 0)); by.set(l.item_id, x);
  }
  // items that are scrap or by-products in any BOM, even if none was made in the period
  for (const r of (await db.query(`select distinct bl.item_id, i.name, bl.kind from bom_line bl join bom b on b.id = bl.bom_id join item i on i.id = bl.item_id where b.company_id = $1 and bl.kind <> 'input'`, [c])).rows) {
    const x = by.get(r.item_id) || { item_id: r.item_id, item: r.name, made: 0, made_value: 0, sold: 0, sold_value: 0 }; x.kind = r.kind; by.set(r.item_id, x); }
  if (!by.size) return [];
  const sold = (await db.query(`select vi.item_id, sum(vi.qty * vi.factor)::float q, sum(vi.taxable)::float t from voucher_item vi join voucher v on v.id = vi.voucher_id join voucher_type vt on vt.id = v.voucher_type_id
    where v.company_id = $1 and vt.base_type = 'sales' and v.status = 'posted' and v.date between $2 and $3 and vi.item_id = any($4::uuid[]) group by 1`, [c, from, to, [...by.keys()]])).rows;
  const st = new Map((await stockValuation(db, c, to)).map(r => [r.item_id, r]));
  return [...by.values()].map((x: any) => { const s = sold.find((y: any) => y.item_id === x.item_id); const k = st.get(x.item_id);
    return { item_id: x.item_id, item: x.item, kind: x.kind || 'scrap', made: x.made, made_value: x.made_value, sold: r3(s?.q || 0), sold_value: r2(s?.t || 0),
      realised: s?.q && x.made_value && x.made ? Math.round(((s.t / s.q) - (x.made_value / x.made)) * 100) / 100 : null, in_stock: r3(k?.qty || 0), stock_value: r2(k?.value || 0) }; })
    .sort((a, b) => a.item.localeCompare(b.item));
}

/** MFG-06: what to make (open sales orders less stock and production in hand) and what to buy (materials for that and for open production orders, less stock and open purchase orders). */
export async function mrp(db: Db, c: string, on: string) {
  const st = new Map((await stockValuation(db, c, on)).map(r => [r.item_id, r]));
  const demand = new Map<string, { item_id: string; item: string; qty: number; orders: string[] }>();
  for (const l of await pendingLines(db, c, 'delivery_challan', null)) {
    const base = r3(l.left * (Number(l.factor) || 1)); const x = demand.get(l.item_id) || { item_id: l.item_id, item: l.item, qty: 0, orders: [] as string[] };
    x.qty = r3(x.qty + base); if (!x.orders.includes(l.doc_number)) x.orders.push(l.doc_number); demand.set(l.item_id, x);
  }
  // open production orders: still to make, and the materials they still need
  const openPo = (await db.query(`select id from production_order where company_id = $1 and status = 'open'`, [c])).rows;
  const inMaking = new Map<string, number>(); const matNeed = new Map<string, { item: string; uqc: string; qty: number; for: string[] }>();
  const addMat = (x: any, q: number, why: string) => { const m = matNeed.get(x.item_id) || { item: x.item, uqc: x.uqc, qty: 0, for: [] as string[] }; m.qty = r3(m.qty + q); if (!m.for.includes(why)) m.for.push(why); matNeed.set(x.item_id, m); };
  for (const p of openPo) {
    const o = await loadOrder(db, c, p.id); const left = r3(o.pending || 0);
    if (!(left > 0)) continue;
    inMaking.set(o.item_id, r3((inMaking.get(o.item_id) || 0) + left));
    const b = await loadBom(db, c, o.bom_id); for (const x of (await explode(db, c, b, left, on, null)).consume) addMat(x, x.qty, o.number);
  }
  const make: any[] = [];
  for (const d of demand.values()) {
    const bid = (await db.query('select id from bom where item_id = $1 and company_id = $2 and is_active order by is_default desc, created_at limit 1', [d.item_id, c])).rows[0]?.id;
    const have = st.get(d.item_id)?.qty || 0; const making = inMaking.get(d.item_id) || 0; const net = r3(Math.max(0, d.qty - have - making));
    make.push({ item_id: d.item_id, item: d.item, ordered: d.qty, orders: d.orders, in_stock: r3(have), in_production: making, to_make: bid ? net : 0, to_buy: bid ? 0 : net, bom_id: bid || null });
    if (bid && net > 0) { const b = await loadBom(db, c, bid); for (const x of (await explode(db, c, b, net, on, null)).consume) addMat(x, x.qty, 'Plan: ' + d.item); }
  }
  // goods on order from suppliers
  const onOrder = new Map<string, number>();
  for (const l of await pendingLines(db, c, 'goods_receipt', null)) onOrder.set(l.item_id, r3((onOrder.get(l.item_id) || 0) + l.left * (Number(l.factor) || 1)));
  const buy = [...matNeed.entries()].map(([item_id, m]) => { const have = st.get(item_id)?.qty || 0; const ord = onOrder.get(item_id) || 0;
    return { item_id, item: m.item, uqc: m.uqc, needed: m.qty, for: m.for, in_stock: r3(have), on_order: r3(ord), to_buy: r3(Math.max(0, m.qty - have - ord)), rate: r2(st.get(item_id)?.rate || 0) }; });
  // finished goods with no BOM that orders need are bought too
  for (const m of make.filter(x => x.to_buy > 0)) buy.push({ item_id: m.item_id, item: m.item, uqc: '', needed: m.ordered, for: m.orders, in_stock: m.in_stock, on_order: r3(onOrder.get(m.item_id) || 0), to_buy: r3(Math.max(0, m.to_buy - (onOrder.get(m.item_id) || 0))), rate: r2(st.get(m.item_id)?.rate || 0) });
  return { on, make: make.sort((a, b) => a.item.localeCompare(b.item)), buy: buy.sort((a, b) => b.to_buy - a.to_buy || a.item.localeCompare(b.item)),
    buy_value: r2(buy.reduce((a, x) => a + x.to_buy * x.rate, 0)) };
}

export function registerMfgPlan(app: FastifyInstance, db: pg.Pool) {
  const per = (q: any) => { if (!isDate(q?.from) || !isDate(q?.to)) throw new Bad('Give the period (from and to)'); return [q.from, q.to] as [string, string]; };
  app.get('/api/mfg/costing', h(async (req) => { const [f, t] = per(req.query); return { from: f, to: t, rows: await productCosting(db, companyOf(req), f, t) }; }));
  app.get('/api/mfg/scrap', h(async (req) => { const [f, t] = per(req.query); return { from: f, to: t, rows: await scrapRegister(db, companyOf(req), f, t) }; }));
  app.get('/api/mfg/mrp', h(async (req) => mrp(db, companyOf(req), isDate(req.query?.on) ? req.query.on : today())));
}
