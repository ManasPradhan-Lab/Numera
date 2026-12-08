// HDK-04 Help centre, customer portal and channels (Helpdesk › Tickets: HDP1 Portal and Channels; public pages #/help/<key>
// HLP1 and #/help-me/<token> HLM1). The help centre is a public page per company: knowledge base and a form to raise a ticket.
// A customer contact gets a private link (made by staff, or after raising a ticket on the help centre) to see their tickets,
// answer, mark solved and raise new ones; they never see internal notes. E-mail and WhatsApp providers post incoming messages
// to the intake address with the company's key: a message from the ticket's own contact that quotes the ticket number (e-mail)
// or comes within 7 days of the contact's last open ticket (WhatsApp) joins that ticket; anything else opens a new one.
// Replies can go out by e-mail through the company's mail server (Settings › Email Settings).
// HDK-05 Knowledge base (Helpdesk › Knowledge Base: HKB1): categories, articles in draft or published, public or internal only,
// search, views and helpful votes; articles suggested on a ticket from its words, and on the help centre while typing.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import { Bad, audit, companyOf, h, str } from '../routes/common.ts';
import { smtpSend } from '../routes/mail.ts';
import { moduleOn } from '../lib/console.ts';

const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const uuidOk = (v: any) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
const TOKEN = /^[A-Za-z0-9_-]{30,60}$/;
const ADMIN = ['owner', 'accountant'];
const phone10 = (s: string | null | undefined) => String(s || '').replace(/\D/g, '').slice(-10);
const STOP = new Set('the a an and or of to in on for is are was were be it this that my our your i we you not no with from at by as can how what why when do does did has have please help issue problem'.split(' '));

/** Words worth matching in a ticket or a search. */
export const words = (s: string) => [...new Set(String(s || '').toLowerCase().replace(/[^a-z0-9ऀ-ॿ ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w)))];
/** Score of an article against search words: title words count three times, tags twice, body once. */
export function kbScore(a: { title: string; body: string; tags?: string[] }, ws: string[]) {
  if (!ws.length) return 0; const t = a.title.toLowerCase(), b = a.body.toLowerCase(), g = (a.tags || []).join(' ').toLowerCase();
  return ws.reduce((s, w) => s + (t.includes(w) ? 3 : 0) + (g.includes(w) ? 2 : 0) + (b.includes(w) ? 1 : 0), 0);
}
/** The ticket number quoted in an e-mail subject, like "Re: [HD/0007] Printer" -> "HD/0007". */
export function quotedNumber(subject: string, prefix: string) {
  const p = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); const m = new RegExp(`${p}\\d{4,}`, 'i').exec(subject || ''); return m ? m[0].toUpperCase() : null;
}
/** Plain sender address out of "Name <a@b.c>". */
export const addrOf = (s: string) => { const m = /<([^>]+)>/.exec(s || ''); return (m ? m[1] : String(s || '')).trim().toLowerCase(); };

export const HD_PORTAL_OPEN = ['/api/hd-portal/p/:key', '/api/hd-portal/p/:key/tickets', '/api/hd-portal/p/:key/kb', '/api/hd-portal/p/:key/kb/:id', '/api/hd-portal/p/:key/kb/:id/vote',
  '/api/hd-portal/me/:token', '/api/hd-portal/me/:token/tickets', '/api/hd-portal/me/:token/tickets/:id', '/api/hd-portal/me/:token/tickets/:id/reply', '/api/hd-portal/me/:token/tickets/:id/solved', '/api/hd-portal/me/:token/tickets/:id/rate', '/api/hd-portal/rate/:token',
  '/api/hd-portal/inbound/:key'];

export function registerHelpdeskPortal(app: FastifyInstance, db: pg.Pool) {
  const desk = () => ({ create: (app as any).hdCreateTicket as (req: any, c: string, b: any, by: any) => Promise<any>, say: (app as any).hdCustomerSays as (c: string, t: any, body: string, who: string) => Promise<any> });
  const settings = async (c: string) => { await db.query(`insert into hd_setting (company_id) values ($1) on conflict do nothing`, [c]);
    return (await db.query(`select * from hd_setting where company_id = $1`, [c])).rows[0]; };
  const byKey = async (key: string) => {
    if (!TOKEN.test(key || '')) throw new Bad('This help centre link is not valid', 404);
    const s = (await db.query(`select s.*, c.name company from hd_setting s join company c on c.id = s.company_id where s.public_key = $1`, [key])).rows[0];
    if (!s || !s.portal_on || !(await moduleOn(db, s.company_id, 'helpdesk'))) throw new Bad('This help centre is not open', 404); return s;
  };
  const linkOf = async (token: string) => {
    if (!TOKEN.test(token || '')) throw new Bad('This link is not valid', 404);
    const l = (await db.query(`select k.*, c.name company, s.portal_on, s.public_key from hd_contact_link k join company c on c.id = k.company_id left join hd_setting s on s.company_id = k.company_id where k.token_hash = $1`, [hash(token)])).rows[0];
    if (!l || l.revoked_at) throw new Bad('This link is not valid or has been withdrawn. Ask us for a new one.', 404);
    if (l.portal_on === false || !(await moduleOn(db, l.company_id, 'helpdesk'))) throw new Bad('The help centre is closed', 404);
    await db.query(`update hd_contact_link set last_seen_at = now() where id = $1`, [l.id]); return l;
  };
  const newLink = async (c: string, x: { customer_id?: string | null; name: string; email?: string | null; phone?: string | null }, by: string | null) => {
    const token = randomBytes(24).toString('base64url');
    const id = (await db.query(`insert into hd_contact_link (company_id, customer_id, name, email, phone, token_hash, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [c, x.customer_id || null, x.name, x.email || null, x.phone || null, hash(token), by])).rows[0].id;
    return { id, token, url: `#/help-me/${token}` };
  };
  /** Tickets a contact may see: the customer's (when the link is for a customer), else those raised from its e-mail or mobile. */
  const visible = (l: any) => ({ sql: `t.company_id = $1 and t.status <> 'merged' and ((t.customer_id = $2::uuid and $2::uuid is not null) or (lower(t.contact_email) = $3::text and $3::text is not null) or (right(t.contact_phone, 10) = $4::text and $4::text <> ''))`,
    args: [l.company_id, l.customer_id, l.email, phone10(l.phone)] });
  const ticketFor = async (l: any, id: string) => { if (!uuidOk(id)) throw new Bad('No such ticket', 404); const v = visible(l);
    const t = (await db.query(`select t.* from hd_ticket t where ${v.sql} and t.id = $5`, [...v.args, id])).rows[0]; if (!t) throw new Bad('No such ticket', 404); return t; };
  const STATE: Record<string, string> = { new: 'Received', open: 'Being worked on', pending: 'Waiting for your reply', on_hold: 'On hold', resolved: 'Solved', closed: 'Closed' };

  // ---------- staff: portal and channel settings ----------
  app.get('/api/hd/portal', h(async (req) => { const c = companyOf(req); const s = await settings(c);
    const links = (await db.query(`select k.id, k.name, k.email, k.phone, l.name customer, to_char(k.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') made, to_char(k.last_seen_at at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') seen, k.revoked_at is not null revoked
      from hd_contact_link k left join ledger l on l.id = k.customer_id where k.company_id = $1 order by k.revoked_at nulls first, k.created_at desc limit 300`, [c])).rows;
    const inbound = (await db.query(`select i.id, i.channel, i.sender, i.subject, left(i.body, 200) body, i.outcome, i.note, t.number ticket, to_char(i.received_at at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') at
      from hd_inbound i left join hd_ticket t on t.id = i.ticket_id where i.company_id = $1 order by i.received_at desc limit 100`, [c])).rows;
    const mail = !!(await db.query(`select 1 from mail_setting where company_id = $1`, [c])).rowCount;
    return { csat_on: s.csat_on, site_url: s.site_url, public_key: s.public_key, help_url: s.public_key ? `#/help/${s.public_key}` : null, intake_set: !!s.intake_hash, email_replies: s.email_replies, portal_on: s.portal_on, mail_ready: mail, links, inbound }; }));
  app.put('/api/hd/portal', h(async (req) => { if (!ADMIN.includes(req.user?.role)) throw new Bad('Only the owner or accountant can change this', 403); const c = companyOf(req); await settings(c); const b: any = req.body || {};
    const site = typeof b.site_url === 'string' && /^https?:\/\/[^\s]{3,200}$/.test(b.site_url) ? b.site_url.replace(/#.*$/, '') : null;
    await db.query(`update hd_setting set portal_on = $2, email_replies = $3, csat_on = $4, site_url = coalesce($5, site_url), updated_at = now() where company_id = $1`, [c, b.portal_on !== false, !!b.email_replies, b.csat_on !== false, site]); return { ok: true }; }));
  app.post('/api/hd/portal/help-link', h(async (req) => { if (!ADMIN.includes(req.user?.role)) throw new Bad('Only the owner or accountant can change this', 403); const c = companyOf(req); await settings(c);
    const key = randomBytes(24).toString('base64url'); await db.query(`update hd_setting set public_key = $2 where company_id = $1`, [c, key]);
    await audit(db, req, 'hd_setting', c, 'update', null, { help_link: 'new' }); return { public_key: key, help_url: `#/help/${key}` }; }));
  app.post('/api/hd/portal/intake-key', h(async (req) => { if (!ADMIN.includes(req.user?.role)) throw new Bad('Only the owner or accountant can change this', 403); const c = companyOf(req); await settings(c);
    const key = randomBytes(24).toString('base64url'); await db.query(`update hd_setting set intake_hash = $2 where company_id = $1`, [c, hash(key)]);
    await audit(db, req, 'hd_setting', c, 'update', null, { intake_key: 'new' }); return { key, url: `/api/hd-portal/inbound/${key}` }; }));
  app.post('/api/hd/contact-links', h(async (req) => { const c = companyOf(req); if (!['owner', 'accountant', 'sales'].includes(req.user?.role) && !(await db.query(`select 1 from hd_team_member m join hd_team t on t.id = m.team_id where t.company_id = $1 and m.user_id = $2`, [c, req.user?.id])).rowCount) throw new Bad('Only helpdesk agents can make portal links', 403);
    const b: any = req.body || {}; let x: any = { name: str(b.name, 100), email: str(b.email, 120).toLowerCase() || null, phone: str(b.phone, 15) || null, customer_id: null };
    if (b.ticket_id) { const t = (await db.query(`select customer_id, contact_name, contact_email, contact_phone from hd_ticket where id = $1 and company_id = $2`, [uuidOk(b.ticket_id) ? b.ticket_id : null, c])).rows[0]; if (!t) throw new Bad('No such ticket');
      x = { name: x.name || t.contact_name || 'Customer', email: x.email || t.contact_email, phone: x.phone || t.contact_phone, customer_id: t.customer_id }; }
    if (b.customer_id) { const r = (await db.query(`select id, name from ledger where id = $1 and company_id = $2`, [uuidOk(b.customer_id) ? b.customer_id : null, c])).rows[0]; if (!r) throw new Bad('No such customer'); x.customer_id = r.id; x.name = x.name || r.name; }
    if (!x.name) throw new Bad('Give the contact name'); if (x.email && !EMAIL.test(x.email)) throw new Bad('That e-mail address does not look right');
    if (!x.customer_id && !x.email && !phone10(x.phone)) throw new Bad('Give the customer, or the contact\'s e-mail or mobile');
    const r = await newLink(c, x, req.user.id); await audit(db, req, 'hd_contact_link', r.id, 'insert', null, { name: x.name }); return r; }));
  app.post('/api/hd/contact-links/:id/revoke', h(async (req) => { const c = companyOf(req); if (!['owner', 'accountant', 'sales'].includes(req.user?.role)) throw new Bad('Your role cannot withdraw links', 403);
    const r = await db.query(`update hd_contact_link set revoked_at = now() where id = $1 and company_id = $2 and revoked_at is null`, [req.params.id, c]); if (!r.rowCount) throw new Bad('No such live link', 404);
    await audit(db, req, 'hd_contact_link', req.params.id, 'update', null, { revoked: true }); return { ok: true }; }));

  // ---------- outbound e-mail of replies ----------
  (app as any).hdMailReply = async (c: string, t: any, body: string) => {
    const s = await settings(c); if (!s.email_replies || !t.contact_email) return null;
    const cfg = (await db.query(`select * from mail_setting where company_id = $1`, [c])).rows[0];
    const subject = `[${t.number}] ${t.subject}`;
    if (!cfg) { await db.query(`insert into hd_outbound (ticket_id, to_addr, subject, status, error) values ($1,$2,$3,'failed','No mail server set up')`, [t.id, t.contact_email, subject]); return 'failed'; }
    try { await smtpSend(cfg, { to: [t.contact_email], subject, text: `${body}\n\n--\nReply to this e-mail keeping ${t.number} in the subject.` });
      await db.query(`insert into hd_outbound (ticket_id, to_addr, subject, status) values ($1,$2,$3,'sent')`, [t.id, t.contact_email, subject]); return 'sent';
    } catch (e: any) { await db.query(`insert into hd_outbound (ticket_id, to_addr, subject, status, error) values ($1,$2,$3,'failed',$4)`, [t.id, t.contact_email, subject, String(e?.message || e).slice(0, 300)]); return 'failed'; }
  };

  // ---------- HDK-06 satisfaction rating ----------
  /** On resolve: a one-ticket rating link, e-mailed (in the background) when e-mail replies are on. */
  (app as any).hdAskRating = async (cl: pg.PoolClient | pg.Pool, c: string, t: any) => {
    const s = await settings(c); if (!s.csat_on) return null;
    const token = randomBytes(24).toString('base64url'); await cl.query(`update hd_ticket set csat_token_hash = $2 where id = $1`, [t.id, hash(token)]);
    if (s.email_replies && t.contact_email) setTimeout(() => (app as any).hdMailReply(c, t, `Your ticket ${t.number} is resolved. How did we do? Rate us in one click: ${s.site_url || process.env.APP_URL || ''}#/rate/${token}\n\nIf it is not solved, just reply to this e-mail.`).catch(() => {}), 50);
    return token;
  };
  const rate = async (c: string, t: any, b: any, who: string) => {
    if (!['resolved', 'closed'].includes(t.status)) throw new Bad('You can rate a ticket once it is resolved', 409);
    if (t.resolved_at && Date.now() - new Date(t.resolved_at).getTime() > 30 * 86400000) throw new Bad('Ratings are taken for 30 days after a ticket is resolved', 409);
    const score = Number(b?.score); if (!Number.isInteger(score) || score < 1 || score > 5) throw new Bad('Pick 1 to 5 stars');
    const comment = str(b?.comment, 1000) || null;
    await db.query(`update hd_ticket set csat = $2, csat_comment = $3, csat_at = now() where id = $1`, [t.id, score, comment]);
    await db.query(`insert into hd_message (ticket_id, kind, body, author) values ($1,'system',$2,'Numera')`, [t.id, `${who} rated this ${score}/5${score <= 2 ? ' (unhappy: follow up)' : ''}${comment ? `: "${comment}"` : ''}`]);
    return { ok: true, score };
  };
  const byRating = async (token: string) => {
    if (!TOKEN.test(token || '')) throw new Bad('This rating link is not valid', 404);
    const t = (await db.query(`select t.*, c.name company from hd_ticket t join company c on c.id = t.company_id where t.csat_token_hash = $1`, [hash(token)])).rows[0];
    if (!t || !(await moduleOn(db, t.company_id, 'helpdesk'))) throw new Bad('This rating link is not valid', 404); return t;
  };
  app.get('/api/hd-portal/rate/:token', h(async (req) => { const t = await byRating(req.params.token);
    return { company: t.company, number: t.number, subject: t.subject, status: t.status, score: t.csat, comment: t.csat_comment }; }));
  app.post('/api/hd-portal/rate/:token', h(async (req) => { const t = await byRating(req.params.token); return rate(t.company_id, t, req.body, t.contact_name || 'The customer'); }));

  // ---------- intake from e-mail and WhatsApp providers ----------
  app.post('/api/hd-portal/inbound/:key', h(async (req) => {
    const key = String(req.params.key || ''); if (!TOKEN.test(key)) throw new Bad('Unknown intake key', 404);
    const s = (await db.query(`select * from hd_setting where intake_hash = $1`, [hash(key)])).rows[0]; if (!s) throw new Bad('Unknown intake key', 404);
    if (!(await moduleOn(db, s.company_id, 'helpdesk'))) throw new Bad('Helpdesk is not switched on for this company', 403);
    const c = s.company_id; const b: any = req.body || {};
    const channel = b.channel === 'whatsapp' ? 'whatsapp' : 'email';
    const sender = channel === 'email' ? addrOf(b.from || b.sender || '') : phone10(b.from || b.phone || '');
    const subject = str(b.subject, 200); const text = str(b.text ?? b['body-plain'] ?? b.body ?? '', 8000);
    const log = async (outcome: string, ticket: string | null, note: string | null) => { await db.query(`insert into hd_inbound (company_id, channel, sender, subject, body, ticket_id, outcome, note) values ($1,$2,$3,$4,$5,$6,$7,$8)`, [c, channel, sender || '?', subject || null, text || '(empty)', ticket, outcome, note]); };
    if (channel === 'email' ? !EMAIL.test(sender) : sender.length !== 10) { await log('ignored', null, 'Sender not readable'); throw new Bad('Sender not readable'); }
    if (!text && !subject) { await log('ignored', null, 'Empty message'); return { outcome: 'ignored' }; }
    // a reply to an existing ticket: by quoted number (e-mail) or the contact's latest open ticket (WhatsApp), only from that ticket's contact
    let t: any = null;
    if (channel === 'email') { const n = quotedNumber(subject, s.prefix); if (n) t = (await db.query(`select * from hd_ticket where company_id = $1 and number = $2 and lower(contact_email) = $3 and status <> 'closed'`, [c, n, sender])).rows[0]; }
    else t = (await db.query(`select * from hd_ticket where company_id = $1 and right(contact_phone, 10) = $2 and status in ('new','open','pending','on_hold','resolved') and updated_at > now() - interval '7 days' order by updated_at desc limit 1`, [c, sender])).rows[0];
    if (t) { await desk().say(c, t, text || subject, str(b.name, 100) || t.contact_name || sender); await log('reply', t.id, null); return { outcome: 'reply', ticket: t.number }; }
    const r = await desk().create({ headers: {} }, c, { subject: subject || text.split('\n')[0].slice(0, 120) || 'WhatsApp message', description: text || null, channel, contact_name: str(b.name, 100) || null,
      contact_email: channel === 'email' ? sender : null, contact_phone: channel === 'whatsapp' ? sender : null }, { id: null, name: 'Intake' });
    await log('new', r.id, null); return { outcome: 'new', ticket: r.number };
  }));

  // ---------- public help centre ----------
  const articles = async (c: string, q: string, limit = 20) => {
    const all = (await db.query(`select a.id, a.title, a.body, a.tags, a.views, a.helpful, a.not_helpful, k.name category, to_char(a.updated_at at time zone 'Asia/Kolkata','YYYY-MM-DD') updated
      from hd_kb_article a left join hd_kb_category k on k.id = a.category_id where a.company_id = $1 and a.status = 'published' and a.visibility = 'public' order by k.sort nulls last, k.name, a.title`, [c])).rows;
    const ws = words(q); if (!ws.length) return all.slice(0, 200).map((a: any) => ({ ...a, body: undefined, intro: a.body.slice(0, 160) }));
    return all.map((a: any) => ({ a, s: kbScore(a, ws) })).filter(x => x.s > 0).sort((x, y) => y.s - x.s).slice(0, limit).map(({ a }) => ({ ...a, body: undefined, intro: a.body.slice(0, 160) }));
  };
  app.get('/api/hd-portal/p/:key', h(async (req) => { const s = await byKey(req.params.key);
    const cats = (await db.query(`select k.name, count(a.id)::int n from hd_kb_category k join hd_kb_article a on a.category_id = k.id and a.status = 'published' and a.visibility = 'public' where k.company_id = $1 group by k.id order by k.sort, k.name`, [s.company_id])).rows;
    return { company: s.company, categories: cats }; }));
  app.get('/api/hd-portal/p/:key/kb', h(async (req) => { const s = await byKey(req.params.key); return articles(s.company_id, str(req.query?.q, 200)); }));
  app.get('/api/hd-portal/p/:key/kb/:id', h(async (req) => { const s = await byKey(req.params.key); if (!uuidOk(req.params.id)) throw new Bad('No such article', 404);
    const a = (await db.query(`update hd_kb_article set views = views + 1 where id = $1 and company_id = $2 and status = 'published' and visibility = 'public'
      returning id, title, body, tags, helpful, to_char(updated_at at time zone 'Asia/Kolkata','YYYY-MM-DD') updated`, [req.params.id, s.company_id])).rows[0];
    if (!a) throw new Bad('No such article', 404); return a; }));
  app.post('/api/hd-portal/p/:key/kb/:id/vote', h(async (req) => { const s = await byKey(req.params.key); if (!uuidOk(req.params.id)) throw new Bad('No such article', 404);
    const col = req.body?.helpful ? 'helpful' : 'not_helpful';
    const r = await db.query(`update hd_kb_article set ${col} = ${col} + 1 where id = $1 and company_id = $2 and status = 'published' and visibility = 'public'`, [req.params.id, s.company_id]); if (!r.rowCount) throw new Bad('No such article', 404); return { ok: true }; }));
  app.post('/api/hd-portal/p/:key/tickets', h(async (req) => { const s = await byKey(req.params.key); const b: any = req.body || {};
    const name = str(b.name, 100); if (!name) throw new Bad('Give your name');
    const email = str(b.email, 120).toLowerCase(); const phone = str(b.phone, 15);
    if (!EMAIL.test(email) && phone10(phone).length !== 10) throw new Bad('Give your e-mail or a 10-digit mobile so we can reply');
    if (email && !EMAIL.test(email)) throw new Bad('That e-mail address does not look right');
    if (str(b.website, 100)) throw new Bad('Not accepted');          // hidden field: bots fill it
    const recent = (await db.query(`select count(*)::int n from hd_ticket where company_id = $1 and channel = 'web' and created_at > now() - interval '1 hour' and (lower(contact_email) = $2 or right(contact_phone,10) = $3)`, [s.company_id, email || '-', phone10(phone) || '-'])).rows[0].n;
    if (recent >= 5) throw new Bad('Too many tickets in the last hour: we have your earlier ones', 429);
    const r = await desk().create({ headers: {} }, s.company_id, { subject: b.subject, description: b.description, channel: 'web', contact_name: name, contact_email: email || null, contact_phone: phone || null,
      category: str(b.category, 60) || null }, { id: null, name });
    const t = (await db.query(`select customer_id from hd_ticket where id = $1`, [r.id])).rows[0];
    const link = await newLink(s.company_id, { customer_id: t.customer_id, name, email: email || null, phone: phone || null }, null);
    return { number: r.number, link: link.url, token: link.token }; }));

  // ---------- the contact's own page ----------
  app.get('/api/hd-portal/me/:token', h(async (req) => { const l = await linkOf(req.params.token); const v = visible(l);
    const tickets = (await db.query(`select t.id, t.number, t.subject, t.status, to_char(t.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') opened, to_char(t.updated_at at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') updated
      from hd_ticket t where ${v.sql} order by (t.status in ('resolved','closed')), t.updated_at desc limit 200`, v.args)).rows.map((t: any) => ({ ...t, state: STATE[t.status] || t.status }));
    return { company: l.company, name: l.name, help_key: l.public_key, tickets }; }));
  app.get('/api/hd-portal/me/:token/tickets/:id', h(async (req) => { const l = await linkOf(req.params.token); const t = await ticketFor(l, req.params.id);
    const messages = (await db.query(`select m.kind, m.body, case when m.kind = 'reply' then coalesce(u.name, 'Support') else coalesce(m.author, 'You') end author, to_char(m.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') at
      from hd_message m left join app_user u on u.id = m.user_id where m.ticket_id = $1 and m.kind in ('reply','customer') order by m.created_at, m.id`, [t.id])).rows;
    return { id: t.id, number: t.number, subject: t.subject, status: t.status, state: STATE[t.status] || t.status, rating: t.csat ?? null, rating_comment: t.csat_comment ?? null, messages }; }));
  app.post('/api/hd-portal/me/:token/tickets/:id/rate', h(async (req) => { const l = await linkOf(req.params.token); const t = await ticketFor(l, req.params.id); return rate(l.company_id, t, req.body, l.name); }));
  app.post('/api/hd-portal/me/:token/tickets', h(async (req) => { const l = await linkOf(req.params.token); const b: any = req.body || {};
    const r = await desk().create({ headers: {} }, l.company_id, { subject: b.subject, description: b.description, channel: 'portal', customer_id: l.customer_id, contact_name: l.name, contact_email: l.email, contact_phone: l.phone }, { id: null, name: l.name });
    return { id: r.id, number: r.number }; }));
  app.post('/api/hd-portal/me/:token/tickets/:id/reply', h(async (req) => { const l = await linkOf(req.params.token); const t = await ticketFor(l, req.params.id);
    const body = str(req.body?.body, 8000); if (!body) throw new Bad('Write your message'); if (t.status === 'closed') throw new Bad('This ticket is closed: raise a new one', 409);
    await desk().say(l.company_id, t, body, l.name); return { ok: true }; }));
  app.post('/api/hd-portal/me/:token/tickets/:id/solved', h(async (req) => { const l = await linkOf(req.params.token); const t = await ticketFor(l, req.params.id);
    if (!['new', 'open', 'pending', 'on_hold'].includes(t.status)) throw new Bad('This ticket is already solved or closed', 409);
    await (app as any).hdSetStatus(db, l.company_id, t, 'resolved');
    await db.query(`insert into hd_message (ticket_id, kind, body, author) values ($1,'system',$2,'Numera')`, [t.id, `${l.name} marked it solved on the portal`]); return { ok: true }; }));

  // ---------- staff: knowledge base ----------
  const mustWriter = async (req: any) => { const c = companyOf(req);
    if (['owner', 'accountant', 'sales'].includes(req.user?.role)) return;
    if (!(await db.query(`select 1 from hd_team_member m join hd_team t on t.id = m.team_id where t.company_id = $1 and m.user_id = $2`, [c, req.user?.id])).rowCount) throw new Bad('Only helpdesk agents can write articles', 403); };
  app.get('/api/hd/kb/categories', h(async (req) => (await db.query(`select k.id, k.name, k.sort, (select count(*)::int from hd_kb_article a where a.category_id = k.id) articles from hd_kb_category k where k.company_id = $1 order by k.sort, k.name`, [companyOf(req)])).rows));
  app.post('/api/hd/kb/categories', h(async (req) => { await mustWriter(req); const name = str(req.body?.name, 60); if (!name) throw new Bad('Name the category');
    return { id: (await db.query(`insert into hd_kb_category (company_id, name, sort) values ($1,$2,$3) returning id`, [companyOf(req), name, Number(req.body?.sort) || 0])).rows[0].id }; }));
  app.put('/api/hd/kb/categories/:id', h(async (req) => { await mustWriter(req); const name = str(req.body?.name, 60); if (!name) throw new Bad('Name the category');
    const r = await db.query(`update hd_kb_category set name = $3, sort = $4 where id = $1 and company_id = $2`, [req.params.id, companyOf(req), name, Number(req.body?.sort) || 0]); if (!r.rowCount) throw new Bad('No such category', 404); return { ok: true }; }));
  app.delete('/api/hd/kb/categories/:id', h(async (req) => { await mustWriter(req); await db.query(`delete from hd_kb_category where id = $1 and company_id = $2`, [req.params.id, companyOf(req)]); return { ok: true }; }));
  app.get('/api/hd/kb/articles', h(async (req) => { const c = companyOf(req); const q = str(req.query?.q, 200);
    const all = (await db.query(`select a.id, a.title, a.body, a.status, a.visibility, a.tags, a.category_id, k.name category, a.views, a.helpful, a.not_helpful, u.name updated_by, to_char(a.updated_at at time zone 'Asia/Kolkata','YYYY-MM-DD') updated
      from hd_kb_article a left join hd_kb_category k on k.id = a.category_id left join app_user u on u.id = a.updated_by where a.company_id = $1 order by k.sort nulls last, k.name, a.title`, [c])).rows;
    const ws = words(q); return ws.length ? all.map((a: any) => ({ a, s: kbScore(a, ws) })).filter(x => x.s > 0).sort((x, y) => y.s - x.s).map(x => x.a) : all; }));
  const cleanArticle = async (req: any) => { const c = companyOf(req); const b: any = req.body || {};
    const title = str(b.title, 160), body = str(b.body, 20000); if (!title) throw new Bad('Give the article a title'); if (body.length < 10) throw new Bad('Write the article');
    let cat = null; if (b.category_id) { cat = (await db.query(`select id from hd_kb_category where id = $1 and company_id = $2`, [uuidOk(b.category_id) ? b.category_id : null, c])).rows[0]; if (!cat) throw new Bad('No such category'); }
    return { c, title, body, cat: cat?.id ?? null, status: b.status === 'published' ? 'published' : 'draft', vis: b.visibility === 'internal' ? 'internal' : 'public',
      tags: (Array.isArray(b.tags) ? b.tags : String(b.tags || '').split(',')).map((x: any) => str(x, 30).toLowerCase()).filter(Boolean).slice(0, 10) }; };
  app.post('/api/hd/kb/articles', h(async (req) => { await mustWriter(req); const a = await cleanArticle(req);
    const id = (await db.query(`insert into hd_kb_article (company_id, category_id, title, body, status, visibility, tags, created_by, updated_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$8) returning id`, [a.c, a.cat, a.title, a.body, a.status, a.vis, a.tags, req.user.id])).rows[0].id;
    await audit(db, req, 'hd_kb_article', id, 'insert', null, { title: a.title, status: a.status }); return { id }; }));
  app.put('/api/hd/kb/articles/:id', h(async (req) => { await mustWriter(req); const a = await cleanArticle(req);
    const r = await db.query(`update hd_kb_article set category_id=$3, title=$4, body=$5, status=$6, visibility=$7, tags=$8, updated_by=$9, updated_at=now() where id=$1 and company_id=$2`, [req.params.id, a.c, a.cat, a.title, a.body, a.status, a.vis, a.tags, req.user.id]);
    if (!r.rowCount) throw new Bad('No such article', 404); await audit(db, req, 'hd_kb_article', req.params.id, 'update', null, { title: a.title, status: a.status }); return { ok: true }; }));
  app.delete('/api/hd/kb/articles/:id', h(async (req) => { await mustWriter(req); const r = await db.query(`delete from hd_kb_article where id = $1 and company_id = $2`, [req.params.id, companyOf(req)]); if (!r.rowCount) throw new Bad('No such article', 404);
    await audit(db, req, 'hd_kb_article', req.params.id, 'delete', null, null); return { ok: true }; }));
  /** Published articles (public and internal) that fit a ticket's subject and first message. */
  app.get('/api/hd/kb/suggest', h(async (req) => { const c = companyOf(req); const id = String(req.query?.ticket || '');
    const t = uuidOk(id) ? (await db.query(`select subject, description, tags from hd_ticket where id = $1 and company_id = $2`, [id, c])).rows[0] : null; if (!t) throw new Bad('No such ticket', 404);
    const ws = words(`${t.subject} ${t.description || ''} ${(t.tags || []).join(' ')}`);
    const all = (await db.query(`select id, title, body, tags, visibility from hd_kb_article where company_id = $1 and status = 'published'`, [c])).rows;
    return all.map((a: any) => ({ a, s: kbScore(a, ws) })).filter(x => x.s >= 3).sort((x, y) => y.s - x.s).slice(0, 5).map(({ a }) => ({ id: a.id, title: a.title, visibility: a.visibility, body: a.body })); }));
}
