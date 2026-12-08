// Helpers shared by the tender routes: who may edit, settings and profile, numbering, files, calls into other modules.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, mustEdit } from '../routes/common.ts';
import { sysLedger } from '../routes/gst.ts';
import { moduleOn } from '../lib/console.ts';
import type { Profile } from './core.ts';

export type Db = pg.Pool | pg.PoolClient;
/** Owner, accountant and sales staff may change tenders; everyone signed in may look. */
export const edit = (req: any) => mustEdit(req, 'sales');
export const n = (v: any) => v === '' || v == null ? null : Number(v);

export async function settings(db: Db, c: string) {
  await db.query(`insert into gt_settings (company_id) values ($1) on conflict do nothing`, [c]);
  const s = (await db.query(`select profile, crac_days, pay_days, ld_pct_week::float ld_pct_week, ld_cap_pct::float ld_cap_pct, bank_rate::float bank_rate, margin_pct::float margin_pct from gt_settings where company_id = $1`, [c])).rows[0];
  return s as { profile: Profile & Record<string, any>; crac_days: number; pay_days: number; ld_pct_week: number; ld_cap_pct: number; bank_rate: number; margin_pct: number };
}

/** Next number in a series like TND/0001, retried if two people save at once. */
export async function numbered<T>(db: Db, c: string, table: string, prefix: string, insert: (n: string) => Promise<T>): Promise<T> {
  for (let k = 0; k < 5; k++) {
    const no = prefix + String(+(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from ${table} where company_id = $1 and number like $2`, [c, prefix + '%'])).rows[0].n + 1).padStart(4, '0');
    try { return await insert(no); } catch (e: any) { if (e.code !== '23505') throw e; }
  }
  throw new Bad('Could not number it: try again', 409);
}

export const FILE_MAX = 5 * 1024 * 1024;
/** A file from the browser as a data: URL (certificates, PDFs, pictures). */
export function upload(v: unknown, name: unknown): { data: Buffer; mime: string; name: string } {
  const m = /^data:([^;,]*)(?:;[^,]*)?;base64,(.*)$/s.exec(String(v || ''));
  if (!m) throw new Bad('Attach the file');
  const data = Buffer.from(m[2], 'base64'); if (!data.length) throw new Bad('The file is empty'); if (data.length > FILE_MAX) throw new Bad('The file is over 5 MB');
  return { data, mime: m[1] || 'application/octet-stream', name: String(name || 'file').replace(/[\\/:*?"<>|\r\n]+/g, '_').slice(0, 120) || 'file' };
}

export async function users(db: Db, c: string) {
  return (await db.query(`select u.id, u.name from user_company uc join app_user u on u.id = uc.user_id where uc.company_id = $1 order by u.name`, [c])).rows;
}

/** Calls another module's API as the signed-in user (so their role and the module switches apply). Throws Bad with its error. */
export function caller(app: FastifyInstance) {
  return async (req: any, method: string, url: string, payload?: unknown) => {
    const r = await app.inject({ method: method as any, url, payload: payload as any, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = r.body ? JSON.parse(r.body) : null;
    if (r.statusCode !== 200) throw new Bad(body?.error || `Could not do it (${r.statusCode})`, r.statusCode === 403 ? 403 : 400);
    return body;
  };
}
export const on = (db: Db, c: string, key: string) => moduleOn(db, c, key);
/** Ledgers the tender entries use, made on first use. */
export const L = {
  emd: (db: Db, c: string) => sysLedger(db, c, 'emd_deposits', 'EMD and Security Deposits', 'dep'),
  forfeit: (db: Db, c: string) => sysLedger(db, c, 'emd_forfeited', 'EMD and Security Forfeited', 'ie'),
  tds: (db: Db, c: string) => sysLedger(db, c, 'tds_receivable', 'TDS Receivable', 'ca'),
  gstTds: (db: Db, c: string) => sysLedger(db, c, 'gst_tds_receivable', 'GST TDS Receivable (s.51)', 'ca'),
  ld: (db: Db, c: string) => sysLedger(db, c, 'liquidated_damages', 'Liquidated Damages', 'ie'),
  other: (db: Db, c: string) => sysLedger(db, c, 'tender_deductions', 'Deductions by Government Buyers', 'ie'),
};
export async function bankLedger(db: Db, c: string, id: unknown) {
  const r = id ? (await db.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code in ('bank','cash','bod')`, [id, c]).catch(() => ({ rows: [] as any[] }))).rows[0] : null;
  if (!r) throw new Bad('Choose the bank account'); return r.id as string;
}
