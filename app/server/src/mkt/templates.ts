// MKT-03 Templates: email (blocks: heading, text, button, image, divider) with merge fields, SMS with TRAI DLT template
// ID, header and part count, WhatsApp templates as approved by Meta (name, language, category, buttons, approval state).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str } from '../routes/common.ts';
import { CHANNELS, type Channel, isUuid, settingOf, showPhone } from './common.ts';

export const MERGE: Record<string, string> = { name: 'Full name', first_name: 'First name', firm: 'Firm', city: 'City', email: 'Email', phone: 'Mobile', company: 'Our company name', sender: 'Sender name', unsubscribe_url: 'Unsubscribe link (email)', contact_key: 'Contact key (for personal survey links)' };
const BLOCKS = ['heading', 'text', 'button', 'image', 'divider'];
const esc = (s: string) => s.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));
const okUrl = (u: string) => /^https:\/\/[^\s<>"']+$/i.test(u) || /^\{\{\w+\}\}$/.test(u);

/** {{field}} replaced; unknown fields stay as typed so they show in preview. */
export const fillMerge = (t: string, v: Record<string, string>) => String(t ?? '').replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => k in v ? v[k] : m);
export const placeholders = (t: string) => [...String(t ?? '').matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map(m => m[1]);

/** Merge values for one contact. */
export function mergeValues(k: { name?: string | null; firm?: string | null; city?: string | null; email?: string | null; phone?: string | null; unsub_token?: string | null }, company: string, sender: string | null, unsubUrl = '') {
  const name = (k.name || '').trim();
  return { name, first_name: name.split(/\s+/)[0] || name, firm: k.firm || '', city: k.city || '', email: k.email || '', phone: showPhone(k.phone), company, sender: sender || company, unsubscribe_url: unsubUrl, contact_key: k.unsub_token || 'preview' };
}

/** GSM-7 or Unicode, characters and SMS parts (160/153 GSM, 70/67 Unicode). */
export function smsParts(text: string) {
  const gsm = /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€]*$/.test(text);
  const ext = gsm ? (text.match(/[\^{}\\[~\]|€]/g) || []).length : 0;
  const n = gsm ? text.length + ext : [...text].length;
  const [one, many] = gsm ? [160, 153] : [70, 67];
  return { encoding: gsm ? 'GSM' : 'Unicode', chars: n, parts: n === 0 ? 0 : n <= one ? 1 : Math.ceil(n / many) };
}

type Block = { type: string; text?: string; url?: string };
export function cleanBlocks(v: unknown): Block[] {
  if (!Array.isArray(v)) return [];
  if (v.length > 40) throw new Bad('At most 40 blocks');
  return v.map((b: any, i) => {
    if (!BLOCKS.includes(b?.type)) throw new Bad(`Block ${i + 1}: unknown kind`);
    const text = str(b.text, b.type === 'text' ? 5000 : 300), url = str(b.url, 500);
    if (['heading', 'text', 'button'].includes(b.type) && !text) throw new Bad(`Block ${i + 1}: write the ${b.type === 'button' ? 'button words' : b.type}`);
    if (['button', 'image'].includes(b.type) && !okUrl(url)) throw new Bad(`Block ${i + 1}: the link must start with https://`);
    return { type: b.type, ...(text ? { text } : {}), ...(url ? { url } : {}) };
  });
}
/** Plain text of email blocks (sent as the text part, and kept as the body). */
export const blocksText = (blocks: Block[]) => blocks.map(b => b.type === 'divider' ? '----' : b.type === 'button' ? `${b.text}: ${b.url}` : b.type === 'image' ? (b.text ? `[${b.text}]` : '') : b.text || '').filter(Boolean).join('\n\n');

/** The email as HTML: simple, table-free, inline styles that mail apps keep; footer with sender, address and unsubscribe. */
export function emailHtml(t: { subject: string; preheader?: string | null; blocks: Block[] }, v: Record<string, string>, opts: { address?: string | null; link?: (url: string) => string; pixel?: string } = {}) {
  const link = opts.link ?? ((u: string) => u);
  const f = (s: string) => esc(fillMerge(s, v));
  const body = t.blocks.map(b => {
    const url = b.url ? fillMerge(b.url, v) : '';
    switch (b.type) {
      case 'heading': return `<h1 style="font:600 22px/1.3 Arial,sans-serif;color:#0B1220;margin:0 0 12px">${f(b.text!)}</h1>`;
      case 'text': return `<p style="font:15px/1.6 Arial,sans-serif;color:#1d2433;margin:0 0 14px">${f(b.text!).replace(/\n/g, '<br>')}</p>`;
      case 'button': return `<p style="margin:18px 0"><a href="${esc(link(url))}" style="background:#1F63E0;color:#fff;text-decoration:none;padding:11px 20px;border-radius:6px;font:600 15px Arial,sans-serif;display:inline-block">${f(b.text!)}</a></p>`;
      case 'image': return `<p style="margin:0 0 14px"><img src="${esc(url)}" alt="${f(b.text || '')}" style="max-width:100%;border:0"></p>`;
      default: return '<hr style="border:0;border-top:1px solid #e3e7ef;margin:18px 0">';
    }
  }).join('\n');
  const foot = [esc(v.sender || v.company || ''), opts.address ? esc(opts.address) : '', v.unsubscribe_url ? `<a href="${esc(v.unsubscribe_url)}" style="color:#5b6475">Unsubscribe</a>` : ''].filter(Boolean).join(' · ');
  return `<!doctype html><html><body style="margin:0;background:#f3f5f9"><div style="display:none;max-height:0;overflow:hidden">${f(t.preheader || '')}</div>
<div style="max-width:600px;margin:0 auto;background:#fff;padding:28px 28px 18px">${body}
<p style="font:12px/1.5 Arial,sans-serif;color:#5b6475;border-top:1px solid #e3e7ef;padding-top:12px;margin-top:24px">${foot}</p></div>${opts.pixel ? `<img src="${esc(opts.pixel)}" width="1" height="1" alt="" style="display:block">` : ''}</body></html>`;
}

/** One rendered message for a contact. */
export function render(t: any, v: Record<string, string>, opts: { address?: string | null; link?: (u: string) => string; pixel?: string } = {}) {
  if (t.channel === 'email') {
    const text = fillMerge(t.body || blocksText(t.blocks), v) + (v.unsubscribe_url ? `\n\n--\n${v.sender}${opts.address ? '\n' + opts.address : ''}\nUnsubscribe: ${v.unsubscribe_url}` : '');
    return { subject: fillMerge(t.subject, v).replace(/\s+/g, ' ').slice(0, 250), text, html: emailHtml(t, v, opts) };
  }
  const text = fillMerge(t.body, v);
  return { subject: null, text, params: placeholders(t.body).map(k => v[k] ?? '') };
}

export function registerMktTemplates(app: FastifyInstance, db: pg.Pool) {
  const tplOf = async (c: string, id: string) => { if (!isUuid(id)) throw new Bad('No template like that', 404);
    const t = (await db.query(`select * from mkt_template where id = $1 and company_id = $2`, [id, c])).rows[0]; if (!t) throw new Bad('No template like that', 404); return t; };
  const body = (b: any, ch: Channel) => {
    const name = str(b.name, 100); if (!name) throw new Bad('Give the template a name');
    const unknown = (t: string) => placeholders(t).filter(k => !(k in MERGE));
    const v: any = { name, language: str(b.language, 10) || 'en', subject: null, preheader: null, blocks: [], body: '', sms_type: null, dlt_template_id: null, sms_header: null, wa_name: null, wa_category: null, wa_status: null, buttons: [] };
    if (ch === 'email') {
      v.subject = str(b.subject, 250); if (!v.subject) throw new Bad('Write the subject');
      v.preheader = str(b.preheader, 200) || null; v.blocks = cleanBlocks(b.blocks); if (!v.blocks.length) throw new Bad('Add at least one block');
      v.body = blocksText(v.blocks);
    } else {
      v.body = str(b.body, ch === 'sms' ? 1000 : 1024); if (!v.body) throw new Bad('Write the message');
      if (ch === 'sms') {
        v.sms_type = ['promotional', 'service_implicit', 'service_explicit', 'transactional'].includes(b.sms_type) ? b.sms_type : 'promotional';
        v.dlt_template_id = str(b.dlt_template_id, 30) || null; v.sms_header = str(b.sms_header, 6).toUpperCase() || null;
        if (v.dlt_template_id && !/^\d{15,25}$/.test(v.dlt_template_id)) throw new Bad('The DLT template ID is the long number from your DLT portal');
        if (v.sms_header && !(v.sms_type === 'promotional' ? /^\d{6}$/ : /^[A-Z]{6}$/).test(v.sms_header)) throw new Bad(v.sms_type === 'promotional' ? 'A promotional SMS header is 6 digits' : 'A service SMS header is 6 letters');
        if (smsParts(v.body).parts > 6) throw new Bad('Keep an SMS to 6 parts or fewer');
      } else {
        v.wa_name = str(b.wa_name, 512).toLowerCase(); if (!/^[a-z0-9_]{1,512}$/.test(v.wa_name)) throw new Bad('The WhatsApp template name is lower-case letters, digits and _ exactly as approved by Meta');
        v.wa_category = ['marketing', 'utility', 'authentication'].includes(b.wa_category) ? b.wa_category : 'marketing';
        v.wa_status = ['draft', 'submitted', 'approved', 'rejected', 'paused'].includes(b.wa_status) ? b.wa_status : 'draft';
        const btn = Array.isArray(b.buttons) ? b.buttons.slice(0, 3) : [];
        v.buttons = btn.map((x: any, i: number) => { const text = str(x?.text, 25); if (!text) throw new Bad(`Button ${i + 1}: words up to 25 letters`);
          if (x.type === 'url') { const url = str(x.url, 500); if (!okUrl(url)) throw new Bad(`Button ${i + 1}: link must start with https://`); return { type: 'url', text, url }; } return { type: 'quick_reply', text }; });
      }
    }
    const bad = unknown([v.subject ?? '', v.body, ...v.blocks.map((x: Block) => (x.text ?? '') + (x.url ?? ''))].join(' '));
    if (bad.length) throw new Bad(`Unknown merge field {{${bad[0]}}}. Use: ${Object.keys(MERGE).map(k => `{{${k}}}`).join(', ')}`);
    return v;
  };
  const view = (t: any) => ({ ...t, ...(t.channel === 'sms' ? smsParts(t.body) : {}), placeholders: [...new Set(placeholders(t.channel === 'email' ? t.subject + ' ' + t.body : t.body))] });

  app.get('/api/mkt/templates', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    const rows = (await db.query(`select * from mkt_template where company_id = $1 and ($2::text is null or channel = $2) and (archived = false or $3) order by channel, lower(name)`, [c, CHANNELS.includes(q.channel) ? q.channel : null, q.all === '1'])).rows;
    return { merge: MERGE, rows: rows.map(view) }; }));
  app.get('/api/mkt/templates/:id', h(async (req) => view(await tplOf(companyOf(req), req.params.id))));
  app.post('/api/mkt/templates', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; const ch = b.channel as Channel; if (!CHANNELS.includes(ch)) throw new Bad('Choose email, SMS or WhatsApp');
    const v = body(b, ch);
    const id = (await db.query(`insert into mkt_template (company_id, channel, name, language, subject, preheader, blocks, body, sms_type, dlt_template_id, sms_header, wa_name, wa_category, wa_status, buttons, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning id`, [c, ch, v.name, v.language, v.subject, v.preheader, JSON.stringify(v.blocks), v.body, v.sms_type, v.dlt_template_id, v.sms_header, v.wa_name, v.wa_category, v.wa_status, JSON.stringify(v.buttons), req.user?.id ?? null])
      .catch(e => { if (e.code === '23505') throw new Bad('A template with this name is already there', 409); throw e; })).rows[0].id;
    await audit(db, req, 'mkt_template', id, 'insert', null, { channel: ch, name: v.name }); return { id }; }));
  app.put('/api/mkt/templates/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const t = await tplOf(c, req.params.id); const v = body(req.body || {}, t.channel);
    await db.query(`update mkt_template set name=$2, language=$3, subject=$4, preheader=$5, blocks=$6, body=$7, sms_type=$8, dlt_template_id=$9, sms_header=$10, wa_name=$11, wa_category=$12, wa_status=$13, buttons=$14, updated_at=now() where id = $1`,
      [t.id, v.name, v.language, v.subject, v.preheader, JSON.stringify(v.blocks), v.body, v.sms_type, v.dlt_template_id, v.sms_header, v.wa_name, v.wa_category, v.wa_status, JSON.stringify(v.buttons)]).catch(e => { if (e.code === '23505') throw new Bad('A template with this name is already there', 409); throw e; });
    await audit(db, req, 'mkt_template', t.id, 'update', { name: t.name, wa_status: t.wa_status }, { name: v.name, wa_status: v.wa_status }); return { ok: true }; }));
  app.post('/api/mkt/templates/:id/archive', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const t = await tplOf(c, req.params.id); const on = (req.body as any)?.archived !== false;
    await db.query(`update mkt_template set archived = $2, updated_at = now() where id = $1`, [t.id, on]); return { ok: true }; }));
  /** Preview for a contact (or a made-up one). */
  app.post('/api/mkt/templates/preview', h(async (req) => { const c = companyOf(req); const b: any = req.body || {};
    const ch = b.channel as Channel; if (!CHANNELS.includes(ch)) throw new Bad('Choose email, SMS or WhatsApp');
    const t = { ...body({ name: 'preview', ...b }, ch), channel: ch };
    const s = await settingOf(db, c); const company = (await db.query(`select name from company where id = $1`, [c])).rows[0]?.name ?? '';
    const k = isUuid(b.contact_id) ? (await db.query(`select name, firm, city, email, phone from mkt_contact where id = $1 and company_id = $2`, [b.contact_id, c])).rows[0] : null;
    const v = mergeValues(k ?? { name: 'Ramesh Kumar', firm: 'Kumar Traders', city: 'Pune', email: 'ramesh@example.com', phone: '919876543210' }, company, s.sender_name, ch === 'email' ? 'https://example.invalid/unsubscribe' : '');
    const r = render(t, v, { address: s.postal_address });
    return { ...r, ...(ch === 'sms' ? smsParts(r.text) : {}), warnings: [
      ...(ch === 'email' && !s.postal_address ? ['Add your postal address in Marketing Settings: it goes in every email footer'] : []),
      ...(ch === 'sms' && (!t.dlt_template_id || !t.sms_header) ? ['Operators block an SMS without a registered DLT template ID and header'] : []),
      ...(ch === 'sms' && !s.dlt_entity_id ? ['Add your DLT entity ID in Marketing Settings'] : []),
      ...(ch === 'whatsapp' && t.wa_status !== 'approved' ? ['Only templates approved by Meta can start a WhatsApp conversation'] : []),
    ] }; }));
}
