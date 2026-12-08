// MKT-09 Sign-up forms: a public page (link, QR code or embedded on your website) that adds people to the marketing
// contacts and a list, with consent ticked by the person (proof kept: form, time, network hash). Email consent can need
// a click on a confirmation email (double opt-in). Filling a form can start a journey.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { randomBytes } from 'node:crypto';
import { Bad, audit, companyOf, h, mustEdit, str } from '../routes/common.ts';
import { moduleOn } from '../lib/console.ts';
import { CHANNELS, type Channel, isUuid, normEmail, normPhone, setConsent, settingOf } from './common.ts';
import { cleanTags } from './audience.ts';
import { enrollFor } from './journeys.ts';
import { upsertContact } from './sources.ts';
import { deliverRow, providerFor } from './providers.ts';
import { ipHash } from './surveys.ts';

const FKEYS: Record<string, string> = { name: 'Name', email: 'Email', phone: 'Mobile', firm: 'Firm', city: 'City', birthday: 'Birthday', note: 'Message' };
export const FORM_FIELDS = FKEYS;
const DEFAULT_FIELDS = [{ key: 'name', label: 'Name', required: true }, { key: 'email', label: 'Email', required: true }, { key: 'phone', label: 'Mobile', required: false }];
const consentLine = (co: string, ch: Channel) => ch === 'email' ? `Send me offers and news from ${co} by email` : ch === 'sms' ? `Send me offers from ${co} by SMS` : `Send me offers from ${co} on WhatsApp`;

export function cleanFields(v: unknown) {
  const arr = Array.isArray(v) && v.length ? v : DEFAULT_FIELDS; if (arr.length > 7) throw new Bad('At most 7 fields');
  const seen = new Set<string>();
  const out = arr.map((f: any, i: number) => { if (!FKEYS[f?.key]) throw new Bad(`Field ${i + 1}: choose what it asks`); if (seen.has(f.key)) throw new Bad(`${FKEYS[f.key]} is asked twice`); seen.add(f.key);
    return { key: f.key as string, label: str(f.label, 60) || FKEYS[f.key], required: f.key === 'name' ? true : !!f.required }; });
  if (!seen.has('name')) out.unshift({ key: 'name', label: 'Name', required: true });
  if (!seen.has('email') && !seen.has('phone')) throw new Bad('Ask for an email or a mobile number');
  return out;
}

export function registerMktForms(app: FastifyInstance, db: pg.Pool) {
  const fOf = async (c: string, id: string) => { if (!isUuid(id)) throw new Bad('No form like that', 404);
    const f = (await db.query(`select * from mkt_form where id = $1 and company_id = $2`, [id, c])).rows[0]; if (!f) throw new Bad('No form like that', 404); return f; };
  const base = (req: any) => `${req.protocol}://${req.headers.host}`;
  const body = async (c: string, b: any, old: any = {}) => {
    const name = str(b.name ?? old.name, 120); if (!name) throw new Bad('Give the form a name');
    const fields = cleanFields(b.fields ?? old.fields);
    const consents = [...new Set((Array.isArray(b.consents ?? old.consents) ? (b.consents ?? old.consents) : []).filter((x: any) => CHANNELS.includes(x)))] as Channel[];
    for (const ch of consents) if (ch === 'email' ? !fields.some(f => f.key === 'email') : !fields.some(f => f.key === 'phone')) throw new Bad(`To ask for ${ch === 'email' ? 'email' : ch === 'sms' ? 'SMS' : 'WhatsApp'} consent, ask for the ${ch === 'email' ? 'email' : 'mobile number'} too`);
    const list = b.list_id === undefined ? old.list_id ?? null : b.list_id || null;
    if (list && !(await db.query(`select 1 from mkt_list where id = $1 and company_id = $2 and kind = 'static'`, [isUuid(list) ? list : null, c])).rows[0]) throw new Bad('Choose a fixed list (segments fill themselves)');
    return { name, title: str(b.title ?? old.title ?? name, 200) || name, intro: str(b.intro ?? old.intro ?? '', 1000) || null, thanks: str(b.thanks ?? old.thanks ?? '', 500) || null,
      fields, consents, consent_text: str(b.consent_text ?? old.consent_text ?? '', 500) || null, list_id: list, tags: b.tags === undefined ? old.tags ?? [] : cleanTags(b.tags),
      double_optin: b.double_optin === undefined ? old.double_optin ?? true : !!b.double_optin, status: ['open', 'closed'].includes(b.status) ? b.status : old.status ?? 'open' };
  };
  const view = (f: any, base: string) => ({ ...f, link: `${base}/#/signup/${f.token}`, embed: `<iframe src="${base}/#/signup/${f.token}" title="${String(f.title).replace(/"/g, '&quot;')}" style="width:100%;max-width:480px;height:620px;border:0"></iframe>` });

  app.get('/api/mkt/forms', h(async (req) => { const c = companyOf(req);
    const rows = (await db.query(`select f.id, f.name, f.status, f.double_optin, l.name list, count(e.id)::int entries, count(e.id) filter (where e.created_at > now() - interval '30 days')::int last_30, count(e.id) filter (where e.confirm_token is not null and e.confirmed_at is null)::int unconfirmed
      from mkt_form f left join mkt_list l on l.id = f.list_id left join mkt_form_entry e on e.form_id = f.id where f.company_id = $1 group by f.id, l.name order by f.created_at desc`, [c])).rows;
    return { fields: FKEYS, rows }; }));
  app.get('/api/mkt/forms/:id', h(async (req) => { const c = companyOf(req); const f = await fOf(c, req.params.id);
    const entries = (await db.query(`select e.id, k.name, k.email, k.phone, e.consents, e.confirm_token is not null and e.confirmed_at is null waiting, to_char(e.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at
      from mkt_form_entry e left join mkt_contact k on k.id = e.contact_id where e.form_id = $1 order by e.created_at desc limit 1000`, [f.id])).rows;
    return { ...view(f, base(req)), entries }; }));
  app.post('/api/mkt/forms', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const v = await body(c, req.body || {});
    const id = (await db.query(`insert into mkt_form (company_id, name, title, intro, thanks, fields, consents, consent_text, list_id, tags, double_optin, status, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
      [c, v.name, v.title, v.intro, v.thanks, JSON.stringify(v.fields), JSON.stringify(v.consents), v.consent_text, v.list_id, v.tags, v.double_optin, v.status, req.user?.id ?? null])).rows[0].id;
    await audit(db, req, 'mkt_form', id, 'insert', null, { name: v.name }); return { id }; }));
  app.put('/api/mkt/forms/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const f = await fOf(c, req.params.id); const v = await body(c, req.body || {}, f);
    await db.query(`update mkt_form set name=$2, title=$3, intro=$4, thanks=$5, fields=$6, consents=$7, consent_text=$8, list_id=$9, tags=$10, double_optin=$11, status=$12, updated_at=now() where id=$1`,
      [f.id, v.name, v.title, v.intro, v.thanks, JSON.stringify(v.fields), JSON.stringify(v.consents), v.consent_text, v.list_id, v.tags, v.double_optin, v.status]);
    await audit(db, req, 'mkt_form', f.id, 'update', { name: f.name, status: f.status }, { name: v.name, status: v.status }); return { ok: true }; }));
  app.delete('/api/mkt/forms/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const f = await fOf(c, req.params.id);
    if ((await db.query(`select 1 from mkt_form_entry where form_id = $1 limit 1`, [f.id])).rows[0]) throw new Bad('People have signed up through it: close it instead, to keep the consent proof', 409);
    await db.query(`delete from mkt_form where id = $1`, [f.id]); await audit(db, req, 'mkt_form', f.id, 'delete', { name: f.name }, null); return { ok: true }; }));

  // ---------- public page ----------
  const pubForm = async (token: string) => {
    const f = /^[0-9a-f]{32}$/.test(token) ? (await db.query(`select f.*, co.name company from mkt_form f join company co on co.id = f.company_id where f.token = $1`, [token])).rows[0] : null;
    if (!f || !(await moduleOn(db, f.company_id, 'marketing'))) throw new Bad('This form is not there', 404); return f;
  };
  app.get('/api/mkt-pub/form/:token', h(async (req) => { const f = await pubForm(req.params.token);
    return { company: f.company, title: f.title, intro: f.intro, closed: f.status !== 'open', fields: f.fields, consents: (f.consents as Channel[]).map(ch => ({ channel: ch, text: consentLine(f.company, ch) })),
      consent_text: f.consent_text || `You can stop any time with the unsubscribe link or by replying STOP. ${f.company} keeps a record of this consent.`, double_optin: f.double_optin && (f.consents as string[]).includes('email') }; }));
  app.post('/api/mkt-pub/form/:token', h(async (req) => { const f = await pubForm(req.params.token); const b: any = req.body || {};
    if (f.status !== 'open') throw new Bad('This form is closed', 409);
    if (b.website) return { ok: true, thanks: f.thanks || 'Thank you!' };   // filled by robots only (hidden field)
    const ip = ipHash(req);
    if ((await db.query(`select count(*)::int n from mkt_form_entry where form_id = $1 and ip_hash = $2 and created_at > now() - interval '1 hour'`, [f.id, ip])).rows[0].n >= 10) throw new Bad('Too many sign-ups from here. Try later.', 429);
    const data: Record<string, string> = {};
    for (const fd of f.fields) { const v = str(b[fd.key], fd.key === 'note' ? 1000 : 200); if (!v) { if (fd.required) throw new Bad(`Please fill ${fd.label}`); continue; } data[fd.key] = v; }
    if (data.email && !normEmail(data.email)) throw new Bad('That email address does not look right');
    if (data.phone && !normPhone(data.phone)) throw new Bad('That mobile number does not look right: 10 digits, or + and the country code');
    if (data.birthday && !/^\d{4}-\d{2}-\d{2}$/.test(data.birthday)) throw new Bad('Birthday is not a date');
    if (!data.email && !data.phone) throw new Bad('Give your email or mobile number');
    const ticked = (Array.isArray(b.consents) ? b.consents : []).filter((x: any) => (f.consents as string[]).includes(x)) as Channel[];
    const { id } = await upsertContact(db, f.company_id, { name: data.name, firm: data.firm ?? null, email: data.email ?? null, phone: data.phone ?? null, city: data.city ?? null, birthday: data.birthday ?? null }, 'form', f.tags ?? []);
    if (data.note) await db.query(`update mkt_contact set note = left(coalesce(note || E'\n', '') || $2, 1000) where id = $1`, [id, `Form "${f.name}": ${data.note}`]);
    if (f.list_id) await db.query(`insert into mkt_list_member (list_id, contact_id) values ($1,$2) on conflict do nothing`, [f.list_id, id]);
    const k = (await db.query(`select id, name, email, phone, unsub_token, consent_email, consent_sms, consent_whatsapp, email_status, phone_status from mkt_contact where id = $1`, [id])).rows[0];
    const proof = `Form "${f.name}", ${new Date().toISOString()}, network ${ip.slice(0, 10)}`;
    const confirm = f.double_optin && ticked.includes('email') && k.email ? randomBytes(16).toString('hex') : null;
    for (const ch of ticked) if (!(ch === 'email' && confirm) && (ch === 'email' ? k.email : k.phone)) await setConsent(db, f.company_id, k, ch, 'yes', 'form', proof, null);
    await db.query(`insert into mkt_form_entry (form_id, contact_id, data, consents, confirm_token, ip_hash) values ($1,$2,$3,$4,$5,$6)`, [f.id, id, JSON.stringify(data), ticked, confirm, ip]);
    if (confirm) {   // a plain service email (not marketing): goes through the company's email service, test mode by default
      const s = await settingOf(db, f.company_id); const p = await providerFor(db, f.company_id, 'email');
      const link = `${base(req)}/#/confirm/${confirm}`;
      const text = `Hello ${k.name.split(/\s+/)[0]},\n\nPlease confirm that ${f.company} may send you email:\n${link}\n\nIf you did not sign up, ignore this email; nothing more will be sent.\n\n${s.sender_name || f.company}${s.postal_address ? '\n' + s.postal_address : ''}`;
      const row = (await db.query(`insert into mkt_message (company_id, contact_id, channel, provider_id, to_addr, subject, body) values ($1,$2,'email',$3,$4,$5,$6) returning id`, [f.company_id, id, p.id, k.email, `Please confirm your email for ${f.company}`, text])).rows[0].id;
      await deliverRow(db, p, row, { to: k.email, subject: `Please confirm your email for ${f.company}`, text });
    }
    await enrollFor(db, f.company_id, 'form', f.id, id);
    return { ok: true, confirm_email: !!confirm, thanks: f.thanks || 'Thank you for signing up!' }; }));
  const entryOf = async (token: string) => {
    const e = /^[0-9a-f]{32}$/.test(token) ? (await db.query(`select e.*, f.company_id, f.name form, co.name company from mkt_form_entry e join mkt_form f on f.id = e.form_id join company co on co.id = f.company_id where e.confirm_token = $1`, [token])).rows[0] : null;
    if (!e || !(await moduleOn(db, e.company_id, 'marketing'))) throw new Bad('This link is not valid any more', 404);
    if (!e.confirmed_at && Date.now() - new Date(e.created_at).getTime() > 7 * 864e5) throw new Bad('This link has expired. Please sign up again.', 410);
    return e;
  };
  app.get('/api/mkt-pub/confirm/:token', h(async (req) => { const e = await entryOf(req.params.token); return { company: e.company, confirmed: !!e.confirmed_at }; }));
  /** A button press, not the GET, confirms: mail scanners open links on their own. */
  app.post('/api/mkt-pub/confirm/:token', h(async (req) => { const e = await entryOf(req.params.token);
    if (!e.confirmed_at) {
      const k = e.contact_id ? (await db.query(`select id, email, phone, consent_email, consent_sms, consent_whatsapp, email_status, phone_status from mkt_contact where id = $1`, [e.contact_id])).rows[0] : null;
      if (k?.email) await setConsent(db, e.company_id, k, 'email', 'yes', 'double opt-in', `Confirmed by email link, form "${e.form}", ${new Date().toISOString()}`, null);
      await db.query(`update mkt_form_entry set confirmed_at = now() where id = $1`, [e.id]);
    }
    return { ok: true, company: e.company }; }));
}
