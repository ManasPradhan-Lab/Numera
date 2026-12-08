// WA-01 numbers and settings, WA-02 templates and Meta approval, WA-04 purposes, WA-09 keyword rules, quick replies.
// Numbers are Marketing's sending services (mkt_provider, channel whatsapp) and templates are mkt_template rows with
// channel whatsapp, so a company with both modules sets WhatsApp up once. These routes work with Marketing switched off.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str } from '../routes/common.ts';
import { sealP12 as seal } from '../lib/invoicepdf.ts';
import { isUuid } from '../mkt/common.ts';
import { KINDS } from '../mkt/providers.ts';
import { placeholders } from '../mkt/templates.ts';
import { numberHealth, submitTemplate, templateStatus } from './adapters.ts';
import { waProvider } from './service.ts';
import { DAYS, DEFAULT_RATES, PURPOSES, cleanHours, waSetting } from './common.ts';

const WA_KINDS = ['test', 'meta', 'gupshup_wa', 'interakt', 'wati'] as const;
const ACTIONS = ['reply', 'menu', 'balance', 'last_invoice', 'statement', 'order_status', 'catalogue', 'ticket', 'lead', 'human'];
const okUrl = (u: string) => /^https:\/\/[^\s<>"]+$/i.test(u);
const isDate = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
/** Merge fields a WhatsApp template may use: contact fields plus every purpose's values. */
export const WA_FIELDS = [...new Set(['name', 'first_name', 'firm', 'city', 'phone', 'company', 'sender', ...Object.values(PURPOSES).flatMap(p => p.vars)])];

export function registerWaSetup(app: FastifyInstance, db: pg.Pool) {
  const base = (req: any) => `${req.protocol}://${req.headers.host}`;
  const numOf = async (c: string, id: string) => { if (!isUuid(id)) throw new Bad('No WhatsApp number like that', 404);
    const p = (await db.query(`select * from mkt_provider where id = $1 and company_id = $2 and channel = 'whatsapp'`, [id, c])).rows[0]; if (!p) throw new Bad('No WhatsApp number like that', 404); return p; };

  // ---------- WA-01 numbers ----------
  app.get('/api/wa/numbers', h(async (req) => { const c = companyOf(req);
    const rows = (await db.query(`select p.id, p.kind, p.name, p.config, p.is_default, p.active, p.hook_token, p.secret is not null has_secret, p.last_test_ok, p.last_test_msg, n.display_phone, n.verified_name, n.quality, n.tier, n.name_status, n.team,
        to_char(n.synced_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') synced
      from mkt_provider p left join wa_number n on n.provider_id = p.id where p.company_id = $1 and p.channel = 'whatsapp' order by p.is_default desc, p.name`, [c])).rows;
    return { kinds: Object.fromEntries(WA_KINDS.map(k => [k, KINDS[k]])), rows: rows.map(({ hook_token, ...r }: any) => ({ ...r, label: KINDS[r.kind as keyof typeof KINDS]?.label, hook_url: `${base(req)}/api/wa-pub/hook/${hook_token}`, verify_token: hook_token })) }; }));
  const numBody = (b: any, kind: string) => {
    const name = str(b.name, 80); if (!name) throw new Bad('Give the number a name (for example Sales WhatsApp)');
    const config: Record<string, string> = {}; for (const [k] of KINDS[kind as keyof typeof KINDS].fields) { const v = str(b.config?.[k], 300); if (v) config[k] = v; }
    if (kind === 'wati' && config.endpoint && !/^https:\/\/[a-z0-9.-]+\.wati\.io(\/[\w-]+)*\/?$/i.test(config.endpoint)) throw new Bad('The WATI endpoint must be your https://...wati.io address');
    if (kind === 'gupshup_wa' && config.source && !/^\d{10,15}$/.test(config.source)) throw new Bad('Our WhatsApp number: digits with the country code, e.g. 919876543210');
    return { name, config, team: str(b.team, 40) || null };
  };
  app.post('/api/wa/numbers', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const b: any = req.body || {};
    const kind = b.kind; if (!WA_KINDS.includes(kind)) throw new Bad('Choose the WhatsApp service: Meta Cloud API, Gupshup, Interakt, WATI or test mode');
    const v = numBody(b, kind); const secret = KINDS[kind as keyof typeof KINDS].secret && str(b.secret, 2000) ? seal(Buffer.from(str(b.secret, 2000))) : null;
    if ((await db.query(`select 1 from mkt_provider where company_id = $1 and name = $2`, [c, v.name])).rows[0]) throw new Bad('A sending service with this name is already there');
    const first = !(await db.query(`select 1 from mkt_provider where company_id = $1 and channel = 'whatsapp' and is_default`, [c])).rows[0];
    const id = (await db.query(`insert into mkt_provider (company_id, channel, kind, name, config, secret, rate_inr, is_default) values ($1,'whatsapp',$2,$3,$4,$5,$6,$7) returning id`,
      [c, kind, v.name, v.config, secret, kind === 'test' ? 0 : DEFAULT_RATES.marketing, first])).rows[0].id;
    await db.query(`insert into wa_number (provider_id, company_id, team) values ($1,$2,$3)`, [id, c, v.team]);
    await audit(db, req, 'mkt_provider', id, 'insert', null, { kind, channel: 'whatsapp', name: v.name }); return { id }; }));
  app.put('/api/wa/numbers/:id', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const p = await numOf(c, req.params.id); const b: any = req.body || {}; const v = numBody(b, p.kind);
    const secret = KINDS[p.kind as keyof typeof KINDS].secret && str(b.secret, 2000) ? seal(Buffer.from(str(b.secret, 2000))) : p.secret;
    await db.query(`update mkt_provider set name = $2, config = $3, secret = $4, active = $5 where id = $1`, [p.id, v.name, v.config, secret, b.active !== false]);
    await db.query(`insert into wa_number (provider_id, company_id, team) values ($1,$2,$3) on conflict (provider_id) do update set team = excluded.team`, [p.id, c, v.team]);
    if (b.is_default) { await db.query(`update mkt_provider set is_default = false where company_id = $1 and channel = 'whatsapp' and id <> $2`, [c, p.id]); await db.query(`update mkt_provider set is_default = true where id = $1`, [p.id]); }
    await audit(db, req, 'mkt_provider', p.id, 'update', { name: p.name }, { name: v.name, active: b.active !== false, secret_changed: secret !== p.secret }); return { ok: true }; }));
  app.delete('/api/wa/numbers/:id', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const p = await numOf(c, req.params.id);
    await db.query(`delete from mkt_provider where id = $1`, [p.id]); await audit(db, req, 'mkt_provider', p.id, 'delete', { name: p.name }, null); return { ok: true }; }));
  /** Reads quality, messaging limit and name status from Meta (test mode: sample values). Checks the set-up is complete without sending. */
  app.post('/api/wa/numbers/:id/sync', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const p = await numOf(c, req.params.id); const k = KINDS[p.kind as keyof typeof KINDS];
    const missing = [...k.fields.filter(([f]) => !p.config?.[f]).map(([, l]) => l), ...(k.secret && !p.secret ? [k.secret] : [])];
    if (missing.length) { const msg = 'Missing: ' + missing.join(', ');
      await db.query(`update mkt_provider set last_test_at = now(), last_test_ok = false, last_test_msg = $2 where id = $1`, [p.id, msg]); return { ok: false, message: msg }; }
    let health; try { health = await numberHealth(p); } catch (e: any) { const msg = String(e?.message || e).slice(0, 300);
      await db.query(`update mkt_provider set last_test_at = now(), last_test_ok = false, last_test_msg = $2 where id = $1`, [p.id, msg]); return { ok: false, message: msg }; }
    if (health) await db.query(`insert into wa_number (provider_id, company_id, display_phone, verified_name, quality, tier, name_status, synced_at) values ($1,$2,$3,$4,$5,$6,$7, now())
      on conflict (provider_id) do update set display_phone = excluded.display_phone, verified_name = excluded.verified_name, quality = excluded.quality, tier = excluded.tier, name_status = excluded.name_status, synced_at = now()`,
      [p.id, c, health.display_phone, health.verified_name, health.quality, health.tier, health.name_status]);
    const msg = health ? `Connected${health.quality !== 'unknown' ? `, quality ${health.quality}` : ''}${health.tier ? `, limit ${health.tier}` : ''}.` : 'Set-up looks complete. Your partner\'s console shows quality and limits.';
    await db.query(`update mkt_provider set last_test_at = now(), last_test_ok = true, last_test_msg = $2 where id = $1`, [p.id, msg]); return { ok: true, message: msg, health }; }));

  // ---------- WA-01 settings ----------
  const settingView = async (c: string) => { const s: any = await waSetting(db, c); const { razorpay_secret, ...rest } = s; return { ...rest, has_razorpay_secret: !!razorpay_secret }; };
  app.get('/api/wa/settings', h(async (req) => { const c = companyOf(req);
    const users = (await db.query(`select u.id, u.name from app_user u join user_company uc on uc.user_id = u.id where uc.company_id = $1 order by u.name`, [c])).rows;
    return { ...(await settingView(c)), days: DAYS, users }; }));
  app.put('/api/wa/settings', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const b: any = req.body || {}; const s = await waSetting(db, c);
    const users = Array.isArray(b.assign_users) ? b.assign_users.filter(isUuid) : s.assign_users;
    if (users.length && (await db.query(`select count(*)::int n from user_company where company_id = $1 and user_id = any($2::uuid[])`, [c, users])).rows[0].n !== users.length) throw new Bad('Choose users of this company for the round robin');
    const holidays = Array.isArray(b.holidays) ? b.holidays.filter(isDate) : s.holidays;
    const rates: any = { ...s.rates }; for (const k of Object.keys(DEFAULT_RATES)) if (b.rates?.[k] != null) { const v = Number(b.rates[k]); if (!(v >= 0 && v <= 50)) throw new Bad('A rate per message is ₹0 to ₹50'); rates[k] = v; }
    const text = (v: any, old: string, what: string) => { if (v == null) return old; const t = str(v, 1000); if (!t) throw new Bad(`Write the ${what}`); return t; };
    const limit = b.monthly_limit != null ? Number(b.monthly_limit) : s.monthly_limit; if (!(limit >= 0 && limit <= 1e8)) throw new Bad('Monthly limit is ₹0 (no limit) or more');
    const days = b.portal_link_days != null ? Math.round(Number(b.portal_link_days)) : s.portal_link_days; if (!(days >= 0 && days <= 366)) throw new Bad('Customer link days: 0 (no link) to 366');
    const pay = b.pay_kind === 'razorpay' ? 'razorpay' : b.pay_kind === 'upi' ? 'upi' : s.pay_kind;
    const rzSecret = str(b.razorpay_secret, 200) ? seal(Buffer.from(str(b.razorpay_secret, 200))) : s.razorpay_secret;
    const rzKey = b.razorpay_key_id != null ? (str(b.razorpay_key_id, 60) || null) : s.razorpay_key_id;
    if (rzKey && !/^rzp_(test|live)_[A-Za-z0-9]{6,}$/.test(rzKey)) throw new Bad('The Razorpay key ID starts with rzp_test_ or rzp_live_');
    if (pay === 'razorpay' && (!rzKey || !rzSecret)) throw new Bad('Give the Razorpay key ID and secret, or use UPI links');
    await db.query(`update wa_setting set hours = $2, holidays = $3, welcome_on = $4, welcome_text = $5, away_on = $6, away_text = $7, menu_on = $8, route_unknown = $9, ticket_words = $10, assign_mode = $11, assign_users = $12,
        portal_link_days = $13, rates = $14, free_service = $15, monthly_limit = $16, alert_pct = $17, pay_kind = $18, razorpay_key_id = $19, razorpay_secret = $20, updated_at = now() where company_id = $1`,
      [c, b.hours ? cleanHours(b.hours) : s.hours, holidays, b.welcome_on ?? s.welcome_on, text(b.welcome_text, s.welcome_text, 'welcome message'), b.away_on ?? s.away_on, text(b.away_text, s.away_text, 'away message'),
        b.menu_on ?? s.menu_on, ['inbox', 'lead', 'ticket'].includes(b.route_unknown) ? b.route_unknown : s.route_unknown, b.ticket_words != null ? str(b.ticket_words, 500) : s.ticket_words,
        b.assign_mode === 'round_robin' ? 'round_robin' : b.assign_mode === 'none' ? 'none' : s.assign_mode, users, days, JSON.stringify(rates),
        b.free_service != null ? Math.max(0, Math.round(Number(b.free_service) || 0)) : s.free_service, limit, b.alert_pct != null ? Math.min(100, Math.max(1, Math.round(Number(b.alert_pct) || 80))) : s.alert_pct, pay, rzKey, rzSecret]);
    await audit(db, req, 'wa_setting', c, 'update', null, { route_unknown: b.route_unknown, assign_mode: b.assign_mode, monthly_limit: limit, pay_kind: pay, razorpay_secret_changed: rzSecret !== s.razorpay_secret });
    return settingView(c); }));

  // ---------- WA-04 purposes ----------
  app.get('/api/wa/purposes', h(async (req) => { const c = companyOf(req);
    const rows = (await db.query(`select purpose, template_id, provider_id from wa_purpose where company_id = $1`, [c])).rows;
    return Object.entries(PURPOSES).map(([k, v]) => ({ purpose: k, ...v, ...(rows.find((r: any) => r.purpose === k) ?? { template_id: null, provider_id: null }) })); }));
  app.put('/api/wa/purposes', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const list = Array.isArray(req.body) ? req.body : [];
    for (const x of list) { if (!PURPOSES[x?.purpose]) continue;
      const t = isUuid(x.template_id) ? (await db.query(`select id, name, wa_category from mkt_template where id = $1 and company_id = $2 and channel = 'whatsapp'`, [x.template_id, c])).rows[0] : null;
      if (x.template_id && !t) throw new Bad('Choose a WhatsApp template');
      if (t && x.purpose === 'otp' && t.wa_category !== 'authentication') throw new Bad('One-time codes need an authentication template');
      if (t && x.purpose !== 'optin' && t.wa_category === 'marketing') throw new Bad(`"${t.name}" is a marketing template; ${PURPOSES[x.purpose].label} needs a utility template`);
      const p = isUuid(x.provider_id) ? (await db.query(`select id from mkt_provider where id = $1 and company_id = $2 and channel = 'whatsapp'`, [x.provider_id, c])).rows[0] : null;
      await db.query(`insert into wa_purpose (company_id, purpose, template_id, provider_id) values ($1,$2,$3,$4) on conflict (company_id, purpose) do update set template_id = excluded.template_id, provider_id = excluded.provider_id`, [c, x.purpose, t?.id ?? null, p?.id ?? null]); }
    await audit(db, req, 'wa_purpose', c, 'update', null, { purposes: list.length }); return { ok: true }; }));

  // ---------- WA-02 templates ----------
  const tplOf = async (c: string, id: string) => { if (!isUuid(id)) throw new Bad('No template like that', 404);
    const t = (await db.query(`select * from mkt_template where id = $1 and company_id = $2 and channel = 'whatsapp'`, [id, c])).rows[0]; if (!t) throw new Bad('No template like that', 404); return t; };
  const tplBody = (b: any) => {
    const name = str(b.name, 100); if (!name) throw new Bad('Give the template a name');
    const wa_name = str(b.wa_name, 512).toLowerCase(); if (!/^[a-z0-9_]{1,512}$/.test(wa_name)) throw new Bad('The template name for Meta is lower-case letters, digits and _ (for example invoice_sent)');
    const body = str(b.body, 1024); if (!body) throw new Bad('Write the message');
    const bad = placeholders(body).filter(k => !WA_FIELDS.includes(k)); if (bad.length) throw new Bad(`Unknown field {{${bad[0]}}}. Use: ${WA_FIELDS.map(k => `{{${k}}}`).join(', ')}`);
    if (/^\s*\{\{|\{\{\s*\w+\s*\}\}\s*$/.test(body)) throw new Bad('Meta does not accept a message that starts or ends with a {{field}}: add words before and after it');
    const cat = ['marketing', 'utility', 'authentication'].includes(b.wa_category) ? b.wa_category : 'utility';
    const ht = ['none', 'text', 'document', 'image'].includes(b.wa_header_type) ? b.wa_header_type : 'none';
    const htext = ht === 'text' ? str(b.wa_header_text, 60) : null; if (ht === 'text' && !htext) throw new Bad('Write the header (up to 60 letters)');
    const btn = Array.isArray(b.buttons) ? b.buttons.slice(0, 3) : [];
    const buttons = btn.map((x: any, i: number) => { const text = str(x?.text, 25); if (!text) throw new Bad(`Button ${i + 1}: words up to 25 letters`);
      if (x.type === 'url') { const url = str(x.url, 500); if (!okUrl(url)) throw new Bad(`Button ${i + 1}: the link must start with https://`); return { type: 'url', text, url }; } return { type: 'quick_reply', text }; });
    return { name, wa_name, body, cat, language: str(b.language, 10) || 'en', ht, htext, footer: str(b.wa_footer, 60) || null, buttons };
  };
  app.get('/api/wa/templates', h(async (req) => { const c = companyOf(req);
    const used = (await db.query(`select template_id, array_agg(purpose) p from wa_purpose where company_id = $1 and template_id is not null group by 1`, [c])).rows;
    return { fields: WA_FIELDS, rows: (await db.query(`select id, name, language, body, wa_name, wa_category, wa_status, wa_header_type, wa_header_text, wa_footer, wa_reject_reason, buttons, archived,
        to_char(wa_synced_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') synced, to_char(updated_at at time zone 'Asia/Kolkata','YYYY-MM-DD') updated
      from mkt_template where company_id = $1 and channel = 'whatsapp' and not archived order by name`, [c])).rows.map((t: any) => ({ ...t, placeholders: [...new Set(placeholders(t.body))], purposes: used.find((u: any) => u.template_id === t.id)?.p ?? [] })) }; }));
  app.post('/api/wa/templates', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const v = tplBody(req.body || {});
    if ((await db.query(`select 1 from mkt_template where company_id = $1 and channel = 'whatsapp' and lower(name) = lower($2)`, [c, v.name])).rows[0]) throw new Bad('A WhatsApp template with this name is already there');
    const id = (await db.query(`insert into mkt_template (company_id, channel, name, language, body, wa_name, wa_category, wa_status, wa_header_type, wa_header_text, wa_footer, buttons, created_by)
      values ($1,'whatsapp',$2,$3,$4,$5,$6,'draft',$7,$8,$9,$10,$11) returning id`, [c, v.name, v.language, v.body, v.wa_name, v.cat, v.ht, v.htext, v.footer, JSON.stringify(v.buttons), req.user.id])).rows[0].id;
    await audit(db, req, 'mkt_template', id, 'insert', null, { channel: 'whatsapp', name: v.name }); return { id }; }));
  app.put('/api/wa/templates/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const t = await tplOf(c, req.params.id); const v = tplBody(req.body || {});
    // Meta does not allow changing the words of an approved template's name and language: a change goes back to draft
    const changed = v.body !== t.body || v.cat !== t.wa_category || v.ht !== t.wa_header_type || (v.htext ?? null) !== (t.wa_header_text ?? null) || v.footer !== t.wa_footer || JSON.stringify(v.buttons) !== JSON.stringify(t.buttons) || v.wa_name !== t.wa_name || v.language !== t.language;
    await db.query(`update mkt_template set name = $2, language = $3, body = $4, wa_name = $5, wa_category = $6, wa_header_type = $7, wa_header_text = $8, wa_footer = $9, buttons = $10,
        wa_status = case when $11 then 'draft' else wa_status end, wa_reject_reason = case when $11 then null else wa_reject_reason end, updated_at = now() where id = $1`,
      [t.id, v.name, v.language, v.body, v.wa_name, v.cat, v.ht, v.htext, v.footer, JSON.stringify(v.buttons), changed]);
    await audit(db, req, 'mkt_template', t.id, 'update', { name: t.name, wa_status: t.wa_status }, { name: v.name, back_to_draft: changed }); return { ok: true, back_to_draft: changed && t.wa_status !== 'draft' }; }));
  app.delete('/api/wa/templates/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const t = await tplOf(c, req.params.id);
    await db.query(`update mkt_template set archived = true, updated_at = now() where id = $1`, [t.id]); await db.query(`update wa_purpose set template_id = null where template_id = $1`, [t.id]);
    await audit(db, req, 'mkt_template', t.id, 'delete', { name: t.name }, null); return { ok: true }; }));
  app.post('/api/wa/templates/:id/submit', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const t = await tplOf(c, req.params.id);
    if (t.wa_status === 'approved') throw new Bad('Already approved by Meta', 409);
    const p = await waProvider(db, c, req.body?.provider_id || null);
    const r = await submitTemplate(p, t);
    await db.query(`update mkt_template set wa_status = $2, wa_meta_id = $3, wa_reject_reason = null, wa_synced_at = now() where id = $1`, [t.id, r.status, r.meta_id]);
    await audit(db, req, 'mkt_template', t.id, 'update', { wa_status: t.wa_status }, { wa_status: r.status, submitted_via: p.name }); return { status: r.status, message: r.note }; }));
  app.post('/api/wa/templates/:id/sync', h(async (req) => { const c = companyOf(req); const t = await tplOf(c, req.params.id);
    const p = await waProvider(db, c, req.body?.provider_id || null); const r = await templateStatus(p, t);
    if (!r) return { status: t.wa_status, message: 'Your partner does not report template status here. Set it by hand when they approve it.' };
    await db.query(`update mkt_template set wa_status = $2, wa_reject_reason = $3, wa_synced_at = now() where id = $1`, [t.id, r.status, r.reason]);
    return { status: r.status, reason: r.reason, message: r.status === 'approved' ? 'Approved. It can be sent now.' : r.status === 'rejected' ? `Rejected: ${r.reason ?? 'no reason given'}` : `Status: ${r.status}` }; }));
  /** For partners (Gupshup, Interakt, WATI): the status as their console shows it. */
  app.put('/api/wa/templates/:id/status', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const t = await tplOf(c, req.params.id); const b: any = req.body || {};
    if (!['draft', 'submitted', 'approved', 'rejected', 'paused'].includes(b.status)) throw new Bad('Choose the status');
    await db.query(`update mkt_template set wa_status = $2, wa_reject_reason = $3, wa_synced_at = now() where id = $1`, [t.id, b.status, b.status === 'rejected' ? str(b.reason, 300) || null : null]);
    await audit(db, req, 'mkt_template', t.id, 'update', { wa_status: t.wa_status }, { wa_status: b.status, by_hand: true }); return { ok: true }; }));
  /** Ready templates for every purpose (invoice, reminder, payslip, OTP ...), as drafts linked to their purposes. */
  app.post('/api/wa/templates/starter', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); let made = 0;
    for (const [k, v] of Object.entries(PURPOSES)) {
      const name = 'Numera ' + v.label; const wa = 'numera_' + k;
      let id = (await db.query(`select id from mkt_template where company_id = $1 and channel = 'whatsapp' and lower(name) = lower($2)`, [c, name])).rows[0]?.id;
      if (!id) { id = (await db.query(`insert into mkt_template (company_id, channel, name, language, body, wa_name, wa_category, wa_status, wa_footer, created_by) values ($1,'whatsapp',$2,'en',$3,$4,$5,'draft',$6,$7) returning id`,
        [c, name, v.sample, wa, v.category, k === 'otp' ? null : 'Reply STOP to stop messages', req.user.id])).rows[0].id; made++; }
      await db.query(`insert into wa_purpose (company_id, purpose, template_id) values ($1,$2,$3) on conflict (company_id, purpose) do update set template_id = coalesce(wa_purpose.template_id, excluded.template_id)`, [c, k, id]);
    }
    await audit(db, req, 'wa_purpose', c, 'insert', null, { starter_templates: made }); return { made }; }));

  // ---------- WA-09 keyword rules ----------
  app.get('/api/wa/rules', h(async (req) => { const c = companyOf(req); await waSetting(db, c);
    return (await db.query(`select * from wa_auto_rule where company_id = $1 order by sort, created_at`, [c])).rows; }));
  const ruleBody = (b: any) => { const name = str(b.name, 60); if (!name) throw new Bad('Give the rule a name'); const keywords = str(b.keywords, 300); if (!keywords) throw new Bad('Give the words that start it, separated by commas');
    const action = ACTIONS.includes(b.action) ? b.action : 'reply'; const reply = str(b.reply, 1000) || null; if (action === 'reply' && !reply) throw new Bad('Write the reply');
    return { name, keywords, match: b.match === 'contains' ? 'contains' : 'exact', action, reply, active: b.active !== false, sort: Math.round(Number(b.sort ?? 100)) || 100 }; };
  app.post('/api/wa/rules', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const v = ruleBody(req.body || {});
    const id = (await db.query(`insert into wa_auto_rule (company_id, name, keywords, match, action, reply, active, sort) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`, [c, v.name, v.keywords, v.match, v.action, v.reply, v.active, v.sort])).rows[0].id;
    await audit(db, req, 'wa_auto_rule', id, 'insert', null, v); return { id }; }));
  app.put('/api/wa/rules/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); if (!isUuid(req.params.id)) throw new Bad('No such rule', 404); const v = ruleBody(req.body || {});
    const r = await db.query(`update wa_auto_rule set name = $3, keywords = $4, match = $5, action = $6, reply = $7, active = $8, sort = $9 where id = $1 and company_id = $2`, [req.params.id, c, v.name, v.keywords, v.match, v.action, v.reply, v.active, v.sort]);
    if (!r.rowCount) throw new Bad('No such rule', 404); await audit(db, req, 'wa_auto_rule', req.params.id, 'update', null, v); return { ok: true }; }));
  app.delete('/api/wa/rules/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); if (!isUuid(req.params.id)) throw new Bad('No such rule', 404);
    const r = await db.query(`delete from wa_auto_rule where id = $1 and company_id = $2`, [req.params.id, c]); if (!r.rowCount) throw new Bad('No such rule', 404);
    await audit(db, req, 'wa_auto_rule', req.params.id, 'delete', null, null); return { ok: true }; }));

  // ---------- quick replies ----------
  app.get('/api/wa/quick-replies', h(async (req) => (await db.query(`select id, shortcut, text from wa_quick_reply where company_id = $1 order by shortcut`, [companyOf(req)])).rows));
  app.post('/api/wa/quick-replies', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    const shortcut = str(b.shortcut, 30).replace(/^\//, '').toLowerCase(); if (!/^[a-z0-9_-]{1,30}$/.test(shortcut)) throw new Bad('Shortcut: one word, letters and digits (typed after /)');
    const text = str(b.text, 2000); if (!text) throw new Bad('Write the reply');
    const id = (await db.query(`insert into wa_quick_reply (company_id, shortcut, text) values ($1,$2,$3) on conflict (company_id, lower(shortcut)) do update set text = excluded.text returning id`, [c, shortcut, text])).rows[0].id;
    return { id }; }));
  app.delete('/api/wa/quick-replies/:id', h(async (req) => { mustEdit(req, 'sales'); if (!isUuid(req.params.id)) throw new Bad('Not found', 404);
    await db.query(`delete from wa_quick_reply where id = $1 and company_id = $2`, [req.params.id, companyOf(req)]); return { ok: true }; }));
}
