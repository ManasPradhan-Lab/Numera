// MKT-05 Campaigns: one message to lists (minus exclusion lists) by email, SMS or WhatsApp, now or at a time, with an
// optional A/B test that sends the better version to the rest, and a second person's approval for large sends.
// MKT-06 Tracking and results: opens (pixel), clicks (link counter), delivery and read reports, leads and sales after
// the campaign (from CRM and the books, through sources.ts), cost and return.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, num, str } from '../routes/common.ts';
import { moduleOn } from '../lib/console.ts';
import { CHANNELS, type Channel, isUuid, settingOf } from './common.ts';
import { listMembers } from './audience.ts';
import { smsParts } from './templates.ts';
import { providerFor } from './providers.ts';
import { addrOf, blocks } from './sender.ts';
import { campaignLeads, campaignRevenue, crmCampaigns } from './sources.ts';

type Db = pg.Pool | pg.PoolClient;
const LIVE = ['waiting_approval', 'scheduled', 'sending', 'paused'];

/** The contacts a campaign reaches: members of its lists, less members of its exclusion lists. */
export async function audienceOf(db: Db, c: string, cp: { list_ids: string[]; exclude_list_ids: string[] }) {
  const lists = (await db.query(`select id, kind, rules from mkt_list where company_id = $1 and id = any($2::uuid[])`, [c, [...cp.list_ids, ...cp.exclude_list_ids]])).rows;
  const take = new Map<string, any>(), drop = new Set<string>();
  for (const l of lists) for (const k of await listMembers(db, c, l)) (cp.exclude_list_ids.includes(l.id) ? drop.add(k.id) : take.set(k.id, k));
  return [...take.values()].filter(k => !drop.has(k.id));
}

/** Who will get it, who will not and why, and what it may cost. */
export async function estimate(db: Db, c: string, cp: any) {
  const people = await audienceOf(db, c, cp); const s = await settingOf(db, c);
  const why = await blocks(db, c, people, cp.channel, s, cp.promo);
  const reasons: Record<string, number> = {}; let eligible = 0;
  for (const k of people) { const w = why.get(k.id); if (w) reasons[w] = (reasons[w] ?? 0) + 1; else eligible++; }
  const t = (await db.query(`select * from mkt_template where id = $1`, [cp.template_id])).rows[0];
  const p = await providerFor(db, c, cp.channel, cp.provider_id).catch(() => providerFor(db, c, cp.channel));
  const parts = cp.channel === 'sms' && t ? smsParts(t.body || '').parts : 1;
  const rate = p.kind === 'test' || p.kind === 'smtp' ? 0 : p.rate_inr;
  return { audience: people.length, eligible, skipped: people.length - eligible, reasons, provider: p.name, test_mode: p.kind === 'test', parts, cost: Math.round(eligible * rate * parts * 100) / 100,
    needs_approval: s.approval_above === 0 || eligible > s.approval_above, approval_above: s.approval_above, people, why };
}

/** Puts the messages in the queue: skipped rows with the reason, the rest queued as A, B (test groups) or W (waits for the winner). */
export async function prepare(db: Db, c: string, cp: any, user: string | null) {
  const e = await estimate(db, c, cp);
  const ok = e.people.filter(k => !e.why.get(k.id));
  for (let i = ok.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ok[i], ok[j]] = [ok[j], ok[i]]; }
  const ab = !!cp.template_b_id && cp.ab_percent > 0;
  const test = ab ? Math.max(2, Math.round(ok.length * cp.ab_percent / 100)) : 0;
  const rows: any[][] = [];
  ok.forEach((k, i) => { const v = !ab ? null : i < test / 2 ? 'A' : i < test ? 'B' : 'W';
    rows.push([k.id, addrOf(k, cp.channel), v, v === 'B' ? cp.template_b_id : cp.template_id, 'queued', null]); });
  for (const k of e.people) { const w = e.why.get(k.id); if (w) rows.push([k.id, addrOf(k, cp.channel) || '-', null, cp.template_id, 'skipped', w]); }
  for (let i = 0; i < rows.length; i += 500) {
    const part = rows.slice(i, i + 500);
    await db.query(`insert into mkt_message (company_id, campaign_id, channel, provider_id, contact_id, to_addr, variant, template_id, status, skip_reason, body, created_by)
      select $1, $2, $3, $4, x.k, x.a, x.v, x.t, x.s, x.r, '', $5 from unnest($6::uuid[], $7::text[], $8::text[], $9::uuid[], $10::text[], $11::text[]) as x(k, a, v, t, s, r)
      on conflict do nothing`, [c, cp.id, cp.channel, cp.provider_id, user, ...[0, 1, 2, 3, 4, 5].map(n => part.map(r => r[n]))]);
  }
  const later = cp.scheduled_at && new Date(cp.scheduled_at).getTime() > Date.now();
  await db.query(`update mkt_campaign set status = $2, launched_at = coalesce(launched_at, now()), updated_at = now() where id = $1`, [cp.id, later ? 'scheduled' : 'sending']);
  return { queued: ok.length, skipped: e.people.length - ok.length, status: later ? 'scheduled' : 'sending', test_mode: e.test_mode };
}

/** Rate of the A/B metric for each version. */
async function abStats(db: Db, id: string) {
  return (await db.query(`select variant, count(*) filter (where status in ('sent','delivered','read','bounced'))::int sent,
      count(*) filter (where opened_at is not null or read_at is not null)::int opened, count(*) filter (where clicked_at is not null)::int clicked, count(*) filter (where read_at is not null)::int read
      from mkt_message where campaign_id = $1 and variant in ('A','B') group by 1 order by 1`, [id])).rows;
}
/** After the test hours, picks the version with the better rate (A on a tie) so the rest get it. */
export async function decideWinners(db: Db) {
  const due = (await db.query(`select cp.id, cp.ab_metric from mkt_campaign cp where cp.status = 'sending' and cp.template_b_id is not null and cp.ab_winner is null and cp.ab_percent > 0
      and (select min(sent_at) from mkt_message where campaign_id = cp.id and variant in ('A','B')) < now() - make_interval(hours => cp.ab_hours)`)).rows;
  for (const cp of due) {
    const st = await abStats(db, cp.id); const rate = (v: string) => { const r = st.find((x: any) => x.variant === v); return r && r.sent ? r[cp.ab_metric === 'click' ? 'clicked' : cp.ab_metric === 'read' ? 'read' : 'opened'] / r.sent : 0; };
    await db.query(`update mkt_campaign set ab_winner = $2, updated_at = now() where id = $1 and ab_winner is null`, [cp.id, rate('B') > rate('A') ? 'B' : 'A']);
  }
  return due.length;
}
/** Starts scheduled campaigns that are due and closes campaigns with nothing left to send. */
export async function tickCampaigns(db: Db) {
  const started = (await db.query(`update mkt_campaign set status = 'sending', updated_at = now() where status = 'scheduled' and scheduled_at <= now() returning id`)).rowCount ?? 0;
  const done = (await db.query(`update mkt_campaign cp set status = 'sent', finished_at = now(), updated_at = now() where status = 'sending'
      and not exists (select 1 from mkt_message m where m.campaign_id = cp.id and m.status = 'queued') returning id`)).rowCount ?? 0;
  return { started, done };
}

/** Counts for one campaign or all (by campaign). */
const COUNTS = `count(*) filter (where status <> 'skipped')::int recipients, count(*) filter (where status = 'skipped')::int skipped, count(*) filter (where status = 'queued')::int queued,
  count(*) filter (where status in ('sent','delivered','read'))::int sent, count(*) filter (where status in ('delivered','read'))::int delivered, count(*) filter (where read_at is not null)::int read,
  count(*) filter (where opened_at is not null or read_at is not null)::int opened, count(*) filter (where clicked_at is not null)::int clicked,
  count(*) filter (where status = 'failed')::int failed, count(*) filter (where status = 'bounced')::int bounced, coalesce(sum(cost_inr),0)::float cost`;

export async function campaignReport(db: Db, c: string, cp: any) {
  const t = (await db.query(`select ${COUNTS} from mkt_message where campaign_id = $1 and not is_test`, [cp.id])).rows[0];
  const reasons = (await db.query(`select skip_reason reason, count(*)::int n from mkt_message where campaign_id = $1 and status = 'skipped' group by 1 order by 2 desc`, [cp.id])).rows;
  const errors = (await db.query(`select left(error, 120) error, count(*)::int n from mkt_message where campaign_id = $1 and status = 'failed' group by 1 order by 2 desc limit 10`, [cp.id])).rows;
  const links = (await db.query(`select k.url, count(*)::int clicks, count(distinct k.message_id)::int people from mkt_click k join mkt_message m on m.id = k.message_id where m.campaign_id = $1 group by 1 order by 2 desc limit 50`, [cp.id])).rows;
  const unsub = (await db.query(`select count(distinct l.contact_id)::int n from mkt_consent_log l join mkt_message m on m.contact_id = l.contact_id and m.campaign_id = $1 and m.sent_at is not null
      where l.value = 'no' and l.channel = $2 and l.at >= m.sent_at and l.at < m.sent_at + interval '7 days'`, [cp.id, cp.channel])).rows[0].n;
  const leads = await campaignLeads(db, c, cp.id, cp.attribution_days, cp.crm_campaign_id);
  const revenue = await campaignRevenue(db, c, cp.id, cp.attribution_days);
  const cost = Math.round((t.cost + Number(cp.other_cost)) * 100) / 100;
  const pct = (a: number, b: number) => b ? Math.round(a * 1000 / b) / 10 : 0;
  return { ...t, unsubscribed: unsub, rates: { delivery: pct(t.delivered, t.sent), open: pct(t.opened, t.sent), click: pct(t.clicked, t.sent), click_to_open: pct(t.clicked, t.opened), unsub: pct(unsub, t.sent) },
    reasons, errors, links, ab: cp.template_b_id ? { metric: cp.ab_metric, winner: cp.ab_winner, versions: await abStats(db, cp.id) } : null,
    leads, revenue, other_cost: Number(cp.other_cost), total_cost: cost, roi: cost ? Math.round((revenue.amount - cost) * 100 / cost) / 100 : null,
    attribution_note: `Leads with a recipient's email or mobile (or from the CRM campaign) and sales to recipients who are customers, within ${cp.attribution_days} days of their message.` };
}

export function registerMktCampaigns(app: FastifyInstance, db: pg.Pool) {
  const campOf = async (c: string, id: string) => { if (!isUuid(id)) throw new Bad('No campaign like that', 404);
    const r = (await db.query(`select * from mkt_campaign where id = $1 and company_id = $2`, [id, c])).rows[0]; if (!r) throw new Bad('No campaign like that', 404); return r; };
  const base = (req: any) => `${req.protocol}://${req.headers.host}`;
  const fields = async (c: string, b: any, old: any = {}) => {
    const name = str(b.name ?? old.name, 120); if (!name) throw new Bad('Give the campaign a name');
    const channel = (b.channel ?? old.channel) as Channel; if (!CHANNELS.includes(channel)) throw new Bad('Choose email, SMS or WhatsApp');
    const tpl = async (id: any, what: string) => { if (!isUuid(id)) throw new Bad(`Choose the ${what}`);
      const t = (await db.query(`select id, channel, archived from mkt_template where id = $1 and company_id = $2`, [id, c])).rows[0];
      if (!t) throw new Bad(`No ${what} like that`, 404); if (t.channel !== channel) throw new Bad(`The ${what} is for ${t.channel}, not ${channel}`); if (t.archived) throw new Bad(`The ${what} is archived`); return t.id; };
    const template_id = await tpl(b.template_id ?? old.template_id, 'template');
    const bId = b.template_b_id === undefined ? old.template_b_id : b.template_b_id || null;
    const template_b_id = bId ? await tpl(bId, 'version B template') : null; if (template_b_id && template_b_id === template_id) throw new Bad('Version B must be a different template');
    const ab_percent = template_b_id ? Math.round(Number(b.ab_percent ?? old.ab_percent ?? 20)) : 0; if (template_b_id && !(ab_percent >= 5 && ab_percent <= 50)) throw new Bad('Test group is 5% to 50% of the audience');
    const ab_metric = String(b.ab_metric ?? old.ab_metric ?? (channel === 'email' ? 'open' : 'read')); if (!['open', 'click', 'read'].includes(ab_metric)) throw new Bad('Pick the winner by opens, clicks or reads');
    if (ab_metric === 'open' && channel !== 'email') throw new Bad('SMS and WhatsApp have no opens: pick by clicks or reads');
    const ab_hours = Math.round(Number(b.ab_hours ?? old.ab_hours ?? 4)); if (!(ab_hours >= 1 && ab_hours <= 72)) throw new Bad('Test time is 1 to 72 hours');
    const ids = (v: any) => [...new Set((Array.isArray(v) ? v : []).filter(isUuid))] as string[];
    const list_ids = b.list_ids === undefined ? old.list_ids ?? [] : ids(b.list_ids); if (!list_ids.length) throw new Bad('Choose at least one list');
    const exclude_list_ids = (b.exclude_list_ids === undefined ? old.exclude_list_ids ?? [] : ids(b.exclude_list_ids)).filter((x: string) => !list_ids.includes(x));
    const n = (await db.query(`select count(*)::int n from mkt_list where company_id = $1 and id = any($2::uuid[])`, [c, [...list_ids, ...exclude_list_ids]])).rows[0].n;
    if (n !== list_ids.length + exclude_list_ids.length) throw new Bad('A list chosen is not there any more');
    const pid = b.provider_id === undefined ? old.provider_id : b.provider_id || null;
    if (pid) { const p = (await db.query(`select channel from mkt_provider where id = $1 and company_id = $2 and active`, [isUuid(pid) ? pid : null, c])).rows[0]; if (!p) throw new Bad('That sending service is not there or is switched off'); if (p.channel !== channel) throw new Bad('That sending service is for ' + p.channel); }
    const crm = b.crm_campaign_id === undefined ? old.crm_campaign_id : b.crm_campaign_id || null;
    if (crm && !(await db.query(`select 1 from crm_campaign where id = $1 and company_id = $2`, [isUuid(crm) ? crm : null, c])).rows[0]) throw new Bad('No CRM campaign like that');
    const attribution_days = Math.round(Number(b.attribution_days ?? old.attribution_days ?? 30)); if (!(attribution_days >= 1 && attribution_days <= 180)) throw new Bad('Count results for 1 to 180 days');
    const other_cost = num(b.other_cost ?? old.other_cost ?? 0); if (other_cost < 0) throw new Bad('Other cost cannot be below zero');
    const sch = b.scheduled_at === undefined ? old.scheduled_at : b.scheduled_at || null; const scheduled_at = sch ? new Date(sch) : null;
    if (scheduled_at && isNaN(scheduled_at.getTime())) throw new Bad('Send time is not a date and time');
    if (scheduled_at && scheduled_at.getTime() > Date.now() + 180 * 864e5) throw new Bad('Schedule within 180 days');
    return { name, channel, template_id, template_b_id, ab_percent, ab_metric, ab_hours, list_ids, exclude_list_ids, provider_id: pid, promo: b.promo === undefined ? old.promo ?? true : b.promo !== false,
      crm_campaign_id: crm, attribution_days, other_cost, scheduled_at, note: b.note === undefined ? old.note ?? null : str(b.note, 1000) || null };
  };

  app.get('/api/mkt/campaigns', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select cp.id, cp.number, cp.name, cp.channel, cp.status, cp.ab_winner, cp.template_b_id is not null ab, t.name template,
        to_char(cp.scheduled_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') scheduled_at, to_char(cp.launched_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') launched_at, s.*
      from mkt_campaign cp join mkt_template t on t.id = cp.template_id
      left join lateral (select ${COUNTS} from mkt_message where campaign_id = cp.id and not is_test) s on true
      where cp.company_id = $1 order by cp.created_at desc limit 500`, [c])).rows; }));
  app.get('/api/mkt/campaigns/:id', h(async (req) => { const c = companyOf(req); const cp = await campOf(c, req.params.id);
    const by = (await db.query(`select (select name from app_user where id = $1) launched_by, (select name from app_user where id = $2) approved_by`, [cp.launched_by, cp.approved_by])).rows[0];
    return { ...cp, other_cost: Number(cp.other_cost), launched_by_name: by.launched_by, approved_by_name: by.approved_by,
      scheduled_at: cp.scheduled_at ? new Date(cp.scheduled_at).toISOString() : null, counts: (await db.query(`select ${COUNTS} from mkt_message where campaign_id = $1 and not is_test`, [cp.id])).rows[0] }; }));
  app.post('/api/mkt/campaigns', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const v = await fields(c, req.body || {});
    const no = (await db.query(`select 'MC/' || lpad((count(*) + 1)::text, 4, '0') n from mkt_campaign where company_id = $1`, [c])).rows[0].n;
    const id = (await db.query(`insert into mkt_campaign (company_id, number, name, channel, template_id, template_b_id, ab_percent, ab_metric, ab_hours, list_ids, exclude_list_ids, provider_id, promo, crm_campaign_id, attribution_days, other_cost, scheduled_at, note, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) returning id`, [c, no, v.name, v.channel, v.template_id, v.template_b_id, v.ab_percent, v.ab_metric, v.ab_hours, v.list_ids, v.exclude_list_ids, v.provider_id, v.promo, v.crm_campaign_id, v.attribution_days, v.other_cost, v.scheduled_at, v.note, req.user?.id ?? null])).rows[0].id;
    await audit(db, req, 'mkt_campaign', id, 'insert', null, { number: no, name: v.name, channel: v.channel }); return { id, number: no }; }));
  app.put('/api/mkt/campaigns/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const cp = await campOf(c, req.params.id);
    if (cp.status !== 'draft') { // after launch only the results settings can change
      const b: any = req.body || {}; const v = await fields(c, { ...cp, attribution_days: b.attribution_days, other_cost: b.other_cost, note: b.note, crm_campaign_id: b.crm_campaign_id }, cp);
      await db.query(`update mkt_campaign set attribution_days = $2, other_cost = $3, note = $4, crm_campaign_id = $5, updated_at = now() where id = $1`, [cp.id, v.attribution_days, v.other_cost, v.note, v.crm_campaign_id]);
      await audit(db, req, 'mkt_campaign', cp.id, 'update', { other_cost: cp.other_cost }, { other_cost: v.other_cost }); return { ok: true, only_results: true };
    }
    const v = await fields(c, req.body || {}, cp);
    await db.query(`update mkt_campaign set name=$2, channel=$3, template_id=$4, template_b_id=$5, ab_percent=$6, ab_metric=$7, ab_hours=$8, list_ids=$9, exclude_list_ids=$10, provider_id=$11, promo=$12, crm_campaign_id=$13, attribution_days=$14, other_cost=$15, scheduled_at=$16, note=$17, updated_at=now() where id=$1`,
      [cp.id, v.name, v.channel, v.template_id, v.template_b_id, v.ab_percent, v.ab_metric, v.ab_hours, v.list_ids, v.exclude_list_ids, v.provider_id, v.promo, v.crm_campaign_id, v.attribution_days, v.other_cost, v.scheduled_at, v.note]);
    await audit(db, req, 'mkt_campaign', cp.id, 'update', { name: cp.name }, { name: v.name }); return { ok: true }; }));
  app.delete('/api/mkt/campaigns/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const cp = await campOf(c, req.params.id);
    if (cp.status !== 'draft') throw new Bad('Only a draft can be deleted. Cancel it instead.', 409);
    await db.query(`delete from mkt_campaign where id = $1`, [cp.id]); await audit(db, req, 'mkt_campaign', cp.id, 'delete', { number: cp.number, name: cp.name }, null); return { ok: true }; }));
  app.post('/api/mkt/campaigns/:id/copy', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const cp = await campOf(c, req.params.id);
    const no = (await db.query(`select 'MC/' || lpad((count(*) + 1)::text, 4, '0') n from mkt_campaign where company_id = $1`, [c])).rows[0].n;
    const id = (await db.query(`insert into mkt_campaign (company_id, number, name, channel, template_id, template_b_id, ab_percent, ab_metric, ab_hours, list_ids, exclude_list_ids, provider_id, promo, crm_campaign_id, attribution_days, other_cost, note, created_by)
      select company_id, $2, left(name || ' (copy)', 120), channel, template_id, template_b_id, ab_percent, ab_metric, ab_hours, list_ids, exclude_list_ids, provider_id, promo, crm_campaign_id, attribution_days, 0, note, $3 from mkt_campaign where id = $1 returning id`, [cp.id, no, req.user?.id ?? null])).rows[0].id;
    await audit(db, req, 'mkt_campaign', id, 'insert', null, { number: no, copied_from: cp.number }); return { id, number: no }; }));

  app.get('/api/mkt/crm-campaigns', h(async (req) => { const c = companyOf(req); return await moduleOn(db, c, 'crm') ? crmCampaigns(db, c) : []; }));
  app.get('/api/mkt/campaigns/:id/estimate', h(async (req) => { const c = companyOf(req); const cp = await campOf(c, req.params.id);
    const { people, why, ...e } = await estimate(db, c, cp); return e; }));

  /** Launch: send now or at the set time. Above the approval limit it waits for a second person. */
  app.post('/api/mkt/campaigns/:id/launch', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const cp = await campOf(c, req.params.id);
    if (cp.status !== 'draft') throw new Bad('This campaign has been launched already', 409);
    const t = (await db.query(`select name, archived, wa_status from mkt_template where id = any($1::uuid[])`, [[cp.template_id, cp.template_b_id].filter(Boolean)])).rows;
    if (t.some((x: any) => x.archived)) throw new Bad('A template of this campaign is archived', 409);
    const prov = await providerFor(db, c, cp.channel, cp.provider_id);
    const unapproved = t.find((x: any) => cp.channel === 'whatsapp' && x.wa_status !== 'approved');
    if (unapproved && prov.kind !== 'test') throw new Bad(`WhatsApp template "${unapproved.name}" is not approved by Meta yet`, 409);
    if (cp.scheduled_at && new Date(cp.scheduled_at).getTime() < Date.now() - 5 * 60000) throw new Bad('The send time has passed. Change it or clear it to send now.', 409);
    const { people, why, ...e } = await estimate(db, c, cp);
    if (!e.eligible) throw new Bad(`Nobody on these lists can get it now (${Object.entries(e.reasons).map(([r, n]) => `${n} ${r}`).join(', ') || 'lists are empty'})`, 409);
    await db.query(`update mkt_campaign set base_url = $2, launched_by = $3, updated_at = now() where id = $1`, [cp.id, base(req), req.user?.id ?? null]);
    if (e.needs_approval) {
      await db.query(`update mkt_campaign set status = 'waiting_approval' where id = $1`, [cp.id]);
      await audit(db, req, 'mkt_campaign', cp.id, 'update', { status: 'draft' }, { status: 'waiting_approval', eligible: e.eligible }); return { status: 'waiting_approval', ...e };
    }
    const r = await prepare(db, c, { ...cp, base_url: base(req) }, req.user?.id ?? null);
    await audit(db, req, 'mkt_campaign', cp.id, 'update', { status: 'draft' }, { status: r.status, queued: r.queued, skipped: r.skipped }); return { ...e, ...r }; }));
  app.post('/api/mkt/campaigns/:id/approve', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const cp = await campOf(c, req.params.id);
    if (cp.status !== 'waiting_approval') throw new Bad('This campaign is not waiting for approval', 409);
    if (cp.launched_by && cp.launched_by === req.user?.id) throw new Bad('Someone other than the person who launched it must approve', 403);
    await db.query(`update mkt_campaign set approved_by = $2, approved_at = now() where id = $1`, [cp.id, req.user?.id ?? null]);
    const r = await prepare(db, c, cp, cp.launched_by);
    await audit(db, req, 'mkt_campaign', cp.id, 'update', { status: 'waiting_approval' }, { status: r.status, approved: true, queued: r.queued }); return r; }));
  app.post('/api/mkt/campaigns/:id/reject', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const cp = await campOf(c, req.params.id);
    if (cp.status !== 'waiting_approval') throw new Bad('This campaign is not waiting for approval', 409);
    const why = str((req.body as any)?.reason, 300) || 'Sent back';
    await db.query(`update mkt_campaign set status = 'draft', launched_by = null, note = left(coalesce(note || E'\n', '') || $2, 1000), updated_at = now() where id = $1`, [cp.id, 'Sent back: ' + why]);
    await audit(db, req, 'mkt_campaign', cp.id, 'update', { status: 'waiting_approval' }, { status: 'draft', reason: why }); return { ok: true }; }));
  const move = (path: string, from: string[], to: string, extra?: (cp: any) => Promise<void>) => app.post(`/api/mkt/campaigns/:id/${path}`, h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const cp = await campOf(c, req.params.id);
    if (!from.includes(cp.status)) throw new Bad(`A ${cp.status.replace('_', ' ')} campaign cannot be ${path === 'cancel' ? 'cancelled' : path + 'd'}`, 409);
    await db.query(`update mkt_campaign set status = $2, updated_at = now(), finished_at = case when $2 = 'cancelled' then now() else finished_at end where id = $1`, [cp.id, to]);
    if (extra) await extra(cp);
    await audit(db, req, 'mkt_campaign', cp.id, 'update', { status: cp.status }, { status: to }); return { ok: true, status: to }; }));
  move('pause', ['sending', 'scheduled'], 'paused');
  move('resume', ['paused'], 'sending');
  move('cancel', LIVE, 'cancelled', async (cp) => { await db.query(`update mkt_message set status = 'skipped', skip_reason = 'campaign cancelled' where campaign_id = $1 and status = 'queued'`, [cp.id]); });
  /** Pick the A/B winner now instead of waiting. */
  app.post('/api/mkt/campaigns/:id/winner', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const cp = await campOf(c, req.params.id); const v = (req.body as any)?.variant;
    if (!cp.template_b_id) throw new Bad('This campaign has no A/B test'); if (!['A', 'B'].includes(v)) throw new Bad('Choose A or B'); if (cp.ab_winner) throw new Bad(`Version ${cp.ab_winner} has already won`, 409);
    await db.query(`update mkt_campaign set ab_winner = $2, updated_at = now() where id = $1`, [cp.id, v]); await audit(db, req, 'mkt_campaign', cp.id, 'update', { ab_winner: null }, { ab_winner: v }); return { ok: true }; }));

  app.get('/api/mkt/campaigns/:id/report', h(async (req) => { const c = companyOf(req); const cp = await campOf(c, req.params.id); return campaignReport(db, c, cp); }));
  app.get('/api/mkt/campaigns/:id/recipients', h(async (req) => { const c = companyOf(req); const cp = await campOf(c, req.params.id); const q: any = req.query || {};
    const st = ['queued', 'sent', 'delivered', 'read', 'failed', 'bounced', 'skipped', 'opened', 'clicked'].includes(q.status) ? q.status : null;
    return (await db.query(`select m.id, k.name, m.to_addr, m.status, m.variant, m.skip_reason, m.error, to_char(m.sent_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') sent_at,
        m.opened_at is not null opened, m.clicked_at is not null clicked, m.read_at is not null read from mkt_message m left join mkt_contact k on k.id = m.contact_id
      where m.campaign_id = $1 and not m.is_test and ($2::text is null or ($2 = 'opened' and (m.opened_at is not null or m.read_at is not null)) or ($2 = 'clicked' and m.clicked_at is not null) or m.status = $2)
      order by k.name limit 2000`, [cp.id, st])).rows; }));

  // ---------- public: open pixel and click counter ----------
  const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
  const msgOf = async (token: string) => /^[0-9a-f]{32}$/.test(token) ? (await db.query(`select id, company_id, links from mkt_message where track_token = $1`, [token])).rows[0] : null;
  app.get('/api/mkt-pub/o/:token', async (req: any, reply) => {
    const m = await msgOf(req.params.token);
    if (m && await moduleOn(db, m.company_id, 'marketing')) await db.query(`update mkt_message set opened_at = coalesce(opened_at, now()) where id = $1`, [m.id]);
    return reply.header('cache-control', 'no-store').type('image/gif').send(GIF);
  });
  app.get('/api/mkt-pub/c/:token/:n', async (req: any, reply) => {
    const m = await msgOf(req.params.token); const n = Number(req.params.n);
    const url = m && Number.isInteger(n) && n >= 0 ? (m.links ?? [])[n] : null;
    if (!url || !/^(https?:\/\/|mailto:|tel:)/i.test(url)) return reply.code(404).type('text/plain').send('This link is not valid any more');
    if (await moduleOn(db, m.company_id, 'marketing')) {
      await db.query(`insert into mkt_click (message_id, url) values ($1, $2)`, [m.id, url]);
      await db.query(`update mkt_message set clicked_at = coalesce(clicked_at, now()), opened_at = coalesce(opened_at, now()) where id = $1`, [m.id]);
    }
    return reply.redirect(url, 302);
  });
}
