// MKT-01 Audience (contacts, lists, rule segments, import, sync from CRM and customers) and MKT-02 consent and
// compliance (consent per channel with history, do-not-contact list, export and erase on request, settings).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str } from '../routes/common.ts';
import { moduleOn } from '../lib/console.ts';
import { CHANNELS, type Channel, type Contact, isUuid, normEmail, normPhone, setConsent, settingOf, sha, showPhone } from './common.ts';
import { FIELDS, booksFacts, cleanRules, rulesSql, syncFromCrm, upsertContact } from './sources.ts';

const TAG = /^[a-z0-9][a-z0-9 _-]{0,39}$/;
export const cleanTags = (v: unknown) => [...new Set((Array.isArray(v) ? v : String(v ?? '').split(',')).map(t => String(t).trim().toLowerCase()).filter(Boolean))].map(t => { if (!TAG.test(t)) throw new Bad(`"${t.slice(0, 40)}" is not a tag: letters, digits, space, - or _, up to 40`); return t; }).slice(0, 30);
const isDate = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const CONTACT_COLS = `k.id, k.name, k.firm, k.email, k.phone, k.city, k.state_code, k.language, to_char(k.birthday,'YYYY-MM-DD') birthday, to_char(k.anniversary,'YYYY-MM-DD') anniversary, k.tags, k.source,
  k.lead_id, k.ledger_id, k.consent_email, k.consent_sms, k.consent_whatsapp, k.email_status, k.phone_status, k.note, to_char(k.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') added_on`;

/** Members of a list: a static list's members, or the contacts its rules match now. */
export async function listMembers(db: pg.Pool | pg.PoolClient, c: string, list: { id: string; kind: string; rules: any }) {
  const args: any[] = [c];
  let where: string;
  if (list.kind === 'segment') where = rulesSql(list.rules as any, args);
  else { args.push(list.id); where = `k.id in (select contact_id from mkt_list_member where list_id = $${args.length})`; }
  return (await db.query(`select ${CONTACT_COLS} from mkt_contact k where k.company_id = $1 and ${where} order by k.name limit 50000`, args)).rows;
}

export function registerMktAudience(app: FastifyInstance, db: pg.Pool) {
  const contactOf = async (c: string, id: string) => { if (!isUuid(id)) throw new Bad('No contact like that', 404);
    const k = (await db.query(`select ${CONTACT_COLS}, k.unsub_token from mkt_contact k where k.id = $1 and k.company_id = $2`, [id, c])).rows[0]; if (!k) throw new Bad('No contact like that', 404); return k; };
  const listOf = async (c: string, id: string) => { if (!isUuid(id)) throw new Bad('No list like that', 404);
    const l = (await db.query(`select * from mkt_list where id = $1 and company_id = $2`, [id, c])).rows[0]; if (!l) throw new Bad('No list like that', 404); return l; };
  const fields = (b: any, old: any = {}) => {
    const name = str(b.name ?? old.name, 200); if (!name) throw new Bad('Give the name');
    const email = b.email === undefined ? old.email : b.email ? normEmail(b.email) : null; if (b.email && !email) throw new Bad(`"${String(b.email).slice(0, 60)}" is not an email address`);
    const phone = b.phone === undefined ? old.phone : b.phone ? normPhone(b.phone) : null; if (b.phone && !phone) throw new Bad(`"${String(b.phone).slice(0, 30)}" is not a mobile number: 10 digits, or + and the country code`);
    if (!email && !phone) throw new Bad('Give an email or a mobile number');
    const state = b.state_code === undefined ? old.state_code : str(b.state_code, 2) || null;
    for (const d of ['birthday', 'anniversary']) if (b[d] && !isDate(b[d])) throw new Bad(`${d === 'birthday' ? 'Birthday' : 'Anniversary'} is not a date`);
    return { name, firm: b.firm === undefined ? old.firm : str(b.firm, 200) || null, email, phone, city: b.city === undefined ? old.city : str(b.city, 80) || null, state_code: state,
      language: str(b.language ?? old.language ?? 'en', 10) || 'en', birthday: b.birthday === undefined ? old.birthday : b.birthday || null, anniversary: b.anniversary === undefined ? old.anniversary : b.anniversary || null,
      tags: b.tags === undefined ? old.tags ?? [] : cleanTags(b.tags), note: b.note === undefined ? old.note : str(b.note, 1000) || null };
  };

  // ---------- settings (MKT-02) ----------
  app.get('/api/mkt/settings', h(async (req) => ({ ...(await settingOf(db, companyOf(req))), fields: FIELDS })));
  app.put('/api/mkt/settings', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; const old = await settingOf(db, c);
    const t = (v: any, d: string) => { const s = str(v ?? d, 5); if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) throw new Bad('Quiet hours are times like 21:00'); return s; };
    const cap = Number(b.freq_cap_week ?? old.freq_cap_week); if (!Number.isInteger(cap) || cap < 0 || cap > 50) throw new Bad('Messages a week: 0 (no limit) to 50');
    const dlt = str(b.dlt_entity_id ?? old.dlt_entity_id ?? '', 30) || null; if (dlt && !/^\d{10,25}$/.test(dlt)) throw new Bad('The DLT entity ID is the number given on your DLT portal');
    const v = { sender_name: str(b.sender_name ?? old.sender_name ?? '', 100) || null, postal_address: str(b.postal_address ?? old.postal_address ?? '', 400) || null, quiet_from: t(b.quiet_from, old.quiet_from), quiet_to: t(b.quiet_to, old.quiet_to),
      freq_cap_week: cap, email_needs_consent: b.email_needs_consent === undefined ? old.email_needs_consent : !!b.email_needs_consent, stop_words: str(b.stop_words ?? old.stop_words, 300) || old.stop_words, dlt_entity_id: dlt,
      double_optin: b.double_optin === undefined ? old.double_optin : !!b.double_optin, approval_above: Number(b.approval_above ?? old.approval_above) };
    if (!Number.isInteger(v.approval_above) || v.approval_above < 0 || v.approval_above > 10000000) throw new Bad('Approval above: a whole number of recipients (0 = always)');
    await db.query(`insert into mkt_setting (company_id, sender_name, postal_address, quiet_from, quiet_to, freq_cap_week, email_needs_consent, stop_words, dlt_entity_id, double_optin, approval_above) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      on conflict (company_id) do update set sender_name=$2, postal_address=$3, quiet_from=$4, quiet_to=$5, freq_cap_week=$6, email_needs_consent=$7, stop_words=$8, dlt_entity_id=$9, double_optin=$10, approval_above=$11, updated_at=now()`,
      [c, v.sender_name, v.postal_address, v.quiet_from, v.quiet_to, v.freq_cap_week, v.email_needs_consent, v.stop_words, v.dlt_entity_id, v.double_optin, v.approval_above]);
    await audit(db, req, 'mkt_setting', c, 'update', old, v); return v; }));

  // ---------- contacts (MKT-01) ----------
  app.get('/api/mkt/summary', h(async (req) => { const c = companyOf(req);
    const r = (await db.query(`select count(*)::int contacts, count(*) filter (where email is not null)::int with_email, count(*) filter (where phone is not null)::int with_phone,
        count(*) filter (where consent_email = 'yes')::int email_yes, count(*) filter (where consent_sms = 'yes')::int sms_yes, count(*) filter (where consent_whatsapp = 'yes')::int wa_yes,
        count(*) filter (where ledger_id is not null)::int customers, count(*) filter (where created_at > now() - interval '30 days')::int new_30 from mkt_contact where company_id = $1`, [c])).rows[0];
    const s = (await db.query(`select count(*)::int n from mkt_suppression where company_id = $1`, [c])).rows[0].n;
    return { ...r, suppressed: s, crm: await moduleOn(db, c, 'crm') }; }));
  app.get('/api/mkt/contacts', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const args: any[] = [c]; const w: string[] = [];
    if (q.q) { args.push('%' + str(q.q, 80) + '%'); w.push(`(k.name ilike $${args.length} or k.firm ilike $${args.length} or k.email ilike $${args.length} or k.phone like $${args.length} or k.city ilike $${args.length})`); }
    if (q.tag) { args.push(String(q.tag).toLowerCase()); w.push(`$${args.length} = any(k.tags)`); }
    if (q.list) { const l = await listOf(c, q.list); const ids = (await listMembers(db, c, l)).map((x: any) => x.id); args.push(ids); w.push(`k.id = any($${args.length}::uuid[])`); }
    const rows = (await db.query(`select ${CONTACT_COLS} from mkt_contact k where k.company_id = $1 ${w.map(x => 'and ' + x).join(' ')} order by k.updated_at desc limit 1000`, args)).rows;
    const total = (await db.query(`select count(*)::int n from mkt_contact where company_id = $1`, [c])).rows[0].n;
    return { total, rows: rows.map((r: any) => ({ ...r, phone_show: showPhone(r.phone) })) }; }));
  app.get('/api/mkt/contacts/:id', h(async (req) => { const c = companyOf(req); const k = await contactOf(c, req.params.id);
    const lists = (await db.query(`select l.id, l.name from mkt_list l join mkt_list_member m on m.list_id = l.id where m.contact_id = $1 order by l.name`, [k.id])).rows;
    const consent = (await db.query(`select channel, value, source, proof, to_char(at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, (select name from app_user where id = by_user) by from mkt_consent_log where contact_id = $1 order by id desc limit 50`, [k.id])).rows;
    const messages = (await db.query(`select id, channel, subject, left(body, 140) body, status, skip_reason, is_test, to_char(coalesce(sent_at, created_at) at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, opened_at is not null opened, clicked_at is not null clicked
      from mkt_message where contact_id = $1 order by created_at desc limit 100`, [k.id])).rows;
    const books = k.ledger_id ? (await booksFacts(db, c, [k.ledger_id])).get(k.ledger_id) ?? { sales_365: 0, last_purchase: null } : null;
    const lead = k.lead_id && await moduleOn(db, c, 'crm') ? (await db.query(`select stage, source, need from lead where id = $1`, [k.lead_id])).rows[0] ?? null : null;
    const { unsub_token, ...rest } = k; return { ...rest, phone_show: showPhone(k.phone), lists, consent, messages, books, lead }; }));
  app.post('/api/mkt/contacts', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; const v = fields(b);
    const id = (await db.query(`insert into mkt_contact (company_id, name, firm, email, phone, city, state_code, language, birthday, anniversary, tags, note, source) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'manual') returning id`,
      [c, v.name, v.firm, v.email, v.phone, v.city, v.state_code, v.language, v.birthday, v.anniversary, v.tags, v.note]).catch(e => { if (e.code === '23505') throw new Bad('A contact with this email or mobile is already there', 409); throw e; })).rows[0].id;
    const k = await contactOf(c, id);
    for (const ch of CHANNELS) if (['yes', 'no'].includes(b['consent_' + ch])) await setConsent(db, c, k as Contact, ch, b['consent_' + ch], str(b.consent_source, 60) || 'staff', str(b.consent_proof, 300) || null, req.user?.id ?? null);
    await audit(db, req, 'mkt_contact', id, 'insert', null, { name: v.name, email: v.email, phone: v.phone }); return { id }; }));
  app.put('/api/mkt/contacts/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const k = await contactOf(c, req.params.id); const v = fields(req.body || {}, k);
    await db.query(`update mkt_contact set name=$2, firm=$3, email=$4, phone=$5, city=$6, state_code=$7, language=$8, birthday=$9, anniversary=$10, tags=$11, note=$12,
        email_status = case when email is distinct from $4 then 'ok' else email_status end, phone_status = case when phone is distinct from $5 then 'ok' else phone_status end, updated_at=now() where id = $1`,
      [k.id, v.name, v.firm, v.email, v.phone, v.city, v.state_code, v.language, v.birthday, v.anniversary, v.tags, v.note]).catch(e => { if (e.code === '23505') throw new Bad('Another contact has this email or mobile', 409); throw e; });
    await audit(db, req, 'mkt_contact', k.id, 'update', { email: k.email, phone: k.phone, tags: k.tags }, { email: v.email, phone: v.phone, tags: v.tags }); return { ok: true }; }));
  app.post('/api/mkt/contacts/:id/consent', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const k = await contactOf(c, req.params.id); const b: any = req.body || {};
    const ch = b.channel as Channel; if (!CHANNELS.includes(ch)) throw new Bad('Choose email, SMS or WhatsApp'); if (!['yes', 'no', 'unknown'].includes(b.value)) throw new Bad('Consent is yes, no or unknown');
    const how = str(b.source, 60); if (b.value === 'yes' && !how) throw new Bad('Say how they agreed (form, call, shop counter, email ...), for your consent record');
    const changed = await setConsent(db, c, k as Contact, ch, b.value, how || 'staff', str(b.proof, 300) || null, req.user?.id ?? null);
    if (changed) await audit(db, req, 'mkt_contact', k.id, 'update', { ['consent_' + ch]: (k as any)['consent_' + ch] }, { ['consent_' + ch]: b.value }); return { ok: true, changed }; }));
  /** DPDP: everything we hold about the person (contact, consent history, messages, lists). */
  app.get('/api/mkt/contacts/:id/export', h(async (req) => { const c = companyOf(req); const k = await contactOf(c, req.params.id);
    const consent = (await db.query(`select channel, value, source, proof, at from mkt_consent_log where contact_id = $1 order by id`, [k.id])).rows;
    const messages = (await db.query(`select channel, to_addr, subject, body, status, sent_at, opened_at, clicked_at from mkt_message where contact_id = $1 and not is_test order by created_at`, [k.id])).rows;
    const lists = (await db.query(`select l.name from mkt_list l join mkt_list_member m on m.list_id = l.id where m.contact_id = $1`, [k.id])).rows.map((r: any) => r.name);
    await audit(db, req, 'mkt_contact', k.id, 'export', null, { reason: 'data request' }); const { unsub_token, ...rest } = k;
    return { exported_at: new Date().toISOString(), contact: rest, lists, consent, messages }; }));
  /** DPDP erasure: the contact and its message text go; its addresses stay on the do-not-contact list only as hashes. */
  app.post('/api/mkt/contacts/:id/erase', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const k = await contactOf(c, req.params.id);
    if (str((req.body as any)?.confirm, 20).toUpperCase() !== 'ERASE') throw new Bad('Type ERASE to confirm: this cannot be undone');
    if (k.email) await db.query(`insert into mkt_suppression (company_id, kind, value, reason) values ($1,'email',$2,'erased') on conflict do nothing`, [c, sha(k.email)]);
    if (k.phone) await db.query(`insert into mkt_suppression (company_id, kind, value, reason) values ($1,'phone',$2,'erased') on conflict do nothing`, [c, sha(k.phone)]);
    await db.query(`update mkt_message set to_addr = 'erased', subject = null, body = '(erased)' where contact_id = $1`, [k.id]);
    await db.query(`delete from mkt_contact where id = $1`, [k.id]);
    await audit(db, req, 'mkt_contact', k.id, 'delete', { name: k.name, erased: true }, null); return { ok: true }; }));
  app.post('/api/mkt/contacts/tag', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    const ids = (Array.isArray(b.ids) ? b.ids : []).filter(isUuid).slice(0, 5000); if (!ids.length) throw new Bad('Choose contacts first'); const tags = cleanTags(b.tags); if (!tags.length) throw new Bad('Give a tag');
    const r = await db.query(b.remove ? `update mkt_contact set tags = array(select unnest(tags) except select unnest($3::text[])), updated_at = now() where company_id = $1 and id = any($2::uuid[])`
      : `update mkt_contact set tags = array(select distinct unnest(tags || $3::text[])), updated_at = now() where company_id = $1 and id = any($2::uuid[])`, [c, ids, tags]);
    return { changed: r.rowCount }; }));
  app.get('/api/mkt/tags', h(async (req) => (await db.query(`select t tag, count(*)::int n from mkt_contact, unnest(tags) t where company_id = $1 group by t order by n desc, t limit 300`, [companyOf(req)])).rows));

  /** Import rows (from Excel/CSV read in the browser): name, firm, email, mobile, city, state, tags, birthday. Merges by email or mobile. */
  app.post('/api/mkt/contacts/import', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    const rows = Array.isArray(b.rows) ? b.rows : []; if (!rows.length) throw new Bad('Nothing to import'); if (rows.length > 20000) throw new Bad('At most 20,000 rows at a time');
    const tags = cleanTags(b.tags); const consent = CHANNELS.filter(ch => b.consent?.[ch] === 'yes'); const how = str(b.consent_source, 100);
    if (consent.length && !how) throw new Bad('Say how these people agreed to hear from you (for example: signed up at our shop, 2025 exhibition form)');
    const list = b.list_id ? await listOf(c, b.list_id) : null; if (list && list.kind !== 'static') throw new Bad('Contacts can be added only to a fixed list, not to a segment');
    const out = { added: 0, updated: 0, same: 0, bad: [] as { row: number; why: string }[] };
    for (let i = 0; i < rows.length; i++) { const r = rows[i] || {};
      const email = r.email ? normEmail(r.email) : null, phone = r.phone || r.mobile ? normPhone(r.phone || r.mobile) : null;
      if (r.email && !email) { out.bad.push({ row: i + 1, why: `email "${String(r.email).slice(0, 50)}"` }); continue; }
      if ((r.phone || r.mobile) && !phone) { out.bad.push({ row: i + 1, why: `mobile "${String(r.phone || r.mobile).slice(0, 20)}"` }); continue; }
      if (!email && !phone) { out.bad.push({ row: i + 1, why: 'no email or mobile' }); continue; }
      let rowTags: string[]; try { rowTags = [...tags, ...cleanTags(r.tags ?? '')]; } catch (e: any) { out.bad.push({ row: i + 1, why: e.message }); continue; }
      const x = await upsertContact(db, c, { name: str(r.name, 200) || str(r.firm, 200), firm: str(r.firm, 200) || null, email, phone, city: str(r.city, 80) || null, state_code: /^\d{2}$/.test(String(r.state ?? '')) ? String(r.state) : null, birthday: isDate(r.birthday) ? r.birthday : null }, 'import', rowTags);
      out[x.result]++;
      if (list) await db.query(`insert into mkt_list_member (list_id, contact_id) values ($1,$2) on conflict do nothing`, [list.id, x.id]);
      if (consent.length) { const k = (await db.query(`select id, email, phone, consent_email, consent_sms, consent_whatsapp, email_status, phone_status from mkt_contact where id = $1`, [x.id])).rows[0];
        for (const ch of consent) if ((ch === 'email' ? k.email : k.phone) && (k as any)['consent_' + ch] === 'unknown') await setConsent(db, c, k, ch, 'yes', 'import', how, req.user?.id ?? null); }
    }
    await audit(db, req, 'mkt_contact', c, 'insert', null, { import: true, added: out.added, updated: out.updated, bad: out.bad.length }); return { ...out, bad: out.bad.slice(0, 100) }; }));
  app.post('/api/mkt/contacts/sync', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    const crm = await moduleOn(db, c, 'crm');
    if (!crm && (b.leads || b.contacts)) throw new Bad('CRM is not switched on for this company: only customers can be brought in', 409);
    if (!b.leads && !b.customers && !b.contacts) throw new Bad('Choose leads, customers or contact persons');
    const r = await syncFromCrm(db, c, { leads: !!b.leads && crm, customers: !!b.customers, contacts: !!b.contacts && crm });
    await audit(db, req, 'mkt_contact', c, 'insert', null, { sync: r }); return r; }));

  // ---------- do-not-contact list (MKT-02) ----------
  app.get('/api/mkt/suppression', h(async (req) => (await db.query(`select kind, case when reason = 'erased' then '(erased person)' else value end value, channel, reason, to_char(at at time zone 'Asia/Kolkata','YYYY-MM-DD') at from mkt_suppression where company_id = $1 order by at desc limit 2000`, [companyOf(req)])).rows));
  app.post('/api/mkt/suppression', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; const v = String(b.value ?? '').trim();
    const e = normEmail(v), p = e ? null : normPhone(v); if (!e && !p) throw new Bad('Give an email or a mobile number');
    await db.query(`insert into mkt_suppression (company_id, kind, value, channel, reason) values ($1,$2,$3,'all','manual') on conflict do nothing`, [c, e ? 'email' : 'phone', e ?? p]);
    await audit(db, req, 'mkt_suppression', c, 'insert', null, { value: e ?? p }); return { ok: true }; }));
  app.delete('/api/mkt/suppression', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const q: any = req.query || {};
    const r = await db.query(`delete from mkt_suppression where company_id = $1 and kind = $2 and value = $3 and channel = $4 and reason in ('manual','bounced')`, [c, q.kind, q.value, q.channel || 'all']);
    if (!r.rowCount) throw new Bad('Only addresses added by hand or bounced can be taken off; opt-outs are lifted only by the person agreeing again', 409);
    await audit(db, req, 'mkt_suppression', c, 'delete', { value: q.value }, null); return { ok: true }; }));

  // ---------- lists and segments (MKT-01) ----------
  app.get('/api/mkt/lists', h(async (req) => { const c = companyOf(req);
    const ls = (await db.query(`select l.id, l.name, l.kind, l.rules, l.note, to_char(l.updated_at at time zone 'Asia/Kolkata','YYYY-MM-DD') updated_on, (select count(*)::int from mkt_list_member m where m.list_id = l.id) members from mkt_list l where l.company_id = $1 order by l.name`, [c])).rows;
    for (const l of ls) if (l.kind === 'segment') l.members = (await listMembers(db, c, l)).length;
    return ls; }));
  const listBody = (b: any) => { const name = str(b.name, 100); if (!name) throw new Bad('Give the list a name'); const kind = b.kind === 'segment' ? 'segment' : 'static';
    const rules = kind === 'segment' ? cleanRules(b.rules) : []; if (kind === 'segment' && !rules.length) throw new Bad('Add at least one rule'); return { name, kind, rules, note: str(b.note, 500) || null }; };
  app.post('/api/mkt/lists', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const v = listBody(req.body || {});
    const id = (await db.query(`insert into mkt_list (company_id, name, kind, rules, note, created_by) values ($1,$2,$3,$4,$5,$6) returning id`, [c, v.name, v.kind, JSON.stringify(v.rules), v.note, req.user?.id ?? null])).rows[0].id;
    await audit(db, req, 'mkt_list', id, 'insert', null, v); return { id }; }));
  app.put('/api/mkt/lists/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const l = await listOf(c, req.params.id); const v = listBody({ ...req.body, kind: l.kind });
    await db.query(`update mkt_list set name = $2, rules = $3, note = $4, updated_at = now() where id = $1`, [l.id, v.name, JSON.stringify(v.rules), v.note]);
    await audit(db, req, 'mkt_list', l.id, 'update', { name: l.name, rules: l.rules }, v); return { ok: true }; }));
  app.delete('/api/mkt/lists/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const l = await listOf(c, req.params.id);
    await db.query(`delete from mkt_list where id = $1`, [l.id]); await audit(db, req, 'mkt_list', l.id, 'delete', { name: l.name }, null); return { ok: true }; }));
  app.get('/api/mkt/lists/:id/members', h(async (req) => { const c = companyOf(req); const l = await listOf(c, req.params.id); const rows = await listMembers(db, c, l);
    return { list: { id: l.id, name: l.name, kind: l.kind, rules: l.rules }, count: rows.length, rows: rows.slice(0, 1000).map((r: any) => ({ ...r, phone_show: showPhone(r.phone) })) }; }));
  app.post('/api/mkt/lists/:id/members', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const l = await listOf(c, req.params.id); if (l.kind !== 'static') throw new Bad('A segment fills itself from its rules', 409);
    const b: any = req.body || {}; const ids = (Array.isArray(b.ids) ? b.ids : []).filter(isUuid).slice(0, 20000); if (!ids.length) throw new Bad('Choose contacts first');
    const r = b.remove ? await db.query(`delete from mkt_list_member where list_id = $1 and contact_id = any($2::uuid[])`, [l.id, ids])
      : await db.query(`insert into mkt_list_member (list_id, contact_id) select $1, id from mkt_contact where company_id = $2 and id = any($3::uuid[]) on conflict do nothing`, [l.id, c, ids]);
    await db.query(`update mkt_list set updated_at = now() where id = $1`, [l.id]); return { changed: r.rowCount }; }));
  /** Try rules before saving a segment. */
  app.post('/api/mkt/segments/preview', h(async (req) => { const c = companyOf(req); const rules = cleanRules((req.body as any)?.rules);
    const rows = await listMembers(db, c, { id: '', kind: 'segment', rules });
    return { count: rows.length, sample: rows.slice(0, 20).map((r: any) => ({ id: r.id, name: r.name, firm: r.firm, city: r.city, email: r.email, phone_show: showPhone(r.phone) })) }; }));
}
