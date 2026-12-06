// One place where stock movements are written. Items kept by batch get their batch here: goods coming in need a batch number,
// goods going out take the batch asked for or, if none, the earliest-expiring batches first (FEFO). Expired batches are not sold.
import type pg from 'pg';
import { Bad } from '../routes/common.ts';

type Db = pg.Pool | pg.PoolClient;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const dmy = (d: string) => d.split('-').reverse().join('-');
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const LIVE = `(m.voucher_id is null or exists (select 1 from voucher v where v.id = m.voucher_id and v.status = 'posted' and not v.is_optional))`;

export type Move = {
  company_id: string; voucher_id?: string | null; trade_doc_id?: string | null; stock_doc_id?: string | null; line_no?: number | null;
  item_id: string; godown_id: string; date: string; qty: number; value?: number | null; kind: string;
  batch_id?: string | null; batch_no?: string | null; mfg_date?: string | null; expiry_date?: string | null;
};

/** Find or create a batch of an item. The same number keeps its dates; different dates for it are refused. */
export async function ensureBatch(db: Db, c: string, item: { id: string; name: string }, no: string, mfg?: string | null, exp?: string | null) {
  const b = String(no || '').trim().toUpperCase().slice(0, 40);
  if (!b) throw new Bad(`${item.name} is kept by batch: enter the batch number`);
  if (mfg && !isDate(mfg)) throw new Bad(`${item.name} batch ${b}: manufacturing date is not valid`);
  if (exp && !isDate(exp)) throw new Bad(`${item.name} batch ${b}: expiry date is not valid`);
  if (mfg && exp && exp < mfg) throw new Bad(`${item.name} batch ${b}: expires before it was made`);
  const old = (await db.query(`select id, to_char(mfg_date,'YYYY-MM-DD') mfg, to_char(expiry_date,'YYYY-MM-DD') exp from batch where item_id = $1 and batch_no = $2`, [item.id, b])).rows[0];
  if (old) {
    if (exp && old.exp && exp !== old.exp) throw new Bad(`${item.name} batch ${b} already expires on ${dmy(old.exp)}`);
    if ((exp && !old.exp) || (mfg && !old.mfg)) await db.query('update batch set expiry_date = coalesce(expiry_date, $2), mfg_date = coalesce(mfg_date, $3) where id = $1', [old.id, exp || null, mfg || null]);
    return old.id as string;
  }
  return (await db.query(`insert into batch (company_id, item_id, batch_no, mfg_date, expiry_date) values ($1,$2,$3,$4,$5) returning id`, [c, item.id, b, mfg || null, exp || null])).rows[0].id as string;
}

/** Batches of an item in a godown with stock, earliest expiry first. */
export async function batchStock(db: Db, itemId: string, godownId: string | null) {
  return (await db.query(`select b.id, b.batch_no, to_char(b.mfg_date,'YYYY-MM-DD') mfg_date, to_char(b.expiry_date,'YYYY-MM-DD') expiry_date, sum(m.qty)::float qty
    from stock_move m join batch b on b.id = m.batch_id where m.item_id = $1 and ($2::uuid is null or m.godown_id = $2) and ${LIVE}
    group by b.id having sum(m.qty) > 0.0005 order by b.expiry_date nulls last, b.batch_no`, [itemId, godownId])).rows;
}

/** Write a movement (splitting an outward one across batches when needed). Returns the batches used. */
export async function moveStock(db: Db, m: Move) {
  const it = (await db.query('select id, name, batches_on from item where id = $1', [m.item_id])).rows[0];
  const ins = (x: Move, batch: string | null, qty: number, value: number | null) => db.query(
    `insert into stock_move (company_id, voucher_id, trade_doc_id, stock_doc_id, line_no, item_id, godown_id, date, qty, value, kind, batch_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [x.company_id, x.voucher_id ?? null, x.trade_doc_id ?? null, x.stock_doc_id ?? null, x.line_no ?? null, x.item_id, x.godown_id, x.date, qty, value, x.kind, batch]);
  if (!it?.batches_on) { await ins(m, null, m.qty, m.value ?? null); return []; }
  if (m.qty > 0) {
    const bid = m.batch_id || await ensureBatch(db, m.company_id, it, m.batch_no || '', m.mfg_date, m.expiry_date);
    await ins(m, bid, m.qty, m.value ?? null); return [{ batch_id: bid, qty: m.qty }];
  }
  // Going out.
  let need = r3(-m.qty); const used: { batch_id: string; qty: number }[] = [];
  const avail = await batchStock(db, it.id, m.godown_id);
  const named = m.batch_id ? avail.find((b: any) => b.id === m.batch_id) : m.batch_no ? avail.find((b: any) => b.batch_no === String(m.batch_no).trim().toUpperCase()) : null;
  if ((m.batch_id || m.batch_no) && !named) throw new Bad(`${it.name}: batch ${m.batch_no || ''} has no stock in this godown`);
  const order = named ? [named] : avail;
  for (const b of order) {
    if (need <= 0) break;
    if (b.expiry_date && b.expiry_date < m.date && ['sale', 'challan_out'].includes(m.kind)) { if (named) throw new Bad(`${it.name} batch ${b.batch_no} expired on ${dmy(b.expiry_date)}`); continue; }
    const take = r3(Math.min(need, b.qty)); used.push({ batch_id: b.id, qty: take }); need = r3(need - take);
  }
  if (need > 0.0005) {
    if (named) throw new Bad(`${it.name} batch ${named.batch_no}: only ${named.qty} in stock`);
    throw new Bad(`${it.name}: only ${r3(-m.qty - need)} in unexpired batches in this godown`, 409);
  }
  for (const u of used) await ins(m, u.batch_id, -u.qty, null);
  return used;
}
