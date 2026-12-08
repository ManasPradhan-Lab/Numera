// eCommerce sync (ECM-01..10): one call registers every route. Sold alone, in bundles or in the full ERP (module key "ecommerce").
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { books } from './books.ts';
import { engine } from './engine.ts';
import { registerEcomChannels } from './channels.ts';
import { registerEcomOrders } from './orders.ts';
import { registerEcomPayments } from './payments.ts';
import { registerEcomTax } from './tax.ts';

export function registerEcommerce(app: FastifyInstance, db: pg.Pool, opts: { scheduler?: boolean } = {}) {
  const B = books(app, db); const E = engine(db, B);
  registerEcomChannels(app, db, B, E, opts); registerEcomOrders(app, db, B, E); registerEcomPayments(app, db, B, E); registerEcomTax(app, db, B, E);
}
