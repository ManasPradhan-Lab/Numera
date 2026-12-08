// Subscriptions talk to the books only through this file (Manas, 8 Dec 2026: every new module must sell on its own, in bundles
// or inside the full ERP). A standalone edition swaps these functions for a light customer and item master and a connector
// to the customer's own accounting (Tally, Zoho Books, Busy...). Everything else in server/src/subs/ uses only sub_* tables.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import { Bad } from '../routes/common.ts';
import { pendingBills } from '../routes/vouchers.ts';

/** Who a books call runs as: the signed-in request's cookie, or a short sign-in made for an automatic run. */
export type As = { cookie?: string; authorization?: string };

export function books(app: FastifyInstance, db: pg.Pool) {
  const call = async (as: As, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: as.cookie || '', authorization: as.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j;
  };
  return {
    call,
    asReq: (req: any): As => ({ cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' }),
    /** Runs fn signed in as a user of the company for five minutes (automatic billing runs). */
    async asUser<T>(user: string, company: string, fn: (as: As) => Promise<T>) {
      const tok = randomBytes(32).toString('base64url'); const hash = createHash('sha256').update(tok).digest('hex');
      await db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '5 minutes')`, [hash, user, company]);
      try { return await fn({ cookie: 'nm_sid=' + tok }); } finally { await db.query('delete from app_session where token_hash = $1', [hash]); }
    },
    /** A customer of this company (any ledger under Sundry Debtors). */
    async customer(c: string, id: any) {
      const r = typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id) ? (await db.query(`with recursive g(id) as (select id from account_group where company_id = $1 and code = 'sd' union all select a.id from account_group a join g on a.parent_id = g.id)
        select l.id, l.name, l.gstin, l.contact from ledger l where l.id = $2 and l.company_id = $1 and l.group_id in (select id from g)`, [c, id])).rows[0] : null;
      if (!r) throw new Bad('Choose a customer (a ledger under Sundry Debtors)'); return r as { id: string; name: string; gstin: string | null; contact: any };
    },
    /** A service item of this company, with its SAC and today's GST rate. */
    async serviceItem(c: string, id: any) {
      const r = typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id) ? (await db.query(`select i.id, i.name, i.hsn, i.is_service, (select t.gst_rate::float from item_tax t where t.item_id = i.id order by t.valid_from desc limit 1) gst
        from item i where i.id = $1 and i.company_id = $2 and i.is_active`, [id, c])).rows[0] : null;
      if (!r) throw new Bad('Choose the service item the invoice uses (it gives the SAC and GST rate)'); if (!r.is_service) throw new Bad(`${r.name} is goods: a subscription bills a service item`);
      return r as { id: string; name: string; hsn: string | null; gst: number | null };
    },
    /** A GST sales invoice. Returns its id, number, total and whether it waits for approval. */
    async salesInvoice(as: As, b: { date: string; party_id: string; ref_no?: string | null; narration: string; lines: { item_id: string; qty: number; rate: number; discount_pct?: number; description: string }[] }) {
      const v = await call(as, 'POST', '/api/invoices', { kind: 'sales', ...b, ref_no: b.ref_no || undefined });
      return { id: v.id as string, number: v.number as string, total: v.total as number, approval: v.approval as string | undefined };
    },
    /** A GST credit note against a sales invoice, by its line numbers and quantities (part quantities allowed). */
    async creditNote(as: As, b: { date: string; against_id: string; reason: string; lines: { line_no: number; qty: number }[] }) {
      const v = await call(as, 'POST', '/api/returns', b); return { id: v.id as string, number: v.number as string, total: v.total as number };
    },
    /** The taxable value of each line of an invoice, and the quantity already credited. */
    async invoiceLines(id: string) {
      return (await db.query(`select vi.line_no, vi.qty::float qty, vi.rate::float rate, vi.taxable::float taxable,
          coalesce((select sum(r.qty) from voucher_item r join voucher rv on rv.id = r.voucher_id where rv.doc->'against'->>'id' = $2 and rv.status = 'posted' and r.line_no = vi.line_no), 0)::float credited
        from voucher_item vi where vi.voucher_id = $1 order by vi.line_no`, [id, String(id)])).rows as { line_no: number; qty: number; rate: number; taxable: number; credited: number }[];
    },
    /** Status of an invoice (posted, pending approval, cancelled...). */
    voucherStatus: async (id: string) => (await db.query(`select status from voucher where id = $1`, [id])).rows[0]?.status as string | undefined,
    /** A customer's open bills (unpaid invoices), oldest first. */
    openBills: (ledger: string) => pendingBills(db, ledger),
  };
}
