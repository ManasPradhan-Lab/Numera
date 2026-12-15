// Bank feeds talk to the rest of Numera only through this file (sold alone, in bundles or in the full ERP): bank ledgers,
// statement lines (bank_statement_line, shared with Bank Reconciliation), matching and posting a line through the Banking
// routes, open invoices of customers, and vouchers. Everything else in server/src/bfu/ uses bfu_* tables.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { Bad, mustEdit } from '../routes/common.ts';
import { sysLedger } from '../routes/gst.ts';
import { pendingBills } from '../routes/vouchers.ts';
import type { Row } from './core.ts';

export type Db = pg.Pool | pg.PoolClient;
export const edit = (req: any) => mustEdit(req, 'acc');
export const CLEARING: [string, string, string] = ['pg_account', 'Payment Gateway Clearing', 'bank'];
export const FEES: [string, string, string] = ['pg_charges', 'Payment Gateway Charges', 'ie'];
export const FEE_GST: [string, string, string] = ['bfu_pg_gst', 'GST on Gateway Charges (ITC to check)', 'dt'];

export function books(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: FastifyRequest, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j;
  };
  const api = {
    call,
    ledger: (c: string, k: [string, string, string]) => sysLedger(db, c, k[0], k[1], k[2]),
    /** A bank (or bank OD) ledger of this company. */
    async bankLedger(c: string, id: unknown) {
      const l = (await db.query(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code in ('bank','bod')`, [String(id || ''), c]).catch(() => ({ rows: [] as any[] }))).rows[0];
      if (!l) throw new Bad('Choose a bank account of this company'); return l as { id: string; name: string };
    },
    async ledgerOf(c: string, id: unknown) {
      const l = (await db.query(`select l.id, l.name, g.code from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2`, [String(id || ''), c]).catch(() => ({ rows: [] as any[] }))).rows[0];
      if (!l) throw new Bad('Choose a ledger of this company'); return l as { id: string; name: string; code: string };
    },
    async banks(c: string) {
      return (await db.query(`select l.id, l.name, g.code from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.is_active and g.code in ('bank','bod') order by l.name`, [c])).rows;
    },
    /** Balance of a ledger in the books as on a date (Dr positive). */
    async bookBalance(c: string, ledgerId: string, on: string) {
      const r = (await db.query(`select coalesce((select opening_balance from ledger where id = $2), 0)::float + coalesce(sum(vl.dr - vl.cr), 0)::float b
        from voucher_line vl join voucher v on v.id = vl.voucher_id join voucher_type vt on vt.id = v.voucher_type_id
        where v.company_id = $1 and vl.ledger_id = $2 and v.status = 'posted' and not v.is_optional and vt.affects_books and v.date <= $3`, [c, ledgerId, on]).catch(() => ({ rows: [{ b: null }] }))).rows[0];
      return r?.b == null ? null : Math.round(r.b * 100) / 100;
    },
    /** Put statement lines into the bank's statement (the BR01 / BS01 store). A line already there from a file or a feed
     *  (same date, amount and side, and the same UTR, transaction id or narration) is a duplicate and skipped. */
    async addLines(cl: Db, c: string, ledgerId: string, user: string, rows: (Row & { utr?: string | null })[]) {
      const ids: (string | null)[] = [];
      for (const r of rows) {
        const fp = r.txn_id ? 'id|' + r.txn_id : [r.date, r.withdrawal, r.deposit, r.balance ?? '', r.ref ?? '', r.description].join('|');
        const dup = (await cl.query(`select s.id from bank_statement_line s left join bfu_line b on b.statement_line_id = s.id
            where s.ledger_id = $1 and s.txn_date = $2 and s.withdrawal = $3 and s.deposit = $4
              and (s.fingerprint = $5 or ($6::text is not null and (b.utr = $6 or s.ref = $6 or s.description like '%' || $6 || '%')) or ($7::text is not null and b.txn_id = $7)
                or (upper(regexp_replace(s.description,'\\s+','','g')) = upper(regexp_replace($8,'\\s+','','g')) and coalesce(s.balance, -1) = coalesce($9::numeric, coalesce(s.balance, -1))))
            limit 1`, [ledgerId, r.date, r.withdrawal, r.deposit, fp, r.utr ?? null, r.txn_id ?? null, r.description, r.balance])).rows[0];
        if (dup) { ids.push(null); continue; }
        const x = await cl.query(`insert into bank_statement_line (company_id, ledger_id, txn_date, description, ref, withdrawal, deposit, balance, fingerprint, imported_by)
          values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) on conflict (ledger_id, fingerprint) do nothing returning id`, [c, ledgerId, r.date, r.description, r.ref, r.withdrawal, r.deposit, r.balance, fp, user]);
        ids.push(x.rows[0]?.id ?? null);
      }
      return ids;
    },
    /** BR01's auto-match on one bank (same amount and side; number or closest date). */
    autoMatch: (req: FastifyRequest, ledgerId: string) => call(req, 'POST', `/api/bank/${ledgerId}/auto-match`, {}) as Promise<{ matched: number; left: number }>,
    /** Post a statement line as a receipt, payment or contra to a ledger (against a bill when given) and match it. */
    postLine: (req: FastifyRequest, sid: string, p: { ledger_id: string; bill?: string | null; narration?: string }) =>
      call(req, 'POST', `/api/bank/statement/${sid}/post`, { ledger_id: p.ledger_id, bill: p.bill ?? undefined, narration: p.narration }) as Promise<{ voucher_id: string; number: string; type: string; ledger: string }>,
    /** Open sales bills of customers (Sundry Debtors), for fitting a UPI credit to an invoice. */
    async openBills(c: string) {
      const parties = (await db.query(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.is_active and l.is_bill_wise
        and (g.code = 'sd' or g.parent_id in (select id from account_group where company_id = $1 and code = 'sd'))`, [c])).rows;
      const out: { ledger_id: string; party: string; bill: string; pending: number; date: string }[] = [];
      for (const p of parties) for (const b of await pendingBills(db, p.id)) if (b.pending > 0.004) out.push({ ledger_id: p.id, party: p.name, bill: b.bill_name, pending: Math.round(b.pending * 100) / 100, date: b.bill_date });
      return out;
    },
    async parties(c: string) {
      return (await db.query(`select l.id, l.name, g.code from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.is_active and g.code not in ('bank','bod') order by l.name`, [c])).rows;
    },
    /** One journal. */
    async journal(req: FastifyRequest, p: { date: string; narration: string; ref?: string; lines: { ledger_id: string; dr?: number; cr?: number }[] }) {
      const lines = p.lines.filter(l => (l.dr ?? 0) > 0.004 || (l.cr ?? 0) > 0.004).map(l => ({ ledger_id: l.ledger_id, ...(l.dr ? { dr: Math.round(l.dr * 100) / 100 } : { cr: Math.round(l.cr! * 100) / 100 }) }));
      const v = await call(req, 'POST', '/api/vouchers', { type: 'journal', date: p.date, narration: p.narration, ref_no: p.ref, lines });
      return { id: v.id as string, number: v.number as string };
    },
    /** Receipt into a bank-type ledger from a party, against a bill when given. */
    async receipt(req: FastifyRequest, p: { date: string; into: string; party: string; amount: number; bill?: string | null; narration: string; ref?: string }) {
      const other: any = { ledger_id: p.party, cr: p.amount }; if (p.bill) other.bills = [{ ref_type: 'against', bill_name: p.bill, amount: p.amount }];
      const v = await call(req, 'POST', '/api/vouchers', { type: 'receipt', date: p.date, narration: p.narration, ref_no: p.ref, lines: [{ ledger_id: p.into, dr: p.amount }, other] });
      return { id: v.id as string, number: v.number as string };
    },
    /** The voucher line that hit the bank in a voucher, to tie a statement line to it. */
    async matchVoucher(sid: string, voucherId: string, bankId: string, date: string) {
      const vl = (await db.query('select id from voucher_line where voucher_id = $1 and ledger_id = $2 order by line_no limit 1', [voucherId, bankId])).rows[0]; if (!vl) return;
      await db.query('update voucher_line set bank_date = $2 where id = $1', [vl.id, date]);
      await db.query('update bank_statement_line set matched_line_id = $2 where id = $1 and matched_line_id is null', [sid, vl.id]);
    },
  };
  return api;
}
export type Books = ReturnType<typeof books>;
