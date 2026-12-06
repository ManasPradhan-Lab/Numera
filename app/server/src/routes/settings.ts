// CO01 Company settings: change a setting the app uses (owner only). The value must be of the default's type and, where listed, one of its options.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, audit, h } from './common.ts';

const UPI = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;
const RANGE: Record<string, [number, number]> = { 'sec.password_min_length': [8, 64], 'sec.lockout_after': [3, 20], 'sec.session_timeout_min': [5, 720], 'pur.po_approval_limit': [0, 1e12], 'sales.min_margin': [0, 99], 'acc.overdue_interest': [0, 60], 'acc.rbi_bank_rate': [0, 20] };

/** A company's value of a setting, else its default. */
export async function setting(db: pg.Pool | pg.PoolClient, c: string, key: string) {
  return (await db.query(`select coalesce((select value from company_setting where company_id = $1 and key = $2), (select value from setting_default where key = $2)) v`, [c, key])).rows[0]?.v;
}

export function registerSettings(app: FastifyInstance, db: pg.Pool) {
  app.put('/api/settings/:key', h(async (req) => {
    if (req.user?.role !== 'owner') throw new Bad('Only the owner can change company settings', 403);
    const c = companyOf(req); const key = String(req.params.key);
    const d = (await db.query('select key, value, options, editable, label from setting_default where key = $1', [key])).rows[0];
    if (!d) throw new Bad('No such setting', 404);
    if (!d.editable) throw new Bad(`${d.label} is not in use yet and cannot be changed here`, 409);
    let v = req.body?.value;
    if (typeof d.value === 'boolean') { if (typeof v !== 'boolean') throw new Bad(`${d.label}: choose yes or no`); }
    else if (typeof d.value === 'number') {
      v = Number(v); const [lo, hi] = RANGE[key] || [0, 1e12];
      if (!Number.isFinite(v) || v < lo || v > hi) throw new Bad(`${d.label}: enter a number from ${lo} to ${hi}`);
    } else {
      v = String(v ?? '').trim().slice(0, 200);
      if (d.options && !d.options.includes(v)) throw new Bad(`${d.label}: choose one of ${d.options.join(', ')}`);
      if (key === 'sales.upi_id' && v && !UPI.test(v)) throw new Bad('UPI ID looks wrong: it is like name@bank, for example sharmatraders@okhdfcbank');
    }
    const before = await setting(db, c, key);
    await db.query(`insert into company_setting (company_id, key, value, updated_by) values ($1,$2,$3,$4) on conflict (company_id, key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`,
      [c, key, JSON.stringify(v), req.user.id]);
    await audit(db, req, 'company_setting', key, 'update', { value: before }, { value: v });
    return { key, value: v };
  }));
}
