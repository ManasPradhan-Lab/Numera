// CPT-02 The customer's account: home (balance, overdue, ageing, what waits for them), invoices and notes with search and PDF,
// statement for any period (CSV download), ageing by due date, and payments received with the bills they settled.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, h, str, todayIst } from '../routes/common.ts';
import { cpOf, cpLog, cpSettings, isDate, isUuid, r2 } from './core.ts';
import { cpBooks } from './books.ts';

const TYPE: Record<string, string> = { sales: 'Invoice', receipt: 'Payment', creditnote: 'Credit note', debitnote: 'Debit note', journal: 'Adjustment', payment: 'Refund' };
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
/** Bucket of an amount overdue by `d` days (not yet due = 'current'). */
export const bucketOf = (d: number) => d <= 0 ? 'current' : d <= 30 ? 'd30' : d <= 60 ? 'd60' : d <= 90 ? 'd90' : 'd90p';

export function registerCpAccount(app: FastifyInstance, db: pg.Pool) {
  const B = cpBooks(app, db);
  const fyStart = async (c: string) => (await db.query(`select to_char(starts_on,'YYYY-MM-DD') s from fiscal_year where company_id = $1 and starts_on <= $2 order by starts_on desc limit 1`, [c, todayIst()])).rows[0]?.s
    ?? (await db.query(`select to_char(books_from,'YYYY-MM-DD') d from company where id = $1`, [c])).rows[0].d;
  /** Open bills with ageing and dispute flags. */
  const openBills = async (c: string, ledger: string) => {
    const T = todayIst(); const held = new Map((await db.query(`select bill_name, number from cp_dispute where company_id = $1 and ledger_id = $2 and status in ('open','answered')`, [c, ledger])).rows.map((r: any) => [r.bill_name, r.number]));
    return (await B.pending(ledger)).filter(b => b.pending > 0.004).map(b => { const late = b.due_date ? days(b.due_date, T) : 0;
      return { bill: b.bill_name, date: b.bill_date, due_date: b.due_date, amount: r2(b.pending), days_late: Math.max(0, late), bucket: bucketOf(late), overdue: late > 0, disputed: held.get(b.bill_name) ?? null }; });
  };
  const ageing = (bills: any[]) => { const a: Record<string, number> = { current: 0, d30: 0, d60: 0, d90: 0, d90p: 0 }; for (const b of bills) a[b.bucket] = r2(a[b.bucket] + b.amount); return a; };

  app.get('/api/cp/home', h(async (req) => { const v = await cpOf(req); const c = v.company_id; const s = await cpSettings(db, c);
    const bills = await openBills(c, v.ledger_id); const balance = await B.balance(v.ledger_id);
    const next = bills.filter(b => !b.overdue && b.due_date).sort((a, b) => a.due_date.localeCompare(b.due_date))[0] ?? null;
    const n = async (sql: string) => (await db.query(sql, [c, v.ledger_id])).rows[0].n as number;
    return { balance, overdue: r2(bills.filter(b => b.overdue).reduce((a, b) => a + b.amount, 0)), ageing: ageing(bills), next_due: next ? { bill: next.bill, amount: next.amount, due_date: next.due_date } : null,
      quotes: s.show_quotes ? await n(`select count(*)::int n from trade_doc d where d.company_id = $1 and d.party_ledger_id = $2 and d.kind = 'quotation' and d.status = 'open' and d.approval = 'approved'
        and (d.due_date is null or d.due_date >= current_date) and not exists (select 1 from cp_quote_reply r where r.doc_id = d.id)`) : 0,
      disputes: await n(`select count(*)::int n from cp_dispute where company_id = $1 and ledger_id = $2 and status = 'answered'`),
      confirmations: await n(`select count(*)::int n from cp_confirm where company_id = $1 and ledger_id = $2 and status = 'sent'`),
      payments: await n(`select count(*)::int n from cp_payment where company_id = $1 and ledger_id = $2 and status in ('paid','posted') and paid_at > now() - interval '30 days'`),
      recent: (await db.query(`select bl.number, bl.base_type, to_char(bl.date,'YYYY-MM-DD') date, bl.dr::float dr, bl.cr::float cr from book_line bl where bl.ledger_id = $1 order by bl.date desc, bl.number desc limit 6`, [v.ledger_id])).rows
        .map((r: any) => ({ ...r, type: TYPE[r.base_type] ?? 'Entry' })) }; }));

  app.get('/api/cp/ageing', h(async (req) => { const v = await cpOf(req); const bills = await openBills(v.company_id, v.ledger_id); return { bills, ageing: ageing(bills), total: r2(bills.reduce((a, b) => a + b.amount, 0)) }; }));

  // Invoices, credit and debit notes
  app.get('/api/cp/invoices', h(async (req) => { const v = await cpOf(req); const c = v.company_id; const q: any = req.query || {};
    const from = isDate(q.from) ? q.from : null, to = isDate(q.to) ? q.to : null, text = str(q.q, 40);
    const rows = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, vt.base_type kind, exists (select 1 from einvoice e where e.voucher_id = v.id and e.status = 'active') irn,
        coalesce((v.doc #>> '{totals,total}')::float, (select sum(vl.dr + vl.cr) from voucher_line vl where vl.voucher_id = v.id and vl.ledger_id = v.party_ledger_id)::float) total,
        coalesce((select array_agg(b.bill_name) from bill_ref b join voucher_line vl on vl.id = b.voucher_line_id where vl.voucher_id = v.id and vl.ledger_id = v.party_ledger_id and b.ref_type = 'new'), array[v.number]) bill_names
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id
      where v.company_id = $1 and v.party_ledger_id = $2 and vt.base_type in ('sales','creditnote','debitnote') and v.status = 'posted' and not v.is_optional
        and ($3::date is null or v.date >= $3) and ($4::date is null or v.date <= $4) and ($5 = '' or v.number ilike '%' || $5 || '%') order by v.date desc, v.number desc limit 300`, [c, v.ledger_id, from, to, text])).rows;
    const open = new Map((await openBills(c, v.ledger_id)).map(b => [b.bill, b]));
    return rows.map((i: any) => { const bs = (i.bill_names as string[]).map(n => open.get(n)).filter(Boolean) as any[]; const due = r2(bs.reduce((a, b) => a + b.amount, 0));
      const status = i.kind !== 'sales' ? 'note' : bs.some(b => b.disputed) ? 'disputed' : due <= 0.004 ? 'paid' : bs.some(b => b.overdue) ? 'overdue' : due < i.total - 0.004 ? 'part_paid' : 'due';
      return { id: i.id, number: i.number, date: i.date, kind: i.kind, type: TYPE[i.kind], total: i.total, due, due_date: bs[0]?.due_date ?? null, status, bills: i.bill_names, irn: i.irn }; }); }));
  const myVoucher = async (v: any, id: unknown) => { const r = isUuid(id) ? (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, v.doc, (select e.irn from einvoice e where e.voucher_id = v.id and e.status = 'active' limit 1) irn, vt.base_type kind from voucher v join voucher_type vt on vt.id = v.voucher_type_id
      where v.id = $1 and v.company_id = $2 and v.party_ledger_id = $3 and v.status = 'posted' and vt.base_type in ('sales','creditnote','debitnote')`, [id, v.company_id, v.ledger_id])).rows[0] : null;
    if (!r) throw new Bad('Invoice not found', 404); return r; };
  app.get('/api/cp/invoices/:id', h(async (req) => { const v = await cpOf(req); const x = await myVoucher(v, req.params.id);
    const lines = (await db.query(`select i.name item, vi.hsn, vi.qty::float qty, vi.uqc, vi.rate::float rate, vi.taxable::float taxable, vi.gst_rate::float gst_rate, (vi.cgst + vi.sgst + vi.igst + vi.cess)::float tax
      from voucher_item vi join item i on i.id = vi.item_id where vi.voucher_id = $1 order by vi.line_no`, [x.id])).rows;
    const open = (await openBills(v.company_id, v.ledger_id)).find(b => b.bill === x.number);
    await cpLog(v, 'invoice', x.number);
    return { id: x.id, number: x.number, date: x.date, kind: x.kind, type: TYPE[x.kind], supplier: x.doc?.supplier ?? { name: v.company }, buyer: x.doc?.buyer ?? { name: v.customer }, lines, totals: x.doc?.totals ?? {}, irn: x.irn,
      due: open?.amount ?? 0, due_date: open?.due_date ?? null, disputed: open?.disputed ?? null }; }));
  app.get('/api/cp/invoices/:id/pdf', h(async (req) => { const v = await cpOf(req); const x = await myVoucher(v, req.params.id);
    if (x.kind !== 'sales' && x.kind !== 'creditnote' && x.kind !== 'debitnote') throw new Bad('No PDF for this entry');
    const r = await B.asUser(v.company_id, as => B.invoicePdf(as, x.id)); await cpLog(v, 'pdf', x.number); return { name: r.name, pdf: r.pdf }; }));

  // Statement of account
  const statement = async (v: any, q: any) => { const from = isDate(q.from) ? q.from : await fyStart(v.company_id), to = isDate(q.to) ? q.to : todayIst();
    if (from > to) throw new Bad('From is after To');
    const ob = (await db.query(`select ((select opening_balance from ledger where id = $1) + coalesce((select sum(dr - cr) from book_line where ledger_id = $1 and date < $2), 0))::float v`, [v.ledger_id, from])).rows[0].v;
    let bal = r2(ob);
    const rows = (await db.query(`select bl.number, bl.base_type, to_char(bl.date,'YYYY-MM-DD') date, bl.dr::float dr, bl.cr::float cr, v.narration from book_line bl left join voucher v on v.id = bl.voucher_id
      where bl.ledger_id = $1 and bl.date between $2 and $3 order by bl.date, bl.number`, [v.ledger_id, from, to])).rows.map((r: any) => ({ date: r.date, type: TYPE[r.base_type] ?? 'Entry', number: r.number, debit: r.dr, credit: r.cr, balance: (bal = r2(bal + r.dr - r.cr)) }));
    return { company: v.company, customer: v.customer, from, to, opening: r2(ob), rows, closing: bal, debits: r2(rows.reduce((a: number, r: any) => a + r.debit, 0)), credits: r2(rows.reduce((a: number, r: any) => a + r.credit, 0)) };
  };
  app.get('/api/cp/statement', h(async (req, reply) => { const v = await cpOf(req); const s = await statement(v, req.query || {}); const q: any = req.query || {};
    if (q.format === 'csv') { await cpLog(v, 'statement_csv', `${s.from} to ${s.to}`);
      const esc = (x: any) => { const t = String(x ?? ''); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
      const lines = [`Statement of account,${esc(s.customer)},with ${esc(s.company)}`, `From,${s.from},To,${s.to}`, 'Date,Entry,Number,Debit,Credit,Balance', `${s.from},Opening balance,,,,${s.opening.toFixed(2)}`,
        ...s.rows.map((r: any) => [r.date, r.type, r.number, r.debit ? r.debit.toFixed(2) : '', r.credit ? r.credit.toFixed(2) : '', r.balance.toFixed(2)].map(esc).join(',')), `${s.to},Closing balance,,${s.debits.toFixed(2)},${s.credits.toFixed(2)},${s.closing.toFixed(2)}`];
      reply.header('content-type', 'text/csv; charset=utf-8').header('content-disposition', `attachment; filename="statement-${s.from}-to-${s.to}.csv"`); return lines.join('\r\n') + '\r\n'; }
    await cpLog(v, 'statement', `${s.from} to ${s.to}`); return s; }));

  // Payments received (receipts) with the bills settled
  app.get('/api/cp/receipts', h(async (req) => { const v = await cpOf(req);
    const rows = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, vt.base_type kind, vl.cr::float amount, v.narration,
        (select json_agg(json_build_object('bill', b.bill_name, 'amount', b.amount::float, 'type', b.ref_type)) from bill_ref b where b.voucher_line_id = vl.id) bills,
        (select json_build_object('mode', bi.mode, 'ref', bi.instrument_no) from voucher_line x join bank_instrument bi on bi.voucher_line_id = x.id where x.voucher_id = v.id limit 1) bank
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_line vl on vl.voucher_id = v.id and vl.ledger_id = $2 and vl.cr > 0
      where v.company_id = $1 and vt.base_type in ('receipt','journal') and v.status = 'posted' and v.date >= current_date - 400 order by v.date desc limit 200`, [v.company_id, v.ledger_id])).rows;
    return rows; }));
}
