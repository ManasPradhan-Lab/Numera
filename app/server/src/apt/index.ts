// Appointments (APT-01..06): one call registers every route and the reminder sweep. Sold alone, in bundles or in the full
// ERP (module key "appointments"); staff planning is its own module (pln/, key "staffplan").
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { registerAptSetup } from './setup.ts';
import { registerAptBook } from './book.ts';
import { registerAptPub, APT_PUB_OPEN } from './pub.ts';
import { aptPay, APT_GATEWAY_OPEN } from './pay.ts';
import { aptSweep } from './notify.ts';

export const APT_OPEN = [...APT_PUB_OPEN, ...APT_GATEWAY_OPEN];
export { aptSweep };

export function registerAppointments(app: FastifyInstance, db: pg.Pool, opts: { scheduler?: boolean } = {}) {
  const P = aptPay(app, db);
  registerAptSetup(app, db); registerAptBook(app, db, P); registerAptPub(app, db, P);
  if (opts.scheduler) { const tick = () => aptSweep(db).catch(e => app.log.error(e)); setTimeout(tick, 40000).unref(); setInterval(tick, 5 * 60000).unref(); }
}
