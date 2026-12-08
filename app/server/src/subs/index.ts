// Subscriptions and recurring billing (Sales › Subscriptions, SUB-xx). One register call, so the module plugs into the full
// ERP, a bundle or a standalone edition the same way.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { registerSubsCore } from './core.ts';
import { registerSubsBilling } from './billing.ts';
import { registerSubsUsage } from './usage.ts';
import { registerSubsRenewals } from './renewals.ts';
import { registerSubsRevRec } from './revrec.ts';
import { registerSubsPortal } from './portal.ts';
import { registerSubsAnalytics } from './analytics.ts';
import { moduleOn } from '../lib/console.ts';

export function registerSubscriptions(app: FastifyInstance, db: pg.Pool, opts: { scheduler?: boolean } = {}) {
  registerSubsCore(app, db);
  const on = (c: string) => moduleOn(db, c, 'subscriptions');
  registerSubsBilling(app, db, { scheduler: opts.scheduler, moduleOn: on });   // CON-03: billing runs skip companies without the module
  registerSubsUsage(app, db);
  registerSubsRenewals(app, db, { scheduler: opts.scheduler, moduleOn: on });
  registerSubsRevRec(app, db);
  registerSubsPortal(app, db, { moduleOn: on });
  registerSubsAnalytics(app, db);   // SUB-09: public routes check the module is on
}
