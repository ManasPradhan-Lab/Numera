// Shared helpers for company routes: the signed-in user's company, edit rights, audit, input checks.
import type { FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';

export class Bad extends Error { constructor(msg: string, public code = 400) { super(msg); } }

export const companyOf = (req: FastifyRequest) => {
  const c = req.user?.company_id; if (!c) throw new Bad('No company selected', 403); return c;
};
const EDITORS: Record<string, string[]> = { acc: ['owner', 'accountant'], sales: ['owner', 'accountant', 'sales'], pur: ['owner', 'accountant', 'purchase'], inv: ['owner', 'accountant', 'store'] };
export function mustEdit(req: FastifyRequest, area: keyof typeof EDITORS = 'acc') {
  if (!EDITORS[area].includes(req.user?.role || '')) throw new Bad('Your role can view but not change this', 403);
}
/** Business events a webhook can follow (PLT-08): entity.action as written to the audit log. */
export const WEBHOOK_EVENTS: Record<string, string> = {
  'voucher.insert': 'Voucher or invoice saved', 'voucher.update': 'Voucher or invoice changed', 'voucher.cancel': 'Voucher or invoice cancelled', 'voucher.post': 'Optional or held voucher posted',
  'ledger.insert': 'Ledger (customer, supplier) added', 'ledger.update': 'Ledger changed', 'item.insert': 'Item added', 'item.update': 'Item changed', 'trade_doc.insert': 'Order, quotation or challan saved',
};
export async function audit(db: pg.Pool | pg.PoolClient, req: FastifyRequest, entity: string, id: string, action: string, before: unknown, after: unknown) {
  await db.query(`insert into audit_log (tenant_id, company_id, user_id, entity, entity_id, action, before, after) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [req.user?.tenant_id, req.user?.company_id, req.user?.id, entity, id, action, before == null ? null : JSON.stringify(before), after == null ? null : JSON.stringify(after)]);
  // Queued in the same transaction, so a change that is rolled back sends nothing; sent by lib/webhooks.ts.
  const ev = `${entity}.${action}`;
  if (req.user?.company_id && WEBHOOK_EVENTS[ev]) await db.query(`insert into webhook_delivery (webhook_id, event, payload)
      select id, $2, jsonb_build_object('event', $2::text, 'company_id', $1::text, 'id', $3::text, 'at', now(), 'data', $4::jsonb) from webhook where company_id = $1::uuid and active and $2 = any(events)`,
    [req.user.company_id, ev, id, after == null ? null : JSON.stringify(after)]);
}
/** Today's date in India (the server may run in UTC): YYYY-MM-DD. */
export const todayIst = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
export const str = (v: unknown, max = 200) => (v == null ? '' : String(v)).trim().slice(0, max);
export const num = (v: unknown) => { const n = Number(v ?? 0); if (!Number.isFinite(n)) throw new Bad('Amount is not a number'); return Math.round(n * 100) / 100; };
export const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

/** Wrap a handler: turns Bad and known database errors into clear messages. */
export const h = <T>(fn: (req: any, reply: FastifyReply) => Promise<T>) => async (req: any, reply: FastifyReply) => {
  try { return await fn(req, reply); }
  catch (e: any) {
    if (e instanceof Bad) return reply.code(e.code).send({ error: e.message });
    if (e.code === '23505') return reply.code(409).send({ error: 'That name is already used' });
    if (e.code === '23503') return reply.code(409).send({ error: 'It is in use elsewhere and cannot be removed' });
    if (e.code === '22P02') return reply.code(400).send({ error: 'Invalid value' });
    if (e.code === 'P0001') return reply.code(409).send({ error: String(e.message) });
    throw e;
  }
};
