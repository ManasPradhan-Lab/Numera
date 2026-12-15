// Bank feeds and UPI (BFU-01..08): one call registers every route. Sold alone, in bundles or in the full ERP (module key
// "bankfeeds", Accounting › Bank Feeds and UPI). Talks to the books only through common.ts.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { registerBfuFeeds } from './feeds.ts';
import { registerBfuRules } from './rules.ts';
import { registerBfuSettlements } from './settle.ts';
import { registerBfuDashboard } from './dashboard.ts';

export function registerBankFeeds(app: FastifyInstance, db: pg.Pool) {
  registerBfuFeeds(app, db); registerBfuRules(app, db); registerBfuSettlements(app, db); registerBfuDashboard(app, db);
}
