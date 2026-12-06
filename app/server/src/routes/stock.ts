// Stock: opening stock by godown, stock summary, item stock ledger, and valuation (weighted average or FIFO) used by the P&L and balance sheet.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h } from './common.ts';

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const r2 = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000;
const today = () => new Date().toLocaleDateString('en-CA');

/** Movements that count: opening stock, and lines of posted, regular vouchers. */
const LIVE = `(m.voucher_id is null or exists (select 1 from voucher v where v.id = m.voucher_id and v.status = 'posted' and not v.is_optional))`;

export type StockRow = { item_id: string; name: string; code: string | null; uqc: string; method: string; qty: number; value: number; rate: number; inQty: number; outQty: number; reorder: number | null };

/** Closing stock on a date, per item, valued by each item's method. Weighted average: inward cost ÷ inward quantity up to the date.
 *  FIFO: the closing quantity is taken from the latest receipts. Last purchase: latest inward rate. Goods going out carry no cost of their own. */
export async function stockValuation(db: pg.Pool | pg.PoolClient, c: string, asOn: string, godown: string | null = null): Promise<StockRow[]> {
  const items = (await db.query(`select id, name, code, uqc, valuation_method method, reorder_level::float reorder, purchase_rate::float prate from item where company_id = $1 and not is_service order by name`, [c])).rows;
  if (!items.length) return [];
  const moves = (await db.query(`select m.item_id, m.godown_id, to_char(m.date,'YYYY-MM-DD') date, m.qty::float qty, m.value::float value from stock_move m
      where m.company_id = $1 and m.date <= $2 and ${LIVE} order by m.date, m.created_at`, [c, asOn])).rows;
  const by = new Map<string, any[]>(); for (const m of moves) { if (!by.has(m.item_id)) by.set(m.item_id, []); by.get(m.item_id)!.push(m); }
  const out: StockRow[] = [];
  for (const it of items) {
    const ms = by.get(it.id) || [];
    const ins = ms.filter(m => m.qty > 0 && m.value != null);
    const inQty = r3(ms.filter(m => m.qty > 0).reduce((a, m) => a + m.qty, 0)), outQty = r3(-ms.filter(m => m.qty < 0).reduce((a, m) => a + m.qty, 0));
    const all = r3(ms.reduce((a, m) => a + m.qty, 0));
    const qty = godown ? r3(ms.filter(m => m.godown_id === godown).reduce((a, m) => a + m.qty, 0)) : all;
    let rate = 0;
    if (it.method === 'fifo') {
      // value of the closing quantity from the newest receipts backwards
      let left = Math.max(all, 0), val = 0;
      for (const m of [...ins].reverse()) { if (left <= 0) break; const t = Math.min(left, m.qty); val += t * (m.value / m.qty); left -= t; }
      if (left > 0) val += left * (ins.length ? ins[0].value / ins[0].qty : it.prate || 0);
      rate = all > 0 ? val / all : 0;
    } else if (it.method === 'last_purchase') rate = ins.length ? ins[ins.length - 1].value / ins[ins.length - 1].qty : it.prate || 0;
    else if (it.method === 'standard') rate = it.prate || 0;
    else { const q = ins.reduce((a, m) => a + m.qty, 0), v = ins.reduce((a, m) => a + m.value, 0); rate = q ? v / q : it.prate || 0; }
    // Negative stock is shown at nil value (it needs a purchase entered).
    out.push({ item_id: it.id, name: it.name, code: it.code, uqc: it.uqc, method: it.method, qty, value: qty > 0 ? r2(qty * rate) : 0, rate: Math.round(rate * 10000) / 10000, inQty, outQty, reorder: it.reorder });
  }
  return out;
}

export function registerStock(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/stock/summary', h(async (req) => {
    const c = companyOf(req); const to = isDate(req.query?.to) ? req.query.to : today(); const g = req.query?.godown || null;
    const rows = (await stockValuation(db, c, to, g)).filter(r => r.qty || r.inQty || r.outQty);
    return { to, rows, total: r2(rows.reduce((a, r) => a + r.value, 0)), negative: rows.filter(r => r.qty < 0).length, belowReorder: rows.filter(r => r.reorder != null && r.qty < r.reorder).length };
  }));

  app.get('/api/stock/opening', h(async (req) => (await db.query(`select m.id, m.item_id, i.name item, i.uqc, m.godown_id, g.name godown, m.qty::float qty, m.value::float value
      from stock_move m join item i on i.id = m.item_id join godown g on g.id = m.godown_id where m.company_id = $1 and m.kind = 'opening' order by i.name, g.name`, [companyOf(req)])).rows));

  /** Opening stock of an item in a godown, at the books start date. Quantity 0 removes it. */
  app.put('/api/stock/opening', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {};
    const it = (await db.query('select id, is_service from item where id = $1 and company_id = $2', [b.item_id, c])).rows[0];
    if (!it) throw new Bad('Choose an item'); if (it.is_service) throw new Bad('A service has no stock');
    const g = (await db.query('select id from godown where id = $1 and company_id = $2', [b.godown_id, c])).rows[0] ?? (await db.query(`select id from godown where company_id = $1 order by parent_id nulls first, name limit 1`, [c])).rows[0];
    const qty = Number(b.qty), rate = Number(b.rate);
    if (!Number.isFinite(qty) || qty < 0) throw new Bad('Opening quantity cannot be negative');
    if (qty && !(rate >= 0)) throw new Bad('Give the cost rate of the opening stock');
    const co = (await db.query(`select to_char(books_from,'YYYY-MM-DD') d, (select value #>> '{}' from company_setting where company_id = $1 and key = 'acc.lock_date') lock from company where id = $1`, [c])).rows[0];
    if (co.lock && co.lock >= co.d) throw new Bad('The books start date is locked; unlock it to change opening stock', 409);
    await db.query(`delete from stock_move where item_id = $1 and godown_id = $2 and kind = 'opening'`, [it.id, g.id]);
    if (qty) await db.query(`insert into stock_move (company_id, item_id, godown_id, date, qty, value, kind) values ($1,$2,$3,$4,$5,$6,'opening')`, [c, it.id, g.id, co.d, r3(qty), r2(qty * rate)]);
    // As in the books: the Stock-in-Hand opening balance follows the items' opening stock.
    const tot = +(await db.query(`select coalesce(sum(value),0) v from stock_move where company_id = $1 and kind = 'opening'`, [c])).rows[0].v;
    const sl = (await db.query(`select id from ledger where company_id = $1 and system_code = 'stock'`, [c])).rows[0]?.id;
    if (sl) await db.query('update ledger set opening_balance = $2 where id = $1', [sl, tot]);
    else await db.query(`insert into ledger (company_id, group_id, system_code, name, opening_balance) select $1, id, 'stock', 'Stock-in-Hand (items)', $2 from account_group where company_id = $1 and code = 'stock'`, [c, tot]);
    await audit(db, req, 'item', it.id, 'update', null, { opening_stock: { godown: g.id, qty, rate } });
    return { ok: true };
  }));

  /** Stock ledger of one item: opening, each movement with running quantity, closing. */
  app.get('/api/stock/item/:id', h(async (req) => {
    const c = companyOf(req); const to = isDate(req.query?.to) ? req.query.to : today();
    const from = isDate(req.query?.from) ? req.query.from : (await db.query(`select to_char(starts_on,'YYYY-MM-DD') d from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, to])).rows[0]?.d ?? to;
    const it = (await db.query('select id, name, uqc from item where id = $1 and company_id = $2', [req.params.id, c])).rows[0];
    if (!it) throw new Bad('No such item', 404);
    const opening = +(await db.query(`select coalesce(sum(m.qty),0) q from stock_move m where m.item_id = $1 and (m.date < $2 or (m.kind = 'opening' and m.date = $2)) and ${LIVE}`, [it.id, from])).rows[0].q;
    const rows = (await db.query(`select to_char(m.date,'YYYY-MM-DD') date, m.kind, m.qty::float qty, m.value::float value, g.name godown, v.id voucher_id, coalesce(v.number, td.number) number, coalesce(vt.base_type, td.kind) base_type, coalesce(p.name, tp.name) party, td.id trade_doc_id
      from stock_move m join godown g on g.id = m.godown_id left join voucher v on v.id = m.voucher_id left join voucher_type vt on vt.id = v.voucher_type_id left join ledger p on p.id = v.party_ledger_id
      left join trade_doc td on td.id = m.trade_doc_id left join ledger tp on tp.id = td.party_ledger_id
      where m.item_id = $1 and m.date between $2 and $3 and m.kind <> 'opening' and ${LIVE} order by m.date, m.created_at`, [it.id, from, to])).rows;
    let q = opening; for (const r of rows) { q = r3(q + r.qty); r.balance = q; }
    const val = (await stockValuation(db, c, to)).find(x => x.item_id === it.id);
    return { item: it, from, to, opening: r3(opening), rows, closing: q, rate: val?.rate ?? 0, value: val?.value ?? 0 };
  }));
}
