// Staff planning rules that need no database: hours of a shift, conflicts (overlap, leave, holiday, weekly off,
// appointments, the weekly limit, the 11-hour day), and auto-planning of open shifts. Tested in tests/staffplan.test.ts.
import { addDays, dowOf, istDate, overlaps, type Iv } from '../apt/core.ts';

export const WORK_KINDS: Record<string, string> = { project: 'Project', helpdesk: 'Helpdesk team', service: 'Service ticket', rental: 'Rental booking', appointments: 'Appointment desk', other: 'Other work' };
/** Paid hours of a shift: length less the break, to two places. */
export const shiftHours = (s: number, e: number, breakMin: number) => Math.max(0, Math.round(((e - s) / 3600000 - breakMin / 60) * 100) / 100);
/** Most hours in one day the labour codes allow with overtime spread-over (kept as a warning, not a block). */
export const DAY_SPREAD_MAX = 12;

export type Person = { id: string; name: string; weekly_off: number[]; roles: string[]; max_week_hours: number; doj?: string | null; dol?: string | null };
export type Ctx = {
  shifts: { id: string; employee_id: string | null; starts: number; ends: number; break_min: number }[];   // other planned shifts (not cancelled)
  leave: { employee_id: string; from: string; to: string; half?: boolean }[];
  holidays: string[];
  roster?: { employee_id: string; date: string; off: boolean }[];   // HR roster for the day (overrides the weekly off)
  bookings?: { employee_id: string; starts: number; ends: number }[];   // appointments
};
export type Conflict = { kind: 'overlap' | 'leave' | 'holiday' | 'weekly_off' | 'appointment' | 'week_hours' | 'spread' | 'not_employed' | 'role'; text: string; hard: boolean };

/** The week (Monday first) a time falls in, as its Monday date in India. */
export const weekOf = (ms: number) => { const d = istDate(ms); return addDays(d, -((dowOf(d) + 6) % 7)); };

/** What is wrong with giving this shift to this person. Hard problems stop auto-planning and publishing; soft ones warn. */
export function conflicts(p: Person, sh: { id?: string | null; starts: number; ends: number; break_min: number; role_id?: string | null }, c: Ctx): Conflict[] {
  const out: Conflict[] = []; const d = istDate(sh.starts); const mine = c.shifts.filter(x => x.employee_id === p.id && x.id !== sh.id);
  if ((p.doj && d < p.doj) || (p.dol && d > p.dol)) out.push({ kind: 'not_employed', text: `${p.name} is not employed on ${d}`, hard: true });
  const o = mine.find(x => overlaps([sh.starts, sh.ends], [x.starts, x.ends])); if (o) out.push({ kind: 'overlap', text: `${p.name} already has a shift at that time`, hard: true });
  const lv = c.leave.find(l => l.employee_id === p.id && l.from <= d && l.to >= d); if (lv) out.push({ kind: 'leave', text: `${p.name} is on approved leave`, hard: !lv.half });
  if (c.holidays.includes(d)) out.push({ kind: 'holiday', text: `${d} is a holiday`, hard: false });
  const ro = c.roster?.find(r => r.employee_id === p.id && r.date === d);
  if (ro ? ro.off : p.weekly_off.includes(dowOf(d))) out.push({ kind: 'weekly_off', text: `${d} is ${p.name}'s weekly off`, hard: false });
  if (c.bookings?.some(b => b.employee_id === p.id && overlaps([sh.starts, sh.ends], [b.starts, b.ends]))) out.push({ kind: 'appointment', text: `${p.name} has appointments booked then`, hard: true });
  const wk = weekOf(sh.starts); const h = shiftHours(sh.starts, sh.ends, sh.break_min);
  const week = mine.filter(x => weekOf(x.starts) === wk).reduce((a, x) => a + shiftHours(x.starts, x.ends, x.break_min), 0);
  if (week + h > p.max_week_hours + 1e-9) out.push({ kind: 'week_hours', text: `${p.name} would work ${Math.round((week + h) * 10) / 10} hours that week (limit ${p.max_week_hours})`, hard: true });
  const day = mine.filter(x => istDate(x.starts) === d); if (day.length) {
    const first = Math.min(sh.starts, ...day.map(x => x.starts)), last = Math.max(sh.ends, ...day.map(x => x.ends));
    if ((last - first) / 3600000 > DAY_SPREAD_MAX) out.push({ kind: 'spread', text: `${p.name}'s day would spread over more than ${DAY_SPREAD_MAX} hours`, hard: false });
  }
  if (sh.role_id && !p.roles.includes(sh.role_id)) out.push({ kind: 'role', text: `${p.name} is not set up for this role`, hard: false });
  return out;
}

/** Fills open shifts: for each (earliest first) the free person with the role and the fewest hours that week; nobody gets a hard conflict.
 *  Returns shift id -> person id for those it could fill. Soft problems (weekly off, holiday) are avoided when someone else is free. */
export function autoPlan(open: { id: string; starts: number; ends: number; break_min: number; role_id: string | null }[], people: Person[], c: Ctx) {
  const ctx: Ctx = { ...c, shifts: [...c.shifts] }; const out: Record<string, string> = {};
  for (const sh of [...open].sort((a, b) => a.starts - b.starts)) {
    const wk = weekOf(sh.starts);
    const cands = people.filter(p => !sh.role_id || p.roles.includes(sh.role_id)).map(p => {
      const cf = conflicts(p, sh, ctx);
      const hours = ctx.shifts.filter(x => x.employee_id === p.id && weekOf(x.starts) === wk).reduce((a, x) => a + shiftHours(x.starts, x.ends, x.break_min), 0);
      return { p, hard: cf.some(x => x.hard), soft: cf.filter(x => !x.hard).length, hours };
    }).filter(x => !x.hard).sort((a, b) => a.soft - b.soft || a.hours - b.hours || a.p.name.localeCompare(b.p.name));
    if (!cands.length) continue;
    out[sh.id] = cands[0].p.id; ctx.shifts.push({ id: sh.id, employee_id: cands[0].p.id, starts: sh.starts, ends: sh.ends, break_min: sh.break_min });
  }
  return out;
}

/** Planned hours against capacity (max week hours, less leave days at 8 hours) as a percentage. */
export const utilisation = (planned: number, capacity: number) => capacity > 0 ? Math.round(planned * 1000 / capacity) / 10 : null;
export const spanOf = (a: Iv) => (a[1] - a[0]) / 3600000;
