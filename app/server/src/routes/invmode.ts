// INV-14 Inventory-only mode: the company switch (setting inv.inventory_only) and which godowns each user may use.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, audit } from './common.ts';
import { setting } from './settings.ts';

export function registerInvMode(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/inventory/access', h(async (req) => {
    const c = companyOf(req);
    const people = (await db.query(`select u.id, u.name, u.email, r.code role, coalesce((select array_agg(ug.godown_id) from user_godown ug where ug.user_id = u.id and ug.company_id = $1), '{}') godowns
      from user_company uc join app_user u on u.id = uc.user_id join role r on r.id = uc.role_id where uc.company_id = $1 order by u.name`, [c])).rows;
    const godowns = (await db.query('select id, name, is_wip, is_rejected, job_ledger_id is not null job from godown where company_id = $1 order by name', [c])).rows;
    return { inventory_only: (await setting(db, c, 'inv.inventory_only')) === true, people, godowns: godowns.filter((g: any) => !g.is_wip && !g.is_rejected && !g.job) };
  }));
  app.put('/api/inventory/access/:user', h(async (req) => {
    const c = companyOf(req); if (req.user?.role !== 'owner') throw new Bad('Only the owner can limit users to godowns', 403);
    const u = (await db.query('select u.name, r.code role from user_company uc join app_user u on u.id = uc.user_id join role r on r.id = uc.role_id where uc.user_id = $1 and uc.company_id = $2', [req.params.user, c])).rows[0];
    if (!u) throw new Bad('No such user in this company', 404);
    const ids = [...new Set((Array.isArray(req.body?.godown_ids) ? req.body.godown_ids : []).map(String))];
    if (ids.length && u.role === 'owner') throw new Bad('The owner always sees every godown');
    const ok = (await db.query('select id from godown where company_id = $1 and id = any($2::uuid[])', [c, ids])).rows.map((r: any) => r.id);
    if (ok.length !== ids.length) throw new Bad('Choose godowns of this company');
    await db.query('delete from user_godown where user_id = $1 and company_id = $2', [req.params.user, c]);
    for (const g of ids) await db.query('insert into user_godown (user_id, company_id, godown_id) values ($1,$2,$3)', [req.params.user, c, g]);
    await audit(db, req, 'app_user', req.params.user, 'update', null, { godowns: ids.length ? ids : 'all' });
    return { ok: true, user: u.name, godowns: ids };
  }));
}
