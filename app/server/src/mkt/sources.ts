// The one place where Marketing reads other modules: CRM leads and contact persons, customers (ledgers) and sales from the
// books. A standalone Marketing edition replaces this file; every other mkt/* file works on mkt_* tables only.
import type pg from 'pg';
import { Bad } from '../routes/common.ts';
import { normEmail, normPhone } from './common.ts';

type Db = pg.Pool | pg.PoolClient;
type Row = { name: string; firm?: string | null; email: string | null; phone: string | null; city?: string | null; state_code?: string | null; birthday?: string | null; lead_id?: string | null; ledger_id?: string | null; crm_contact_id?: string | null };

/** Adds a contact or fills the blanks of the one with the same email or mobile. Returns 'added' | 'updated' | 'same'. */
export async function upsertContact(db: Db, c: string, r: Row, source: string, tags: string[] = []): Promise<{ id: string; result: 'added' | 'updated' | 'same' }> {
  const email = normEmail(r.email), phone = normPhone(r.phone);
  if (!email && !phone) throw new Bad('Give an email or a mobile number');
  const old = (await db.query(`select id, firm, email, phone, city, state_code, birthday, lead_id, ledger_id, crm_contact_id, tags from mkt_contact where company_id = $1 and ((email is not null and lower(email) = $2) or (phone is not null and phone = $3)) order by (lower(email) = $2) desc nulls last limit 1`, [c, email, phone])).rows[0];
  if (!old) {
    const id = (await db.query(`insert into mkt_contact (company_id, name, firm, email, phone, city, state_code, birthday, lead_id, ledger_id, crm_contact_id, source, tags) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
      [c, (r.name || r.firm || email || phone)!.slice(0, 200), r.firm || null, email, phone, r.city || null, r.state_code || null, r.birthday || null, r.lead_id || null, r.ledger_id || null, r.crm_contact_id || null, source, [...new Set(tags)]])).rows[0].id;
    return { id, result: 'added' };
  }
  // Fill only what is blank; never overwrite what the user typed. A second address goes in only if nobody else has it.
  const free = async (col: 'email' | 'phone', v: string | null) => v && !old[col] && !(await db.query(`select 1 from mkt_contact where company_id = $1 and ${col === 'email' ? 'lower(email)' : 'phone'} = $2`, [c, v])).rows[0] ? v : null;
  const set: Record<string, any> = { firm: !old.firm && r.firm ? r.firm : null, email: await free('email', email), phone: await free('phone', phone), city: !old.city && r.city ? r.city : null, state_code: !old.state_code && r.state_code ? r.state_code : null,
    birthday: !old.birthday && r.birthday ? r.birthday : null, lead_id: !old.lead_id && r.lead_id ? r.lead_id : null, ledger_id: !old.ledger_id && r.ledger_id ? r.ledger_id : null, crm_contact_id: !old.crm_contact_id && r.crm_contact_id ? r.crm_contact_id : null };
  const newTags = tags.filter(t => !old.tags.includes(t));
  const cols = Object.keys(set).filter(k => set[k] != null);
  if (!cols.length && !newTags.length) return { id: old.id, result: 'same' };
  await db.query(`update mkt_contact set ${[...cols.map((k, i) => `${k} = $${i + 2}`), `tags = array(select distinct unnest(tags || $${cols.length + 2}::text[]))`, 'updated_at = now()'].join(', ')} where id = $1`, [old.id, ...cols.map(k => set[k]), newTags]);
  return { id: old.id, result: 'updated' };
}

/** Brings CRM leads, customers and their contact persons into the marketing list. Lost leads are tagged, not left out. */
export async function syncFromCrm(db: Db, c: string, what: { leads?: boolean; customers?: boolean; contacts?: boolean }) {
  const out = { added: 0, updated: 0, same: 0, skipped: 0 };
  const take = async (rows: Row[], source: string, tags: (r: any) => string[]) => {
    for (const r of rows) {
      if (!normEmail(r.email) && !normPhone(r.phone)) { out.skipped++; continue; }
      const x = await upsertContact(db, c, r, source, tags(r)); out[x.result]++;
    }
  };
  if (what.leads) await take((await db.query(`select l.name, l.firm, l.email, l.phone, l.city, l.id lead_id, l.ledger_id, l.stage, l.source from lead l where l.company_id = $1 order by l.created_at`, [c])).rows, 'lead',
    (r: any) => ['lead', ...(r.stage === 'lost' ? ['lost-lead'] : []), ...(r.source ? [String(r.source).toLowerCase().slice(0, 40)] : [])]);
  if (what.customers) await take((await db.query(`select l.name, l.name firm, l.contact->>'email' email, coalesce(l.contact->>'mobile', l.contact->>'phone') phone, l.contact->>'city' city, l.state_code, l.id ledger_id
      from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.is_active and (g.code = 'sd' or l.party_type in ('customer','both') or g.parent_id in (select id from account_group where company_id = $1 and code = 'sd')) order by l.name`, [c])).rows, 'customer', () => ['customer']);
  if (what.contacts) await take((await db.query(`select k.name, coalesce(ld.name, le.firm) firm, k.email, k.phone, to_char(k.birthday,'YYYY-MM-DD') birthday, k.ledger_id, k.lead_id, k.id crm_contact_id
      from crm_contact k left join ledger ld on ld.id = k.ledger_id left join lead le on le.id = k.lead_id where k.company_id = $1`, [c])).rows, 'contact', (r: any) => r.ledger_id ? ['customer'] : ['lead']);
  return out;
}

// ---------- segments ----------
export type Rule = { field: string; op: string; value?: any };
export const FIELDS: Record<string, { label: string; ops: string[]; kind: 'text' | 'tag' | 'choice' | 'days' | 'amount' | 'bool' | 'month'; choices?: string[]; books?: boolean }> = {
  city: { label: 'City', ops: ['is', 'is_not', 'contains'], kind: 'text' },
  state_code: { label: 'State code', ops: ['is', 'is_not'], kind: 'text' },
  firm: { label: 'Firm', ops: ['contains'], kind: 'text' },
  tag: { label: 'Tag', ops: ['has', 'has_not'], kind: 'tag' },
  source: { label: 'Came from', ops: ['is', 'is_not'], kind: 'choice', choices: ['manual', 'import', 'lead', 'customer', 'contact', 'form', 'survey', 'reply'] },
  language: { label: 'Language', ops: ['is'], kind: 'text' },
  lead_stage: { label: 'Lead stage', ops: ['is', 'is_not'], kind: 'choice', choices: ['new', 'contacted', 'qualified', 'quoted', 'won', 'lost'] },
  consent_email: { label: 'Email consent', ops: ['is'], kind: 'choice', choices: ['yes', 'no', 'unknown'] },
  consent_sms: { label: 'SMS consent', ops: ['is'], kind: 'choice', choices: ['yes', 'no', 'unknown'] },
  consent_whatsapp: { label: 'WhatsApp consent', ops: ['is'], kind: 'choice', choices: ['yes', 'no', 'unknown'] },
  has_email: { label: 'Has email', ops: ['is'], kind: 'bool' },
  has_phone: { label: 'Has mobile', ops: ['is'], kind: 'bool' },
  is_customer: { label: 'Is a customer in the books', ops: ['is'], kind: 'bool' },
  added_days: { label: 'Added in the last (days)', ops: ['within'], kind: 'days' },
  birthday_month: { label: 'Birthday month', ops: ['is'], kind: 'month' },
  last_purchase_days: { label: 'Last purchase (days ago)', ops: ['within', 'over'], kind: 'days', books: true },
  sales_365: { label: 'Sales in last 365 days (₹)', ops: ['gte', 'lte'], kind: 'amount', books: true },
  outstanding: { label: 'Amount owed to us (₹)', ops: ['gte', 'lte'], kind: 'amount', books: true },
};

/** Checks the rules and returns them cleaned. */
export function cleanRules(v: unknown): Rule[] {
  if (!Array.isArray(v)) throw new Bad('Rules must be a list');
  if (v.length > 12) throw new Bad('At most 12 rules');
  return v.map((r: any, i) => {
    const f = FIELDS[r?.field]; if (!f) throw new Bad(`Rule ${i + 1}: choose what to check`);
    if (!f.ops.includes(r.op)) throw new Bad(`Rule ${i + 1}: "${r.op}" does not work with ${f.label}`);
    let value: any = r.value;
    if (f.kind === 'bool') value = value === true || value === 'yes' || value === 'true';
    else if (f.kind === 'days' || f.kind === 'amount' || f.kind === 'month') { value = Number(value); if (!Number.isFinite(value) || value < 0 || (f.kind === 'month' && (value < 1 || value > 12))) throw new Bad(`Rule ${i + 1}: give a number for ${f.label}`); }
    else { value = String(value ?? '').trim().slice(0, 100); if (!value) throw new Bad(`Rule ${i + 1}: give a value for ${f.label}`); if (f.choices && !f.choices.includes(value)) throw new Bad(`Rule ${i + 1}: ${value} is not a choice for ${f.label}`); }
    return { field: r.field, op: r.op, value };
  });
}

/** SQL condition on mkt_contact k for the rules (all must match); pushes parameters to args. */
export function rulesSql(rules: Rule[], args: any[]) {
  const p = (v: any) => { args.push(v); return '$' + args.length; };
  const sales = `(select coalesce(sum(vl.dr),0) from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_line vl on vl.voucher_id = v.id and vl.ledger_id = k.ledger_id
      where v.company_id = k.company_id and vt.base_type = 'sales' and v.status = 'posted' and v.date > (now() at time zone 'Asia/Kolkata')::date - 365)`;
  const last = `(select max(v.date) from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = k.company_id and v.party_ledger_id = k.ledger_id and vt.base_type = 'sales' and v.status = 'posted')`;
  const owed = `(select l.opening_balance + coalesce((select sum(vl.dr - vl.cr) from voucher_line vl join voucher v on v.id = vl.voucher_id where vl.ledger_id = l.id and v.status = 'posted'),0) from ledger l where l.id = k.ledger_id)`;
  return rules.map(r => {
    const v = r.value;
    switch (r.field) {
      case 'city': case 'state_code': case 'language': case 'source': {
        const col = `coalesce(k.${r.field},'')`;
        return r.op === 'is' ? `lower(${col}) = lower(${p(v)})` : r.op === 'is_not' ? `lower(${col}) <> lower(${p(v)})` : `${col} ilike ${p('%' + v + '%')}`;
      }
      case 'firm': return `coalesce(k.firm, k.name) ilike ${p('%' + v + '%')}`;
      case 'tag': return r.op === 'has' ? `${p(String(v).toLowerCase())} = any(k.tags)` : `not (${p(String(v).toLowerCase())} = any(k.tags))`;
      case 'lead_stage': return `${r.op === 'is' ? '' : 'not '}exists (select 1 from lead l where l.id = k.lead_id and l.stage = ${p(v)})`;
      case 'consent_email': case 'consent_sms': case 'consent_whatsapp': return `k.${r.field} = ${p(v)}`;
      case 'has_email': return v ? 'k.email is not null' : 'k.email is null';
      case 'has_phone': return v ? 'k.phone is not null' : 'k.phone is null';
      case 'is_customer': return v ? 'k.ledger_id is not null' : 'k.ledger_id is null';
      case 'added_days': return `k.created_at > now() - make_interval(days => ${p(Math.floor(v))})`;
      case 'birthday_month': return `extract(month from k.birthday) = ${p(Math.floor(v))}`;
      case 'last_purchase_days': return r.op === 'within' ? `k.ledger_id is not null and ${last} >= (now() at time zone 'Asia/Kolkata')::date - ${p(Math.floor(v))}::int`
        : `k.ledger_id is not null and coalesce(${last}, '1900-01-01') < (now() at time zone 'Asia/Kolkata')::date - ${p(Math.floor(v))}::int`;
      case 'sales_365': return `k.ledger_id is not null and ${sales} ${r.op === 'gte' ? '>=' : '<='} ${p(v)}`;
      case 'outstanding': return `k.ledger_id is not null and coalesce(${owed},0) ${r.op === 'gte' ? '>=' : '<='} ${p(v)}`;
    }
    throw new Bad('Unknown rule');
  }).join(' and ') || 'true';
}

/** Sales and last purchase of contacts linked to customers, for the contact screen. */
export async function booksFacts(db: Db, c: string, ledgerIds: string[]) {
  if (!ledgerIds.length) return new Map<string, { sales_365: number; last_purchase: string | null }>();
  const r = await db.query(`select v.party_ledger_id id, coalesce(sum(vl.dr) filter (where v.date > (now() at time zone 'Asia/Kolkata')::date - 365),0)::float sales_365, to_char(max(v.date),'YYYY-MM-DD') last_purchase
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_line vl on vl.voucher_id = v.id and vl.ledger_id = v.party_ledger_id
    where v.company_id = $1 and vt.base_type = 'sales' and v.status = 'posted' and v.party_ledger_id = any($2::uuid[]) group by 1`, [c, ledgerIds]);
  return new Map(r.rows.map((x: any) => [x.id as string, { sales_365: x.sales_365, last_purchase: x.last_purchase }]));
}

// ---------- campaign results (MKT-06) ----------
/** Leads that came in after a campaign: same email or mobile as a recipient within the window, or tagged with its CRM campaign. */
export async function campaignLeads(db: Db, c: string, campaignId: string, days: number, crmCampaignId: string | null) {
  const r = await db.query(`with sent as (select k.email, k.phone, min(m.sent_at) at from mkt_message m join mkt_contact k on k.id = m.contact_id
        where m.campaign_id = $2 and m.sent_at is not null group by k.email, k.phone)
      select l.id, l.name, l.firm, l.stage, l.value::float value, to_char(l.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') created_on
      from lead l where l.company_id = $1 and (
        ($4::uuid is not null and l.campaign_id = $4)
        or exists (select 1 from sent s where l.created_at >= s.at and l.created_at < s.at + make_interval(days => $3)
          and ((s.email is not null and lower(l.email) = s.email) or (s.phone is not null and right(regexp_replace(coalesce(l.phone,''),'\\D','','g'),10) = right(s.phone,10)))))
      order by l.created_at limit 500`, [c, campaignId, days, crmCampaignId]);
  return r.rows;
}
/** Sales (posted sales vouchers, value before nothing is netted) to recipients linked to customers, inside the window after their message. */
export async function campaignRevenue(db: Db, c: string, campaignId: string, days: number) {
  const r = await db.query(`with sent as (select k.ledger_id, min(m.sent_at) at from mkt_message m join mkt_contact k on k.id = m.contact_id
        where m.campaign_id = $2 and m.sent_at is not null and k.ledger_id is not null group by k.ledger_id)
      select count(distinct v.id)::int invoices, count(distinct v.party_ledger_id)::int buyers, coalesce(sum(vl.dr),0)::float amount
      from sent s join voucher v on v.party_ledger_id = s.ledger_id and v.company_id = $1 and v.status = 'posted'
        and v.date >= (s.at at time zone 'Asia/Kolkata')::date and v.date <= (s.at at time zone 'Asia/Kolkata')::date + $3::int
      join voucher_type vt on vt.id = v.voucher_type_id and vt.base_type = 'sales'
      join voucher_line vl on vl.voucher_id = v.id and vl.ledger_id = v.party_ledger_id`, [c, campaignId, days]);
  return r.rows[0] as { invoices: number; buyers: number; amount: number };
}

// ---------- journey triggers and actions (MKT-07) ----------
/** Contacts for leads created (or moved to a stage) since a time; brings the leads into the marketing list first. */
export async function leadContacts(db: Db, c: string, since: Date, stage?: string | null) {
  const rows = (await db.query(`select l.name, l.firm, l.email, l.phone, l.city, l.id lead_id, l.ledger_id from lead l where l.company_id = $1
      and ${stage ? `l.stage = $3 and l.updated_at > $2` : `l.created_at > $2`} order by l.created_at limit 2000`, stage ? [c, since, stage] : [c, since])).rows;
  const ids: string[] = [];
  for (const r of rows) { if (!normEmail(r.email) && !normPhone(r.phone)) continue; ids.push((await upsertContact(db, c, r, 'lead', ['lead'])).id); }
  return ids;
}
/** Contacts for customer ledgers added since a time. */
export async function newCustomerContacts(db: Db, c: string, since: Date) {
  const rows = (await db.query(`select l.name, l.name firm, l.contact->>'email' email, coalesce(l.contact->>'mobile', l.contact->>'phone') phone, l.contact->>'city' city, l.state_code, l.id ledger_id
      from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.is_active and l.created_at > $2
        and (g.code = 'sd' or l.party_type in ('customer','both') or g.parent_id in (select id from account_group where company_id = $1 and code = 'sd')) limit 2000`, [c, since])).rows;
  const ids: string[] = [];
  for (const r of rows) { if (!normEmail(r.email) && !normPhone(r.phone)) continue; ids.push((await upsertContact(db, c, r, 'customer', ['customer'])).id); }
  return ids;
}
/** Contacts linked to customers whose last purchase is more than N days ago (and who bought at least once). */
export async function lapsedContacts(db: Db, c: string, days: number) {
  return (await db.query(`select k.id from mkt_contact k where k.company_id = $1 and k.ledger_id is not null and (select max(v.date) from voucher v join voucher_type vt on vt.id = v.voucher_type_id
      where v.company_id = k.company_id and v.party_ledger_id = k.ledger_id and vt.base_type = 'sales' and v.status = 'posted') < (now() at time zone 'Asia/Kolkata')::date - $2::int limit 5000`, [c, days])).rows.map((r: any) => r.id as string);
}
/** A follow-up task in CRM for the contact's lead or customer. */
export async function crmTask(db: Db, c: string, k: { lead_id?: string | null; ledger_id?: string | null; name: string }, title: string, kind: string, inDays: number) {
  const id = (await db.query(`insert into crm_task (company_id, title, kind, due_on, lead_id, ledger_id) values ($1,$2,$3,(now() at time zone 'Asia/Kolkata')::date + $4::int,$5,$6) returning id`,
    [c, `${title} (${k.name})`.slice(0, 200), ['call', 'visit', 'email', 'whatsapp', 'meeting', 'todo'].includes(kind) ? kind : 'call', Math.max(0, Math.floor(inDays)), k.lead_id ?? null, k.ledger_id ?? null])).rows[0].id;
  return id as string;
}
/** Moves the contact's open lead to a stage (never reopens won or lost leads). */
export async function leadStage(db: Db, leadId: string, stage: string) {
  if (!['contacted', 'qualified', 'quoted'].includes(stage)) throw new Bad('A journey can move a lead to contacted, qualified or quoted');
  return ((await db.query(`update lead set stage = $2, updated_at = now() where id = $1 and stage not in ('won','lost') and stage <> $2`, [leadId, stage])).rowCount ?? 0) > 0;
}
/** CRM campaigns to link a marketing campaign to (empty when CRM is not used). */
export async function crmCampaigns(db: Db, c: string) {
  return (await db.query(`select id, code, name from crm_campaign where company_id = $1 and status <> 'closed' order by start_on desc limit 200`, [c])).rows;
}
