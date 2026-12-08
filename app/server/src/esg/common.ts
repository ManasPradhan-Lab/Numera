// Helpers shared by the ESG routes: first-use setup of a company (factors, policy rows), settings, checks of ids within
// the company, the year lock, evidence files.
import type pg from 'pg';
import { Bad } from '../routes/common.ts';
import { DEFAULT_FACTORS, fyOf, isPeriod } from './core.ts';

export const FILE_MAX = 3 * 1024 * 1024;
/** A data: URL from the browser -> bytes and type. Photos and PDF. */
export function upload(v: unknown): { data: Buffer; mime: string } | null {
  if (!v) return null;
  const m = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,(.+)$/.exec(String(v));
  if (!m) throw new Bad('Attach a JPEG, PNG, WebP photo or a PDF');
  const data = Buffer.from(m[2], 'base64'); if (data.length > FILE_MAX) throw new Bad('The file is over 3 MB');
  return { data, mime: m[1] };
}

export type EsgSettings = {
  ppp_rate?: number | null; ppp_year?: string; output_unit?: string; output?: Record<string, number>; revenue?: Record<string, number>; hours?: Record<string, number>;
  commute_km?: number; working_days?: number; worker_departments?: string[]; listed?: boolean; exchanges?: string; paid_up?: number; website?: string; contact?: string;
  boundary?: 'standalone' | 'consolidated'; assurance_by?: string; assurance_type?: string; nic?: string;
};

export function esgDb(db: pg.Pool) {
  const ready = new Set<string>();
  return {
    /** Puts the starting emission factors and the nine policy rows in place the first time a company opens ESG. */
    async ensure(c: string) {
      if (ready.has(c)) return;
      const n = (await db.query(`select count(*)::int n from esg_factor where company_id = $1`, [c])).rows[0].n;
      if (!n) for (const f of DEFAULT_FACTORS)
        await db.query(`insert into esg_factor (company_id, code, name, category, scope, unit, kg_per_unit, gj_per_unit, renewable, source, year) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) on conflict do nothing`,
          [c, f.code, f.name, f.category, f.scope, f.unit, f.kg, f.gj, !!f.renewable, f.source, f.year]);
      await db.query(`insert into esg_policy (company_id, principle) select $1, g from generate_series(1,9) g on conflict do nothing`, [c]);
      ready.add(c);
    },
    async settings(c: string): Promise<EsgSettings> { return (await db.query(`select data from esg_settings where company_id = $1`, [c])).rows[0]?.data ?? {}; },
    async site(c: string, id: unknown) {
      if (!id) return null; const s = (await db.query(`select id, name from esg_site where id = $1 and company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0];
      if (!s) throw new Bad('No site like that'); return s.id as string;
    },
    async factor(c: string, id: unknown) {
      const f = id ? (await db.query(`select id, code, name, category, scope, unit, kg_per_unit::float kg_per_unit, gj_per_unit::float gj_per_unit, renewable, active from esg_factor where id = $1 and company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0] : null;
      if (!f) throw new Bad('Choose what was used (the emission factor)'); return f;
    },
    async factorByCode(c: string, code: string) {
      await this.ensure(c);
      return (await db.query(`select id, code, name, category, scope, unit, kg_per_unit::float kg_per_unit, gj_per_unit::float gj_per_unit, renewable from esg_factor where company_id = $1 and code = $2`, [c, code])).rows[0] ?? null;
    },
    /** Throws when the month's year has been approved and locked. */
    async open(c: string, period: unknown) {
      if (!isPeriod(period)) throw new Bad('Give the month like 2026-04');
      const fy = fyOf(period);
      if ((await db.query(`select 1 from esg_lock where company_id = $1 and fy = $2`, [c, fy])).rowCount) throw new Bad(`${fy} is approved and locked. Unlock it in ESG Settings to change it`, 409);
      return period;
    },
    async locked(c: string) { return (await db.query(`select fy from esg_lock where company_id = $1`, [c])).rows.map((r: any) => r.fy as string); },
  };
}
export type EsgDb = ReturnType<typeof esgDb>;
