// HDK-06 Helpdesk reports (HDA1): volume, SLA met %, first-response and resolution times in working hours, agents and teams,
// backlog ageing and customer satisfaction, for a date range. The figures are worked out by pure functions (tested).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h } from '../routes/common.ts';
import { workingBetween, type Cal } from './hours.ts';

const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
export const AGE_BUCKETS: [string, number][] = [['Under 1 day', 1], ['1 to 3 days', 3], ['3 to 7 days', 7], ['7 to 14 days', 14], ['Over 14 days', Infinity]];
export const ageBucket = (days: number) => AGE_BUCKETS.findIndex(([, d]) => days < d);
const pct = (a: number, b: number) => b ? Math.round(1000 * a / b) / 10 : null;
const avg = (xs: number[]) => xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : null;
export const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

export type Row = { created_at: Date | string; first_response_at?: Date | string | null; resolved_at?: Date | string | null; first_due_at?: Date | string | null; resolve_due_at?: Date | string | null;
  paused_minutes?: number; first_breached?: boolean; resolve_breached?: boolean; csat?: number | null };
const ms = (d: any) => d ? new Date(d).getTime() : null;
/** SLA and time figures for a set of tickets: first response is met when it came before its due time, resolution likewise (clock pauses taken off). */
export function slaFigures(rows: Row[], cal: Cal) {
  const fr: number[] = [], rs: number[] = []; let frMet = 0, frN = 0, rsMet = 0, rsN = 0;
  const cs = rows.map(r => r.csat).filter((x): x is number => typeof x === 'number');
  for (const r of rows) {
    const c = ms(r.created_at)!, f = ms(r.first_response_at), v = ms(r.resolved_at);
    if (f) { fr.push(workingBetween(c, f, cal)); if (r.first_due_at) { frN++; if (f <= ms(r.first_due_at)! && !r.first_breached) frMet++; } }
    else if (r.first_breached) frN++;
    if (v) { rs.push(Math.max(0, workingBetween(c, v, cal) - (r.paused_minutes || 0))); if (r.resolve_due_at) { rsN++; if (!r.resolve_breached && v <= ms(r.resolve_due_at)!) rsMet++; } }
    else if (r.resolve_breached) rsN++;
  }
  return { tickets: rows.length, responded: fr.length, resolved: rs.length, fr_met_pct: pct(frMet, frN), res_met_pct: pct(rsMet, rsN), fr_avg: avg(fr), fr_median: median(fr), res_avg: avg(rs), res_median: median(rs),
    csat_n: cs.length, csat_avg: cs.length ? Math.round(10 * cs.reduce((s, x) => s + x, 0) / cs.length) / 10 : null, csat_pct: pct(cs.filter(x => x >= 4).length, cs.length) };
}

export function registerHelpdeskReports(app: FastifyInstance, db: pg.Pool, calOf: (c: string) => Promise<Cal>) {
  app.get('/api/hd/reports', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    const to = isDate(q.to) ? q.to : today, from = isDate(q.from) ? q.from : new Date(Date.parse(to) - 29 * 86400000).toISOString().slice(0, 10);
    if (from > to) throw new Bad('From date is after the To date'); if (Date.parse(to) - Date.parse(from) > 366 * 86400000) throw new Bad('Pick a range of a year or less');
    const cal = await calOf(c);
    const inRange = `(t.created_at at time zone 'Asia/Kolkata')::date between $2::date and $3::date`;
    const rows = (await db.query(`select t.*, a.name agent, tm.name team from hd_ticket t left join app_user a on a.id = t.agent_id left join hd_team tm on tm.id = t.team_id
      where t.company_id = $1 and t.status <> 'merged' and ${inRange} order by t.created_at limit 20000`, [c, from, to])).rows;
    const group = (key: (r: any) => string | null, label: string) => { const m = new Map<string, any[]>(); for (const r of rows) { const k = key(r) || label; if (!m.has(k)) m.set(k, []); m.get(k)!.push(r); }
      return [...m.entries()].map(([name, rs]) => ({ name, open: rs.filter(r => ['new', 'open', 'pending', 'on_hold'].includes(r.status)).length, ...slaFigures(rs, cal) })).sort((a, b) => b.tickets - a.tickets); };
    const days = (await db.query(`select to_char(d, 'YYYY-MM-DD') as day,
        (select count(*)::int from hd_ticket t where t.company_id = $1 and t.status <> 'merged' and (t.created_at at time zone 'Asia/Kolkata')::date = d) created,
        (select count(*)::int from hd_ticket t where t.company_id = $1 and t.status <> 'merged' and (t.resolved_at at time zone 'Asia/Kolkata')::date = d) resolved
      from generate_series($2::date, $3::date, interval '1 day') d order by d`, [c, from, to])).rows;
    const now = Date.now();
    const backlog = (await db.query(`select priority, created_at from hd_ticket where company_id = $1 and status in ('new','open','pending','on_hold')`, [c])).rows;
    const ageing = AGE_BUCKETS.map(([name]) => ({ name, urgent: 0, high: 0, medium: 0, low: 0, total: 0 }));
    for (const b of backlog) { const i = ageBucket((now - new Date(b.created_at).getTime()) / 86400000); (ageing[i] as any)[b.priority]++; ageing[i].total++; }
    const comments = (await db.query(`select t.id, t.number, t.subject, t.csat, t.csat_comment, to_char(t.csat_at at time zone 'Asia/Kolkata','YYYY-MM-DD') at, a.name agent from hd_ticket t left join app_user a on a.id = t.agent_id
      where t.company_id = $1 and t.csat is not null and (t.csat_at at time zone 'Asia/Kolkata')::date between $2::date and $3::date order by t.csat, t.csat_at desc limit 50`, [c, from, to])).rows;
    const dist = [1, 2, 3, 4, 5].map(s => ({ score: s, n: rows.filter(r => r.csat === s).length }));
    return { from, to, totals: { ...slaFigures(rows, cal), open: rows.filter(r => ['new', 'open', 'pending', 'on_hold'].includes(r.status)).length, backlog: backlog.length },
      days, channels: group(r => r.channel, 'other'), categories: group(r => r.category, 'No category'), priorities: group(r => r.priority, 'medium'),
      agents: group(r => r.agent, 'Unassigned'), teams: group(r => r.team, 'No team'), ageing, csat: { dist, comments } };
  }));
}
