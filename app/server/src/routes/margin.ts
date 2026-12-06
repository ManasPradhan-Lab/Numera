// AI-13 Margin guard report: posted sales in a period whose items went below cost or below the minimum margin.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h } from './common.ts';
import { marginOf } from '../lib/margin.ts';

const isDate = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

export async function marginReport(db: pg.Pool | pg.PoolClient, c: string, q: any) {
  const to = isDate(q.to) ? q.to : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const from = isDate(q.from) ? q.from : to.slice(0, 8) + '01';
  if (to < from) throw new Bad('The end date is before the start');
  const lines = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, p.name party, vi.item_id, (vi.qty * vi.factor)::float qty, vi.taxable::float taxable
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_item vi on vi.voucher_id = v.id left join ledger p on p.id = v.party_ledger_id
    where v.company_id = $1 and v.status = 'posted' and not v.is_optional and vt.base_type = 'sales' and v.date between $2 and $3 order by v.date, v.number, vi.line_no`, [c, from, to])).rows;
  const by = new Map<string, any>(); for (const l of lines) { if (!by.has(l.id)) by.set(l.id, { id: l.id, number: l.number, date: l.date, party: l.party, lines: [] }); by.get(l.id).lines.push(l); }
  const cache = new Map<string, Map<string, number>>(); const rows: any[] = [];
  for (const v of by.values()) for (const m of await marginOf(db, c, v.date, v.lines, cache)) rows.push({ voucher_id: v.id, number: v.number, date: v.date, party: v.party, ...m });
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return { from, to, invoices: by.size, rows, totals: { belowCost: rows.filter(r => r.level === 'below_cost').length, belowMin: rows.filter(r => r.level === 'below_min').length, loss: r2(rows.reduce((a, r) => a + r.loss, 0)) } };
}

export function registerMargin(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/margin/report', h(async (req) => marginReport(db, companyOf(req), req.query || {})));
}
