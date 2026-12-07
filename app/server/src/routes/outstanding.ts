// Receivables and payables: pending bills by party, ageing buckets, MSME 45-day check for suppliers.
// Bill-wise parties are aged by their bills; other parties by first-in-first-out (older debits are settled first).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h, todayIst } from './common.ts';

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const r2 = (n: number) => Math.round(n * 100) / 100;
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const BUCKETS = [['notdue', 'Not due'], ['d30', '0–30 days'], ['d60', '31–60'], ['d90', '61–90'], ['d180', '91–180'], ['over', 'Over 180']] as const;
const bucketOf = (days: number) => days <= 0 ? 'notdue' : days <= 30 ? 'd30' : days <= 60 ? 'd60' : days <= 90 ? 'd90' : days <= 180 ? 'd180' : 'over';

type Item = { bill: string; date: string; due: string; days: number; amount: number; bucket: string };

export function registerOutstanding(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/reports/outstanding', h(async (req) => outstanding(db, companyOf(req), req.query || {})));
}

/** Outstanding by party and bill, as on a date. Used by ageing (AR01/AP01) and reminders (RM01). */
export async function outstanding(db: pg.Pool | pg.PoolClient, c: string, q: any) {
  {
    const side = q.side === 'payable' ? 'payable' : 'receivable'; const sign = side === 'receivable' ? 1 : -1;
    const asOn = isDate(q.to) ? q.to : todayIst();
    const basis = q.basis === 'bill' ? 'bill' : 'due';
    const books = (await db.query(`select to_char(books_from,'YYYY-MM-DD') d from company where id = $1`, [c])).rows[0].d;
    const parties = (await db.query(`
      with recursive g(id) as (select id from account_group where company_id = $1 and code = $2 union all select a.id from account_group a join g on a.parent_id = g.id)
      select l.id, l.name, l.gstin, l.is_bill_wise, l.credit_days, l.msme_type, l.msme_activity, l.udyam_no, l.opening_balance::float ob, l.contact
      from ledger l where l.company_id = $1 and l.group_id in (select id from g) order by l.name`, [c, side === 'receivable' ? 'sd' : 'sc'])).rows;
    if (!parties.length) return { side, asOn, basis, buckets: BUCKETS, parties: [], totals: {} };
    const ids = parties.map((p: any) => p.id);
    const entries = (await db.query(`select bl.ledger_id, to_char(bl.date,'YYYY-MM-DD') date, bl.number, bl.dr::float dr, bl.cr::float cr from book_line bl
      where bl.company_id = $1 and bl.ledger_id = any($2::uuid[]) and bl.date <= $3 and (bl.reverse_on is null or bl.reverse_on > $3) order by bl.date`, [c, ids, asOn])).rows;
    const bills = (await db.query(`
      select vl.ledger_id, b.bill_name, min(case when b.ref_type in ('new','advance') then to_char(v.date,'YYYY-MM-DD') end) bill_date,
        to_char(min(b.due_date),'YYYY-MM-DD') due_date, sum((case when vl.dr > 0 then 1 else -1 end) * b.amount)::float pending, bool_or(b.ref_type = 'advance') advance
      from bill_ref b join voucher_line vl on vl.id = b.voucher_line_id join voucher v on v.id = vl.voucher_id join voucher_type vt on vt.id = v.voucher_type_id
      where v.company_id = $1 and vl.ledger_id = any($2::uuid[]) and v.status = 'posted' and not v.is_optional and vt.affects_books and v.date <= $3 and b.ref_type <> 'on_account'
        and (v.reverse_on is null or v.reverse_on > $3)
      group by vl.ledger_id, b.bill_name having abs(sum((case when vl.dr > 0 then 1 else -1 end) * b.amount)) > 0.004`, [c, ids, asOn])).rows;
    const byLedger = <T extends { ledger_id: string }>(rows: T[]) => rows.reduce((m, r) => ((m[r.ledger_id] ||= []).push(r), m), {} as Record<string, T[]>);
    const E = byLedger(entries), B = byLedger(bills);

    const out = parties.map((p: any) => {
      const bal = r2(sign * (p.ob + (E[p.id] || []).reduce((a: number, e: any) => a + e.dr - e.cr, 0)));   // positive = they owe us (receivable) / we owe them (payable)
      const age = (date: string, due: string) => daysBetween(basis === 'bill' ? date : due, asOn);
      const mk = (bill: string, date: string, dueGiven: string | null, amount: number): Item => {
        const due = dueGiven || addDays(date, p.credit_days || 0); const days = age(date, due);
        return { bill, date, due, days, amount: r2(amount), bucket: bucketOf(days) };
      };
      let items: Item[] = []; let onAccount = 0;
      if (p.is_bill_wise) {
        items = (B[p.id] || []).map((b: any) => mk(b.bill_name, b.bill_date || books, b.due_date, sign * b.pending)).filter((x: Item) => x.amount > 0);
        onAccount = r2(bal - items.reduce((a, x) => a + x.amount, 0));   // opening without bills, on-account amounts and advances
        // Unallocated payments and advances reduce the oldest bills first, so ageing shows what is really still due.
        if (onAccount < 0) {
          let left = -onAccount; items.sort((a, b) => a.date.localeCompare(b.date));
          for (const it of items) { const t = Math.min(it.amount, left); it.amount = r2(it.amount - t); left = r2(left - t); if (t) (it as any).settledOnAccount = r2(t); }
          items = items.filter(i => i.amount > 0); onAccount = left ? -left : 0;
        }
      } else {
        // FIFO: amounts that increase the balance are items; amounts that reduce it settle the oldest items first.
        const inc: { date: string; no: string; amt: number }[] = []; let settle = 0;
        const ob = sign * p.ob; if (ob > 0) inc.push({ date: books, no: 'Opening', amt: ob }); else settle += -ob;
        for (const e of E[p.id] || []) { const a = sign * (e.dr - e.cr); if (a > 0) inc.push({ date: e.date, no: e.number, amt: a }); else settle += -a; }
        for (const it of inc) { const t = Math.min(it.amt, settle); it.amt = r2(it.amt - t); settle = r2(settle - t); }
        items = inc.filter(i => i.amt > 0).map(i => mk(i.no || '', i.date, null, i.amt));
        onAccount = settle > 0 ? -settle : 0;
      }
      const buckets: Record<string, number> = Object.fromEntries(BUCKETS.map(([k]) => [k, 0]));
      for (const it of items) buckets[it.bucket] = r2(buckets[it.bucket] + it.amount);
      // MSME: micro and small suppliers must be paid within the agreed days, at most 45 (15 when nothing is agreed).
      // PUR-21: a trader's Udyam registration does not bring the 45-day rule (Udyam for retail and wholesale trade is for priority lending only).
      const limit = side === 'payable' && ['micro', 'small'].includes(p.msme_type) && p.msme_activity !== 'trading' ? Math.min(p.credit_days ?? 15, 45) : null;
      const msmeOver = limit == null ? 0 : r2(items.filter(i => daysBetween(i.date, asOn) > limit).reduce((a, i) => a + i.amount, 0));
      return { id: p.id, name: p.name, gstin: p.gstin, phone: p.contact?.phone || null, creditDays: p.credit_days, msme: p.msme_type, msmeActivity: p.msme_activity, udyam: p.udyam_no, msmeLimit: limit, msmeOver,
        balance: bal, onAccount: r2(onAccount), buckets, overdue: r2(items.filter(i => i.days > 0).reduce((a, i) => a + i.amount, 0)), items: items.sort((a, b) => a.date.localeCompare(b.date)) };
    }).filter((p: any) => Math.abs(p.balance) > 0.004 || p.items.length);
    const totals: Record<string, number> = { balance: 0, onAccount: 0, overdue: 0, msmeOver: 0, ...Object.fromEntries(BUCKETS.map(([k]) => [k, 0])) };
    for (const p of out) { totals.balance += p.balance; totals.onAccount += p.onAccount; totals.overdue += p.overdue; totals.msmeOver += p.msmeOver; for (const [k] of BUCKETS) totals[k] += p.buckets[k]; }
    for (const k of Object.keys(totals)) totals[k] = r2(totals[k]);
    return { side, asOn, basis, buckets: BUCKETS, parties: out.sort((a: any, b: any) => b.balance - a.balance), totals };
  }
}
