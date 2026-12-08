// Licences talk to the rest of Numera only through this file (sold alone, in bundles or in the full ERP): ledgers and vouchers
// for fees and penalties, users and branches for the pick lists, the company mail server for reminders. A licences-only edition
// replaces these functions; everything else in server/src/lic/ uses lic_* tables.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { Bad, mustEdit } from '../routes/common.ts';
import { sysLedger } from '../routes/gst.ts';
import { smtpSend } from '../routes/mail.ts';
import { moduleOn } from '../lib/console.ts';
import { TYPES, TYPE_BY_CODE, type LicType } from './types.ts';

export type Db = pg.Pool | pg.PoolClient;
export const edit = (req: any) => mustEdit(req, 'acc');
export const canEdit = (req: any) => { try { edit(req); return true; } catch { return false; } };
export const FEE: [string, string] = ['lic_fees', 'Licence and Registration Fees'];
export const PREPAID: [string, string] = ['lic_prepaid', 'Prepaid Licence Fees'];
export const PENALTY: [string, string] = ['lic_penalty', 'Penalties and Compounding Fees'];

export const FILE_MAX = 5 * 1024 * 1024;
/** A file from the browser as a data: URL (PDF, pictures, Word or Excel). */
export function upload(v: unknown, name: unknown): { data: Buffer; mime: string; name: string } {
  const m = /^data:([^;,]*)(?:;[^,]*)?;base64,(.*)$/s.exec(String(v || ''));
  if (!m) throw new Bad('Attach the file');
  const mime = m[1] || 'application/octet-stream';
  if (!/^(application\/pdf|image\/(jpeg|png|webp)|application\/(msword|vnd\.openxmlformats-officedocument\.[a-z.]+|vnd\.ms-excel)|text\/plain)$/.test(mime)) throw new Bad('Attach a PDF, a picture, or a Word or Excel file');
  const data = Buffer.from(m[2], 'base64'); if (!data.length) throw new Bad('The file is empty'); if (data.length > FILE_MAX) throw new Bad('The file is over 5 MB');
  return { data, mime, name: String(name || 'file').replace(/[\\/:*?"<>|\r\n]+/g, '_').slice(0, 120) || 'file' };
}

/** Ready types plus the company's own. */
export async function allTypes(db: Db, c: string): Promise<LicType[]> {
  const own = (await db.query(`select code, name, category, authority, law, validity_months, lead_days, docs, returns from lic_type where company_id = $1 order by name`, [c])).rows;
  return [...TYPES, ...own.map((t: any) => ({ ...t, authority: t.authority ?? '', law: t.law ?? '', own: true }))];
}
export async function typeOf(db: Db, c: string, code: unknown): Promise<LicType> {
  const k = String(code || ''); if (TYPE_BY_CODE[k]) return TYPE_BY_CODE[k];
  const t = k.startsWith('X-') ? (await db.query(`select code, name, category, authority, law, validity_months, lead_days, docs, returns from lic_type where company_id = $1 and code = $2`, [c, k])).rows[0] : null;
  if (!t) throw new Bad('Choose the kind of licence'); return { ...t, own: true };
}

/** Next number in a series like LR/0001, retried if two people save at once. */
export async function numbered<T>(db: Db, c: string, table: string, prefix: string, insert: (n: string) => Promise<T>): Promise<T> {
  for (let k = 0; k < 5; k++) {
    const n = prefix + String(+(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from ${table} where company_id = $1 and number like $2`, [c, prefix + '%'])).rows[0].n + 1).padStart(4, '0');
    try { return await insert(n); } catch (e: any) { if (e.code !== '23505') throw e; }
  }
  throw new Bad('Could not number it: try again', 409);
}

export function books(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: FastifyRequest, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j;
  };
  const api = {
    moduleOn: (c: string, key: string) => moduleOn(db, c, key),
    feeLedger: async (c: string) => { const s = (await db.query(`select fee_ledger_id from lic_setting where company_id = $1`, [c])).rows[0]?.fee_ledger_id; return s || sysLedger(db, c, FEE[0], FEE[1], 'ie'); },
    prepaidLedger: (c: string) => sysLedger(db, c, PREPAID[0], PREPAID[1], 'la'),
    penaltyLedger: (c: string) => sysLedger(db, c, PENALTY[0], PENALTY[1], 'ie'),
    /** Cash or bank ledger of this company (fees and penalties are paid from one). */
    async moneyLedger(c: string, id: unknown): Promise<string> {
      const r = id ? (await db.query(`with recursive up(id, parent_id, code) as (select g.id, g.parent_id, g.code from ledger l join account_group g on g.id = l.group_id where l.id = $2 and l.company_id = $1
          union all select g.id, g.parent_id, g.code from account_group g join up on g.id = up.parent_id) select array_agg(code) codes from up`, [c, id]).catch(() => ({ rows: [] as any[] }))).rows[0]?.codes as string[] | null : null;
      if (!r || !r.some(x => ['cash', 'bank', 'bod'].includes(x))) throw new Bad('Choose the cash or bank account it was paid from'); return String(id);
    },
    /** Payment voucher: debit lines, paid from one cash or bank ledger. */
    async pay(req: FastifyRequest, c: string, p: { date: string; narration: string; from: string; lines: { ledger_id: string; amount: number; narration?: string }[] }) {
      const total = Math.round(p.lines.reduce((s, l) => s + l.amount, 0) * 100) / 100; if (!(total > 0)) throw new Bad('Nothing to post');
      const bank = !!(await db.query(`select 1 from ledger l join account_group g on g.id = l.group_id where l.id = $1 and g.code in ('bank','bod')`, [p.from])).rowCount;
      const lines: any[] = p.lines.filter(l => l.amount > 0).map(l => ({ ledger_id: l.ledger_id, dr: l.amount, narration: l.narration }));
      lines.push({ ledger_id: p.from, cr: total, ...(bank ? { bank: { mode: 'neft', instrument_date: p.date } } : {}) });
      const v = await call(req, 'POST', '/api/vouchers', { type: 'payment', date: p.date, narration: p.narration, lines });
      return { id: v.id as string, number: v.number as string, approval: v.approval as string | undefined };
    },
    /** Journal moving the used part of prepaid fees to expense. */
    async journal(req: FastifyRequest, c: string, p: { date: string; narration: string; dr: string; cr: string; amount: number }) {
      const v = await call(req, 'POST', '/api/vouchers', { type: 'journal', date: p.date, narration: p.narration, lines: [{ ledger_id: p.dr, dr: p.amount }, { ledger_id: p.cr, cr: p.amount }] });
      return { id: v.id as string, number: v.number as string };
    },
    async lists(c: string) {
      const q = async (sql: string) => (await db.query(sql, [c]).catch(() => ({ rows: [] as any[] }))).rows;
      const [users, branches, money] = await Promise.all([
        q(`select u.id, u.name, u.email from user_company uc join app_user u on u.id = uc.user_id where uc.company_id = $1 order by u.name`),
        q(`select id, name from branch where company_id = $1 order by name`),
        q(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.is_active and g.code in ('cash','bank','bod') order by l.name`)]);
      return { users, branches, money };
    },
    /** Plain e-mail through the company's own mail server; null when none is set up. */
    async sendMail(c: string, m: { to: string; subject: string; body: string }) {
      const cfg = (await db.query('select * from mail_setting where company_id = $1', [c])).rows[0]; if (!cfg) return null;
      const id = (await db.query(`insert into mail_log (company_id, kind, to_addr, subject, body, auto, status) values ($1,'reminder',$2,$3,$4,true,'queued') returning id`, [c, m.to, m.subject, m.body])).rows[0].id;
      try { const mid = await smtpSend(cfg, { to: m.to, subject: m.subject, text: m.body } as any); await db.query(`update mail_log set status = 'sent', attempts = attempts + 1, message_id = $2, sent_at = now() where id = $1`, [id, mid]); return { ok: true as const };
      } catch (e: any) { await db.query(`update mail_log set status = 'failed', error = $2, attempts = attempts + 1 where id = $1`, [id, String(e?.message || e).slice(0, 300)]); return { ok: false as const, error: String(e?.message || e) }; }
    },
  };
  return api;
}
export type Books = ReturnType<typeof books>;
