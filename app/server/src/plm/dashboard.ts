// PLM-08 dashboard (what needs attention in engineering) and the alerts it adds to the common Alerts list.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h, todayIst } from '../routes/common.ts';
import { days } from './core.ts';

export function registerPlmDashboard(app: FastifyInstance, db: pg.Pool, ecoList: (c: string, user: string, q: any) => Promise<any[]>) {
  const summary = async (c: string, user: string) => {
    const on = todayIst(), m0 = on.slice(0, 8) + '01';
    const [life, ecr, docs, rel, cyc, ecos] = await Promise.all([
      db.query(`select lifecycle, count(*)::int n from plm_part where company_id = $1 group by lifecycle`, [c]),
      db.query(`select count(*) filter (where status = 'new')::int new, count(*) filter (where status = 'accepted')::int accepted from plm_ecr where company_id = $1`, [c]),
      db.query(`select d.number, d.title, u.name by_user, to_char(d.checked_out_at at time zone 'Asia/Kolkata','YYYY-MM-DD') since from plm_doc d join app_user u on u.id = d.checked_out_by where d.company_id = $1 order by d.checked_out_at`, [c]),
      db.query(`select p.number, p.name, r.rev, r.lifecycle, to_char(r.on_date,'YYYY-MM-DD') on_date, e.number eco from plm_part_rev r join plm_part p on p.id = r.part_id left join plm_eco e on e.id = r.eco_id
        where p.company_id = $1 and r.on_date >= $2 and (r.note like 'BOM rev%' or r.eco_id is not null) order by r.at desc limit 20`, [c, m0]),
      db.query(`select to_char(created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') made, to_char(applied_on,'YYYY-MM-DD') applied from plm_eco where company_id = $1 and status = 'applied' and applied_on >= current_date - 90`, [c]),
      ecoList(c, user, {})]);
    const open = ecos.filter(e => ['draft', 'in_review', 'approved'].includes(e.status));
    const cycle = cyc.rows.length ? Math.round(cyc.rows.reduce((a: number, r: any) => a + Math.max(0, days(r.made, r.applied)), 0) / cyc.rows.length * 10) / 10 : null;
    const byStage: Record<string, number> = {}; for (const e of open) { const k = e.status === 'approved' ? 'Approved, to apply' : e.stage || e.status; byStage[k] = (byStage[k] || 0) + 1; }
    return { lifecycle: Object.fromEntries(life.rows.map((r: any) => [r.lifecycle, r.n])), parts: life.rows.reduce((a: number, r: any) => a + r.n, 0),
      ecr, ecr_new: ecr.rows[0].new, ecr_accepted: ecr.rows[0].accepted, open: open.length, waiting_me: open.filter(e => e.waiting_me).length, overdue: open.filter(e => e.overdue).length,
      to_apply: open.filter(e => e.status === 'approved' && (!e.effective_on || e.effective_on <= on)).length, by_stage: byStage, cycle_days: cycle, applied_90: cyc.rows.length,
      checked_out: docs.rows, releases: rel.rows, open_list: open.slice(0, 15) };
  };
  app.get('/api/plm/dashboard', h(async (req) => { const s: any = await summary(companyOf(req), req.user.id); delete s.ecr; return s; }));
  app.get('/api/plm/alerts', h(async (req) => { const s = await summary(companyOf(req), req.user.id); const out: any[] = [];
    const add = (a: any) => { if (a.count > 0) out.push(a); };
    add({ code: 'plm_waiting', level: 'warn', title: `${s.waiting_me} change order${s.waiting_me > 1 ? 's' : ''} waiting for your approval`, detail: s.open_list.filter((e: any) => e.waiting_me).slice(0, 3).map((e: any) => `${e.number} ${e.title}`).join(', '), count: s.waiting_me, go: 'PLE1' });
    add({ code: 'plm_overdue', level: 'error', title: `${s.overdue} change order${s.overdue > 1 ? 's' : ''} past due`, detail: 'Past the due date and not applied', count: s.overdue, go: 'PLE1' });
    add({ code: 'plm_apply', level: 'warn', title: `${s.to_apply} approved change order${s.to_apply > 1 ? 's' : ''} to apply`, detail: 'Approved and in effect: apply them so production uses the new revision', count: s.to_apply, go: 'PLE1' });
    add({ code: 'plm_ecr', level: 'info', title: `${s.ecr_new} new change request${s.ecr_new > 1 ? 's' : ''}`, detail: 'Accept, reject or turn into a change order', count: s.ecr_new, go: 'PLR1' });
    return out; }));
}
