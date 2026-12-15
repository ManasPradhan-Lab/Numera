// Loans and subsidies talk to the rest of Numera only through this file (sold alone, in bundles or in the full ERP): ledgers,
// journals, receipts and payments through the voucher route, Treasury borrowings and their daily outstanding, and loan booking
// through the Treasury route. Everything else in server/src/lns/ uses lns_* tables.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { Bad, mustEdit } from '../routes/common.ts';
import { sysLedger } from '../routes/gst.ts';

export const edit = (req: any) => mustEdit(req, 'acc');
type L = [string, string, string];
export const L_RECEIVABLE: L = ['lns_receivable', 'Government Subsidy Receivable', 'la'];
export const L_GRANT: L = ['lns_grant_income', 'Government Grants and Incentives', 'ii'];
export const L_DEFERRED: L = ['lns_deferred', 'Deferred Government Grants', 'cl'];
export const L_TDR: L = ['lns_pmegp_tdr', 'PMEGP Margin Money TDR', 'la'];
export const L_REFUND: L = ['lns_refund', 'Subsidy Refunded (clawback)', 'ie'];
export const L_CG_FEE: L = ['lns_cg_fee', 'Credit Guarantee Fee', 'ie'];
export const L_CG_GST: L = ['lns_cg_gst', 'GST on Guarantee Fee (ITC to check)', 'dt'];
export const L_INTEREST: L = ['int_borrow', 'Interest on Borrowings', 'ie'];   // Treasury's own

const ymd = (d: unknown): string | null => d == null ? null : d instanceof Date ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : String(d).slice(0, 10);

export function books(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: FastifyRequest, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j;
  };
  const groups = async (c: string, id: unknown) => (await db.query(`with recursive up(id, parent_id, code) as (select g.id, g.parent_id, g.code from ledger l join account_group g on g.id = l.group_id where l.id = $2 and l.company_id = $1
      union all select g.id, g.parent_id, g.code from account_group g join up on g.id = up.parent_id) select array_agg(code) codes from up`, [c, String(id || '')]).catch(() => ({ rows: [] as any[] }))).rows[0]?.codes as string[] | null;
  const v = (j: any) => ({ id: j.id as string, number: j.number as string });
  return {
    ledger: (c: string, k: L) => sysLedger(db, c, k[0], k[1], k[2]),
    async bank(c: string, id: unknown) { const g = await groups(c, id); if (!g?.some(x => ['bank', 'bod', 'cash'].includes(x))) throw new Bad('Choose the bank account'); return String(id); },
    /** A ledger of this company, optionally of one of the given groups (searched up the tree). */
    async ledgerIn(c: string, id: unknown, codes: string[] | null, what: string) { const g = await groups(c, id); if (!g || (codes && !g.some(x => codes.includes(x)))) throw new Bad(what); return String(id); },
    async lists(c: string) {
      const q = async (sql: string) => (await db.query(sql, [c]).catch(() => ({ rows: [] as any[] }))).rows;
      const [banks, ledgers, loans] = await Promise.all([
        q(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.is_active and g.code in ('bank','bod','cash') order by l.name`),
        q(`select l.id, l.name from ledger l where l.company_id = $1 and l.is_active order by l.name`),
        q(`select b.id, b.lender || ' · ' || l.name name, b.kind, b.rate::float rate, b.ledger_id, b.status from borrowing b join ledger l on l.id = b.ledger_id where b.company_id = $1 order by b.status, b.lender`)]);
      return { banks, ledgers, loans };
    },
    async journal(req: FastifyRequest, p: { date: string; narration: string; ref?: string | null; lines: { ledger_id: string; dr?: number; cr?: number }[] }) {
      return v(await call(req, 'POST', '/api/vouchers', { type: 'journal', date: p.date, narration: p.narration, ref_no: p.ref ?? undefined, lines: p.lines.filter(l => (l.dr ?? 0) > 0.004 || (l.cr ?? 0) > 0.004) }));
    },
    async receipt(req: FastifyRequest, p: { date: string; narration: string; ref?: string | null; bank: string; from: string; amount: number }) {
      return v(await call(req, 'POST', '/api/vouchers', { type: 'receipt', date: p.date, narration: p.narration, ref_no: p.ref ?? undefined, lines: [{ ledger_id: p.bank, dr: p.amount }, { ledger_id: p.from, cr: p.amount }] }));
    },
    async payment(req: FastifyRequest, p: { date: string; narration: string; ref?: string | null; bank: string; lines: { ledger_id: string; amount: number }[] }) {
      const total = Math.round(p.lines.reduce((s, l) => s + l.amount, 0) * 100) / 100;
      return v(await call(req, 'POST', '/api/vouchers', { type: 'payment', date: p.date, narration: p.narration, ref_no: p.ref ?? undefined,
        lines: [...p.lines.filter(l => l.amount > 0.004).map(l => ({ ledger_id: l.ledger_id, dr: l.amount })), { ledger_id: p.bank, cr: total }] }));
    },
    /** A Treasury borrowing of this company. */
    async loan(c: string, id: unknown) {
      const r = (await db.query(`select b.id, b.kind, b.lender, b.ledger_id, l.name ledger, b.rate::float rate, b.sanction::float sanction, b.status from borrowing b join ledger l on l.id = b.ledger_id where b.id = $1 and b.company_id = $2`,
        [/^[0-9a-f-]{36}$/.test(String(id || '')) ? id : null, c])).rows[0];
      if (!r) throw new Bad('Choose a loan from Treasury'); return r as { id: string; kind: string; lender: string; ledger_id: string; ledger: string; rate: number; sanction: number; status: string };
    },
    /** A loan's outstanding before `from` and its daily changes to `to` (credit to the loan = more owed). */
    async loanMoves(c: string, ledgerId: string, from: string, to: string) {
      const opening = +(await db.query(`select (l.opening_balance + coalesce((select sum(dr - cr) from book_line b where b.ledger_id = l.id and b.date < $3), 0))::float b from ledger l where l.id = $1 and l.company_id = $2`, [ledgerId, c, from])).rows[0]?.b || 0;
      const moves = (await db.query(`select date, sum(cr - dr)::float amount from book_line where ledger_id = $1 and company_id = $2 and date between $3 and $4 group by date order by date`, [ledgerId, c, from, to])).rows.map((r: any) => ({ date: ymd(r.date)!, amount: r.amount }));
      return { opening: -opening, moves };
    },
    async outstanding(c: string, ledgerId: string, on: string) {
      return -(+(await db.query(`select (l.opening_balance + coalesce((select sum(dr - cr) from book_line b where b.ledger_id = l.id and b.date <= $3), 0))::float b from ledger l where l.id = $1 and l.company_id = $2`, [ledgerId, c, on])).rows[0]?.b || 0);
    },
    firstDisbursement: async (c: string, ledgerId: string) => ymd((await db.query(`select min(date) d from book_line where ledger_id = $1 and company_id = $2 and cr > 0`, [ledgerId, c])).rows[0]?.d),
    /** Book a sanctioned application as a Treasury borrowing. */
    bookLoan: async (req: FastifyRequest, body: any) => (await call(req, 'POST', '/api/treasury/loans', body)) as { id: string; ledger_id: string },
  };
}
export type Books = ReturnType<typeof books>;
