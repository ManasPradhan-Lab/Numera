// One place where stock movements are written. Items kept by batch get their batch here: goods coming in need a batch number,
// goods going out take the batch asked for or, if none, the earliest-expiring batches first (FEFO). Expired batches are not sold.
import type pg from 'pg';
import { Bad } from '../routes/common.ts';
import { scope } from './scope.ts';

type Db = pg.Pool | pg.PoolClient;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const dmy = (d: string) => d.split('-').reverse().join('-');
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const LIVE = `(m.voucher_id is null or exists (select 1 from voucher v where v.id = m.voucher_id and v.status = 'posted' and not v.is_optional))`;

export type Move = {
  company_id: string; voucher_id?: string | null; trade_doc_id?: string | null; stock_doc_id?: string | null; line_no?: number | null;
  item_id: string; godown_id: string; date: string; qty: number; value?: number | null; kind: string;
  batch_id?: string | null; batch_no?: string | null; mfg_date?: string | null; expiry_date?: string | null;
  serials?: string[] | string | null;
};

/** Serial numbers as typed: one per line or comma-separated, trimmed, upper-case, no repeats. */
export const serialList = (v: unknown): string[] => {
  const raw = Array.isArray(v) ? v : String(v ?? '').split(/[\n,;]+/);
  return [...new Set(raw.map(x => String(x).trim().toUpperCase().slice(0, 60)).filter(Boolean))];
};

/** Where a serial is now: the godown it last came into, if its live movements add up to one unit in stock. */
export async function serialsInStock(db: Db, itemId: string, godownId: string | null) {
  return (await db.query(`select s.id, s.serial_no, (array_agg(m.godown_id order by m.date desc, m.created_at desc))[1] godown_id
    from serial s join serial_move sm on sm.serial_id = s.id join stock_move m on m.id = sm.stock_move_id
    where s.item_id = $1 and ${LIVE} group by s.id having sum(sign(m.qty)) > 0`, [itemId])).rows.filter((r: any) => !godownId || r.godown_id === godownId);
}

/** Check and attach serials to a movement of a serial-kept item: count must match; coming in must not already be in stock, going out must be here. */
async function attachSerials(db: Db, it: any, m: Move, moveIds: string[]) {
  const list = serialList(m.serials);
  const units = Math.abs(m.qty);
  if (Math.abs(units - Math.round(units)) > 0.0005) throw new Bad(`${it.name} has serial numbers: the quantity must be whole units`);
  if (list.length !== Math.round(units)) throw new Bad(`${it.name}: give ${Math.round(units)} serial number${Math.round(units) === 1 ? '' : 's'} (${list.length} given)`);
  const here = await serialsInStock(db, it.id, null);
  const ids: string[] = [];
  for (const no of list) {
    const cur = here.find((x: any) => x.serial_no === no);
    if (m.qty > 0) {
      if (cur) throw new Bad(`${it.name} serial ${no} is already in stock`);
      ids.push((await db.query(`insert into serial (company_id, item_id, serial_no) values ($1,$2,$3) on conflict (item_id, serial_no) do update set serial_no = excluded.serial_no returning id`, [m.company_id, it.id, no])).rows[0].id);
    } else {
      if (!cur || cur.godown_id !== m.godown_id) throw new Bad(`${it.name} serial ${no} is not in stock ${cur ? 'in this godown' : ''}`.trim());
      ids.push(cur.id);
    }
  }
  for (const sid of ids) await db.query('insert into serial_move (stock_move_id, serial_id) values ($1,$2)', [moveIds[0], sid]);
  return list;
}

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
/** INV-11: a kit's components and quantity per kit (empty for an ordinary item). */
export async function kitParts(db: Db, itemId: string): Promise<{ item_id: string; qty: number }[]> {
  return (await db.query(`select k.component_id item_id, k.qty::float qty from item_kit k join item i on i.id = k.kit_id where k.kit_id = $1 and i.is_kit order by k.component_id`, [itemId])).rows;
}

/** Replace kits by their components, for stock checks. */
export async function expandKits<T extends { item_id: string }>(db: Db, pairs: T[]): Promise<T[]> {
  const out: T[] = [];
  for (const p of pairs) { const parts = await kitParts(db, p.item_id); if (parts.length) for (const k of parts) out.push({ ...p, item_id: k.item_id }); else out.push(p); }
  return out;
}

export async function moveStock(db: Db, m: Move): Promise<{ batch_id: string; qty: number }[]> {
  // INV-14: a user limited to some godowns moves stock only there (and the system's own WIP, rejected and job-worker godowns).
  const allowed = scope.getStore()?.godowns;
  if (allowed && !allowed.includes(m.godown_id)) {
    const g = (await db.query('select name, is_wip or is_rejected or job_ledger_id is not null special from godown where id = $1', [m.godown_id])).rows[0];
    if (!g?.special) throw new Bad(`You can enter stock only for your own godowns, not ${g?.name ?? 'that godown'}`, 403);
  }
  const it = (await db.query('select id, name, batches_on, serials_on, is_kit from item where id = $1', [m.item_id])).rows[0];
  if (it?.is_kit) {
    // A kit holds no stock: its components go out (sale, challan) or come back (sales return). Kits are not bought as such.
    if (m.qty > 0 && m.value != null) throw new Bad(`${it.name} is a kit: buy or make its components instead`);
    const parts = await kitParts(db, it.id); if (!parts.length) throw new Bad(`${it.name} is a kit with no components; add them in Kits (KT01)`);
    for (const k of parts) await moveStock(db, { ...m, item_id: k.item_id, qty: r3(m.qty * k.qty), batch_no: undefined, batch_id: undefined, mfg_date: undefined, expiry_date: undefined, serials: undefined });
    return [];
  }
  const ids: string[] = [];
  const ins = async (x: Move, batch: string | null, qty: number, value: number | null) => { ids.push((await db.query(
    `insert into stock_move (company_id, voucher_id, trade_doc_id, stock_doc_id, line_no, item_id, godown_id, date, qty, value, kind, batch_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
    [x.company_id, x.voucher_id ?? null, x.trade_doc_id ?? null, x.stock_doc_id ?? null, x.line_no ?? null, x.item_id, x.godown_id, x.date, qty, value, x.kind, batch])).rows[0].id); };
  if (!it?.batches_on) { await ins(m, null, m.qty, m.value ?? null); if (it?.serials_on) await attachSerials(db, it, m, ids); return []; }
  if (m.qty > 0) {
    const bid = m.batch_id || await ensureBatch(db, m.company_id, it, m.batch_no || '', m.mfg_date, m.expiry_date);
    await ins(m, bid, m.qty, m.value ?? null); if (it.serials_on) await attachSerials(db, it, m, ids); return [{ batch_id: bid, qty: m.qty }];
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
  if (it.serials_on) await attachSerials(db, it, m, ids);
  return used;
}
