// APT-03 Public booking page (#/book/<key>) and the customer's manage link (#/my-booking/<token>): types, days with free
// times, book with questions, pay (APT-05), see, move or cancel within the cut-off. No sign-in; every call checks that the
// page is on and the Appointments module is on for the company. A honeypot field and per-mobile limits stop most spam.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, h, str } from '../routes/common.ts';
import { moduleOn } from '../lib/console.ts';
import { cpSettings } from '../cportal/core.ts';
import { manageToken, slotsFor, tokenBooking, typeOf } from './common.ts';
import { addDays, canChange, isDate, istDate, withGst } from './core.ts';
import { cleanPhone, makeBooking, moveBooking } from './book.ts';
import { notify, tellStaff } from './notify.ts';
import type { AptPay } from './pay.ts';

export const APT_PUB_OPEN = ['/api/apt-pub/p/:key', '/api/apt-pub/p/:key/days', '/api/apt-pub/p/:key/slots', '/api/apt-pub/p/:key/book',
  '/api/apt-pub/b/:token', '/api/apt-pub/b/:token/slots', '/api/apt-pub/b/:token/move', '/api/apt-pub/b/:token/cancel', '/api/apt-pub/b/:token/pay', '/api/apt-pub/b/:token/pay/test'];
const PLACE: Record<string, string> = { office: 'At our office', online: 'Online (link sent before the time)', customer: 'At your place' };

export function registerAptPub(app: FastifyInstance, db: pg.Pool, P: AptPay) {
  const page = async (key: unknown) => {
    const k = String(key || ''); if (!/^[A-Za-z0-9_-]{8,40}$/.test(k)) throw new Bad('This booking page is not open', 404);
    const s = (await db.query(`select s.company_id, s.page_on, s.title, s.intro, s.cancel_hours, c.name company from apt_setting s join company c on c.id = s.company_id where s.page_key = $1`, [k])).rows[0];
    if (!s || !s.page_on || !(await moduleOn(db, s.company_id, 'appointments'))) throw new Bad('This booking page is not open', 404); return s;
  };
  const pubType = async (c: string, id: unknown) => { const t = await typeOf(db, c, id); if (!t.active || !t.on_page || !t.staff.length) throw new Bad('This appointment cannot be booked online', 404); return t; };
  const booking = async (token: unknown) => {
    const id = tokenBooking(token); if (!id) throw new Bad('This link is not valid', 404);
    const b = (await db.query(`select b.*, b.price::float price, extract(epoch from b.starts)*1000 s_ms, t.name type_name, t.location, t.location_note, t.pay_mode, t.gst_rate::float gst_rate, e.name staff, c.name company,
        to_char(b.starts at time zone 'Asia/Kolkata','YYYY-MM-DD') date, to_char(b.starts at time zone 'Asia/Kolkata','HH24:MI') time, to_char(b.ends at time zone 'Asia/Kolkata','HH24:MI') end_time, s.cancel_hours, s.page_key
      from apt_booking b join apt_type t on t.id = b.type_id join company c on c.id = b.company_id join apt_setting s on s.company_id = b.company_id left join employee e on e.id = b.employee_id where b.id = $1`, [id])).rows[0];
    if (!b || !(await moduleOn(db, b.company_id, 'appointments'))) throw new Bad('This link is not valid', 404); return b;
  };
  const view = (b: any) => ({ number: b.number, company: b.company, type: b.type_name, staff: b.staff, date: b.date, time: b.time, end_time: b.end_time, seats: b.seats, name: b.name, status: b.status,
    place: b.location_note || PLACE[b.location], price: b.price, gst_rate: b.gst_rate, pay_status: b.pay_status, pay_mode: b.pay_mode, cancel_hours: b.cancel_hours,
    can_change: !canChange(+b.s_ms, Date.now(), b.cancel_hours, b.status), why_not: canChange(+b.s_ms, Date.now(), b.cancel_hours, b.status), page_key: b.page_key });

  app.get('/api/apt-pub/p/:key', h(async (req) => { const s = await page(req.params.key);
    const ids = (await db.query(`select t.id from apt_type t where t.company_id = $1 and t.active and t.on_page and exists (select 1 from apt_type_staff x join employee e on e.id = x.employee_id where x.type_id = t.id and e.dol is null) order by t.name`, [s.company_id])).rows;
    const types = []; for (const r of ids) { const t = await typeOf(db, s.company_id, r.id);
      const staff = t.assign === 'pick' ? (await db.query(`select id, name, designation from employee where id = any($1) order by name`, [t.staff])).rows : [];
      types.push({ id: t.id, name: t.name, description: t.description, minutes: t.duration_min, price: t.price, gst_rate: t.gst_rate, with_gst: withGst(t.price, t.gst_rate), pay_mode: t.pay_mode, seats: t.seats,
        place: t.location_note || PLACE[t.location], color: t.color, questions: t.questions, staff, ahead_days: t.ahead_days }); }
    const gw = (await cpSettings(db, s.company_id)).gateway;
    return { company: s.company, title: s.title || `Book an appointment with ${s.company}`, intro: s.intro, cancel_hours: s.cancel_hours, types, test_gateway: gw === 'test' }; }));

  /** Days from a date (up to 14) and how many free times each has, so the page greys out full days. */
  app.get('/api/apt-pub/p/:key/days', h(async (req) => { const s = await page(req.params.key); const q: any = req.query || {}; const t = await pubType(s.company_id, q.type);
    const from = isDate(q.from) ? q.from : istDate(Date.now()); const n = Math.min(Number(q.n) || 14, 21); const out = [];
    const last = addDays(istDate(Date.now()), t.ahead_days);
    for (let i = 0; i < n; i++) { const d = addDays(from, i); if (d > last) break; out.push({ date: d, free: (await slotsFor(db, s.company_id, t, d, { staff: q.staff || null })).length }); }
    return out; }));
  app.get('/api/apt-pub/p/:key/slots', h(async (req) => { const s = await page(req.params.key); const q: any = req.query || {}; const t = await pubType(s.company_id, q.type);
    if (!isDate(q.date)) throw new Bad('Choose the date');
    return (await slotsFor(db, s.company_id, t, q.date, { staff: q.staff || null, seats: Number(q.seats) || 1 })).map(x => ({ time: x.time, staff: t.assign === 'pick' ? x.staff.map(y => ({ id: y.id, name: y.name })) : [], seats_left: Math.max(...x.staff.map(y => y.seats_left)) })); }));

  app.post('/api/apt-pub/p/:key/book', h(async (req) => { const s = await page(req.params.key); const b: any = req.body || {};
    if (b.website) throw new Bad('Booking refused', 400);   // honeypot: a field people never see
    const c = s.company_id; const t = await pubType(c, b.type_id);
    const phone = cleanPhone(b.phone); const email = str(b.email, 120).toLowerCase();
    if ((await db.query(`select count(*)::int n from apt_booking where company_id = $1 and source = 'page' and created_at > now() - interval '1 hour' and ((phone = $2 and $2 is not null) or (email = $3 and $3 <> ''))`, [c, phone, email])).rows[0].n >= 5)
      throw new Bad('Too many bookings from this mobile or e-mail in the last hour. Please call us', 429);
    if ((await db.query(`select count(*)::int n from apt_booking where company_id = $1 and source = 'page' and created_at > now() - interval '1 minute'`, [c])).rows[0].n >= 30) throw new Bad('The page is busy; try again in a minute', 429);
    if (t.pay_mode === 'none' || !(t.price > 0)) b.pay = false;
    const row = await makeBooking(db, c, t, { ...b, employee_id: t.assign === 'pick' ? b.employee_id : null, ledger_id: null, notes: null }, { source: 'page', by: null });
    const pay = t.pay_mode === 'required' || (t.pay_mode === 'optional' && !!b.pay);
    let checkout = null;
    if (row.price > 0 && pay) checkout = await P.startOrder(row);
    else if (row.pay_status === 'due') await db.query(`update apt_booking set pay_status = 'none' where id = $1`, [row.id]);   // optional and not paying now: pays at the visit
    if (t.pay_mode !== 'required' || !(row.price > 0)) { await notify(db, row.id, 'confirm').catch(() => null); await tellStaff(db, row.id, 'confirm').catch(() => null); }
    return { number: row.number, token: manageToken(row.id), checkout, must_pay: t.pay_mode === 'required' && row.price > 0 }; }));

  app.get('/api/apt-pub/b/:token', h(async (req) => view(await booking(req.params.token))));
  app.get('/api/apt-pub/b/:token/slots', h(async (req) => { const b = await booking(req.params.token); const q: any = req.query || {}; if (!isDate(q.date)) throw new Bad('Choose the date');
    const t = await typeOf(db, b.company_id, b.type_id);
    return (await slotsFor(db, b.company_id, t, q.date, { skip: b.id, seats: b.seats })).map(x => ({ time: x.time, with_same: x.staff.some(y => y.id === b.employee_id) })); }));
  app.post('/api/apt-pub/b/:token/move', h(async (req) => { const b = await booking(req.params.token);
    const why = canChange(+b.s_ms, Date.now(), b.cancel_hours, b.status); if (why) throw new Bad(why, 409);
    await moveBooking(db, b.company_id, b.id, { date: req.body?.date, time: req.body?.time }, false);
    await db.query(`insert into audit_log (tenant_id, company_id, entity, entity_id, action, before, after) values ((select tenant_id from company where id = $1),$1,'apt_booking',$2,'update',$3,$4)`,
      [b.company_id, b.id, JSON.stringify({ starts: `${b.date} ${b.time}` }), JSON.stringify({ starts: `${req.body?.date} ${req.body?.time}`, by: 'customer' })]);
    await notify(db, b.id, 'moved').catch(() => null); await tellStaff(db, b.id, 'moved').catch(() => null);
    return view(await booking(req.params.token)); }));
  app.post('/api/apt-pub/b/:token/cancel', h(async (req) => { const b = await booking(req.params.token);
    const why = canChange(+b.s_ms, Date.now(), b.cancel_hours, b.status); if (why) throw new Bad(why, 409);
    await db.query(`update apt_booking set status = 'cancelled', cancel_reason = $2 where id = $1`, [b.id, 'Customer: ' + (str(req.body?.reason, 180) || 'cancelled online')]);
    await db.query(`insert into audit_log (tenant_id, company_id, entity, entity_id, action, before, after) values ((select tenant_id from company where id = $1),$1,'apt_booking',$2,'cancel',$3,$4)`,
      [b.company_id, b.id, JSON.stringify({ status: b.status }), JSON.stringify({ status: 'cancelled', by: 'customer' })]);
    await notify(db, b.id, 'cancelled').catch(() => null); await tellStaff(db, b.id, 'cancelled').catch(() => null);
    return view(await booking(req.params.token)); }));
  app.post('/api/apt-pub/b/:token/pay', h(async (req) => { const b = await booking(req.params.token);
    if (b.status !== 'booked' || !(b.price > 0) || b.pay_mode === 'none' || ['paid', 'posted'].includes(b.pay_status)) throw new Bad('Nothing to pay online for this booking', 409);
    return P.startOrder(b); }));
  app.post('/api/apt-pub/b/:token/pay/test', h(async (req) => { const b = await booking(req.params.token);
    if (b.pay_status !== 'due' && b.pay_status !== 'failed') throw new Bad('Nothing to pay', 409);
    await P.testPay(b, req.body?.result === 'failed' ? 'failed' : 'success'); return view(await booking(req.params.token)); }));
}
