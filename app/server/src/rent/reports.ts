// RNT-07 Rental dashboard and reports. Read-only: works out from the challans and return notes (rent_move) what is on
// hire, where it is, how much of the fleet earned its keep and what each unit returned on its cost.
//   GET /api/rent/dashboard            today's position, things to act on, rent billed by month
//   GET /api/rent/on-rent?date=        material at each customer's site on a date (on-rent register)
//   GET /api/rent/utilisation?from=&to= utilisation, revenue and ROI per item and per unit, idle units
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, todayIst } from '../routes/common.ts';
import { rentSettings } from './items.ts';
import { billPlan } from './billing.ts';
import { addDays, diffDays, isDate, qtyOn, r2, type Move } from './calc.ts';

const monthStart = (d: string) => d.slice(0, 8) + '01';

/** Unit-days (or quantity-days) on hire between two dates, both counted; the return day counts when the setting says so. */
export function daysOn(moves: Move[], from: string, to: string, countReturnDay = true) {
  if (!moves.length || to < from) return 0; let n = 0;
  const first = moves.reduce((a, m) => m.date < a ? m.date : a, moves[0].date);
  for (let d = from < first ? first : from; d <= to; d = addDays(d, 1)) n += qtyOn(moves, d, countReturnDay);
  return n;
}

type MoveRow = { booking_id: string; line_id: string; rent_item_id: string; unit_id: string | null; kind: 'out' | 'in'; date: string; qty: number; swap: boolean };
async function movesOf(db: pg.Pool, c: string, upto: string) {
  return (await db.query(`select m.booking_id, ml.line_id, bl.rent_item_id, ml.unit_id, m.kind, to_char(m.date,'YYYY-MM-DD') date, ml.qty::float qty, m.swap
    from rent_move m join rent_move_line ml on ml.move_id = m.id join rent_booking_line bl on bl.id = ml.line_id
    where m.company_id = $1 and m.date <= $2 order by m.date, m.created_at`, [c, upto])).rows as MoveRow[];
}
const asMoves = (rows: MoveRow[]): Move[] => rows.map(m => ({ kind: m.kind, date: m.date, qty: m.qty, swap: m.swap }));

/** Rent billed per item between two dates: each bill's rent lines spread evenly over the days of its window. */
async function revenueByItem(db: pg.Pool, c: string, from: string, to: string) {
  const bills = (await db.query(`select to_char(from_on,'YYYY-MM-DD') f, to_char(to_on,'YYYY-MM-DD') t, detail from rent_bill where company_id = $1 and to_on >= $2 and from_on <= $3`, [c, from, to])).rows;
  const rev = new Map<string, number>();
  for (const b of bills) { const days = diffDays(b.f, b.t) + 1; const lo = b.f > from ? b.f : from, hi = b.t < to ? b.t : to; const share = (diffDays(lo, hi) + 1) / days;
    for (const l of b.detail?.lines ?? []) rev.set(l.rent_item_id, (rev.get(l.rent_item_id) ?? 0) + l.amount * share); }
  return rev;
}

export function registerRentReports(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/rent/dashboard', h(async (req) => { const c = companyOf(req); const T = todayIst(); const wk = addDays(T, 7);
    const units = (await db.query(`select status, count(*)::int n from rent_unit where company_id = $1 group by status`, [c])).rows.reduce((a: any, r: any) => ({ ...a, [r.status]: r.n }), { available: 0, on_rent: 0, repair: 0, retired: 0 });
    const fleet = units.available + units.on_rent + units.repair;
    const bk = (await db.query(`select b.id, b.number, b.status, l.name customer, b.site, to_char(b.start_on,'YYYY-MM-DD') start_on, to_char(b.end_on,'YYYY-MM-DD') end_on
      from rent_booking b join ledger l on l.id = b.ledger_id where b.company_id = $1 and b.status in ('hold','confirmed','active') order by b.start_on`, [c])).rows;
    const overdue = bk.filter(b => b.status === 'active' && b.end_on < T).map(b => ({ ...b, late: diffDays(b.end_on, T) }));
    const dueBack = bk.filter(b => b.status === 'active' && b.end_on >= T && b.end_on <= wk);
    const toSend = bk.filter(b => ['hold', 'confirmed'].includes(b.status) && b.start_on <= wk);
    const hiredIn = (await db.query(`select u.id, u.unit_no, i.name item, s.name supplier, to_char(u.hired_until,'YYYY-MM-DD') hired_until, u.status, u.hire_cost::float hire_cost
      from rent_unit u join rent_item i on i.id = u.rent_item_id left join ledger s on s.id = u.hired_from
      where u.company_id = $1 and u.hired_from is not null and u.status <> 'retired' and u.hired_until is not null and u.hired_until <= $2 order by u.hired_until`, [c, wk])).rows;
    const repair = (await db.query(`select u.id, u.unit_no, i.name item, u.notes from rent_unit u join rent_item i on i.id = u.rent_item_id where u.company_id = $1 and u.status = 'repair' order by u.unit_no`, [c])).rows;
    // bulk stock on hire today
    const mv = await movesOf(db, c, T);
    const bulk = (await db.query(`select id, name, uqc, qty_owned::float owned from rent_item where company_id = $1 and track = 'bulk' and is_active order by name`, [c])).rows
      .map((i: any) => { const on = qtyOn(asMoves(mv.filter(m => m.rent_item_id === i.id)), T, false); return { ...i, on, pct: i.owned ? r2(on * 100 / i.owned) : 0 }; });
    // unit utilisation over the last 30 days
    const u30 = await utilisation(db, c, addDays(T, -29), T, 30);
    // rent billed by invoice month, last 6 months
    const m6 = monthStart(addDays(monthStart(T), -150));
    const byMonth = (await db.query(`select to_char(v.date,'YYYY-MM') m, sum(b.amount)::float amount, count(*)::int bills from rent_bill b join voucher v on v.id = b.voucher_id
      where b.company_id = $1 and v.date >= $2 and v.date <= $3 group by 1 order by 1`, [c, m6, T])).rows;
    const months: { month: string; amount: number; bills: number }[] = []; for (let m = m6; m <= T; m = addDays(m, 32).slice(0, 8) + '01') { const r = byMonth.find((x: any) => x.m === m.slice(0, 7)); months.push({ month: m.slice(0, 7), amount: r?.amount ?? 0, bills: r?.bills ?? 0 }); }
    // rent waiting to be billed up to today
    let unbilled = 0, toBill = 0; for (const b of (await db.query(`select id from rent_booking where company_id = $1 and status in ('active','returned')`, [c])).rows) {
      const p = await billPlan(db, c, b.id, T); const a = p.windows.reduce((x: number, w: any) => x + w.amount, 0); if (a > 0) { unbilled += a; toBill++; } }
    const dep = (await db.query(`select coalesce(sum(case kind when 'received' then amount else -amount end), 0)::float held from rent_deposit where company_id = $1`, [c])).rows[0].held;
    const recv = (await db.query(`select coalesce(sum(b.amount), 0)::float billed from rent_bill b join voucher v on v.id = b.voucher_id where b.company_id = $1 and v.date >= $2 and v.date <= $3`, [c, monthStart(T), T])).rows[0].billed;
    return { date: T, units: { ...units, fleet, pct_now: fleet ? r2(units.on_rent * 100 / fleet) : 0, pct_30: u30.summary.pct, idle: u30.summary.idle }, bulk,
      bookings: { active: bk.filter(b => b.status === 'active').length, upcoming: bk.filter(b => b.status !== 'active').length },
      overdue, due_back: dueBack, to_send: toSend, hired_in: hiredIn.map((u: any) => ({ ...u, late: u.hired_until < T })), repair,
      money: { billed_month: r2(recv), unbilled: r2(unbilled), to_bill: toBill, deposits_held: r2(dep) }, months }; }));

  app.get('/api/rent/on-rent', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const T = todayIst(); const date = isDate(q.date) ? q.date : T;
    if (date > T) throw new Bad('Choose today or an earlier date');
    const mv = await movesOf(db, c, date);
    const lines = (await db.query(`select bl.id, bl.booking_id, b.number, b.status, l.name customer, b.ledger_id, b.site, b.site_address, to_char(b.end_on,'YYYY-MM-DD') end_on, i.id rent_item_id, i.name item, i.code, i.uqc, i.track, i.replacement_value::float rv,
        bl.rate::float rate, bl.period from rent_booking_line bl join rent_booking b on b.id = bl.booking_id join ledger l on l.id = b.ledger_id join rent_item i on i.id = bl.rent_item_id
      where b.company_id = $1 and b.status in ('active','returned','closed') order by l.name, b.site nulls last, b.number, bl.line_no`, [c])).rows;
    const unitNo = new Map((await db.query(`select id, unit_no from rent_unit where company_id = $1`, [c])).rows.map((u: any) => [u.id, u.unit_no]));
    const rows = [];
    for (const l of lines) { const lm = mv.filter(m => m.line_id === l.id); const qty = qtyOn(asMoves(lm), date, false); if (qty <= 0) continue;
      const units: string[] = []; for (const uid of new Set(lm.filter(m => m.unit_id).map(m => m.unit_id!))) { const last = lm.filter(m => m.unit_id === uid).pop()!; if (last.kind === 'out') units.push(unitNo.get(uid) ?? ''); }
      const since = lm.find(m => m.kind === 'out')!.date;
      rows.push({ booking_id: l.booking_id, booking: l.number, customer: l.customer, ledger_id: l.ledger_id, site: l.site, address: l.site_address, item: l.item, code: l.code, uqc: l.uqc, qty, units: units.sort(),
        since, days: diffDays(since, date) + 1, end_on: l.end_on, late: l.end_on < date ? diffDays(l.end_on, date) : 0, rate: l.rate, period: l.period, value: l.rv ? r2(l.rv * qty) : null }); }
    const sites = new Set(rows.map(r => r.customer + '|' + (r.site ?? ''))).size;
    return { date, rows, summary: { customers: new Set(rows.map(r => r.ledger_id)).size, sites, bookings: new Set(rows.map(r => r.booking_id)).size, late: new Set(rows.filter(r => r.late).map(r => r.booking_id)).size,
      value: r2(rows.reduce((a, r) => a + (r.value ?? 0), 0)) } }; }));

  app.get('/api/rent/utilisation', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const T = todayIst();
    const to = isDate(q.to) ? (q.to > T ? T : q.to) : T; const from = isDate(q.from) ? q.from : addDays(to, -89); if (from > to) throw new Bad('From must be on or before To');
    if (diffDays(from, to) > 730) throw new Bad('Choose up to two years');
    return utilisation(db, c, from, to, Math.max(1, Math.min(365, Number(q.idle) || 30))); }));
}

/** Utilisation, rent billed and return on cost per item and per unit for a period; idle units. */
export async function utilisation(db: pg.Pool, c: string, from: string, to: string, idleDays: number) {
    const s = await rentSettings(db, c); const mv = await movesOf(db, c, to); const rev = await revenueByItem(db, c, from, to); const span = diffDays(from, to) + 1;
    const items = (await db.query(`select id, code, name, category, track, uqc, qty_owned::float owned from rent_item where company_id = $1 order by name`, [c])).rows;
    const units = (await db.query(`select u.id, u.unit_no, u.rent_item_id, u.status, u.cost::float cost, u.hire_cost::float hire_cost, u.hired_from is not null hired_in, s.name supplier,
        to_char(coalesce(u.bought_on, u.created_at::date),'YYYY-MM-DD') since from rent_unit u left join ledger s on s.id = u.hired_from where u.company_id = $1 order by u.unit_no`, [c])).rows;
    const unitOut: any[] = [];
    const itemOut = items.map((i: any) => { const im = mv.filter(m => m.rent_item_id === i.id); const revenue = r2(rev.get(i.id) ?? 0);
      if (i.track === 'bulk') { const on = daysOn(asMoves(im), from, to, s.count_return_day); const cap = i.owned * span;
        return { ...i, units: null, capacity: cap, on_days: on, pct: cap ? r2(on * 100 / cap) : 0, revenue, per_day: on ? r2(revenue / on) : 0 }; }
      const mine = units.filter((u: any) => u.rent_item_id === i.id); let cap = 0, on = 0; const rows = [];
      // a unit counts from its purchase, or from its first hire when that was entered earlier
      for (const u of mine) { const um = im.filter(m => m.unit_id === u.id); const since = um.length && um[0].date < u.since ? um[0].date : u.since; const start = since > from ? since : from; const avail = u.status === 'retired' ? 0 : Math.max(0, diffDays(start, to) + 1);
        const d = Math.min(avail, daysOn(asMoves(um), from, to, s.count_return_day)); cap += avail; on += d; rows.push({ u, avail, d }); }
      for (const { u, avail, d } of rows) { const urev = on ? r2(revenue * d / on) : 0; const hireCost = u.hired_in && u.hire_cost ? r2(u.hire_cost * avail / 30) : 0;
        const lastBack = im.filter(m => m.unit_id === u.id).map(m => m.date).pop(); const idle = u.status === 'available' ? diffDays(lastBack ?? u.since, to) : 0;
        unitOut.push({ id: u.id, unit_no: u.unit_no, item: i.name, status: u.status, hired_in: u.hired_in, supplier: u.supplier, available_days: avail, on_days: d, pct: avail ? r2(d * 100 / avail) : 0,
          revenue: urev, cost: u.cost, hire_cost: hireCost, margin: r2(urev - hireCost), roi: u.cost ? r2(urev * 100 / u.cost) : null, yearly: u.cost && span ? r2(urev * 365 / span * 100 / u.cost) : null,
          last_out: im.filter(m => m.unit_id === u.id && m.kind === 'out').map(m => m.date).pop() ?? null, idle_days: idle, idle: u.status === 'available' && idle >= idleDays }); }
      return { ...i, units: mine.filter((u: any) => u.status !== 'retired').length, capacity: cap, on_days: on, pct: cap ? r2(on * 100 / cap) : 0, revenue, per_day: on ? r2(revenue / on) : 0 }; });
    const unitCap = itemOut.filter(i => i.track === 'unit').reduce((a, i) => a + i.capacity, 0), unitOn = itemOut.filter(i => i.track === 'unit').reduce((a, i) => a + i.on_days, 0);
    const cost = unitOut.reduce((a, u) => a + (u.cost ?? 0), 0);
    return { from, to, days: span, idle_after: idleDays, items: itemOut, units: unitOut, idle: unitOut.filter(u => u.idle).sort((a, b) => b.idle_days - a.idle_days),
      summary: { pct: unitCap ? r2(unitOn * 100 / unitCap) : 0, revenue: r2(itemOut.reduce((a, i) => a + i.revenue, 0)), hire_cost: r2(unitOut.reduce((a, u) => a + u.hire_cost, 0)), cost: r2(cost),
        roi: cost ? r2(unitOut.reduce((a, u) => a + (u.cost ? u.revenue : 0), 0) * 100 / cost) : null, idle: unitOut.filter(u => u.idle).length } };
}
