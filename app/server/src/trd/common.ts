// TReDS talks to the rest of Numera only through this file (sold alone, in bundles or in the full ERP): party ledgers and
// their open bills, bank ledgers, journals and payments, sales turnover for the buyer mandate, the cash credit rate from
// Treasury. Everything else in server/src/trd/ uses trd_* tables.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { Bad, mustEdit } from '../routes/common.ts';
import { sysLedger } from '../routes/gst.ts';
import { pendingBills } from '../routes/vouchers.ts';

export type Db = pg.Pool | pg.PoolClient;
/** A date from pg (Date at local midnight) or text as yyyy-mm-dd. */
const ymd = (d: unknown): string | null => d == null ? null : d instanceof Date ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : String(d).slice(0, 10);
export const edit = (req: any) => mustEdit(req, 'acc');
export const L_DISCOUNT: [string, string, string] = ['trd_discount', 'Discount on TReDS (finance cost)', 'ie'];
export const L_CHARGES: [string, string, string] = ['trd_charges', 'TReDS Platform Charges', 'ie'];
export const L_GST: [string, string, string] = ['trd_gst', 'GST on TReDS Charges (ITC to check)', 'dt'];
export const L_PAYABLE: [string, string, string] = ['trd_payable', 'TReDS Dues Payable', 'cl'];

export function books(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: FastifyRequest, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j;
  };
  const groupOf = async (c: string, id: unknown) => (await db.query(`with recursive up(id, parent_id, code) as (select g.id, g.parent_id, g.code from ledger l join account_group g on g.id = l.group_id where l.id = $2 and l.company_id = $1
      union all select g.id, g.parent_id, g.code from account_group g join up on g.id = up.parent_id) select array_agg(code) codes from up`, [c, String(id || '')]).catch(() => ({ rows: [] as any[] }))).rows[0]?.codes as string[] | null;
  return {
    ledger: (c: string, k: [string, string, string]) => sysLedger(db, c, k[0], k[1], k[2]),
    async party(c: string, id: unknown, side: 'buyer' | 'supplier') {
      const g = await groupOf(c, id); if (!g?.includes(side === 'buyer' ? 'sd' : 'sc')) throw new Bad(side === 'buyer' ? 'Choose a customer (Sundry Debtors)' : 'Choose a supplier (Sundry Creditors)');
      return (await db.query(`select id, name, is_bill_wise, msme_type from ledger where id = $1`, [id])).rows[0] as { id: string; name: string; is_bill_wise: boolean; msme_type: string | null };
    },
    async bank(c: string, id: unknown) { const g = await groupOf(c, id); if (!g?.some(x => ['bank', 'bod'].includes(x))) throw new Bad('Choose a bank account'); return String(id); },
    /** Open bills of a party with their date and due date. Receivable side positive for customers, payable positive for suppliers. */
    async bills(ledgerId: string, side: 'buyer' | 'supplier') {
      return (await pendingBills(db, ledgerId)).map(b => ({ bill: b.bill_name, date: ymd(b.bill_date)!, due: ymd(b.due_date), pending: Math.round((side === 'buyer' ? b.pending : -b.pending) * 100) / 100 })).filter(b => b.pending > 0.004);
    },
    async lists(c: string) {
      const q = async (sql: string) => (await db.query(sql, [c]).catch(() => ({ rows: [] as any[] }))).rows;
      const [customers, suppliers, banks] = await Promise.all([
        q(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.is_active and (g.code = 'sd' or g.parent_id in (select id from account_group where company_id = $1 and code = 'sd')) order by l.name`),
        q(`select l.id, l.name, l.msme_type from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.is_active and (g.code = 'sc' or g.parent_id in (select id from account_group where company_id = $1 and code = 'sc')) order by l.name`),
        q(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.is_active and g.code in ('bank','bod') order by l.name`)]);
      return { customers, suppliers, banks };
    },
    async journal(req: FastifyRequest, p: { date: string; narration: string; ref?: string; lines: any[] }) {
      const v = await call(req, 'POST', '/api/vouchers', { type: 'journal', date: p.date, narration: p.narration, ref_no: p.ref, lines: p.lines.filter(l => (l.dr ?? 0) > 0.004 || (l.cr ?? 0) > 0.004) });
      return { id: v.id as string, number: v.number as string };
    },
    async payment(req: FastifyRequest, p: { date: string; narration: string; ref?: string; from: string; lines: { ledger_id: string; amount: number }[] }) {
      const total = Math.round(p.lines.reduce((s, l) => s + l.amount, 0) * 100) / 100;
      const v = await call(req, 'POST', '/api/vouchers', { type: 'payment', date: p.date, narration: p.narration, ref_no: p.ref,
        lines: [...p.lines.filter(l => l.amount > 0).map(l => ({ ledger_id: l.ledger_id, dr: l.amount })), { ledger_id: p.from, cr: total, bank: { mode: 'neft', instrument_date: p.date } }] });
      return { id: v.id as string, number: v.number as string };
    },
    voucherLive: async (id: string | null) => !!id && !!(await db.query(`select 1 from voucher where id = $1 and status <> 'cancelled'`, [id])).rowCount,
    /** Sales of the last financial year (for the ₹250 crore buyer mandate); null without books for it. */
    async lastYearSales(c: string, on: string) {
      const y = +on.slice(0, 4) - (+on.slice(5, 7) < 4 ? 1 : 0); const from = `${y - 1}-04-01`, to = `${y}-03-31`;
      const r = (await db.query(`select sum(vl.cr - vl.dr)::float s, count(*)::int n from voucher_line vl join voucher v on v.id = vl.voucher_id join ledger l on l.id = vl.ledger_id join account_group g on g.id = l.group_id
        where v.company_id = $1 and v.status = 'posted' and not v.is_optional and g.code = 'sales' and v.date between $2 and $3`, [c, from, to])).rows[0];
      return { from, to, sales: r.n ? Math.round(r.s * 100) / 100 : null };
    },
    /** Interest rate of the company's cash credit / overdraft in Treasury, to compare with TReDS. */
    async ccRate(c: string) {
      return (await db.query(`select rate::float from borrowing where company_id = $1 and status = 'active' and kind in ('cash_credit','overdraft','wcdl') order by sanction desc limit 1`, [c]).catch(() => ({ rows: [] as any[] }))).rows[0]?.rate ?? null;
    },
  };
}
export type Books = ReturnType<typeof books>;
