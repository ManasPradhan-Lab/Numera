// GEM-07 GeM orders, LOAs and work orders (GTO1): consignees, lines, a sales order in one step, delivery and LD.
// GEM-09 CRAC and payments (GTC1): one row per consignee invoice; CRAC due after delivery, payment due after CRAC,
// deductions (GST TDS, income-tax TDS, LD, others) and the receipt in the books; MSMED Act interest for micro and small units.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str, todayIst } from '../routes/common.ts';
import { edit, settings, caller, on, L, bankLedger, n } from './common.ts';
import { deliveryStage, ldAmount, msmedInterest, netDue, gstTds, isMse, r2, isDate } from './core.ts';

const KINDS = ['gem', 'loa', 'work_order', 'po', 'rate_contract'];

export function registerTenderOrders(app: FastifyInstance, db: pg.Pool) {
  const call = caller(app);
  const order = async (c: string, id: unknown) => { const o = id ? (await db.query(`select o.*, o.value::float value, o.pbg_pct::float pbg_pct, o.ld_pct_week::float ld_pct_week, o.ld_cap_pct::float ld_cap_pct,
      to_char(o.order_date,'YYYY-MM-DD') order_date, to_char(o.deliver_by,'YYYY-MM-DD') deliver_by, l.name buyer_ledger, t.number tender_number, t.ref_no tender_ref, d.number sales_order
    from gt_order o left join ledger l on l.id = o.buyer_ledger_id left join gt_tender t on t.id = o.tender_id left join trade_doc d on d.id = o.sales_order_id where o.id = $1 and o.company_id = $2`, [id, c]).catch(() => ({ rows: [] as any[] }))).rows[0] : null;
    if (!o) throw new Bad('No such order', 404); return o; };
  /** Deliveries with their stage, LD and interest worked out. */
  const deliveries = async (c: string, where = '', args: any[] = []) => {
    const s = await settings(db, c); const today = todayIst(); const mse = isMse(s.profile);
    const rows = (await db.query(`select d.id, d.order_id, d.consignee_id, g.name consignee, d.voucher_id, d.invoice_no, to_char(d.invoice_date,'YYYY-MM-DD') invoice_date, d.amount::float amount, d.taxable::float taxable,
        to_char(d.delivered_on,'YYYY-MM-DD') delivered_on, to_char(d.crac_on,'YYYY-MM-DD') crac_on, d.crac_no, d.auto_crac, to_char(d.paid_on,'YYYY-MM-DD') paid_on, d.paid_amount::float paid_amount,
        d.gst_tds::float gst_tds, d.it_tds::float it_tds, d.ld::float ld, d.other_ded::float other_ded, rv.number receipt, d.note,
        o.order_no, o.kind order_kind, o.buyer_org, o.value::float order_value, to_char(coalesce(g.deliver_by, o.deliver_by),'YYYY-MM-DD') deliver_by, coalesce(o.ld_pct_week, $2)::float ld_pct, coalesce(o.ld_cap_pct, $3)::float ld_cap
      from gt_delivery d join gt_order o on o.id = d.order_id left join gt_consignee g on g.id = d.consignee_id left join voucher rv on rv.id = d.receipt_voucher_id
      where d.company_id = $1 ${where} order by d.paid_on nulls first, d.delivered_on nulls first, d.invoice_date`, [c, s.ld_pct_week, s.ld_cap_pct, ...args])).rows;
    return rows.map(r => { const st = deliveryStage(r, today, s.crac_days, s.pay_days); const ldx = ldAmount(r.taxable ?? r.amount, r.deliver_by, r.delivered_on, r.ld_pct, r.ld_cap);
      const accepted = r.crac_on; const int = mse ? msmedInterest(r.amount, accepted, r.paid_on || today, s.bank_rate) : { days: 0, interest: 0 };
      return { ...r, ...st, ld_suggested: ldx.ld, late_days: ldx.days, gst_tds_suggested: gstTds(r.taxable ?? r.amount / 1.18, r.order_value), net_due: netDue({ amount: r.amount, gst_tds: r.gst_tds, it_tds: r.it_tds, ld: r.ld, other_ded: r.other_ded }), msmed_days: int.days, msmed_interest: int.interest }; });
  };

  app.get('/api/tenders/orders', h(async (req) => { const c = companyOf(req); const st = ['open', 'delivered', 'closed', 'cancelled'].includes(req.query?.status) ? req.query.status : null;
    return (await db.query(`select o.id, o.kind, o.order_no, to_char(o.order_date,'YYYY-MM-DD') order_date, o.buyer_org, o.value::float value, to_char(o.deliver_by,'YYYY-MM-DD') deliver_by, o.status, t.number tender_number, so.number sales_order,
        (select count(*)::int from gt_consignee g where g.order_id = o.id) consignees,
        (select coalesce(sum(d.amount),0)::float from gt_delivery d where d.order_id = o.id) invoiced,
        (select coalesce(sum(d.amount),0)::float from gt_delivery d where d.order_id = o.id and d.paid_on is not null) paid,
        (select count(*)::int from gt_delivery d where d.order_id = o.id and d.delivered_on is not null and d.crac_on is null) crac_pending,
        (select s.status from gt_security s where s.order_id = o.id and s.kind = 'pbg' order by s.created_at desc limit 1) pbg_status, o.pbg_pct::float pbg_pct,
        o.deliver_by < $3::date and o.status = 'open' late
      from gt_order o left join gt_tender t on t.id = o.tender_id left join trade_doc so on so.id = o.sales_order_id
      where o.company_id = $1 and ($2::text is null or o.status = $2) order by o.status = 'open' desc, o.deliver_by nulls last, o.order_date desc`, [c, st, todayIst()])).rows; }));
  app.get('/api/tenders/orders/:id', h(async (req) => { const c = companyOf(req); const o = await order(c, req.params.id);
    const [ls, gs, sec] = await Promise.all([db.query(`select l.line_no, l.item_id, i.name item, l.description, l.qty::float qty, l.rate::float rate, l.gst_rate::float gst_rate from gt_order_line l left join item i on i.id = l.item_id where l.order_id = $1 order by l.line_no`, [o.id]),
      db.query(`select id, name, address, state, to_char(deliver_by,'YYYY-MM-DD') deliver_by, value::float value from gt_consignee where order_id = $1 order by name`, [o.id]),
      db.query(`select id, mode, amount::float amount, status, ref_no, to_char(valid_to,'YYYY-MM-DD') valid_to from gt_security where order_id = $1 and kind = 'pbg' order by created_at`, [o.id])]);
    return { ...o, lines: ls.rows, consignees: gs.rows, pbg: sec.rows, pbg_due: r2(o.value * o.pbg_pct / 100), deliveries: await deliveries(c, 'and d.order_id = $4', [o.id]) }; }));

  app.post('/api/tenders/orders', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {};
    const kind = KINDS.includes(b.kind) ? b.kind : 'gem'; const no = str(b.order_no, 80); if (!no) throw new Bad('Give the order or contract number');
    if (!isDate(b.order_date)) throw new Bad('Give the order date'); if (b.deliver_by && (!isDate(b.deliver_by) || b.deliver_by < b.order_date)) throw new Bad('Delivery date is before the order date');
    let tender: any = null; if (b.tender_id) { tender = (await db.query(`select id, status, buyer_org, pbg_pct::float pbg_pct from gt_tender where id = $1 and company_id = $2`, [b.tender_id, c]).catch(() => ({ rows: [] as any[] }))).rows[0]; if (!tender) throw new Bad('Choose the tender'); }
    const buyer = str(b.buyer_org, 150) || tender?.buyer_org; if (!buyer) throw new Bad('Give the buyer organisation');
    if (b.buyer_ledger_id && !(await db.query(`select 1 from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code = 'sd'`, [b.buyer_ledger_id, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('Choose the customer ledger of the buyer');
    const lines = (Array.isArray(b.lines) ? b.lines : []).slice(0, 200).map((l: any) => ({ item_id: l.item_id || null, description: str(l.description, 200), qty: Number(l.qty) || 0, rate: Number(l.rate) || 0, gst_rate: l.gst_rate == null || l.gst_rate === '' ? 18 : Number(l.gst_rate) })).filter((l: any) => l.description || l.item_id);
    if (lines.some((l: any) => !(l.qty > 0) || l.rate < 0)) throw new Bad('Every line needs a quantity and rate');
    const value = lines.length ? r2(lines.reduce((a: number, l: any) => a + l.qty * l.rate, 0)) : r2(Number(b.value) || 0); if (!(value > 0)) throw new Bad('Give the order value (before GST) or its lines');
    const pbg = n(b.pbg_pct) ?? tender?.pbg_pct ?? 0; if (!(pbg >= 0 && pbg <= 100)) throw new Bad('Performance security is 0 to 100%');
    const gs = (Array.isArray(b.consignees) ? b.consignees : []).slice(0, 200).map((g: any) => ({ name: str(g.name, 150), address: str(g.address, 300) || null, state: /^\d{2}$/.test(str(g.state, 2)) ? str(g.state, 2) : null, deliver_by: isDate(g.deliver_by) ? g.deliver_by : null, value: Number(g.value) || 0 })).filter((g: any) => g.name);
    const cl = await db.connect(); let id = '';
    try { await cl.query('begin');
      id = (await cl.query(`insert into gt_order (company_id, tender_id, kind, order_no, order_date, buyer_org, buyer_ledger_id, value, deliver_by, pbg_pct, ld_pct_week, ld_cap_pct, note, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`,
        [c, tender?.id ?? null, kind, no, b.order_date, buyer, b.buyer_ledger_id || null, value, b.deliver_by || null, pbg, n(b.ld_pct_week), n(b.ld_cap_pct), str(b.note, 500) || null, req.user.id])
        .catch(e => { if (e.code === '23505') throw new Bad(`Order ${no} is already entered`, 409); throw e; })).rows[0].id;
      for (const [i, l] of lines.entries()) { if (l.item_id && !(await cl.query(`select 1 from item where id = $1 and company_id = $2`, [l.item_id, c])).rowCount) throw new Bad(`Line ${i + 1}: no such item`);
        await cl.query(`insert into gt_order_line (order_id, line_no, item_id, description, qty, rate, gst_rate) values ($1,$2,$3,$4,$5,$6,$7)`, [id, i + 1, l.item_id, l.description || 'Item', l.qty, l.rate, l.gst_rate]); }
      for (const g of gs) await cl.query(`insert into gt_consignee (order_id, name, address, state, deliver_by, value) values ($1,$2,$3,$4,$5,$6)`, [id, g.name, g.address, g.state, g.deliver_by, g.value]);
      if (tender && !['won', 'cancelled'].includes(tender.status)) await cl.query(`update gt_tender set status = 'won', result_on = coalesce(result_on, $2), our_rank = coalesce(our_rank, 1), updated_at = now() where id = $1`, [tender.id, b.order_date]);
      await cl.query('commit'); } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    await audit(db, req, 'gt_order', id, 'insert', null, { order_no: no, value, buyer }); return { id, value, pbg_due: r2(value * pbg / 100) }; }));
  app.post('/api/tenders/orders/:id/consignees', h(async (req) => { edit(req); const c = companyOf(req); const o = await order(c, req.params.id); const g: any = req.body || {};
    const name = str(g.name, 150); if (!name) throw new Bad('Give the consignee');
    const id = (await db.query(`insert into gt_consignee (order_id, name, address, state, deliver_by, value) values ($1,$2,$3,$4,$5,$6) returning id`, [o.id, name, str(g.address, 300) || null, /^\d{2}$/.test(str(g.state, 2)) ? g.state : null, isDate(g.deliver_by) ? g.deliver_by : null, Number(g.value) || 0])).rows[0].id;
    return { id }; }));
  app.post('/api/tenders/orders/:id/status', h(async (req) => { edit(req); const c = companyOf(req); const o = await order(c, req.params.id); const st = String(req.body?.status || '');
    if (!['open', 'delivered', 'closed', 'cancelled'].includes(st)) throw new Bad('Choose the status');
    if (st === 'closed' && (await db.query(`select 1 from gt_delivery where order_id = $1 and paid_on is null`, [o.id])).rowCount) throw new Bad('Some invoices are not paid yet', 409);
    await db.query(`update gt_order set status = $2 where id = $1`, [o.id, st]); await audit(db, req, 'gt_order', o.id, 'update', { status: o.status }, { status: st }); return { ok: true }; }));
  /** Sales order in the books from the GeM order (every line needs a stock item and the buyer a customer ledger). */
  app.post('/api/tenders/orders/:id/sales-order', h(async (req) => { edit(req); const c = companyOf(req); const o = await order(c, req.params.id);
    if (o.sales_order_id) throw new Bad(`Sales order ${o.sales_order} is already made`, 409);
    if (!(await on(db, c, 'sales'))) throw new Bad('Sales is not switched on for this company', 409);
    if (!o.buyer_ledger_id) throw new Bad('Choose the customer ledger of the buyer first');
    const ls = (await db.query(`select item_id, qty::float qty, rate::float rate, description from gt_order_line where order_id = $1 order by line_no`, [o.id])).rows;
    if (!ls.length) throw new Bad('The order has no lines'); const miss = ls.find((l: any) => !l.item_id); if (miss) throw new Bad(`Link "${miss.description}" to a stock item first`);
    const so = await call(req, 'POST', '/api/orders', { kind: 'sales_order', date: o.order_date, due_date: o.deliver_by || undefined, party_id: o.buyer_ledger_id, ref_no: o.order_no.slice(0, 40), ref_date: o.order_date,
      narration: `${o.kind === 'gem' ? 'GeM contract' : 'Order'} ${o.order_no} from ${o.buyer_org}`.slice(0, 300), lines: ls.map((l: any) => ({ item_id: l.item_id, qty: l.qty, rate: l.rate })) });
    await db.query(`update gt_order set sales_order_id = $2 where id = $1`, [o.id, so.id]); return { id: so.id, number: so.number }; }));
  /** Sales invoices of the buyer not yet on any delivery row (to pick from). */
  app.get('/api/tenders/orders/:id/invoices', h(async (req) => { const c = companyOf(req); const o = await order(c, req.params.id); if (!o.buyer_ledger_id) return [];
    return (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, (v.doc #>> '{totals,total}')::float total, (v.doc #>> '{totals,taxable}')::float taxable from voucher v join voucher_type vt on vt.id = v.voucher_type_id
      where v.company_id = $1 and v.party_ledger_id = $2 and vt.base_type = 'sales' and v.doc is not null and v.status = 'posted' and not exists (select 1 from gt_delivery d where d.voucher_id = v.id) order by v.date desc limit 200`, [c, o.buyer_ledger_id])).rows; }));

  // ---------- GEM-09 deliveries, CRAC and payments ----------
  app.get('/api/tenders/payments', h(async (req) => { const c = companyOf(req); const rows = await deliveries(c); const st = str(req.query?.stage, 20);
    const by: Record<string, any> = {}; for (const r of rows) if (r.stage !== 'paid') { const k = r.buyer_org; const x = by[k] ??= { buyer: k, to_deliver: 0, crac_pending: 0, crac_overdue: 0, pay_pending: 0, pay_overdue: 0, total: 0 }; x[r.stage] = r2(x[r.stage] + r.amount); x.total = r2(x.total + r.amount); }
    const sum = (s: string) => r2(rows.filter(r => r.stage === s).reduce((a, r) => a + r.amount, 0));
    return { rows: st ? rows.filter(r => r.stage === st || st === 'open' && r.stage !== 'paid') : rows, by_buyer: Object.values(by).sort((a: any, b: any) => b.total - a.total),
      totals: { to_deliver: sum('to_deliver'), crac_pending: sum('crac_pending'), crac_overdue: sum('crac_overdue'), pay_pending: sum('pay_pending'), pay_overdue: sum('pay_overdue'), msmed_interest: r2(rows.filter(r => r.stage !== 'paid').reduce((a, r) => a + r.msmed_interest, 0)) } }; }));
  app.post('/api/tenders/deliveries', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {}; const o = await order(c, b.order_id);
    if (o.status === 'cancelled') throw new Bad('The order is cancelled', 409);
    if (b.consignee_id && !(await db.query(`select 1 from gt_consignee where id = $1 and order_id = $2`, [b.consignee_id, o.id]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('Choose a consignee of this order');
    let inv = { voucher_id: null as string | null, invoice_no: str(b.invoice_no, 40), invoice_date: b.invoice_date, amount: r2(Number(b.amount) || 0), taxable: n(b.taxable) };
    if (b.voucher_id) { const v = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, (v.doc #>> '{totals,total}')::float total, (v.doc #>> '{totals,taxable}')::float taxable, v.party_ledger_id from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.id = $1 and v.company_id = $2 and vt.base_type = 'sales'`, [b.voucher_id, c]).catch(() => ({ rows: [] as any[] }))).rows[0];
      if (!v) throw new Bad('Choose the sales invoice'); if (o.buyer_ledger_id && v.party_ledger_id !== o.buyer_ledger_id) throw new Bad('That invoice is not to this buyer');
      if ((await db.query(`select 1 from gt_delivery where voucher_id = $1`, [v.id])).rowCount) throw new Bad(`Invoice ${v.number} is already on an order`, 409);
      inv = { voucher_id: v.id, invoice_no: v.number, invoice_date: v.date, amount: v.total, taxable: v.taxable }; }
    if (!inv.invoice_no) throw new Bad('Give the invoice number or pick the invoice'); if (!isDate(inv.invoice_date)) throw new Bad('Give the invoice date'); if (!(inv.amount > 0)) throw new Bad('Give the invoice amount');
    const del = isDate(b.delivered_on) ? b.delivered_on : null;
    const id = (await db.query(`insert into gt_delivery (company_id, order_id, consignee_id, voucher_id, invoice_no, invoice_date, amount, taxable, delivered_on, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [c, o.id, b.consignee_id || null, inv.voucher_id, inv.invoice_no, inv.invoice_date, inv.amount, inv.taxable, del, str(b.note, 300) || null])).rows[0].id;
    await audit(db, req, 'gt_delivery', id, 'insert', null, { order: o.order_no, invoice: inv.invoice_no, amount: inv.amount }); return { id }; }));
  app.put('/api/tenders/deliveries/:id', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {};
    const d = (await deliveries(c, 'and d.id = $4', [req.params.id]).catch(() => []))[0]; if (!d) throw new Bad('No such invoice row', 404);
    if (d.paid_on) throw new Bad('It is paid: undo the payment to change it', 409);
    const del = b.delivered_on === undefined ? d.delivered_on : isDate(b.delivered_on) ? b.delivered_on : null; const crac = b.crac_on === undefined ? d.crac_on : isDate(b.crac_on) ? b.crac_on : null;
    if (crac && !del) throw new Bad('Give the delivery date before the CRAC'); if (crac && del && crac < del) throw new Bad('CRAC is before delivery'); if (del && del < d.invoice_date && !b.force) throw new Bad('Delivered before the invoice date?');
    await db.query(`update gt_delivery set delivered_on = $2, crac_on = $3, crac_no = $4, auto_crac = $5, note = coalesce($6, note) where id = $1`, [d.id, del, crac, str(b.crac_no ?? d.crac_no, 60) || null, b.auto_crac ?? d.auto_crac, str(b.note, 300) || null]);
    await audit(db, req, 'gt_delivery', d.id, 'update', { delivered_on: d.delivered_on, crac_on: d.crac_on }, { delivered_on: del, crac_on: crac }); return { ok: true }; }));
  app.post('/api/tenders/deliveries/:id/payment', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {};
    const d = (await deliveries(c, 'and d.id = $4', [req.params.id]).catch(() => []))[0]; if (!d) throw new Bad('No such invoice row', 404);
    if (d.paid_on) throw new Bad('Payment is already entered', 409); if (!d.crac_on && !b.force) throw new Bad('No CRAC yet: enter the CRAC date first (payment follows CRAC)', 409);
    const date = isDate(b.paid_on) ? b.paid_on : todayIst(); if (d.crac_on && date < d.crac_on) throw new Bad('Paid before the CRAC?');
    const ded = { gst_tds: r2(Number(b.gst_tds) || 0), it_tds: r2(Number(b.it_tds) || 0), ld: r2(Number(b.ld) || 0), other_ded: r2(Number(b.other_ded) || 0) };
    if (Object.values(ded).some(v => v < 0)) throw new Bad('Deductions cannot be negative');
    const paid = b.paid_amount == null || b.paid_amount === '' ? netDue({ amount: d.amount, ...ded }) : r2(Number(b.paid_amount)); if (!(paid > 0)) throw new Bad('Give the amount received');
    const settled = r2(paid + ded.gst_tds + ded.it_tds + ded.ld + ded.other_ded); if (settled > d.amount + 0.5) throw new Bad(`Received plus deductions (₹${settled.toLocaleString('en-IN')}) is more than the invoice (₹${d.amount.toLocaleString('en-IN')})`);
    let rv: any = null; const o = await order(c, d.order_id);
    if (b.books !== false && o.buyer_ledger_id) {
      const bank = await bankLedger(db, c, b.bank_ledger_id);
      const billWise = (await db.query(`select is_bill_wise from ledger where id = $1`, [o.buyer_ledger_id])).rows[0]?.is_bill_wise && !!d.voucher_id;
      const lines: any[] = [{ ledger_id: bank, dr: paid }];
      if (ded.gst_tds) lines.push({ ledger_id: await L.gstTds(db, c), dr: ded.gst_tds }); if (ded.it_tds) lines.push({ ledger_id: await L.tds(db, c), dr: ded.it_tds });
      if (ded.ld) lines.push({ ledger_id: await L.ld(db, c), dr: ded.ld }); if (ded.other_ded) lines.push({ ledger_id: await L.other(db, c), dr: ded.other_ded });
      lines.push({ ledger_id: o.buyer_ledger_id, cr: settled, ...(billWise ? { bills: [{ ref_type: 'against', bill_name: d.invoice_no, amount: settled }] } : {}) });
      rv = await call(req, 'POST', '/api/vouchers', { type: 'receipt', date, narration: `Payment from ${o.buyer_org}${str(b.ref_no, 40) ? ' (ref ' + str(b.ref_no, 40) + ')' : ''} for ${d.invoice_no} (${o.kind === 'gem' ? 'GeM contract' : 'order'} ${o.order_no}${d.consignee ? ', ' + d.consignee : ''})`.slice(0, 300), lines });
    }
    await db.query(`update gt_delivery set paid_on = $2, paid_amount = $3, gst_tds = $4, it_tds = $5, ld = $6, other_ded = $7, receipt_voucher_id = $8 where id = $1`, [d.id, date, paid, ded.gst_tds, ded.it_tds, ded.ld, ded.other_ded, rv?.id ?? null]);
    if (!(await db.query(`select 1 from gt_delivery where order_id = $1 and paid_on is null`, [o.id])).rowCount && o.status === 'delivered') await db.query(`update gt_order set status = 'closed' where id = $1`, [o.id]);
    await audit(db, req, 'gt_delivery', d.id, 'update', null, { paid, ...ded, voucher: rv?.number }); return { ok: true, paid, short: r2(d.amount - settled), voucher: rv?.number ?? null }; }));
  app.delete('/api/tenders/deliveries/:id/payment', h(async (req) => { edit(req); const c = companyOf(req);
    const d = (await db.query(`select id, receipt_voucher_id from gt_delivery where id = $1 and company_id = $2 and paid_on is not null`, [req.params.id, c]).catch(() => ({ rows: [] as any[] }))).rows[0];
    if (!d) throw new Bad('No payment to undo', 404); if (d.receipt_voucher_id) await call(req, 'POST', `/api/vouchers/${d.receipt_voucher_id}/cancel`, { reason: 'Tender payment undone' });
    await db.query(`update gt_delivery set paid_on = null, paid_amount = null, gst_tds = 0, it_tds = 0, ld = 0, other_ded = 0, receipt_voucher_id = null where id = $1`, [d.id]); return { ok: true }; }));
}
