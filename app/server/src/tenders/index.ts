// Government tenders (GEM-01..10): one call registers every tender route. Sold alone, in bundles or in the full ERP (module key "tenders").
// Works without Sales, Treasury or the books; when they are on, a GeM order becomes a sales order, EMD and receipts are booked,
// and bank guarantees are kept in Treasury.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { registerTenderSetup } from './setup.ts';
import { registerTenderBids } from './bids.ts';
import { registerTenderSecurity } from './security.ts';
import { registerTenderOrders } from './orders.ts';
import { registerTenderDashboard } from './dashboard.ts';

export function registerTenders(app: FastifyInstance, db: pg.Pool) {
  // Fixed paths before /api/tenders/:id.
  registerTenderSetup(app, db); registerTenderSecurity(app, db); registerTenderOrders(app, db); registerTenderDashboard(app, db); registerTenderBids(app, db);
}
