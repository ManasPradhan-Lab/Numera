// MKT-04 Channel providers. Email through the company's own mail server (Settings › Email Settings). SMS and WhatsApp
// through adapters for Indian gateways and Meta partners, set up by the company with its own account; "test" (the
// default) logs and sends nothing. Delivery and read reports, and STOP replies, come back to a per-provider link.
// The HTTP calls follow each provider's published API; check them against your account before the first live send.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { randomBytes } from 'node:crypto';
import { Bad, audit, companyOf, h, mustEdit, str } from '../routes/common.ts';
import { smtpSend } from '../routes/mail.ts';
import { sealP12 as seal, openP12 as unseal } from '../lib/invoicepdf.ts';
import { moduleOn } from '../lib/console.ts';
import { CHANNELS, type Channel, isStop, isUuid, normEmail, normPhone, setConsent, settingOf } from './common.ts';
import { mergeValues, render, smsParts } from './templates.ts';

type Kind = 'test' | 'smtp' | 'msg91' | 'gupshup' | 'kaleyra' | 'twilio' | 'meta' | 'interakt' | 'wati' | 'gupshup_wa';
/** What each provider needs: config fields (shown) and whether it has a secret (API key or token). */
export const KINDS: Record<Kind, { channel: Channel | 'any'; label: string; fields: [string, string][]; secret?: string; note?: string }> = {
  test: { channel: 'any', label: 'Test mode (nothing is sent)', fields: [], note: 'Every message is logged as sent. No cost. Use it to try campaigns.' },
  smtp: { channel: 'email', label: 'Our mail server (Email Settings)', fields: [], note: 'Uses the mail server set up in Settings › Email Settings.' },
  msg91: { channel: 'sms', label: 'MSG91 SMS', fields: [['sender', 'Sender ID (DLT header)'], ['route', 'Route (4 = transactional/service)']], secret: 'Auth key' },
  gupshup: { channel: 'sms', label: 'Gupshup Enterprise SMS', fields: [['userid', 'User ID'], ['mask', 'Sender ID (DLT header)']], secret: 'Password' },
  kaleyra: { channel: 'sms', label: 'Kaleyra SMS', fields: [['sid', 'Account SID'], ['sender', 'Sender ID (DLT header)']], secret: 'API key' },
  twilio: { channel: 'sms', label: 'Twilio SMS', fields: [['sid', 'Account SID'], ['from', 'From number or sender']], secret: 'Auth token' },
  meta: { channel: 'whatsapp', label: 'WhatsApp Cloud API (Meta)', fields: [['phone_number_id', 'Phone number ID'], ['waba_id', 'WhatsApp business account ID']], secret: 'Access token' },
  interakt: { channel: 'whatsapp', label: 'Interakt WhatsApp', fields: [], secret: 'API key' },
  wati: { channel: 'whatsapp', label: 'WATI WhatsApp', fields: [['endpoint', 'API endpoint (https://live-mt-server.wati.io/12345)']], secret: 'Access token' },
  gupshup_wa: { channel: 'whatsapp', label: 'Gupshup WhatsApp', fields: [['source', 'Our WhatsApp number (with 91)'], ['app_name', 'App name']], secret: 'API key' },
};

export type Provider = { id: string | null; company_id: string; channel: Channel; kind: Kind; name: string; config: any; secret: Buffer | null; rate_inr: number };
export type Out = { to: string; subject?: string | null; text: string; html?: string; params?: string[]; tpl?: any; unsubUrl?: string; dltEntity?: string | null };

// The HTTP call, swapped in tests so nothing leaves the machine.
export type Http = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ status: number; text: string }>;
let http: Http = async (url, init) => { const r = await fetch(url, { ...init, signal: AbortSignal.timeout(20000) }); return { status: r.status, text: await r.text() }; };
export const setMktHttpForTests = (f: Http) => { const old = http; http = f; return () => { http = old; }; };
/** The same HTTP call for other modules' adapters (WhatsApp), so one test switch covers every provider call. */
export const providerHttp: Http = (url, init) => http(url, init);

const form = (o: Record<string, any>) => new URLSearchParams(Object.entries(o).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, String(v)])).toString();
const json = (t: string) => { try { return JSON.parse(t); } catch { return {}; } };
const need = (v: any, what: string) => { if (!v) throw new Bad(`Provider set-up is missing: ${what}`); return v; };

/** Sends one message. Returns the provider's message id. Throws with the provider's answer when refused. */
export async function sendVia(db: pg.Pool | pg.PoolClient, p: Provider, m: Out): Promise<string> {
  const key = p.secret ? unseal(p.secret).toString('utf8') : '';
  const cfg = p.config || {}; const t = m.tpl || {};
  const ok = (r: { status: number; text: string }, pick: (j: any) => any) => { const j = json(r.text);
    if (r.status >= 300) throw new Error(`${KINDS[p.kind].label} refused (${r.status}): ${(j?.error?.message || j?.message || r.text || '').toString().slice(0, 200)}`);
    return String(pick(j) ?? '') || 'ok-' + randomBytes(6).toString('hex'); };
  switch (p.kind) {
    case 'test': return 'test-' + randomBytes(8).toString('hex');
    case 'smtp': {
      const cfgMail = (await db.query('select * from mail_setting where company_id = $1', [p.company_id])).rows[0];
      if (!cfgMail) throw new Bad('Set up the mail server first (Settings › Email Settings)', 409);
      return await smtpSend(cfgMail, { to: [m.to], subject: m.subject || '', text: m.text, html: m.html, noBcc: true,
        headers: m.unsubUrl ? { 'List-Unsubscribe': `<${m.unsubUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : undefined }) || 'smtp';
    }
    case 'msg91': return ok(await http('https://api.msg91.com/api/v2/sendsms', { method: 'POST', headers: { authkey: need(key, 'auth key'), 'content-type': 'application/json' },
      body: JSON.stringify({ sender: need(t.sms_header || cfg.sender, 'sender ID'), route: cfg.route || '4', country: '91', unicode: smsParts(m.text).encoding === 'Unicode' ? 1 : 0, DLT_TE_ID: need(t.dlt_template_id, 'DLT template ID on the template'), sms: [{ message: m.text, to: [m.to.replace(/^91/, '')] }] }) }), j => j.message);
    case 'gupshup': return ok(await http('https://enterprise.smsgupshup.com/GatewayAPI/rest?' + form({ method: 'SendMessage', send_to: m.to, msg: m.text, msg_type: smsParts(m.text).encoding === 'Unicode' ? 'Unicode_text' : 'TEXT', userid: need(cfg.userid, 'user ID'),
      auth_scheme: 'plain', password: need(key, 'password'), v: '1.1', format: 'json', mask: t.sms_header || cfg.mask, principalEntityId: need(m.dltEntity, 'DLT entity ID in Marketing Settings'), dltTemplateId: need(t.dlt_template_id, 'DLT template ID on the template') }), { method: 'GET', headers: {} }), j => j?.response?.id);
    case 'kaleyra': return ok(await http(`https://api.kaleyra.io/v1/${encodeURIComponent(need(cfg.sid, 'account SID'))}/messages`, { method: 'POST', headers: { 'api-key': need(key, 'API key'), 'content-type': 'application/x-www-form-urlencoded' },
      body: form({ to: '+' + m.to, sender: t.sms_header || cfg.sender, body: m.text, type: t.sms_type === 'promotional' ? 'MKT' : 'TXN', template_id: t.dlt_template_id }) }), j => j?.data?.[0]?.message_id || j?.id);
    case 'twilio': return ok(await http(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(need(cfg.sid, 'account SID'))}/Messages.json`, { method: 'POST',
      headers: { authorization: 'Basic ' + Buffer.from(`${cfg.sid}:${need(key, 'auth token')}`).toString('base64'), 'content-type': 'application/x-www-form-urlencoded' }, body: form({ To: '+' + m.to, From: need(cfg.from, 'from number'), Body: m.text }) }), j => j.sid);
    case 'meta': return ok(await http(`https://graph.facebook.com/v21.0/${encodeURIComponent(need(cfg.phone_number_id, 'phone number ID'))}/messages`, { method: 'POST', headers: { authorization: 'Bearer ' + need(key, 'access token'), 'content-type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: m.to, type: 'template', template: { name: need(t.wa_name, 'template name'), language: { code: t.language || 'en' }, components: m.params?.length ? [{ type: 'body', parameters: m.params.map(text => ({ type: 'text', text })) }] : [] } }) }), j => j?.messages?.[0]?.id);
    case 'interakt': return ok(await http('https://api.interakt.ai/v1/public/message/', { method: 'POST', headers: { authorization: 'Basic ' + need(key, 'API key'), 'content-type': 'application/json' },
      body: JSON.stringify({ countryCode: '+' + m.to.slice(0, m.to.length - 10), phoneNumber: m.to.slice(-10), type: 'Template', template: { name: need(t.wa_name, 'template name'), languageCode: t.language || 'en', bodyValues: m.params ?? [] } }) }), j => j.id);
    case 'wati': { const ep = need(cfg.endpoint, 'API endpoint'); if (!/^https:\/\/[a-z0-9.-]+\.wati\.io(\/[\w-]+)*\/?$/i.test(ep)) throw new Bad('The WATI endpoint must be your https://...wati.io address');
      return ok(await http(`${ep.replace(/\/$/, '')}/api/v1/sendTemplateMessage?whatsappNumber=${m.to}`, { method: 'POST', headers: { authorization: 'Bearer ' + need(key, 'access token'), 'content-type': 'application/json' },
        body: JSON.stringify({ template_name: need(t.wa_name, 'template name'), broadcast_name: 'numera', parameters: (m.params ?? []).map((value, i) => ({ name: String(i + 1), value })) }) }), j => j?.id || j?.messageId); }
    case 'gupshup_wa': return ok(await http('https://api.gupshup.io/wa/api/v1/template/msg', { method: 'POST', headers: { apikey: need(key, 'API key'), 'content-type': 'application/x-www-form-urlencoded' },
      body: form({ channel: 'whatsapp', source: need(cfg.source, 'our WhatsApp number'), destination: m.to, 'src.name': cfg.app_name, template: JSON.stringify({ id: need(t.wa_name, 'template name'), params: m.params ?? [] }) }) }), j => j.messageId);
  }
}

/** The provider to use: the one asked for, else the channel's default, else test mode. */
export async function providerFor(db: pg.Pool | pg.PoolClient, c: string, ch: Channel, id?: string | null): Promise<Provider> {
  const r = (await db.query(`select id, company_id, channel, kind, name, config, secret, rate_inr::float from mkt_provider where company_id = $1 and channel = $2 and active and (case when $3::uuid is null then is_default else id = $3 end) limit 1`, [c, ch, isUuid(id) ? id : null])).rows[0];
  if (id && !r) throw new Bad('That sending service is not there or is switched off', 404);
  return r ?? { id: null, company_id: c, channel: ch, kind: 'test', name: 'Test mode', config: {}, secret: null, rate_inr: 0 };
}

/** Sends a logged message row and records the answer. */
export async function deliverRow(db: pg.Pool | pg.PoolClient, p: Provider, rowId: string, out: Out) {
  try {
    const ref = await sendVia(db, p, out);
    await db.query(`update mkt_message set status = 'sent', provider_id = $2, provider_ref = $3, sent_at = now(), cost_inr = $4, error = null where id = $1`, [rowId, p.id, ref, p.kind === 'test' || p.kind === 'smtp' ? 0 : p.rate_inr * (p.channel === 'sms' ? smsParts(out.text).parts : 1)]);
    return { ok: true, ref };
  } catch (e: any) {
    await db.query(`update mkt_message set status = 'failed', provider_id = $2, error = $3 where id = $1`, [rowId, p.id, String(e?.message || e).slice(0, 400)]);
    return { ok: false, error: String(e?.message || e) };
  }
}

const STATUS: Record<string, 'delivered' | 'read' | 'failed' | 'sent' | 'bounced'> = { sent: 'sent', delivered: 'delivered', read: 'read', failed: 'failed', undelivered: 'failed', undeliverable: 'failed', rejected: 'failed', bounced: 'bounced', dlr_failed: 'failed', success: 'delivered', delivrd: 'delivered', seen: 'read' };
/** Reads a provider's delivery report into {ref, status} items and inbound replies into {from, text}. */
export function parseHook(kind: Kind, b: any) {
  const st: { ref: string; status: string }[] = [], replies: { from: string; text: string }[] = [];
  const add = (ref: any, s: any) => { const k = STATUS[String(s ?? '').toLowerCase()]; if (ref && k) st.push({ ref: String(ref), status: k }); };
  if (kind === 'meta' && Array.isArray(b?.entry)) for (const e of b.entry) for (const ch of e?.changes ?? []) {
    for (const s of ch?.value?.statuses ?? []) add(s.id, s.status);
    for (const m of ch?.value?.messages ?? []) if (m?.from) replies.push({ from: String(m.from), text: String(m?.text?.body ?? m?.button?.text ?? m?.interactive?.button_reply?.title ?? '') });
  } else if (kind === 'twilio') { add(b?.MessageSid, b?.MessageStatus); if (b?.Body && b?.From && !b?.MessageStatus) replies.push({ from: String(b.From).replace(/^\+/, ''), text: String(b.Body) }); }
  else for (const x of Array.isArray(b) ? b : Array.isArray(b?.data) ? b.data : [b]) {
    add(x?.messageId ?? x?.message_id ?? x?.id ?? x?.requestId ?? x?.externalId, x?.status ?? x?.eventType ?? x?.event);
    const from = x?.from ?? x?.waId ?? x?.mobile ?? x?.customer?.phone_number, text = x?.text ?? x?.message?.text ?? x?.body;
    if (from && typeof text === 'string' && !x?.status) replies.push({ from: String(from).replace(/^\+/, ''), text });
  }
  return { statuses: st, replies };
}

export function registerMktProviders(app: FastifyInstance, db: pg.Pool) {
  const provOf = async (c: string, id: string) => { if (!isUuid(id)) throw new Bad('No sending service like that', 404);
    const p = (await db.query(`select * from mkt_provider where id = $1 and company_id = $2`, [id, c])).rows[0]; if (!p) throw new Bad('No sending service like that', 404); return p; };
  const view = (p: any, base: string) => { const { secret, hook_token, ...rest } = p; return { ...rest, rate_inr: Number(p.rate_inr), has_secret: !!secret, label: KINDS[p.kind as Kind].label, hook_url: `${base}/api/mkt-pub/hook/${hook_token}` }; };
  const base = (req: any) => `${req.protocol}://${req.headers.host}`;
  const body = (b: any, kind: Kind) => {
    const name = str(b.name, 80); if (!name) throw new Bad('Give it a name');
    const config: Record<string, string> = {}; for (const [k] of KINDS[kind].fields) { const v = str(b.config?.[k], 300); if (v) config[k] = v; }
    if (kind === 'wati' && config.endpoint && !/^https:\/\/[a-z0-9.-]+\.wati\.io(\/[\w-]+)*\/?$/i.test(config.endpoint)) throw new Bad('The WATI endpoint must be your https://...wati.io address');
    const rate = Number(b.rate_inr ?? 0); if (!Number.isFinite(rate) || rate < 0 || rate > 100) throw new Bad('Cost per message is ₹0 to ₹100');
    return { name, config, rate };
  };

  app.get('/api/mkt/providers', h(async (req) => { const c = companyOf(req);
    const rows = (await db.query(`select * from mkt_provider where company_id = $1 order by channel, name`, [c])).rows.map(p => view(p, base(req)));
    const mail = (await db.query(`select from_email, host from mail_setting where company_id = $1`, [c])).rows[0] ?? null;
    return { kinds: KINDS, rows, mail, defaults: Object.fromEntries(CHANNELS.map(ch => [ch, rows.find(r => r.channel === ch && r.is_default && r.active)?.name ?? 'Test mode'])) }; }));
  app.post('/api/mkt/providers', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const b: any = req.body || {};
    const kind = b.kind as Kind; if (!KINDS[kind]) throw new Bad('Choose the service');
    const ch = (KINDS[kind].channel === 'any' ? b.channel : KINDS[kind].channel) as Channel; if (!CHANNELS.includes(ch)) throw new Bad('Choose email, SMS or WhatsApp');
    const v = body(b, kind); const secret = KINDS[kind].secret && str(b.secret, 2000) ? seal(Buffer.from(str(b.secret, 2000))) : null;
    const first = !(await db.query(`select 1 from mkt_provider where company_id = $1 and channel = $2 and is_default`, [c, ch])).rows[0];
    const id = (await db.query(`insert into mkt_provider (company_id, channel, kind, name, config, secret, rate_inr, is_default) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`, [c, ch, kind, v.name, v.config, secret, v.rate, first && b.is_default !== false]))
      .rows[0].id;
    await audit(db, req, 'mkt_provider', id, 'insert', null, { kind, channel: ch, name: v.name }); return { id }; }));
  app.put('/api/mkt/providers/:id', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const p = await provOf(c, req.params.id); const b: any = req.body || {}; const v = body(b, p.kind);
    const secret = KINDS[p.kind as Kind].secret && str(b.secret, 2000) ? seal(Buffer.from(str(b.secret, 2000))) : p.secret;
    await db.query(`update mkt_provider set name = $2, config = $3, secret = $4, rate_inr = $5, active = $6 where id = $1`, [p.id, v.name, v.config, secret, v.rate, b.active !== false]);
    if (b.is_default) { await db.query(`update mkt_provider set is_default = false where company_id = $1 and channel = $2 and id <> $3`, [c, p.channel, p.id]); await db.query(`update mkt_provider set is_default = true where id = $1`, [p.id]); }
    await audit(db, req, 'mkt_provider', p.id, 'update', { name: p.name, active: p.active }, { name: v.name, active: b.active !== false, secret_changed: secret !== p.secret }); return { ok: true }; }));
  app.delete('/api/mkt/providers/:id', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const p = await provOf(c, req.params.id);
    await db.query(`delete from mkt_provider where id = $1`, [p.id]); await audit(db, req, 'mkt_provider', p.id, 'delete', { name: p.name }, null); return { ok: true }; }));
  /** Checks the set-up is complete without sending (a real send costs money). */
  app.post('/api/mkt/providers/:id/check', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const p = await provOf(c, req.params.id); const k = KINDS[p.kind as Kind];
    const missing = [...k.fields.filter(([f]) => !p.config?.[f]).map(([, l]) => l), ...(k.secret && !p.secret ? [k.secret] : []), ...(p.kind === 'smtp' && !(await db.query(`select 1 from mail_setting where company_id = $1`, [c])).rows[0] ? ['mail server in Email Settings'] : [])];
    const s = await settingOf(db, c); if (p.channel === 'sms' && p.kind !== 'test' && !s.dlt_entity_id) missing.push('DLT entity ID in Marketing Settings');
    const msg = missing.length ? 'Missing: ' + missing.join(', ') : 'Set-up looks complete. Send a test message to your own number or email to be sure.';
    await db.query(`update mkt_provider set last_test_at = now(), last_test_ok = $2, last_test_msg = $3 where id = $1`, [p.id, !missing.length, msg]); return { ok: !missing.length, message: msg }; }));

  /** Test send of a template to one address (yours). Consent rules do not apply; at most 30 an hour. */
  app.post('/api/mkt/test-send', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    if (!isUuid(b.template_id)) throw new Bad('Choose a template');
    const t = (await db.query(`select * from mkt_template where id = $1 and company_id = $2`, [b.template_id, c])).rows[0]; if (!t) throw new Bad('No template like that', 404);
    const to = t.channel === 'email' ? normEmail(b.to) : normPhone(b.to); if (!to) throw new Bad(t.channel === 'email' ? 'Give your email address' : 'Give your mobile number');
    const n = (await db.query(`select count(*)::int n from mkt_message where company_id = $1 and is_test and created_at > now() - interval '1 hour'`, [c])).rows[0].n; if (n >= 30) throw new Bad('30 test messages an hour at most. Try again later.', 429);
    const p = await providerFor(db, c, t.channel, b.provider_id); const s = await settingOf(db, c);
    const company = (await db.query(`select name from company where id = $1`, [c])).rows[0]?.name ?? '';
    const me = (await db.query(`select name, email from app_user where id = $1`, [req.user?.id])).rows[0] ?? {};
    const v = mergeValues({ name: me.name || 'Test', email: t.channel === 'email' ? to : me.email, phone: t.channel === 'email' ? null : to }, company, s.sender_name, t.channel === 'email' ? `${base(req)}/#/unsubscribe/test` : '');
    const r: any = render(t, v, { address: s.postal_address });
    const row = (await db.query(`insert into mkt_message (company_id, channel, provider_id, template_id, to_addr, subject, body, is_test, created_by) values ($1,$2,$3,$4,$5,$6,$7,true,$8) returning id`, [c, t.channel, p.id, t.id, to, r.subject ? '[TEST] ' + r.subject : null, r.text, req.user?.id ?? null])).rows[0];
    const res = await deliverRow(db, p, row.id, { to, subject: r.subject ? '[TEST] ' + r.subject : null, text: r.text, html: r.html, params: r.params, tpl: t, dltEntity: s.dlt_entity_id });
    return { ...res, provider: p.name, test_mode: p.kind === 'test', id: row.id }; }));
  app.get('/api/mkt/messages', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    return (await db.query(`select m.id, m.channel, m.to_addr, m.subject, left(m.body, 160) body, m.status, m.error, m.is_test, m.skip_reason, coalesce(p.name, 'Test mode') provider, to_char(m.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, k.name contact
      from mkt_message m left join mkt_provider p on p.id = m.provider_id left join mkt_contact k on k.id = m.contact_id where m.company_id = $1 and ($2::bool is null or m.is_test = $2) order by m.created_at desc limit 500`, [c, q.test === '1' ? true : q.test === '0' ? false : null])).rows; }));

  // ---------- public: delivery reports and replies ----------
  const hookProv = async (token: string) => { const p = /^[0-9a-f]{32}$/.test(token) ? (await db.query(`select * from mkt_provider where hook_token = $1`, [token])).rows[0] : null;
    if (!p) throw new Bad('Not found', 404); if (!(await moduleOn(db, p.company_id, 'marketing'))) throw new Bad('Marketing is not switched on', 403); return p; };
  app.get('/api/mkt-pub/hook/:token', h(async (req, reply) => { const p = await hookProv(req.params.token); const q: any = req.query || {};
    if (q['hub.mode'] === 'subscribe' && q['hub.verify_token'] === req.params.token) return reply.type('text/plain').send(String(q['hub.challenge'] ?? ''));   // Meta's check
    return { ok: true, provider: p.name }; }));
  app.post('/api/mkt-pub/hook/:token', h(async (req) => { const p = await hookProv(req.params.token);
    // a WhatsApp number set up here also feeds the WhatsApp inbox when that module is on (inbox first: it answers START/STOP)
    const wa = p.channel === 'whatsapp' ? await (app as any).waInbound?.(p, req.body) : null;
    return { ok: true, ...(await applyMktHook(db, p, req.body)), ...(wa ? { whatsapp: wa } : {}) }; }));
}

/** Delivery reports and STOP replies for campaign messages (mkt_message). Also called by the WhatsApp module's own webhook. */
export async function applyMktHook(db: pg.Pool, p: any, b: any) {
  const { statuses, replies } = parseHook(p.kind, b);
    let updated = 0, stopped = 0;
    for (const s of statuses.slice(0, 1000)) {
      const col = s.status === 'delivered' ? ', delivered_at = coalesce(delivered_at, now())' : s.status === 'read' ? ', delivered_at = coalesce(delivered_at, now()), read_at = coalesce(read_at, now())' : '';
      // never step back (read stays read when a late "delivered" arrives)
      const r = await db.query(`update mkt_message set status = $3 ${col} where provider_id = $1 and provider_ref = $2 and not (status = 'read' and $3 in ('sent','delivered')) and not (status = 'delivered' and $3 = 'sent')`, [p.id, s.ref, s.status]);
      updated += r.rowCount ?? 0;
      if (s.status === 'bounced' && r.rowCount) {   // a hard bounce: stop mailing that address
        const m = (await db.query(`select m.contact_id, m.to_addr from mkt_message m where m.provider_id = $1 and m.provider_ref = $2 and m.channel = 'email'`, [p.id, s.ref])).rows[0];
        if (m) { if (m.contact_id) await db.query(`update mkt_contact set email_status = 'bounced', updated_at = now() where id = $1`, [m.contact_id]);
          await db.query(`insert into mkt_suppression (company_id, kind, value, channel, reason) values ($1,'email',$2,'email','bounced') on conflict do nothing`, [p.company_id, m.to_addr]); }
      }
    }
    const set = await settingOf(db, p.company_id);
    for (const r of replies.slice(0, 200)) {
      const phone = normPhone('+' + r.from.replace(/^\+/, '')); if (!phone || !isStop(r.text, set.stop_words)) continue;
      const k = (await db.query(`select id, email, phone, consent_email, consent_sms, consent_whatsapp, email_status, phone_status from mkt_contact where company_id = $1 and phone = $2`, [p.company_id, phone])).rows[0];
      if (k) { if (await setConsent(db, p.company_id, k, p.channel, 'no', 'stop reply', r.text.slice(0, 100), null)) stopped++; }
      else { await db.query(`insert into mkt_suppression (company_id, kind, value, channel, reason) values ($1,'phone',$2,$3,'stop_reply') on conflict do nothing`, [p.company_id, phone, p.channel]); stopped++; }
    }
  return { updated, stopped };
}
