// ESG and BRSR reporting (ESG-01..10): one call registers every ESG route. Sold alone, in bundles or in the full ERP (module key "esg").
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { esgDb } from './common.ts';
import { registerEsgSetup } from './setup.ts';
import { registerEsgData } from './data.ts';
import { registerEsgReport } from './report.ts';

export function registerEsg(app: FastifyInstance, db: pg.Pool) {
  const E = esgDb(db);
  registerEsgSetup(app, db, E); registerEsgData(app, db, E); registerEsgReport(app, db, E);
}
