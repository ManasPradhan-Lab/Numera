// Vendor management (VMS) talks to the books only through this file. Numera's vendor management can later be sold on its
// own (Manas, 7 Dec 2026): a standalone edition replaces these calls with its own light supplier master and a connector to
// the customer's ERP (Tally, SAP, Zoho...). Everything else in server/src/vms/ uses only its own tables and these functions.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { Bad } from '../routes/common.ts';
import { outstanding } from '../routes/outstanding.ts';
import { msmeBills } from '../routes/msme.ts';

export type BooksSupplier = { name: string; gstin?: string | null; pan?: string | null; state_code?: string | null; msme_type?: string | null; udyam_no?: string | null;
  contact?: Record<string, unknown>; bank?: Record<string, unknown> | null; credit_days?: number | null; accept_gstin?: boolean };

export function books(app: FastifyInstance, db: pg.Pool) {
  /** Calls a Numera API as the signed-in user, so its own rules and audit apply. */
  const call = async (req: FastifyRequest, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j;
  };
  return {
    call,
    /** Supplier ledger under Sundry Creditors, bill-wise. Returns its id. */
    async createSupplier(req: FastifyRequest, c: string, s: BooksSupplier): Promise<string> {
      const sc = (await db.query(`select id from account_group where company_id = $1 and code = 'sc'`, [c])).rows[0]?.id;
      const l = await call(req, 'POST', '/api/ledgers', { ...s, group_id: sc, is_bill_wise: true, party_type: 'supplier' });
      return l.id;
    },
    /** A purchase bill (lines may come from GRN or PO lines). Returns its id and number. */
    async createPurchaseBill(req: FastifyRequest, b: { date: string; party_id: string; ref_no: string; ref_date: string; lines: any[]; narration?: string }): Promise<{ id: string; number: string }> {
      const v = await call(req, 'POST', '/api/invoices', { kind: 'purchase', ...b }); return { id: v.id, number: v.number };
    },
    /** A purchase order (approval rules of Numera apply). Returns its id and number. */
    async createPurchaseOrder(req: FastifyRequest, o: { date: string; party_id: string; due_date?: string; narration?: string; lines: { item_id: string; qty: number; rate: number }[] }): Promise<{ id: string; number: string }> {
      const d = await call(req, 'POST', '/api/orders', { kind: 'purchase_order', ...o }); return { id: d.id, number: d.number };
    },
    /** Pays a supplier's bills from a bank: settles each bill, sets off advances, credits the bank by NEFT/RTGS/IMPS.
     *  Fully covered by advances: a journal instead (no money moves). Returns the voucher, the cash paid and whether it waits for approval. */
    async createSupplierPayment(req: FastifyRequest, p: { date: string; bank_ledger_id: string; mode: string; party_id: string; bills: { bill_name: string; amount: number }[]; advances: { bill_name: string; amount: number }[]; narration: string }) {
      const r2 = (n: number) => Math.round(n * 100) / 100;
      const gross = r2(p.bills.reduce((s, b) => s + b.amount, 0)), adv = r2(p.advances.reduce((s, b) => s + b.amount, 0)), cash = r2(gross - adv);
      const lines: any[] = [{ ledger_id: p.party_id, dr: gross, bills: p.bills.map(b => ({ ref_type: 'against', bill_name: b.bill_name, amount: b.amount })) }];
      if (adv > 0) lines.push({ ledger_id: p.party_id, cr: adv, bills: p.advances.map(b => ({ ref_type: 'against', bill_name: b.bill_name, amount: b.amount })) });
      if (cash > 0) lines.push({ ledger_id: p.bank_ledger_id, cr: cash, bank: { mode: p.mode, instrument_date: p.date } });
      const v = await call(req, 'POST', '/api/vouchers', { type: cash > 0 ? 'payment' : 'journal', date: p.date, narration: p.narration, lines });
      return { id: v.id as string, number: v.number as string, cash, approval: v.approval as string | undefined };
    },
    /** Existing supplier holding this PAN, GSTIN or bank account, if any. */
    async findSupplier(c: string, k: { gstin?: string | null; pan?: string | null; acno?: string | null }) {
      return (await db.query(`select id, name, case when $2::text is not null and gstin = $2 then 'GSTIN' when $3::text is not null and (pan = $3 or substr(gstin,3,10) = $3) then 'PAN' else 'bank account' end by
        from ledger where company_id = $1 and ((($2::text) is not null and gstin = $2) or (($3::text) is not null and (pan = $3 or substr(gstin,3,10) = $3)) or (($4::text) is not null and bank->>'acno' = $4)) limit 1`,
        [c, k.gstin || null, k.pan || null, k.acno || null])).rows[0] as { id: string; name: string; by: string } | undefined;
    },
    /** Supplier outstanding by party and bill as on a date, aged by due date. */
    payables: (c: string, asOn: string) => outstanding(db, c, { side: 'payable', basis: 'due', to: asOn }),
    /** Open bills of micro and small suppliers with their 45-day (or agreed) due dates. */
    msmeBills: (c: string, asOn: string) => msmeBills(db, c, asOn),
    /** Net purchases (bills less debit notes) and payments by supplier and by month, from the supplier's own ledger lines. */
    async supplierFlows(c: string, from: string, to: string) {
      return (await db.query(`select vl.ledger_id, l.name, l.msme_type, to_char(v.date,'YYYY-MM') "month",
          sum(case when vt.base_type in ('purchase','debitnote') then vl.cr - vl.dr else 0 end)::float purchases, sum(case when vt.base_type = 'payment' then vl.dr - vl.cr else 0 end)::float paid
        from voucher_line vl join voucher v on v.id = vl.voucher_id join voucher_type vt on vt.id = v.voucher_type_id join ledger l on l.id = vl.ledger_id
        where v.company_id = $1 and v.status = 'posted' and not v.is_optional and vt.affects_books and v.date between $2 and $3 and vt.base_type in ('purchase','debitnote','payment')
          and l.group_id in (with recursive g(id) as (select id from account_group where company_id = $1 and code = 'sc' union all select a.id from account_group a join g on a.parent_id = g.id) select id from g)
        group by 1, 2, 3, 4`, [c, from, to])).rows as { ledger_id: string; name: string; msme_type: string | null; month: string; purchases: number; paid: number }[];
    },
  };
}
