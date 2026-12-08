// WA-05 Team inbox and WA-06 routing / customer 360, WA-03 opt-in list. One conversation per mobile; replies are free
// text inside the 24-hour window, else an approved template. A chat can be assigned, labelled, noted, resolved, turned
// into a helpdesk ticket or a CRM lead, and linked to the customer in the books.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str } from '../routes/common.ts';
import { moduleOn } from '../lib/console.ts';
import { isUuid, normPhone, setConsent, showPhone } from '../mkt/common.ts';
import { contactFor, convFor, waSend } from './service.ts';
import { windowLeft, windowOpen } from './common.ts';
import { addLead, balanceOf, customers, invoicesOf, openOrdersOf } from './erp.ts';

const AGENTS = ['owner', 'accountant', 'sales'];
const mustAgent = (req: any) => { if (!AGENTS.includes(req.user?.role || '')) throw new Bad('Your role can view but not answer chats', 403); };

export function registerWaInbox(app: FastifyInstance, db: pg.Pool) {
  const convOf = async (c: string, id: string) => { if (!isUuid(id)) throw new Bad('No such chat', 404);
    const k = (await db.query(`select * from wa_conversation where id = $1 and company_id = $2`, [id, c])).rows[0]; if (!k) throw new Bad('No such chat', 404); return k; };

  app.get('/api/wa/conversations', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    const rows = (await db.query(`select k.id, k.phone, k.name, k.status, k.labels, k.unread, k.last_text, k.last_in_at, k.assigned_to, u.name assigned, l.name customer, k.ticket_id is not null has_ticket, k.lead_id is not null has_lead,
        to_char(k.last_msg_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, m.consent_whatsapp consent
      from wa_conversation k left join app_user u on u.id = k.assigned_to left join ledger l on l.id = k.ledger_id left join mkt_contact m on m.id = k.contact_id
      where k.company_id = $1 and ($2 = 'all' or k.status = $2) and ($3::bool is not true or k.assigned_to = $4) and ($5::bool is not true or k.assigned_to is null) and ($6 = '' or $6 = any(k.labels))
        and ($7 = '' or k.name ilike '%' || $7 || '%' or k.phone like '%' || regexp_replace($7, '\\D', '', 'g') || '%' or l.name ilike '%' || $7 || '%')
      order by k.last_msg_at desc limit 300`, [c, ['open', 'resolved'].includes(q.status) ? q.status : 'all', q.mine === '1', req.user.id, q.unassigned === '1', str(q.label, 40), str(q.q, 60)])).rows;
    const counts = (await db.query(`select count(*) filter (where status = 'open')::int open, count(*) filter (where status = 'open' and assigned_to is null)::int unassigned, count(*) filter (where status = 'open' and assigned_to = $2)::int mine,
      coalesce(sum(unread) filter (where status = 'open'), 0)::int unread from wa_conversation where company_id = $1`, [c, req.user.id])).rows[0];
    const labels = (await db.query(`select l, count(*)::int n from wa_conversation, unnest(labels) l where company_id = $1 group by l order by l`, [c])).rows;
    return { rows: rows.map((r: any) => ({ ...r, phone_show: showPhone(r.phone), window: windowOpen(r.last_in_at), last_in_at: undefined })), counts, labels }; }));

  app.get('/api/wa/conversations/:id', h(async (req) => { const c = companyOf(req); const k = await convOf(c, req.params.id);
    if (k.unread) await db.query(`update wa_conversation set unread = 0 where id = $1`, [k.id]);
    const msgs = (await db.query(`select m.id, m.dir, m.kind, m.body, m.media, m.purpose, m.category, m.status, m.error, m.cost_inr::float cost, m.free, m.by_bot, u.name by, t.name template,
        to_char(m.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at from wa_message m left join app_user u on u.id = m.by_user left join mkt_template t on t.id = m.template_id
      where m.conversation_id = $1 order by m.created_at desc limit 200`, [k.id])).rows.reverse();
    const contact = k.contact_id ? (await db.query(`select id, name, consent_whatsapp, tags from mkt_contact where id = $1`, [k.contact_id])).rows[0] : null;
    let customer: any = null;
    if (k.ledger_id) { const l = (await db.query(`select id, name, gstin from ledger where id = $1`, [k.ledger_id])).rows[0];
      customer = { ...l, balance: await balanceOf(db, k.ledger_id), invoices: await invoicesOf(db, c, k.ledger_id, 5), orders: await openOrdersOf(db, c, k.ledger_id) }; }
    const employee = k.employee_id ? (await db.query(`select id, code, name, department from employee where id = $1`, [k.employee_id])).rows[0] : null;
    const ticket = k.ticket_id && await moduleOn(db, c, 'helpdesk') ? (await db.query(`select id, number, status, subject from hd_ticket where id = $1`, [k.ticket_id])).rows[0] ?? null : null;
    const lead = k.lead_id ? (await db.query(`select id, name, stage from lead where id = $1`, [k.lead_id])).rows[0] ?? null : null;
    const orders = (await db.query(`select id, number, total::float total, status from wa_order where conversation_id = $1 order by created_at desc limit 5`, [k.id])).rows;
    const pays = (await db.query(`select id, amount::float amount, status, note from wa_pay_link where conversation_id = $1 order by created_at desc limit 5`, [k.id])).rows;
    return { ...k, phone_show: showPhone(k.phone), window: windowOpen(k.last_in_at), window_hours: windowLeft(k.last_in_at), messages: msgs, contact, customer, employee, ticket, lead, orders, pays,
      helpdesk_on: await moduleOn(db, c, 'helpdesk'), crm_on: await moduleOn(db, c, 'crm') }; }));

  /** Reply: free text inside the window, or a template (with values) any time. */
  app.post('/api/wa/conversations/:id/reply', h(async (req) => { mustAgent(req); const c = companyOf(req); const k = await convOf(c, req.params.id); const b: any = req.body || {};
    const text = str(b.text, 4096); if (!text && !b.template_id) throw new Bad('Write the reply or choose a template');
    const values: Record<string, string> = {}; for (const [x, v] of Object.entries(b.values ?? {})) values[x] = str(v, 200);
    const r = await waSend(db, { company: c, to: k.phone, purpose: b.template_id ? 'chat_template' : 'chat', text: b.template_id ? null : text, template_id: b.template_id || null, values, by: req.user.id });
    if (r.status === 'sent' && !k.assigned_to) await db.query(`update wa_conversation set assigned_to = $2 where id = $1`, [k.id, req.user.id]);
    return r; }));
  app.post('/api/wa/conversations/:id/note', h(async (req) => { mustAgent(req); const c = companyOf(req); const k = await convOf(c, req.params.id);
    const text = str(req.body?.text, 2000); if (!text) throw new Bad('Write the note');
    await db.query(`insert into wa_message (company_id, conversation_id, dir, kind, body, status, purpose, by_user) values ($1,$2,'note','note',$3,'received','note',$4)`, [c, k.id, text, req.user.id]); return { ok: true }; }));
  app.put('/api/wa/conversations/:id', h(async (req) => { mustAgent(req); const c = companyOf(req); const k = await convOf(c, req.params.id); const b: any = req.body || {};
    const assigned = b.assigned_to === null || b.assigned_to === '' ? null : isUuid(b.assigned_to) ? b.assigned_to : k.assigned_to;
    if (assigned && !(await db.query(`select 1 from user_company where user_id = $1 and company_id = $2`, [assigned, c])).rows[0]) throw new Bad('Choose a user of this company');
    const labels = Array.isArray(b.labels) ? [...new Set(b.labels.map((x: any) => str(x, 30).toLowerCase()).filter(Boolean))].slice(0, 10) : k.labels;
    const status = ['open', 'resolved'].includes(b.status) ? b.status : k.status;
    const ledger = b.ledger_id === null ? null : isUuid(b.ledger_id) ? b.ledger_id : k.ledger_id;
    if (ledger && ledger !== k.ledger_id && !(await db.query(`select 1 from ledger where id = $1 and company_id = $2`, [ledger, c])).rows[0]) throw new Bad('Choose a customer');
    await db.query(`update wa_conversation set assigned_to = $2, labels = $3, status = $4, name = $5, ledger_id = $6 where id = $1`, [k.id, assigned, labels, status, str(b.name, 100) || k.name, ledger]);
    if (status !== k.status || assigned !== k.assigned_to) await db.query(`insert into wa_message (company_id, conversation_id, dir, kind, body, status, purpose, by_user) values ($1,$2,'note','system',$3,'received','system',$4)`,
      [c, k.id, status !== k.status ? (status === 'resolved' ? 'Marked resolved' : 'Opened again') : assigned ? 'Assigned to ' + ((await db.query(`select name from app_user where id = $1`, [assigned])).rows[0]?.name ?? '') : 'Unassigned', req.user.id]);
    await audit(db, req, 'wa_conversation', k.id, 'update', { status: k.status, assigned_to: k.assigned_to }, { status, assigned_to: assigned, labels }); return { ok: true }; }));

  /** WA-06 a helpdesk ticket from this chat; agent replies on the ticket go back on WhatsApp. */
  app.post('/api/wa/conversations/:id/ticket', h(async (req) => { mustAgent(req); const c = companyOf(req); const k = await convOf(c, req.params.id);
    if (!(await moduleOn(db, c, 'helpdesk')) || !(app as any).hdCreateTicket) throw new Bad('Helpdesk is not switched on for this company', 409);
    if (k.ticket_id && (await db.query(`select 1 from hd_ticket where id = $1 and status not in ('closed','merged')`, [k.ticket_id])).rows[0]) throw new Bad('This chat already has an open ticket', 409);
    const last = (await db.query(`select string_agg(body, E'\n' order by created_at) t from (select body, created_at from wa_message where conversation_id = $1 and dir = 'in' order by created_at desc limit 5) x`, [k.id])).rows[0].t || '';
    const subject = str(req.body?.subject, 200) || last.split('\n')[0].slice(0, 120) || 'WhatsApp chat';
    const r = await (app as any).hdCreateTicket(req, c, { subject, description: last || subject, channel: 'whatsapp', contact_name: k.name, contact_phone: k.phone.slice(-10), customer_id: k.ledger_id ?? undefined }, { id: req.user.id, name: 'WhatsApp' });
    await db.query(`update wa_conversation set ticket_id = $2 where id = $1`, [k.id, r.id]);
    await db.query(`insert into wa_message (company_id, conversation_id, dir, kind, body, status, purpose, by_user) values ($1,$2,'note','system',$3,'received','system',$4)`, [c, k.id, `Ticket ${r.number} opened`, req.user.id]);
    return { id: r.id, number: r.number }; }));
  app.post('/api/wa/conversations/:id/lead', h(async (req) => { mustAgent(req); const c = companyOf(req); const k = await convOf(c, req.params.id);
    if (!(await moduleOn(db, c, 'crm'))) throw new Bad('CRM is not switched on for this company', 409);
    if (k.lead_id) throw new Bad('This chat already has a lead', 409);
    const id = await addLead(db, c, str(req.body?.name, 100) || k.name || '+' + k.phone, k.phone, str(req.body?.need, 500) || k.last_text || '');
    await db.query(`update wa_conversation set lead_id = $2 where id = $1`, [k.id, id]);
    await db.query(`insert into wa_message (company_id, conversation_id, dir, kind, body, status, purpose, by_user) values ($1,$2,'note','system','Lead added in CRM','received','system',$3)`, [c, k.id, req.user.id]);
    return { id }; }));
  /** Start a chat with someone who has not written: a template only (WhatsApp's rule). */
  app.post('/api/wa/conversations', h(async (req) => { mustAgent(req); const c = companyOf(req); const b: any = req.body || {};
    const phone = normPhone(b.phone); if (!phone) throw new Bad('Give a valid mobile number');
    if (!b.template_id) throw new Bad('Choose an approved template: WhatsApp allows only templates to start a chat');
    const values: Record<string, string> = {}; for (const [x, v] of Object.entries(b.values ?? {})) values[x] = str(v, 200);
    return waSend(db, { company: c, to: phone, name: str(b.name, 100) || null, purpose: 'chat_template', template_id: b.template_id, values, ledger_id: isUuid(b.ledger_id) ? b.ledger_id : null, by: req.user.id }); }));
  app.get('/api/wa/people', h(async (req) => { const c = companyOf(req);
    return { users: (await db.query(`select u.id, u.name from app_user u join user_company uc on uc.user_id = u.id where uc.company_id = $1 order by u.name`, [c])).rows, customers: await customers(db, c, str((req.query as any)?.q, 60)) }; }));

  // ---------- WA-03 opt-in and opt-out ----------
  app.get('/api/wa/contacts', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    const rows = (await db.query(`select m.id, m.name, m.firm, m.phone, m.consent_whatsapp consent, m.source, m.tags, to_char(m.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') added,
        (select to_char(max(g.at) at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') || ' · ' || max(g.source) from mkt_consent_log g where g.contact_id = m.id and g.channel = 'whatsapp') last_change
      from mkt_contact m where m.company_id = $1 and m.phone is not null and ($2 = '' or m.consent_whatsapp = $2) and ($3 = '' or m.name ilike '%' || $3 || '%' or m.phone like '%' || regexp_replace($3, '\\D', '', 'g') || '%')
      order by m.name limit 500`, [c, ['yes', 'no', 'unknown'].includes(q.consent) ? q.consent : '', str(q.q, 60)])).rows.map((r: any) => ({ ...r, phone_show: showPhone(r.phone) }));
    const sum = (await db.query(`select count(*) filter (where consent_whatsapp = 'yes')::int yes, count(*) filter (where consent_whatsapp = 'no')::int no, count(*) filter (where consent_whatsapp = 'unknown')::int unknown from mkt_contact where company_id = $1 and phone is not null`, [c])).rows[0];
    return { rows, sum }; }));
  app.post('/api/wa/contacts', h(async (req) => { mustAgent(req); const c = companyOf(req); const b: any = req.body || {};
    const phone = normPhone(b.phone); if (!phone) throw new Bad('Give a valid mobile number'); const name = str(b.name, 100); if (!name) throw new Bad('Give the name');
    const k = await contactFor(db, c, phone, name, 'manual');
    if (b.consent === 'yes') { const proof = str(b.proof, 200); if (!proof) throw new Bad('Say how they agreed (for example: signed form at counter, 8 Dec)'); await setConsent(db, c, k, 'whatsapp', 'yes', 'staff', proof, req.user.id); }
    return { id: k.id }; }));
  app.post('/api/wa/contacts/:id/consent', h(async (req) => { mustAgent(req); const c = companyOf(req); if (!isUuid(req.params.id)) throw new Bad('No such contact', 404); const b: any = req.body || {};
    const k = (await db.query(`select * from mkt_contact where id = $1 and company_id = $2`, [req.params.id, c])).rows[0]; if (!k) throw new Bad('No such contact', 404);
    if (!['yes', 'no', 'unknown'].includes(b.value)) throw new Bad('Choose agreed, opted out or not asked');
    const proof = str(b.proof, 200); if (b.value === 'yes' && !proof) throw new Bad('Say how they agreed (proof is needed for WhatsApp opt-in)');
    const changed = await setConsent(db, c, k, 'whatsapp', b.value, 'staff', proof || null, req.user.id);
    await audit(db, req, 'mkt_contact', k.id, 'update', null, { consent_whatsapp: b.value }); return { changed }; }));
  app.get('/api/wa/consent-log', h(async (req) => (await db.query(`select g.address, g.value, g.source, g.proof, u.name by, m.name, to_char(g.at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at
    from mkt_consent_log g left join mkt_contact m on m.id = g.contact_id left join app_user u on u.id = g.by_user where g.company_id = $1 and g.channel = 'whatsapp' order by g.at desc limit 300`, [companyOf(req)])).rows));
  /** The opt-in link and QR for the counter, website and invoices: opens WhatsApp with START typed in. */
  app.get('/api/wa/optin-link', h(async (req) => { const c = companyOf(req);
    const n = (await db.query(`select n.display_phone, p.config from mkt_provider p left join wa_number n on n.provider_id = p.id where p.company_id = $1 and p.channel = 'whatsapp' and p.active order by p.is_default desc limit 1`, [c])).rows[0];
    const digits = String(n?.display_phone ?? n?.config?.source ?? '').replace(/\D/g, '');
    return { number: digits || null, link: digits ? `https://wa.me/${digits}?text=${encodeURIComponent('START')}` : null,
      note: digits ? 'Customers who send START are opted in, with the time kept as proof. STOP opts them out.' : 'Check your WhatsApp number in WhatsApp Setup (Check Connection) to make the link.' }; }));
}
