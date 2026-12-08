// WA-08 Delivery status and costs, WA-10 WhatsApp dashboard. Costs are at the company's rates per category (Meta's India
// rates by default), service replies inside the monthly free allowance cost nothing, and Marketing campaign messages are
// counted with the rest so the WhatsApp bill is seen in one place.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h, str } from '../routes/common.ts';
import { showPhone } from '../mkt/common.ts';
import { PURPOSES, monthSpend, waSetting } from './common.ts';

const isMonth = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}$/.test(v);
const istMonth = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 7);

export function registerWaReports(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/wa/messages', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    return (await db.query(`select m.id, m.dir, m.kind, left(m.body, 200) body, m.purpose, m.category, m.status, m.error, m.cost_inr::float cost, m.free, m.by_bot, k.phone, k.name, t.name template, p.name number, u.name by,
        to_char(m.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, to_char(m.delivered_at at time zone 'Asia/Kolkata','HH24:MI') delivered, to_char(m.read_at at time zone 'Asia/Kolkata','HH24:MI') read
      from wa_message m join wa_conversation k on k.id = m.conversation_id left join mkt_template t on t.id = m.template_id left join mkt_provider p on p.id = m.provider_id left join app_user u on u.id = m.by_user
      where m.company_id = $1 and m.dir <> 'note' and ($2 = '' or m.status = $2) and ($3 = '' or m.purpose = $3) and ($4 = '' or m.dir = $4) order by m.created_at desc limit 500`,
      [c, str(q.status, 20), str(q.purpose, 30), ['in', 'out'].includes(q.dir) ? q.dir : ''])).rows.map((r: any) => ({ ...r, phone: showPhone(r.phone) })); }));

  /** Cost by month and category, by purpose (which module), by number; the free allowance; spend against the limit. */
  app.get('/api/wa/costs', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const s = await waSetting(db, c);
    const month = isMonth(q.month) ? q.month : istMonth();
    const from = `${month}-01`;
    const rng = `created_at >= ($2::date)::timestamp at time zone 'Asia/Kolkata' and created_at < (($2::date + interval '1 month'))::timestamp at time zone 'Asia/Kolkata'`;
    const byCat = (await db.query(`select coalesce(category,'service') category, count(*)::int n, count(*) filter (where free)::int free, sum(cost_inr)::float cost from wa_message
      where company_id = $1 and dir = 'out' and status not in ('failed','skipped') and ${rng} group by 1 order by 1`, [c, from])).rows;
    const camp = (await db.query(`select count(*)::int n, coalesce(sum(cost_inr),0)::float cost from mkt_message where company_id = $1 and channel = 'whatsapp' and not is_test and status not in ('failed','skipped','queued','bounced') and ${rng}`, [c, from])).rows[0];
    const byPurpose = (await db.query(`select coalesce(purpose,'other') purpose, count(*)::int n, sum(cost_inr)::float cost, count(*) filter (where status = 'failed')::int failed from wa_message
      where company_id = $1 and dir = 'out' and status <> 'skipped' and ${rng} group by 1 order by cost desc, n desc`, [c, from])).rows.map((r: any) => ({ ...r, label: PURPOSES[r.purpose]?.label ?? ({ chat: 'Chat replies', chat_template: 'Chat started by us', bot: 'Bot answers', away: 'Away messages', broadcast: 'Broadcasts', other: 'Other' } as any)[r.purpose] ?? r.purpose }));
    if (camp.n) byPurpose.push({ purpose: 'campaign', label: 'Marketing campaigns', n: camp.n, cost: camp.cost, failed: 0 });
    const byNumber = (await db.query(`select coalesce(p.name, 'Test mode') number, count(*) filter (where m.category = 'service')::int service, count(*)::int n, sum(m.cost_inr)::float cost from wa_message m left join mkt_provider p on p.id = m.provider_id
      where m.company_id = $1 and m.dir = 'out' and m.status not in ('failed','skipped') and m.created_at >= ($2::date)::timestamp at time zone 'Asia/Kolkata' and m.created_at < ($2::date + interval '1 month')::timestamp at time zone 'Asia/Kolkata' group by 1 order by 1`, [c, from])).rows;
    const months = (await db.query(`select to_char(created_at at time zone 'Asia/Kolkata','YYYY-MM') as month, coalesce(category,'service') category, sum(cost_inr)::float cost, count(*)::int n from wa_message
      where company_id = $1 and dir = 'out' and status not in ('failed','skipped') and created_at > now() - interval '6 months' group by 1, 2 order by 1`, [c])).rows;
    const spend = await monthSpend(db, c);
    const test = !(await db.query(`select 1 from mkt_provider where company_id = $1 and channel = 'whatsapp' and active and kind <> 'test'`, [c])).rows[0];
    return { month, rates: s.rates, free_service: s.free_service, by_category: byCat, by_purpose: byPurpose, by_number: byNumber, months,
      total: Math.round((byCat.reduce((a: number, r: any) => a + r.cost, 0) + camp.cost) * 100) / 100, this_month_spend: Math.round(spend * 100) / 100,
      limit: s.monthly_limit, alert: s.monthly_limit > 0 && spend >= s.monthly_limit * s.alert_pct / 100, test_mode: test }; }));

  app.get('/api/wa/dashboard', h(async (req) => { const c = companyOf(req); const s = await waSetting(db, c);
    const k = (await db.query(`select count(*) filter (where status = 'open')::int open, count(*) filter (where status = 'open' and assigned_to is null)::int unassigned,
        coalesce(sum(unread) filter (where status = 'open'), 0)::int unread, count(*) filter (where last_in_at > now() - interval '24 hours')::int window_open from wa_conversation where company_id = $1`, [c])).rows[0];
    const m = (await db.query(`select count(*) filter (where dir = 'in')::int received, count(*) filter (where dir = 'out' and status <> 'skipped')::int sent,
        count(*) filter (where dir = 'out' and status in ('delivered','read'))::int delivered, count(*) filter (where dir = 'out' and status = 'read')::int read, count(*) filter (where dir = 'out' and status = 'failed')::int failed,
        count(*) filter (where dir = 'out' and status = 'skipped')::int skipped, count(*) filter (where dir = 'out' and by_bot)::int bot
      from wa_message where company_id = $1 and created_at > now() - interval '30 days'`, [c])).rows[0];
    const resp = (await db.query(`select percentile_cont(0.5) within group (order by extract(epoch from (first_reply_at - created_at)) / 60)::float mins from wa_conversation where company_id = $1 and first_reply_at is not null and created_at > now() - interval '30 days'`, [c])).rows[0].mins;
    const consent = (await db.query(`select count(*) filter (where value = 'yes')::int optin, count(*) filter (where value = 'no')::int optout from mkt_consent_log where company_id = $1 and channel = 'whatsapp' and at > now() - interval '30 days'`, [c])).rows[0];
    const agents = (await db.query(`select u.name, count(distinct m.conversation_id)::int chats, count(*)::int replies from wa_message m join app_user u on u.id = m.by_user
      where m.company_id = $1 and m.dir = 'out' and m.created_at > now() - interval '30 days' group by u.name order by replies desc limit 20`, [c])).rows;
    const days = (await db.query(`select to_char(d, 'YYYY-MM-DD') as day, coalesce(x.inn, 0) received, coalesce(x.outn, 0) sent from generate_series((now() at time zone 'Asia/Kolkata')::date - 13, (now() at time zone 'Asia/Kolkata')::date, interval '1 day') d
      left join (select (created_at at time zone 'Asia/Kolkata')::date dd, count(*) filter (where dir = 'in')::int inn, count(*) filter (where dir = 'out' and status <> 'skipped')::int outn from wa_message where company_id = $1 and created_at > now() - interval '15 days' group by 1) x on x.dd = d::date order by d`, [c])).rows;
    const orders = (await db.query(`select count(*) filter (where status = 'new')::int new, count(*) filter (where status = 'converted' and created_at > now() - interval '30 days')::int converted,
        coalesce(sum(total) filter (where status = 'converted' and created_at > now() - interval '30 days'), 0)::float value from wa_order where company_id = $1`, [c])).rows[0];
    const pays = (await db.query(`select count(*) filter (where status = 'reported')::int to_post, coalesce(sum(amount) filter (where status = 'paid' and paid_on > current_date - 30), 0)::float collected from wa_pay_link where company_id = $1`, [c])).rows[0];
    const tpl = (await db.query(`select count(*) filter (where wa_status = 'approved')::int approved, count(*) filter (where wa_status in ('draft','submitted'))::int waiting, count(*) filter (where wa_status = 'rejected')::int rejected from mkt_template where company_id = $1 and channel = 'whatsapp' and not archived`, [c])).rows[0];
    const numbers = (await db.query(`select p.name, p.kind, n.quality, n.tier from mkt_provider p left join wa_number n on n.provider_id = p.id where p.company_id = $1 and p.channel = 'whatsapp' and p.active order by p.is_default desc`, [c])).rows;
    const spend = await monthSpend(db, c);
    return { chats: k, messages: m, rates: { delivered: m.sent ? Math.round(m.delivered / m.sent * 1000) / 10 : 0, read: m.sent ? Math.round(m.read / m.sent * 1000) / 10 : 0 },
      first_reply_mins: resp == null ? null : Math.round(resp), consent, agents, days, orders, pays, templates: tpl, numbers,
      spend: Math.round(spend * 100) / 100, limit: s.monthly_limit, alert: s.monthly_limit > 0 && spend >= s.monthly_limit * s.alert_pct / 100 }; }));
}
