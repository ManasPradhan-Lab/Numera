// PLT-16 Saved report views: a name for a report's period and filters, kept for one user or shared with the company.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, str, audit } from './common.ts';

const REL = ['today', 'this_month', 'last_month', 'this_quarter', 'last_quarter', 'this_fy', 'last_fy'];
const isDate = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

export function registerViews(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/views', h(async (req) => {
    const c = companyOf(req); const screen = str((req.query as any)?.screen, 60);
    return (await db.query(`select v.id, v.screen, v.name, v.params, v.shared, v.user_id = $2 mine, u.name by from report_view v join app_user u on u.id = v.user_id
      where v.company_id = $1 and v.screen = $3 and (v.user_id = $2 or v.shared) order by v.name`, [c, req.user.id, screen])).rows;
  }));
  app.post('/api/views', h(async (req) => {
    const c = companyOf(req); const b = req.body || {};
    const screen = str(b.screen, 60), name = str(b.name, 60); if (!screen) throw new Bad('Which report?'); if (!name) throw new Bad('Give the view a name');
    const p = b.params && typeof b.params === 'object' ? b.params : {};
    if (p.rel != null && !REL.includes(p.rel)) throw new Bad('Unknown period');
    if (p.rel == null && ((p.from && !isDate(p.from)) || (p.to && !isDate(p.to)))) throw new Bad('Dates are not valid');
    const extra = p.extra && typeof p.extra === 'object' ? p.extra : undefined;
    if (extra && JSON.stringify(extra).length > 2000) throw new Bad('Too many filters to save');
    const params = { rel: p.rel ?? null, from: p.rel ? null : p.from || null, to: p.rel ? null : p.to || null, ...(extra ? { extra } : {}) };
    const shared = !!b.shared;
    if (shared && !['owner', 'admin', 'accountant'].includes(req.user.role)) throw new Bad('Only owners and accountants can share a view', 403);
    try {
      const r = (await db.query(`insert into report_view (company_id, user_id, screen, name, params, shared) values ($1,$2,$3,$4,$5,$6) returning id`, [c, req.user.id, screen, name, params, shared])).rows[0];
      await audit(db, req, 'report_view', r.id, 'insert', null, { screen, name, params, shared });
      return { id: r.id };
    } catch (e: any) { if (e?.code === '23505') throw new Bad(`You already have a view called ${name} here`, 409); throw e; }
  }));
  app.delete('/api/views/:id', h(async (req) => {
    const c = companyOf(req);
    const r = await db.query(`delete from report_view where id = $1 and company_id = $2 and user_id = $3 returning name`, [req.params.id, c, req.user.id]);
    if (!r.rowCount) throw new Bad('Only the person who saved a view can remove it', 403);
    return { ok: true };
  }));
}
