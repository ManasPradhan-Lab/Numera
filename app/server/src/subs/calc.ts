// Subscriptions: the arithmetic, kept pure so it is tested on its own. Dates are 'YYYY-MM-DD' strings (calendar days, IST).
export const r2 = (n: number) => Math.round(n * 100) / 100;
export const r3 = (n: number) => Math.round(n * 1000) / 1000;
const D = (s: string) => Date.parse(s + 'T00:00:00Z');
export const addDays = (s: string, n: number) => new Date(D(s) + n * 864e5).toISOString().slice(0, 10);
/** Months later; the day is kept, or the month's last day when it has fewer days (31 Jan + 1 = 28/29 Feb). */
export const addMonths = (s: string, n: number) => { const [y, m, d] = s.split('-').map(Number); const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10); };
export const daysIn = (from: string, to: string) => Math.round((D(to) - D(from)) / 864e5) + 1;   // both days counted
export const minD = (...a: (string | null | undefined)[]) => a.filter(Boolean).sort()[0] as string;
export const maxD = (...a: (string | null | undefined)[]) => a.filter(Boolean).sort().reverse()[0] as string;
export const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(D(v));
export const dmy = (s: string) => s.split('-').reverse().join('-');

export type Tier = { upto: number | null; price: number };
export type Plan = { pricing: 'flat' | 'per_unit' | 'tiered' | 'volume' | 'metered'; price: number; tiers: Tier[]; period_months: number; included_units?: number; min_charge?: number };

/** Price of `qty` units for one of the plan's own periods. Tiered: each unit at its band's price (graduated).
 *  Volume: every unit at the price of the band the whole quantity falls in. */
export function planAmount(p: Plan, qty: number, price?: number | null) {
  if (p.pricing === 'metered') return 0;   // charged on usage (usageAmount), nothing up front
  if (p.pricing === 'flat') return r2(price ?? p.price);
  if (p.pricing === 'per_unit') return r2((price ?? p.price) * qty);
  const tiers = [...p.tiers].sort((a, b) => (a.upto ?? Infinity) - (b.upto ?? Infinity));
  if (!tiers.length) return r2((price ?? p.price) * qty);
  if (p.pricing === 'volume') { const t = tiers.find(t => t.upto == null || qty <= t.upto) ?? tiers[tiers.length - 1]; return r2(t.price * qty); }
  let left = qty, below = 0, sum = 0;
  for (const t of tiers) { const cap = t.upto == null ? Infinity : t.upto - below; const n = Math.min(left, cap); if (n > 0) sum += n * t.price; left -= n; below = t.upto ?? below; if (left <= 0) break; }
  return r2(sum);
}
/** Price for a billing period of `months` (the plan's price is for its own period). */
export const perPeriod = (p: Plan, qty: number, months: number, price?: number | null) => r2(planAmount(p, qty, price) * months / p.period_months);

// Calendar periods follow the Indian financial year: quarters Apr-Jun, Jul-Sep, Oct-Dec, Jan-Mar; halves Apr-Sep, Oct-Mar; years Apr-Mar.
const calStart = (s: string, months: number) => { const [y, m] = s.split('-').map(Number);
  if (months === 1) return `${y}-${String(m).padStart(2, '0')}-01`;
  const fy = (m - 4 + 12) % 12; const k = Math.floor(fy / months) * months; const mm = ((3 + k) % 12) + 1; const yy = m >= 4 ? (mm >= 4 ? y : y + 1) : (mm >= 4 ? y - 1 : y);
  return `${yy}-${String(mm).padStart(2, '0')}-01`; };

/** The billing period that contains day `s`: its full start and end. Calendar alignment only for 1, 3, 6 and 12 months. */
export function periodOf(s: string, anchor: string, months: number, align: 'anniversary' | 'calendar') {
  if (align === 'calendar' && [1, 3, 6, 12].includes(months)) { const f = calStart(s, months); return { from: f, to: addDays(addMonths(f, months), -1) }; }
  let k = Math.floor(((+s.slice(0, 4) - +anchor.slice(0, 4)) * 12 + (+s.slice(5, 7) - +anchor.slice(5, 7))) / months) - 1;
  let f = addMonths(anchor, k * months); while (addMonths(anchor, (k + 1) * months) <= s) { k++; f = addMonths(anchor, k * months); }
  while (f > s) { k--; f = addMonths(anchor, k * months); }
  return { from: f, to: addDays(addMonths(anchor, (k + 1) * months), -1) };
}

export type Sub = { anchor_date: string; period_months: number; align: 'anniversary' | 'calendar'; bill_timing: 'advance' | 'arrears'; billed_until: string;
  term_end: string | null; auto_renew: boolean; pause_from: string | null; cancel_at: string | null };
/** The next period to bill (from billed_until), cut short at the pause, the cancellation or the end of a term that does not renew.
 *  `full` is the whole period it belongs to (for part-period arithmetic); `date` is when it is billed. Null when nothing is left. */
export function nextPeriod(s: Sub) {
  const from = s.billed_until; const full = periodOf(from, s.anchor_date, s.period_months, s.align);
  const stops = [s.pause_from ? addDays(s.pause_from, -1) : null, s.cancel_at ? addDays(s.cancel_at, -1) : null, !s.auto_renew && s.term_end ? s.term_end : null];
  const to = minD(full.to, ...stops); if (to < from) return null;
  return { from, to, full, date: s.bill_timing === 'advance' ? from : addDays(to, 1), part: !(from === full.from && to === full.to) };
}
/** Share of the full period that [from, to] covers. */
export const fraction = (from: string, to: string, full: { from: string; to: string }) => daysIn(from, to) / daysIn(full.from, full.to);

/** Days of [from, to] on which a line [lf, lt] runs. */
export const overlap = (from: string, to: string, lf: string, lt: string | null) => { const a = maxD(from, lf), b = minD(to, lt ?? to); return b < a ? null : { from: a, to: b }; };

/** Coupon off a bill's taxable value, as a discount % on every line (so GST is worked out on the net). */
export function couponPct(c: { kind: 'percent' | 'amount'; value: number } | null, gross: number) {
  if (!c || gross <= 0) return 0; if (c.kind === 'percent') return Math.min(100, c.value);
  return Math.min(100, Math.round(c.value / gross * 100 * 10000) / 10000);
}

/** Charge for `used` units of a metered plan in a period (or `share` of one): units above those included, at the price per
 *  unit or by its bands (graduated), never less than the minimum charge. */
export function usageAmount(p: Plan, used: number, share = 1, price?: number | null) {
  const free = (p.included_units ?? 0) * share; const billable = Math.max(0, r3(used - free));
  const tiers = [...(p.tiers ?? [])].sort((a, b) => (a.upto ?? Infinity) - (b.upto ?? Infinity));
  let amt = 0;
  if (tiers.length) { let left = billable, below = 0; for (const t of tiers) { const cap = t.upto == null ? Infinity : t.upto - below; const n = Math.min(left, cap); if (n > 0) amt += n * t.price; left -= n; below = t.upto ?? below; if (left <= 0) break; } }
  else amt = billable * (price ?? p.price);
  return { billable, amount: r2(Math.max(amt, (p.min_charge ?? 0) * share)) };
}
