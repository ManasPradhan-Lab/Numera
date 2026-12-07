// Stock: opening stock by godown, stock summary, item stock ledger, and valuation (weighted average or FIFO) used by the P&L and balance sheet.
import { scope } from '../lib/scope.ts';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { moveStock, ensureBatch, batchStock, serialsInStock, expandKits } from '../lib/stockmove.ts';
import { Bad, companyOf, mustEdit, audit, h, todayIst } from './common.ts';

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const r2 = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000;
const today = () => todayIst();

/** Movements that count: opening stock, and lines of posted, regular vouchers. */
const LIVE = `(m.voucher_id is null or exists (select 1 from voucher v where v.id = m.voucher_id and v.status = 'posted' and not v.is_optional))`;

export type StockRow = { item_id: string; name: string; code: string | null; uqc: string; method: string; qty: number; value: number; rate: number; inQty: number; outQty: number; reorder: number | null };

/** Closing stock on a date, per item, valued by each item's method. Weighted average: inward cost ÷ inward quantity up to the date.
 *  FIFO: the closing quantity is taken from the latest receipts. Last purchase: latest inward rate. Goods going out carry no cost of their own. */
/** held (ACC-23 what-if): also count stock of held (optional) vouchers, as if they were posted. */
export async function stockValuation(db: pg.Pool | pg.PoolClient, c: string, asOn: string, godown: string | null = null, held = false): Promise<StockRow[]> {
  const items = (await db.query(`select id, name, code, uqc, valuation_method method, reorder_level::float reorder, purchase_rate::float prate from item where company_id = $1 and not is_service order by name`, [c])).rows;
  if (!items.length) return [];
  const moves = (await db.query(`select m.item_id, m.godown_id, to_char(m.date,'YYYY-MM-DD') date, m.qty::float qty, (m.value + m.landed)::float value, m.kind from stock_move m
      where m.company_id = $1 and m.date <= $2 and ${held ? LIVE.replace(' and not v.is_optional', '') : LIVE} order by m.date, m.created_at`, [c, asOn])).rows;
  const by = new Map<string, any[]>(); for (const m of moves) { if (!by.has(m.item_id)) by.set(m.item_id, []); by.get(m.item_id)!.push(m); }
  const out: StockRow[] = [];
  for (const it of items) {
    const ms = by.get(it.id) || [];
    const ins = ms.filter(m => m.qty > 0 && m.value != null);
    // Company-wide, a transfer between godowns is neither in nor out; for one godown it is.
    const mv = godown ? ms.filter(m => m.godown_id === godown) : ms.filter(m => m.kind !== 'transfer');
    const inQty = r3(mv.filter(m => m.qty > 0).reduce((a, m) => a + m.qty, 0)), outQty = r3(-mv.filter(m => m.qty < 0).reduce((a, m) => a + m.qty, 0));
    const all = r3(ms.reduce((a, m) => a + m.qty, 0));
    const qty = godown ? r3(ms.filter(m => m.godown_id === godown).reduce((a, m) => a + m.qty, 0)) : all;
    let rate = 0;
    if (it.method === 'fifo') {
      // value of the closing quantity from the newest receipts backwards
      let left = Math.max(all, 0), val = 0;
      // A rejection back to the supplier cancels that much of the receipts before it.
      let skip = 0; const seq = ms.filter(m => (m.qty > 0 || m.kind === 'rejection_out') && m.value != null);
      for (const m of [...seq].reverse()) { if (left <= 0) break; if (m.qty < 0) { skip += -m.qty; continue; }
        let q = m.qty; const s = Math.min(skip, q); skip -= s; q -= s; const t = Math.min(left, q); val += t * (m.value / m.qty); left -= t; }
      if (left > 0) val += left * (ins.length ? ins[0].value / ins[0].qty : it.prate || 0);
      rate = all > 0 ? val / all : 0;
    } else if (it.method === 'last_purchase') rate = ins.length ? ins[ins.length - 1].value / ins[ins.length - 1].qty : it.prate || 0;
    else if (it.method === 'standard') rate = it.prate || 0;
    else {
      // Goods rejected back to a supplier undo part of a receipt: they come off both the quantity and the value received.
      const w = [...ins, ...ms.filter(m => m.kind === 'rejection_out' && m.value != null)];
      const q = w.reduce((a, m) => a + m.qty, 0), v = w.reduce((a, m) => a + m.value, 0); rate = q > 0.0005 ? v / q : it.prate || 0; }
    // Negative stock is shown at nil value (it needs a purchase entered).
    out.push({ item_id: it.id, name: it.name, code: it.code, uqc: it.uqc, method: it.method, qty, value: qty > 0 ? r2(qty * rate) : 0, rate: Math.round(rate * 10000) / 10000, inQty, outQty, reorder: it.reorder });
  }
  return out;
}

/** Refuse an entry that takes an item below nil in a godown on any date from `from` onwards, unless the company allows negative stock. */
export async function checkNegative(db: pg.Pool | pg.PoolClient, c: string, pairs: { item_id: string; godown_id: string }[], from: string) {
  if (!pairs.length) return;
  pairs = await expandKits(db, pairs);
  const allow = (await db.query(`select coalesce((select value from company_setting where company_id = $1 and key = 'inv.allow_negative_stock'), (select value from setting_default where key = 'inv.allow_negative_stock'), 'false'::jsonb) v`, [c])).rows[0].v;
  if (allow === true || allow === 'true') return;
  const seen = new Set<string>();
  for (const p of pairs) {
    const k = p.item_id + p.godown_id; if (seen.has(k)) continue; seen.add(k);
    const low = (await db.query(`select to_char(x.date,'YYYY-MM-DD') date, x.bal::float bal from (
        select m.date, sum(m.qty) over (order by m.date, (m.qty < 0), m.created_at rows unbounded preceding) bal from stock_move m where m.item_id = $1 and m.godown_id = $2 and ${LIVE}) x
      where x.date >= $3 and x.bal < -0.0005 order by x.date limit 1`, [p.item_id, p.godown_id, from])).rows[0];
    if (low) {
      const n = (await db.query('select i.name, i.uqc, g.name godown from item i, godown g where i.id = $1 and g.id = $2', [p.item_id, p.godown_id])).rows[0];
      throw new Bad(`Not enough ${n.name} in ${n.godown}: stock would be ${low.bal} ${n.uqc} on ${low.date.split('-').reverse().join('-')}. Enter the purchase or transfer first, or allow negative stock in Company Settings`, 409);
    }
  }
}

export function registerStock(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/stock/summary', h(async (req) => {
    const c = companyOf(req); const to = isDate(req.query?.to) ? req.query.to : today(); const mine = scope.getStore()?.godowns;
    const g = mine ? (mine.includes(req.query?.godown) ? req.query.godown : mine[0]) : req.query?.godown || null;
    const rows = (await stockValuation(db, c, to, g)).filter(r => r.qty || r.inQty || r.outQty);
    return { to, rows, total: r2(rows.reduce((a, r) => a + r.value, 0)), negative: rows.filter(r => r.qty < 0).length, belowReorder: rows.filter(r => r.reorder != null && r.qty < r.reorder).length };
  }));

  app.get('/api/stock/opening', h(async (req) => (await db.query(`select m.id, m.item_id, i.name item, i.uqc, m.godown_id, g.name godown, m.qty::float qty, m.value::float value, bt.batch_no, to_char(bt.expiry_date,'YYYY-MM-DD') expiry_date
      from stock_move m join item i on i.id = m.item_id join godown g on g.id = m.godown_id left join batch bt on bt.id = m.batch_id where m.company_id = $1 and m.kind = 'opening' order by i.name, g.name`, [companyOf(req)])).rows));

  /** Opening stock of an item in a godown, at the books start date. Quantity 0 removes it. */
  app.put('/api/stock/opening', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {};
    const it = (await db.query('select id, is_service from item where id = $1 and company_id = $2', [b.item_id, c])).rows[0];
    if (!it) throw new Bad('Choose an item'); if (it.is_service) throw new Bad('A service has no stock');
    const g = (await db.query('select id from godown where id = $1 and company_id = $2', [b.godown_id, c])).rows[0] ?? (await db.query(`select id from godown where company_id = $1 and not is_wip and not is_rejected and job_ledger_id is null order by parent_id nulls first, name limit 1`, [c])).rows[0];
    const qty = Number(b.qty), rate = Number(b.rate);
    if (!Number.isFinite(qty) || qty < 0) throw new Bad('Opening quantity cannot be negative');
    if (qty && !(rate >= 0)) throw new Bad('Give the cost rate of the opening stock');
    const co = (await db.query(`select to_char(books_from,'YYYY-MM-DD') d, (select value #>> '{}' from company_setting where company_id = $1 and key = 'acc.lock_date') lock from company where id = $1`, [c])).rows[0];
    if (co.lock && co.lock >= co.d) throw new Bad('The books start date is locked; unlock it to change opening stock', 409);
    // A batch item's opening is per batch; anything else has one opening line per godown.
    const full = (await db.query('select id, name, batches_on from item where id = $1', [it.id])).rows[0];
    const bid = full.batches_on ? await ensureBatch(db, c, full, b.batch_no, b.mfg_date, b.expiry_date) : null;
    await db.query(`delete from stock_move where item_id = $1 and godown_id = $2 and kind = 'opening' and batch_id is not distinct from $3`, [it.id, g.id, bid]);
    if (qty) await moveStock(db, { company_id: c, item_id: it.id, godown_id: g.id, date: co.d, qty: r3(qty), value: r2(qty * rate), kind: 'opening', batch_id: bid, serials: b.serials });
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
    const rows = (await db.query(`select to_char(m.date,'YYYY-MM-DD') date, m.kind, m.qty::float qty, (m.value + m.landed)::float value, g.name godown, v.id voucher_id, coalesce(v.number, td.number, sd.number) number, coalesce(vt.base_type, td.kind, sd.kind) base_type, coalesce(p.name, tp.name) party, td.id trade_doc_id
      from stock_move m join godown g on g.id = m.godown_id left join voucher v on v.id = m.voucher_id left join voucher_type vt on vt.id = v.voucher_type_id left join ledger p on p.id = v.party_ledger_id
      left join trade_doc td on td.id = m.trade_doc_id left join ledger tp on tp.id = td.party_ledger_id left join stock_doc sd on sd.id = m.stock_doc_id
      where m.item_id = $1 and m.date between $2 and $3 and m.kind <> 'opening' and ${LIVE} order by m.date, m.created_at`, [it.id, from, to])).rows;
    let q = opening; for (const r of rows) { q = r3(q + r.qty); r.balance = q; }
    const val = (await stockValuation(db, c, to)).find(x => x.item_id === it.id);
    return { item: it, from, to, opening: r3(opening), rows, closing: q, rate: val?.rate ?? 0, value: val?.value ?? 0 };
  }));

  // ST02 Stock transfer between godowns.
  app.get('/api/stock/transfers', h(async (req) => (await db.query(`select d.id, d.number, to_char(d.date,'YYYY-MM-DD') date, d.status, f.name from_godown, t.name to_godown, d.narration, d.lines, d.cancel_reason
    from stock_doc d join godown f on f.id = d.from_godown_id join godown t on t.id = d.to_godown_id where d.company_id = $1 order by d.date desc, d.number desc limit 300`, [companyOf(req)])).rows));

  app.post('/api/stock/transfers', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req); const b = req.body || {};
    if (!isDate(b.date)) throw new Bad('Enter the date');
    const g = async (id: unknown, what: string) => { const r = (await db.query('select id, name from godown where id = $1 and company_id = $2', [id, c])).rows[0]; if (!r) throw new Bad('Choose the godown ' + what); return r; };
    const from = await g(b.from_godown_id, 'goods go from'), to = await g(b.to_godown_id, 'goods go to');
    if (from.id === to.id) throw new Bad('From and to godowns are the same');
    const raw = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l && l.item_id);
    if (!raw.length) throw new Bad('Add at least one item');
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const fy = (await cl.query(`select to_char(starts_on,'YY') || '-' || to_char(ends_on,'YY') tag from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, b.date])).rows[0];
      if (!fy) throw new Bad('The date is outside every financial year of this company');
      await cl.query('select pg_advisory_xact_lock(hashtext($1))', [c + 'transfer']);
      const pre = `ST/${fy.tag}/`;
      const n = +(await cl.query(`select coalesce(max(substring(number from '([0-9]+)$')::int), 0) n from stock_doc where company_id = $1 and number like $2`, [c, pre + '%'])).rows[0].n;
      const number = pre + String(n + 1).padStart(4, '0');
      const lines: any[] = [];
      for (const [i, l] of raw.entries()) {
        const it = (await cl.query('select id, name, uqc, is_service from item where id = $1 and company_id = $2', [l.item_id, c])).rows[0];
        if (!it || it.is_service) throw new Bad(`Line ${i + 1}: choose a stock item`);
        const qty = Number(l.qty); if (!(qty > 0)) throw new Bad(`Line ${i + 1}: enter the quantity of ${it.name}`);
        const uqc = String(l.uqc || it.uqc).toUpperCase();
        const factor = uqc === it.uqc ? 1 : (await cl.query('select factor::float f from item_unit where item_id = $1 and uqc = $2', [it.id, uqc])).rows[0]?.f;
        if (!factor) throw new Bad(`Line ${i + 1}: ${it.name} has no unit ${uqc}`);
        lines.push({ line_no: i + 1, item_id: it.id, item: it.name, qty: r3(qty), uqc, factor });
      }
      const d = (await cl.query(`insert into stock_doc (company_id, number, date, from_godown_id, to_godown_id, lines, narration, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
        [c, number, b.date, from.id, to.id, JSON.stringify(lines), String(b.narration || '').slice(0, 300) || null, req.user.id])).rows[0];
      for (const l of lines) {
        // Out of one godown (by batch for batch items), into the other in the same batches.
        const used = await moveStock(cl, { company_id: c, stock_doc_id: d.id, line_no: l.line_no, item_id: l.item_id, godown_id: from.id, date: b.date, qty: -r3(l.qty * l.factor), value: null, kind: 'transfer', batch_no: raw[l.line_no - 1]?.batch_no, serials: raw[l.line_no - 1]?.serials });
        for (const u of used.length ? used : [{ batch_id: null, qty: r3(l.qty * l.factor) }]) await moveStock(cl, { company_id: c, stock_doc_id: d.id, line_no: l.line_no, item_id: l.item_id, godown_id: to.id, date: b.date, qty: u.qty, value: null, kind: 'transfer', batch_id: u.batch_id, serials: used.length <= 1 ? raw[l.line_no - 1]?.serials : undefined });
      }
      await checkNegative(cl, c, lines.map(l => ({ item_id: l.item_id, godown_id: from.id })), b.date);
      await audit(cl, req, 'stock_doc', d.id, 'insert', null, { number, from: from.name, to: to.name, lines: lines.length });
      await cl.query('commit');
      return { id: d.id, number };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
  }));

  /** Cancel a transfer or a count: its movements are removed; refused if that takes stock below nil. */
  const cancelDoc = async (req: any) => {
    mustEdit(req, 'inv'); const c = companyOf(req);
    const d = (await db.query(`select id, number, status, to_char(date,'YYYY-MM-DD') date, to_godown_id from stock_doc where id = $1 and company_id = $2`, [req.params.id, c])).rows[0];
    if (!d) throw new Bad('No such document', 404);
    if (d.status === 'cancelled') throw new Bad('Already cancelled', 409);
    const reason = String(req.body?.reason || '').trim().slice(0, 300); if (!reason) throw new Bad('Give a reason for cancelling');
    const fe = (await db.query(`select number from floor_entry where stock_doc_id = $1 and status = 'posted' limit 1`, [d.id]).catch(() => ({ rows: [] }))).rows[0];
    if (fe) throw new Bad(`${d.number} was booked by floor entry ${fe.number}: cancel the floor entry in Floor Entry instead`, 409);
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const ins = (await cl.query('select distinct item_id, godown_id from stock_move where stock_doc_id = $1 and qty > 0', [d.id])).rows;
      await cl.query(`update stock_doc set status = 'cancelled', cancel_reason = $2 where id = $1`, [d.id, reason]);
      await cl.query('delete from stock_move where stock_doc_id = $1', [d.id]);
      await checkNegative(cl, c, ins, d.date);
      // Spares issued to a maintenance job: the cancelled journal's spares and cost come off the job.
      await cl.query(`update maint_job j set spares = coalesce((select jsonb_agg(x) from jsonb_array_elements(j.spares) x where x->>'journal' is distinct from $2), '[]'),
          spares_cost = coalesce((select sum((x->>'value')::numeric) from jsonb_array_elements(j.spares) x where x->>'journal' is distinct from $2), 0), stock_doc_ids = array_remove(j.stock_doc_ids, $1::uuid)
        where $1::uuid = any(j.stock_doc_ids)`, [d.id, d.number]);
      // Same for spares used on a service ticket (warranty/AMC); spares waiting to be billed have no journal and stay.
      await cl.query(`update service_ticket t set spares = coalesce((select jsonb_agg(x) from jsonb_array_elements(t.spares) x where x->>'journal' is distinct from $2), '[]'),
          spares_cost = coalesce((select sum((x->>'value')::numeric) from jsonb_array_elements(t.spares) x where x->>'journal' is distinct from $2), 0), stock_doc_ids = array_remove(t.stock_doc_ids, $1::uuid)
        where $1::uuid = any(t.stock_doc_ids)`, [d.id, d.number]);
      await audit(cl, req, 'stock_doc', d.id, 'cancel', { status: 'posted' }, { status: 'cancelled', reason });
      await cl.query('commit');
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
    return { ok: true };
  };
  app.post('/api/stock/transfers/:id/cancel', h(cancelDoc));

  // PS01 Physical stock count: book quantity of every item in a godown on a date, the counted quantity, and the difference posted as a stock adjustment.
  const bookQty = async (cl: pg.Pool | pg.PoolClient, c: string, godown: string, d: string) => new Map((await cl.query(`select m.item_id, sum(m.qty)::float q from stock_move m
      where m.company_id = $1 and m.godown_id = $2 and m.date <= $3 and ${LIVE} group by m.item_id`, [c, godown, d])).rows.map((r: any) => [r.item_id, r3(r.q)]));
  app.get('/api/stock/count-sheet', h(async (req) => {
    const c = companyOf(req); const d = isDate(req.query?.date) ? req.query.date : today();
    const g = (await db.query('select id, name from godown where id = $1 and company_id = $2', [req.query?.godown, c])).rows[0]; if (!g) throw new Bad('Choose the godown');
    const book = await bookQty(db, c, g.id, d); const val = new Map((await stockValuation(db, c, d)).map(r => [r.item_id, r.rate]));
    const items = (await db.query(`select i.id, i.name, i.code, i.uqc, ig.name grp from item i left join item_group ig on ig.id = i.group_id where i.company_id = $1 and not i.is_service and i.is_active order by ig.name nulls last, i.name`, [c])).rows;
    return { date: d, godown: g, rows: items.map((i: any) => ({ item_id: i.id, name: i.name, code: i.code, uqc: i.uqc, group: i.grp, book: book.get(i.id) ?? 0, rate: val.get(i.id) ?? 0 })) };
  }));
  app.get('/api/stock/counts', h(async (req) => (await db.query(`select d.id, d.number, to_char(d.date,'YYYY-MM-DD') date, d.status, g.name godown, d.narration, d.lines, d.cancel_reason
    from stock_doc d join godown g on g.id = d.from_godown_id where d.company_id = $1 and d.kind = 'count' order by d.date desc, d.number desc limit 300`, [companyOf(req)])).rows));
  app.post('/api/stock/counts', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req); const b = req.body || {};
    if (!isDate(b.date)) throw new Bad('Enter the date of the count');
    const g = (await db.query('select id, name from godown where id = $1 and company_id = $2', [b.godown_id, c])).rows[0]; if (!g) throw new Bad('Choose the godown counted');
    const raw = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l && l.item_id && l.counted !== '' && l.counted != null);
    if (!raw.length) throw new Bad('Enter the counted quantity of at least one item');
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const fy = (await cl.query(`select to_char(starts_on,'YY') || '-' || to_char(ends_on,'YY') tag from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, b.date])).rows[0];
      if (!fy) throw new Bad('The date is outside every financial year of this company');
      const lock = (await cl.query(`select value #>> '{}' v from company_setting where company_id = $1 and key = 'acc.lock_date'`, [c])).rows[0]?.v;
      if (isDate(lock) && b.date <= lock) throw new Bad(`Books are locked up to ${lock.split('-').reverse().join('-')}; a count on or before that date would change the closing stock`, 409);
      await cl.query('select pg_advisory_xact_lock(hashtext($1))', [c + 'count']);
      const pre = `PS/${fy.tag}/`;
      const n = +(await cl.query(`select coalesce(max(substring(number from '([0-9]+)$')::int), 0) n from stock_doc where company_id = $1 and number like $2`, [c, pre + '%'])).rows[0].n;
      const number = pre + String(n + 1).padStart(4, '0');
      const book = await bookQty(cl, c, g.id, b.date); const val = new Map((await stockValuation(cl, c, b.date)).map(r => [r.item_id, r.rate]));
      const lines: any[] = []; const seen = new Set<string>();
      for (const [i, l] of raw.entries()) {
        const it = (await cl.query('select id, name, uqc, is_service from item where id = $1 and company_id = $2', [l.item_id, c])).rows[0];
        if (!it || it.is_service) throw new Bad(`Line ${i + 1}: choose a stock item`);
        if (seen.has(it.id)) throw new Bad(`${it.name} is counted twice`); seen.add(it.id);
        const counted = Number(l.counted); if (!(counted >= 0) || !Number.isFinite(counted)) throw new Bad(`${it.name}: the counted quantity cannot be below nil`);
        const bk = book.get(it.id) ?? 0; const diff = r3(counted - bk); const rate = val.get(it.id) ?? 0;
        lines.push({ line_no: i + 1, item_id: it.id, item: it.name, uqc: it.uqc, book: bk, counted: r3(counted), diff, rate, value: r2(diff * rate), reason: String(l.reason || '').slice(0, 100) || null });
      }
      const d = (await cl.query(`insert into stock_doc (company_id, kind, number, date, from_godown_id, lines, narration, created_by) values ($1,'count',$2,$3,$4,$5,$6,$7) returning id`,
        [c, number, b.date, g.id, JSON.stringify(lines), String(b.narration || '').slice(0, 300) || null, req.user.id])).rows[0];
      // Shortages go out; excess comes in at the item's current rate so the valuation is not disturbed.
      for (const l of lines.filter(x => x.diff !== 0))
        await moveStock(cl, { company_id: c, stock_doc_id: d.id, line_no: l.line_no, item_id: l.item_id, godown_id: g.id, date: b.date, qty: l.diff, value: l.diff > 0 && l.rate ? l.value : null, kind: 'adjust',
          batch_no: raw[l.line_no - 1]?.batch_no, expiry_date: raw[l.line_no - 1]?.expiry_date, serials: raw[l.line_no - 1]?.serials });
      await checkNegative(cl, c, lines.filter(x => x.diff < 0).map(x => ({ item_id: x.item_id, godown_id: g.id })), b.date);
      await audit(cl, req, 'stock_doc', d.id, 'insert', null, { number, godown: g.name, shortage: r2(lines.filter(x => x.diff < 0).reduce((a, x) => a + x.value, 0)), excess: r2(lines.filter(x => x.diff > 0).reduce((a, x) => a + x.value, 0)) });
      await cl.query('commit');
      return { id: d.id, number, differences: lines.filter(x => x.diff !== 0).length, shortage: r2(-lines.filter(x => x.diff < 0).reduce((a, x) => a + x.value, 0)), excess: r2(lines.filter(x => x.diff > 0).reduce((a, x) => a + x.value, 0)) };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
  }));
  app.post('/api/stock/counts/:id/cancel', h(cancelDoc));

  // SJ01 Stock journal: raw material consumed and goods produced (conversion), or consumption alone (own use, samples, damage written off).
  // Produced goods take the cost of what was consumed plus any extra cost (labour, power), split by share %, else by quantity × purchase rate, else by quantity.
  app.get('/api/stock/journals', h(async (req) => (await db.query(`select d.id, d.number, to_char(d.date,'YYYY-MM-DD') date, d.status, d.purpose, d.extra_cost::float extra_cost, d.narration, d.lines, d.cancel_reason,
      d.bom_id, b.name bom, d.production_order_id, po.number production_order
    from stock_doc d left join bom b on b.id = d.bom_id left join production_order po on po.id = d.production_order_id where d.company_id = $1 and d.kind = 'journal' order by d.date desc, d.number desc limit 300`, [companyOf(req)])).rows));
  app.post('/api/stock/journals', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req); const b = req.body || {};
    if (!isDate(b.date)) throw new Bad('Enter the date');
    const take = (a: unknown) => (Array.isArray(a) ? a : []).filter((l: any) => l && l.item_id);
    const rawOut = take(b.consume), rawIn = take(b.produce);
    if (!rawOut.length) throw new Bad('Add at least one item consumed');
    let purpose = rawIn.length ? 'conversion' : 'consumption';
    if (b.bom_id || b.production_order_id) { if (!rawIn.length) throw new Bad('A production entry must say what was produced'); purpose = 'production'; }
    const extra = Number(b.extra_cost || 0); if (!(extra >= 0) || !Number.isFinite(extra)) throw new Bad('Extra cost cannot be below nil');
    if (extra && !rawIn.length) throw new Bad('Extra cost can only be added to goods produced');
    if (purpose === 'consumption' && !String(b.narration || '').trim()) throw new Bad('Say why the goods were consumed (own use, samples, damage…)');
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const fy = (await cl.query(`select to_char(starts_on,'YY') || '-' || to_char(ends_on,'YY') tag from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, b.date])).rows[0];
      if (!fy) throw new Bad('The date is outside every financial year of this company');
      const lock = (await cl.query(`select value #>> '{}' v from company_setting where company_id = $1 and key = 'acc.lock_date'`, [c])).rows[0]?.v;
      if (isDate(lock) && b.date <= lock) throw new Bad(`Books are locked up to ${lock.split('-').reverse().join('-')}`, 409);
      const defG = (await cl.query('select id from godown where company_id = $1 and not is_wip and not is_rejected and job_ledger_id is null order by parent_id nulls first, name limit 1', [c])).rows[0]?.id;
      const gd = async (id: unknown) => { if (!id) return defG; const r = (await cl.query('select id from godown where id = $1 and company_id = $2', [id, c])).rows[0]; if (!r) throw new Bad('Choose a godown'); return r.id; };
      const val = new Map((await stockValuation(cl, c, b.date)).map(r => [r.item_id, r.rate]));
      // Production from a bill of materials, optionally against a production order (MFG-01, MFG-02).
      let bomId: string | null = null, orderId: string | null = null, orderItem: string | null = null;
      if (b.production_order_id) {
        const o = (await cl.query(`select id, number, status, bom_id, item_id, to_char(date,'YYYY-MM-DD') date from production_order where id = $1 and company_id = $2`, [b.production_order_id, c])).rows[0];
        if (!o) throw new Bad('No such production order');
        if (o.status !== 'open') throw new Bad(`${o.number} is ${o.status === 'closed' ? 'closed' : 'cancelled'}`, 409);
        if (b.date < o.date) throw new Bad(`Production cannot be dated before ${o.number}`);
        orderId = o.id; bomId = o.bom_id; orderItem = o.item_id;
      }
      if (b.bom_id && !bomId) { const r = (await cl.query('select id from bom where id = $1 and company_id = $2', [b.bom_id, c])).rows[0]; if (!r) throw new Bad('No such bill of materials'); bomId = r.id; }
      const line = async (l: any, i: number, side: string) => {
        const it = (await cl.query('select id, name, uqc, is_service, purchase_rate::float prate from item where id = $1 and company_id = $2', [l.item_id, c])).rows[0];
        if (!it || it.is_service) throw new Bad(`${side} line ${i + 1}: choose a stock item`);
        const qty = Number(l.qty); if (!(qty > 0)) throw new Bad(`${side} line ${i + 1}: enter the quantity of ${it.name}`);
        const uqc = String(l.uqc || it.uqc).toUpperCase();
        const factor = uqc === it.uqc ? 1 : (await cl.query('select factor::float f from item_unit where item_id = $1 and uqc = $2', [it.id, uqc])).rows[0]?.f;
        if (!factor) throw new Bad(`${side} line ${i + 1}: ${it.name} has no unit ${uqc}`);
        return { item_id: it.id, item: it.name, qty: r3(qty), uqc, factor, base: r3(qty * factor), godown_id: await gd(l.godown_id), prate: it.prate || 0, share: l.share === '' || l.share == null ? null : Number(l.share),
          fixed: l.fixed_rate === '' || l.fixed_rate == null ? null : Number(l.fixed_rate) };
      };
      const outs: any[] = []; for (const [i, l] of rawOut.entries()) outs.push(await line(l, i, 'Consumed'));
      const ins: any[] = []; for (const [i, l] of rawIn.entries()) ins.push(await line(l, i, 'Produced'));
      if (ins.some(x => outs.some(o => o.item_id === x.item_id))) throw new Bad('An item cannot be both consumed and produced in one journal');
      if (orderItem && !ins.some(x => x.item_id === orderItem && x.fixed == null)) throw new Bad('The production order’s item must be among the goods produced');
      for (const o of outs) { o.rate = val.get(o.item_id) ?? 0; o.value = r2(o.base * o.rate); }
      const cost = r2(outs.reduce((a, o) => a + o.value, 0) + extra);
      // By-products and scrap at a set rate take that value; the rest of the cost goes to the main goods.
      const fixedIns = ins.filter(x => x.fixed != null), mainIns = ins.filter(x => x.fixed == null);
      if (fixedIns.some(x => !(x.fixed >= 0))) throw new Bad('The set rate of a by-product or scrap cannot be below nil');
      if (ins.length && !mainIns.length) throw new Bad('At least one item produced must take the cost (no set rate)');
      for (const x of fixedIns) { x.value = r2(x.base * x.fixed); x.rate = x.fixed; x.share = null; }
      const fixedSum = r2(fixedIns.reduce((a, x) => a + x.value, 0));
      if (fixedSum > cost + 0.005) throw new Bad(`By-products and scrap (₹${fixedSum}) are valued at more than the cost consumed (₹${cost})`);
      if (mainIns.length) {
        const ins = mainIns; const cost2 = r2(cost - fixedSum);
        const shares = ins.filter(x => x.share != null);
        let w: number[];
        if (shares.length) {
          if (shares.length !== ins.length || ins.some(x => !(x.share >= 0))) throw new Bad('Give a cost share % for every item produced, or for none');
          if (Math.abs(ins.reduce((a, x) => a + x.share, 0) - 100) > 0.001) throw new Bad('Cost shares of the goods produced must add up to 100%');
          w = ins.map(x => x.share);
        } else w = ins.every(x => x.prate > 0) ? ins.map(x => x.base * x.prate) : ins.map(x => x.base);
        const tw = w.reduce((a, x) => a + x, 0); let left = cost2;
        ins.forEach((x, k) => { x.value = k === ins.length - 1 ? r2(left) : r2(cost2 * w[k] / tw); left = r2(left - x.value); x.rate = x.base ? Math.round(x.value / x.base * 10000) / 10000 : 0; });
      }
      const pre = `SJ/${fy.tag}/`;
      await cl.query('select pg_advisory_xact_lock(hashtext($1))', [c + 'journal']);
      const n = +(await cl.query(`select coalesce(max(substring(number from '([0-9]+)$')::int), 0) n from stock_doc where company_id = $1 and number like $2`, [c, pre + '%'])).rows[0].n;
      const number = pre + String(n + 1).padStart(4, '0');
      const lines = [...outs.map((o, i) => ({ side: 'consume', line_no: i + 1, item_id: o.item_id, item: o.item, qty: o.qty, uqc: o.uqc, factor: o.factor, godown_id: o.godown_id, rate: o.rate, value: o.value })),
        ...ins.map((x, i) => ({ side: 'produce', line_no: outs.length + i + 1, item_id: x.item_id, item: x.item, qty: x.qty, uqc: x.uqc, factor: x.factor, godown_id: x.godown_id, rate: x.rate, value: x.value, share: x.share, ...(x.fixed != null ? { fixed: true } : {}) }))];
      const d = (await cl.query(`insert into stock_doc (company_id, kind, number, date, from_godown_id, lines, narration, purpose, extra_cost, created_by, bom_id, production_order_id) values ($1,'journal',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
        [c, number, b.date, outs[0].godown_id, JSON.stringify(lines), String(b.narration || '').slice(0, 300) || null, purpose, extra || null, req.user.id, bomId, orderId])).rows[0];
      for (const l of lines) {
        const src = l.side === 'consume' ? rawOut[l.line_no - 1] : rawIn[l.line_no - outs.length - 1];
        await moveStock(cl, { company_id: c, stock_doc_id: d.id, line_no: l.line_no, item_id: l.item_id, godown_id: l.godown_id, date: b.date,
          qty: l.side === 'consume' ? -r3(l.qty * l.factor) : r3(l.qty * l.factor), value: l.side === 'produce' ? l.value : null, kind: l.side,
          batch_no: src?.batch_no, expiry_date: src?.expiry_date, mfg_date: l.side === 'produce' ? b.date : undefined, serials: src?.serials });
      }
      await checkNegative(cl, c, outs.map(o => ({ item_id: o.item_id, godown_id: o.godown_id })), b.date);
      await audit(cl, req, 'stock_doc', d.id, 'insert', null, { number, purpose, consumed: r2(cost - extra), extra, produced: ins.length ? cost : 0 });
      await cl.query('commit');
      return { id: d.id, number, purpose, consumed: r2(cost - extra), produced: ins.length ? cost : 0, lines };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
  }));
  app.post('/api/stock/journals/:id/cancel', h(cancelDoc));

  // INV-15 Stock ageing: closing quantity taken from the latest receipts first, aged by receipt date. Movement: what went out in a period, days since the last sale, fast/slow/non-moving.
  const AGE = [[30, '0-30'], [60, '31-60'], [90, '61-90'], [180, '91-180'], [Infinity, 'Over 180']] as const;
  app.get('/api/stock/ageing', h(async (req) => {
    const c = companyOf(req); const d = isDate(req.query?.date) ? req.query.date : today();
    const st = (await stockValuation(db, c, d)).filter(r => r.qty > 0);
    const ins = (await db.query(`select m.item_id, to_char(m.date,'YYYY-MM-DD') date, m.qty::float qty from stock_move m
      where m.company_id = $1 and m.date <= $2 and m.qty > 0 and m.kind <> 'transfer' and ${LIVE} order by m.date desc, m.created_at desc`, [c, d])).rows;
    const by = new Map<string, any[]>(); for (const m of ins) { if (!by.has(m.item_id)) by.set(m.item_id, []); by.get(m.item_id)!.push(m); }
    const days = (a: string) => Math.round((Date.parse(d) - Date.parse(a)) / 864e5);
    const rows = st.map(r => {
      const b = AGE.map(() => 0); let left = r.qty, oldest = 0;
      for (const m of by.get(r.item_id) || []) { if (left <= 0) break; const t = Math.min(left, m.qty); const age = days(m.date); b[AGE.findIndex(([n]) => age <= n)] += t; left -= t; oldest = Math.max(oldest, age); }
      if (left > 0) b[AGE.length - 1] += left;
      return { item_id: r.item_id, name: r.name, uqc: r.uqc, qty: r.qty, value: r.value, rate: r.rate, oldest, buckets: b.map(q => ({ qty: r3(q), value: r2(q * r.rate) })) };
    }).sort((a, b) => b.buckets[AGE.length - 1].value + b.buckets[AGE.length - 2].value - (a.buckets[AGE.length - 1].value + a.buckets[AGE.length - 2].value) || b.value - a.value);
    return { date: d, labels: AGE.map(a => a[1]), rows, totals: AGE.map((_, k) => r2(rows.reduce((a, r) => a + r.buckets[k].value, 0))), value: r2(rows.reduce((a, r) => a + r.value, 0)) };
  }));
  app.get('/api/stock/movement', h(async (req) => {
    const c = companyOf(req); const to = isDate(req.query?.to) ? req.query.to : today();
    const from = isDate(req.query?.from) ? req.query.from : new Date(Date.parse(to) - 89 * 864e5).toISOString().slice(0, 10);
    const open = new Map((await stockValuation(db, c, new Date(Date.parse(from) - 864e5).toISOString().slice(0, 10))).map(r => [r.item_id, r]));
    const close = await stockValuation(db, c, to);
    const out = new Map((await db.query(`select m.item_id, sum(-m.qty)::float q from stock_move m where m.company_id = $1 and m.date between $2 and $3 and m.qty < 0
      and m.kind in ('sale','challan_out','consume','purchase_return') and ${LIVE} group by m.item_id`, [c, from, to])).rows.map((r: any) => [r.item_id, r.q]));
    const last = new Map((await db.query(`select m.item_id, to_char(max(m.date),'YYYY-MM-DD') d from stock_move m where m.company_id = $1 and m.date <= $2 and m.kind in ('sale','challan_out') and ${LIVE} group by m.item_id`, [c, to])).rows.map((r: any) => [r.item_id, r.d]));
    const span = Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;
    const rows = close.filter(r => r.qty || out.get(r.item_id) || open.get(r.item_id)?.qty).map(r => {
      const o = open.get(r.item_id); const avg = ((o?.qty || 0) + r.qty) / 2; const q = r3(out.get(r.item_id) || 0);
      const turns = avg > 0 ? Math.round(q / avg * 100) / 100 : q > 0 ? null : 0; const cover = q > 0 ? Math.round(r.qty / (q / span)) : null;
      const ls = last.get(r.item_id) || null; const since = ls ? Math.round((Date.parse(to) - Date.parse(ls)) / 864e5) : null;
      const cls = q === 0 ? 'Non-moving' : (turns == null || turns >= 2) ? 'Fast' : turns >= 0.5 ? 'Medium' : 'Slow';
      return { item_id: r.item_id, name: r.name, uqc: r.uqc, opening: o?.qty || 0, out: q, closing: r.qty, value: r.value, turns, cover_days: cover, last_sale: ls, days_since_sale: since, class: cls };
    }).sort((a, b) => ['Non-moving', 'Slow', 'Medium', 'Fast'].indexOf(a.class) - ['Non-moving', 'Slow', 'Medium', 'Fast'].indexOf(b.class) || b.value - a.value);
    const sum = (k: string) => r2(rows.filter(r => r.class === k).reduce((a, r) => a + r.value, 0));
    return { from, to, days: span, rows, value: { fast: sum('Fast'), medium: sum('Medium'), slow: sum('Slow'), non: sum('Non-moving') } };
  }));

  // RO01 Reorder: items at or below their reorder level, less what is already on order, with a suggested quantity and the usual supplier.
  app.get('/api/stock/reorder', h(async (req) => {
    const c = companyOf(req); const d = isDate(req.query?.date) ? req.query.date : today();
    const st = new Map((await stockValuation(db, c, d)).map(r => [r.item_id, r]));
    const items = (await db.query(`select i.id, i.name, i.uqc, i.reorder_level::float lvl, i.reorder_qty::float rq, i.purchase_rate::float rate, i.supplier_id, l.name supplier
      from item i left join ledger l on l.id = i.supplier_id where i.company_id = $1 and i.reorder_level is not null and i.is_active and not i.is_service order by i.name`, [c])).rows;
    // Open purchase orders: ordered less received or billed against them.
    const onOrder = new Map((await db.query(`select l.item_id, sum(l.qty * l.factor - coalesce((select sum(x.q) from (
        select tl.qty * tl.factor q from trade_doc_line tl join trade_doc t on t.id = tl.doc_id where tl.from_doc_id = l.doc_id and tl.from_line_no = l.line_no and t.status <> 'cancelled'
        union all select vi.qty * vi.factor from voucher_item vi join voucher v on v.id = vi.voucher_id where vi.from_doc_id = l.doc_id and vi.from_line_no = l.line_no and v.status <> 'cancelled') x), 0))::float q
      from trade_doc_line l join trade_doc d on d.id = l.doc_id where d.company_id = $1 and d.kind = 'purchase_order' and d.status = 'open' group by l.item_id`, [c])).rows.map((r: any) => [r.item_id, Math.max(0, r3(r.q))]));
    return items.map((i: any) => { const s = st.get(i.id); const qty = s?.qty ?? 0; const oo = onOrder.get(i.id) ?? 0;
      const short = r3(i.lvl - qty - oo); const suggest = short >= 0 ? Math.max(i.rq || 0, short) : 0;
      return { item_id: i.id, name: i.name, uqc: i.uqc, level: i.lvl, stock: qty, on_order: oo, reorder_qty: i.rq, suggest: r3(suggest), rate: i.rate, supplier_id: i.supplier_id, supplier: i.supplier, below: qty <= i.lvl }; })
      .filter((r: any) => r.below);
  }));

  // Batches of an item with stock (for choosing one on a sale), and the expiry report.
  app.get('/api/stock/batches', h(async (req) => {
    const c = companyOf(req);
    const it = (await db.query('select id from item where id = $1 and company_id = $2', [req.query?.item_id, c])).rows[0]; if (!it) throw new Bad('Choose an item');
    return batchStock(db, it.id, req.query?.godown || null);
  }));
  app.get('/api/stock/expiry', h(async (req) => {
    const c = companyOf(req); const d = isDate(req.query?.date) ? req.query.date : today(); const days = Math.max(0, Math.min(730, Number(req.query?.days ?? 90)));
    const rows = (await db.query(`select b.id, i.name item, i.uqc, b.batch_no, to_char(b.mfg_date,'YYYY-MM-DD') mfg_date, to_char(b.expiry_date,'YYYY-MM-DD') expiry_date, g.name godown, sum(m.qty)::float qty,
        (b.expiry_date - $2::date) days_left
      from stock_move m join batch b on b.id = m.batch_id join item i on i.id = m.item_id join godown g on g.id = m.godown_id
      where m.company_id = $1 and b.expiry_date is not null and b.expiry_date <= $2::date + $3::int and ${LIVE}
      group by b.id, i.name, i.uqc, g.name having sum(m.qty) > 0.0005 order by b.expiry_date, i.name`, [c, d, days])).rows;
    const val = new Map((await stockValuation(db, c, d)).map(r => [r.item_id, r.rate]));
    const ids = (await db.query('select id, item_id from batch where id = any($1)', [rows.map((r: any) => r.id)])).rows;
    const itemOf = new Map(ids.map((x: any) => [x.id, x.item_id]));
    for (const r of rows) r.value = r2(r.qty * (val.get(itemOf.get(r.id)) ?? 0));
    return { date: d, days, rows, expired: rows.filter((r: any) => r.days_left < 0).length, value: r2(rows.reduce((a: number, r: any) => a + r.value, 0)) };
  }));

  // INV-05 Serial numbers: what is in stock (for picking on a sale), and the history of a serial with its warranty.
  app.get('/api/serials/in-stock', h(async (req) => {
    const c = companyOf(req); const it = (await db.query('select id from item where id = $1 and company_id = $2', [req.query?.item_id, c])).rows[0]; if (!it) throw new Bad('Choose an item');
    return (await serialsInStock(db, it.id, req.query?.godown || null)).map((x: any) => x.serial_no).sort();
  }));
  app.get('/api/serials', h(async (req) => {
    const c = companyOf(req); const q = String(req.query?.q || '').trim().toUpperCase(); if (q.length < 2) throw new Bad('Type at least 2 characters of the serial number');
    const ss = (await db.query(`select s.id, s.serial_no, i.name item, i.warranty_months from serial s join item i on i.id = s.item_id where s.company_id = $1 and s.serial_no like $2 order by s.serial_no limit 50`, [c, '%' + q + '%'])).rows;
    for (const s of ss) {
      s.moves = (await db.query(`select to_char(m.date,'YYYY-MM-DD') date, m.kind, m.qty::float qty, g.name godown, coalesce(v.number, td.number, sd.number) number, coalesce(p.name, tp.name) party, v.id voucher_id,
          (m.voucher_id is null or v.status = 'posted') live
        from serial_move sm join stock_move m on m.id = sm.stock_move_id join godown g on g.id = m.godown_id left join voucher v on v.id = m.voucher_id left join ledger p on p.id = v.party_ledger_id
          left join trade_doc td on td.id = m.trade_doc_id left join ledger tp on tp.id = td.party_ledger_id left join stock_doc sd on sd.id = m.stock_doc_id
        where sm.serial_id = $1 order by m.date, m.created_at`, [s.id])).rows.filter((m: any) => m.live);
      const net = s.moves.reduce((a: number, m: any) => a + Math.sign(m.qty), 0);
      const lastOut = [...s.moves].reverse().find((m: any) => ['sale', 'challan_out'].includes(m.kind));
      s.status = net > 0 ? 'In stock at ' + s.moves[s.moves.length - 1].godown : lastOut ? 'Sold to ' + (lastOut.party || '') : 'Not in stock';
      if (lastOut && net <= 0 && s.warranty_months) { const d = new Date(lastOut.date); d.setMonth(d.getMonth() + s.warranty_months); d.setDate(d.getDate() - 1); s.warranty_to = d.toISOString().slice(0, 10); }
    }
    return ss;
  }));
}
