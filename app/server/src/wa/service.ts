// WA-04 The one WhatsApp service every module uses. waSend() picks the number, checks consent and the 24-hour window,
// renders the purpose's approved template (or free text inside the window), sends through the adapter, logs the
// message with its category and cost, and keeps the conversation up to date. Nothing here knows which module called it.
import type pg from 'pg';
import { Bad } from '../routes/common.ts';
import { normPhone, isUuid } from '../mkt/common.ts';
import { providerFor, type Provider } from '../mkt/providers.ts';
import { fillMerge, placeholders } from '../mkt/templates.ts';
import { upsertContact } from '../mkt/sources.ts';
import { waVia } from './adapters.ts';
import { type Category, type Db, PURPOSES, costOf, monthSpend, waSetting, windowOpen } from './common.ts';
import { whoIs } from './erp.ts';

export type SendReq = {
  company: string; to: string; name?: string | null; purpose: string;
  text?: string | null;                     // free text (only inside the 24-hour window)
  template_id?: string | null;              // or this template, else the purpose's template
  values?: Record<string, string>;          // merge values for {{name}} placeholders
  doc?: { url: string; filename: string } | null;
  buttons?: { id: string; title: string }[];
  ref_table?: string | null; ref_id?: string | null;
  ledger_id?: string | null; employee_id?: string | null; user_id?: string | null;
  provider_id?: string | null; by?: string | null; bot?: boolean;
};
export type SendResult = { id: string | null; status: 'sent' | 'failed' | 'skipped'; error?: string; conversation_id: string; cost: number; test_mode: boolean; category: Category | null };

/** The conversation for a mobile (made on first use), filled in with who it is in the books. */
export async function convFor(db: Db, c: string, phone: string, hint: { name?: string | null; ledger_id?: string | null; employee_id?: string | null; user_id?: string | null; provider_id?: string | null } = {}) {
  let k = (await db.query(`select * from wa_conversation where company_id = $1 and phone = $2`, [c, phone])).rows[0];
  if (!k) {
    const w = await whoIs(db, c, phone);
    const contact = (await db.query(`select id, name from mkt_contact where company_id = $1 and phone = $2`, [c, phone])).rows[0];
    k = (await db.query(`insert into wa_conversation (company_id, phone, name, contact_id, ledger_id, employee_id, user_id, provider_id) values ($1,$2,$3,$4,$5,$6,$7,$8)
      on conflict (company_id, phone) do update set phone = excluded.phone returning *, (xmax = 0) fresh`,
      [c, phone, hint.name || w.ledger?.name || w.employee?.name || w.user?.name || contact?.name || null, contact?.id ?? null, hint.ledger_id ?? w.ledger?.id ?? null,
        hint.employee_id ?? w.employee?.id ?? null, hint.user_id ?? w.user?.id ?? null, hint.provider_id ?? null])).rows[0];
  } else {
    const set: string[] = [], args: any[] = [k.id];
    for (const f of ['ledger_id', 'employee_id', 'user_id'] as const) if (hint[f] && !k[f]) { args.push(hint[f]); set.push(`${f} = $${args.length}`); }
    if (hint.name && !k.name) { args.push(hint.name); set.push(`name = $${args.length}`); }
    if (set.length) k = (await db.query(`update wa_conversation set ${set.join(', ')} where id = $1 returning *`, args)).rows[0];
  }
  return k;
}
/** The mkt_contact for a mobile, made if missing (WhatsApp people are Marketing's contacts too: one consent record). */
export async function contactFor(db: Db, c: string, phone: string, name: string | null, source: 'reply' | 'manual' = 'reply') {
  const k = (await db.query(`select * from mkt_contact where company_id = $1 and phone = $2`, [c, phone])).rows[0]; if (k) return k;
  const r = await upsertContact(db, c, { name: name || '+' + phone, email: null, phone: '+' + phone }, source, ['whatsapp']);
  return (await db.query(`select * from mkt_contact where id = $1`, [r.id])).rows[0];
}
export async function waProvider(db: Db, c: string, id?: string | null): Promise<Provider> { return providerFor(db, c, 'whatsapp', id); }

/** Why this person may not get this message, or null. Opted out or on the do-not-contact list blocks all but one-time codes; marketing needs a yes. */
export async function blockedFor(db: Db, c: string, phone: string, cat: Category | null) {
  if (cat === 'authentication') return null;
  const k = (await db.query(`select consent_whatsapp from mkt_contact where company_id = $1 and phone = $2`, [c, phone])).rows[0];
  if (k?.consent_whatsapp === 'no') return 'opted out of WhatsApp';
  if ((await db.query(`select 1 from mkt_suppression where company_id = $1 and kind = 'phone' and value = $2 and channel in ('all','whatsapp')`, [c, phone])).rows[0]) return 'on the do-not-contact list';
  if (cat === 'marketing' && k?.consent_whatsapp !== 'yes') return 'no WhatsApp opt-in (needed for offers)';
  return null;
}

export async function templateFor(db: Db, c: string, purpose: string, id?: string | null) {
  if (id) { if (!isUuid(id)) throw new Bad('Choose a template');
    const t = (await db.query(`select * from mkt_template where id = $1 and company_id = $2 and channel = 'whatsapp' and not archived`, [id, c])).rows[0]; if (!t) throw new Bad('No WhatsApp template like that', 404); return t; }
  return (await db.query(`select t.* from wa_purpose p join mkt_template t on t.id = p.template_id where p.company_id = $1 and p.purpose = $2 and not t.archived`, [c, purpose])).rows[0] ?? null;
}

async function logMsg(db: Db, c: string, conv: any, m: Record<string, any>) {
  return (await db.query(`insert into wa_message (company_id, conversation_id, dir, kind, body, media, template_id, purpose, ref_table, ref_id, category, status, provider_id, error, by_user, by_bot)
    values ($1,$2,'out',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning id`, [c, conv.id, m.kind, m.body, m.media ?? null, m.template_id ?? null, m.purpose, m.ref_table ?? null, m.ref_id ?? null,
    m.category ?? null, m.status, m.provider_id ?? null, m.error ?? null, m.by ?? null, !!m.bot])).rows[0].id as string;
}

/** Sends one WhatsApp message for any module. Never throws for a refused send: the result says failed or skipped and why. Throws Bad for a request that cannot work (bad number, no template). */
export async function waSend(db: pg.Pool, r: SendReq): Promise<SendResult> {
  const c = r.company; const phone = normPhone(r.to); if (!phone) throw new Bad('Give a valid mobile number (10 digits, or + and the country code)');
  const s = await waSetting(db, c);
  const conv = await convFor(db, c, phone, { name: r.name, ledger_id: r.ledger_id, employee_id: r.employee_id, user_id: r.user_id });
  const fixed = r.provider_id ?? (await db.query(`select provider_id from wa_purpose where company_id = $1 and purpose = $2`, [c, r.purpose])).rows[0]?.provider_id ?? conv.provider_id;
  const p = await waProvider(db, c, fixed && (await db.query(`select 1 from mkt_provider where id = $1 and active`, [fixed])).rows[0] ? fixed : null);
  const open = windowOpen(conv.last_in_at);
  // Free text inside the window; otherwise (or when asked) an approved template
  const tpl = r.template_id || !open || !r.text ? await templateFor(db, c, r.purpose, r.template_id) : null;
  if (!tpl && !(open && r.text)) {
    const label = PURPOSES[r.purpose]?.label ?? r.purpose;
    throw new Bad(open ? 'Write the message or choose a template' : `The customer has not written in the last 24 hours, so WhatsApp allows only an approved template. Choose the template for "${label}" in WhatsApp Setup (WAS1).`);
  }
  const values: Record<string, string> = { company: '', ...(r.values ?? {}) };
  if (!values.company) values.company = (await db.query(`select name from company where id = $1`, [c])).rows[0]?.name ?? '';
  if (!values.name) values.name = conv.name || '';
  if (!values.first_name) values.first_name = (values.name || '').split(/\s+/)[0] || '';
  let kind: 'text' | 'template' | 'document' | 'interactive', body: string, cat: Category, params: string[] = [];
  if (tpl) {
    if (tpl.wa_status !== 'approved' && p.kind !== 'test') throw new Bad(`The template "${tpl.name}" is ${tpl.wa_status}. Only templates approved by Meta can be sent.`);
    if (tpl.wa_status === 'rejected') throw new Bad(`The template "${tpl.name}" was rejected by Meta${tpl.wa_reject_reason ? ' (' + tpl.wa_reject_reason + ')' : ''}. Change it and submit again.`);
    kind = 'template'; body = fillMerge(tpl.body, values); params = placeholders(tpl.body).map(k => values[k] ?? ''); cat = tpl.wa_category;
  } else { kind = r.doc ? 'document' : r.buttons?.length ? 'interactive' : 'text'; body = String(r.text).slice(0, 4096); cat = 'service'; }
  const media = r.doc || r.buttons?.length ? { ...(r.doc ? { url: r.doc.url, filename: r.doc.filename } : {}), ...(r.buttons?.length ? { buttons: r.buttons } : {}) } : null;
  const base = { kind, body, media, template_id: tpl?.id ?? null, purpose: r.purpose, ref_table: r.ref_table, ref_id: r.ref_id, category: cat, provider_id: p.id, by: r.by, bot: r.bot };
  const touch = async (text: string) => db.query(`update wa_conversation set last_msg_at = now(), last_text = $2, provider_id = coalesce(provider_id, $3),
      first_reply_at = case when $4::uuid is not null and first_reply_at is null and last_in_at is not null then now() else first_reply_at end where id = $1`, [conv.id, text.slice(0, 200), p.id, r.by ?? null]);
  const why = await blockedFor(db, c, phone, cat);
  if (why) { const id = await logMsg(db, c, conv, { ...base, status: 'skipped', error: why }); return { id, status: 'skipped', error: why, conversation_id: conv.id, cost: 0, test_mode: p.kind === 'test', category: cat }; }
  if (cat === 'marketing' && s.monthly_limit > 0 && await monthSpend(db, c) >= s.monthly_limit) {
    const e = `This month's WhatsApp spend limit of ₹${s.monthly_limit} is reached; offers are held (service messages still go). Raise it in WhatsApp Setup.`;
    const id = await logMsg(db, c, conv, { ...base, status: 'skipped', error: e }); return { id, status: 'skipped', error: e, conversation_id: conv.id, cost: 0, test_mode: p.kind === 'test', category: cat };
  }
  const id = await logMsg(db, c, conv, { ...base, status: 'queued' });
  try {
    const ref = await waVia(p, { to: phone, kind, text: body, tpl, params, doc: r.doc ?? null, buttons: r.buttons });
    const { cost, free } = await costOf(db, c, p.id, cat, s);
    await db.query(`update wa_message set status = 'sent', provider_ref = $2, sent_at = now(), cost_inr = $3, free = $4 where id = $1`, [id, ref, cost, free]);
    await touch(body);
    return { id, status: 'sent', conversation_id: conv.id, cost, test_mode: p.kind === 'test', category: cat };
  } catch (e: any) {
    const msg = String(e?.message || e).slice(0, 400);
    await db.query(`update wa_message set status = 'failed', error = $2 where id = $1`, [id, msg]); await touch('Not sent: ' + body);
    return { id, status: 'failed', error: msg, conversation_id: conv.id, cost: 0, test_mode: p.kind === 'test', category: cat };
  }
}
