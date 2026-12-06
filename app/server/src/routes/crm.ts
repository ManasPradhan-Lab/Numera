// CRM-01 Leads and follow-ups, CRM-02 Sales pipeline, CRM-03 Quote-to-order conversion.
// A lead moves new → contacted → qualified → quoted → won or lost. Calls, visits and notes are kept on it with the next
// follow-up date. A lead becomes a customer (ledger) and gets a quotation; once that quotation is turned into a sales
// order or invoice the lead is won on its own.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str } from './common.ts';

const STAGES = ['new', 'contacted', 'qualified', 'quoted', 'won', 'lost'];
const KINDS = ['call', 'visit', 'email', 'whatsapp', 'meeting', 'note'];
const NAME: Record<string, string> = { new: 'New', contacted: 'Contacted', qualified: 'Qualified', quoted: 'Quoted', won: 'Won', lost: 'Lost' };
const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const today = () => new Date().toLocaleDateString('en-CA');
type Db = pg.Pool | pg.PoolClient;

/** Leads whose quotation has been turned into a sales order or invoice are won. */
export async function settleWon(db: Db, c: string) {
  const won = (await db.query(`select l.id, coalesce(
      (select min(d.date) from trade_doc_line dl join trade_doc d on d.id = dl.doc_id where dl.from_doc_id = l.quote_id and d.status <> 'cancelled'),
      (select min(v.date) from voucher_item vi join voucher v on v.id = vi.voucher_id where vi.from_doc_id = l.quote_id and v.status <> 'cancelled')) on_date
    from lead l where l.company_id = $1 and l.quote_id is not null and l.stage not in ('won', 'lost')`, [c])).rows.filter((x: any) => x.on_date);
  for (const w of won) {
    await db.query(`update lead set stage = 'won', closed_on = $2, next_follow_up = null, updated_at = now() where id = $1`, [w.id, w.on_date]);
    await db.query(`insert into lead_activity (lead_id, kind, text) values ($1, 'stage', 'Won: the quotation was turned into an order or invoice')`, [w.id]);
  }
  return won.length;
}

export function registerCrm(app: FastifyInstance, db: pg.Pool) {
  const one = async (c: string, id: string) => {
    const l = (await db.query(`select l.*, l.value::float value, to_char(l.next_follow_up,'YYYY-MM-DD') next_follow_up, to_char(l.closed_on,'YYYY-MM-DD') closed_on, s.name salesman, g.name customer, q.number quote_no
      from lead l left join salesman s on s.id = l.salesman_id left join ledger g on g.id = l.ledger_id left join trade_doc q on q.id = l.quote_id where l.id = $1 and l.company_id = $2`, [id, c])).rows[0];
    if (!l) throw new Bad('No such lead', 404); return l;
  };

  app.get('/api/leads', h(async (req) => {
    const c = companyOf(req); await settleWon(db, c);
    const stage = STAGES.includes(req.query?.stage) ? req.query.stage : ''; const q = str(req.query?.q, 60);
    return (await db.query(`select l.id, l.name, l.firm, l.phone, l.city, l.source, l.need, l.value::float value, l.stage, s.name salesman, to_char(l.next_follow_up,'YYYY-MM-DD') next_follow_up,
        to_char(l.created_at,'YYYY-MM-DD') created, q.number quote_no, l.lost_reason, (select max(a.at) from lead_activity a where a.lead_id = l.id and a.kind <> 'stage') last_touch
      from lead l left join salesman s on s.id = l.salesman_id left join trade_doc q on q.id = l.quote_id
      where l.company_id = $1 and ($2 = '' or l.stage = $2) and ($3 = '' or l.name ilike '%'||$3||'%' or coalesce(l.firm,'') ilike '%'||$3||'%' or coalesce(l.phone,'') like '%'||$3||'%')
      order by (l.stage in ('won','lost')), l.next_follow_up nulls last, l.created_at desc`, [c, stage, q])).rows;
  }));

  app.get('/api/leads/:id', h(async (req) => {
    const c = companyOf(req); const l = await one(c, req.params.id);
    const acts = (await db.query(`select a.id, a.at, a.kind, a.text, u.name by_name from lead_activity a left join app_user u on u.id = a.user_id where a.lead_id = $1 order by a.at desc`, [l.id])).rows;
    return { ...l, activities: acts };
  }));

  app.post('/api/leads', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const b = req.body || {};
    const name = str(b.name, 80); if (!name) throw new Bad('Give the contact name');
    const phone = str(b.phone, 20) || null; if (phone && !/^[0-9+ -]{8,20}$/.test(phone)) throw new Bad('Phone number is not valid');
    const email = str(b.email, 120) || null; if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Bad('Email is not valid');
    const value = b.value === '' || b.value == null ? null : r2(Number(b.value)); if (value != null && !(value >= 0)) throw new Bad('Expected value cannot be negative');
    const sm = b.salesman_id ? (await db.query('select id from salesman where id = $1 and company_id = $2', [b.salesman_id, c])).rows[0]?.id : null;
    if (b.salesman_id && !sm) throw new Bad('Choose a salesman of this company');
    const next = isDate(b.next_follow_up) ? b.next_follow_up : null;
    // the same phone number already open as a lead: say so rather than make a second one
    if (!b.id && phone) { const d = (await db.query(`select name from lead where company_id = $1 and phone = $2 and stage not in ('won','lost')`, [c, phone])).rows[0];
      if (d) throw new Bad(`${d.name} with this phone number is already an open lead`, 409); }
    const vals = [name, str(b.firm, 120) || null, phone, email, str(b.city, 60) || null, str(b.source, 40) || null, str(b.need, 500) || null, value, sm, next];
    const r = b.id ? (await db.query(`update lead set name = $3, firm = $4, phone = $5, email = $6, city = $7, source = $8, need = $9, value = $10, salesman_id = $11, next_follow_up = $12, updated_at = now()
        where id = $1 and company_id = $2 returning id`, [b.id, c, ...vals])).rows[0]
      : (await db.query(`insert into lead (company_id, name, firm, phone, email, city, source, need, value, salesman_id, next_follow_up, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`, [c, ...vals, req.user.id])).rows[0];
    if (!r) throw new Bad('No such lead', 404);
    await audit(db, req, 'lead', r.id, b.id ? 'update' : 'insert', null, { name, stage: b.stage }); return one(c, r.id);
  }));

  app.post('/api/leads/:id/activity', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const l = await one(c, req.params.id); const b = req.body || {};
    const kind = KINDS.includes(b.kind) ? b.kind : 'note'; const text = str(b.text, 1000); if (!text) throw new Bad('Write what was discussed');
    if (b.next_follow_up && !isDate(b.next_follow_up)) throw new Bad('Give a valid follow-up date');
    await db.query('insert into lead_activity (lead_id, kind, text, user_id) values ($1,$2,$3,$4)', [l.id, kind, text, req.user.id]);
    // A call or visit moves a new lead to contacted; a new follow-up date replaces the old one (blank clears it).
    await db.query(`update lead set stage = case when stage = 'new' and $2 <> 'note' then 'contacted' else stage end, next_follow_up = case when $3::boolean then $4::date else next_follow_up end, updated_at = now() where id = $1`,
      [l.id, kind, 'next_follow_up' in b, isDate(b.next_follow_up) ? b.next_follow_up : null]);
    return one(c, l.id);
  }));

  app.post('/api/leads/:id/stage', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const l = await one(c, req.params.id); const stage = req.body?.stage;
    if (!STAGES.includes(stage)) throw new Bad('Choose a stage');
    const reason = str(req.body?.reason, 200); if (stage === 'lost' && !reason) throw new Bad('Say why the lead was lost (price, went elsewhere, no need ...)');
    if (stage === 'quoted' && !l.quote_id) throw new Bad('Make the quotation from the lead first');
    const closed = stage === 'won' || stage === 'lost';
    await db.query(`update lead set stage = $2, lost_reason = $3, closed_on = $4, next_follow_up = case when $5 then null else next_follow_up end, updated_at = now() where id = $1`,
      [l.id, stage, stage === 'lost' ? reason : null, closed ? today() : null, closed]);
    await db.query(`insert into lead_activity (lead_id, kind, text, user_id) values ($1, 'stage', $2, $3)`, [l.id, `${NAME[l.stage]} → ${NAME[stage]}${reason ? ': ' + reason : ''}`, req.user.id]);
    return one(c, l.id);
  }));

  const call = async (req: any, method: 'POST', url: string, payload: any) => { const x = await app.inject({ method, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(body.error || 'Could not save', x.statusCode); return body; };

  /** Make the customer ledger from the lead (or link an existing one). */
  app.post('/api/leads/:id/customer', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const l = await one(c, req.params.id); const b = req.body || {};
    if (l.ledger_id) throw new Bad(`${l.name} is already linked to ${l.customer}`, 409);
    let led = b.ledger_id ? (await db.query('select id from ledger where id = $1 and company_id = $2', [b.ledger_id, c])).rows[0]?.id : null;
    if (b.ledger_id && !led) throw new Bad('Choose a customer of this company');
    if (!led) {
      const g = (await db.query(`select id from account_group where company_id = $1 and code = 'sd'`, [c])).rows[0].id;
      led = (await call(req, 'POST', '/api/ledgers', { name: str(b.name, 80) || l.firm || l.name, group_id: g, is_bill_wise: true, gstin: str(b.gstin, 15) || undefined, salesman_id: l.salesman_id || undefined,
        contact: { phone: l.phone || undefined, email: l.email || undefined, city: l.city || undefined } })).id;
    }
    await db.query('update lead set ledger_id = $2, updated_at = now() where id = $1', [l.id, led]);
    return one(c, l.id);
  }));

  /** CRM-03: the quotation for the lead; the lead moves to Quoted. */
  app.post('/api/leads/:id/quote', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const l = await one(c, req.params.id); const b = req.body || {};
    if (!l.ledger_id) throw new Bad('Make the lead a customer first');
    if (l.stage === 'won' || l.stage === 'lost') throw new Bad(`The lead is already ${l.stage}`, 409);
    const q = await call(req, 'POST', '/api/orders', { kind: 'quotation', date: isDate(b.date) ? b.date : today(), due_date: isDate(b.due_date) ? b.due_date : undefined, party_id: l.ledger_id, lines: b.lines, narration: str(b.narration, 300) || `Quotation for lead ${l.name}` });
    const total = (await db.query(`select (doc->'totals'->>'taxable')::float t, number from trade_doc where id = $1`, [q.id])).rows[0];
    await db.query(`update lead set quote_id = $2, stage = 'quoted', value = coalesce($3, value), updated_at = now() where id = $1`, [l.id, q.id, total?.t ?? null]);
    await db.query(`insert into lead_activity (lead_id, kind, text, user_id) values ($1, 'stage', $2, $3)`, [l.id, `${NAME[l.stage]} → Quoted: quotation ${total?.number || ''}`, req.user.id]);
    return one(c, l.id);
  }));

  /** CRM-02: stage counts and values, win rate, follow-ups due, sources that win. */
  app.get('/api/crm/pipeline', h(async (req) => {
    const c = companyOf(req); await settleWon(db, c);
    const from = isDate(req.query?.from) ? req.query.from : '2000-01-01'; const to = isDate(req.query?.to) ? req.query.to : '2999-12-31';
    const rows = (await db.query(`select stage, count(*)::int n, coalesce(sum(value), 0)::float value from lead where company_id = $1 and created_at::date between $2 and $3 group by stage`, [c, from, to])).rows;
    const by = Object.fromEntries(STAGES.map(s => [s, rows.find((r: any) => r.stage === s) || { stage: s, n: 0, value: 0 }]));
    const won = by.won.n, lost = by.lost.n;
    const t = today();
    const due = (await db.query(`select l.id, l.name, l.firm, l.phone, l.stage, to_char(l.next_follow_up,'YYYY-MM-DD') next_follow_up, s.name salesman from lead l left join salesman s on s.id = l.salesman_id
      where l.company_id = $1 and l.stage not in ('won','lost') and l.next_follow_up <= $2 order by l.next_follow_up, l.name`, [c, t])).rows;
    const sources = (await db.query(`select coalesce(source, 'Not given') source, count(*)::int n, count(*) filter (where stage = 'won')::int won, coalesce(sum(value) filter (where stage = 'won'), 0)::float value
      from lead where company_id = $1 and created_at::date between $2 and $3 group by 1 order by won desc, n desc`, [c, from, to])).rows;
    const reasons = (await db.query(`select lost_reason reason, count(*)::int n from lead where company_id = $1 and stage = 'lost' and created_at::date between $2 and $3 group by 1 order by n desc limit 8`, [c, from, to])).rows;
    const open = STAGES.slice(0, 4).reduce((a, s) => a + by[s].value, 0);
    return { stages: STAGES.map(s => ({ ...by[s], name: NAME[s] })), open_value: r2(open), win_rate: won + lost ? Math.round(won / (won + lost) * 1000) / 10 : null,
      overdue: due.filter((x: any) => x.next_follow_up < t), today: due.filter((x: any) => x.next_follow_up === t), sources, reasons };
  }));
}
