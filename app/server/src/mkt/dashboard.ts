// MKT-10 Marketing dashboard: audience growth and who can be reached, messages and costs by channel, best campaigns
// with sales after them, journeys at work, NPS, sign-ups, opt-outs and bounces, for the last N days.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h } from '../routes/common.ts';
import { campaignRevenue } from './sources.ts';

export async function dashboard(db: pg.Pool | pg.PoolClient, c: string, days: number) {
  const q = async (sql: string, args: any[] = [c, days]) => (await db.query(sql, args)).rows;
  const since = `now() - make_interval(days => $2)`;
  const [aud] = await q(`select count(*)::int contacts, count(*) filter (where created_at > ${since})::int added,
      count(*) filter (where email is not null and email_status = 'ok' and consent_email <> 'no')::int email_ok, count(*) filter (where phone is not null and phone_status = 'ok' and consent_sms = 'yes')::int sms_ok,
      count(*) filter (where phone is not null and phone_status = 'ok' and consent_whatsapp = 'yes')::int whatsapp_ok, count(*) filter (where ledger_id is not null)::int customers, count(*) filter (where lead_id is not null)::int leads
    from mkt_contact where company_id = $1`);
  const sources = await q(`select source, count(*)::int n from mkt_contact where company_id = $1 and created_at > ${since} group by 1 order by 2 desc`);
  const channels = await q(`select channel, count(*) filter (where status in ('sent','delivered','read','bounced'))::int sent, count(*) filter (where status in ('delivered','read'))::int delivered,
      count(*) filter (where opened_at is not null or read_at is not null)::int opened, count(*) filter (where clicked_at is not null)::int clicked, count(*) filter (where status in ('failed','bounced'))::int failed,
      count(*) filter (where status = 'skipped')::int skipped, count(*) filter (where journey_id is not null and status <> 'skipped')::int from_journeys, coalesce(sum(cost_inr),0)::float cost
    from mkt_message where company_id = $1 and not is_test and created_at > ${since} group by 1 order by 1`);
  const weeks = await q(`select to_char(date_trunc('week', sent_at at time zone 'Asia/Kolkata'),'YYYY-MM-DD') week, count(*)::int sent from mkt_message where company_id = $1 and not is_test and sent_at > ${since} group by 1 order by 1`);
  const camps = await q(`select cp.id, cp.number, cp.name, cp.channel, cp.status, cp.attribution_days, cp.other_cost::float other_cost, to_char(cp.launched_at at time zone 'Asia/Kolkata','YYYY-MM-DD') launched_on,
      count(m.id) filter (where m.status in ('sent','delivered','read','bounced'))::int sent, count(m.id) filter (where m.opened_at is not null or m.read_at is not null)::int opened, count(m.id) filter (where m.clicked_at is not null)::int clicked, coalesce(sum(m.cost_inr),0)::float cost
    from mkt_campaign cp left join mkt_message m on m.campaign_id = cp.id and not m.is_test where cp.company_id = $1 and cp.launched_at > ${since} group by cp.id order by cp.launched_at desc limit 20`);
  for (const cp of camps) { const r = await campaignRevenue(db, c, cp.id, cp.attribution_days); cp.revenue = r.amount; cp.buyers = r.buyers; cp.total_cost = Math.round((cp.cost + cp.other_cost) * 100) / 100; }
  camps.sort((a, b) => b.revenue - a.revenue || b.clicked - a.clicked);
  const [jr] = await q(`select count(distinct j.id) filter (where j.status = 'active')::int active, count(r.id) filter (where r.status = 'active')::int people_on, count(r.id) filter (where r.started_at > ${since})::int started, count(r.id) filter (where r.status = 'done' and r.ended_at > ${since})::int finished
    from mkt_journey j left join mkt_journey_run r on r.journey_id = j.id where j.company_id = $1`);
  const [nps] = await q(`select count(*)::int answers, count(*) filter (where a.score >= 9)::int promoters, count(*) filter (where a.score <= 6)::int detractors
    from mkt_survey_answer a join mkt_survey s on s.id = a.survey_id where s.company_id = $1 and s.kind = 'nps' and a.score is not null and a.created_at > ${since}`);
  const [answers] = await q(`select count(*)::int n from mkt_survey_answer a join mkt_survey s on s.id = a.survey_id where s.company_id = $1 and a.created_at > ${since}`);
  const [forms] = await q(`select count(*)::int signups, count(*) filter (where e.confirm_token is not null and e.confirmed_at is null)::int unconfirmed from mkt_form_entry e join mkt_form f on f.id = e.form_id where f.company_id = $1 and e.created_at > ${since}`);
  const [out] = await q(`select count(*) filter (where value = 'no')::int opted_out, count(*) filter (where value = 'yes')::int opted_in from mkt_consent_log where company_id = $1 and at > ${since}`);
  const [bounced] = await q(`select count(*)::int n from mkt_suppression where company_id = $1 and reason = 'bounced' and at > ${since}`);
  const sent = channels.reduce((a: number, r: any) => a + r.sent, 0);
  return { days, audience: aud, sources, channels, weeks, campaigns: camps, journeys: jr,
    nps: nps.answers ? { ...nps, score: Math.round((nps.promoters - nps.detractors) * 100 / nps.answers) } : null, survey_answers: answers.n, forms, consent: out, bounced: bounced.n,
    totals: { sent, cost: Math.round(channels.reduce((a: number, r: any) => a + r.cost, 0) * 100) / 100 + camps.reduce((a: number, r: any) => a + r.other_cost, 0), revenue: camps.reduce((a: number, r: any) => a + r.revenue, 0) } };
}

export function registerMktDashboard(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/mkt/dashboard', h(async (req) => { const d = Math.round(Number((req.query as any)?.days ?? 30)); return dashboard(db, companyOf(req), d >= 7 && d <= 365 ? d : 30); }));
}
