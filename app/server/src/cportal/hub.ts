// CPT-07 One place for the customer's other dealings, in the same sign-in, each only while its module is on:
// subscriptions (SUB-09 self-service) and rental hires (RNT-08) through the session's own portal link (the browser never sees
// the token: /api/cp/via/<subs|rent>/... passes the call on with it), and helpdesk tickets of this customer (raise, read the
// replies, answer, mark solved) through the helpdesk's own functions. Internal notes are never shown.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, h, str } from '../routes/common.ts';
import { moduleOn } from '../lib/console.ts';
import { cpOf, cpLog, isUuid } from './core.ts';

const VIA: Record<string, { module: string; base: string }> = { subs: { module: 'subscriptions', base: '/api/subs-portal/v/' }, rent: { module: 'rental', base: '/api/rent-pub/v/' } };
const REST = /^(|\/request|\/request\/[0-9a-f-]{36}\/withdraw)$/i;
const STATE: Record<string, string> = { new: 'Received', open: 'Being worked on', pending: 'Waiting for your reply', on_hold: 'On hold', resolved: 'Solved', closed: 'Closed' };

export function registerCpHub(app: FastifyInstance, db: pg.Pool) {
  const via = async (req: any, reply: any) => {
    const v = await cpOf(req); const t = VIA[req.params.mod]; if (!t) throw new Bad('Not found', 404);
    const rest = req.params['*'] ? '/' + req.params['*'] : ''; if (!REST.test(rest)) throw new Bad('Not found', 404);
    if (!(await moduleOn(db, v.company_id, t.module))) throw new Bad('Not shown here', 404);
    const x = await app.inject({ method: req.method, url: t.base + v.token + rest, payload: req.method === 'POST' ? req.body ?? {} : undefined });
    if (req.method === 'POST' && x.statusCode === 200) await cpLog(v, req.params.mod + '_request', rest || null);
    reply.code(x.statusCode).header('content-type', 'application/json'); return x.body;
  };
  app.get('/api/cp/via/:mod', h(via)); app.get('/api/cp/via/:mod/*', h(via)); app.post('/api/cp/via/:mod/*', h(via));

  // ---------- helpdesk tickets of this customer ----------
  const desk = () => ({ create: (app as any).hdCreateTicket, say: (app as any).hdCustomerSays, status: (app as any).hdSetStatus });
  const on = async (v: any) => { if (!(await moduleOn(db, v.company_id, 'helpdesk')) || !desk().create) throw new Bad('Support tickets are not shown here', 404); };
  const ticketOf = async (v: any, id: unknown) => { const t = isUuid(id) ? (await db.query(`select * from hd_ticket where id = $1 and company_id = $2 and customer_id = $3 and status <> 'merged'`, [id, v.company_id, v.ledger_id])).rows[0] : null;
    if (!t) throw new Bad('No such ticket', 404); return t; };
  app.get('/api/cp/tickets', h(async (req) => { const v = await cpOf(req); await on(v);
    return (await db.query(`select t.id, t.number, t.subject, t.status, t.priority, to_char(t.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') opened, to_char(t.updated_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') updated
      from hd_ticket t where t.company_id = $1 and t.customer_id = $2 and t.status <> 'merged' order by (t.status in ('resolved','closed')), t.updated_at desc limit 200`, [v.company_id, v.ledger_id])).rows.map((t: any) => ({ ...t, state: STATE[t.status] ?? t.status })); }));
  app.get('/api/cp/tickets/:id', h(async (req) => { const v = await cpOf(req); await on(v); const t = await ticketOf(v, req.params.id);
    const messages = (await db.query(`select m.kind, m.body, case when m.kind = 'reply' then coalesce(u.name, 'Support') else coalesce(m.author, 'You') end author, to_char(m.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at
      from hd_message m left join app_user u on u.id = m.user_id where m.ticket_id = $1 and m.kind in ('reply','customer') order by m.created_at, m.id`, [t.id])).rows;
    return { id: t.id, number: t.number, subject: t.subject, status: t.status, state: STATE[t.status] ?? t.status, messages }; }));
  app.post('/api/cp/tickets', h(async (req) => { const v = await cpOf(req); await on(v); const b: any = req.body || {};
    const subject = str(b.subject, 200), description = str(b.description, 8000); if (subject.length < 3) throw new Bad('Give a short subject'); if (!description) throw new Bad('Describe the problem');
    if ((await db.query(`select count(*)::int n from hd_ticket where company_id = $1 and customer_id = $2 and created_at > now() - interval '1 hour'`, [v.company_id, v.ledger_id])).rows[0].n >= 10) throw new Bad('Too many tickets in an hour; please call us', 429);
    const phone = (await db.query(`select phone from cp_login where id = $1`, [v.login_id])).rows[0]?.phone ?? null;
    const r = await desk().create({ headers: {} }, v.company_id, { subject, description, channel: 'portal', customer_id: v.ledger_id, contact_name: v.name, contact_email: v.email, contact_phone: phone }, { id: null, name: v.name });
    await cpLog(v, 'ticket', r.number); return { id: r.id, number: r.number }; }));
  app.post('/api/cp/tickets/:id/reply', h(async (req) => { const v = await cpOf(req); await on(v); const t = await ticketOf(v, req.params.id);
    const body = str(req.body?.body, 8000); if (!body) throw new Bad('Write your message'); if (t.status === 'closed') throw new Bad('This ticket is closed: raise a new one', 409);
    await desk().say(v.company_id, t, body, v.name); return { ok: true }; }));
  app.post('/api/cp/tickets/:id/solved', h(async (req) => { const v = await cpOf(req); await on(v); const t = await ticketOf(v, req.params.id);
    if (!['new', 'open', 'pending', 'on_hold'].includes(t.status)) throw new Bad('This ticket is already solved or closed', 409);
    await desk().status(db, v.company_id, t, 'resolved');
    await db.query(`insert into hd_message (ticket_id, kind, body, author) values ($1,'system',$2,'Numera')`, [t.id, `${v.name} marked it solved on the customer portal`]); return { ok: true }; }));
}
