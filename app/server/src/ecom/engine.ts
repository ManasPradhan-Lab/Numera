// The work shared by the screens, the sync button and the hourly auto-sync: saving orders from any source, posting an order as an
// invoice, a full channel sync in test mode, pushing stock. "as" is the signed-in request or a short-lived session of a company user.
import type { FastifyRequest } from 'fastify';
import type pg from 'pg';
import { Bad, str, todayIst } from '../routes/common.ts';
import type { Books } from './books.ts';
import { addDays, availableToSell, isDate, r2, splitInclusive, testOrders, testSettlement, type OrderIn } from './core.ts';

export type As = FastifyRequest | { cookie: string };

export function engine(db: pg.Pool, B: Books) {
  const E = {
    async channel(c: string, id: unknown) {
      const ch = id ? (await db.query(`select *, buffer_pct::float buffer_pct, buffer_qty::float buffer_qty, commission_pct::float commission_pct, fixed_fee::float fixed_fee from ecom_channel where id = $1 and company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0] : null;
      if (!ch) throw new Bad('Choose the channel'); return ch;
    },
    async log(c: string, ch: string | null, what: string, ok: boolean, count: number, message: string) {
      await db.query(`insert into ecom_sync_log (company_id, channel_id, what, ok, count, message) values ($1,$2,$3,$4,$5,$6)`, [c, ch, what, ok, count, message.slice(0, 500)]);
    },
    /** State code from "27", "MH", "Maharashtra" or "MAHARASHTRA". */
    async stateCode(v: unknown): Promise<string | null> {
      const s = str(v, 60); if (!s) return null;
      const r = (await db.query(`select code from state where code = $1 or upper(short) = upper($1) or lower(name) = lower($1) or lower(replace(name,' and ',' & ')) = lower($1) limit 1`, [s.padStart(/^\d$/.test(s) ? 2 : 0, '0')])).rows[0];
      return r?.code ?? null;
    },
    /** Saves orders from a test sync, an upload or the API. New orders are added; known ones get their new status. */
    async saveOrders(c: string, ch: any, orders: OrderIn[], source: string) {
      let added = 0, updated = 0; const unmapped = new Set<string>(); const errors: string[] = [];
      const ourState = await B.ourState(c);
      for (const o of orders) {
        try {
          if (!isDate(o.order_date)) throw new Bad('no order date');
          const have = (await db.query(`select id, status, invoice_id from ecom_order where company_id = $1 and channel_id = $2 and order_no = $3`, [c, ch.id, o.order_no])).rows[0];
          if (have) {
            const st = ['new', 'shipped', 'delivered', 'cancelled', 'returned', 'rto'].includes(o.status) ? o.status : have.status;
            // A return or RTO comes in through Returns (ERT1); the report only moves an order forward, never back.
            const rank: Record<string, number> = { new: 0, shipped: 1, delivered: 2, cancelled: 3, returned: 3, rto: 3 };
            if (st !== have.status && rank[st] >= rank[have.status] && !(have.invoice_id && st === 'cancelled')) { await db.query(`update ecom_order set status = $2 where id = $1`, [have.id, st]); updated++; }
            continue;
          }
          const pos = (await E.stateCode(o.ship_state)) ?? ourState;
          let total = 0, taxable = 0, tax = 0; const lines: any[] = [];
          for (const [i, l] of o.lines.entries()) {
            const sku = str(l.sku, 80); if (!sku) continue;
            let li = (await db.query(`select id, item_id, combo from ecom_listing where channel_id = $1 and sku = $2`, [ch.id, sku])).rows[0];
            if (!li) li = (await db.query(`insert into ecom_listing (company_id, channel_id, sku, title, price) values ($1,$2,$3,$3,$4) returning id, item_id, combo`, [c, ch.id, sku, l.qty > 0 ? r2(l.amount / l.qty) : null])).rows[0];
            const first = li.item_id ?? li.combo?.[0]?.item_id ?? null;
            const rate = first ? await B.gstRate(first, o.order_date) : null;
            if (!first) unmapped.add(sku);
            const sp = rate != null ? splitInclusive(l.amount, rate) : { taxable: null, tax: null };
            total += l.amount; taxable += sp.taxable ?? l.amount; tax += sp.tax ?? 0;
            lines.push([i + 1, sku, li.id, l.qty, r2(l.amount), rate, sp.taxable, sp.tax]);
          }
          if (!lines.length) throw new Bad('no lines');
          const id = (await db.query(`insert into ecom_order (company_id, channel_id, order_no, order_date, status, fulfilment, buyer, ship_state, ship_city, ship_pin, total, taxable, tax, source)
            values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`, [c, ch.id, str(o.order_no, 60), o.order_date, o.status, o.fulfilment === 'channel' ? 'channel' : 'seller', str(o.buyer, 80) || null, pos,
            str(o.ship_city, 60) || null, str(o.ship_pin, 10) || null, r2(total), r2(taxable), r2(tax), source])).rows[0].id;
          for (const l of lines) await db.query(`insert into ecom_order_line (company_id, order_id, line_no, sku, listing_id, qty, amount, gst_rate, taxable, tax) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [c, id, ...l]);
          added++;
        } catch (e: any) { errors.push(`${o.order_no}: ${e.message}`); }
      }
      return { added, updated, unmapped: [...unmapped], errors };
    },
    /** Posts one order as a GST sales invoice to the channel's receivable. Cancelled orders and undelivered (RTO) orders are not sales. */
    async postOrder(as: As, c: string, orderId: string) {
      const o = (await db.query(`select o.*, to_char(o.order_date,'YYYY-MM-DD') d from ecom_order o where o.id = $1 and o.company_id = $2`, [orderId, c])).rows[0];
      if (!o) throw new Bad('No such order', 404);
      if (o.invoice_id) return { skipped: 'already posted' };
      if (o.status === 'cancelled') return { skipped: 'cancelled' };
      if (o.status === 'rto') return { skipped: 'came back undelivered (RTO): no sale' };
      if (o.status === 'new') return { skipped: 'not shipped yet' };
      const ch = await E.channel(c, o.channel_id);
      const ls = (await db.query(`select ol.*, ol.qty::float qty, ol.amount::float amount, li.item_id, li.pack_qty::float pack_qty, li.combo from ecom_order_line ol left join ecom_listing li on li.id = ol.listing_id
        where ol.order_id = $1 order by ol.line_no`, [o.id])).rows;
      const lines: { item_id: string; qty: number; amount: number; gst: number }[] = []; const map: { id: string; inv: { line_no: number; per: number }[] }[] = [];
      for (const l of ls) {
        const parts: { item_id: string; qty: number }[] = l.item_id ? [{ item_id: l.item_id, qty: l.pack_qty }] : Array.isArray(l.combo) ? l.combo.map((x: any) => ({ item_id: x.item_id, qty: Number(x.qty) || 1 })) : [];
        if (!parts.length) throw new Bad(`SKU ${l.sku} is not mapped to an item (Listings, ESK1)`);
        // A combo's price is shared by the items' sale rates (equal shares when no rate is set).
        const rates = await Promise.all(parts.map(async p => Number((await db.query(`select coalesce(sale_rate,0)::float r from item where id = $1`, [p.item_id])).rows[0]?.r ?? 0) * p.qty));
        const sumR = rates.reduce((s, x) => s + x, 0); const inv: { line_no: number; per: number }[] = []; let left = l.amount;
        for (const [k, p] of parts.entries()) {
          const share = k === parts.length - 1 ? r2(left) : r2(l.amount * (sumR > 0 ? rates[k] / sumR : 1 / parts.length)); left -= share;
          const gst = await B.gstRate(p.item_id, o.d); if (gst == null) throw new Bad(`Set the GST rate of the item mapped to ${l.sku} (Items, IT01)`);
          lines.push({ item_id: p.item_id, qty: r2(p.qty * l.qty * 1000) / 1000, amount: share, gst }); inv.push({ line_no: lines.length, per: p.qty });
        }
        map.push({ id: l.id, inv });
      }
      const party = await B.receivable(c, ch);
      const v = await B.invoice(as, { party_id: party, date: o.d, pos: o.ship_state || await B.ourState(c), ref: o.order_no, narration: `${ch.name} order ${o.order_no}${o.buyer ? ' · ' + o.buyer : ''}`, godown_id: ch.godown_id || null, lines });
      await db.query(`update ecom_order set invoice_id = $2, posted_at = now() where id = $1`, [o.id, v.id]);
      for (const m of map) await db.query(`update ecom_order_line set inv_lines = $2 where id = $1`, [m.id, JSON.stringify(m.inv)]);
      return { invoice: v.number, invoice_id: v.id, total: v.total, approval: v.approval };
    },
    /** Posts every shipped, unposted order of a channel (or all channels) up to a date. */
    async postAll(as: As, c: string, channel: string | null, upto: string) {
      const ids = (await db.query(`select id from ecom_order where company_id = $1 and ($2::uuid is null or channel_id = $2) and invoice_id is null and status in ('shipped','delivered','returned') and order_date <= $3 order by order_date, order_no`, [c, channel, upto])).rows;
      const posted: string[] = [], failed: { order: string; error: string }[] = [];
      for (const { id } of ids) { try { const r: any = await E.postOrder(as, c, id); if (r.invoice) posted.push(r.invoice); } catch (e: any) {
        const no = (await db.query(`select order_no from ecom_order where id = $1`, [id])).rows[0]?.order_no; failed.push({ order: no, error: e.message }); } }
      return { posted: posted.length, invoices: posted, failed };
    },
    /** Stock a channel may sell, per listing. */
    async stockRows(c: string, ch: any) {
      const ls = (await db.query(`select li.id, li.sku, li.title, li.item_id, li.pack_qty::float pack_qty, li.combo, li.active, li.pushed_qty::float pushed_qty, li.pushed_at, i.name item
        from ecom_listing li left join item i on i.id = li.item_id where li.channel_id = $1 order by li.sku`, [ch.id])).rows;
      const items = [...new Set(ls.flatMap((l: any) => l.item_id ? [l.item_id] : (l.combo ?? []).map((x: any) => x.item_id)))] as string[];
      const onHand = await B.stock(c, items, ch.godown_id);
      // Units on orders received but not yet invoiced (any channel): stock that is promised but still on the shelf.
      const res = new Map((await db.query(`select coalesce(li.item_id, (x->>'item_id')::uuid) item_id, sum(ol.qty * coalesce(li.pack_qty * (li.item_id is not null)::int, (x->>'qty')::numeric))::float q
        from ecom_order o join ecom_order_line ol on ol.order_id = o.id join ecom_listing li on li.id = ol.listing_id left join lateral jsonb_array_elements(coalesce(li.combo,'[{}]'::jsonb)) x on li.item_id is null
        where o.company_id = $1 and o.invoice_id is null and o.status in ('new','shipped') group by 1`, [c])).rows.map((r: any) => [r.item_id, r.q]));
      return ls.map((l: any) => {
        const parts: { item_id: string; qty: number }[] = l.item_id ? [{ item_id: l.item_id, qty: l.pack_qty }] : (l.combo ?? []).map((x: any) => ({ item_id: x.item_id, qty: Number(x.qty) || 1 }));
        const avail = parts.length ? Math.min(...parts.map(p => availableToSell(onHand.get(p.item_id) ?? 0, res.get(p.item_id) ?? 0, ch.buffer_pct, ch.buffer_qty, p.qty))) : 0;
        return { ...l, on_hand: parts.length === 1 ? onHand.get(parts[0].item_id) ?? 0 : null, reserved: parts.length === 1 ? res.get(parts[0].item_id) ?? 0 : null, available: l.active ? avail : 0, mapped: parts.length > 0,
          changed: l.pushed_qty == null || Number(l.pushed_qty) !== (l.active ? avail : 0) };
      });
    },
    async pushStock(c: string, ch: any, ids?: string[]) {
      if (ch.mode === 'live') throw new Bad(`Live stock updates to ${ch.name} start once its API app is approved; use test mode or download the stock file for now`);
      const rows = (await E.stockRows(c, ch)).filter((r: any) => r.mapped && (!ids?.length || ids.includes(r.id)));
      for (const r of rows) await db.query(`update ecom_listing set pushed_qty = $2, pushed_at = now() where id = $1`, [r.id, r.available]);
      await E.log(c, ch.id, 'stock', true, rows.length, ch.mode === 'test' ? `Test mode: ${rows.length} SKU quantities sent to the test channel` : `${rows.length} SKU quantities in the stock file for upload`);
      return { pushed: rows.length, rows: rows.map((r: any) => ({ sku: r.sku, qty: r.available })) };
    },
    /** Test-mode sync: orders for each day since the last sync (at most 7 days), statuses moving forward, a return now and then,
     *  a payout for orders shipped 7+ days ago, stock pushed. Same channel and day always give the same orders. */
    async syncTest(as: As | null, c: string, ch: any, today = todayIst()) {
      const out = { orders: 0, updated: 0, settlements: 0, returns: 0, posted: 0, stock: 0, unmapped: [] as string[] };
      const lst = (await db.query(`select sku, price::float price from ecom_listing where channel_id = $1 and active and (item_id is not null or combo is not null) order by sku`, [ch.id])).rows;
      if (!lst.length) throw new Bad(`Map at least one ${ch.name} SKU to an item first (Listings, ESK1)`);
      const last = ch.last_sync_at ? new Date(ch.last_sync_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : addDays(today, -3);
      let n = Number((await db.query(`select count(*) n from ecom_order where channel_id = $1`, [ch.id])).rows[0].n) + 1;
      for (let d = addDays(last > addDays(today, -7) ? last : addDays(today, -7), 0); d <= today; d = addDays(d, 1)) {
        const os = testOrders(ch.kind, ch.id, d, lst, n); n += os.length;
        const r = await E.saveOrders(c, ch, os, 'test'); out.orders += r.added; out.unmapped.push(...r.unmapped);
      }
      // Orders move on: shipped after a day, delivered after four.
      out.updated += (await db.query(`update ecom_order set status = 'shipped' where channel_id = $1 and status = 'new' and order_date <= $2`, [ch.id, addDays(today, -1)])).rowCount ?? 0;
      out.updated += (await db.query(`update ecom_order set status = 'delivered' where channel_id = $1 and status = 'shipped' and order_date <= $2`, [ch.id, addDays(today, -4)])).rowCount ?? 0;
      // About one delivered order in twelve comes back (repeatable per order).
      const cand = (await db.query(`select o.id, o.order_no, to_char(o.order_date,'YYYY-MM-DD') d from ecom_order o where o.channel_id = $1 and o.status = 'delivered' and o.order_date <= $2
        and not exists (select 1 from ecom_return r where r.order_id = o.id)`, [ch.id, addDays(today, -5)])).rows;
      for (const o of cand) {
        if ((o.order_no.split('').reduce((s: number, x: string) => s + x.charCodeAt(0), 0) % 12) !== 0) continue;
        const ls = (await db.query(`select line_no, qty::float qty from ecom_order_line where order_id = $1`, [o.id])).rows;
        await E.newReturn(c, ch, o.id, { kind: 'customer', date: addDays(o.d, 6) > today ? today : addDays(o.d, 6), reason: 'Buyer: not as described (test)', lines: ls.map((l: any) => ({ line_no: l.line_no, qty: l.qty })) });
        out.returns++;
      }
      if (as && ch.auto_post) out.posted = (await E.postAll(as, c, ch.id, today)).posted;
      // Payout for orders shipped 7+ days ago that no settlement has yet.
      const due = (await db.query(`select o.order_no, to_char(o.order_date,'YYYY-MM-DD') order_date, o.total::float total, o.taxable::float taxable, o.status from ecom_order o
        where o.channel_id = $1 and o.status <> 'new' and o.order_date <= $2 and not exists (select 1 from ecom_settlement_line l join ecom_settlement s on s.id = l.settlement_id where s.channel_id = $1 and l.order_no = o.order_no and l.kind = 'sale')
        order by o.order_date limit 200`, [ch.id, addDays(today, -7)])).rows;
      const lines = testSettlement(ch.kind, due, ch, today);
      if (lines.length) {
        const ref = `TEST-${today.replace(/-/g, '')}-${ch.id.slice(0, 4).toUpperCase()}`;
        const exists = (await db.query(`select 1 from ecom_settlement where company_id = $1 and channel_id = $2 and ref = $3`, [c, ch.id, ref])).rowCount;
        if (!exists) { await E.saveSettlement(c, ch, { ref, date: today, period_from: due[0].order_date, period_to: due[due.length - 1].order_date, lines }, 'test', null); out.settlements++; }
      }
      out.stock = (await E.pushStock(c, ch)).pushed;
      await db.query(`update ecom_channel set last_sync_at = now() where id = $1`, [ch.id]);
      out.unmapped = [...new Set(out.unmapped)];
      await E.log(c, ch.id, 'orders', true, out.orders, `Test sync: ${out.orders} new orders, ${out.updated} status changes, ${out.returns} returns, ${out.settlements} payouts, ${out.stock} stock updates${out.posted ? `, ${out.posted} invoices` : ''}`);
      return out;
    },
    async newReturn(c: string, ch: any, orderId: string, b: { kind: string; date: string; reason?: string; lines: { line_no: number; qty: number }[] }) {
      const o = (await db.query(`select id, status, order_no from ecom_order where id = $1 and company_id = $2 and channel_id = $3`, [orderId, c, ch.id])).rows[0]; if (!o) throw new Bad('Choose the order');
      if (o.status === 'cancelled') throw new Bad(`Order ${o.order_no} was cancelled`);
      const ls = (await db.query(`select line_no, qty::float qty from ecom_order_line where order_id = $1`, [o.id])).rows;
      const done = (await db.query(`select coalesce(sum((x->>'qty')::numeric),0)::float q, (x->>'line_no')::int line_no from ecom_return r, jsonb_array_elements(r.lines) x where r.order_id = $1 and r.status <> 'cancelled' group by 2`, [o.id])).rows;
      const lines = (b.lines ?? []).filter(l => Number(l.qty) > 0).map(l => { const s = ls.find((x: any) => x.line_no === Number(l.line_no)); if (!s) throw new Bad(`Line ${l.line_no} is not on order ${o.order_no}`);
        const left = s.qty - (done.find((d: any) => d.line_no === s.line_no)?.q ?? 0); if (Number(l.qty) > left + 1e-6) throw new Bad(`Only ${left} of line ${s.line_no} can still come back`); return { line_no: s.line_no, qty: Number(l.qty) }; });
      if (!lines.length) throw new Bad('Give the quantity coming back');
      const kind = b.kind === 'rto' ? 'rto' : 'customer'; const date = isDate(b.date) ? b.date : todayIst();
      for (let k = 0; k < 5; k++) {
        const num = 'ER/' + String(Number((await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from ecom_return where company_id = $1`, [c])).rows[0].n) + 1).padStart(4, '0');
        try {
          const id = (await db.query(`insert into ecom_return (company_id, channel_id, order_id, number, kind, date, reason, lines) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`, [c, ch.id, o.id, num, kind, date, str(b.reason, 200) || null, JSON.stringify(lines)])).rows[0].id;
          await db.query(`update ecom_order set status = $2 where id = $1`, [o.id, kind === 'rto' ? 'rto' : 'returned']);
          return { id, number: num };
        } catch (e: any) { if (e.code !== '23505') throw e; }
      }
      throw new Bad('Could not number the return: try again', 409);
    },
    async saveSettlement(c: string, ch: any, s: { ref: string; date: string; period_from?: string; period_to?: string; payout?: number; lines: { order_no: string | null; kind: string; amount: number; gst: number; note: string }[] }, source: string, _u: string | null) {
      const payout = s.payout ?? r2(s.lines.reduce((a, l) => a + l.amount, 0));
      const id = (await db.query(`insert into ecom_settlement (company_id, channel_id, ref, date, period_from, period_to, payout, source) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
        [c, ch.id, str(s.ref, 60), s.date, s.period_from ?? null, s.period_to ?? null, payout, source])).rows[0].id;
      for (const l of s.lines) {
        const oid = l.order_no ? (await db.query(`select id from ecom_order where channel_id = $1 and order_no = $2`, [ch.id, l.order_no])).rows[0]?.id ?? null : null;
        await db.query(`insert into ecom_settlement_line (company_id, settlement_id, order_no, order_id, kind, amount, gst, note) values ($1,$2,$3,$4,$5,$6,$7,$8)`, [c, id, l.order_no, oid, l.kind, l.amount, l.gst || 0, l.note || null]);
      }
      return id as string;
    },
  };
  return E;
}
export type Engine = ReturnType<typeof engine>;
