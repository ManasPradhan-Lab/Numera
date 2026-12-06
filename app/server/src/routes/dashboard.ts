// PLT-05 Dashboard: sales, purchases, cash, stock and dues at a glance, for the month and the financial year to date.
// Book figures come from posted vouchers (book_line); receivables, payables, stock and profit are read through their own
// routes with the user's cookie, so the dashboard shows the same numbers as those reports and only what the role may see.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h } from './common.ts';
import { today } from './compliance.ts';

const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const monthEnd = (m: string) => { const d = new Date(m + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0); return d.toISOString().slice(0, 10); };
const prevMonth = (m: string) => { const d = new Date(m + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };

export function registerDashboard(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/dashboard', h(async (req) => {
    const c = companyOf(req); const to = isDate(req.query?.to) ? req.query.to : today();
    const fy = (await db.query(`select to_char(starts_on,'YYYY-MM-DD') f, to_char(ends_on,'YYYY-MM-DD') t, label from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, to])).rows[0]
      ?? (await db.query(`select to_char(starts_on,'YYYY-MM-DD') f, to_char(ends_on,'YYYY-MM-DD') t, label from fiscal_year where company_id = $1 order by starts_on desc limit 1`, [c])).rows[0];
    const from = fy.f <= to ? fy.f : to;
    const get = async (url: string) => { const r = await app.inject({ method: 'GET', url, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } }); return r.statusCode === 200 ? JSON.parse(r.body) : null; };

    // Month by month in the year: revenue (net of credit notes), purchases (net of debit notes), money in and out of cash and bank (contra left out).
    const months = (await db.query(`
      with m as (select to_char(d, 'YYYY-MM') as month from generate_series(date_trunc('month', $2::date), date_trunc('month', $3::date), interval '1 month') d)
      select m.month,
        coalesce(sum(case when g.schedule3 = 'pl.revenue' then b.cr - b.dr end), 0)::float sales,
        coalesce(sum(case when g.schedule3 = 'pl.purchases' then b.dr - b.cr end), 0)::float purchases,
        coalesce(sum(case when g.schedule3 = 'ca.cash' and b.base_type <> 'contra' then b.dr end), 0)::float money_in,
        coalesce(sum(case when g.schedule3 = 'ca.cash' and b.base_type <> 'contra' then b.cr end), 0)::float money_out
      from m left join book_line b on b.company_id = $1 and to_char(b.date, 'YYYY-MM') = m.month and b.date between $2 and $3
      left join ledger l on l.id = b.ledger_id left join account_group g on g.id = l.group_id
      group by m.month order by m.month`, [c, from, to])).rows.map((r: any) => ({ month: r.month, sales: r2(r.sales), purchases: r2(r.purchases), moneyIn: r2(r.money_in), moneyOut: r2(r.money_out) }));

    const thisM = to.slice(0, 7), lastM = prevMonth(thisM);
    const sumRange = async (code: string, a: string, b: string, inc: boolean) => r2(+(await db.query(`select coalesce(sum(${inc ? 'b.cr - b.dr' : 'b.dr - b.cr'}), 0)::float v
      from book_line b join ledger l on l.id = b.ledger_id join account_group g on g.id = l.group_id where b.company_id = $1 and g.schedule3 = $2 and b.date between $3 and $4`, [c, code, a, b])).rows[0].v);
    // Last month to the same day, so a part month is compared with a like part month.
    const lastTo = (() => { const e = monthEnd(lastM); const d = lastM + '-' + to.slice(8, 10); return d > e ? e : d; })();
    const month = { label: thisM, sales: await sumRange('pl.revenue', thisM + '-01', to, true), salesLast: await sumRange('pl.revenue', lastM + '-01', lastTo, true),
      purchases: await sumRange('pl.purchases', thisM + '-01', to, false) };

    const cash = (await db.query(`select t.ledger_id id, t.ledger name, t.closing::float balance from trial_balance($1, $2, $3) t join ledger l on l.id = t.ledger_id
      join account_group g on g.id = l.group_id where g.schedule3 = 'ca.cash' and t.closing <> 0 order by t.closing desc`, [c, from, to])).rows.map((r: any) => ({ ...r, balance: r2(r.balance) }));

    const top = (await db.query(`select p.id, p.name, sum(b.cr - b.dr)::float amount from book_line b join voucher v on v.id = b.voucher_id join ledger p on p.id = v.party_ledger_id
      join ledger l on l.id = b.ledger_id join account_group g on g.id = l.group_id
      where b.company_id = $1 and g.schedule3 = 'pl.revenue' and b.date between $2 and $3 group by p.id, p.name having sum(b.cr - b.dr) > 0 order by 3 desc limit 5`, [c, from, to])).rows
      .map((r: any) => ({ ...r, amount: r2(r.amount) }));
    const items = (await db.query(`select i.id, i.name, sum(vi.qty)::float qty, min(vi.uqc) uqc, sum(vi.taxable)::float amount from voucher_item vi join voucher v on v.id = vi.voucher_id
      join voucher_type vt on vt.id = v.voucher_type_id join item i on i.id = vi.item_id
      where v.company_id = $1 and v.status = 'posted' and not v.is_optional and vt.base_type = 'sales' and v.date between $2 and $3 group by i.id, i.name order by 5 desc limit 5`, [c, from, to])).rows
      .map((r: any) => ({ ...r, amount: r2(r.amount) }));

    const [recv, pay, stock, pl] = await Promise.all([get(`/api/reports/outstanding?side=receivable&basis=due&to=${to}`), get(`/api/reports/outstanding?side=payable&basis=due&to=${to}`),
      get(`/api/stock/summary?to=${to}`), get(`/api/reports/profit-loss?from=${from}&to=${to}`)]);
    const due = (o: any) => o ? { total: r2(o.totals.balance || 0), overdue: r2(o.totals.overdue || 0), parties: o.parties.filter((p: any) => p.balance > 0.004).length,
      buckets: o.buckets.map(([k, label]: any) => ({ key: k, label, amount: r2(o.totals[k] || 0) })) } : null;
    const tot = (k: 'sales' | 'purchases' | 'moneyIn' | 'moneyOut') => r2(months.reduce((a, m) => a + m[k], 0));
    return { to, fy: { from, to: fy.t, label: fy.label }, month,
      year: { sales: tot('sales'), purchases: tot('purchases'), moneyIn: tot('moneyIn'), moneyOut: tot('moneyOut'),
        grossProfit: pl ? pl.grossProfit : null, profit: pl ? pl.profit : null },
      cash: { total: r2(cash.reduce((a: number, r: any) => a + r.balance, 0)), ledgers: cash },
      receivable: due(recv), payable: due(pay), stock: stock ? { value: stock.total, items: stock.rows.length, belowReorder: stock.belowReorder, negative: stock.negative } : null,
      months, topCustomers: top, topItems: items };
  }));
}
