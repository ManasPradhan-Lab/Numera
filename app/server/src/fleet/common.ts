// Helpers shared by the fleet routes: lookups by id within the company, document numbers, odometer readings, uploaded files.
import type pg from 'pg';
import { Bad } from '../routes/common.ts';

export const FILE_MAX = 3 * 1024 * 1024;
/** A data: URL from the browser -> bytes and type. Photos (JPEG, PNG, WebP) and, where allowed, PDF. */
export function upload(v: unknown, pdf = false): { data: Buffer; mime: string } | null {
  if (!v) return null;
  const m = /^data:((?:image\/(?:jpeg|png|webp))|application\/pdf);base64,(.+)$/.exec(String(v));
  if (!m || (!pdf && m[1] === 'application/pdf')) throw new Bad(pdf ? 'Attach a JPEG, PNG, WebP photo or a PDF' : 'The photo must be a JPEG, PNG or WebP image');
  const data = Buffer.from(m[2], 'base64'); if (data.length > FILE_MAX) throw new Bad('The file is over 3 MB');
  return { data, mime: m[1] };
}

export function fleetDb(db: pg.Pool) {
  const one = async (sql: string, args: any[]) => (await db.query(sql, args).catch(() => ({ rows: [] as any[] }))).rows[0];
  return {
    async vehicle(c: string, id: unknown) {
      const v = id ? await one(`select id, reg_no, kind, fuel, seats, tank_litres::float tank_litres, expected_kmpl::float expected_kmpl, odometer::float odometer, to_char(odometer_on,'YYYY-MM-DD') odometer_on,
        status, driver_id, cost_centre_id, van_godown_id, asset_id from fleet_vehicle where id = $1 and company_id = $2`, [id, c]) : null;
      if (!v) throw new Bad('Choose the vehicle'); return v;
    },
    async driver(c: string, id: unknown, need = false) {
      if (!id) { if (need) throw new Bad('Choose the driver'); return null; }
      const d = await one(`select id, name, active, advance_ledger_id, user_id, employee_id from fleet_driver where id = $1 and company_id = $2`, [id, c]);
      if (!d) throw new Bad('No driver like that'); return d;
    },
    async ledger(c: string, id: unknown, what = 'account') {
      if (!id) return null; const l = await one(`select id, name from ledger where id = $1 and company_id = $2`, [id, c]); if (!l) throw new Bad(`Choose the ${what} from this company's ledgers`); return l;
    },
    /** Next number in a series like FT/0001, retried if two users save at once. */
    async numbered<T>(c: string, table: string, prefix: string, insert: (n: string) => Promise<T>): Promise<T> {
      for (let k = 0; k < 5; k++) {
        const n = prefix + '/' + String(+(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from ${table} where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0');
        try { return await insert(n); } catch (e: any) { if (e.code !== '23505') throw e; }
      }
      throw new Bad('Could not number it: try again', 409);
    },
    /** Records an odometer reading and moves the vehicle's odometer forward when the reading is the latest. */
    async reading(c: string, vehicle: string, on: string, reading: number, source: string, ref?: string | null) {
      if (!(reading >= 0)) return;
      await db.query(`insert into fleet_odometer (company_id, vehicle_id, on_date, reading, source, ref_id) values ($1,$2,$3,$4,$5,$6)`, [c, vehicle, on, reading, source, ref ?? null]);
      await db.query(`update fleet_vehicle set odometer = $3, odometer_on = $4 where id = $1 and company_id = $2 and (odometer <= $3) and (odometer_on is null or odometer_on <= $4 or odometer < $3)`, [vehicle, c, reading, on]);
    },
  };
}
