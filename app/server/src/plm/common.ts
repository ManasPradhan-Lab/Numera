// Helpers shared by the PLM routes: who may edit, lookups within the company, numbering, files, cost rates and BOM loading.
import type pg from 'pg';
import { Bad, mustEdit, todayIst } from '../routes/common.ts';
import { stockValuation } from '../routes/stock.ts';
import { rollUp, type Line } from './core.ts';

export type Db = pg.Pool | pg.PoolClient;
export const canEdit = (req: any) => { try { mustEdit(req, 'inv'); return true; } catch { return false; } };
export const edit = (req: any) => mustEdit(req, 'inv');

export async function part(db: Db, c: string, id: unknown, what = 'part') {
  const p = id ? (await db.query(`select id, number, name, lifecycle, revision, item_id, uom, make_buy, unit_cost::float unit_cost from plm_part where id = $1 and company_id = $2`, [id, c]).catch(() => ({ rows: [] as any[] }))).rows[0] : null;
  if (!p) throw new Bad(`Choose the ${what}`, id ? 404 : 400); return p;
}

/** Next number in a series like ECO/0001, retried if two people save at once. */
export async function numbered<T>(db: Db, c: string, table: string, prefix: string, insert: (n: string) => Promise<T>): Promise<T> {
  for (let k = 0; k < 5; k++) {
    const n = prefix + String(+(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from ${table} where company_id = $1 and number like $2`, [c, prefix + '%'])).rows[0].n + 1).padStart(4, '0');
    try { return await insert(n); } catch (e: any) { if (e.code !== '23505') throw e; }
  }
  throw new Bad('Could not number it: try again', 409);
}

export const FILE_MAX = 10 * 1024 * 1024;
/** A file from the browser as a data: URL (drawings, PDFs, CAD files, pictures, spreadsheets). */
export function upload(v: unknown, name: unknown): { data: Buffer; mime: string; name: string } {
  const m = /^data:([^;,]*)(?:;[^,]*)?;base64,(.*)$/s.exec(String(v || ''));
  if (!m) throw new Bad('Attach the file');
  const data = Buffer.from(m[2], 'base64'); if (!data.length) throw new Bad('The file is empty'); if (data.length > FILE_MAX) throw new Bad('The file is over 10 MB');
  const fname = String(name || 'file').replace(/[\\/:*?"<>|\r\n]+/g, '_').slice(0, 120) || 'file';
  return { data, mime: m[1] || 'application/octet-stream', name: fname };
}

export async function users(db: Db, c: string) {
  return (await db.query(`select u.id, u.name, u.email, r.code role from user_company uc join app_user u on u.id = uc.user_id join role r on r.id = uc.role_id
    where uc.company_id = $1 order by u.name`, [c])).rows;
}

export type BomRow = { id: string; part_id: string; rev: string; status: string; output_qty: number; lines: (Line & { line_no: number; lifecycle: string; uom: string; item_id: string | null; note?: string | null })[] };
export async function loadBom(db: Db, c: string, id: unknown): Promise<any> {
  const b = id ? (await db.query(`select b.id, b.part_id, p.number part_number, p.name part_name, p.item_id part_item_id, p.lifecycle part_lifecycle, b.rev, b.status, b.output_qty::float output_qty, b.eco_id, e.number eco_number,
      to_char(b.released_on,'YYYY-MM-DD') released_on, b.mfg_bom_id, m.name mfg_bom, b.note, to_char(b.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') created_on
    from plm_bom b join plm_part p on p.id = b.part_id left join plm_eco e on e.id = b.eco_id left join bom m on m.id = b.mfg_bom_id where b.id = $1 and b.company_id = $2`, [id, c]).catch(() => ({ rows: [] as any[] }))).rows[0] : null;
  if (!b) throw new Bad('No such BOM revision', 404);
  b.lines = (await db.query(`select l.line_no, l.part_id, p.number, p.name, p.lifecycle, p.uom, p.item_id, p.revision, l.qty::float qty, l.wastage_pct::float wastage_pct, l.ref_des, l.note,
      exists (select 1 from plm_bom x where x.part_id = l.part_id and x.status = 'released') has_bom
    from plm_bom_line l join plm_part p on p.id = l.part_id where l.bom_id = $1 order by l.line_no`, [b.id])).rows;
  return b;
}

/** Released BOMs of the company (part -> structure), optionally with one part's BOM replaced (to cost a proposed revision). */
export async function releasedBoms(db: Db, c: string, replace?: { part_id: string; output_qty: number; lines: Line[] }) {
  const rows = (await db.query(`select b.part_id, b.output_qty::float output_qty, l.part_id child, l.qty::float qty, l.wastage_pct::float wastage_pct
    from plm_bom b left join plm_bom_line l on l.bom_id = b.id where b.company_id = $1 and b.status = 'released'`, [c])).rows;
  const m = new Map<string, { output_qty: number; lines: Line[] }>();
  for (const r of rows) { const x = m.get(r.part_id) ?? { output_qty: r.output_qty, lines: [] as Line[] }; if (r.child) x.lines.push({ part_id: r.child, qty: r.qty, wastage_pct: r.wastage_pct }); m.set(r.part_id, x); }
  if (replace) m.set(replace.part_id, { output_qty: replace.output_qty, lines: replace.lines });
  return m;
}
/** Own rate of each part: stock rate of its item (valuation today), else the part's unit cost, else the item's purchase rate. */
export async function partRates(db: Db, c: string) {
  const [ps, st] = await Promise.all([db.query(`select p.id, p.item_id, p.unit_cost::float unit_cost, i.purchase_rate::float prate from plm_part p left join item i on i.id = p.item_id where p.company_id = $1`, [c]),
    stockValuation(db, c, todayIst()).catch(() => [])]);
  const sr = new Map(st.map(r => [r.item_id, r.rate]));
  const m = new Map<string, number | null>();
  for (const p of ps.rows) { const s = p.item_id ? sr.get(p.item_id) : null; m.set(p.id, s && s > 0 ? s : p.unit_cost != null ? p.unit_cost : p.prate && p.prate > 0 ? p.prate : null); }
  return m;
}
export async function costOf(db: Db, c: string, partId: string, replace?: { part_id: string; output_qty: number; lines: Line[] }, cache?: { boms?: Map<string, any>; rates?: Map<string, number | null> }) {
  const boms = replace || !cache?.boms ? await releasedBoms(db, c, replace) : cache.boms; const rates = cache?.rates ?? await partRates(db, c);
  try { return rollUp(partId, boms, p => rates.get(p) ?? null); } catch { return { cost: 0, missing: [], loop: true } as any; }
}
/** Children of each part across released and in-work BOMs (to refuse loops). */
export async function childMap(db: Db, c: string) {
  const rows = (await db.query(`select distinct b.part_id, l.part_id child from plm_bom b join plm_bom_line l on l.bom_id = b.id where b.company_id = $1 and b.status <> 'superseded'`, [c])).rows;
  const m = new Map<string, string[]>(); for (const r of rows) m.set(r.part_id, [...(m.get(r.part_id) ?? []), r.child]); return (p: string) => m.get(p) ?? [];
}
