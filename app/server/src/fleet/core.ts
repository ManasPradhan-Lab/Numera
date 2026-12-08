// Fleet rules that need no database: registration numbers, document status, mileage by the full-tank method, fuel checks,
// service due by km and days, GST credit on vehicles, tyre cost per km, cost per km of a vehicle. Tested in tests/fleet*.test.ts.

export const r1 = (n: number) => Math.round(n * 10) / 10;
export const r2 = (n: number) => Math.round(n * 100) / 100;
export const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
export const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);

/** Indian registration number without spaces or dashes, upper case: MH 15 AB 1234 -> MH15AB1234. Also BH series (22BH1234AA). */
export function regNo(v: unknown): string | null {
  const s = String(v ?? '').toUpperCase().replace(/[\s\-.]/g, '');
  if (/^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{1,4}$/.test(s) || /^[0-9]{2}BH[0-9]{4}[A-Z]{1,2}$/.test(s)) return s;
  return null;
}
/** MH15AB1234 -> MH 15 AB 1234 for display. */
export function showReg(s: string) {
  const m = /^([A-Z]{2})([0-9]{1,2})([A-Z]{0,3})([0-9]{1,4})$/.exec(s); if (!m) return s;
  return [m[1], m[2], m[3], m[4]].filter(Boolean).join(' ');
}

export const DOC_KINDS: Record<string, string> = { rc: 'Registration (RC)', insurance: 'Insurance', puc: 'PUC', fitness: 'Fitness', permit: 'State Permit', national_permit: 'National Permit',
  road_tax: 'Road Tax', fastag: 'FASTag', goods_permit: 'Goods Carriage Permit', licence: 'Driving Licence', medical: 'Medical Fitness', other: 'Other' };
/** A document's state on a date: valid, due within the warning days (30 by default), expired, or renewed (a newer one exists). */
export function docStatus(validTo: string | null, on: string, renewed: boolean, warn = 30): { status: 'valid' | 'due' | 'expired' | 'renewed' | 'no_expiry'; days: number | null } {
  if (renewed) return { status: 'renewed', days: null };
  if (!validTo) return { status: 'no_expiry', days: null };
  const d = daysBetween(on, validTo);
  return { status: d < 0 ? 'expired' : d <= warn ? 'due' : 'valid', days: d };
}
/** Reminder steps before expiry: 30, 15 and 7 days, then every day once expired. */
export function remindStep(days: number | null): string | null {
  if (days == null) return null; if (days < 0) return 'expired'; if (days <= 7) return '7 days'; if (days <= 15) return '15 days'; if (days <= 30) return '30 days'; return null;
}

export type Fill = { id: string; date: string; odometer: number; litres: number; amount: number; full_tank: boolean };
/** Mileage by the full-tank method: from one full fill to the next, km run ÷ litres put in after the first (part fills in between count).
 *  Returns one row per full fill that closes a stretch. */
export function mileage(fills: Fill[]) {
  const f = [...fills].sort((a, b) => a.odometer - b.odometer || a.date.localeCompare(b.date));
  const out: { id: string; date: string; from_odo: number; to_odo: number; km: number; litres: number; kmpl: number; cost_per_km: number }[] = [];
  let start: Fill | null = null; let lit = 0, amt = 0;
  for (const x of f) {
    if (start) { lit += x.litres; amt += x.amount; }
    if (x.full_tank) {
      if (start && x.odometer > start.odometer && lit > 0) { const km = x.odometer - start.odometer; out.push({ id: x.id, date: x.date, from_odo: start.odometer, to_odo: x.odometer, km: r1(km), litres: r2(lit), kmpl: r2(km / lit), cost_per_km: r2(amt / km) }); }
      start = x; lit = 0; amt = 0;
    }
  }
  return out;
}

/** Checks on a new fill against the vehicle and its earlier fills. Words are shown to the user as they are. */
export function fuelFlags(x: { date: string; odometer: number; litres: number; rate: number }, v: { tank_litres: number | null; expected_kmpl: number | null; fuel: string },
  earlier: Fill[], kmplNow: number | null, fuelRate?: { low: number; high: number }) {
  const flags: string[] = [];
  const before = earlier.filter(e => e.date <= x.date).sort((a, b) => b.odometer - a.odometer)[0];
  if (before && x.odometer < before.odometer) flags.push(`Odometer ${x.odometer} is below the last fill's ${before.odometer}`);
  if (before && x.odometer === before.odometer) flags.push('Odometer has not moved since the last fill');
  if (v.tank_litres && x.litres > v.tank_litres * 1.05) flags.push(`${x.litres} L is more than the tank holds (${v.tank_litres} L)`);
  if (earlier.some(e => e.date === x.date)) flags.push('Second fill on the same day');
  if (kmplNow != null && v.expected_kmpl && kmplNow < v.expected_kmpl * 0.85) flags.push(`Mileage ${kmplNow} km/L is ${Math.round((1 - kmplNow / v.expected_kmpl) * 100)}% below the expected ${v.expected_kmpl}`);
  if (fuelRate && x.rate > 0 && (x.rate < fuelRate.low || x.rate > fuelRate.high)) flags.push(`Rate ₹${x.rate} per litre looks wrong for ${v.fuel}`);
  return flags;
}
/** Usual pump price bands (₹ per litre or per kg) used only to catch typing mistakes. */
export const RATE_BAND: Record<string, { low: number; high: number }> = { diesel: { low: 70, high: 120 }, petrol: { low: 80, high: 130 }, cng: { low: 60, high: 110 }, lpg: { low: 50, high: 110 } };

/** Service due by km and/or days from the last service, whichever comes first; due soon within 10% of the km or 15 days. */
export function serviceDue(p: { every_km: number | null; every_days: number | null; last_km: number | null; last_on: string | null }, odo: number, on: string) {
  const dueKm = p.every_km ? (p.last_km ?? 0) + p.every_km : null;
  const dueOn = p.every_days ? addDays(p.last_on ?? on, p.every_days) : null;
  const kmLeft = dueKm != null ? r1(dueKm - odo) : null, daysLeft = dueOn ? daysBetween(on, dueOn) : null;
  const over = (kmLeft != null && kmLeft <= 0) || (daysLeft != null && daysLeft <= 0);
  const soon = !over && ((kmLeft != null && p.every_km != null && kmLeft <= Math.max(500, p.every_km * 0.1)) || (daysLeft != null && daysLeft <= 15));
  return { due_km: dueKm, due_on: dueOn, km_left: kmLeft, days_left: daysLeft, status: over ? 'overdue' as const : soon ? 'due' as const : 'ok' as const };
}

/** GST credit on a vehicle and its repairs, insurance and servicing (CGST Act s.17(5)(a), (ab)): blocked for motor vehicles carrying up to
 *  13 persons (driver included), unless the business sells vehicles, carries passengers or trains drivers. Goods vehicles: credit allowed. */
export function itcBlocked(kind: string, seats: number | null) {
  if (['truck', 'lcv', 'tractor', 'forklift'].includes(kind)) return false;
  if (kind === 'bus') return seats != null ? seats <= 13 : false;
  if (['car', 'two_wheeler', 'van'].includes(kind)) return seats == null ? kind !== 'van' : seats <= 13;
  return false;
}

/** Km a tyre has run: earlier fittings plus the present one. */
export const tyreKm = (t: { km_run: number; status: string; fitted_odo: number | null }, odo: number) => r1(t.km_run + (t.status === 'fitted' && t.fitted_odo != null ? Math.max(0, odo - t.fitted_odo) : 0));

/** Share of a cost spread evenly over [from, to] (inclusive) that falls inside [a, b]. Used for insurance and taxes by month. */
export function spread(cost: number, from: string | null, to: string | null, a: string, b: string) {
  if (!from || !to || to < from) return from && from >= a && from <= b ? cost : 0;
  const lo = from > a ? from : a, hi = to < b ? to : b; if (hi < lo) return 0;
  return r2(cost * (daysBetween(lo, hi) + 1) / (daysBetween(from, to) + 1));
}

export const HEADS: Record<string, string> = { fuel: 'Fuel', service: 'Service and Repairs', tyres: 'Tyres', renewals: 'Insurance, Tax and Permits', fines: 'Traffic Fines', trip: 'Tolls and Trip Expenses', depreciation: 'Depreciation' };
/** Cost per km = all heads ÷ km run in the period; nothing when the vehicle did not run. */
export function costPerKm(heads: Record<string, number>, km: number) {
  const total = r2(Object.values(heads).reduce((s, x) => s + x, 0));
  return { total, per_km: km > 0 ? r2(total / km) : null };
}
