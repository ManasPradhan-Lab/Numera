// The customer portal talks to the books only through this file (Manas, 8 Dec 2026: every module sells alone, in bundles or
// in the full ERP). A standalone edition swaps these for a connector to the customer's own accounting (Tally, Zoho Books...).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import { Bad } from '../routes/common.ts';
import { pendingBills } from '../routes/vouchers.ts';

export type As = { cookie?: string; authorization?: string };

export function cpBooks(app: FastifyInstance, db: pg.Pool) {
  const call = async (as: As, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: as.cookie || '', authorization: as.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j;
  };
  /** A user who may post receipts and journals (owner first), for what the portal does on the customer's behalf. */
  const runner = async (c: string) => (await db.query(`select u.id from app_user u join user_company uc on uc.user_id = u.id and uc.company_id = $1 join role r on r.id = uc.role_id
      where u.status = 'active' and r.code in ('owner','accountant') order by (r.code = 'owner') desc, u.created_at limit 1`, [c])).rows[0]?.id as string | undefined;
  const asUser = async <T>(c: string, fn: (as: As) => Promise<T>) => {
    const user = await runner(c); if (!user) throw new Bad('No owner or accountant to act for the business', 409);
    const tok = randomBytes(32).toString('base64url'); const hash = createHash('sha256').update(tok).digest('hex');
    await db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '5 minutes')`, [hash, user, c]);
    try { return await fn({ cookie: 'nm_sid=' + tok }); } finally { await db.query('delete from app_session where token_hash = $1', [hash]); }
  };
  return {
    call, asUser, asReq: (req: any): As => ({ cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' }),
    pending: (ledger: string) => pendingBills(db, ledger),
    /** Ledger balance (Dr positive) up to a date (all when no date), with the opening balance. */
    async balance(ledger: string, upTo?: string | null) {
      return Math.round((await db.query(`select ((select opening_balance from ledger where id = $1) + coalesce((select sum(dr - cr) from book_line where ledger_id = $1 and ($2::date is null or date <= $2)), 0))::float v`, [ledger, upTo ?? null])).rows[0].v * 100) / 100;
    },
    /** A ledger by system code, else by name, else made under the group with that code. */
    async ledgerFor(c: string, code: string, name: string, group: string) {
      return (await db.query(`select id from ledger where company_id = $1 and system_code = $2`, [c, code])).rows[0]?.id as string
        ?? (await db.query(`select id from ledger where company_id = $1 and lower(name) = lower($2)`, [c, name])).rows[0]?.id
        ?? (await db.query(`insert into ledger (company_id, group_id, system_code, name) select $1, id, $2, $3 from account_group where company_id = $1 and code = $4 returning id`, [c, code, name, group])).rows[0].id;
    },
    /** Receipt from the customer: money into a bank or clearing account (less charges to an expense), settling bills. */
    async receipt(as: As, p: { date: string; into: string; fee_ledger?: string | null; fee?: number; party: string; mode: string; ref: string; bills: { bill: string; amount: number }[]; on_account: number; narration: string; bank: boolean }) {
      const total = Math.round((p.bills.reduce((a, b) => a + b.amount, 0) + p.on_account) * 100) / 100; const fee = Math.round((p.fee || 0) * 100) / 100;
      const lines: any[] = [{ ledger_id: p.into, dr: Math.round((total - fee) * 100) / 100, ...(p.bank ? { bank: { mode: p.mode, instrument_no: p.ref, instrument_date: p.date } } : {}) }];
      if (fee > 0) lines.push({ ledger_id: p.fee_ledger, dr: fee });
      const bills = [...p.bills.map(b => ({ ref_type: 'against', bill_name: b.bill, amount: b.amount })), ...(p.on_account > 0 ? [{ ref_type: 'on_account', bill_name: 'On account', amount: p.on_account }] : [])];
      lines.push({ ledger_id: p.party, cr: total, bills });
      const v = await call(as, 'POST', '/api/vouchers', { type: 'receipt', date: p.date, narration: p.narration, lines }); return { id: v.id as string, number: v.number as string };
    },
    /** Journal: Dr TDS Receivable, Cr the customer against the bills the TDS was deducted on. */
    async tdsJournal(as: As, p: { date: string; c: string; party: string; bills: { bill: string; amount: number }[]; on_account: number; narration: string }) {
      const tdsL = await this.ledgerFor(p.c, 'tds_receivable', 'TDS Receivable', 'ca');
      const total = Math.round((p.bills.reduce((a, b) => a + b.amount, 0) + p.on_account) * 100) / 100;
      const bills = [...p.bills.map(b => ({ ref_type: 'against', bill_name: b.bill, amount: b.amount })), ...(p.on_account > 0 ? [{ ref_type: 'on_account', bill_name: 'On account', amount: p.on_account }] : [])];
      const v = await call(as, 'POST', '/api/vouchers', { type: 'journal', date: p.date, narration: p.narration, lines: [{ ledger_id: tdsL, dr: total }, { ledger_id: p.party, cr: total, bills }] });
      return { id: v.id as string, number: v.number as string };
    },
    /** The full invoice (as the invoice screen gets it). */
    invoice: (as: As, id: string) => call(as, 'GET', `/api/invoices/${id}`),
    /** The invoice as a PDF (base64), with the company's print template. */
    invoicePdf: (as: As, id: string) => call(as, 'POST', `/api/invoices/${id}/pdf`, {}) as Promise<{ name: string; pdf: string }>,
    /** A sales order made from a quotation's open lines. */
    async orderFromQuote(as: As, q: { id: string; party: string; date: string; po: string | null; lines: { line_no: number; item_id: string; left: number }[] }) {
      const d = await call(as, 'POST', '/api/orders', { kind: 'sales_order', date: q.date, party_id: q.party, ref_no: q.po || undefined, narration: 'Accepted by the customer on the portal',
        lines: q.lines.filter(l => l.left > 0).map(l => ({ item_id: l.item_id, qty: l.left, from_doc_id: q.id, from_line_no: l.line_no })) });
      return { id: d.id as string, number: d.number as string };
    },
    /** A quotation (reorder request answered). */
    quotation: (as: As, q: any) => call(as, 'POST', '/api/orders', { kind: 'quotation', ...q }) as Promise<{ id: string; number: string }>,
  };
}
