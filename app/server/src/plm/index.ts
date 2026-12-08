// Product lifecycle management (PLM-01..08): one call registers every PLM route. Sold alone, in bundles or in the full ERP (module key "plm").
// Works without Manufacturing, Inventory or Costing; when they are on, a released BOM revision becomes the manufacturing BOM,
// open production orders can move to it, and the standard cost is updated.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { registerPlmParts } from './parts.ts';
import { registerPlmBoms } from './boms.ts';
import { registerPlmDocs } from './docs.ts';
import { registerPlmChanges } from './changes.ts';
import { registerPlmDashboard } from './dashboard.ts';

export function registerPlm(app: FastifyInstance, db: pg.Pool) {
  const P = registerPlmParts(app, db); registerPlmBoms(app, db); registerPlmDocs(app, db);
  const C = registerPlmChanges(app, db, P.whereUsed); registerPlmDashboard(app, db, C.ecoList);
}
