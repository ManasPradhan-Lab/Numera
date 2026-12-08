// MKT-02 public pages (no login): unsubscribe by the link in every email, with one-click unsubscribe for mail apps
// (RFC 8058 List-Unsubscribe-Post), and choosing which channels to leave.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, h } from '../routes/common.ts';
import { moduleOn } from '../lib/console.ts';
import { CHANNELS, type Channel, setConsent } from './common.ts';

const mask = (s?: string | null) => !s ? null : s.includes('@') ? s.replace(/^(.)(.*)(@.*)$/, (_, a, b, c) => a + '*'.repeat(Math.min(b.length, 6)) + c) : '******' + s.slice(-4);

export function registerMktPublic(app: FastifyInstance, db: pg.Pool) {
  const byToken = async (token: string) => {
    const k = /^[0-9a-f]{32}$/.test(token) ? (await db.query(`select k.id, k.company_id, k.email, k.phone, k.consent_email, k.consent_sms, k.consent_whatsapp, k.email_status, k.phone_status, co.name company
      from mkt_contact k join company co on co.id = k.company_id where k.unsub_token = $1`, [token])).rows[0] : null;
    if (!k) throw new Bad('This link is not valid any more', 404);
    if (!(await moduleOn(db, k.company_id, 'marketing'))) throw new Bad('This link is not valid any more', 404);
    return k;
  };
  app.get('/api/mkt-pub/unsub/:token', h(async (req) => { const k = await byToken(req.params.token);
    return { company: k.company, email: mask(k.email), phone: mask(k.phone), consent: { email: k.consent_email, sms: k.consent_sms, whatsapp: k.consent_whatsapp } }; }));
  /** Body {channels: [...]} from the page, or a mail app's one-click "List-Unsubscribe=One-Click" (email only). */
  app.post('/api/mkt-pub/unsub/:token', h(async (req) => { const k = await byToken(req.params.token); const b: any = req.body || {};
    const oneClick = b['List-Unsubscribe'] === 'One-Click';
    const chans: Channel[] = oneClick ? ['email'] : (Array.isArray(b.channels) ? b.channels : ['email']).filter((x: any) => CHANNELS.includes(x));
    if (!chans.length) throw new Bad('Choose what to stop');
    const done: string[] = [];
    for (const ch of chans) if ((ch === 'email' ? k.email : k.phone) && await setConsent(db, k.company_id, k, ch, 'no', 'unsubscribe link', oneClick ? 'one-click from mail app' : 'unsubscribe page' + (b.reason ? ': ' + String(b.reason).slice(0, 200) : ''), null)) done.push(ch);
    return { ok: true, stopped: done }; }));
}
