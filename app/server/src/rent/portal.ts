// RNT-08 Customer self-service. Two doors, both open without signing in, both closed when the company has the rental module off:
//   - the public booking page #/rent-book/<key>: the company's rental catalogue with list rates, live availability for the
//     dates asked, and a booking request (name, phone, GSTIN, site, items). The team turns it into a quote (RRQ1).
//   - the customer portal (private link of SAL-13): the customer's hires, what is on site now, deposits held, rent bills,
//     and requests to pick up goods, extend a hire or hire more.
// The team's side: GET /api/rent/requests, POST /api/rent/requests/:id/quote|done|decline, POST /api/rent/page (key, on/off).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import { Bad, GSTIN, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { gstinProblem } from '../../../shared/gstin.ts';
import { moduleOn } from '../lib/console.ts';
import { rentBooks } from './books.ts';
import { ratesFor } from './items.ts';
import { checkStock } from './bookings.ts';
import { bestPrice, diffDays, hireDays, isDate, qtyOn, r2, ymd, type Move } from './calc.ts';
import { depositOf } from './deposits.ts';

export const RENT_OPEN = ['/api/rent-pub/p/:key', '/api/rent-pub/p/:key/check', '/api/rent-pub/p/:key/request', '/api/rent-pub/v/:token', '/api/rent-pub/v/:token/request', '/api/rent-pub/v/:token/request/:id/withdraw'];
const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const isUuid = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f-]{36}$/i.test(s);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const KIND: Record<string, string> = { booking: 'Booking request', pickup: 'Pick up goods', extend: 'Extend the hire' };

/** The period a quote line is priced on: the longest whole period the hire covers that the item has a rate for. */
export function quotePeriod(days: number, rates: Partial<Record<'day' | 'week' | 'month', number>>) {
  if (days >= 30 && rates.month != null) return 'month'; if (days >= 7 && rates.week != null) return 'week';
  return rates.day != null ? 'day' : rates.week != null ? 'week' : rates.month != null ? 'month' : null;
}

export function registerRentPortal(app: FastifyInstance, db: pg.Pool) {
  const B = rentBooks(app, db);
  const nextNo = async (c: string) => 'RRQ/' + String(+(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from rent_request where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0');
  const catalogue = async (c: string) => {
    const items = (await db.query(`select id, code, name, category, uqc, track, gst_rate::float gst_rate, deposit_each::float deposit_each, min_days, notes from rent_item where company_id = $1 and is_active order by category nulls last, name`, [c])).rows;
    for (const i of items) { const r = await ratesFor(db, i.id); i.rates = { day: r.day ?? null, week: r.week ?? null, month: r.month ?? null }; }
    return items.filter((i: any) => i.rates.day != null || i.rates.week != null || i.rates.month != null);
  };
  /** Lines asked for: items of the page's catalogue, quantity > 0, at most 30 lines. */
  const linesOf = (cat: any[], raw: any) => { const out: { rent_item_id: string; qty: number }[] = [];
    for (const l of (Array.isArray(raw) ? raw : []).slice(0, 30)) { const it = cat.find(i => i.id === l?.rent_item_id); const q = Number(l?.qty); if (!it || !(q > 0)) continue;
      if (q > 100000 || (it.track === 'unit' && !Number.isInteger(q))) throw new Bad(`Give a whole number of ${it.name}`); out.push({ rent_item_id: it.id, qty: q }); }
    if (!out.length) throw new Bad('Choose at least one item and its quantity'); return out; };
  const dates = (b: any) => { const T = todayIst(); if (!isDate(b.start_on) || !isDate(b.end_on)) throw new Bad('Give the hire dates (from and to)');
    if (b.start_on < T) throw new Bad('The hire cannot start before today'); if (b.end_on < b.start_on) throw new Bad('The hire ends before it starts');
    if (diffDays(T, b.start_on) > 365) throw new Bad('Ask for dates within a year'); if (diffDays(b.start_on, b.end_on) > 1100) throw new Bad('A hire can be at most 3 years'); return { start_on: b.start_on as string, end_on: b.end_on as string }; };
  /** Free stock and a price estimate for each line (list rates, before GST). */
  const quoteOf = async (c: string, cat: any[], lines: { rent_item_id: string; qty: number }[], from: string, to: string) => {
    const short = await checkStock(db, c, lines, from, to); const days = hireDays(from, to);
    const out = lines.map(l => { const it = cat.find(i => i.id === l.rent_item_id); const p = bestPrice(days, Object.fromEntries(Object.entries(it.rates).filter(([, v]) => v != null)) as any);
      const s = short.find(x => x.item === l.rent_item_id);
      return { rent_item_id: l.rent_item_id, item: it.name, uqc: it.uqc, qty: l.qty, ok: !s, free: s ? s.free : null, from_date: s?.date ?? null, each: p?.amount ?? null, plan: p?.plan ?? '', amount: p ? r2(p.amount * l.qty) : null,
        gst_rate: it.gst_rate, deposit: r2(it.deposit_each * l.qty), min_days: it.min_days, too_short: days < it.min_days }; });
    // kit parts short (not asked for directly) make the kit short
    for (const s of short) if (!out.some(o => o.rent_item_id === s.item)) for (const o of out) { o.ok = false; o.free = o.free ?? 0; }
    return { days, lines: out, amount: r2(out.reduce((a, l) => a + (l.amount ?? 0), 0)), deposit: r2(out.reduce((a, l) => a + l.deposit, 0)), all_free: out.every(l => l.ok) };
  };
  const tooMany = async (c: string, source: string) => { if (+(await db.query(`select count(*) n from rent_request where company_id = $1 and source = $2 and created_at > now() - interval '1 hour'`, [c, source])).rows[0].n >= 30) throw new Bad('Too many requests just now: try again in a while', 429); };

  // ---------- public booking page ----------
  const pageOf = async (key: string) => {
    if (!/^[A-Za-z0-9_-]{16,40}$/.test(key || '')) throw new Bad('This page is not open', 404);
    const p = (await db.query(`select s.company_id, s.page_on, s.page_intro, s.terms, co.name company from rent_setting s join company co on co.id = s.company_id where s.page_key = $1`, [key])).rows[0];
    if (!p || !p.page_on || !(await moduleOn(db, p.company_id, 'rental'))) throw new Bad('This page is not open', 404); return p; };
  app.get<{ Params: { key: string } }>('/api/rent-pub/p/:key', h(async (req) => { const p = await pageOf(req.params.key);
    return { company: p.company, intro: p.page_intro, terms: p.terms, items: (await catalogue(p.company_id)).map(({ notes, ...i }: any) => ({ ...i, about: notes })) }; }));
  app.post<{ Params: { key: string } }>('/api/rent-pub/p/:key/check', h(async (req) => { const p = await pageOf(req.params.key); const b: any = req.body || {}; const d = dates(b); const cat = await catalogue(p.company_id);
    return quoteOf(p.company_id, cat, linesOf(cat, b.lines), d.start_on, d.end_on); }));
  app.post<{ Params: { key: string } }>('/api/rent-pub/p/:key/request', h(async (req) => { const p = await pageOf(req.params.key); const b: any = req.body || {}; const c = p.company_id;
    if (b.website) return { message: 'Thank you.' };                                  // filled only by bots
    await tooMany(c, 'page'); const d = dates(b); const cat = await catalogue(c); const lines = linesOf(cat, b.lines);
    const name = str(b.name, 120); if (!name) throw new Bad('Give your business or your name');
    const phone = str(b.phone, 20).replace(/[\s-]/g, '').replace(/^\+?91/, ''); if (!/^[6-9][0-9]{9}$/.test(phone)) throw new Bad('Give a 10-digit mobile number');
    const email = str(b.email, 120).toLowerCase() || null; if (email && !EMAIL.test(email)) throw new Bad('The e-mail address is not valid');
    const gstin = str(b.gstin, 15).toUpperCase() || null; if (gstin && (!GSTIN.test(gstin) || gstinProblem(gstin))) throw new Bad('The GSTIN is not right (15 characters, check digit)');
    const state = gstin ? gstin.slice(0, 2) : str(b.state_code, 2) || null; if (state && !(await db.query('select 1 from state where code = $1', [state])).rowCount) throw new Bad('Choose the state of the site');
    const site = str(b.site, 120); const address = str(b.site_address, 400); if (!address) throw new Bad('Give the site address (where the goods go)');
    if (p.terms && b.agree !== true) throw new Bad('Please accept the hire terms');
    const r = (await db.query(`insert into rent_request (company_id, number, kind, source, name, contact_name, phone, email, gstin, state_code, site, site_address, start_on, end_on, lines, note)
      values ($1,$2,'booking','page',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning number`, [c, await nextNo(c), name, str(b.contact_name, 120) || null, phone, email, gstin, state, site || null, address, d.start_on, d.end_on, JSON.stringify(lines), str(b.note, 1000) || null])).rows[0];
    return { number: r.number, message: `Thank you. Your request ${r.number} has reached ${p.company}. They will call you on ${phone} with a quote.` }; }));

  // ---------- customer portal ----------
  const linkOf = async (token: string) => {
    if (!/^[A-Za-z0-9_-]{30,60}$/.test(token || '')) throw new Bad('This link is not valid', 404);
    const l = (await db.query(`select p.company_id, p.ledger_id, p.revoked_at, to_char(p.expires_on,'YYYY-MM-DD') expires from portal_link p where p.token_hash = $1`, [hash(token)])).rows[0];
    if (!l || l.revoked_at || (l.expires && l.expires < todayIst())) throw new Bad('This link is not valid', 404);
    if (!(await moduleOn(db, l.company_id, 'rental'))) throw new Bad('Rentals are not shown here', 404);
    return l as { company_id: string; ledger_id: string }; };
  app.get<{ Params: { token: string } }>('/api/rent-pub/v/:token', h(async (req) => { const L = await linkOf(req.params.token); const c = L.company_id; const T = todayIst();
    const bk = (await db.query(`select id, number, status, site, to_char(start_on,'YYYY-MM-DD') start_on, to_char(end_on,'YYYY-MM-DD') end_on, billing from rent_booking
      where company_id = $1 and ledger_id = $2 and status in ('confirmed','active','returned','closed') and (status in ('confirmed','active') or end_on > $3::date - 180) order by start_on desc limit 50`, [c, L.ledger_id, T])).rows;
    for (const b of bk) {
      const lines = (await db.query(`select bl.id, i.name item, i.uqc, bl.qty::float qty, bl.period, bl.rate::float rate from rent_booking_line bl join rent_item i on i.id = bl.rent_item_id where bl.booking_id = $1 order by bl.line_no`, [b.id])).rows;
      const mv = (await db.query(`select ml.line_id, m.kind, to_char(m.date,'YYYY-MM-DD') date, ml.qty::float qty, m.swap, u.unit_no from rent_move_line ml join rent_move m on m.id = ml.move_id left join rent_unit u on u.id = ml.unit_id where m.booking_id = $1 order by m.date, m.created_at`, [b.id])).rows;
      b.lines = lines.map((l: any) => { const lm = mv.filter((m: any) => m.line_id === l.id); const units = new Map<string, string>(); for (const m of lm) if (m.unit_no) units.set(m.unit_no, m.kind);
        return { item: l.item, uqc: l.uqc, qty: l.qty, rate: l.rate, period: l.period, on_site: qtyOn(lm.map((m: any) => ({ kind: m.kind, date: m.date, qty: m.qty, swap: m.swap })) as Move[], T, false), units: [...units].filter(([, k]) => k === 'out').map(([u]) => u) }; });
      b.on_site = b.lines.some((l: any) => l.on_site > 0); b.late = b.status === 'active' && b.end_on < T ? diffDays(b.end_on, T) : 0;
      b.deposit = (await depositOf(db, b.id)).held;
      b.bills = (await db.query(`select v.number invoice, to_char(v.date,'YYYY-MM-DD') date, to_char(rb.from_on,'YYYY-MM-DD') from_on, to_char(rb.to_on,'YYYY-MM-DD') to_on, rb.amount::float amount from rent_bill rb join voucher v on v.id = rb.voucher_id where rb.booking_id = $1 order by rb.to_on`, [b.id])).rows; }
    const requests = (await db.query(`select r.id, r.number, r.kind, r.status, r.reply, to_char(r.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') asked_on, to_char(r.start_on,'YYYY-MM-DD') start_on, to_char(r.end_on,'YYYY-MM-DD') end_on, r.note, b.number booking
      from rent_request r left join rent_booking b on b.id = r.booking_id where r.company_id = $1 and r.ledger_id = $2 order by r.created_at desc limit 30`, [c, L.ledger_id])).rows;
    const cat = (await catalogue(c)).map((i: any) => ({ id: i.id, name: i.name, uqc: i.uqc, track: i.track }));
    return { bookings: bk, requests, items: cat }; }));
  app.post<{ Params: { token: string } }>('/api/rent-pub/v/:token/request', h(async (req) => { const L = await linkOf(req.params.token); const c = L.company_id; const b: any = req.body || {}; const T = todayIst();
    await tooMany(c, 'portal'); const kind = ['booking', 'pickup', 'extend'].includes(b.kind) ? b.kind : null; if (!kind) throw new Bad('Choose what you are asking for');
    let booking: any = null, start: string | null = null, end: string | null = null, lines: any[] = [];
    if (kind !== 'booking') { booking = isUuid(b.booking_id) && (await db.query(`select id, number, status, to_char(end_on,'YYYY-MM-DD') end_on from rent_booking where id = $1 and company_id = $2 and ledger_id = $3`, [b.booking_id, c, L.ledger_id])).rows[0];
      if (!booking) throw new Bad('Choose the hire'); if (!['confirmed', 'active'].includes(booking.status)) throw new Bad(`${booking.number} is not on hire`);
      if ((await db.query(`select 1 from rent_request where booking_id = $1 and kind = $2 and status = 'new'`, [booking.id, kind])).rowCount) throw new Bad(`You have already asked this for ${booking.number}; it is with the team`);
      if (kind === 'pickup') { if (!isDate(b.date) || b.date < T) throw new Bad('Give the pickup date (today or later)'); start = b.date; }
      else { if (!isDate(b.end_on) || b.end_on <= booking.end_on) throw new Bad(`Give the new end date, after ${booking.end_on.split('-').reverse().join('-')}`); end = b.end_on; } }
    else { const d = dates(b); start = d.start_on; end = d.end_on; lines = linesOf(await catalogue(c), b.lines); }
    const r = (await db.query(`insert into rent_request (company_id, number, kind, source, ledger_id, booking_id, start_on, end_on, lines, note, site, site_address, contact_name, phone)
      values ($1,$2,$3,'portal',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning number`, [c, await nextNo(c), kind, L.ledger_id, booking?.id ?? null, start, end, JSON.stringify(lines), str(b.note, 1000) || null,
      str(b.site, 120) || null, str(b.site_address, 400) || null, str(b.contact_name, 120) || null, str(b.phone, 20) || null])).rows[0];
    return { number: r.number, message: `Request ${r.number} sent. The team will confirm.` }; }));
  app.post<{ Params: { token: string; id: string } }>('/api/rent-pub/v/:token/request/:id/withdraw', h(async (req) => { const L = await linkOf(req.params.token);
    const r = isUuid(req.params.id) && (await db.query(`update rent_request set status = 'withdrawn' where id = $1 and company_id = $2 and ledger_id = $3 and status = 'new' returning number`, [req.params.id, L.company_id, L.ledger_id])).rows[0];
    if (!r) throw new Bad('Only a request still with the team can be withdrawn', 409); return { message: `${r.number} withdrawn` }; }));

  // ---------- the team's side ----------
  app.get('/api/rent/requests', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const st = ['new', 'done', 'declined', 'withdrawn', 'all'].includes(q.status) ? q.status : 'new';
    const rows = (await db.query(`select r.id, r.number, r.kind, r.source, r.status, r.ledger_id, l.name customer, r.booking_id, b.number booking, to_char(b.end_on,'YYYY-MM-DD') booking_end, r.name, r.contact_name, r.phone, r.email, r.gstin, r.state_code,
        r.site, r.site_address, to_char(r.start_on,'YYYY-MM-DD') start_on, to_char(r.end_on,'YYYY-MM-DD') end_on, r.lines, r.note, r.reply, rb.number result, r.result_booking_id,
        to_char(r.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') asked_at
      from rent_request r left join ledger l on l.id = r.ledger_id left join rent_booking b on b.id = r.booking_id left join rent_booking rb on rb.id = r.result_booking_id
      where r.company_id = $1 and ($2 = 'all' or r.status = $2) order by r.created_at desc limit 300`, [c, st])).rows;
    const names = new Map((await db.query(`select id, name, uqc from rent_item where company_id = $1`, [c])).rows.map((i: any) => [i.id, i]));
    for (const r of rows) r.lines = r.lines.map((l: any) => ({ ...l, item: names.get(l.rent_item_id)?.name ?? '(removed)', uqc: names.get(l.rent_item_id)?.uqc ?? '' }));
    const counts = (await db.query(`select kind, count(*)::int n from rent_request where company_id = $1 and status = 'new' group by kind`, [c])).rows.reduce((a: any, r: any) => ({ ...a, [r.kind]: r.n }), {});
    const page = (await db.query(`select page_key, page_on, page_intro from rent_setting where company_id = $1`, [c])).rows[0] ?? { page_key: null, page_on: false, page_intro: null };
    return { requests: rows, counts, page, customers: await B.customers(c) }; }));
  const reqOf = async (c: string, id: string) => { const r = isUuid(id) && (await db.query(`select * from rent_request where id = $1 and company_id = $2`, [id, c])).rows[0]; if (!r) throw new Bad('No such request', 404);
    if (r.status !== 'new') throw new Bad(`${r.number} is already ${r.status}`, 409); return r; };
  const close = async (req: any, r: any, status: string, reply: string | null, result?: string | null) => {
    await db.query(`update rent_request set status = $2, reply = $3, result_booking_id = $4, handled_by = $5, handled_at = now() where id = $1`, [r.id, status, reply, result ?? null, (req as any).user?.id ?? null]);
    await audit(db, req, 'rent_request', r.id, 'update', { status: 'new' }, { number: r.number, status, reply, result }); };
  /** A booking request becomes a quote: for the customer chosen, or a new customer made from the request. */
  app.post<{ Params: { id: string } }>('/api/rent/requests/:id/quote', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const r = await reqOf(c, req.params.id); const b: any = req.body || {};
    if (r.kind !== 'booking') throw new Bad('Only a booking request becomes a quote');
    let ledger = r.ledger_id ?? (isUuid(b.ledger_id) ? b.ledger_id : null);
    if (ledger && !(await B.customer(c, ledger))) throw new Bad('Choose a customer');
    if (!ledger) { if (b.new_customer !== true) throw new Bad('Choose the customer, or make a new one from the request');
      const grp = (await db.query(`select id from account_group where company_id = $1 and code = 'sd'`, [c])).rows[0].id;
      ledger = (await B.call(req, 'POST', '/api/ledgers', { name: r.name, group_id: grp, is_bill_wise: true, gstin: r.gstin || undefined, state_code: r.state_code || undefined,
        contact: { person: r.contact_name || undefined, phone: r.phone || undefined, email: r.email || undefined } })).id; }
    // the dates asked, moved to today when the request waited past its start; the team may give others
    const T = todayIst(); const askS = ymd(r.start_on) as string, askE = ymd(r.end_on) as string;
    const from = isDate(b.start_on) ? b.start_on : askS < T ? T : askS; const to = isDate(b.end_on) ? b.end_on : askE < from ? from : askE;
    const days = hireDays(from, to); const lines = [];
    for (const l of r.lines) { const rates = await ratesFor(db, l.rent_item_id, ledger); const period = quotePeriod(days, rates); if (!period) throw new Bad('An item asked for has no rate now: add it to the quote by hand');
      lines.push({ rent_item_id: l.rent_item_id, qty: l.qty, period, rate: (rates as any)[period] }); }
    const q = await B.call(req, 'POST', '/api/rent/bookings', { ledger_id: ledger, site: r.site, site_address: r.site_address, site_state: r.state_code, contact: [r.contact_name, r.phone].filter(Boolean).join(', ') || null,
      start_on: from, end_on: to, billing: days >= 30 ? 'monthly' : 'end', lines, notes: [`From request ${r.number}`, r.note].filter(Boolean).join(': ') });
    await close(req, r, 'done', str(b.reply, 500) || `Quote ${q.number} made`, q.id); return { booking: q.number, booking_id: q.id }; }));
  app.post<{ Params: { id: string } }>('/api/rent/requests/:id/done', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const r = await reqOf(c, req.params.id); const b: any = req.body || {};
    const reply = str(b.reply, 500); if (!reply) throw new Bad('Say what was done (the customer sees it)'); await close(req, r, 'done', reply); return { ok: true }; }));
  app.post<{ Params: { id: string } }>('/api/rent/requests/:id/decline', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const r = await reqOf(c, req.params.id); const b: any = req.body || {};
    const reply = str(b.reply, 500); if (!reply) throw new Bad('Give the reason (the customer sees it)'); await close(req, r, 'declined', reply); return { ok: true }; }));
  /** The public page: switch on or off, change the intro, or make a new key (the old link stops working). */
  app.post('/api/rent/page', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    const old = (await db.query(`select page_key, page_on, page_intro from rent_setting where company_id = $1`, [c])).rows[0];
    const key = !old?.page_key || b.new_key === true ? randomBytes(15).toString('base64url') : old.page_key;
    await db.query(`insert into rent_setting (company_id, page_key, page_on, page_intro) values ($1,$2,$3,$4) on conflict (company_id) do update set page_key = $2, page_on = $3, page_intro = $4, updated_at = now()`,
      [c, key, b.page_on === true, str(b.page_intro, 1000) || null]);
    await audit(db, req, 'rent_setting', c, 'update', old ? { page_on: old.page_on, new_key: false } : null, { page_on: b.page_on === true, new_key: key !== old?.page_key });
    return { page_key: key, page_on: b.page_on === true, page_intro: str(b.page_intro, 1000) || null }; }));
}
export { KIND as RENT_REQUEST_KIND };
