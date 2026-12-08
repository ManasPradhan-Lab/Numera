// WhatsApp adapters: Meta Cloud API direct, and partners (Gupshup, Interakt, WATI). Marketing's provider rows and sealed
// keys are reused; this file adds what a two-way service needs beyond Marketing's template sends: free text inside the
// 24-hour window, documents, reply buttons, template submission and status, and number health. "test" sends nothing.
// The HTTP calls follow each provider's published API; check them against your account before the first live send.
import { randomBytes } from 'node:crypto';
import { Bad } from '../routes/common.ts';
import { openP12 as unseal } from '../lib/invoicepdf.ts';
import { providerHttp as http, type Provider } from '../mkt/providers.ts';
import { placeholders } from '../mkt/templates.ts';

export type WaOut = { to: string; kind: 'text' | 'template' | 'document' | 'interactive'; text: string; tpl?: any; params?: string[];
  doc?: { url: string; filename: string } | null; buttons?: { id: string; title: string }[] };
const GRAPH = 'https://graph.facebook.com/v21.0';
const json = (t: string) => { try { return JSON.parse(t); } catch { return {}; } };
const need = (v: any, what: string) => { if (!v) throw new Bad(`WhatsApp set-up is missing: ${what}`); return v; };
const keyOf = (p: Provider) => p.secret ? unseal(p.secret).toString('utf8') : '';
const form = (o: Record<string, any>) => new URLSearchParams(Object.entries(o).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, String(v)])).toString();
const answer = (label: string, r: { status: number; text: string }, pick: (j: any) => any) => { const j = json(r.text);
  if (r.status >= 300) throw new Error(`${label} refused (${r.status}): ${(j?.error?.message || j?.message || r.text || '').toString().slice(0, 200)}`);
  return String(pick(j) ?? '') || 'ok-' + randomBytes(6).toString('hex'); };
/** Text of a reply button: WhatsApp allows 20 characters and 3 buttons. */
const btns = (b?: { id: string; title: string }[]) => (b ?? []).slice(0, 3).map(x => ({ id: x.id.slice(0, 200), title: x.title.slice(0, 20) }));

/** Sends one WhatsApp message. Returns the provider's message id. */
export async function waVia(p: Provider, m: WaOut): Promise<string> {
  if (p.kind === 'test') return 'test-' + randomBytes(8).toString('hex');
  const key = keyOf(p), cfg = p.config || {}, t = m.tpl || {};
  if (p.kind === 'meta') {
    const base: any = { messaging_product: 'whatsapp', recipient_type: 'individual', to: m.to };
    let body: any;
    if (m.kind === 'template') {
      const comps: any[] = [];
      if (t.wa_header_type === 'document' && m.doc) comps.push({ type: 'header', parameters: [{ type: 'document', document: { link: m.doc.url, filename: m.doc.filename } }] });
      if (t.wa_header_type === 'image' && m.doc) comps.push({ type: 'header', parameters: [{ type: 'image', image: { link: m.doc.url } }] });
      if (m.params?.length) comps.push({ type: 'body', parameters: m.params.map(text => ({ type: 'text', text: text || '-' })) });
      body = { ...base, type: 'template', template: { name: need(t.wa_name, 'template name'), language: { code: t.language || 'en' }, components: comps } };
    } else if (m.kind === 'document' && m.doc) body = { ...base, type: 'document', document: { link: m.doc.url, filename: m.doc.filename, caption: m.text.slice(0, 1024) } };
    else if (m.kind === 'interactive' && m.buttons?.length) body = { ...base, type: 'interactive', interactive: { type: 'button', body: { text: m.text.slice(0, 1024) }, action: { buttons: btns(m.buttons).map(b => ({ type: 'reply', reply: b })) } } };
    else body = { ...base, type: 'text', text: { body: m.text.slice(0, 4096), preview_url: true } };
    return answer('WhatsApp Cloud API', await http(`${GRAPH}/${encodeURIComponent(need(cfg.phone_number_id, 'phone number ID'))}/messages`, { method: 'POST',
      headers: { authorization: 'Bearer ' + need(key, 'access token'), 'content-type': 'application/json' }, body: JSON.stringify(body) }), j => j?.messages?.[0]?.id);
  }
  if (p.kind === 'gupshup_wa') {
    const common = { channel: 'whatsapp', source: need(cfg.source, 'our WhatsApp number'), destination: m.to, 'src.name': cfg.app_name };
    const head = { apikey: need(key, 'API key'), 'content-type': 'application/x-www-form-urlencoded' };
    if (m.kind === 'template') return answer('Gupshup WhatsApp', await http('https://api.gupshup.io/wa/api/v1/template/msg', { method: 'POST', headers: head,
      body: form({ ...common, template: JSON.stringify({ id: need(t.wa_name, 'template name'), params: m.params ?? [] }), message: m.doc ? JSON.stringify({ type: 'document', document: { link: m.doc.url, filename: m.doc.filename } }) : undefined }) }), j => j.messageId);
    const message = m.kind === 'document' && m.doc ? { type: 'file', url: m.doc.url, filename: m.doc.filename, caption: m.text }
      : m.kind === 'interactive' && m.buttons?.length ? { type: 'quick_reply', msgid: m.buttons[0].id, content: { type: 'text', text: m.text }, options: btns(m.buttons).map(b => ({ type: 'text', title: b.title, postbackText: b.id })) }
      : { type: 'text', text: m.text };
    return answer('Gupshup WhatsApp', await http('https://api.gupshup.io/wa/api/v1/msg', { method: 'POST', headers: head, body: form({ ...common, message: JSON.stringify(message) }) }), j => j.messageId);
  }
  if (p.kind === 'interakt') {
    const who = { countryCode: '+' + m.to.slice(0, m.to.length - 10), phoneNumber: m.to.slice(-10) };
    const body = m.kind === 'template'
      ? { ...who, type: 'Template', template: { name: need(t.wa_name, 'template name'), languageCode: t.language || 'en', bodyValues: m.params ?? [], ...(m.doc ? { headerValues: [m.doc.url], fileName: m.doc.filename } : {}) } }
      : m.kind === 'document' && m.doc ? { ...who, type: 'Document', data: { message: m.text, mediaUrl: m.doc.url, fileName: m.doc.filename } }
      : { ...who, type: 'Text', data: { message: m.kind === 'interactive' ? `${m.text}\n\n${btns(m.buttons).map(b => '• ' + b.title).join('\n')}` : m.text } };
    return answer('Interakt', await http('https://api.interakt.ai/v1/public/message/', { method: 'POST', headers: { authorization: 'Basic ' + need(key, 'API key'), 'content-type': 'application/json' }, body: JSON.stringify(body) }), j => j.id);
  }
  if (p.kind === 'wati') {
    const ep = need(cfg.endpoint, 'API endpoint'); if (!/^https:\/\/[a-z0-9.-]+\.wati\.io(\/[\w-]+)*\/?$/i.test(ep)) throw new Bad('The WATI endpoint must be your https://...wati.io address');
    const head = { authorization: 'Bearer ' + need(key, 'access token'), 'content-type': 'application/json' }; const root = ep.replace(/\/$/, '');
    if (m.kind === 'template') return answer('WATI', await http(`${root}/api/v1/sendTemplateMessage?whatsappNumber=${m.to}`, { method: 'POST', headers: head,
      body: JSON.stringify({ template_name: need(t.wa_name, 'template name'), broadcast_name: 'numera', parameters: (m.params ?? []).map((value, i) => ({ name: String(i + 1), value })) }) }), j => j?.id || j?.messageId);
    if (m.kind === 'interactive' && m.buttons?.length) return answer('WATI', await http(`${root}/api/v1/sendInteractiveButtonsMessage?whatsappNumber=${m.to}`, { method: 'POST', headers: head,
      body: JSON.stringify({ body: m.text, buttons: btns(m.buttons).map(b => ({ text: b.title })) }) }), j => j?.id || j?.message?.id);
    const text = m.kind === 'document' && m.doc ? `${m.text}\n${m.doc.url}` : m.text;   // WATI files need an upload; send the link
    return answer('WATI', await http(`${root}/api/v1/sendSessionMessage/${m.to}?messageText=${encodeURIComponent(text)}`, { method: 'POST', headers: head }), j => j?.message?.id || j?.id);
  }
  throw new Bad('This sending service is not a WhatsApp service');
}

/** Template text as Meta wants it: {{name}} placeholders become {{1}}, {{2}} ... with sample values. */
export function metaBody(body: string, samples: Record<string, string> = {}) {
  const names = placeholders(body); let n = 0;
  const text = body.replace(/\{\{\s*(\w+)\s*\}\}/g, () => `{{${++n}}}`);
  return { text, examples: names.map(k => samples[k] || k.replace(/_/g, ' ')) };
}
/** Submits a template for Meta's approval. Partners: submit in the partner's console, then set the status here. */
export async function submitTemplate(p: Provider, t: any): Promise<{ status: string; meta_id: string | null; note: string }> {
  if (p.kind === 'test') return { status: 'submitted', meta_id: 'test-' + randomBytes(6).toString('hex'), note: 'Test mode: marked as sent for approval. Press Check Status to see it approved.' };
  if (p.kind !== 'meta') return { status: t.wa_status, meta_id: t.wa_meta_id ?? null, note: 'Submit this template in your partner\'s console (Gupshup, Interakt or WATI), then set the status here when they approve it.' };
  const cfg = p.config || {}; const b = metaBody(t.body); const comps: any[] = [];
  if (t.wa_header_type === 'text' && t.wa_header_text) comps.push({ type: 'HEADER', format: 'TEXT', text: t.wa_header_text });
  if (t.wa_header_type === 'document' || t.wa_header_type === 'image') comps.push({ type: 'HEADER', format: t.wa_header_type.toUpperCase() });
  comps.push({ type: 'BODY', text: b.text, ...(b.examples.length ? { example: { body_text: [b.examples] } } : {}) });
  if (t.wa_footer) comps.push({ type: 'FOOTER', text: t.wa_footer });
  const buttons = (t.buttons || []).map((x: any) => x.url ? { type: 'URL', text: String(x.text).slice(0, 25), url: x.url } : { type: 'QUICK_REPLY', text: String(x.text).slice(0, 25) });
  if (buttons.length) comps.push({ type: 'BUTTONS', buttons });
  const j = json(answer('WhatsApp Cloud API', await http(`${GRAPH}/${encodeURIComponent(need(cfg.waba_id, 'WhatsApp business account ID'))}/message_templates`, { method: 'POST',
    headers: { authorization: 'Bearer ' + need(keyOf(p), 'access token'), 'content-type': 'application/json' },
    body: JSON.stringify({ name: t.wa_name, language: t.language || 'en', category: String(t.wa_category).toUpperCase(), components: comps }) }), j => JSON.stringify(j)));
  return { status: metaStatus(j.status) ?? 'submitted', meta_id: j.id ?? null, note: 'Sent to Meta for approval. Most templates are decided within minutes; some take up to 24 hours.' };
}
const metaStatus = (s: any) => ({ APPROVED: 'approved', REJECTED: 'rejected', PENDING: 'submitted', IN_APPEAL: 'submitted', PAUSED: 'paused', DISABLED: 'rejected', PENDING_DELETION: 'paused' } as Record<string, string>)[String(s ?? '').toUpperCase()] ?? null;
/** Asks Meta for a template's status. */
export async function templateStatus(p: Provider, t: any): Promise<{ status: string; reason: string | null } | null> {
  if (p.kind === 'test') return t.wa_status === 'submitted' ? { status: 'approved', reason: null } : { status: t.wa_status, reason: t.wa_reject_reason ?? null };
  if (p.kind !== 'meta') return null;
  const cfg = p.config || {};
  const r = await http(`${GRAPH}/${encodeURIComponent(need(cfg.waba_id, 'WhatsApp business account ID'))}/message_templates?name=${encodeURIComponent(t.wa_name)}&fields=name,status,language,rejected_reason`, { method: 'GET', headers: { authorization: 'Bearer ' + need(keyOf(p), 'access token') } });
  const j = json(answer('WhatsApp Cloud API', r, j => JSON.stringify(j)));
  const row = (j.data || []).find((x: any) => x.name === t.wa_name && (!x.language || x.language === (t.language || 'en'))) ?? (j.data || [])[0];
  if (!row) return { status: 'draft', reason: 'Meta has no template with this name. Submit it again.' };
  return { status: metaStatus(row.status) ?? t.wa_status, reason: row.rejected_reason && row.rejected_reason !== 'NONE' ? row.rejected_reason : null };
}
/** Number health from Meta: display number, verified name, quality, messaging limit tier, name status. */
export async function numberHealth(p: Provider): Promise<{ display_phone: string | null; verified_name: string | null; quality: string; tier: string | null; name_status: string | null } | null> {
  if (p.kind === 'test') return { display_phone: '+91 90000 00000', verified_name: 'Test number', quality: 'green', tier: 'TIER_1K', name_status: 'APPROVED' };
  if (p.kind !== 'meta') return null;
  const cfg = p.config || {};
  const j = json(answer('WhatsApp Cloud API', await http(`${GRAPH}/${encodeURIComponent(need(cfg.phone_number_id, 'phone number ID'))}?fields=display_phone_number,verified_name,quality_rating,messaging_limit_tier,name_status`, { method: 'GET', headers: { authorization: 'Bearer ' + need(keyOf(p), 'access token') } }), j => JSON.stringify(j)));
  const q = String(j.quality_rating ?? '').toLowerCase();
  return { display_phone: j.display_phone_number ?? null, verified_name: j.verified_name ?? null, quality: ['green', 'yellow', 'red'].includes(q) ? q : 'unknown', tier: j.messaging_limit_tier ?? null, name_status: j.name_status ?? null };
}

/** Inbound messages and statuses from a provider's webhook, in one shape. */
export type Inbound = { from: string; name: string | null; ref: string | null; kind: 'text' | 'image' | 'document' | 'audio' | 'video' | 'location' | 'button' | 'interactive' | 'order'; text: string; media: any; payload: string | null };
export function parseInbound(kind: string, b: any): { messages: Inbound[]; statuses: { ref: string; status: string; error: string | null }[]; templates: { name: string; status: string; reason: string | null }[] } {
  const messages: Inbound[] = [], statuses: { ref: string; status: string; error: string | null }[] = [], templates: { name: string; status: string; reason: string | null }[] = [];
  const st = (s: any) => ({ sent: 'sent', delivered: 'delivered', read: 'read', failed: 'failed', enqueued: 'sent', seen: 'read', undelivered: 'failed' } as Record<string, string>)[String(s ?? '').toLowerCase()];
  if (Array.isArray(b?.entry)) {   // Meta (and partners that pass Meta's payload through, e.g. Gupshup v3)
    for (const e of b.entry) for (const ch of e?.changes ?? []) {
      const v = ch?.value ?? {};
      if (ch?.field === 'message_template_status_update' && v?.message_template_name) { const s = metaStatus(v.event); if (s) templates.push({ name: v.message_template_name, status: s, reason: v.reason && v.reason !== 'NONE' ? v.reason : null }); continue; }
      const names = new Map((v.contacts ?? []).map((k: any) => [String(k.wa_id), k?.profile?.name ?? null]));
      for (const s of v.statuses ?? []) { const k = st(s.status); if (k && s.id) statuses.push({ ref: String(s.id), status: k, error: s.errors?.[0]?.title ?? s.errors?.[0]?.message ?? null }); }
      for (const m of v.messages ?? []) {
        if (!m?.from) continue; const t = m.type;
        const base = { from: String(m.from), name: (names.get(String(m.from)) as string) ?? null, ref: m.id ? String(m.id) : null, media: null as any, payload: null as string | null };
        if (t === 'text') messages.push({ ...base, kind: 'text', text: String(m.text?.body ?? '') });
        else if (t === 'button') messages.push({ ...base, kind: 'button', text: String(m.button?.text ?? ''), payload: m.button?.payload ?? null });
        else if (t === 'interactive') { const r = m.interactive?.button_reply ?? m.interactive?.list_reply ?? {}; messages.push({ ...base, kind: 'interactive', text: String(r.title ?? ''), payload: r.id ?? null }); }
        else if (t === 'location') messages.push({ ...base, kind: 'location', text: [m.location?.name, m.location?.address].filter(Boolean).join(', ') || 'Location', media: { lat: m.location?.latitude, lng: m.location?.longitude } });
        else if (t === 'order') messages.push({ ...base, kind: 'order', text: String(m.order?.text ?? 'Order from catalogue'), media: { items: (m.order?.product_items ?? []).map((x: any) => ({ code: String(x.product_retailer_id ?? ''), qty: Number(x.quantity ?? 0), rate: Number(x.item_price ?? 0) })) } });
        else if (['image', 'document', 'audio', 'video', 'sticker'].includes(t)) { const x = m[t] ?? {}; messages.push({ ...base, kind: t === 'sticker' ? 'image' : t, text: String(x.caption ?? x.filename ?? ''), media: { id: x.id ?? null, mime: x.mime_type ?? null, filename: x.filename ?? null } }); }
        else messages.push({ ...base, kind: 'text', text: `[${t} message]` });
      }
    }
    return { messages, statuses, templates };
  }
  // Partners' own shapes (Gupshup v2, Interakt, WATI): one event or a list
  const list = Array.isArray(b) ? b : Array.isArray(b?.data) ? b.data : [b];
  for (const x0 of list) {
    const x = x0?.type === 'message-event' || x0?.type === 'message' ? { ...x0, ...(x0.payload ?? {}) } : x0;   // Gupshup v2 wraps in payload
    const status = st(x?.eventType ?? x?.status ?? (x0?.type === 'message-event' ? x0?.payload?.type : undefined));
    const ref = x?.gsId ?? x?.messageId ?? x?.message_id ?? x?.id ?? x?.whatsappMessageId;
    if (status && ref && !(x?.text ?? x?.payload?.text)) { statuses.push({ ref: String(ref), status, error: x?.reason ?? x?.payload?.reason ?? null }); continue; }
    const from = x?.sender?.phone ?? x?.source ?? x?.waId ?? x?.from ?? x?.customer?.phone_number ?? x?.mobile;
    const text = x?.payload?.text ?? x?.text ?? x?.message?.text ?? x?.body;
    if (from && typeof text === 'string') messages.push({ from: String(from).replace(/^\+/, ''), name: x?.sender?.name ?? x?.senderName ?? x?.customer?.traits?.name ?? null, ref: ref ? String(ref) : null, kind: 'text', text, media: null, payload: x?.payload?.postbackText ?? null });
  }
  return { messages, statuses, templates };
}
