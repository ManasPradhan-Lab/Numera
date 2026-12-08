// ECM-08 TCS and TDS by e-commerce operators: GST TCS (CGST s.52, 0.5% of net taxable supplies) and income-tax TDS (s.393(1) of
// the 2025 Act, earlier 194-O, 0.1%) worked out from our own orders and returns, against what the operators kept in payouts and what
// the GST portal (GSTR-8 credit, "TCS and TDS credit received") and Form 26AS show. GSTR-1 Table 14 summary. Accepted TCS moves to the
// electronic cash ledger in the books. ECM-09 dashboard and alerts are here too.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import type { Books } from './books.ts';
import type { Engine } from './engine.ts';
import { KINDS, addDays, creditsFromCsv, daysBetween, isDate, monthOf, parseCsv, r2, tcsOn, tdsOn } from './core.ts';

export function registerEcomTax(app: FastifyInstance, db: pg.Pool, B: Books, E: Engine) {
  /** Per marketplace channel and month: our net value, TCS/TDS due on it, kept by the channel, shown on the portal / 26AS. */
  const recon = async (c: string, from: string, to: string) => {
    const chs = (await db.query(`select id, name, kind, operator_gstin, operator_tan from ecom_channel where company_id = $1 order by name`, [c])).rows.filter((x: any) => KINDS[x.kind]?.marketplace);
    const ids = chs.map((x: any) => x.id);
    const sales = (await db.query(`select o.channel_id, to_char(date_trunc('month', o.order_date),'YYYY-MM-DD') m, sum(o.taxable)::float taxable, sum(o.tax)::float tax, sum(o.total)::float total
      from ecom_order o where o.company_id = $1 and o.invoice_id is not null and o.order_date between $2 and $3 and o.channel_id = any($4) group by 1, 2`, [c, from, to, ids])).rows;
    const rets = (await db.query(`select r.channel_id, to_char(date_trunc('month', r.received_on),'YYYY-MM-DD') m, sum(ol.taxable * (x->>'qty')::numeric / ol.qty)::float taxable, sum(ol.tax * (x->>'qty')::numeric / ol.qty)::float tax
      from ecom_return r, jsonb_array_elements(r.lines) x, ecom_order_line ol where ol.order_id = r.order_id and ol.line_no = (x->>'line_no')::int
        and r.company_id = $1 and r.status = 'credited' and r.received_on between $2 and $3 and r.channel_id = any($4) group by 1, 2`, [c, from, to, ids])).rows;
    const kept = (await db.query(`select s.channel_id, to_char(date_trunc('month', coalesce(o.order_date, s.date)),'YYYY-MM-DD') m, l.kind, -sum(l.amount)::float amount
      from ecom_settlement_line l join ecom_settlement s on s.id = l.settlement_id left join ecom_order o on o.id = l.order_id
      where s.company_id = $1 and l.kind in ('tcs','tds') and coalesce(o.order_date, s.date) between $2 and $3 and s.channel_id = any($4) group by 1, 2, 3`, [c, from, to, ids])).rows;
    const credits = (await db.query(`select id, kind, operator, to_char(month,'YYYY-MM-DD') m, taxable::float taxable, amount::float amount, status, (select number from voucher where id = claim_voucher_id) voucher
      from ecom_tax_credit where company_id = $1 and month between $2 and $3`, [c, monthOf(from), to])).rows;
    const months: string[] = []; for (let m = monthOf(from); m <= to; m = monthOf(addDays(m, 32))) months.push(m);
    const rows: any[] = [];
    for (const ch of chs) for (const m of months) {
      const s = sales.find((x: any) => x.channel_id === ch.id && x.m === m), rt = rets.find((x: any) => x.channel_id === ch.id && x.m === m);
      const net = r2((s?.taxable ?? 0) - (rt?.taxable ?? 0)); const k = (kind: string) => r2(kept.find((x: any) => x.channel_id === ch.id && x.m === m && x.kind === kind)?.amount ?? 0);
      const tc = credits.find((x: any) => x.kind === 'gst_tcs' && x.operator === ch.operator_gstin && x.m === m), td = credits.find((x: any) => x.kind === 'it_tds' && x.operator === ch.operator_tan && x.m === m);
      if (!s && !rt && !k('tcs') && !k('tds') && !tc && !td) continue;
      const tcsDue = tcsOn(net, m), tdsDue = tdsOn(s?.taxable ?? 0, m);
      const status = (due: number, keptAmt: number, portal: any) => !portal ? (keptAmt || due ? 'not_on_portal' : 'ok') : Math.abs(portal.amount - due) <= Math.max(1, due * 0.01) && Math.abs(portal.amount - keptAmt) <= Math.max(1, due * 0.01) ? 'matched' : portal.amount < Math.min(due, keptAmt) - 1 ? 'short' : 'differs';
      rows.push({ channel_id: ch.id, channel: ch.name, operator_gstin: ch.operator_gstin, operator_tan: ch.operator_tan, month: m, sales: r2(s?.taxable ?? 0), returns: r2(rt?.taxable ?? 0), net, tax: r2((s?.tax ?? 0) - (rt?.tax ?? 0)),
        tcs: { due: tcsDue, kept: k('tcs'), portal: tc?.amount ?? null, portal_value: tc?.taxable ?? null, credit_id: tc?.id ?? null, credit_status: tc?.status ?? null, voucher: tc?.voucher ?? null, status: status(tcsDue, k('tcs'), tc) },
        tds: { due: tdsDue, kept: k('tds'), portal: td?.amount ?? null, credit_id: td?.id ?? null, credit_status: td?.status ?? null, status: status(tdsDue, k('tds'), td) } });
    }
    const stray = credits.filter((x: any) => !rows.some(r => (x.kind === 'gst_tcs' ? r.tcs.credit_id : r.tds.credit_id) === x.id));
    return { rows, stray, channels: chs.map((x: any) => ({ id: x.id, name: x.name, operator_gstin: x.operator_gstin, operator_tan: x.operator_tan })) };
  };
  const period = (q: any) => { const to = isDate(q?.to) ? q.to : todayIst(); const from = isDate(q?.from) ? q.from : monthOf(addDays(to, -180)); return { from, to }; };

  app.get('/api/ecom/tax', h(async (req) => { const c = companyOf(req); const { from, to } = period(req.query); const r = await recon(c, from, to);
    // GSTR-1 Table 14: supplies made through each e-commerce operator (net of returns), by operator GSTIN.
    const t14 = new Map<string, any>(); for (const x of r.rows) { const k = x.operator_gstin || '(operator GSTIN not set)'; const a = t14.get(k) ?? { operator_gstin: k, channels: new Set(), net: 0, tax: 0 };
      a.channels.add(x.channel); a.net = r2(a.net + x.net); a.tax = r2(a.tax + x.tax); t14.set(k, a); }
    const tot = (f: (x: any) => number) => r2(r.rows.reduce((a, x) => a + f(x), 0));
    return { from, to, ...r, table14: [...t14.values()].map(a => ({ ...a, channels: [...a.channels].join(', ') })),
      totals: { net: tot(x => x.net), tcs_due: tot(x => x.tcs.due), tcs_kept: tot(x => x.tcs.kept), tcs_portal: tot(x => x.tcs.portal ?? 0), tds_due: tot(x => x.tds.due), tds_kept: tot(x => x.tds.kept), tds_portal: tot(x => x.tds.portal ?? 0) } }; }));

  const saveCredit = async (c: string, kind: string, x: { operator: string; month: string; taxable: number; amount: number }, source: string) => {
    if (!['gst_tcs', 'it_tds'].includes(kind)) throw new Bad('Choose TCS (GST) or TDS (income tax)');
    if (kind === 'gst_tcs' && !/^[0-9]{2}[A-Z0-9]{13}$/.test(x.operator)) throw new Bad(`${x.operator || 'The operator'}: give the operator's 15-character GSTIN`);
    if (kind === 'it_tds' && !/^[A-Z]{4}[0-9]{5}[A-Z]$/.test(x.operator)) throw new Bad(`${x.operator || 'The operator'}: give the operator's TAN`);
    if (!isDate(x.month) || !(x.amount > 0)) throw new Bad('Give the month and the amount');
    const r = await db.query(`insert into ecom_tax_credit (company_id, kind, operator, month, taxable, amount, source) values ($1,$2,$3,$4,$5,$6,$7)
      on conflict (company_id, kind, operator, month) do update set taxable = excluded.taxable, amount = excluded.amount where ecom_tax_credit.status in ('pending','rejected') returning id`, [c, kind, x.operator, monthOf(x.month), r2(x.taxable || 0), r2(x.amount), source]);
    return r.rows[0]?.id as string | undefined;
  };
  app.post('/api/ecom/tax/credits', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const b: any = req.body || {};
    const id = await saveCredit(c, b.kind, { operator: str(b.operator, 15).toUpperCase(), month: str(b.month, 10).length === 7 ? b.month + '-01' : b.month, taxable: Number(b.taxable) || 0, amount: Number(b.amount) }, 'manual');
    if (!id) throw new Bad('That month is already accepted or claimed', 409); await audit(db, req, 'ecom_tax_credit', id, 'insert', null, b); return { id }; }));
  app.post('/api/ecom/tax/credits/import', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const kind = String(req.body?.kind ?? '');
    const rows = parseCsv(String(req.body?.csv ?? '')); if (!rows.length) throw new Bad('Paste or choose the file from the GST portal or Form 26AS (CSV with a header row)');
    const { credits, skipped } = creditsFromCsv(rows); let added = 0; const errors: string[] = [];
    // 26AS lists each credit; the portal lists each month. Add up by operator and month first.
    const sum = new Map<string, any>(); for (const x of credits) { const k = x.operator + x.month; const a = sum.get(k) ?? { ...x, amount: 0, taxable: 0 }; a.amount = r2(a.amount + x.amount); a.taxable = r2(a.taxable + x.taxable); sum.set(k, a); }
    for (const x of sum.values()) { try { if (await saveCredit(c, kind, x, 'upload')) added++; } catch (e: any) { errors.push(e.message); } }
    return { added, skipped: [...skipped, ...errors] }; }));
  app.put('/api/ecom/tax/credits/:id', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const st = String(req.body?.status ?? '');
    if (!['pending', 'accepted', 'rejected'].includes(st)) throw new Bad('Choose accept or reject');
    const r = await db.query(`update ecom_tax_credit set status = $3 where id = $1 and company_id = $2 and status <> 'claimed' returning id`, [req.params.id, c, st]);
    if (!r.rowCount) throw new Bad('Already claimed, or no such credit', 409); await audit(db, req, 'ecom_tax_credit', req.params.id, 'update', null, { status: st }); return { ok: true }; }));
  /** Accepted GST TCS credit: in the books it moves from TCS receivable to the electronic cash ledger, where it pays GST. */
  app.post('/api/ecom/tax/credits/:id/claim', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req);
    const t = (await db.query(`select *, amount::float amount, to_char(month,'YYYY-MM-DD') m from ecom_tax_credit where id = $1 and company_id = $2`, [req.params.id, c])).rows[0]; if (!t) throw new Bad('No such credit', 404);
    if (t.kind !== 'gst_tcs') throw new Bad('TDS is claimed in the income-tax return, not in the books');
    if (t.status !== 'accepted') throw new Bad(t.status === 'claimed' ? 'Already claimed' : 'Accept the credit on the GST portal first, then mark it accepted here', 409);
    const date = isDate(req.body?.date) ? req.body.date : todayIst();
    const v = await B.journal(req, { date, narration: `GST TCS credit ${t.operator} for ${t.m.slice(0, 7)} accepted on the portal: to the electronic cash ledger`,
      lines: [{ ledger_id: await B.ledger(c, 'cash'), dr: t.amount }, { ledger_id: await B.ledger(c, 'tcs'), cr: t.amount }] });
    await db.query(`update ecom_tax_credit set status = 'claimed', claim_voucher_id = $2 where id = $1`, [t.id, v.id]); await audit(db, req, 'ecom_tax_credit', t.id, 'post', null, { voucher: v.number });
    return { voucher: v.number }; }));

  // ---------- ECM-09 dashboard ----------
  app.get('/api/ecom/dashboard', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const to = isDate(q.to) ? q.to : todayIst(); const from = isDate(q.from) ? q.from : addDays(to, -29);
    const ch = (await db.query(`select ch.id, ch.name, ch.kind, ch.mode, ch.settle_days, to_char(ch.last_sync_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') last_sync,
        count(o.id) filter (where o.order_date between $2 and $3)::int orders, coalesce(sum(o.total) filter (where o.order_date between $2 and $3 and o.status <> 'cancelled'),0)::float gmv,
        count(o.id) filter (where o.order_date between $2 and $3 and o.status = 'cancelled')::int cancelled, count(o.id) filter (where o.order_date between $2 and $3 and o.status in ('returned','rto'))::int returned,
        count(o.id) filter (where o.invoice_id is null and o.status in ('shipped','delivered','returned'))::int unposted,
        (select count(*) from ecom_listing li where li.channel_id = ch.id and li.item_id is null and li.combo is null)::int unmapped
      from ecom_channel ch left join ecom_order o on o.channel_id = ch.id where ch.company_id = $1 group by ch.id order by ch.name`, [c, from, to])).rows;
    const pay = (await db.query(`select s.channel_id, sum(l.amount) filter (where l.kind in ('commission','fixed_fee','shipping','other_fee'))::float fees, sum(l.amount)::float net, sum(l.amount) filter (where l.kind in ('sale','refund'))::float sales
      from ecom_settlement_line l join ecom_settlement s on s.id = l.settlement_id where s.company_id = $1 and s.date between $2 and $3 group by 1`, [c, from, to])).rows;
    const draft = (await db.query(`select count(*)::int n, coalesce(sum(payout),0)::float amt from ecom_settlement where company_id = $1 and status = 'draft'`, [c])).rows[0];
    const overdue = (await db.query(`select count(*)::int n, coalesce(sum(o.total),0)::float amt from ecom_order o join ecom_channel ch on ch.id = o.channel_id where o.company_id = $1 and o.status in ('shipped','delivered')
      and o.order_date < current_date - ch.settle_days and not exists (select 1 from ecom_settlement_line l where l.order_id = o.id and l.kind = 'sale')`, [c])).rows[0];
    const rets = (await db.query(`select count(*) filter (where status = 'expected')::int expected, count(*) filter (where claim_status in ('raised','approved'))::int claims, coalesce(sum(claim_amount) filter (where claim_status in ('raised','approved')),0)::float claim_amt from ecom_return where company_id = $1`, [c])).rows[0];
    const sku = (await db.query(`select ol.sku, coalesce(i.name, ol.sku) item, ch.name channel, sum(ol.qty)::float qty, sum(coalesce(ol.taxable, ol.amount))::float revenue,
        sum(ol.qty * coalesce(li.pack_qty,1) * coalesce(i.purchase_rate,0))::float cost,
        coalesce((select -sum(l.amount * ol2.amount / nullif(o2.total,0)) from ecom_settlement_line l join ecom_order_line ol2 on ol2.order_id = l.order_id join ecom_order o2 on o2.id = l.order_id
          where ol2.sku = ol.sku and o2.channel_id = ch.id and o2.order_date between $2 and $3 and l.kind in ('commission','fixed_fee','shipping','other_fee')),0)::float fees,
        count(*) filter (where o.status in ('returned','rto'))::int returns
      from ecom_order_line ol join ecom_order o on o.id = ol.order_id join ecom_channel ch on ch.id = o.channel_id left join ecom_listing li on li.id = ol.listing_id left join item i on i.id = li.item_id
      where o.company_id = $1 and o.order_date between $2 and $3 and o.status not in ('cancelled') group by ol.sku, i.name, ch.id, ch.name order by revenue desc limit 15`, [c, from, to])).rows
      .map((r: any) => ({ ...r, profit: r2(r.revenue - r.cost - r.fees), margin: r.revenue ? r2((r.revenue - r.cost - r.fees) * 100 / r.revenue) : null }));
    const daily = (await db.query(`select to_char(order_date,'YYYY-MM-DD') d, count(*)::int orders, sum(total) filter (where status <> 'cancelled')::float gmv from ecom_order where company_id = $1 and order_date between $2 and $3 group by 1 order by 1`, [c, from, to])).rows;
    const channels = ch.map((x: any) => { const p = pay.find((y: any) => y.channel_id === x.id); return { ...x, kind_name: KINDS[x.kind]?.name, fees: r2(-(p?.fees ?? 0)), payout: r2(p?.net ?? 0),
      fee_pct: p?.sales ? r2(-(p.fees ?? 0) * 100 / p.sales) : null, return_pct: x.orders ? r2(x.returned * 100 / x.orders) : null }; });
    const sum = (k: string) => r2(channels.reduce((a: number, x: any) => a + (x[k] ?? 0), 0));
    return { from, to, channels, totals: { orders: sum('orders'), gmv: sum('gmv'), cancelled: sum('cancelled'), returned: sum('returned'), fees: sum('fees'), payout: sum('payout'), unposted: sum('unposted'), unmapped: sum('unmapped') },
      draft_payouts: draft, overdue, returns: rets, sku, daily }; }));

  /** For the Alerts bell (routes/alerts.ts reads this; skipped when eCommerce is off). */
  app.get('/api/ecom/alerts', h(async (req) => { const c = companyOf(req); const out: any[] = []; const add = (a: any) => { if (a.count) out.push(a); };
    const d = (await db.query(`select (select count(*) from ecom_listing li where li.company_id = $1 and li.active and li.item_id is null and li.combo is null)::int unmapped,
        (select count(*) from ecom_order o where o.company_id = $1 and o.invoice_id is null and o.status in ('shipped','delivered','returned') and o.order_date < current_date)::int unposted,
        (select count(*) from ecom_settlement s where s.company_id = $1 and s.status = 'draft')::int draft,
        (select count(*) from ecom_return r where r.company_id = $1 and r.status = 'expected' and r.date < current_date - 10)::int late_returns,
        (select count(*) from ecom_sync_log l where l.company_id = $1 and not l.ok and l.at > now() - interval '1 day')::int sync_errors`, [c])).rows[0];
    add({ code: 'ecom_unmapped', level: 'warn', title: `${d.unmapped} channel SKU${d.unmapped > 1 ? 's' : ''} not mapped to items`, detail: 'Orders with them cannot be invoiced', count: d.unmapped, go: 'ESK1' });
    add({ code: 'ecom_unposted', level: 'warn', title: `${d.unposted} shipped order${d.unposted > 1 ? 's' : ''} not yet invoiced`, detail: 'Post them from Channel Orders', count: d.unposted, go: 'EOR1' });
    add({ code: 'ecom_draft', level: 'info', title: `${d.draft} payout${d.draft > 1 ? 's' : ''} not yet in the books`, detail: 'Settlements', count: d.draft, go: 'ESE1' });
    add({ code: 'ecom_returns', level: 'warn', title: `${d.late_returns} return${d.late_returns > 1 ? 's' : ''} expected for over 10 days`, detail: 'Chase the courier or raise a claim', count: d.late_returns, go: 'ERT1' });
    add({ code: 'ecom_sync', level: 'error', title: `${d.sync_errors} channel sync error${d.sync_errors > 1 ? 's' : ''} today`, detail: 'See the sync log on Channels', count: d.sync_errors, go: 'ECH1' });
    return out; }));
  void daysBetween; void E;
}
