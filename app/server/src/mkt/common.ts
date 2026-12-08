// Marketing module shared rules: addresses, consent, suppression, quiet hours, frequency cap. No Fastify here, so the rules
// can be tested alone and reused by a standalone edition.
import type pg from 'pg';
import { createHash } from 'node:crypto';
import { Bad } from '../routes/common.ts';

export type Channel = 'email' | 'sms' | 'whatsapp';
export const CHANNELS: Channel[] = ['email', 'sms', 'whatsapp'];
export const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]{2,}$/;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const sha = (s: string) => createHash('sha256').update(s).digest('hex');

/** A phone number as digits with the country code: Indian mobiles (10 digits, 6-9 first) get 91; others need + and 8-15 digits. */
export function normPhone(v: unknown): string | null {
  const raw = String(v ?? '').trim(); if (!raw) return null;
  let d = raw.replace(/[\s\-().]/g, '');
  if (d.startsWith('+')) { d = d.slice(1); return /^[1-9]\d{7,14}$/.test(d) ? d : null; }
  if (d.startsWith('00')) { d = d.slice(2); return /^[1-9]\d{7,14}$/.test(d) ? d : null; }
  if (/^0[6-9]\d{9}$/.test(d)) d = d.slice(1);
  if (/^[6-9]\d{9}$/.test(d)) return '91' + d;
  if (/^91[6-9]\d{9}$/.test(d)) return d;
  return null;
}
export function normEmail(v: unknown): string | null {
  const e = String(v ?? '').trim().toLowerCase(); if (!e) return null;
  return EMAIL.test(e) && e.length <= 200 ? e : null;
}
/** +91 98765 43210 for show. */
export const showPhone = (p?: string | null) => !p ? '' : p.startsWith('91') && p.length === 12 ? `+91 ${p.slice(2, 7)} ${p.slice(7)}` : '+' + p;

/** Is it quiet time (no promotional SMS / WhatsApp) at this India time? quiet_from 21:00, quiet_to 10:00 wraps midnight. */
export function inQuiet(hhmm: string, from: string, to: string) {
  const t = hhmm.slice(0, 5), f = from.slice(0, 5), u = to.slice(0, 5);
  if (f === u) return false;
  return f < u ? t >= f && t < u : t >= f || t < u;
}
/** The next India time at which quiet hours end, as an ISO instant. */
export function quietEnds(now: Date, to: string) {
  const ist = new Date(now.getTime() + 330 * 60000);
  const [h, m] = to.slice(0, 5).split(':').map(Number);
  const end = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), h, m) - 330 * 60000);
  return end.getTime() > now.getTime() ? end : new Date(end.getTime() + 864e5);
}
export const istHhmm = (d = new Date()) => d.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });

export type Setting = { sender_name: string | null; postal_address: string | null; quiet_from: string; quiet_to: string; freq_cap_week: number; email_needs_consent: boolean; stop_words: string; dlt_entity_id: string | null; double_optin: boolean; approval_above: number };
export const DEFAULT_SETTING: Setting = { sender_name: null, postal_address: null, quiet_from: '21:00', quiet_to: '10:00', freq_cap_week: 3, email_needs_consent: false, stop_words: 'STOP, UNSUBSCRIBE, STOP ALL, UNSUB, बंद', dlt_entity_id: null, double_optin: true, approval_above: 500 };
export async function settingOf(db: pg.Pool | pg.PoolClient, c: string): Promise<Setting> {
  const r = (await db.query(`select sender_name, postal_address, to_char(quiet_from,'HH24:MI') quiet_from, to_char(quiet_to,'HH24:MI') quiet_to, freq_cap_week, email_needs_consent, stop_words, dlt_entity_id, double_optin, approval_above from mkt_setting where company_id = $1`, [c])).rows[0];
  return r ?? { ...DEFAULT_SETTING };
}

export type Contact = { id: string; email: string | null; phone: string | null; consent_email: string; consent_sms: string; consent_whatsapp: string; email_status: string; phone_status: string };
/** Why this contact may not get a message on this channel, or null when it may. `promo` = marketing (not a service message). */
export function blockOf(k: Contact, ch: Channel, s: Pick<Setting, 'email_needs_consent'>, suppressed: boolean, promo = true): string | null {
  if (ch === 'email') {
    if (!k.email) return 'no email';
    if (k.email_status !== 'ok') return `email ${k.email_status}`;
    if (k.consent_email === 'no') return 'opted out of email';
    if (promo && s.email_needs_consent && k.consent_email !== 'yes') return 'no email consent';
  } else {
    if (!k.phone) return 'no mobile';
    if (k.phone_status !== 'ok') return 'mobile invalid';
    const v = ch === 'sms' ? k.consent_sms : k.consent_whatsapp;
    if (v === 'no') return `opted out of ${ch === 'sms' ? 'SMS' : 'WhatsApp'}`;
    // Meta needs an opt-in for business-started WhatsApp; promotional SMS go only to those who agreed (DND is scrubbed by the operator too)
    if (promo && v !== 'yes') return `no ${ch === 'sms' ? 'SMS' : 'WhatsApp'} consent`;
  }
  if (suppressed) return 'on the do-not-contact list';
  return null;
}
/** Suppressed addresses among these, for this channel. */
export async function suppressedSet(db: pg.Pool | pg.PoolClient, c: string, ch: Channel, values: string[]) {
  if (!values.length) return new Set<string>();
  const kind = ch === 'email' ? 'email' : 'phone';
  const r = await db.query(`select value from mkt_suppression where company_id = $1 and kind = $2 and channel in ('all', $3) and value = any($4::text[])`, [c, kind, ch, values]);
  return new Set(r.rows.map((x: any) => x.value as string));
}

/** Changes consent on one channel and logs it. Opting out also puts the address on the suppression list for that channel. */
export async function setConsent(db: pg.Pool | pg.PoolClient, c: string, k: Contact, ch: Channel, value: 'yes' | 'no' | 'unknown', source: string, proof: string | null, user: string | null) {
  const col = ch === 'email' ? 'consent_email' : ch === 'sms' ? 'consent_sms' : 'consent_whatsapp';
  const addr = ch === 'email' ? k.email : k.phone; if (!addr) throw new Bad(ch === 'email' ? 'This contact has no email' : 'This contact has no mobile number');
  if ((k as any)[col] === value) return false;
  await db.query(`update mkt_contact set ${col} = $2, updated_at = now() where id = $1`, [k.id, value]);
  await db.query(`insert into mkt_consent_log (company_id, contact_id, address, channel, value, source, proof, by_user) values ($1,$2,$3,$4,$5,$6,$7,$8)`, [c, k.id, addr, ch, value, source, proof, user]);
  const kind = ch === 'email' ? 'email' : 'phone';
  if (value === 'no') await db.query(`insert into mkt_suppression (company_id, kind, value, channel, reason) values ($1,$2,$3,$4,$5) on conflict do nothing`, [c, kind, addr, ch, source === 'stop reply' ? 'stop_reply' : source === 'staff' ? 'manual' : 'unsubscribed']);
  if (value === 'yes') await db.query(`delete from mkt_suppression where company_id = $1 and kind = $2 and value = $3 and channel = $4 and reason in ('unsubscribed','stop_reply','manual')`, [c, kind, addr, ch]);
  (k as any)[col] = value; return true;
}

/** Messages sent to a contact in the last 7 days (campaigns and journeys, not tests), for the frequency cap. */
export async function sentThisWeek(db: pg.Pool | pg.PoolClient, ids: string[]) {
  if (!ids.length) return new Map<string, number>();
  const r = await db.query(`select contact_id, count(*)::int n from mkt_message where contact_id = any($1::uuid[]) and not is_test and status in ('sent','delivered','read') and sent_at > now() - interval '7 days' group by 1`, [ids]);
  return new Map(r.rows.map((x: any) => [x.contact_id as string, x.n as number]));
}

/** Is a word in the reply a STOP word? */
export function isStop(text: string, words: string) {
  const t = text.trim().toUpperCase(); if (!t) return false;
  return words.split(',').map(w => w.trim().toUpperCase()).filter(Boolean).some(w => t === w || t.startsWith(w + ' '));
}
