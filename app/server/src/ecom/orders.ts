// ECM-03 orders (pull, upload, status, GST invoice per order, bulk posting), ECM-04 stock to channels, ECM-05 returns and RTO
// (receive with condition, credit note, damaged units written off, claims to the channel).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import type { Books } from './books.ts';
import type { Engine } from './engine.ts';
import { addDays, isDate, ordersFromCsv, parseCsv, r2 } from './core.ts';

export function registerEcomOrders(app: FastifyInstance, db: pg.Pool, B: Books, E: Engine) {
  const range = (q: any) => { const to = isDate(q?.to) ? q.to : todayIst(); const from = isDate(q?.from) ? q.from : addDays(to, -30); return { from, to }; };

  app.get('/api/ecom/orders', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const { from, to } = range(q);
    return (await db.query(`select o.id, o.channel_id, ch.name channel, o.order_no, to_char(o.order_date,'YYYY-MM-DD') date, o.status, o.fulfilment, o.buyer, o.ship_state, s.name state, o.ship_city,
        o.total::float total, o.taxable::float taxable, o.tax::float tax, o.invoice_id, v.number invoice, (select count(*) from ecom_order_line ol join ecom_listing li on li.id = ol.listing_id where ol.order_id = o.id and li.item_id is null and li.combo is null)::int unmapped,
        (select string_agg(ol.sku || ' × ' || trim(to_char(ol.qty, 'FM999999990.###')), ', ' order by ol.line_no) from ecom_order_line ol where ol.order_id = o.id) items
      from ecom_order o join ecom_channel ch on ch.id = o.channel_id left join state s on s.code = o.ship_state left join voucher v on v.id = o.invoice_id
      where o.company_id = $1 and o.order_date between $2 and $3 and ($4::uuid is null or o.channel_id = $4) and ($5::text is null or o.status = $5 or ($5 = 'unposted' and o.invoice_id is null and o.status in ('shipped','delivered','returned')))
        and ($6::text is null or o.order_no ilike '%' || $6 || '%' or o.buyer ilike '%' || $6 || '%')
      order by o.order_date desc, o.order_no desc limit 1000`, [c, from, to, q.channel_id || null, q.status || null, str(q.q, 40) || null])).rows; }));

  app.get('/api/ecom/orders/:id', h(async (req) => { const c = companyOf(req);
    const o = (await db.query(`select o.*, to_char(o.order_date,'YYYY-MM-DD') date, o.total::float total, o.taxable::float taxable, o.tax::float tax, ch.name channel, s.name state, v.number invoice from ecom_order o join ecom_channel ch on ch.id = o.channel_id
      left join state s on s.code = o.ship_state left join voucher v on v.id = o.invoice_id where o.id = $1 and o.company_id = $2`, [req.params.id, c])).rows[0]; if (!o) throw new Bad('No such order', 404);
    const lines = (await db.query(`select ol.line_no, ol.sku, ol.qty::float qty, ol.amount::float amount, ol.gst_rate::float gst_rate, ol.taxable::float taxable, ol.tax::float tax, li.id listing_id, i.name item, li.combo is not null combo, li.pack_qty::float pack_qty
      from ecom_order_line ol left join ecom_listing li on li.id = ol.listing_id left join item i on i.id = li.item_id where ol.order_id = $1 order by ol.line_no`, [o.id])).rows;
    const returns = (await db.query(`select r.id, r.number, r.kind, to_char(r.date,'YYYY-MM-DD') date, r.status, r.lines, v.number credit_note from ecom_return r left join voucher v on v.id = r.credit_note_id where r.order_id = $1 order by r.date`, [o.id])).rows;
    const pay = (await db.query(`select s.ref, to_char(s.date,'YYYY-MM-DD') date, l.kind, l.amount::float amount, l.note from ecom_settlement_line l join ecom_settlement s on s.id = l.settlement_id where l.order_id = $1 order by s.date, l.kind`, [o.id])).rows;
    return { ...o, lines, returns, payments: pay }; }));

  /** Order report upload: CSV text from the channel (or the plain template: order_no, order_date, status, sku, qty, amount, ship_state...). */
  app.post('/api/ecom/orders/import', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const ch = await E.channel(c, req.body?.channel_id);
    const rows = parseCsv(String(req.body?.csv ?? '')); if (!rows.length) throw new Bad('Paste or choose the order report (CSV with a header row)');
    const { orders, skipped } = ordersFromCsv(rows); const r = await E.saveOrders(c, ch, orders, 'upload');
    await E.log(c, ch.id, 'orders', !r.errors.length, r.added, `Upload: ${r.added} new, ${r.updated} updated${skipped.length ? `, ${skipped.length} rows skipped` : ''}${r.unmapped.length ? `, ${r.unmapped.length} SKUs to map` : ''}`);
    return { ...r, skipped }; }));

  app.put('/api/ecom/orders/:id/status', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const st = String(req.body?.status ?? '');
    if (!['new', 'shipped', 'delivered', 'cancelled'].includes(st)) throw new Bad('Returns and RTO are recorded on Returns (ERT1)');
    const o = (await db.query(`select id, status, invoice_id, order_no from ecom_order where id = $1 and company_id = $2`, [req.params.id, c])).rows[0]; if (!o) throw new Bad('No such order', 404);
    if (st === 'cancelled' && o.invoice_id) throw new Bad(`Order ${o.order_no} is already invoiced: record a return instead`, 409);
    await db.query(`update ecom_order set status = $2 where id = $1`, [o.id, st]); await audit(db, req, 'ecom_order', o.id, 'update', { status: o.status }, { status: st }); return { ok: true }; }));

  app.post('/api/ecom/orders/:id/post', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const r = await E.postOrder(req, c, req.params.id);
    if ((r as any).skipped) throw new Bad(`Not posted: ${(r as any).skipped}`); return r; }));
  app.post('/api/ecom/orders/post', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    if (Array.isArray(b.ids) && b.ids.length) { const posted: string[] = [], failed: any[] = [];
      for (const id of b.ids.slice(0, 500)) { try { const r: any = await E.postOrder(req, c, id); if (r.invoice) posted.push(r.invoice); else failed.push({ order: id, error: r.skipped }); } catch (e: any) { failed.push({ order: id, error: e.message }); } }
      return { posted: posted.length, invoices: posted, failed }; }
    return E.postAll(req, c, b.channel_id || null, isDate(b.upto) ? b.upto : todayIst()); }));

  // ---------- ECM-04 stock ----------
  app.get('/api/ecom/stock', h(async (req) => { const c = companyOf(req); const ch = await E.channel(c, (req.query as any)?.channel_id); return { channel: { id: ch.id, name: ch.name, mode: ch.mode, buffer_pct: ch.buffer_pct, buffer_qty: ch.buffer_qty }, rows: await E.stockRows(c, ch) }; }));
  app.post('/api/ecom/stock/push', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const ch = await E.channel(c, req.body?.channel_id); return E.pushStock(c, ch, Array.isArray(req.body?.ids) ? req.body.ids : undefined); }));

  // ---------- ECM-05 returns ----------
  app.get('/api/ecom/returns', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    return (await db.query(`select r.id, r.number, r.kind, to_char(r.date,'YYYY-MM-DD') date, r.status, r.reason, r.lines, to_char(r.received_on,'YYYY-MM-DD') received_on, r.claim_amount::float claim_amount, r.claim_status, r.claim_ref,
        o.id order_id, o.order_no, o.total::float order_total, ch.name channel, v.number credit_note, o.invoice_id is not null invoiced
      from ecom_return r join ecom_order o on o.id = r.order_id join ecom_channel ch on ch.id = r.channel_id left join voucher v on v.id = r.credit_note_id
      where r.company_id = $1 and ($2::uuid is null or r.channel_id = $2) and ($3::text is null or r.status = $3 or ($3 = 'claims' and r.claim_status in ('raised','approved')))
      order by r.date desc, r.number desc limit 500`, [c, q.channel_id || null, q.status || null])).rows; }));
  app.post('/api/ecom/returns', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    const o = (await db.query(`select channel_id from ecom_order where id = $1 and company_id = $2`, [b.order_id, c])).rows[0]; if (!o) throw new Bad('Choose the order');
    const ch = await E.channel(c, o.channel_id); const r = await E.newReturn(c, ch, b.order_id, b); await audit(db, req, 'ecom_return', r.id, 'insert', null, b); return r; }));
  app.post('/api/ecom/returns/:id/cancel', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req);
    const r = (await db.query(`select id, status, order_id from ecom_return where id = $1 and company_id = $2`, [req.params.id, c])).rows[0]; if (!r) throw new Bad('No such return', 404);
    if (r.status !== 'expected') throw new Bad('Only a return not yet received can be cancelled', 409);
    await db.query(`update ecom_return set status = 'cancelled' where id = $1`, [r.id]);
    if (!(await db.query(`select 1 from ecom_return where order_id = $1 and status <> 'cancelled'`, [r.order_id])).rowCount) await db.query(`update ecom_order set status = 'delivered' where id = $1`, [r.order_id]);
    await audit(db, req, 'ecom_return', r.id, 'cancel', null, null); return { ok: true }; }));

  /** Units arrive back: condition per line. Good units go back into stock through the credit note; damaged, wrong or missing ones
   *  are written off and the loss is put up as a claim to the channel. RTO of an order never invoiced needs no entry at all. */
  app.post('/api/ecom/returns/:id/receive', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    const r = (await db.query(`select r.*, to_char(r.date,'YYYY-MM-DD') d from ecom_return r where r.id = $1 and r.company_id = $2`, [req.params.id, c])).rows[0]; if (!r) throw new Bad('No such return', 404);
    if (r.status !== 'expected') throw new Bad(`Return ${r.number} is already ${r.status}`, 409);
    const date = isDate(b.date) ? b.date : todayIst(); if (date < r.d) throw new Bad('Received before the return was raised?');
    const cond: Record<number, string> = {}; for (const x of Array.isArray(b.lines) ? b.lines : []) cond[Number(x.line_no)] = ['good', 'damaged', 'wrong', 'missing'].includes(x.condition) ? x.condition : 'good';
    const lines = r.lines.map((l: any) => ({ ...l, condition: cond[l.line_no] ?? 'good' }));
    let o = (await db.query(`select o.*, to_char(o.order_date,'YYYY-MM-DD') d from ecom_order o where o.id = $1`, [r.order_id])).rows[0];
    if (!o.invoice_id && r.kind === 'customer') { // A delivered order coming back must be a sale first: post it, then the credit note.
      await db.query(`update ecom_order set status = 'delivered' where id = $1`, [o.id]);
      try { await E.postOrder(req, c, o.id); } finally { await db.query(`update ecom_order set status = 'returned' where id = $1`, [o.id]); }
      o = (await db.query(`select o.*, to_char(o.order_date,'YYYY-MM-DD') d from ecom_order o where o.id = $1`, [r.order_id])).rows[0];
    }
    let credit: { id: string; number: string } | null = null; let writeOff: string | null = null; let claim = 0;
    const ol = (await db.query(`select ol.line_no, ol.qty::float qty, ol.amount::float amount, ol.taxable::float taxable, ol.inv_lines, li.item_id, li.combo from ecom_order_line ol left join ecom_listing li on li.id = ol.listing_id where ol.order_id = $1`, [o.id])).rows;
    if (o.invoice_id) {
      const want: { line_no: number; qty: number }[] = []; const lost: { item_id: string; qty: number }[] = [];
      for (const l of lines) { const s = ol.find((x: any) => x.line_no === l.line_no); if (!s?.inv_lines) continue;
        const inv = (await db.query(`select line_no, item_id from voucher_item where voucher_id = $1`, [o.invoice_id])).rows;
        for (const m of s.inv_lines) { want.push({ line_no: m.line_no, qty: r2(m.per * l.qty * 1000) / 1000 });
          if (l.condition !== 'good') { const it = inv.find((x: any) => x.line_no === m.line_no)?.item_id; if (it) lost.push({ item_id: it, qty: r2(m.per * l.qty * 1000) / 1000 }); } }
        if (l.condition !== 'good') claim += r2((s.taxable ?? s.amount) * l.qty / s.qty);
      }
      const merged = Object.values(want.reduce((a: any, w) => { a[w.line_no] = { line_no: w.line_no, qty: r2(((a[w.line_no]?.qty ?? 0) + w.qty) * 1000) / 1000 }; return a; }, {})) as { line_no: number; qty: number }[];
      credit = await B.creditNote(req, { invoice_id: o.invoice_id, date, reason: `${r.kind === 'rto' ? 'RTO' : 'Customer return'} ${r.number} of order ${o.order_no}${r.reason ? ': ' + r.reason : ''}`, lines: merged });
      if (lost.length) { const ch = await E.channel(c, r.channel_id);
        writeOff = (await B.writeOff(req, { date, narration: `Return ${r.number} (${o.order_no}): units damaged, wrong or missing; claim with ${ch.name}`, lines: lost.map(x => ({ ...x, ...(ch.godown_id ? { godown_id: ch.godown_id } : {}) })) })).id; }
    }
    await db.query(`update ecom_return set status = $2, received_on = $3, lines = $4, credit_note_id = $5, claim_amount = $6, claim_status = case when $6::numeric > 0 then 'raised' else claim_status end where id = $1`,
      [r.id, credit ? 'credited' : 'received', date, JSON.stringify(lines), credit?.id ?? null, r2(claim)]);
    await audit(db, req, 'ecom_return', r.id, 'update', { status: r.status }, { status: credit ? 'credited' : 'received', lines, credit_note: credit?.number });
    return { status: credit ? 'credited' : 'received', credit_note: credit?.number ?? null, written_off: !!writeOff, claim: r2(claim) }; }));

  app.put('/api/ecom/returns/:id/claim', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    const st = ['none', 'raised', 'approved', 'paid', 'rejected'].includes(b.claim_status) ? b.claim_status : null; if (!st) throw new Bad('Choose the claim status');
    const amt = Number(b.claim_amount ?? 0); if (!(amt >= 0)) throw new Bad('Claim amount cannot be below 0');
    const r = await db.query(`update ecom_return set claim_status = $3, claim_amount = $4, claim_ref = $5 where id = $1 and company_id = $2 returning id`, [req.params.id, c, st, r2(amt), str(b.claim_ref, 60) || null]);
    if (!r.rowCount) throw new Bad('No such return', 404); await audit(db, req, 'ecom_return', req.params.id, 'update', null, { claim_status: st, claim_amount: amt }); return { ok: true }; }));
}
