// Working-hours clock for helpdesk SLAs (HDK-02). Times are instants (ms since epoch); the desk's hours and holidays are in India time.
export type Cal = { hours: Record<string, [string, string] | null | undefined>; holidays: Set<string>; always?: boolean };
const IST = 330 * 60000, DAY = 864e5;
const mins = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + (m || 0); };
const dayKey = (istMs: number) => new Date(istMs).toISOString().slice(0, 10);
const isoDow = (istMs: number) => ((new Date(istMs).getUTCDay() + 6) % 7) + 1;

/** The working window of the India-time day that starts at istDay (ms at 00:00 IST, shifted), as [from, to] in shifted ms; null if closed. */
function windowOf(cal: Cal, istDay: number): [number, number] | null {
  if (cal.holidays.has(dayKey(istDay))) return null;
  const w = cal.hours[String(isoDow(istDay))]; if (!w || !w[0] || !w[1]) return null;
  const a = mins(w[0]), b = mins(w[1]); if (!(b > a)) return null;
  return [istDay + a * 60000, istDay + b * 60000];
}

/** The instant `minutes` working minutes after `start`. */
export function addWorking(start: number, minutes: number, cal: Cal): number {
  if (cal.always) return start + minutes * 60000;
  let left = minutes * 60000; let t = start + IST; let day = Math.floor(t / DAY) * DAY;
  for (let k = 0; k < 800; k++, day += DAY) {
    const w = windowOf(cal, day); if (!w) continue;
    const from = Math.max(t, w[0]); if (from >= w[1]) continue;
    if (from + left <= w[1]) return from + left - IST;
    left -= w[1] - from; t = w[1];
  }
  throw new Error('No working hours set for the helpdesk');
}

/** Working minutes between two instants (0 if b is before a). */
export function workingBetween(a: number, b: number, cal: Cal): number {
  if (b <= a) return 0; if (cal.always) return Math.round((b - a) / 60000);
  let total = 0; const A = a + IST, B = b + IST;
  for (let day = Math.floor(A / DAY) * DAY, k = 0; day < B && k < 3000; day += DAY, k++) {
    const w = windowOf(cal, day); if (!w) continue;
    const from = Math.max(A, w[0]), to = Math.min(B, w[1]); if (to > from) total += to - from;
  }
  return Math.round(total / 60000);
}

/** Is the desk open at this instant? */
export function isOpen(t: number, cal: Cal) { if (cal.always) return true; const s = t + IST; const w = windowOf(cal, Math.floor(s / DAY) * DAY); return !!w && s >= w[0] && s < w[1]; }

export const DEFAULT_TARGETS: Record<string, { first: number; resolve: number }> = {
  urgent: { first: 30, resolve: 240 }, high: { first: 60, resolve: 480 }, medium: { first: 240, resolve: 1440 }, low: { first: 480, resolve: 2880 } };
export const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
