// Equipment rental talks to the books only through this file, so the module can be sold on its own later: a standalone
// edition swaps these calls for its own light customer list and a connector to the customer's accounts (Tally, Zoho...).
// Everything else in server/src/rent/ uses only rent_* tables and these functions.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { Bad } from '../routes/common.ts';
import { pendingBills } from '../routes/vouchers.ts';

export function rentBooks(app: FastifyInstance, db: pg.Pool) {
  /** Calls a Numera API as the signed-in user, so its own rules, approvals and audit apply. */
  const call = async (req: FastifyRequest, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j;
  };
  const groupIds = async (c: string, codes: string[]) => (await db.query(`with recursive g(id) as (select id from account_group where company_id = $1 and code = any($2) union all select a.id from account_group a join g on a.parent_id = g.id) select id from g`, [c, codes])).rows.map((r: any) => r.id as string);
  return {
    call,
    /** Customers (Sundry Debtors) for the pickers. */
    async customers(c: string) {
      return (await db.query(`select id, name, gstin, state_code from ledger where company_id = $1 and is_active is not false and group_id = any($2) order by name`, [c, await groupIds(c, ['sd'])])).rows;
    },
    /** A customer with what the booking checks need: GSTIN/PAN on file, credit limit and balance now (Dr positive). */
    async customer(c: string, id: string) {
      const l = (await db.query(`select l.id, l.name, l.gstin, l.pan, l.state_code, l.contact, l.credit_limit::float credit_limit, l.credit_days,
          (coalesce(l.opening_balance, 0) + coalesce((select sum(dr - cr) from book_line b where b.ledger_id = l.id), 0))::float balance
        from ledger l where l.id::text = $1 and l.company_id = $2 and l.group_id = any($3)`, [id, c, await groupIds(c, ['sd'])])).rows[0];
      return l as { id: string; name: string; gstin: string | null; pan: string | null; state_code: string | null; contact: any; credit_limit: number | null; credit_days: number | null; balance: number } | undefined;
    },
    /** Suppliers (for units hired in from another rental firm). */
    async suppliers(c: string) {
      return (await db.query(`select id, name from ledger where company_id = $1 and group_id = any($2) order by name`, [c, await groupIds(c, ['sc'])])).rows;
    },
    async isSupplier(c: string, id: string) { return !!(await db.query(`select 1 from ledger where id::text = $1 and company_id = $2 and group_id = any($3)`, [id, c, await groupIds(c, ['sc'])])).rowCount; },
    /** Depots = godowns. */
    async depots(c: string) { return (await db.query(`select id, name from godown where company_id = $1 and not is_wip and not is_rejected order by name`, [c])).rows; },
    async isDepot(c: string, id: string) { return !!(await db.query(`select 1 from godown where id::text = $1 and company_id = $2`, [id, c])).rowCount; },
    /** Bank and cash ledgers (deposits are received and refunded through them). */
    async banks(c: string) { return (await db.query(`select id, name from ledger where company_id = $1 and group_id = any($2) order by name`, [c, await groupIds(c, ['bank', 'cash', 'bod'])])).rows; },
    async isBank(c: string, id: string) { return !!(await db.query(`select 1 from ledger where id::text = $1 and company_id = $2 and group_id = any($3)`, [id, c, await groupIds(c, ['bank', 'cash', 'bod'])])).rowCount; },
    /** The service item a rental item is billed as ("Hire of ..."), with its SAC and GST rate. Made the first time. */
    async serviceItem(req: FastifyRequest, c: string, r: { id: string; name: string; sac: string; gst_rate: number; item_id: string | null }) {
      if (r.item_id && (await db.query(`select 1 from item where id = $1 and company_id = $2 and is_active`, [r.item_id, c])).rowCount) return r.item_id;
      const name = `Hire of ${r.name}`.slice(0, 120);
      const found = (await db.query(`select id from item where company_id = $1 and lower(name) = lower($2)`, [c, name])).rows[0]?.id;
      const id = found ?? (await call(req, 'POST', '/api/items', { name, is_service: true, hsn: r.sac, uqc: 'OTH', gst_rate: r.gst_rate })).id;
      await db.query(`update rent_item set item_id = $2 where id = $1`, [r.id, id]); return id as string;
    },
    /** A sales invoice for rent (service lines) with any charges. Returns its id, number and total. */
    async rentInvoice(req: FastifyRequest, b: { date: string; party_id: string; lines: { item_id: string; qty: number; rate: number; description?: string }[]; charges?: { ledger_id: string; amount: number; gst_rate?: number }[]; narration: string; place_of_supply?: string | null }) {
      const v = await call(req, 'POST', '/api/invoices', { kind: 'sales', date: b.date, party_id: b.party_id, lines: b.lines, charges: b.charges ?? [], narration: b.narration, ...(b.place_of_supply ? { place_of_supply: b.place_of_supply } : {}) });
      return { id: v.id as string, number: v.number as string, total: Number(v.total ?? v.amount ?? 0) };
    },
    /** Income ledger for transport, damage and late charges (made under Direct Incomes when first used). */
    async incomeLedger(req: FastifyRequest, c: string, name: string) {
      const l = (await db.query(`select id from ledger where company_id = $1 and lower(name) = lower($2)`, [c, name])).rows[0]?.id; if (l) return l as string;
      const g = (await db.query(`select id from account_group where company_id = $1 and code = 'di'`, [c])).rows[0].id;
      return (await call(req, 'POST', '/api/ledgers', { name, group_id: g })).id as string;
    },
    /** "Rental Security Deposits" under Current Liabilities: deposits are owed back, not income. */
    async depositLedger(req: FastifyRequest, c: string) {
      const s = (await db.query(`select deposit_ledger_id from rent_setting where company_id = $1`, [c])).rows[0]?.deposit_ledger_id; if (s) return s as string;
      const l = (await db.query(`select id from ledger where company_id = $1 and name = 'Rental Security Deposits'`, [c])).rows[0]?.id
        ?? (await call(req, 'POST', '/api/ledgers', { name: 'Rental Security Deposits', group_id: (await db.query(`select id from account_group where company_id = $1 and code = 'cl'`, [c])).rows[0].id })).id;
      await db.query(`insert into rent_setting (company_id, deposit_ledger_id) values ($1,$2) on conflict (company_id) do update set deposit_ledger_id = $2`, [c, l]); return l as string;
    },
    /** Any voucher (receipt, payment, journal) through the voucher API. */
    async voucher(req: FastifyRequest, v: { type: 'receipt' | 'payment' | 'journal'; date: string; narration: string; lines: any[] }) {
      const x = await call(req, 'POST', '/api/vouchers', v); return { id: x.id as string, number: x.number as string };
    },
    /** Open (unpaid) invoices of a customer: bill name and amount still to come (positive). */
    async openBills(ledger: string) { return (await pendingBills(db, ledger)).filter(b => b.pending > 0.004).map(b => ({ bill_name: b.bill_name, pending: b.pending })); },
  };
}
