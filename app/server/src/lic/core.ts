// Licence rules with no database: validity from months, where a licence stands on a day, due dates of periodic returns,
// which reminder step is due, prepaid fee spread and a simple compliance score.
export const r2 = (n: number) => Math.round(n * 100) / 100;
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (s: string, n: number) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);

/** Last day of validity for a licence valid `months` from `from` (1 Apr + 12 months -> 31 Mar). Month ends stay month ends. */
export function validTo(from: string, months: number): string {
  const [y, m, d] = from.split('-').map(Number);
  const end = new Date(Date.UTC(y, m - 1 + months, 1)); const last = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  return addDays(iso(new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), Math.min(d, last)))), -1);
}

export type State = 'valid' | 'renew_now' | 'expiring' | 'expired' | 'applied' | 'deemed' | 'lifetime' | 'pending' | 'closed';
export const STATE_NAMES: Record<State, string> = {
  valid: 'Valid', renew_now: 'Renew now', expiring: 'Expiring', expired: 'Expired', applied: 'Renewal applied', deemed: 'Applied in time (deemed valid)',
  lifetime: 'No expiry', pending: 'Application pending', closed: 'Surrendered / cancelled',
};
/** Where a licence stands on `on`. A renewal applied on or before the expiry keeps the licence going while the authority decides
 *  (most Indian licensing laws treat a renewal filed in time as valid until it is decided): shown as "deemed". */
export function stateOf(l: { status: string; valid_to: string | null; lead_days: number }, on: string, renewal?: { status: string; applied_on: string | null } | null): { state: State; days: number | null } {
  if (l.status === 'surrendered' || l.status === 'cancelled') return { state: 'closed', days: null };
  if (l.status === 'applied') return { state: 'pending', days: null };
  if (!l.valid_to) return { state: 'lifetime', days: null };
  const days = daysBetween(on, l.valid_to);
  const applied = renewal && renewal.status === 'applied' && renewal.applied_on;
  if (applied) return { state: days < 0 ? (renewal!.applied_on! <= l.valid_to ? 'deemed' : 'expired') : 'applied', days };
  if (days < 0) return { state: 'expired', days };
  if (days <= Math.min(30, l.lead_days)) return { state: 'expiring', days };
  if (days <= l.lead_days) return { state: 'renew_now', days };
  return { state: 'valid', days };
}
export const isOk = (s: State) => ['valid', 'renew_now', 'applied', 'deemed', 'lifetime'].includes(s);

export const FREQS = ['once', 'monthly', 'quarterly', 'half_yearly', 'annual'] as const;
export type Freq = typeof FREQS[number];
/** Is a due rule right for its frequency? once: a date; monthly / quarterly: day 1-31 (of the month after the month or quarter);
 *  half_yearly / annual: MM-DD, several separated by commas. Null when fine, else the reason. */
export function ruleError(freq: string, rule: string): string | null {
  const r = String(rule || '').trim();
  if (!FREQS.includes(freq as Freq)) return 'Choose how often';
  if (freq === 'once') return isDate(r) ? null : 'Give the due date';
  if (freq === 'monthly' || freq === 'quarterly') return /^\d{1,2}$/.test(r) && +r >= 1 && +r <= 31 ? null : 'Give the day of the month it is due (1 to 31)';
  const parts = r.split(',').map(x => x.trim());
  if (!parts.length || parts.some(p => !/^\d{2}-\d{2}$/.test(p) || !isDate('2028-' + p))) return 'Give the due day as MM-DD (for example 09-30), several with commas';
  if (freq === 'half_yearly' && parts.length > 2) return 'A half-yearly return has one or two due days';
  return null;
}
const clampDay = (y: number, m: number, d: number) => iso(new Date(Date.UTC(y, m - 1, Math.min(d, new Date(Date.UTC(y, m, 0)).getUTCDate()))));
/** Due dates of a return between two dates (both included). Half-yearly with one MM-DD also falls six months later. */
export function occurrences(freq: string, rule: string, from: string, to: string): string[] {
  if (ruleError(freq, rule)) return [];
  const out: string[] = []; const y0 = +from.slice(0, 4) - 1, y1 = +to.slice(0, 4) + 1;
  const put = (d: string) => { if (d >= from && d <= to && !out.includes(d)) out.push(d); };
  if (freq === 'once') put(rule.trim());
  else if (freq === 'monthly') { for (let y = y0; y <= y1; y++) for (let m = 1; m <= 12; m++) put(clampDay(y, m, +rule)); }
  else if (freq === 'quarterly') { for (let y = y0; y <= y1; y++) for (const m of [1, 4, 7, 10]) put(clampDay(y, m, +rule)); }  // the month after each quarter (Apr-Jun -> July)
  else { let mds = rule.split(',').map(x => x.trim());
    if (freq === 'half_yearly' && mds.length === 1) { const [m, d] = mds[0].split('-').map(Number); mds = [mds[0], `${String((m + 5) % 12 + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`]; }
    for (let y = y0; y <= y1; y++) for (const md of mds) { const [m, d] = md.split('-').map(Number); put(clampDay(y, m, d)); } }
  return out.sort();
}

/** The reminder step a licence is in on a day: the smallest of the steps (and its lead days) that `days` has reached;
 *  after expiry an escalation every 30 days (-1, -31, -61 ...). Null when no step is reached yet. */
export function reminderStep(days: number | null, steps: number[], lead: number): number | null {
  if (days == null) return null;
  if (days < 0) return -(1 + 30 * Math.floor((-days - 1) / 30));
  const all = [...new Set([...steps, lead])].filter(s => s >= 0).sort((a, b) => a - b);
  return all.find(s => days <= s) ?? null;
}

/** How much of a fee paid for a period should be expense by `upto` (by days; all of it once the period ends). */
export function spreadTo(fee: number, from: string, to: string, upto: string): number {
  if (!(fee > 0) || upto < from) return 0; if (upto >= to) return r2(fee);
  const total = daysBetween(from, to) + 1, used = daysBetween(from, upto) + 1; return r2(fee * used / total);
}

/** Score of a site out of 100: every licence counts 1 when in order; every return due in the last year counts 1 when filed
 *  on time, half when late, 0 when not filed. */
export function score(licences: State[], returns: ('on_time' | 'late' | 'missed')[]): number | null {
  const n = licences.length + returns.length; if (!n) return null;
  const pts = licences.filter(isOk).length + returns.reduce((s, r) => s + (r === 'on_time' ? 1 : r === 'late' ? 0.5 : 0), 0);
  return Math.round(pts / n * 100);
}
