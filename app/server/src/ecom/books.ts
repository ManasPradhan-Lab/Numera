// eCommerce talks to the rest of Numera only through this file (Manas, 8 Dec 2026: every module must work alone, in bundles or as
// the full ERP). Invoices, credit notes, journals and stock go through Numera's own APIs as the signed-in user, so GST, approvals,
// lock dates and the audit trail apply. An eCommerce-only edition replaces these functions with an export for the seller's books.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { Bad } from '../routes/common.ts';
import { sysLedger } from '../routes/gst.ts';
import { moduleOn } from '../lib/console.ts';
import { r2 } from './core.ts';

export const LEDGERS: Record<string, [string, string, string]> = {   // key -> [system code, name, account group]
  fees: ['ecm_fees', 'Marketplace Commission and Fees', 'ie'],
  shipping: ['ecm_ship', 'Marketplace Shipping and Fulfilment Fees', 'ie'],
  tcs: ['ecm_tcs', 'GST TCS Receivable (e-commerce, s.52)', 'ca'],
  tds: ['ecm_tds', 'TDS Receivable (e-commerce, s.393(1))', 'la'],
  reimb: ['ecm_reimb', 'Marketplace Reimbursements and Claims', 'ii'],
  diff: ['ecm_diff', 'Marketplace Settlement Differences', 'ie'],
  cash: ['gst_cash', 'Electronic Cash Ledger', 'ca'],
};

export function books(app: FastifyInstance, db: pg.Pool) {
  /** Calls a Numera API as the signed-in user (or the cookie given), so its own rules, approvals and audit apply. */
  const call = async (req: FastifyRequest | { cookie: string }, method: string, url: string, payload?: any) => {
    const cookie = 'headers' in req ? req.headers.cookie || '' : req.cookie; const auth = 'headers' in req ? req.headers.authorization || '' : '';
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie, authorization: auth } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode === 401 ? 403 : x.statusCode); return j;
  };
  const api = {
    call,
    moduleOn: (c: string, key: string) => moduleOn(db, c, key),
    ledger: (c: string, key: keyof typeof LEDGERS) => { const [code, name, g] = LEDGERS[key]; return sysLedger(db, c, code, name, g); },
    /** The channel's receivable ledger under Sundry Debtors, made the first time (consumers: B2C supplies through the operator). */
    async receivable(c: string, ch: { id: string; name: string; ledger_id: string | null }) {
      if (ch.ledger_id) return ch.ledger_id;
      const id = await sysLedger(db, c, 'ecm_rcv_' + ch.id.slice(0, 8), `${ch.name} (Receivable)`, 'sd');
      await db.query(`update ledger set gst_treatment = 'consumer' where id = $1 and gst_treatment is distinct from 'consumer'`, [id]).catch(() => {});
      await db.query(`update ecom_channel set ledger_id = $2 where id = $1 and ledger_id is null`, [ch.id, id]);
      return id;
    },
    /** Our GST state (the default registration, else the company's state). */
    async ourState(c: string): Promise<string> {
      return (await db.query(`select coalesce((select state_code from gst_registration where company_id = $1 order by valid_from limit 1), (select state_code from company where id = $1)) s`, [c])).rows[0]?.s ?? '';
    },
    /** Item's GST rate on a date. */
    async gstRate(item: string, on: string): Promise<number | null> {
      const r = (await db.query(`select gst_rate::float gst from item_tax where item_id = $1 and valid_from <= $2 order by valid_from desc limit 1`, [item, on])).rows[0];
      return r ? r.gst : null;
    },
    /** One B2C sales invoice for an order: prices on the channel include GST, so the rate per unit is worked back from the tax rate. */
    async invoice(req: FastifyRequest | { cookie: string }, p: { party_id: string; date: string; pos: string; ref: string; narration: string; godown_id: string | null; lines: { item_id: string; qty: number; amount: number; gst: number }[] }) {
      const lines = p.lines.map(l => ({ item_id: l.item_id, qty: l.qty, rate: Math.round(l.amount * 100 / (100 + l.gst) / l.qty * 10000) / 10000, ...(p.godown_id ? { godown_id: p.godown_id } : {}) }));
      const v = await call(req, 'POST', '/api/invoices', { kind: 'sales', party_id: p.party_id, date: p.date, place_of_supply: p.pos, ref_no: p.ref.slice(0, 40), narration: p.narration, lines });
      return { id: v.id as string, number: v.number as string, total: Number(v.total), approval: v.approval as string | undefined };
    },
    /** Lines of a posted invoice that can still be returned. */
    returnable: (req: FastifyRequest | { cookie: string }, invoice: string) => call(req, 'GET', '/api/returns/source/' + invoice),
    /** Credit note against the order's invoice: GST reversed, units back into stock. */
    async creditNote(req: FastifyRequest | { cookie: string }, p: { invoice_id: string; date: string; reason: string; lines: { line_no: number; qty: number }[] }) {
      const v = await call(req, 'POST', '/api/returns', { against_id: p.invoice_id, date: p.date, reason: p.reason, lines: p.lines });
      return { id: v.id as string, number: v.number as string };
    },
    /** Damaged or lost units written off from stock (consumption stock journal). */
    async writeOff(req: FastifyRequest | { cookie: string }, p: { date: string; narration: string; lines: { item_id: string; qty: number; godown_id?: string }[] }) {
      const sj = await call(req, 'POST', '/api/stock/journals', { date: p.date, narration: p.narration, consume: p.lines });
      return { id: sj.id as string };
    },
    /** One journal: lines with dr or cr. */
    async journal(req: FastifyRequest | { cookie: string }, p: { date: string; narration: string; lines: { ledger_id: string; dr?: number; cr?: number; narration?: string }[] }) {
      const lines = p.lines.filter(l => (l.dr ?? 0) > 0.004 || (l.cr ?? 0) > 0.004).map(l => ({ ledger_id: l.ledger_id, ...(l.dr ? { dr: r2(l.dr) } : { cr: r2(l.cr!) }), narration: l.narration }));
      const dr = r2(lines.reduce((s, l: any) => s + (l.dr ?? 0), 0)), cr = r2(lines.reduce((s, l: any) => s + (l.cr ?? 0), 0));
      if (Math.abs(dr - cr) > 0.009) throw new Bad(`The entry does not balance (debit ${dr}, credit ${cr})`);
      const v = await call(req, 'POST', '/api/vouchers', { type: 'journal', date: p.date, narration: p.narration, lines });
      return { id: v.id as string, number: v.number as string, approval: v.approval as string | undefined };
    },
    /** Units on hand per item in the given godown (or all ordinary godowns), and units on open orders not yet invoiced. */
    async stock(c: string, items: string[], godown: string | null) {
      if (!items.length) return new Map<string, number>();
      const rows = (await db.query(`select m.item_id, sum(m.qty)::float q from stock_move m join godown g on g.id = m.godown_id
        where m.company_id = $1 and m.item_id = any($2) and ($3::uuid is null and not g.is_wip and not g.is_rejected and g.job_ledger_id is null or m.godown_id = $3) group by m.item_id`, [c, items, godown])).rows;
      return new Map(rows.map((r: any) => [r.item_id, r.q]));
    },
    /** Pick lists: money ledgers, customer ledgers, godowns, items. */
    async lists(c: string) {
      const q = async (sql: string) => (await db.query(sql, [c]).catch(() => ({ rows: [] as any[] }))).rows;
      const [money, customers, godowns, items] = await Promise.all([
        q(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.is_active and g.code in ('bank','bod','cash') order by l.name`),
        q(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.is_active and g.code = 'sd' order by l.name`),
        q(`select id, name from godown where company_id = $1 and not is_wip and not is_rejected order by name`),
        q(`select id, code, name from item where company_id = $1 and is_active and not is_service order by name`)]);
      return { money, customers, godowns, items };
    },
  };
  return api;
}
export type Books = ReturnType<typeof books>;
