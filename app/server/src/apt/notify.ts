// APT-04 Confirmations, reminders and changes to customers on WhatsApp (the shared WhatsApp service) and e-mail (the
// company's own mail server), and a note to the staff member. Every attempt is logged in apt_notice. A reminder is sent once
// per mark (24 hours, 2 hours ...): the scheduler sweep calls aptSweep every few minutes.
import type pg from 'pg';
import { moduleOn } from '../lib/console.ts';
import { smtpSend } from '../routes/mail.ts';
import { waSend } from '../wa/service.ts';
import { aptSettings, manageToken } from './common.ts';
import { istDate, istTime, message, remindersDue } from './core.ts';

type Kind = 'confirm' | 'reminder' | 'moved' | 'cancelled';
const PLACE: Record<string, string> = { office: 'at our office', online: 'online', customer: 'at your place' };
export const manageLink = (id: string, site?: string | null) => `${(site || process.env.APP_URL || process.env.PUBLIC_URL || '').replace(/\/$/, '')}/#/my-booking/${manageToken(id)}`;

async function bookingFull(db: pg.Pool, id: string) {
  return (await db.query(`select b.*, extract(epoch from b.starts)*1000 s_ms, t.name type_name, t.location, t.location_note, e.name staff, e.phone staff_phone, e.email staff_email, c.name company
    from apt_booking b join apt_type t on t.id = b.type_id join company c on c.id = b.company_id left join employee e on e.id = b.employee_id where b.id = $1`, [id])).rows[0];
}

/** Sends one kind of message for a booking on the channels that are on and possible. */
export async function notify(db: pg.Pool, bookingId: string, kind: Kind, o: { hours?: number; by?: string | null } = {}) {
  const b = await bookingFull(db, bookingId); if (!b) return [];
  const c = b.company_id; const S = await aptSettings(db, c); const starts = +b.s_ms;
  const link = kind === 'cancelled' ? null : manageLink(b.id, S.site_url);
  const place = b.location_note || PLACE[b.location] || null;
  const text = message(kind, { name: b.name, type: b.type_name, starts, company: b.company, staff: b.staff, place, link, number: b.number });
  const out: { channel: string; status: string; error?: string }[] = [];
  const log = async (channel: 'whatsapp' | 'email', status: 'sent' | 'failed' | 'skipped', error?: string) => {
    out.push({ channel, status, error });
    await db.query(`insert into apt_notice (company_id, booking_id, kind, hours, channel, status, error) values ($1,$2,$3,$4,$5,$6,$7) on conflict do nothing`, [c, b.id, kind, o.hours ?? 0, channel, status, error?.slice(0, 300) ?? null]);
  };
  if (S.wa_on && b.phone) {
    if (!(await moduleOn(db, c, 'whatsapp'))) await log('whatsapp', 'skipped', 'WhatsApp module is off');
    else try {
      const d = istDate(starts);
      const r = await waSend(db, { company: c, to: b.phone, name: b.name, purpose: 'appointment', text, ledger_id: b.ledger_id, ref_table: 'apt_booking', ref_id: b.id, by: o.by ?? null,
        values: { name: b.name, what: b.type_name, when: `${d.slice(8, 10)}-${d.slice(5, 7)}-${d.slice(0, 4)} ${istTime(starts)}`, number: b.number, link: link ?? '' } });
      await log('whatsapp', r.status, r.error);
    } catch (e: any) { await log('whatsapp', 'skipped', String(e?.message || e)); }
  }
  if (S.mail_on && b.email) {
    const cfg = (await db.query('select * from mail_setting where company_id = $1', [c])).rows[0];
    if (!cfg) await log('email', 'skipped', 'Mail server not set up (Settings, Email Settings)');
    else try {
      const subject = { confirm: 'Booked', reminder: 'Reminder', moved: 'Moved', cancelled: 'Cancelled' }[kind] + `: ${b.type_name} on ${istDate(starts).split('-').reverse().join('-')} ${istTime(starts)}`;
      await smtpSend(cfg, { to: [b.email], subject, text } as any); await log('email', 'sent');
    } catch (e: any) { await log('email', 'failed', String(e?.message || e)); }
  }
  return out;
}

/** Tells the staff member of a new, moved or cancelled booking (WhatsApp to their mobile when on). */
export async function tellStaff(db: pg.Pool, bookingId: string, kind: Kind) {
  const b = await bookingFull(db, bookingId); if (!b?.staff_phone) return;
  const S = await aptSettings(db, b.company_id); if (!S.tell_staff || !S.wa_on || !(await moduleOn(db, b.company_id, 'whatsapp'))) return;
  const starts = +b.s_ms; const d = istDate(starts);
  const text = `${{ confirm: 'New booking', reminder: 'Coming up', moved: 'Booking moved', cancelled: 'Booking cancelled' }[kind]}: ${b.type_name} for ${b.name} on ${d.slice(8, 10)}-${d.slice(5, 7)} ${istTime(starts)} (${b.number}).`;
  try { const r = await waSend(db, { company: b.company_id, to: b.staff_phone, name: b.staff, purpose: 'appointment', text, employee_id: b.employee_id, ref_table: 'apt_booking', ref_id: b.id,
      values: { name: b.staff, what: `${b.type_name} for ${b.name}`, when: `${d.slice(8, 10)}-${d.slice(5, 7)} ${istTime(starts)}`, number: b.number, link: '' } });
    await db.query(`insert into apt_notice (company_id, booking_id, kind, channel, status, error) values ($1,$2,'staff','whatsapp',$3,$4)`, [b.company_id, b.id, r.status, r.error ?? null]);
  } catch { /* staff note is best effort */ }
}

/** Reminders now due for every company with the module on (or one company). Returns how many bookings were reminded. */
export async function aptSweep(db: pg.Pool, company?: string, now = Date.now()) {
  const rows = (await db.query(`select b.id, b.company_id, extract(epoch from b.starts)*1000 s, s.remind_hours,
      coalesce((select array_agg(distinct n.hours) from apt_notice n where n.booking_id = b.id and n.kind = 'reminder'), '{}') sent
    from apt_booking b join apt_setting s on s.company_id = b.company_id where b.status = 'booked' and b.starts > $1 and b.starts < $1::timestamptz + interval '8 days' and ($2::uuid is null or b.company_id = $2)`,
    [new Date(now), company ?? null])).rows;
  // a booking from the page that had to be paid and was not paid in 30 minutes frees its time
  await db.query(`update apt_booking b set status = 'cancelled', cancel_reason = 'Not paid within 30 minutes' from apt_type t where t.id = b.type_id and t.pay_mode = 'required' and b.source = 'page'
    and b.status = 'booked' and b.pay_status in ('due','failed') and b.created_at < $1::timestamptz - interval '30 minutes' and ($2::uuid is null or b.company_id = $2)`, [new Date(now), company ?? null]);
  const on = new Map<string, boolean>(); let n = 0;
  for (const r of rows) {
    if (!on.has(r.company_id)) on.set(r.company_id, await moduleOn(db, r.company_id, 'appointments')); if (!on.get(r.company_id)) continue;
    for (const h of remindersDue(+r.s, now, r.remind_hours ?? [], (r.sent ?? []).map(Number))) {
      // mark first so two sweeps never send twice
      const first = await db.query(`insert into apt_notice (company_id, booking_id, kind, hours, channel, status, error) values ($1,$2,'reminder',$3,'whatsapp','skipped','claimed') on conflict do nothing`, [r.company_id, r.id, h]);
      if (!first.rowCount) continue;
      await db.query(`delete from apt_notice where booking_id = $1 and kind = 'reminder' and hours = $2 and error = 'claimed'`, [r.id, h]);
      const res = await notify(db, r.id, 'reminder', { hours: h });
      if (!res.length) await db.query(`insert into apt_notice (company_id, booking_id, kind, hours, channel, status, error) values ($1,$2,'reminder',$3,'whatsapp','skipped','No mobile or e-mail, or both channels off') on conflict do nothing`, [r.company_id, r.id, h]);
      n++;
    }
  }
  return n;
}
