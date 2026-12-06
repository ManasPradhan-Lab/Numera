// AI-07 (part 1) Cash forecast: cash and bank today, then week by week for 13 weeks: customer bills at the date each
// customer usually pays (AI-06), supplier bills at their due date, post-dated entries already made, and the regular
// cash flows not tied to bills (cash sales, salaries, rent...) at their average of the last 12 weeks.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h } from './common.ts';
import { outstanding } from './outstanding.ts';
import { payInsights } from './payinsights.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const today = () => new Date().toLocaleDateString('en-CA');
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);

export async function groupLedgers(db: Db, c: string, codes: string[]) {
  return (await db.query(`with recursive g(id) as (select id from account_group where company_id = $1 and code = any($2) union all select a.id from account_group a join g on a.parent_id = g.id)
    select id from ledger where company_id = $1 and group_id in (select id from g)`, [c, codes])).rows.map((r: any) => r.id as string);
}

export async function cashForecast(db: Db, c: string, on: string, weeks = 13) {
  const cash = await groupLedgers(db, c, ['cash', 'bank', 'bod']); const parties = await groupLedgers(db, c, ['sd', 'sc']);
  const ob = (await db.query('select coalesce(sum(opening_balance), 0)::float v from ledger where id = any($1::uuid[])', [cash])).rows[0].v;
  const mv = (await db.query('select coalesce(sum(dr - cr), 0)::float v from book_line where company_id = $1 and ledger_id = any($2::uuid[]) and date <= $3', [c, cash, on])).rows[0].v;
  const opening = r2(ob + mv);
  const end = addDays(on, weeks * 7);
  const W = Array.from({ length: weeks }, (_, i) => ({ week: i + 1, from: addDays(on, i * 7 + 1), to: addDays(on, i * 7 + 7), receipts: 0, payments: 0, scheduled: 0, regular_in: 0, regular_out: 0, net: 0, closing: 0 }));
  const slot = (d: string) => { const i = Math.floor((Date.parse(d) - Date.parse(on) - 1) / (7 * 864e5)); return W[Math.max(0, i)] ?? null; };
  // Customers: each open bill at its usual payment date; anything already late lands in week 1.
  const late = new Map((await payInsights(db, c, on)).map(x => [x.ledger_id, Math.max(0, x.avg_late ?? 0)]));
  const rec = await outstanding(db, c, { side: 'receivable', to: on, basis: 'due' });
  const recList: any[] = [];
  for (const p of rec.parties as any[]) for (const it of p.items) {
    const when = addDays(it.due, Math.round(late.get(p.id) ?? 0)); const d = when <= on ? addDays(on, 1) : when;
    if (d <= end) { slot(d)!.receipts = r2(slot(d)!.receipts + it.amount); recList.push({ party: p.name, bill: it.bill, amount: it.amount, expected: d }); }
  }
  // Suppliers: at their due date (overdue ones in week 1).
  const pay = await outstanding(db, c, { side: 'payable', to: on, basis: 'due' });
  for (const p of pay.parties as any[]) for (const it of p.items) { const d = it.due <= on ? addDays(on, 1) : it.due; if (d <= end) slot(d)!.payments = r2(slot(d)!.payments + it.amount); }
  // Entries already made for later dates (post-dated cheques and the like).
  for (const r of (await db.query(`select to_char(date,'YYYY-MM-DD') d, sum(dr - cr)::float v from book_line where company_id = $1 and ledger_id = any($2::uuid[]) and date > $3 and date <= $4 group by 1`, [c, cash, on, end])).rows)
    slot(r.d)!.scheduled = r2(slot(r.d)!.scheduled + r.v);
  // Regular flows: cash and bank movements of the last 12 weeks whose entries touch no customer or supplier.
  const reg = (await db.query(`select coalesce(sum(bl.dr), 0)::float i, coalesce(sum(bl.cr), 0)::float o from book_line bl where bl.company_id = $1 and bl.ledger_id = any($2::uuid[]) and bl.date > $3 and bl.date <= $4
      and not exists (select 1 from book_line x where x.voucher_id = bl.voucher_id and x.ledger_id = any($5::uuid[])) and not exists (select 1 from book_line y where y.voucher_id = bl.voucher_id and y.ledger_id = any($2::uuid[]) and y.ledger_id <> bl.ledger_id)`,
    [c, cash, addDays(on, -84), on, parties])).rows[0];
  const regIn = r2(reg.i / 12), regOut = r2(reg.o / 12);
  let bal = opening; let low = { amount: opening, week: 0 }; let firstNegative: number | null = opening < 0 ? 0 : null;
  for (const w of W) {
    w.regular_in = regIn; w.regular_out = regOut;
    w.net = r2(w.receipts - w.payments + w.scheduled + regIn - regOut); bal = r2(bal + w.net); w.closing = bal;
    if (bal < low.amount) low = { amount: bal, week: w.week }; if (bal < 0 && firstNegative == null) firstNegative = w.week;
  }
  return { on, opening, weeks: W, closing: bal, low, first_negative: firstNegative, regular: { in: regIn, out: regOut },
    receivables: r2(W.reduce((a, w) => a + w.receipts, 0)), payables: r2(W.reduce((a, w) => a + w.payments, 0)), biggest_receipts: recList.sort((a, b) => b.amount - a.amount).slice(0, 10) };
}

export function registerCashForecast(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/insights/cash-forecast', h(async (req) => cashForecast(db, companyOf(req), isDate(req.query?.on) ? req.query.on : today(), Math.min(26, Math.max(4, Number(req.query?.weeks) || 13)))));
}
