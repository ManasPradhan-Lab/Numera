// PLT-02 Audit trail: every change to the books is already written to audit_log (append-only: a database trigger refuses
// edits and deletes). This reads it back: who changed what and when, with the before and after values, for the owner,
// accountant and CA reviewer of the company.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h } from './common.ts';

const SEE = ['owner', 'accountant', 'ca_reviewer'];
const isDate = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const str = (v: any, n: number) => String(v ?? '').trim().slice(0, n);

export function registerAuditTrail(app: FastifyInstance, db: pg.Pool) {
  const must = (req: any) => { if (!SEE.includes(req.user.role)) throw new Bad('The edit log is for the owner, accountant and CA reviewer', 403); };

  app.get('/api/audit', h(async (req) => {
    must(req); const c = companyOf(req); const q: any = req.query || {};
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const to = isDate(q.to) ? q.to : today; const from = isDate(q.from) ? q.from : to;
    if (from > to) throw new Bad('The first date is after the last date');
    const limit = Math.min(Math.max(Number(q.limit) || 200, 1), 1000);
    const rows = (await db.query(`select a.id, to_char(a.at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI:SS') at, a.entity, a.entity_id, a.action, a.before, a.after,
        coalesce(u.name, 'System') user_name
      from audit_log a left join app_user u on u.id = a.user_id
      where a.company_id = $1 and (a.at at time zone 'Asia/Kolkata')::date between $2 and $3
        and ($4 = '' or a.entity = $4) and ($5 = '' or a.action = $5) and ($6::uuid is null or a.user_id = $6)
        and ($7 = '' or a.entity_id ilike '%' || $7 || '%' or a.after::text ilike '%' || $7 || '%' or a.before::text ilike '%' || $7 || '%')
      order by a.at desc, a.id desc limit $8`,
      [c, from, to, str(q.entity, 40), str(q.action, 20), /^[0-9a-f-]{36}$/i.test(q.user || '') ? q.user : null, str(q.q, 60), limit + 1])).rows;
    return { from, to, more: rows.length > limit, rows: rows.slice(0, limit) };
  }));

  // The choices for the filters: kinds of record, actions and people seen in this company's log.
  app.get('/api/audit/choices', h(async (req) => {
    must(req); const c = companyOf(req);
    const entities = (await db.query(`select distinct entity from audit_log where company_id = $1 order by 1`, [c])).rows.map((r: any) => r.entity);
    const actions = (await db.query(`select distinct action from audit_log where company_id = $1 order by 1`, [c])).rows.map((r: any) => r.action);
    const users = (await db.query(`select distinct u.id, u.name from audit_log a join app_user u on u.id = a.user_id where a.company_id = $1 order by u.name`, [c])).rows;
    return { entities, actions, users };
  }));
}
