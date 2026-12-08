// The sending engine shared by campaigns (MKT-05) and journeys (MKT-07): who may get a message now, composing it for one
// person (merge fields, tracked links, open pixel, unsubscribe link) and working through the queue in batches.
import type pg from 'pg';
import { moduleOn } from '../lib/console.ts';
import { type Channel, type Setting, blockOf, inQuiet, istHhmm, quietEnds, settingOf, suppressedSet, sentThisWeek } from './common.ts';
import { mergeValues, render } from './templates.ts';
import { type Provider, deliverRow, providerFor } from './providers.ts';

type Db = pg.Pool | pg.PoolClient;
const CONTACT = `id, name, firm, city, email, phone, unsub_token, consent_email, consent_sms, consent_whatsapp, email_status, phone_status`;
export const addrOf = (k: any, ch: Channel) => ch === 'email' ? k.email : k.phone;

/** Why each contact may not get a message on the channel now (null = may). Consent, opt-outs, the do-not-contact list and the weekly cap. */
export async function blocks(db: Db, c: string, contacts: any[], ch: Channel, s: Setting, promo: boolean) {
  const addrs = contacts.map(k => addrOf(k, ch)).filter(Boolean);
  const sup = await suppressedSet(db, c, ch, addrs);
  const week = promo && s.freq_cap_week ? await sentThisWeek(db, contacts.map(k => k.id)) : new Map<string, number>();
  return new Map(contacts.map(k => {
    let why = blockOf(k, ch, s, sup.has(addrOf(k, ch)), promo);
    if (!why && promo && s.freq_cap_week && (week.get(k.id) ?? 0) >= s.freq_cap_week) why = `already got ${s.freq_cap_week} messages this week`;
    return [k.id as string, why] as const;
  }));
}

/** One message for one contact, ready to send. Email links go through the click counter; an open pixel is added. */
export function compose(t: any, k: any, company: string, s: Setting, base: string, token: string) {
  const links: string[] = [];
  const unsub = t.channel === 'email' ? `${base}/#/unsubscribe/${k.unsub_token}` : '';
  const v = mergeValues(k, company, s.sender_name, unsub);
  const r: any = render(t, v, t.channel === 'email' ? { address: s.postal_address, pixel: `${base}/api/mkt-pub/o/${token}`, link: (u: string) => { links.push(u); return `${base}/api/mkt-pub/c/${token}/${links.length - 1}`; } } : {});
  return { ...r, links, unsubUrl: unsub ? `${base}/api/mkt-pub/unsub/${k.unsub_token}` : undefined };
}

/** Sends one queued message: checks again (consent may have changed), waits out quiet hours, composes and delivers. */
export async function sendQueued(db: Db, m: any, cache: Map<string, any> = new Map()) {
  const c = m.company_id;
  const once = async <T>(key: string, f: () => Promise<T>): Promise<T> => { if (!cache.has(key)) cache.set(key, await f()); return cache.get(key); };
  const s = await once('s:' + c, () => settingOf(db, c));
  const company = await once('co:' + c, async () => (await db.query(`select name from company where id = $1`, [c])).rows[0]?.name ?? '');
  const k = m.contact_id ? (await db.query(`select ${CONTACT} from mkt_contact where id = $1`, [m.contact_id])).rows[0] : null;
  const skip = async (why: string) => { await db.query(`update mkt_message set status = 'skipped', skip_reason = $2 where id = $1`, [m.id, why]); return { ok: false, skipped: why }; };
  if (!k) return skip('contact removed');
  const why = (await blocks(db, c, [k], m.channel, s, m.promo)).get(k.id); if (why) return skip(why);
  if (m.promo && m.channel !== 'email' && inQuiet(istHhmm(), s.quiet_from, s.quiet_to)) {
    await db.query(`update mkt_message set send_after = $2 where id = $1`, [m.id, quietEnds(new Date(), s.quiet_to)]); return { ok: false, later: true };
  }
  const t = await once('t:' + m.template_id, async () => (await db.query(`select * from mkt_template where id = $1`, [m.template_id])).rows[0]);
  if (!t) return skip('template removed');
  const p: Provider = await once('p:' + c + m.channel + (m.provider_id ?? ''), () => providerFor(db, c, m.channel, m.provider_id).catch(() => providerFor(db, c, m.channel)));
  const out = compose(t, k, company, s, m.base_url || process.env.PUBLIC_URL || 'http://localhost:4310', m.track_token);
  const to = addrOf(k, m.channel);
  await db.query(`update mkt_message set to_addr = $2, subject = $3, body = $4, links = $5 where id = $1`, [m.id, to, out.subject, out.text, JSON.stringify(out.links)]);
  return deliverRow(db, p, m.id, { to, subject: out.subject, text: out.text, html: out.html, params: out.params, tpl: t, unsubUrl: out.unsubUrl, dltEntity: s.dlt_entity_id });
}

/** Works through due messages: campaigns being sent (A/B hold-backs wait for the winner) and journey messages. */
export async function runQueue(db: Db, opts: { company?: string; limit?: number } = {}) {
  const rows = (await db.query(`select m.*, coalesce(cp.promo, true) promo, cp.base_url
      from mkt_message m left join mkt_campaign cp on cp.id = m.campaign_id
      where m.status = 'queued' and not m.is_test and (m.send_after is null or m.send_after <= now()) and ($1::uuid is null or m.company_id = $1)
        and (m.campaign_id is null or (cp.status = 'sending' and (m.variant is distinct from 'W' or cp.ab_winner is not null)))
      order by m.created_at limit $2`, [opts.company ?? null, opts.limit ?? 300])).rows;
  const on = new Map<string, boolean>(); const cache = new Map<string, any>(); let sent = 0, failed = 0, skipped = 0;
  for (const m of rows) {
    if (!on.has(m.company_id)) on.set(m.company_id, await moduleOn(db, m.company_id, 'marketing'));
    if (!on.get(m.company_id)) continue;
    if (m.variant === 'W') { const cp = (await db.query(`select ab_winner, template_id, template_b_id from mkt_campaign where id = $1`, [m.campaign_id])).rows[0]; m.template_id = cp.ab_winner === 'B' ? cp.template_b_id : cp.template_id; }
    const r: any = await sendQueued(db, m, cache);
    if (r.ok) sent++; else if (r.skipped) skipped++; else if (r.error) failed++;
  }
  return { picked: rows.length, sent, failed, skipped };
}
