// TSH-02: a person's time in a week that is submitted or approved is locked (projects, tickets and the weekly grid all check).
import type pg from 'pg';
import { Bad } from '../routes/common.ts';

/** Monday of the week a yyyy-mm-dd falls in. */
export function mondayOf(d: string) { const t = new Date(d + 'T00:00:00Z'); const w = (t.getUTCDay() + 6) % 7; return new Date(t.getTime() - w * 86400000).toISOString().slice(0, 10); }
export async function weekLocked(db: pg.Pool | pg.PoolClient, company: string, user: string | null | undefined, date: string) {
  if (!user) return null;
  return (await db.query(`select status from tsx_week where company_id = $1 and user_id = $2 and week_start = $3 and status in ('submitted','approved')`, [company, user, mondayOf(date)]).catch(() => ({ rows: [] as any[] }))).rows[0]?.status ?? null;
}
export async function mustBeOpenWeek(db: pg.Pool | pg.PoolClient, company: string, user: string | null | undefined, date: string) {
  const s = await weekLocked(db, company, user, date);
  if (s) throw new Bad(`The week of ${mondayOf(date).split('-').reverse().join('-')} is ${s}: ask for it to be sent back to change its time`, 409);
}
