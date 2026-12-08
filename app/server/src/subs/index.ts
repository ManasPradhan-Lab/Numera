// Subscriptions and recurring billing (Sales › Subscriptions, SUB-xx). One register call, so the module plugs into the full
// ERP, a bundle or a standalone edition the same way.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { registerSubsCore } from './core.ts';
import { registerSubsBilling } from './billing.ts';
import { moduleOn } from '../lib/console.ts';

export function registerSubscriptions(app: FastifyInstance, db: pg.Pool, opts: { scheduler?: boolean } = {}) {
  registerSubsCore(app, db);
  registerSubsBilling(app, db, { scheduler: opts.scheduler, moduleOn: c => moduleOn(db, c, 'subscriptions') });   // CON-03: billing runs skip companies without the module
}
