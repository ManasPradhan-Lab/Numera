// AI-08 Supplier scores: GET /api/suppliers/scores for every supplier with purchases, GET /api/suppliers/:id/score for one
// (used before paying it).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h } from './common.ts';
import { supplierScores } from '../lib/supplierscore.ts';

export function registerSupplierScore(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/suppliers/scores', h(async (req) => supplierScores(db, companyOf(req))));
  app.get('/api/suppliers/:id/score', h(async (req) => {
    const c = companyOf(req);
    if (!(await db.query('select 1 from ledger where id = $1 and company_id = $2', [req.params.id, c])).rowCount) throw new Bad('No such ledger', 404);
    const r = await supplierScores(db, c, req.params.id);
    return { covered: r.covered, score: r.scores[0] ?? null };
  }));
}
