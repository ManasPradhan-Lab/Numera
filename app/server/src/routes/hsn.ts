// AI-10 HSN and GST rate finder: suggestions from an item name, and a check of every item's rate against the
// rate in force today for its HSN. Suggestions only: a person confirms before anything changes.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h, str } from './common.ts';
import { suggestHsn, entryFor, NOTIFICATION, RATE_FROM } from '../lib/hsn.ts';

type Db = pg.Pool | pg.PoolClient;

/** Items whose GST rate in force today differs from the rate listed for their HSN. */
export async function rateMismatches(db: Db, c: string) {
  const items = (await db.query(`select i.id, i.name, i.hsn, (select t.gst_rate::float from item_tax t where t.item_id = i.id and t.valid_from <= current_date order by t.valid_from desc limit 1) rate
    from item i where i.company_id = $1 and i.is_active and i.hsn is not null order by i.name`, [c])).rows;
  return items.flatMap((i: any) => { const e = entryFor(i.hsn); return e && i.rate != null && i.rate !== e.rate ? [{ id: i.id, name: i.name, hsn: i.hsn, rate: i.rate, expected: e.rate, desc: e.desc, note: e.note || null, notification: NOTIFICATION(e.rate), from: RATE_FROM }] : []; });
}

export function registerHsn(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/hsn/suggest', h(async (req) => {
    companyOf(req); const q = str(req.query?.q, 120);
    return suggestHsn(q).map(e => ({ hsn: e.hsn, desc: e.desc, rate: e.rate, service: !!e.service, note: e.note || null, confidence: e.confidence, notification: NOTIFICATION(e.rate), from: RATE_FROM }));
  }));
  app.get('/api/hsn/check', h(async (req) => rateMismatches(db, companyOf(req))));
}
