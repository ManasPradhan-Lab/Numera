// TReDS rules with no database: platforms, discount for the days to the due date, platform charges with GST, the best bid,
// what discounting really costs a year, whether it beats the cash credit, the steps a unit goes through, the 45-day MSME
// limit for a buyer, and whether a company must be on TReDS as a buyer.
export const r2 = (n: number) => Math.round(n * 100) / 100;
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
export const addDays = (s: string, n: number) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** The RBI-authorised TReDS platforms. */
export const PLATFORMS: Record<string, { name: string; by: string; site: string }> = {
  RXIL: { name: 'RXIL', by: 'Receivables Exchange of India (SIDBI and NSE)', site: 'rxil.in' },
  M1XCHANGE: { name: 'M1xchange', by: 'Mynd Solutions', site: 'm1xchange.com' },
  INVOICEMART: { name: 'Invoicemart', by: 'A.TReDS (Axis Bank and mjunction)', site: 'invoicemart.com' },
  C2TREDS: { name: 'C2treds', by: 'C2FO Factoring Solutions', site: 'c2treds.com' },
  DTX: { name: 'DTX', by: 'KredX', site: 'dtxtreds.in' },
};

/** Discount for financing `amount` at `rate` % a year from `from` (the day the money comes) to `due` (actual days / 365). */
export function discountFor(amount: number, rate: number, from: string, due: string): number {
  const d = Math.max(0, daysBetween(from, due)); return r2(amount * rate / 100 * d / 365);
}
/** Platform charge on a unit: % of the amount with a minimum, plus GST on it. */
export function chargesFor(amount: number, pct: number, min: number, gstPct: number): { charges: number; gst: number } {
  const charges = r2(Math.max(amount * pct / 100, min || 0)); return { charges, gst: r2(charges * gstPct / 100) };
}
export type Bid = { id: string; financier: string; rate: number; fee: number; status: string; valid_to?: string | null };
/** Cost of each open bid (discount + financier fee) and the cheapest; a bid past its validity is left out. */
export function rankBids(bids: Bid[], amount: number, from: string, due: string) {
  const live = bids.filter(b => b.status === 'open' && (!b.valid_to || b.valid_to >= from)).map(b => {
    const discount = discountFor(amount, b.rate, from, due); return { ...b, discount, cost: r2(discount + b.fee) };
  }).sort((a, b) => a.cost - b.cost || a.rate - b.rate);
  return { ranked: live, best: live[0] ?? null };
}
/** What financing costs a year: cost against the money received, for the days it is early. */
export function effectiveRate(cost: number, received: number, days: number): number | null {
  if (!(received > 0) || !(days > 0)) return null; return r2(cost / received * 365 / days * 100);
}
/** Is discounting cheaper than drawing the same money from the cash credit for the same days? Positive saving = TReDS is cheaper. */
export function versusCc(amount: number, days: number, tredsCost: number, ccRate: number | null) {
  if (ccRate == null || !(days > 0)) return null;
  const cc = r2(amount * ccRate / 100 * days / 365); return { cc_cost: cc, saving: r2(cc - tredsCost) };
}

export type Status = 'draft' | 'uploaded' | 'accepted' | 'financed' | 'settled' | 'rejected' | 'expired' | 'cancelled';
export const STATUS_NAMES: Record<Status, string> = { draft: 'Draft', uploaded: 'Uploaded, Awaiting Acceptance', accepted: 'Accepted, Open for Bids', financed: 'Financed', settled: 'Settled', rejected: 'Rejected by Buyer', expired: 'Expired', cancelled: 'Cancelled' };
const NEXT: Record<Status, Status[]> = { draft: ['uploaded', 'cancelled'], uploaded: ['accepted', 'rejected', 'cancelled'], accepted: ['financed', 'expired', 'cancelled'], financed: ['settled'], settled: [], rejected: [], expired: [], cancelled: [] };
export const canMove = (from: Status, to: Status) => NEXT[from]?.includes(to) ?? false;

/** A buyer must pay a micro or small supplier within 45 days of acceptance of goods (MSMED Act s.15; income-tax 43B(h)).
 *  Accepting the supplier's factoring unit in time lets the supplier be paid by a financier within the limit. */
export function msmeCheck(invoiceDate: string, acceptedOn: string | null, on: string, limit = 45) {
  const by = addDays(invoiceDate, limit); const at = acceptedOn ?? on;
  return { by, days: daysBetween(invoiceDate, at), late: at > by, left: acceptedOn ? null : daysBetween(on, by) };
}
/** Companies with turnover above the limit (₹250 crore, MCA notification of November 2024) must register on TReDS as buyers. */
export const mustBeOnTreds = (turnover: number | null, limit: number) => turnover != null && turnover > limit;

/** The best sell candidates: open invoices of buyers on TReDS, at least `minDays` to their due date, largest money first. */
export function candidates<T extends { pending: number; due: string; on_treds: boolean }>(bills: T[], on: string, minDays = 15): (T & { days: number })[] {
  return bills.filter(b => b.on_treds && b.pending > 0).map(b => ({ ...b, days: daysBetween(on, b.due) })).filter(b => b.days >= minDays).sort((a, b) => b.pending * b.days - a.pending * a.days);
}
