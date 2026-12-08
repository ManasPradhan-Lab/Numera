// RNT-06 Rent billing with GST. Rent runs day by day from the movements (each delivery and return changes the quantity on
// hire from that day), billed by calendar month, by week or once at the end of hire. Each bill is a sales invoice in the
// books for the "Hire of …" service item of each rental item (SAC 9973xx, GST at the rate of the goods): one line per
// booking line with the unit-days and rate in its description, plus extra meter hours, late fee, minimum-hire top-up and
// damage/shortage charges; transport goes as a charge (taxed with the hire). Bills never overlap: the next one starts the
// day after the last. A bill run makes every bill that is due up to a date.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, todayIst } from '../routes/common.ts';
import { rentBooks } from './books.ts';
import { rentSettings, ratesFor } from './items.ts';
import { addDays, dayValue, diffDays, hireDays, isDate, r2, running, windows, type Move } from './calc.ts';
import { closeIfDone } from './deposits.ts';

const isUuid = (v: any) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
const dmy = (d: string) => d.split('-').reverse().join('-');
const fmt = (n: number) => Number.isInteger(n) ? String(n) : String(r2(n));
export type BillLine = { kind: 'rent' | 'hours' | 'late' | 'minimum' | 'damage'; line_id: string; rent_item_id: string; item: string; text: string; amount: number };

/** What is still to bill on a booking up to `upto`: windows after the last bill, the rent and charges in each. */
export async function billPlan(db: pg.Pool | pg.PoolClient, c: string, id: string, upto: string) {
  const s = await rentSettings(db, c);
  const b = (await db.query(`select b.*, to_char(b.start_on,'YYYY-MM-DD') s, to_char(b.end_on,'YYYY-MM-DD') e, l.name customer from rent_booking b join ledger l on l.id = b.ledger_id where b.id::text = $1 and b.company_id = $2`, [id, c])).rows[0];
  if (!b) throw new Bad('No such booking', 404);
  const moves = (await db.query(`select ml.line_id, ml.unit_id, m.kind, to_char(m.date,'YYYY-MM-DD') date, ml.qty::float qty, m.swap, ml.hours::float hours, ml.charge::float charge, ml.condition, ml.note, m.charge::float transport, m.id move_id
    from rent_move_line ml join rent_move m on m.id = ml.move_id where m.booking_id = $1 order by m.date, m.created_at`, [b.id])).rows;
  const empty = { booking: b, windows: [] as any[], final: false };
  if (!moves.length) return empty;
  const first = moves.filter(m => m.kind === 'out').map(m => m.date).sort()[0]; const lastIn = moves.filter(m => m.kind === 'in').map(m => m.date).sort().pop();
  const allBack = ['returned', 'closed'].includes(b.status);
  const billedTo = (await db.query(`select to_char(max(to_on),'YYYY-MM-DD') d from rent_bill where booking_id = $1`, [b.id])).rows[0].d as string | null;
  // rent stops after the last return day (or the day before, when the return day is free)
  const stop = allBack ? (s.count_return_day ? lastIn! : addDays(lastIn!, -1)) : null;
  const end = stop && stop < upto ? stop : upto; const from = billedTo ? addDays(billedTo, 1) : first;
  if (end < from) return empty;
  let ws = windows(first, end, b.billing).filter(w => w.to >= from).map(w => ({ from: w.from < from ? from : w.from, to: w.to }));
  if (b.billing === 'end' && !allBack) ws = [];                                                   // billed once, when all is back
  if (!allBack && ws.length) { const last = ws[ws.length - 1]; const natural = windows(last.from, addDays(last.from, 40), b.billing)[0].to; if (last.to < natural) ws.pop(); } // no part period while running
  const lines = (await db.query(`select bl.id, bl.rent_item_id, i.name item, i.uqc, i.min_days, i.hours_per_day::float hours_per_day, bl.qty::float qty, bl.period, bl.rate::float rate from rent_booking_line bl join rent_item i on i.id = bl.rent_item_id where bl.booking_id = $1 order by bl.line_no`, [b.id])).rows;
  const hourRate = new Map<string, number | undefined>(); for (const l of lines) hourRate.set(l.id, (await ratesFor(db, l.rent_item_id, b.ledger_id)).hour);
  const out = [];
  for (const [wi, w] of ws.entries()) {
    const isLast = allBack && wi === ws.length - 1 && w.to === end; const bl: BillLine[] = [];
    for (const l of lines) {
      const mv: Move[] = moves.filter(m => m.line_id === l.id).map(m => ({ kind: m.kind, date: m.date, qty: m.qty, swap: m.swap }));
      const r = running(mv, w.from, w.to, l.period, l.rate, { basis: s.month_basis as any, sundayFree: s.sunday_free, countReturnDay: s.count_return_day });
      if (r.amount > 0) bl.push({ kind: 'rent', line_id: l.id, rent_item_id: l.rent_item_id, item: l.item, amount: r.amount,
        text: `Hire of ${l.item} ${dmy(w.from)} to ${dmy(w.to)}: ${r.segments.map(g => `${fmt(g.qty)} ${l.uqc} × ${g.days} day${g.days > 1 ? 's' : ''}`).join(', ')} @ ₹${fmt(l.rate)} a ${l.period}${s.sunday_free ? ' (Sundays free)' : ''}` });
      // returns in this window: extra meter hours, late fee, damage and shortage
      for (const m of moves.filter(x => x.line_id === l.id && x.kind === 'in' && x.date >= w.from && x.date <= addDays(w.to, s.count_return_day ? 0 : 1))) {
        if (m.hours != null && l.hours_per_day && hourRate.get(l.id)) { const outM = moves.filter(x => x.unit_id === m.unit_id && x.kind === 'out' && x.date <= m.date).pop();
          const days = outM ? hireDays(outM.date, m.date, s.count_return_day) : 1; const extra = r2(m.hours - l.hours_per_day * days);
          if (extra > 0) bl.push({ kind: 'hours', line_id: l.id, rent_item_id: l.rent_item_id, item: l.item, amount: r2(extra * hourRate.get(l.id)!), text: `Extra running of ${l.item}: ${m.hours} h used in ${days} days, ${l.hours_per_day} h a day included, ${fmt(extra)} h @ ₹${fmt(hourRate.get(l.id)!)}` }); }
        const late = Math.max(0, diffDays(b.e, m.date) + (s.count_return_day ? 0 : -1));
        if (late > 0 && s.late_fee_pct > 0) { const fee = r2(m.qty * late * dayValue(l.period, l.rate, b.e, s.month_basis as any) * s.late_fee_pct / 100);
          if (fee > 0) bl.push({ kind: 'late', line_id: l.id, rent_item_id: l.rent_item_id, item: l.item, amount: fee, text: `Late return of ${fmt(m.qty)} ${l.uqc} ${l.item}: ${late} days after ${dmy(b.e)}, fee ${s.late_fee_pct}% of the day rate` }); }
        if (m.charge > 0) bl.push({ kind: 'damage', line_id: l.id, rent_item_id: l.rent_item_id, item: l.item, amount: r2(m.charge), text: `${m.condition === 'missing' ? 'Shortage' : 'Damage'}: ${fmt(m.qty)} ${l.uqc} ${l.item}${m.note ? ` (${m.note})` : ''}` });
      }
      // minimum hire on the last bill: days from first out to last back below the item's minimum
      if (isLast && l.min_days > 1) { const outs = moves.filter(x => x.line_id === l.id && x.kind === 'out'); const ins = moves.filter(x => x.line_id === l.id && x.kind === 'in');
        if (outs.length && ins.length) { const days = hireDays(outs[0].date, ins[ins.length - 1].date, s.count_return_day); const peak = Math.max(...outs.map(o => o.qty));
          if (days < l.min_days) bl.push({ kind: 'minimum', line_id: l.id, rent_item_id: l.rent_item_id, item: l.item, amount: r2(peak * (l.min_days - days) * dayValue(l.period, l.rate, b.e, s.month_basis as any)), text: `Minimum hire of ${l.item} is ${l.min_days} days; hired ${days}` }); } }
    }
    // transport: quoted on the booking (first bill) and charged on challans/returns in the window
    const transport = r2((wi === 0 && !billedTo ? +b.transport : 0) + [...new Map(moves.filter(m => m.date >= w.from && m.date <= w.to && m.transport > 0).map(m => [m.move_id, m.transport])).values()].reduce((a, x) => a + x, 0));
    out.push({ from: w.from, to: w.to, lines: bl, transport, amount: r2(bl.reduce((a, x) => a + x.amount, 0) + transport), final: isLast });
  }
  return { booking: b, windows: out, final: out.some(w => w.final) };
}

export function registerRentBilling(app: FastifyInstance, db: pg.Pool) {
  const B = rentBooks(app, db);
  /** Posts one window as a sales invoice and records it. */
  const post = async (req: FastifyRequest, c: string, b: any, w: any, date: string) => {
    if (!w.lines.length && !w.transport) return null;
    const items = new Map<string, string>();
    for (const l of w.lines) if (!items.has(l.rent_item_id)) { const r = (await db.query(`select id, name, sac, gst_rate::float gst_rate, item_id from rent_item where id = $1`, [l.rent_item_id])).rows[0]; items.set(l.rent_item_id, await B.serviceItem(req, c, r)); }
    const lines = w.lines.map((l: BillLine) => ({ item_id: items.get(l.rent_item_id)!, qty: 1, rate: l.amount, description: l.text.slice(0, 200) }));
    const charges = w.transport > 0 ? [{ ledger_id: await B.incomeLedger(req, c, 'Transport Charges Collected'), amount: w.transport }] : [];
    if (!lines.length) throw new Bad(`${b.number}: only transport to bill for ${dmy(w.from)} to ${dmy(w.to)}; add it to the next rent bill`);
    const inv = await B.rentInvoice(req, { date, party_id: b.ledger_id, lines, charges, narration: `Rent ${b.number}${b.site ? ` (${b.site})` : ''} ${dmy(w.from)} to ${dmy(w.to)}` });
    await db.query(`insert into rent_bill (company_id, booking_id, from_on, to_on, amount, detail, voucher_id, is_final, number) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [c, b.id, w.from, w.to, w.amount, JSON.stringify({ lines: w.lines, transport: w.transport }), inv.id, w.final, inv.number]);
    await audit(db, req, 'rent_bill', b.id, 'insert', null, { booking: b.number, from: w.from, to: w.to, amount: w.amount, invoice: inv.number });
    return { booking: b.number, from: w.from, to: w.to, amount: w.amount, invoice: inv.number, invoice_id: inv.id };
  };
  const dates = (x: any) => { const upto = x.upto ?? todayIst(), date = x.date ?? todayIst(); if (!isDate(upto) || !isDate(date)) throw new Bad('Give the dates'); if (upto > todayIst()) throw new Bad('Rent can be billed up to today, not later'); return { upto, date }; };

  app.get('/api/rent/bookings/:id/bill-preview', h(async (req) => { const c = companyOf(req); const { upto } = dates(req.query || {}); const p = await billPlan(db, c, (req.params as any).id, upto);
    return { number: p.booking.number, billing: p.booking.billing, windows: p.windows, final: p.final }; }));
  app.post('/api/rent/bookings/:id/bill', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const { upto, date } = dates(req.body || {}); const p = await billPlan(db, c, (req.params as any).id, upto);
    if (!p.windows.length) throw new Bad(p.booking.billing === 'end' && p.booking.status === 'active' ? 'This hire is billed once, when everything is back' : 'Nothing to bill up to that date', 409);
    const made = []; for (const w of p.windows) { const r = await post(req, c, p.booking, w, date); if (r) made.push(r); }
    await closeIfDone(db, p.booking.id); return { bills: made }; }));
  app.post('/api/rent/bill-run', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const { upto, date } = dates(req.body || {});
    const ids = (await db.query(`select id from rent_booking where company_id = $1 and status in ('active','returned') order by number`, [c])).rows.map((r: any) => r.id);
    const made: any[] = [], failed: any[] = [];
    for (const id of ids) { const p = await billPlan(db, c, id, upto);
      for (const w of p.windows) { try { const r = await post(req, c, p.booking, w, date); if (r) made.push(r); } catch (e: any) { failed.push({ booking: p.booking.number, from: w.from, to: w.to, error: e.message }); break; } }
      await closeIfDone(db, id); }
    return { bills: made, failed, total: r2(made.reduce((a, x) => a + x.amount, 0)) }; }));
  app.get('/api/rent/bills', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select rb.id, rb.booking_id, b.number booking, l.name customer, b.site, to_char(rb.from_on,'YYYY-MM-DD') from_on, to_char(rb.to_on,'YYYY-MM-DD') to_on, rb.amount::float amount, rb.is_final,
        v.id voucher_id, v.number invoice, to_char(v.date,'YYYY-MM-DD') date, (select coalesce(sum(vl.dr),0) from voucher_line vl where vl.voucher_id = v.id and vl.ledger_id = b.ledger_id)::float total
      from rent_bill rb join rent_booking b on b.id = rb.booking_id join ledger l on l.id = b.ledger_id left join voucher v on v.id = rb.voucher_id where rb.company_id = $1 order by rb.created_at desc limit 500`, [c])).rows; }));
  // what is due to bill now (for the RBL1 list)
  app.get('/api/rent/to-bill', h(async (req) => { const c = companyOf(req); const upto = isDate((req.query as any)?.upto) ? (req.query as any).upto : todayIst();
    const ids = (await db.query(`select id from rent_booking where company_id = $1 and status in ('active','returned') order by number`, [c])).rows.map((r: any) => r.id); const out = [];
    for (const id of ids) { const p = await billPlan(db, c, id, upto); if (!p.windows.length) continue;
      out.push({ id, number: p.booking.number, customer: p.booking.customer, site: p.booking.site, billing: p.booking.billing, from: p.windows[0].from, to: p.windows[p.windows.length - 1].to, bills: p.windows.length, amount: r2(p.windows.reduce((a: number, w: any) => a + w.amount, 0)), final: p.final }); }
    return { upto, bookings: out, total: r2(out.reduce((a, x) => a + x.amount, 0)) }; }));
}
export { isUuid };
