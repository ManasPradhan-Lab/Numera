// VMS-10 Payables dashboard: one page for the buyer's accounts payable and vendor work.
//  - What we owe: supplier outstanding, overdue, ageing by due date, cash needed this week and the next four weeks;
//  - DPO (days payable outstanding) = outstanding ÷ net purchases of the last 365 days × 365;
//  - MSME: bills of micro and small suppliers past their 45-day (or agreed) date, and those due in 7 days;
//  - Payment holds, goods received not yet billed (GRNI) and bills ahead of goods received, by PO line at the PO rate;
//  - Spend by supplier and by category (a supplier in several approved categories is split equally), purchases and payments by month;
//  - Work waiting: applications, supplier invoices, early-pay requests, payment runs to approve, corrective actions to check.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h, todayIst } from '../routes/common.ts';
import { books } from './books.ts';

const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const plus = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

/** Days payable outstanding: what we owe now against the purchases of the period, in days. */
export const dpoOf = (owed: number, purchases: number, days = 365) => purchases > 0 && owed > 0 ? Math.round(owed / purchases * days) : null;
/** Spend by category: a supplier approved in several categories counts equally in each; others go to "No category". */
export function byCategory(spend: { ledger_id: string; amount: number }[], cats: Map<string, string[]>) {
  const out = new Map<string, number>();
  for (const s of spend) { const cs = cats.get(s.ledger_id)?.length ? cats.get(s.ledger_id)! : ['No category'];
    for (const k of cs) out.set(k, r2((out.get(k) ?? 0) + s.amount / cs.length)); }
  return [...out].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
}

export function registerVmsDashboard(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  app.get('/api/vms/dashboard', h(async (req) => {
    const c = companyOf(req); const q: any = req.query || {}; const asOn = isDate(q.to) ? q.to : todayIst(); const from = plus(asOn, -364);
    // what we owe
    const P: any = await B.payables(c, asOn); const parties: any[] = P.parties ?? [];
    const items = parties.flatMap(p => (p.items ?? []).map((i: any) => ({ ...i, ledger_id: p.id, supplier: p.name })));
    const sumIf = (f: (i: any) => boolean) => r2(items.filter(f).reduce((a, i) => a + i.amount, 0));
    const owed = r2(parties.reduce((a, p) => a + Math.max(0, p.balance), 0));
    const weeks = [0, 1, 2, 3].map(w => { const a = plus(asOn, w * 7 + (w ? 1 : 0)), b = plus(asOn, w * 7 + 7); return { from: w ? a : asOn, to: b, amount: sumIf(i => i.due >= (w ? a : asOn) && i.due <= b) }; });
    const ageing = (P.buckets ?? []).map(([k, label]: [string, string]) => ({ key: k, label, amount: r2(parties.reduce((a, p) => a + (p.buckets?.[k] ?? 0), 0)) }));
    // purchases and payments
    const flows = await B.supplierFlows(c, from, asOn);
    const purchases = r2(flows.reduce((a, f) => a + f.purchases, 0)), paid = r2(flows.reduce((a, f) => a + f.paid, 0));
    const months: { month: string; purchases: number; paid: number }[] = [];
    for (let k = 5; k >= 0; k--) { const d = new Date(Date.parse(asOn.slice(0, 7) + '-01T00:00:00Z')); d.setUTCMonth(d.getUTCMonth() - k); const m = d.toISOString().slice(0, 7);
      const fm = flows.filter(f => f.month === m); months.push({ month: m, purchases: r2(fm.reduce((a, f) => a + f.purchases, 0)), paid: r2(fm.reduce((a, f) => a + f.paid, 0)) }); }
    const per = new Map<string, { ledger_id: string; name: string; msme_type: string | null; amount: number }>();
    for (const f of flows) { const x = per.get(f.ledger_id) ?? { ledger_id: f.ledger_id, name: f.name, msme_type: f.msme_type, amount: 0 }; x.amount = r2(x.amount + f.purchases); per.set(f.ledger_id, x); }
    const spend = [...per.values()].filter(s => s.amount > 0).sort((a, b) => b.amount - a.amount);
    const bal = new Map(parties.map(p => [p.id, p]));
    const top = spend.slice(0, 10).map(s => ({ ...s, share: purchases > 0 ? r2(s.amount / purchases * 100) : 0, owed: r2(Math.max(0, bal.get(s.ledger_id)?.balance ?? 0)), overdue: r2(bal.get(s.ledger_id)?.overdue ?? 0) }));
    const cats = new Map<string, string[]>();
    for (const r of (await db.query(`select ledger_id, category from supplier_category where company_id = $1 and approved order by category`, [c])).rows) (cats.get(r.ledger_id) ?? cats.set(r.ledger_id, []).get(r.ledger_id)!).push(r.category);
    // MSME
    const ms = await B.msmeBills(c, asOn);
    const msme = { over: r2(ms.filter(b => b.left < 0).reduce((a, b) => a + b.amount, 0)), over_count: ms.filter(b => b.left < 0).length,
      soon: r2(ms.filter(b => b.left >= 0 && b.left <= 7).reduce((a, b) => a + b.amount, 0)), soon_count: ms.filter(b => b.left >= 0 && b.left <= 7).length,
      bills: ms.filter(b => b.left <= 7).slice(0, 10).map(b => ({ supplier: b.supplier, bill: b.bill, date: b.date, due: b.due, amount: b.amount, left: b.left })) };
    // holds
    const holds = (await db.query(`select count(*)::int n, coalesce(sum((select sum(vl.cr) from voucher_line vl where vl.voucher_id = h.voucher_id and vl.ledger_id = v.party_ledger_id)), 0)::float amount
      from vms_payment_hold h join voucher v on v.id = h.voucher_id where h.company_id = $1 and h.status = 'held'`, [c])).rows[0];
    // goods received not billed, and billed ahead of receipt, by PO line at the PO rate (after discount)
    const gap = (await db.query(`
      with pl as (select p.id po_id, p.number po, p.party_ledger_id ledger, l.line_no, coalesce(l.description, i.name) item, (l.rate * (1 - l.discount_pct / 100))::float eff
          from trade_doc p join trade_doc_line l on l.doc_id = p.id join item i on i.id = l.item_id where p.company_id = $1 and p.kind = 'purchase_order' and p.status <> 'cancelled'),
        g as (select gl.from_doc_id po_id, gl.from_line_no line_no, gl.doc_id, gl.line_no gline, gl.qty, gd.date from trade_doc_line gl join trade_doc gd on gd.id = gl.doc_id
          where gd.company_id = $1 and gd.kind = 'goods_receipt' and gd.status <> 'cancelled' and gd.date <= $2),
        rec as (select po_id, line_no, sum(qty)::float received, max(date) last_grn from g group by 1, 2),
        bil as (select coalesce(g.po_id, vi.from_doc_id) po_id, coalesce(g.line_no, vi.from_line_no) line_no, sum(vi.qty)::float billed, max(v.date) last_bill
          from voucher_item vi join voucher v on v.id = vi.voucher_id join voucher_type vt on vt.id = v.voucher_type_id left join g on g.doc_id = vi.from_doc_id and g.gline = vi.from_line_no
          where v.company_id = $1 and v.status = 'posted' and vt.base_type = 'purchase' and vi.from_doc_id is not null and v.date <= $2 group by 1, 2)
      select pl.po, pl.ledger, l.name supplier, pl.item, pl.eff, coalesce(rec.received, 0) received, coalesce(bil.billed, 0) billed, to_char(rec.last_grn,'YYYY-MM-DD') last_grn, to_char(bil.last_bill,'YYYY-MM-DD') last_bill
      from pl join ledger l on l.id = pl.ledger left join rec using (po_id, line_no) left join bil using (po_id, line_no)
      where abs(coalesce(rec.received, 0) - coalesce(bil.billed, 0)) > 0.0005 order by pl.po, pl.line_no`, [c, asOn])).rows;
    const line = (r: any, qty: number) => ({ po: r.po, supplier: r.supplier, item: r.item, qty: Math.round(qty * 1000) / 1000, value: r2(qty * r.eff), last_grn: r.last_grn, last_bill: r.last_bill });
    const grni = gap.filter((r: any) => r.received > r.billed).map((r: any) => line(r, r.received - r.billed));
    const ahead = gap.filter((r: any) => r.billed > r.received).map((r: any) => line(r, r.billed - r.received));
    // work waiting
    const w = (await db.query(`select
        (select count(*) from supplier_application where company_id = $1 and status = 'submitted')::int applications,
        (select count(*) from vms_invoice where company_id = $1 and status = 'submitted')::int invoices,
        (select count(*) from vms_epd_request where company_id = $1 and status = 'requested')::int early_pay,
        (select count(*) from vms_pay_run where company_id = $1 and status = 'draft')::int pay_runs,
        (select count(*) from vms_scar where company_id = $1 and status = 'responded')::int scars_to_check,
        (select count(*) from vms_scar where company_id = $1 and status = 'open' and due_on < $2)::int scars_overdue`, [c, asOn])).rows[0];
    return { asOn, from,
      owed: { total: owed, overdue: sumIf(i => i.days > 0), advances: r2(parties.reduce((a, p) => a + Math.max(0, -p.balance), 0)), suppliers: parties.filter(p => p.balance > 0.004).length, ageing, weeks },
      dpo: dpoOf(owed, purchases), purchases, paid, months, top, categories: byCategory(spend, cats), msme,
      holds: { count: holds.n, amount: r2(holds.amount) },
      grni: { total: r2(grni.reduce((a: number, x: any) => a + x.value, 0)), lines: grni.slice(0, 50) }, ahead: { total: r2(ahead.reduce((a: number, x: any) => a + x.value, 0)), lines: ahead.slice(0, 50) },
      waiting: w };
  }));
}
