// Equipment rental: pure rules (no database). Days on hire, cheapest mix of period rates, day-wise running hire.
export type Period = 'hour' | 'day' | 'week' | 'month';
export type Rates = Partial<Record<Period, number>>;
export const r2 = (n: number) => Math.round(n * 100) / 100;
export const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
export const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const diffDays = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
export const daysInMonth = (d: string) => { const [y, m] = d.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
export const isSunday = (d: string) => new Date(d + 'T00:00:00Z').getUTCDay() === 0;
export const ymd = (d: any) => d instanceof Date ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : d == null ? null : String(d).slice(0, 10);

/** Days of a hire from `from` to `to`: both days counted (Indian practice) or the last day free. At least 1. */
export const hireDays = (from: string, to: string, countLast = true) => Math.max(1, diffDays(from, to) + (countLast ? 1 : 0));

/** Cheapest mix of month (30 days), week and day rates covering `days` (a week may cover 5 days if that is cheaper).
 *  Only periods with a rate count. Returns the amount for ONE unit and the plan in words. */
export function bestPrice(days: number, rates: Rates): { amount: number; plan: string } | null {
  const opts = ([['month', 30], ['week', 7], ['day', 1]] as const).filter(([p]) => rates[p] != null && rates[p]! >= 0);
  if (!opts.length || days < 1) return null;
  const cost: number[] = [0], pick: (string | null)[] = [null], from: number[] = [0];
  for (let d = 1; d <= days; d++) {
    cost[d] = Infinity; pick[d] = null; from[d] = 0;
    for (const [p, n] of opts) { const prev = Math.max(0, d - n), c = cost[prev] + rates[p]!; if (c < cost[d] - 1e-9) { cost[d] = c; pick[d] = p; from[d] = prev; } }
  }
  const count: Record<string, number> = {}; for (let d = days; d > 0; d = from[d]) count[pick[d]!] = (count[pick[d]!] || 0) + 1;
  const plan = (['month', 'week', 'day'] as const).filter(p => count[p]).map(p => `${count[p]} ${p}${count[p] > 1 ? 's' : ''}`).join(' + ');
  return { amount: r2(cost[days]), plan };
}

/** One unit's hire for one day at a period rate: a month on the calendar basis is shared over the days of that month. */
export function dayValue(period: Period, rate: number, date: string, basis: 'calendar' | '30day') {
  return period === 'day' ? rate : period === 'week' ? rate / 7 : period === 'month' ? rate / (basis === 'calendar' ? daysInMonth(date) : 30) : 0;
}

export type Move = { kind: 'out' | 'in'; date: string; qty: number; swap?: boolean };
/** Quantity on hire on `date` from the movements: out counts from its day; a return counts from the next day
 *  when the return day is charged (default), from the same day when it is not. The unit back in a same-day swap
 *  stops that day, so the day is charged once. */
export function qtyOn(moves: Move[], date: string, countReturnDay = true) {
  let q = 0;
  for (const m of moves) if (m.kind === 'out' ? m.date <= date : (countReturnDay && !m.swap ? m.date < date : m.date <= date)) q += m.kind === 'out' ? m.qty : -m.qty;
  return Math.max(0, q);
}

/** Running hire of one line from `from` to `to` (both days included) by its movements: Σ qty on hire × day value.
 *  Sundays free when set. Returns the amount, the unit-days and the segments (same quantity) for the bill. */
export function running(moves: Move[], from: string, to: string, period: Period, rate: number, o: { basis: 'calendar' | '30day'; sundayFree?: boolean; countReturnDay?: boolean }) {
  let amount = 0, unitDays = 0; const seg: { from: string; to: string; qty: number; days: number; amount: number }[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const q = qtyOn(moves, d, o.countReturnDay !== false); if (!q || (o.sundayFree && isSunday(d))) continue;
    const v = q * dayValue(period, rate, d, o.basis); amount += v; unitDays += q;
    const last = seg[seg.length - 1];
    if (last && last.qty === q && addDays(last.to, 1) === d) { last.to = d; last.days++; last.amount += v; }
    else if (last && last.qty === q && o.sundayFree && isSunday(addDays(last.to, 1)) && addDays(last.to, 2) === d) { last.to = d; last.days++; last.amount += v; }
    else seg.push({ from: d, to: d, qty: q, days: 1, amount: v });
  }
  for (const s of seg) s.amount = r2(s.amount);
  return { amount: r2(amount), unitDays, segments: seg };
}

/** Bill windows for running hire: calendar months (monthly) or 7-day blocks from the start (weekly), cut at `upto`. */
export function windows(start: string, upto: string, billing: 'monthly' | 'weekly' | 'end'): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = []; if (upto < start) return out;
  if (billing === 'end') return [{ from: start, to: upto }];
  let f = start;
  while (f <= upto) {
    const t = billing === 'weekly' ? addDays(f, 6) : `${f.slice(0, 8)}${String(daysInMonth(f)).padStart(2, '0')}`;
    out.push({ from: f, to: t < upto ? t : upto }); f = addDays(t, 1);
  }
  return out;
}

/** Days late: returned (or today, if still out) after the agreed end. */
export const lateDays = (endOn: string, backOn: string) => Math.max(0, diffDays(endOn, backOn));

/** Free quantity per day: owned less what bookings hold. `holds` = [{from, to, qty}] already widened by buffer days. */
export function freeByDay(owned: number, holds: { from: string; to: string; qty: number }[], from: string, to: string) {
  const out: { date: string; free: number; held: number }[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) { const held = holds.reduce((a, h) => a + (h.from <= d && d <= h.to ? h.qty : 0), 0); out.push({ date: d, held, free: owned - held }); }
  return out;
}
