// Appointment rules that need no database: Indian time, working windows, free slots with buffers and seats, who gets a
// booking (pick, round-robin, least busy), cut-off checks and the messages sent to customers. Tested in tests/appointments.test.ts.

export const IST = '+05:30';
const MIN = 60000;
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
export const isTime = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d(:00)?$/.test(s);
/** A date and clock time in India as epoch milliseconds. */
export const at = (date: string, time: string) => Date.parse(`${date}T${time.slice(0, 5)}:00${IST}`);
const ist = (ms: number) => new Date(ms + 330 * MIN).toISOString();
export const istDate = (ms: number) => ist(ms).slice(0, 10);
export const istTime = (ms: number) => ist(ms).slice(11, 16);
/** Day of the week in India, 0 = Sunday. */
export const dowOf = (date: string) => new Date(date + 'T12:00:00Z').getUTCDay();
export const addDays = (date: string, n: number) => new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
/** Monday of the week a date falls in. */
export const weekStart = (date: string) => addDays(date, -((dowOf(date) + 6) % 7));
export const minutesOf = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);

export type Iv = [number, number];
/** Sorts and joins overlapping or touching intervals. */
export function merge(a: Iv[]): Iv[] {
  const s = a.filter(x => x[1] > x[0]).sort((x, y) => x[0] - y[0]); const out: Iv[] = [];
  for (const x of s) { const l = out[out.length - 1]; if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else out.push([x[0], x[1]]); }
  return out;
}
/** Windows less busy times. */
export function subtract(windows: Iv[], busy: Iv[]): Iv[] {
  let out = merge(windows); for (const b of merge(busy)) {
    const next: Iv[] = []; for (const w of out) { if (b[1] <= w[0] || b[0] >= w[1]) { next.push(w); continue; } if (b[0] > w[0]) next.push([w[0], b[0]]); if (b[1] < w[1]) next.push([b[1], w[1]]); }
    out = next; }
  return out;
}
export const overlaps = (a: Iv, b: Iv) => a[0] < b[1] && b[0] < a[1];

export type DayFacts = {
  date: string; weeklyOff: number[]; holiday: boolean; leave: boolean;
  hours: { starts: string; ends: string }[];          // own weekly hours for that weekday (empty = not set)
  hasOwnHours: boolean;                               // any weekly hours at all (then a day with none is off)
  roster?: { off: boolean; starts?: string; ends?: string } | null;   // HR roster for the date
  shift?: { starts: string; ends: string } | null;     // HR shift of the employee
  dayFrom: string; dayTo: string;                     // company default
  deskShifts: Iv[];                                   // planned shifts on the appointment desk add time
};
/** When a person can take appointments on a date (India time), before bookings and blocks. Leave and holidays close the day. */
export function windowsFor(f: DayFacts): Iv[] {
  if (f.leave || f.holiday) return [];
  const span = (s: string, e: string): Iv => { const a = at(f.date, s); let b = at(f.date, e); if (b <= a) b = at(addDays(f.date, 1), '00:00'); return [a, b]; };
  let base: Iv[] = [];
  if (f.hasOwnHours) base = f.hours.map(h => span(h.starts, h.ends));
  else if (f.roster) base = f.roster.off || !f.roster.starts ? [] : [span(f.roster.starts, f.roster.ends!)];
  else if (!f.weeklyOff.includes(dowOf(f.date))) base = f.shift ? [span(f.shift.starts, f.shift.ends)] : [span(f.dayFrom, f.dayTo)];
  return merge([...base, ...f.deskShifts]);
}

export type Busy = { core: Iv; pad: Iv };
/** A booking as busy time: its own time and the time padded with its type's buffers. */
export const busyOf = (s: number, e: number, before: number, after: number): Busy => ({ core: [s, e], pad: [s - before * MIN, e + after * MIN] });
/** Blocks and other work have no buffers. */
export const plain = (s: number, e: number): Busy => ({ core: [s, e], pad: [s, e] });

/** Free start times in the windows for an appointment of dur minutes with its buffers, on the step of the clock (India time). */
export function freeStarts(o: { windows: Iv[]; busy: Busy[]; dur: number; before: number; after: number; step: number; earliest: number; latest: number }): number[] {
  const out: number[] = []; const stepMs = o.step * MIN;
  for (const [a, b] of merge(o.windows)) {
    // first start on the step: clock minutes in India are multiples of step
    let t = a + o.before * MIN; const off = (t + 330 * MIN) % stepMs; if (off) t += stepMs - off;
    for (; t + (o.dur + o.after) * MIN <= b; t += stepMs) {
      if (t < o.earliest || t > o.latest) continue;
      const mine: Iv = [t, t + o.dur * MIN], padded: Iv = [t - o.before * MIN, t + (o.dur + o.after) * MIN];
      if (o.busy.some(x => overlaps(padded, x.core) || overlaps(mine, x.pad))) continue;
      out.push(t);
    }
  }
  return out;
}

/** Who gets a booking when the customer did not choose: round-robin (longest since last booking) or least busy that day. */
export function chooseStaff(cands: { id: string; last: number | null; today: number; name: string }[], mode: 'pick' | 'round_robin' | 'least_busy') {
  if (!cands.length) return null;
  const s = [...cands].sort(mode === 'round_robin'
    ? (a, b) => (a.last ?? 0) - (b.last ?? 0) || a.today - b.today || a.name.localeCompare(b.name)
    : (a, b) => a.today - b.today || (a.last ?? 0) - (b.last ?? 0) || a.name.localeCompare(b.name));
  return s[0].id;
}

/** May the customer still move or cancel? Not after the cut-off before the start, and never once it has started or finished. */
export function canChange(startsMs: number, nowMs: number, cutoffHours: number, status: string) {
  if (status !== 'booked') return 'This booking can no longer be changed online';
  if (nowMs > startsMs - cutoffHours * 3600000) return cutoffHours ? `Changes online close ${cutoffHours} hour${cutoffHours === 1 ? '' : 's'} before the time. Please call us` : 'The time has passed';
  return null;
}

/** Reminders due now: hours-before marks that have been reached and not sent, for a booking still to come. */
export function remindersDue(startsMs: number, nowMs: number, hours: number[], sent: number[]) {
  if (nowMs >= startsMs) return [];
  const left = (startsMs - nowMs) / 3600000;
  const due = hours.filter(h => left <= h && !sent.includes(h)).sort((a, b) => a - b);
  return due.length ? [due[0]] : [];   // only the nearest one: a booking made 3 hours ahead gets the 2-hour one, not the 24-hour one too
}

/** Price with GST (rate in percent), rounded to paise. */
export const withGst = (price: number, rate: number) => Math.round(price * (1 + rate / 100) * 100) / 100;

const when = (ms: number) => { const d = istDate(ms); return `${d.slice(8, 10)}-${d.slice(5, 7)}-${d.slice(0, 4)} at ${istTime(ms)}`; };
/** Text of a message to the customer. */
export function message(kind: 'confirm' | 'reminder' | 'moved' | 'cancelled', b: { name: string; type: string; starts: number; company: string; staff?: string | null; place?: string | null; link?: string | null; number: string }) {
  const who = b.staff ? ` with ${b.staff}` : '', where = b.place ? ` (${b.place})` : '', link = b.link ? ` To move or cancel: ${b.link}` : '';
  switch (kind) {
    case 'confirm': return `Dear ${b.name}, your ${b.type}${who} is booked for ${when(b.starts)}${where}. Booking ${b.number}.${link} - ${b.company}`;
    case 'reminder': return `Reminder: ${b.name}, your ${b.type}${who} is on ${when(b.starts)}${where}. Booking ${b.number}.${link} - ${b.company}`;
    case 'moved': return `Dear ${b.name}, your ${b.type} is now on ${when(b.starts)}${where}. Booking ${b.number}.${link} - ${b.company}`;
    case 'cancelled': return `Dear ${b.name}, your ${b.type} on ${when(b.starts)} (booking ${b.number}) is cancelled. - ${b.company}`;
  }
}

export type Question = { id: string; label: string; required: boolean; kind: 'text' | 'long' | 'choice'; options?: string[] };
/** Checks a customer's answers against the type's questions; returns the cleaned answers keyed by question label. */
export function checkAnswers(qs: Question[], given: Record<string, unknown>) {
  const out: Record<string, string> = {};
  for (const q of qs) {
    const v = String(given?.[q.id] ?? '').trim().slice(0, q.kind === 'long' ? 2000 : 300);
    if (q.required && !v) return { error: `Please answer: ${q.label}` } as const;
    if (v && q.kind === 'choice' && q.options?.length && !q.options.includes(v)) return { error: `Choose one of the options for: ${q.label}` } as const;
    if (v) out[q.label] = v;
  }
  return { answers: out } as const;
}
