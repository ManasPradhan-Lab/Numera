// Appointments: settings, types, and the availability engine over the database. Availability uses the module's own weekly
// hours and blocks, and HRMS (weekly off, roster, shift, approved leave, holidays) and Staff Planning shifts when present.
import type pg from 'pg';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Bad } from '../routes/common.ts';
import { type Busy, type Iv, addDays, at, busyOf, chooseStaff, dowOf, freeStarts, istDate, istTime, overlaps, plain, windowsFor } from './core.ts';

type Db = pg.Pool | pg.PoolClient;
const MIN = 60000;
export const isUuid = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f-]{36}$/i.test(s);

export async function aptSettings(db: Db, c: string) {
  await db.query(`insert into apt_setting (company_id, page_key) values ($1,$2) on conflict (company_id) do nothing`, [c, randomBytes(9).toString('base64url')]);
  const s = (await db.query(`select *, to_char(day_from,'HH24:MI') day_from, to_char(day_to,'HH24:MI') day_to from apt_setting where company_id = $1`, [c])).rows[0];
  return s as { company_id: string; page_key: string; page_on: boolean; title: string | null; intro: string | null; slot_step: number; day_from: string; day_to: string; remind_hours: number[]; cancel_hours: number; site_url: string | null; wa_on: boolean; mail_on: boolean; tell_staff: boolean };
}

export type AptType = { id: string; company_id: string; code: string; name: string; description: string | null; duration_min: number; buffer_before: number; buffer_after: number; price: number; gst_rate: number; sac: string; item_id: string | null;
  pay_mode: 'none' | 'optional' | 'required'; location: string; location_note: string | null; seats: number; assign: 'pick' | 'round_robin' | 'least_busy'; notice_hours: number; ahead_days: number; questions: any[]; color: string; on_page: boolean; active: boolean; staff: string[]; resources: string[] };
export async function typeOf(db: Db, c: string, id: unknown): Promise<AptType> {
  const t = isUuid(id) ? (await db.query(`select t.*, t.price::float price, t.gst_rate::float gst_rate,
      coalesce((select array_agg(s.employee_id) from apt_type_staff s join employee e on e.id = s.employee_id where s.type_id = t.id and e.dol is null), '{}') staff,
      coalesce((select array_agg(r.resource_id) from apt_type_resource r join apt_resource x on x.id = r.resource_id where r.type_id = t.id and x.active), '{}') resources
    from apt_type t where t.id = $1 and t.company_id = $2`, [id, c])).rows[0] : null;
  if (!t) throw new Bad('No appointment type like that', 404); return t;
}

/** Busy times per person and per resource over a span, from bookings (with their buffers), blocks and planned shifts. */
async function busyMap(db: Db, c: string, people: string[], resources: string[], from: number, to: number, skipBooking: string | null) {
  const per = new Map<string, Busy[]>(); const add = (k: string, b: Busy) => { const a = per.get(k); if (a) a.push(b); else per.set(k, [b]); };
  const f = new Date(from - 86400000), t = new Date(to + 86400000);
  const bk = (await db.query(`select b.id, b.type_id, b.employee_id, b.resource_id, b.seats, extract(epoch from b.starts)*1000 s, extract(epoch from b.ends)*1000 e, t.buffer_before, t.buffer_after
      from apt_booking b join apt_type t on t.id = b.type_id where b.company_id = $1 and b.status <> 'cancelled' and b.starts < $3 and b.ends > $2 and ($4::uuid is null or b.id <> $4)`, [c, f, t, skipBooking])).rows;
  const bl = (await db.query(`select employee_id, resource_id, extract(epoch from starts)*1000 s, extract(epoch from ends)*1000 e from apt_block where company_id = $1 and starts < $3 and ends > $2`, [c, f, t])).rows;
  for (const x of bl) add(x.employee_id ?? 'r:' + x.resource_id, plain(+x.s, +x.e));
  const sh = people.length ? (await db.query(`select employee_id, work_kind, extract(epoch from starts)*1000 s, extract(epoch from ends)*1000 e from pln_shift
      where company_id = $1 and status <> 'cancelled' and employee_id = any($4) and starts < $3 and ends > $2`, [c, f, t, people])).rows : [];
  const desk = new Map<string, Iv[]>();
  for (const x of sh) { if (x.work_kind === 'appointments') { const a = desk.get(x.employee_id) ?? []; a.push([+x.s, +x.e]); desk.set(x.employee_id, a); } else add(x.employee_id, plain(+x.s, +x.e)); }
  return { per, desk, bookings: bk.map((b: any) => ({ ...b, s: +b.s, e: +b.e })) as { id: string; type_id: string; employee_id: string | null; resource_id: string | null; seats: number; s: number; e: number; buffer_before: number; buffer_after: number }[], resources };
}

/** HRMS facts for people on the dates: weekly off, own hours, roster, shift, approved leave and holidays. */
async function dayFactsFor(db: Db, c: string, people: string[], dates: string[]) {
  const S = await aptSettings(db, c);
  const emps = (await db.query(`select e.id, e.name, e.weekly_off, e.doj::text doj, e.dol::text dol, to_char(s.starts,'HH24:MI') s_from, to_char(s.ends,'HH24:MI') s_to from employee e left join shift s on s.id = e.shift_id where e.id = any($1) and e.company_id = $2`, [people, c])).rows;
  const hours = (await db.query(`select employee_id, dow, to_char(starts,'HH24:MI') starts, to_char(ends,'HH24:MI') ends from apt_hours where employee_id = any($1) order by starts`, [people])).rows;
  const ros = (await db.query(`select r.employee_id, r.date::text date, to_char(s.starts,'HH24:MI') s_from, to_char(s.ends,'HH24:MI') s_to, r.shift_id from roster r left join shift s on s.id = r.shift_id where r.employee_id = any($1) and r.date = any($2::date[])`, [people, dates])).rows;
  const hol = new Set((await db.query(`select date::text d from holiday where company_id = $1 and date = any($2::date[])`, [c, dates])).rows.map((r: any) => r.d));
  const lv = (await db.query(`select employee_id, from_date::text f, to_date::text t from leave_request where company_id = $1 and status = 'approved' and employee_id = any($2) and to_date >= $3::date and from_date <= $4::date`, [c, people, dates[0], dates[dates.length - 1]])).rows;
  return { S, emps, hours, ros, hol, lv };
}

export type Slot = { time: string; starts: number; staff: { id: string; name: string; seats_left: number }[] };

/** Free slots of a type on a date (India). staff: only this person. skip: a booking being moved. Desk bookings may ignore notice and window. */
export async function slotsFor(db: Db, c: string, t: AptType, date: string, o: { staff?: string | null; skip?: string | null; seats?: number; desk?: boolean; now?: number } = {}): Promise<Slot[]> {
  const people = o.staff ? t.staff.filter(x => x === o.staff) : t.staff; if (!people.length) return [];
  const now = o.now ?? Date.now();
  const earliest = o.desk ? 0 : now + t.notice_hours * 3600000, latest = o.desk ? Infinity : at(addDays(istDate(now), t.ahead_days), '23:59');
  const day0 = at(date, '00:00'), day1 = at(addDays(date, 1), '00:00');
  const F = await dayFactsFor(db, c, people, [date]);
  const B = await busyMap(db, c, people, t.resources, day0, day1, o.skip ?? null);
  const need = o.seats ?? 1;
  const res = (await db.query(`select id, capacity from apt_resource where id = any($1)`, [t.resources])).rows as { id: string; capacity: number }[];
  const out = new Map<number, Slot['staff']>();
  for (const e of F.emps) {
    if (e.doj > date || (e.dol && e.dol < date)) continue;
    const own = F.hours.filter((h: any) => h.employee_id === e.id); const r = F.ros.find((x: any) => x.employee_id === e.id);
    const windows = windowsFor({ date, weeklyOff: e.weekly_off ?? [0], holiday: F.hol.has(date), leave: F.lv.some((l: any) => l.employee_id === e.id && l.f <= date && l.t >= date),
      hours: own.filter((h: any) => h.dow === dowOf(date)), hasOwnHours: own.length > 0, roster: r ? { off: !r.shift_id, starts: r.s_from, ends: r.s_to } : null,
      shift: e.s_from ? { starts: e.s_from, ends: e.s_to } : null, dayFrom: F.S.day_from, dayTo: F.S.day_to, deskShifts: (B.desk.get(e.id) ?? []).filter(d => overlaps(d, [day0, day1])) });
    if (!windows.length) continue;
    const mineBk = B.bookings.filter(b => b.employee_id === e.id);
    // a group session of this type at a start with seats left can take more people
    const groups = t.seats > 1 ? mineBk.filter(b => b.type_id === t.id) : [];
    const busy: Busy[] = [...(B.per.get(e.id) ?? []), ...mineBk.filter(b => !groups.includes(b)).map(b => busyOf(b.s, b.e, b.buffer_before, b.buffer_after))];
    const groupBusy = groups.map(b => busyOf(b.s, b.e, b.buffer_before, b.buffer_after));
    const starts = freeStarts({ windows, busy: [...busy, ...groupBusy], dur: t.duration_min, before: t.buffer_before, after: t.buffer_after, step: F.S.slot_step, earliest, latest });
    // existing sessions of this group type with seats left (they are busy for everyone else, but open for more seats)
    const sessions = [...new Set(groups.map(b => b.s))].filter(s => s >= earliest && s <= latest && s >= day0 && s < day1
      && freeStarts({ windows, busy, dur: t.duration_min, before: t.buffer_before, after: t.buffer_after, step: 1, earliest: s, latest: s }).length);
    for (const s of [...starts, ...sessions]) {
      const taken = groups.filter(b => b.s === s).reduce((a, b) => a + b.seats, 0); const left = t.seats - taken; if (left < need) continue;
      if (t.resources.length && !resourceFree(res, B, s, s + t.duration_min * MIN, t.id, e.id)) continue;
      const a = out.get(s) ?? []; a.push({ id: e.id, name: e.name, seats_left: left }); out.set(s, a);
    }
  }
  return [...out.entries()].sort((a, b) => a[0] - b[0]).map(([s, staff]) => ({ time: istTime(s), starts: s, staff: staff.sort((a, b) => a.name.localeCompare(b.name)) }));
}

/** A resource of the type free from s to e (a group session of the same type and person shares its room). Returns its id or null. */
function resourceFree(res: { id: string; capacity: number }[], B: Awaited<ReturnType<typeof busyMap>>, s: number, e: number, type: string, emp: string) {
  for (const r of res) {
    if ((B.per.get('r:' + r.id) ?? []).some(x => overlaps([s, e], x.core))) continue;
    const same = B.bookings.find(b => b.resource_id === r.id && b.type_id === type && b.employee_id === emp && b.s === s); if (same) return r.id;
    const n = new Set(B.bookings.filter(b => b.resource_id === r.id && overlaps([s, e], [b.s, b.e])).map(b => `${b.type_id}|${b.employee_id}|${b.s}`)).size;
    if (n < r.capacity) return r.id;
  }
  return null;
}

/** The person and room for a booking at a start time, checked against the free slots. Throws when it is not free. */
export async function placeFor(db: Db, c: string, t: AptType, starts: number, o: { staff?: string | null; seats: number; skip?: string | null; desk?: boolean }) {
  const date = istDate(starts);
  const slots = await slotsFor(db, c, t, date, { staff: o.staff, seats: o.seats, skip: o.skip, desk: o.desk });
  const slot = slots.find(s => s.starts === starts);
  if (!slot) throw new Bad(o.staff ? 'That time is not free for this person. Pick another time' : 'That time is no longer free. Pick another time', 409);
  let emp = o.staff && slot.staff.some(x => x.id === o.staff) ? o.staff : null;
  if (!emp) {
    const ids = slot.staff.map(x => x.id);
    const st = (await db.query(`select e.id, e.name, (select extract(epoch from max(created_at))*1000 from apt_booking b where b.employee_id = e.id and b.type_id = $2) last,
        (select count(*)::int from apt_booking b where b.employee_id = e.id and b.status <> 'cancelled' and b.starts >= $3 and b.starts < $4) today from employee e where e.id = any($1)`,
      [ids, t.id, new Date(at(date, '00:00')), new Date(at(addDays(date, 1), '00:00'))])).rows;
    emp = chooseStaff(st.map((x: any) => ({ id: x.id, name: x.name, last: x.last == null ? null : +x.last, today: x.today })), t.assign === 'pick' ? 'least_busy' : t.assign);
  }
  let resource: string | null = null;
  if (t.resources.length) {
    const B = await busyMap(db, c, [emp!], t.resources, at(date, '00:00'), at(addDays(date, 1), '00:00'), o.skip ?? null);
    const res = (await db.query(`select id, capacity from apt_resource where id = any($1) order by name`, [t.resources])).rows;
    resource = resourceFree(res, B, starts, starts + t.duration_min * MIN, t.id, emp!);
    if (!resource) throw new Bad('No room or resource is free at that time', 409);
  }
  return { employee_id: emp!, resource_id: resource, ends: starts + t.duration_min * MIN };
}

/** Next number like APT/0001. */
export async function nextNumber(db: Db, c: string) {
  const r = (await db.query(`select coalesce(max(nullif(regexp_replace(number, '\\D', '', 'g'), '')::int), 0) + 1 n from apt_booking where company_id = $1`, [c])).rows[0].n;
  return 'APT/' + String(r).padStart(4, '0');
}

/** The customer's manage link token for a booking: its id and a signature from the server secret (nothing to store, can be sent again). */
const sig = (id: string) => createHmac('sha256', String(process.env.SESSION_SECRET || 'numera-local') + '|apt').update(id).digest('base64url').slice(0, 24);
export const manageToken = (id: string) => `${id}.${sig(id)}`;
/** The booking id of a manage token, or null when it is not genuine. */
export function tokenBooking(token: unknown) {
  const m = /^([0-9a-f-]{36})\.([A-Za-z0-9_-]{24})$/.exec(String(token ?? '')); if (!m) return null;
  const a = Buffer.from(sig(m[1])), b = Buffer.from(m[2]); return a.length === b.length && timingSafeEqual(a, b) ? m[1] : null;
}
