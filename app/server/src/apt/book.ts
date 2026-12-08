// APT-06 Front desk: free slots, calendar by staff and resource, book (phone and walk-in), move, check-in, done, no-show,
// cancel, send messages again, GST invoice of a done appointment, dashboard and reports. Bookings from the public page
// use makeBooking() too (pub.ts).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { cpBooks } from '../cportal/books.ts';
import { type AptType, aptSettings, isUuid, manageToken, nextNumber, placeFor, slotsFor, typeOf } from './common.ts';
import { addDays, at, checkAnswers, isDate, isTime, istDate } from './core.ts';
import { manageLink, notify, tellStaff } from './notify.ts';
import type { AptPay } from './pay.ts';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const cleanPhone = (v: unknown) => { const d = String(v ?? '').replace(/[^\d+]/g, ''); if (!d) return null; const ten = d.replace(/\D/g, '');
  if (ten.length === 10 && /^[6-9]/.test(ten)) return '+91' + ten; if (ten.length === 12 && ten.startsWith('91')) return '+' + ten; if (d.startsWith('+') && ten.length >= 8 && ten.length <= 15) return '+' + ten;
  throw new Bad('Give a valid mobile number (10 digits)'); };

/** Makes a booking after checking the time is free. Returns the new row. */
export async function makeBooking(db: pg.Pool, c: string, t: AptType, b: any, o: { source: 'page' | 'desk'; by: string | null }) {
  if (!t.active) throw new Bad('This appointment is not taken now', 409);
  if (!isDate(b.date) || !isTime(b.time)) throw new Bad('Choose the date and time');
  const name = str(b.name, 100); if (!name) throw new Bad('Give the name');
  const phone = cleanPhone(b.phone); const email = str(b.email, 120).toLowerCase() || null; if (email && !EMAIL.test(email)) throw new Bad('That e-mail address does not look right');
  if (o.source === 'page' && !phone && !email) throw new Bad('Give a mobile number or e-mail so we can confirm');
  const seats = b.seats === '' || b.seats == null ? 1 : Number(b.seats); if (!Number.isInteger(seats) || seats < 1 || seats > t.seats) throw new Bad(t.seats > 1 ? `Seats: 1 to ${t.seats}` : 'One person per booking');
  const ans = checkAnswers(t.questions ?? [], b.answers ?? {}); if ('error' in ans) throw new Bad(ans.error!);
  const ledger = isUuid(b.ledger_id) ? (await db.query(`select id from ledger where id = $1 and company_id = $2`, [b.ledger_id, c])).rows[0]?.id ?? null : null;
  const starts = at(b.date, b.time);
  const staff = isUuid(b.employee_id) ? b.employee_id : null; if (staff && !t.staff.includes(staff)) throw new Bad('That person does not give this appointment');
  // one booking at a time per person and resource: lock the company's bookings while checking and saving
  const client = await db.connect();
  try {
    await client.query('begin'); await client.query(`select pg_advisory_xact_lock(hashtext('apt:' || $1::text))`, [c]);
    const p = await placeFor(client, c, t, starts, { staff, seats, desk: o.source === 'desk' });
    const price = Math.round(t.price * seats * 100) / 100;
    const payStatus = price > 0 && t.pay_mode !== 'none' && o.source === 'page' ? 'due' : 'none';
    let row: any = null;
    for (let k = 0; k < 5 && !row; k++) {
      const number = await nextNumber(client, c);
      row = (await client.query(`insert into apt_booking (company_id, number, type_id, employee_id, resource_id, starts, ends, seats, name, phone, email, ledger_id, answers, notes, source, price, pay_status, created_by)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) on conflict (company_id, number) do nothing returning *`,
        [c, number, t.id, p.employee_id, p.resource_id, new Date(starts), new Date(p.ends), seats, name, phone, email, ledger, JSON.stringify(ans.answers), str(b.notes, 1000) || null, o.source, price, payStatus, o.by])).rows[0];
    }
    if (!row) throw new Bad('Could not number the booking', 409);
    await client.query(`insert into audit_log (tenant_id, company_id, user_id, entity, entity_id, action, after) values ((select tenant_id from company where id = $1),$1,$2,'apt_booking',$3,'insert',$4)`, [c, o.by, row.id, JSON.stringify({ number: row.number, type: t.code, starts: b.date + ' ' + b.time, source: o.source })]);
    await client.query('commit'); return row;
  } catch (e) { await client.query('rollback'); throw e; } finally { client.release(); }
}

/** Moves a booking to a new time (and person), checking it is free. */
export async function moveBooking(db: pg.Pool, c: string, id: string, b: any, desk: boolean) {
  const old = (await db.query(`select * from apt_booking where id = $1 and company_id = $2`, [id, c])).rows[0]; if (!old) throw new Bad('No booking like that', 404);
  if (old.status !== 'booked') throw new Bad('Only a booking still to come can be moved', 409);
  if (!isDate(b.date) || !isTime(b.time)) throw new Bad('Choose the new date and time');
  const t = await typeOf(db, c, old.type_id); const starts = at(b.date, b.time);
  const staff = isUuid(b.employee_id) ? b.employee_id : desk ? null : old.employee_id;
  const client = await db.connect();
  try {
    await client.query('begin'); await client.query(`select pg_advisory_xact_lock(hashtext('apt:' || $1::text))`, [c]);
    let p; try { p = await placeFor(client, c, t, starts, { staff, seats: old.seats, skip: id, desk }); }
    catch (e) { if (staff && !isUuid(b.employee_id) && !desk) p = await placeFor(client, c, t, starts, { staff: null, seats: old.seats, skip: id, desk }); else throw e; }
    await client.query(`update apt_booking set starts = $2, ends = $3, employee_id = $4, resource_id = $5, moved_count = moved_count + 1 where id = $1`, [id, new Date(starts), new Date(p.ends), p.employee_id, p.resource_id]);
    await client.query(`delete from apt_notice where booking_id = $1 and kind = 'reminder'`, [id]);   // reminders run again for the new time
    await client.query('commit');
  } catch (e) { await client.query('rollback'); throw e; } finally { client.release(); }
  return old;
}

export function registerAptBook(app: FastifyInstance, db: pg.Pool, P: AptPay) {
  const edit = (req: any) => mustEdit(req, 'sales');
  const B = cpBooks(app, db);
  const one = async (c: string, id: unknown) => { const r = isUuid(id) ? (await db.query(`select b.*, b.price::float price, t.name type_name, t.code type_code, t.color, t.gst_rate::float gst_rate, e.name staff, r.name resource, l.name ledger,
      to_char(b.starts at time zone 'Asia/Kolkata','YYYY-MM-DD') date, to_char(b.starts at time zone 'Asia/Kolkata','HH24:MI') time, to_char(b.ends at time zone 'Asia/Kolkata','HH24:MI') end_time,
      rv.number receipt_no, iv.number invoice_no
    from apt_booking b join apt_type t on t.id = b.type_id left join employee e on e.id = b.employee_id left join apt_resource r on r.id = b.resource_id left join ledger l on l.id = b.ledger_id
      left join voucher rv on rv.id = b.receipt_id left join voucher iv on iv.id = b.invoice_id where b.id = $1 and b.company_id = $2`, [id, c])).rows[0] : null;
    if (!r) throw new Bad('No booking like that', 404); return r; };

  app.get('/api/apt/slots', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const t = await typeOf(db, c, q.type);
    if (!isDate(q.date)) throw new Bad('Give the date');
    return slotsFor(db, c, t, q.date, { staff: isUuid(q.staff) ? q.staff : null, skip: isUuid(q.skip) ? q.skip : null, desk: true, seats: Number(q.seats) || 1 }); }));

  app.get('/api/apt/calendar', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    const from = isDate(q.from) ? q.from : todayIst(); const days = Math.min(Math.max(Number(q.days) || 1, 1), 7); const to = addDays(from, days);
    const bookings = (await db.query(`select b.id, b.number, b.status, b.name, b.phone, b.seats, b.pay_status, b.employee_id, b.resource_id, t.name type_name, t.color, e.name staff, r.name resource,
        to_char(b.starts at time zone 'Asia/Kolkata','YYYY-MM-DD') date, to_char(b.starts at time zone 'Asia/Kolkata','HH24:MI') time, to_char(b.ends at time zone 'Asia/Kolkata','HH24:MI') end_time
      from apt_booking b join apt_type t on t.id = b.type_id left join employee e on e.id = b.employee_id left join apt_resource r on r.id = b.resource_id
      where b.company_id = $1 and b.starts >= $2 and b.starts < $3 and ($4::uuid is null or b.employee_id = $4) and ($5::uuid is null or b.resource_id = $5) and ($6 or b.status <> 'cancelled') order by b.starts, e.name`,
      [c, new Date(at(from, '00:00')), new Date(at(to, '00:00')), isUuid(q.staff) ? q.staff : null, isUuid(q.resource) ? q.resource : null, q.cancelled === '1'])).rows;
    const blocks = (await db.query(`select b.id, b.employee_id, b.resource_id, e.name staff, r.name resource, b.reason, to_char(b.starts at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') starts, to_char(b.ends at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') ends
      from apt_block b left join employee e on e.id = b.employee_id left join apt_resource r on r.id = b.resource_id where b.company_id = $1 and b.starts < $3 and b.ends > $2 order by b.starts`, [c, new Date(at(from, '00:00')), new Date(at(to, '00:00'))])).rows;
    const leave = (await db.query(`select e.name staff, l.employee_id, l.from_date::text f, l.to_date::text t from leave_request l join employee e on e.id = l.employee_id where l.company_id = $1 and l.status = 'approved' and l.to_date >= $2 and l.from_date < $3
        and exists (select 1 from apt_type_staff x where x.employee_id = l.employee_id)`, [c, from, to])).rows;
    const holidays = (await db.query(`select date::text date, name from holiday where company_id = $1 and date >= $2 and date < $3`, [c, from, to])).rows;
    return { from, days, bookings, blocks, leave, holidays }; }));

  app.get('/api/apt/bookings', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    const st = ['booked', 'checked_in', 'done', 'no_show', 'cancelled'].includes(q.status) ? q.status : null; const pay = ['due', 'paid', 'posted', 'failed'].includes(q.pay) ? q.pay : null;
    const from = isDate(q.from) ? q.from : addDays(todayIst(), -30), to = isDate(q.to) ? q.to : addDays(todayIst(), 60); const s = str(q.q, 60);
    return (await db.query(`select b.id, b.number, b.status, b.name, b.phone, b.email, b.seats, b.price::float price, b.pay_status, b.source, t.name type_name, t.color, e.name staff, r.name resource,
        to_char(b.starts at time zone 'Asia/Kolkata','YYYY-MM-DD') date, to_char(b.starts at time zone 'Asia/Kolkata','HH24:MI') time, b.invoice_id is not null invoiced
      from apt_booking b join apt_type t on t.id = b.type_id left join employee e on e.id = b.employee_id left join apt_resource r on r.id = b.resource_id
      where b.company_id = $1 and b.starts >= $2 and b.starts < $3 and ($4::text is null or b.status = $4) and ($5::text is null or b.pay_status = $5)
        and ($6 = '' or b.number ilike '%'||$6||'%' or b.name ilike '%'||$6||'%' or coalesce(b.phone,'') ilike '%'||$6||'%' or coalesce(b.email,'') ilike '%'||$6||'%')
        and ($7::uuid is null or b.type_id = $7) and ($8::uuid is null or b.employee_id = $8) order by b.starts desc limit 1000`,
      [c, new Date(at(from, '00:00')), new Date(at(addDays(to, 1), '00:00')), st, pay, s, isUuid(q.type) ? q.type : null, isUuid(q.staff) ? q.staff : null])).rows; }));

  app.get('/api/apt/bookings/:id', h(async (req) => { const c = companyOf(req); const b = await one(c, req.params.id);
    const notices = (await db.query(`select kind, hours, channel, status, error, to_char(at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at from apt_notice where booking_id = $1 and coalesce(error,'') <> 'claimed' order by at desc`, [b.id])).rows;
    const S = await aptSettings(db, c);
    return { ...b, notices, link: manageLink(b.id, S.site_url), token: manageToken(b.id) }; }));

  app.post('/api/apt/bookings', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {}; const t = await typeOf(db, c, b.type_id);
    const row = await makeBooking(db, c, t, b, { source: 'desk', by: req.user.id });
    if (b.notify !== false) { await notify(db, row.id, 'confirm', { by: req.user.id }).catch(() => null); await tellStaff(db, row.id, 'confirm').catch(() => null); }
    return { id: row.id, number: row.number }; }));

  app.post('/api/apt/bookings/:id/move', h(async (req) => { edit(req); const c = companyOf(req); const b = await one(c, req.params.id);
    await moveBooking(db, c, b.id, req.body || {}, true);
    await audit(db, req, 'apt_booking', b.id, 'update', { starts: `${b.date} ${b.time}`, staff: b.employee_id }, { starts: `${req.body.date} ${req.body.time}`, staff: req.body.employee_id ?? null });
    if (req.body?.notify !== false) { await notify(db, b.id, 'moved', { by: req.user.id }).catch(() => null); await tellStaff(db, b.id, 'moved').catch(() => null); }
    return { ok: true }; }));

  const NEXT: Record<string, string[]> = { booked: ['checked_in', 'done', 'no_show', 'cancelled'], checked_in: ['done', 'no_show', 'booked'], done: ['checked_in'], no_show: ['booked'], cancelled: [] };
  app.post('/api/apt/bookings/:id/status', h(async (req) => { edit(req); const c = companyOf(req); const b = await one(c, req.params.id); const to = String(req.body?.status || '');
    if (!NEXT[b.status]?.includes(to)) throw new Bad(`A ${b.status.replace('_', ' ')} booking cannot become ${to.replace('_', ' ')}`, 409);
    if (to === 'cancelled' && !str(req.body?.reason, 200)) throw new Bad('Give the reason for cancelling');
    if (b.status === 'done' && b.invoice_id) throw new Bad('It is invoiced; cancel the invoice first', 409);
    if (['checked_in', 'done', 'no_show'].includes(to) && Date.parse(b.starts) > Date.now() + 12 * 3600000) throw new Bad('That is for a later day; it cannot be marked yet', 409);
    await db.query(`update apt_booking set status = $2, cancel_reason = case when $2 = 'cancelled' then $3 else cancel_reason end where id = $1`, [b.id, to, str(req.body?.reason, 200) || null]);
    await audit(db, req, 'apt_booking', b.id, 'update', { status: b.status }, { status: to });
    if (to === 'cancelled' && req.body?.notify !== false) { await notify(db, b.id, 'cancelled', { by: req.user.id }).catch(() => null); await tellStaff(db, b.id, 'cancelled').catch(() => null); }
    return { ok: true }; }));

  app.post('/api/apt/bookings/:id/notify', h(async (req) => { edit(req); const c = companyOf(req); const b = await one(c, req.params.id);
    const kind = ['confirm', 'reminder', 'moved', 'cancelled'].includes(req.body?.kind) ? req.body.kind : b.status === 'cancelled' ? 'cancelled' : 'confirm';
    const r = await notify(db, b.id, kind, { by: req.user.id }); if (!r.length) throw new Bad('Nothing to send: no mobile or e-mail, or both channels are off in Appointment Settings', 409);
    return { sent: r }; }));

  app.post('/api/apt/bookings/:id/post-receipt', h(async (req) => { mustEdit(req); const c = companyOf(req); const b = await one(c, req.params.id);
    if (b.pay_status !== 'paid') throw new Bad('Only a paid booking whose receipt is not posted', 409);
    const v = await P.postReceipt(b.id); if (!v) throw new Bad((await one(c, b.id)).pay_error || 'Receipt not posted', 409); return v; }));

  // GST invoice of a done appointment: the type's service item (made with its SAC and GST the first time), seats × price
  app.post('/api/apt/bookings/:id/invoice', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b = await one(c, req.params.id);
    if (!['done', 'checked_in'].includes(b.status)) throw new Bad('Mark it checked in or done first', 409); if (b.invoice_id) throw new Bad(`Already invoiced (${b.invoice_no})`, 409);
    if (!(b.price > 0)) throw new Bad('This appointment has no price', 409);
    const t = await typeOf(db, c, b.type_id); const as = B.asReq(req);
    const party = await P.ledgerFor(c, b, as);
    let item = t.item_id && (await db.query(`select 1 from item where id = $1 and company_id = $2`, [t.item_id, c])).rowCount ? t.item_id : null;
    if (!item) { const name = `${t.name} (appointment)`.slice(0, 120);
      item = (await db.query(`select id from item where company_id = $1 and lower(name) = lower($2)`, [c, name])).rows[0]?.id
        ?? (await B.call(as, 'POST', '/api/items', { name, is_service: true, hsn: t.sac, uqc: 'OTH', gst_rate: t.gst_rate })).id;
      await db.query(`update apt_type set item_id = $2 where id = $1`, [t.id, item]); }
    const date = istDate(Date.parse(b.starts)) < todayIst() ? todayIst() : istDate(Date.parse(b.starts));
    const v = await B.call(as, 'POST', '/api/invoices', { kind: 'sales', date, party_id: party, lines: [{ item_id: item, qty: b.seats, rate: t.price, description: `${t.name} on ${b.date.split('-').reverse().join('-')} ${b.time} (${b.number})` }], narration: `Appointment ${b.number}` });
    await db.query(`update apt_booking set invoice_id = $2 where id = $1`, [b.id, v.id]);
    await audit(db, req, 'apt_booking', b.id, 'update', null, { invoice: v.number }); return { id: v.id, number: v.number }; }));

  // ---------- dashboard and reports ----------
  app.get('/api/apt/dashboard', h(async (req) => { const c = companyOf(req); const d = todayIst(); const S = await aptSettings(db, c);
    const t0 = new Date(at(d, '00:00')), t1 = new Date(at(addDays(d, 1), '00:00')), w1 = new Date(at(addDays(d, 7), '00:00'));
    const k = (await db.query(`select count(*) filter (where starts >= $2 and starts < $3 and status <> 'cancelled')::int today,
        count(*) filter (where starts >= $2 and starts < $3 and status = 'checked_in')::int waiting,
        count(*) filter (where starts >= $3 and starts < $4 and status = 'booked')::int week,
        count(*) filter (where pay_status = 'due' and status = 'booked')::int pay_due,
        count(*) filter (where pay_status = 'paid')::int to_post,
        count(*) filter (where status = 'done' and invoice_id is null and price > 0)::int to_bill,
        count(*) filter (where created_at >= now() - interval '7 days' and source = 'page')::int online_7d
      from apt_booking where company_id = $1`, [c, t0, t1, w1])).rows[0];
    const list = (await db.query(`select b.id, b.number, b.status, b.name, b.phone, b.pay_status, t.name type_name, t.color, e.name staff, r.name resource, to_char(b.starts at time zone 'Asia/Kolkata','HH24:MI') time
      from apt_booking b join apt_type t on t.id = b.type_id left join employee e on e.id = b.employee_id left join apt_resource r on r.id = b.resource_id
      where b.company_id = $1 and b.starts >= $2 and b.starts < $3 and b.status <> 'cancelled' order by b.starts`, [c, t0, t1])).rows;
    const types = (await db.query(`select count(*)::int n from apt_type where company_id = $1 and active`, [c])).rows[0].n;
    return { ...k, today_list: list, types, page_key: S.page_key, page_on: S.page_on }; }));

  app.get('/api/apt/reports', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    const from = isDate(q.from) ? q.from : addDays(todayIst(), -30), to = isDate(q.to) ? q.to : todayIst();
    const a = new Date(at(from, '00:00')), z = new Date(at(addDays(to, 1), '00:00'));
    const sum = `count(*)::int bookings, count(*) filter (where status = 'done')::int done, count(*) filter (where status = 'no_show')::int no_show, count(*) filter (where status = 'cancelled')::int cancelled,
      count(*) filter (where source = 'page')::int online, coalesce(sum(price) filter (where status in ('done','checked_in')), 0)::float value, coalesce(sum(price) filter (where pay_status in ('paid','posted')), 0)::float paid_online,
      coalesce(sum(extract(epoch from ends - starts) / 3600) filter (where status <> 'cancelled'), 0)::float hours`;
    const total = (await db.query(`select ${sum} from apt_booking where company_id = $1 and starts >= $2 and starts < $3`, [c, a, z])).rows[0];
    const byType = (await db.query(`select t.name, ${sum.replace(/\b(status|source|price|pay_status|ends|starts)\b/g, 'b.$1')} from apt_booking b join apt_type t on t.id = b.type_id where b.company_id = $1 and b.starts >= $2 and b.starts < $3 group by t.name order by 2 desc`, [c, a, z])).rows;
    const byStaff = (await db.query(`select coalesce(e.name, '(none)') name, ${sum.replace(/\b(status|source|price|pay_status|ends|starts)\b/g, 'b.$1')} from apt_booking b left join employee e on e.id = b.employee_id where b.company_id = $1 and b.starts >= $2 and b.starts < $3 group by e.name order by 2 desc`, [c, a, z])).rows;
    const byDay = (await db.query(`select to_char(starts at time zone 'Asia/Kolkata','YYYY-MM-DD') as day, count(*) filter (where status <> 'cancelled')::int n from apt_booking where company_id = $1 and starts >= $2 and starts < $3 group by 1 order by 1`, [c, a, z])).rows;
    const pct = (x: number, n: number) => n ? Math.round(x * 1000 / n) / 10 : null;
    const kept = total.bookings - total.cancelled;
    return { from, to, total: { ...total, no_show_pct: pct(total.no_show, kept), online_pct: pct(total.online, total.bookings) }, byType, byStaff, byDay }; }));
}
