// RNT-02 Quotes, bookings and availability. A quote holds nothing; a hold keeps stock for a few days; a confirmed booking
// keeps it for the hire dates (plus the days kept back after return). Confirming checks stock day by day, the customer's
// GSTIN/PAN on file and credit limit (overridable by owner or accountant with a reason). Running hires can be extended
// or shortened (re-checked); a booking with nothing out can be cancelled with a reason.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { rentBooks } from './books.ts';
import { rentSettings, ownedQty, ratesFor } from './items.ts';
import { addDays, diffDays, freeByDay, hireDays, isDate, r2, ymd } from './calc.ts';

const isUuid = (v: any) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
const LEN: Record<string, number> = { day: 1, week: 7, month: 30 };
export const OPEN_STATES = ['hold', 'confirmed', 'active'];

/** What one booking line keeps back, as [{from, to, qty}] on each item it uses (kits keep their parts too). */
type Hold = { item: string; from: string; to: string; qty: number; booking: string; number: string };
export async function holdsOf(db: pg.Pool | pg.PoolClient, c: string, today: string, buffer: number, exceptBooking?: string | null): Promise<Hold[]> {
  const rows = (await db.query(`select b.id booking, b.number, b.status, to_char(b.start_on,'YYYY-MM-DD') s, to_char(b.end_on,'YYYY-MM-DD') e, to_char(b.hold_until,'YYYY-MM-DD') hu,
      bl.rent_item_id item, bl.qty::float qty, i.kit_of,
      coalesce((select sum(ml.qty) from rent_move_line ml join rent_move m on m.id = ml.move_id where ml.line_id = bl.id and m.kind = 'in'), 0)::float back,
      coalesce((select sum(ml.qty) from rent_move_line ml join rent_move m on m.id = ml.move_id where ml.line_id = bl.id and m.kind = 'out'), 0)::float gone
    from rent_booking_line bl join rent_booking b on b.id = bl.booking_id join rent_item i on i.id = bl.rent_item_id
    where b.company_id = $1 and b.status = any($2) and ($3::uuid is null or b.id <> $3)`, [c, OPEN_STATES, exceptBooking ?? null])).rows;
  const out: Hold[] = [];
  for (const r of rows) {
    if (r.status === 'hold' && r.hu && r.hu < today) continue;                                 // lapsed hold keeps nothing
    const qty = Math.max(r.qty, r.gone) - r.back; if (qty <= 0) continue;                      // returned stock is free again
    const to = addDays(r.status === 'active' && r.e < today ? today : r.e, buffer);             // overdue: kept till it comes back
    out.push({ item: r.item, from: r.s, to, qty, booking: r.booking, number: r.number });
    for (const k of (r.kit_of || []) as any[]) out.push({ item: k.rent_item_id, from: r.s, to, qty: qty * (Number(k.qty) || 1), booking: r.booking, number: r.number });
  }
  return out;
}

/** Free quantity of each item a set of lines needs, day by day over [from, to]. Shortages listed. */
export async function checkStock(db: pg.Pool | pg.PoolClient, c: string, lines: { rent_item_id: string; qty: number }[], from: string, to: string, exceptBooking?: string | null) {
  const s = await rentSettings(db, c); const today = todayIst(); const holds = await holdsOf(db, c, today, s.buffer_days, exceptBooking);
  const need = new Map<string, number>();
  for (const l of lines) { need.set(l.rent_item_id, (need.get(l.rent_item_id) || 0) + l.qty);
    const k = (await db.query(`select kit_of from rent_item where id = $1`, [l.rent_item_id])).rows[0]?.kit_of || [];
    for (const p of k) need.set(p.rent_item_id, (need.get(p.rent_item_id) || 0) + l.qty * (Number(p.qty) || 1)); }
  const short: { item: string; name: string; need: number; free: number; date: string; by: string[] }[] = [];
  for (const [item, q] of need) {
    const it = (await db.query(`select id, name, track, qty_owned::float qty_owned from rent_item where id = $1`, [item])).rows[0];
    const owned = await ownedQty(db, it, to); const mine = holds.filter(x => x.item === item);
    const worst = freeByDay(owned, mine, from, addDays(to, s.buffer_days)).reduce((a, d) => d.free < a.free ? d : a, { date: from, free: Infinity, held: 0 });
    if (worst.free < q) short.push({ item, name: it.name, need: q, free: Math.max(0, worst.free), date: worst.date, by: [...new Set(mine.filter(x => x.from <= worst.date && worst.date <= x.to).map(x => x.number))] });
  }
  return short;
}

export function registerRentBookings(app: FastifyInstance, db: pg.Pool) {
  const B = rentBooks(app, db);
  const nextNo = async (c: string) => 'RNT/' + String(+(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from rent_booking where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0');
  const get = async (c: string, id: string) => { const b = isUuid(id) && (await db.query(`select * from rent_booking where id = $1 and company_id = $2`, [id, c])).rows[0]; if (!b) throw new Bad('No such booking', 404); return b; };

  /** Full view of a booking: lines with what went out and came back, checks, money. */
  const view = async (c: string, id: string) => {
    const b = (await db.query(`select b.id, b.number, b.status, b.ledger_id, l.name customer, l.gstin, b.site, b.site_address, b.site_state, b.contact, to_char(b.start_on,'YYYY-MM-DD') start_on, to_char(b.end_on,'YYYY-MM-DD') end_on,
        to_char(b.hold_until,'YYYY-MM-DD') hold_until, b.billing, b.deposit_due::float deposit_due, b.transport::float transport, b.notes, b.reason, to_char(b.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') created_on
      from rent_booking b join ledger l on l.id = b.ledger_id where b.id::text = $1 and b.company_id = $2`, [id, c])).rows[0]; if (!b) throw new Bad('No such booking', 404);
    b.lines = (await db.query(`select bl.id, bl.line_no, bl.rent_item_id, i.name item, i.code, i.track, i.uqc, bl.qty::float qty, bl.period, bl.rate::float rate, i.deposit_each::float deposit_each,
        coalesce((select sum(ml.qty) from rent_move_line ml join rent_move m on m.id = ml.move_id where ml.line_id = bl.id and m.kind = 'out'), 0)::float delivered,
        coalesce((select sum(ml.qty) from rent_move_line ml join rent_move m on m.id = ml.move_id where ml.line_id = bl.id and m.kind = 'in'), 0)::float returned
      from rent_booking_line bl join rent_item i on i.id = bl.rent_item_id where bl.booking_id = $1 order by bl.line_no`, [b.id])).rows;
    const days = hireDays(b.start_on, b.end_on); b.days = days;
    for (const l of b.lines) { l.on_hire = r2(l.delivered - l.returned); l.estimate = r2(l.qty * l.rate * days / LEN[l.period]); }
    b.estimate = r2(b.lines.reduce((a: number, l: any) => a + l.estimate, 0) + b.transport);
    const today = todayIst(); b.lapsed = b.status === 'hold' && !!b.hold_until && b.hold_until < today; b.overdue = b.status === 'active' && b.end_on < today ? diffDays(b.end_on, today) : 0;
    return b;
  };
  /** Customer checks before confirming: GSTIN or PAN on file (KYC), credit limit vs balance + this hire. */
  const checks = async (c: string, b: any) => {
    const cu = await B.customer(c, b.ledger_id); const out: { key: string; ok: boolean; text: string }[] = [];
    out.push({ key: 'kyc', ok: !!(cu?.gstin || cu?.pan), text: cu?.gstin ? `GSTIN ${cu.gstin} on file` : cu?.pan ? `PAN ${cu.pan} on file` : 'No GSTIN or PAN on file for the customer (KYC)' });
    if (cu?.credit_limit != null && cu.credit_limit > 0) { const after = r2(cu.balance + (b.estimate || 0)); out.push({ key: 'credit', ok: after <= cu.credit_limit + 0.004, text: `Balance ₹${r2(cu.balance)} + this hire ₹${b.estimate} = ₹${after} against credit limit ₹${cu.credit_limit}` }); }
    else out.push({ key: 'credit', ok: true, text: 'No credit limit set' });
    return out;
  };

  const input = async (c: string, b: any) => {
    const cu = await B.customer(c, String(b.ledger_id || '')); if (!cu) throw new Bad('Choose the customer');
    if (!isDate(b.start_on) || !isDate(b.end_on)) throw new Bad('Give the hire dates (from and to)'); if (b.end_on < b.start_on) throw new Bad('The hire ends before it starts');
    if (diffDays(b.start_on, b.end_on) > 1100) throw new Bad('A hire can be at most 3 years: renew it after that');
    if (b.site_state && !(await db.query('select 1 from state where code = $1', [String(b.site_state)])).rowCount) throw new Bad('Choose the state of the site');
    const raw = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l && l.rent_item_id); if (!raw.length) throw new Bad('Add at least one item to hire');
    const lines: any[] = [];
    for (const [i, l] of raw.entries()) {
      const it = isUuid(l.rent_item_id) && (await db.query(`select id, name, min_days, deposit_each::float deposit_each, is_active from rent_item where id = $1 and company_id = $2`, [l.rent_item_id, c])).rows[0];
      if (!it || !it.is_active) throw new Bad(`Line ${i + 1}: choose a rental item`);
      const qty = Number(l.qty); if (!(qty > 0)) throw new Bad(`Line ${i + 1}: give the quantity of ${it.name}`);
      const period = ['day', 'week', 'month'].includes(l.period) ? l.period : 'day';
      let rate = l.rate === '' || l.rate == null ? null : Number(l.rate);
      if (rate == null) { rate = (await ratesFor(db, it.id, cu.id))[period as 'day'] ?? null; if (rate == null) throw new Bad(`Line ${i + 1}: ${it.name} has no ${period} rate; give the rate`); }
      if (!(rate >= 0)) throw new Bad(`Line ${i + 1}: the rate must be 0 or more`);
      if (hireDays(b.start_on, b.end_on) < it.min_days) throw new Bad(`${it.name} is hired for at least ${it.min_days} days`);
      lines.push({ rent_item_id: it.id, qty, period, rate: r2(rate), deposit: it.deposit_each * qty });
    }
    const billing = ['monthly', 'weekly', 'end'].includes(b.billing) ? b.billing : 'monthly';
    const dep = b.deposit_due === '' || b.deposit_due == null ? r2(lines.reduce((a, l) => a + l.deposit, 0)) : Number(b.deposit_due); if (!(dep >= 0)) throw new Bad('Deposit must be 0 or more');
    const tr = Number(b.transport || 0); if (!(tr >= 0)) throw new Bad('Transport charge must be 0 or more');
    return { head: { ledger_id: cu.id, site: str(b.site, 120) || null, site_address: str(b.site_address, 400) || null, site_state: b.site_state || cu.state_code || null, contact: str(b.contact, 120) || null,
      start_on: b.start_on, end_on: b.end_on, billing, deposit_due: r2(dep), transport: r2(tr), notes: str(b.notes, 1000) || null }, lines };
  };
  const writeLines = async (cl: pg.PoolClient, id: string, lines: any[]) => { await cl.query('delete from rent_booking_line where booking_id = $1', [id]);
    for (const [i, l] of lines.entries()) await cl.query(`insert into rent_booking_line (booking_id, line_no, rent_item_id, qty, period, rate) values ($1,$2,$3,$4,$5,$6)`, [id, i + 1, l.rent_item_id, l.qty, l.period, l.rate]); };
  const tx = async <T>(fn: (cl: pg.PoolClient) => Promise<T>) => { const cl = await db.connect(); try { await cl.query('begin'); const r = await fn(cl); await cl.query('commit'); return r; } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); } };

  // ---------- availability ----------
  app.get('/api/rent/availability', h(async (req) => { const c = companyOf(req); const q: any = req.query; const from = isDate(q.from) ? q.from : todayIst(); const to = isDate(q.to) ? q.to : addDays(from, 27);
    if (to < from || diffDays(from, to) > 92) throw new Bad('Show at most 3 months at a time');
    const s = await rentSettings(db, c); const holds = await holdsOf(db, c, todayIst(), s.buffer_days);
    const items = (await db.query(`select id, code, name, category, track, uqc, qty_owned::float qty_owned from rent_item where company_id = $1 and is_active and ($2::text is null or category = $2) order by name`, [c, q.category || null])).rows;
    const out = [];
    for (const it of items) { const owned = await ownedQty(db, it, from); const mine = holds.filter(x => x.item === it.id);
      out.push({ id: it.id, code: it.code, name: it.name, category: it.category, track: it.track, uqc: it.uqc, owned, days: freeByDay(owned, mine, from, to).map(d => ({ d: d.date, free: d.free, held: d.held })),
        bookings: [...new Map(mine.filter(x => x.from <= to && x.to >= from).map(x => [x.booking, { id: x.booking, number: x.number, from: x.from, to: x.to }])).values()] }); }
    return { from, to, buffer_days: s.buffer_days, items: out }; }));
  app.post('/api/rent/check', h(async (req) => { const c = companyOf(req); const b: any = req.body || {};
    if (!isDate(b.start_on) || !isDate(b.end_on)) throw new Bad('Give the hire dates');
    const lines = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l && isUuid(l.rent_item_id) && Number(l.qty) > 0).map((l: any) => ({ rent_item_id: l.rent_item_id, qty: Number(l.qty) }));
    return { short: await checkStock(db, c, lines, b.start_on, b.end_on, b.id || null) }; }));

  // ---------- bookings ----------
  app.get('/api/rent/bookings', h(async (req) => { const c = companyOf(req); const today = todayIst();
    const rows = (await db.query(`select b.id, b.number, b.status, l.name customer, b.site, to_char(b.start_on,'YYYY-MM-DD') start_on, to_char(b.end_on,'YYYY-MM-DD') end_on, to_char(b.hold_until,'YYYY-MM-DD') hold_until, b.billing,
        b.deposit_due::float deposit_due, (select string_agg(i.name || ' × ' || trim(to_char(bl.qty, 'FM999999990.###')), ', ' order by bl.line_no) from rent_booking_line bl join rent_item i on i.id = bl.rent_item_id where bl.booking_id = b.id) items,
        (select coalesce(sum(bl.qty * bl.rate * ((b.end_on - b.start_on) + 1) / case bl.period when 'week' then 7 when 'month' then 30 else 1 end), 0) from rent_booking_line bl where bl.booking_id = b.id)::float + b.transport::float estimate
      from rent_booking b join ledger l on l.id = b.ledger_id where b.company_id = $1 order by b.created_at desc limit 500`, [c])).rows;
    for (const r of rows) { r.estimate = r2(r.estimate); r.lapsed = r.status === 'hold' && r.hold_until && r.hold_until < today; r.overdue = r.status === 'active' && r.end_on < today ? diffDays(r.end_on, today) : 0; }
    return { bookings: rows, summary: { quotes: rows.filter(r => r.status === 'quote').length, holds: rows.filter(r => r.status === 'hold' && !r.lapsed).length, confirmed: rows.filter(r => r.status === 'confirmed').length,
      active: rows.filter(r => r.status === 'active').length, overdue: rows.filter(r => r.overdue).length, starting_7: rows.filter(r => r.status === 'confirmed' && r.start_on <= addDays(today, 7)).length } }; }));
  app.get('/api/rent/bookings/:id', h(async (req) => { const c = companyOf(req); const b = await view(c, (req.params as any).id);
    b.checks = await checks(c, b); b.short = ['quote', 'hold', 'confirmed'].includes(b.status) ? await checkStock(db, c, b.lines.map((l: any) => ({ rent_item_id: l.rent_item_id, qty: l.qty })), b.start_on, b.end_on, b.id) : [];
    return b; }));
  app.post('/api/rent/bookings', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const v = await input(c, req.body || {});
    const r = await tx(async cl => { const b = (await cl.query(`insert into rent_booking (company_id, number, status, ledger_id, site, site_address, site_state, contact, start_on, end_on, billing, deposit_due, transport, notes, created_by)
        values ($1,$2,'quote',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id, number`, [c, await nextNo(c), v.head.ledger_id, v.head.site, v.head.site_address, v.head.site_state, v.head.contact, v.head.start_on, v.head.end_on, v.head.billing, v.head.deposit_due, v.head.transport, v.head.notes, req.user?.id ?? null])).rows[0];
      await writeLines(cl, b.id, v.lines); return b; });
    await audit(db, req, 'rent_booking', r.id, 'insert', null, { ...v.head, lines: v.lines }); return view(c, r.id); }));
  app.put('/api/rent/bookings/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const old = await get(c, (req.params as any).id);
    if (!['quote', 'hold', 'confirmed'].includes(old.status)) throw new Bad(old.status === 'active' ? 'Goods are out on this booking: change only its end date (Extend)' : `This booking is ${old.status}`, 409);
    const v = await input(c, req.body || {});
    if (old.status !== 'quote') { const short = await checkStock(db, c, v.lines, v.head.start_on, v.head.end_on, old.id); if (short.length) throw new Bad(`Not enough free: ${short.map(s => `${s.name} (need ${s.need}, free ${s.free} on ${s.date})`).join('; ')}`, 409); }
    await tx(async cl => { await cl.query(`update rent_booking set ledger_id = $2, site = $3, site_address = $4, site_state = $5, contact = $6, start_on = $7, end_on = $8, billing = $9, deposit_due = $10, transport = $11, notes = $12 where id = $1`,
      [old.id, v.head.ledger_id, v.head.site, v.head.site_address, v.head.site_state, v.head.contact, v.head.start_on, v.head.end_on, v.head.billing, v.head.deposit_due, v.head.transport, v.head.notes]); await writeLines(cl, old.id, v.lines); });
    await audit(db, req, 'rent_booking', old.id, 'update', old, { ...v.head, lines: v.lines }); return view(c, old.id); }));
  app.post('/api/rent/bookings/:id/hold', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b = await view(c, (req.params as any).id);
    if (!['quote', 'hold'].includes(b.status)) throw new Bad(`This booking is ${b.status}`, 409);
    const short = await checkStock(db, c, b.lines, b.start_on, b.end_on, b.id); if (short.length) throw new Bad(`Not enough free to hold: ${short.map(s => `${s.name} (need ${s.need}, free ${s.free} on ${s.date})`).join('; ')}`, 409);
    const s = await rentSettings(db, c); const until = addDays(todayIst(), s.hold_days);
    await db.query(`update rent_booking set status = 'hold', hold_until = $2 where id = $1`, [b.id, until]); await audit(db, req, 'rent_booking', b.id, 'update', { status: b.status }, { status: 'hold', hold_until: until });
    return view(c, b.id); }));
  app.post('/api/rent/bookings/:id/confirm', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b = await view(c, (req.params as any).id); const o: any = req.body || {};
    if (!['quote', 'hold'].includes(b.status)) throw new Bad(`This booking is ${b.status}`, 409);
    const short = await checkStock(db, c, b.lines, b.start_on, b.end_on, b.id); if (short.length) throw new Bad(`Not enough free: ${short.map(s => `${s.name} (need ${s.need}, free ${s.free} on ${s.date}${s.by.length ? `, held by ${s.by.join(', ')}` : ''})`).join('; ')}`, 409);
    const bad = (await checks(c, b)).filter(x => !x.ok);
    if (bad.length) { if (!o.override) throw new Bad(bad.map(x => x.text).join('. '), 409);
      if (!['owner', 'accountant'].includes(req.user?.role || '')) throw new Bad('Only an owner or accountant can confirm past these checks', 403);
      if (!str(o.reason, 300)) throw new Bad('Give the reason for confirming past the checks'); }
    await db.query(`update rent_booking set status = 'confirmed', hold_until = null, confirmed_at = now() where id = $1`, [b.id]);
    await audit(db, req, 'rent_booking', b.id, 'update', { status: b.status }, { status: 'confirmed', ...(bad.length ? { override: bad.map(x => x.key), reason: str(o.reason, 300) } : {}) }); return view(c, b.id); }));
  app.post('/api/rent/bookings/:id/extend', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b = await view(c, (req.params as any).id); const to = (req.body as any)?.end_on;
    if (!['hold', 'confirmed', 'active'].includes(b.status)) throw new Bad(`This booking is ${b.status}`, 409); if (!isDate(to) || to < b.start_on) throw new Bad('Give the new end date (on or after the start)');
    const last = ymd((await db.query(`select max(date) d from rent_move where booking_id = $1`, [b.id])).rows[0].d); if (last && to < last) throw new Bad(`Goods moved on ${last}: the hire cannot end before that`);
    if (to > b.end_on) { const short = await checkStock(db, c, b.lines.map((l: any) => ({ rent_item_id: l.rent_item_id, qty: Math.max(l.qty, l.delivered) - l.returned })).filter((l: any) => l.qty > 0), addDays(b.end_on, 1), to, b.id);
      if (short.length) throw new Bad(`Cannot extend: ${short.map(s => `${s.name} is booked by ${s.by.join(', ') || 'others'} from ${s.date}`).join('; ')}`, 409); }
    await db.query(`update rent_booking set end_on = $2 where id = $1`, [b.id, to]); await audit(db, req, 'rent_booking', b.id, 'update', { end_on: b.end_on }, { end_on: to }); return view(c, b.id); }));
  app.post('/api/rent/bookings/:id/cancel', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b = await view(c, (req.params as any).id); const why = str((req.body as any)?.reason, 300);
    if (!['quote', 'hold', 'confirmed'].includes(b.status)) throw new Bad(`This booking is ${b.status}: it cannot be cancelled`, 409);
    if (b.lines.some((l: any) => l.delivered > 0)) throw new Bad('Goods have gone out on this booking', 409); if (!why) throw new Bad('Give the reason for cancelling');
    await db.query(`update rent_booking set status = 'cancelled', reason = $2 where id = $1`, [b.id, why]); await audit(db, req, 'rent_booking', b.id, 'update', { status: b.status }, { status: 'cancelled', reason: why }); return { ok: true }; }));
}
