// RM01 Payment reminders: customers with overdue bills, a reminder letter in three levels, and a log of follow-ups.
import { disputedBills } from '../cportal/disputes.ts';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, str, num, h } from './common.ts';
import { outstanding } from './outstanding.ts';
import { pendingBills } from './vouchers.ts';

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const dmy = (d: string) => d ? d.split('-').reverse().join('-') : '';
const inr = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const CHANNELS = ['letter', 'email', 'whatsapp', 'sms', 'phone', 'visit'];
export const LEVELS = ['', 'Friendly reminder', 'Second reminder', 'Final reminder'];

/** Overdue customers, with their last reminder and the level the next one should be. */
/** A party's outstanding without the bills it disputes (their overdue amount taken off). */
function withoutDisputed(p: any, held: Set<string>) {
  if (!held.size) return p; const out = p.items.filter((i: any) => held.has(`${p.id}|${i.bill}`)); if (!out.length) return p;
  const off = out.filter((i: any) => i.days > 0).reduce((a: number, i: any) => a + i.amount, 0);
  return { ...p, items: p.items.filter((i: any) => !held.has(`${p.id}|${i.bill}`)), overdue: Math.round((p.overdue - off) * 100) / 100 };
}

export async function reminderList(db: pg.Pool | pg.PoolClient, c: string, to: string) {
  const o = await outstanding(db, c, { side: 'receivable', to, basis: 'due' });
  const held = await disputedBills(db, c);   // CPT-06: a bill under dispute on the customer portal is not reminded
  const due = o.parties.map((p: any) => withoutDisputed(p, held)).filter((p: any) => p.overdue > 0.004);
  const last = (await db.query(`select distinct on (ledger_id) ledger_id, to_char(reminded_on,'YYYY-MM-DD') reminded_on, channel, level, to_char(next_on,'YYYY-MM-DD') next_on
    from party_reminder where company_id = $1 and reminded_on <= $2 order by ledger_id, reminded_on desc, created_at desc`, [c, to])).rows;
  const counts = (await db.query(`select ledger_id, count(*)::int n, min(reminded_on) first from party_reminder where company_id = $1 and reminded_on <= $2 group by ledger_id`, [c, to])).rows;
  const contact = (await db.query(`select id, contact from ledger where company_id = $1 and id = any($2::uuid[])`, [c, due.map((p: any) => p.id)])).rows;
  return due.map((p: any) => {
    const overdueItems = p.items.filter((i: any) => i.days > 0);
    const oldestDue = overdueItems.reduce((a: string, i: any) => !a || (i.due || i.date) < a ? (i.due || i.date) : a, '');
    const L = last.find((x: any) => x.ledger_id === p.id) || null;
    // Reminders sent after the oldest overdue bill fell due count towards the level.
    const sentSince = L && L.reminded_on >= oldestDue ? (counts.find((x: any) => x.ledger_id === p.id)?.n || 0) : 0;
    return { id: p.id, name: p.name, phone: p.phone, email: contact.find((x: any) => x.id === p.id)?.contact?.email || null, balance: p.balance, overdue: p.overdue,
      oldestDays: Math.max(0, ...overdueItems.map((i: any) => i.days)), bills: overdueItems.length, last: L,
      level: Math.min(3, sentSince + 1), followUpDue: !L || !L.next_on || L.next_on <= to };
  }).sort((a: any, b: any) => Number(b.followUpDue) - Number(a.followUpDue) || b.overdue - a.overdue);
}

/** The reminder letter: plain text that works for print, email and WhatsApp, plus the bill table. */
export async function reminderLetter(db: pg.Pool | pg.PoolClient, c: string, id: string, to: string, lvl?: unknown) {
  const r = (await reminderList(db, c, to)).find((x: any) => x.id === id);
  if (!r) throw new Bad('This customer has nothing overdue on ' + dmy(to), 404);
  const level = [1, 2, 3].includes(Number(lvl)) ? Number(lvl) : r.level;
  const o = await outstanding(db, c, { side: 'receivable', to, basis: 'due' });
  const p: any = withoutDisputed(o.parties.find((x: any) => x.id === r.id)!, await disputedBills(db, c));
  const bills: { bill: string; date: string; due: string; days: number; amount: number; fx: number | null }[] = p.items.filter((i: any) => i.days > 0).map((i: any) => ({ bill: i.bill, date: i.date, due: i.due, days: i.days, amount: i.amount, fx: null }));
  const co = (await db.query('select name from company where id = $1', [c])).rows[0];
  // A foreign-currency customer is reminded in its own currency (bills are kept in it).
  const cur: string | null = (await db.query(`select nullif(currency,'INR') c from ledger where id = $1`, [r.id])).rows[0].c;
  if (cur) { const pend = await pendingBills(db, r.id); for (const b of bills) b.fx = pend.find(x => x.bill_name === b.bill)?.pending_fx ?? null; }
  const fxMode = !!cur && bills.every(b => b.fx != null);
  const money = (b: { amount: number; fx: number | null }) => fxMode ? `${cur} ${inr(b.fx!)}` : `₹${inr(b.amount)}`;
  const overdueFx = fxMode ? Math.round(bills.reduce((a, b) => a + b.fx!, 0) * 100) / 100 : 0;
  const overdueText = fxMode ? `${cur} ${inr(overdueFx)}` : `₹${inr(r.overdue)}`;
  const subject = `${LEVELS[level]}: payment of ${overdueText} overdue`;
  const lead = level === 1 ? 'This is a friendly reminder that the bills below are past their due date.'
    : level === 2 ? `We wrote to you earlier${r.last ? ' on ' + dmy(r.last.reminded_on) : ''} about the bills below, and they are still unpaid.`
    : 'Despite our earlier reminders, the bills below remain unpaid. Please clear them within 7 days, failing which we may have to hold further supplies on credit.';
  const lines = bills.map((b: any) => `${b.bill || 'Bill'} dated ${dmy(b.date)}, due ${dmy(b.due || b.date)}: ${money(b)} (${b.days} days overdue)`);
  const text = [`Dear ${r.name},`, '', lead, '', ...lines, '', `Total overdue: ${overdueText}${!fxMode && p.balance > r.overdue + 0.004 ? ` (total outstanding ₹${inr(p.balance)})` : ''}`, '',
    'If you have already paid, please share the payment details so that we can update our books. Otherwise, kindly arrange the payment at the earliest.', '', 'Regards,', co.name].join('\n');
  // PRN-08: letterhead and the customer's address for the printed letter.
  const head = (await db.query(`select co.address, co.phone, co.email, (select gstin from gst_registration g where g.company_id = co.id order by valid_from desc limit 1) gstin,
      (select contact from ledger where id = $2) contact from company co where co.id = $1`, [c, r.id])).rows[0] || {};
  const ct = head.contact || {};
  return { to, level, levelName: LEVELS[level], subject, text, currency: fxMode ? cur : 'INR', overdueFx, customer: { id: r.id, name: r.name, phone: r.phone, email: r.email, address: [ct.address, ct.city, ct.pin].filter(Boolean).join(', ') || null }, company: co.name,
    letterhead: { address: head.address || null, phone: head.phone || null, email: head.email || null, gstin: head.gstin || null }, bills, overdue: r.overdue, balance: p.balance };
}

export function registerReminders(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/reminders', h(async (req) => {
    const c = companyOf(req); const to = isDate(req.query?.to) ? req.query.to : today();
    const rows = await reminderList(db, c, to);
    return { to, rows, totals: { parties: rows.length, overdue: Math.round(rows.reduce((a: number, r: any) => a + r.overdue, 0) * 100) / 100, dueToday: rows.filter((r: any) => r.followUpDue).length } };
  }));

  app.get('/api/reminders/:id/letter', h(async (req) => reminderLetter(db, companyOf(req), req.params.id, isDate(req.query?.to) ? req.query.to : today(), req.query?.level)));

  app.post('/api/reminders', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {};
    const L = (await db.query('select id, name from ledger where id = $1 and company_id = $2', [b.ledger_id, c])).rows[0];
    if (!L) throw new Bad('Choose a customer');
    const on = isDate(b.reminded_on) ? b.reminded_on : today();
    if (!CHANNELS.includes(b.channel)) throw new Bad('How was the reminder sent: letter, email, WhatsApp, SMS, phone or visit');
    const next = b.next_on ? (isDate(b.next_on) ? b.next_on : null) : null;
    if (b.next_on && !next) throw new Bad('The follow-up date is not a date');
    if (next && next <= on) throw new Bad('The follow-up date must be after the reminder date');
    const level = [1, 2, 3].includes(+b.level) ? +b.level : 1;
    const r = (await db.query(`insert into party_reminder (company_id, ledger_id, reminded_on, channel, level, amount, note, next_on, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      returning id, to_char(reminded_on,'YYYY-MM-DD') reminded_on, channel, level, amount::float amount, note, to_char(next_on,'YYYY-MM-DD') next_on`,
      [c, L.id, on, b.channel, level, num(b.amount), str(b.note, 500) || null, next, req.user.id])).rows[0];
    await audit(db, req, 'ledger', L.id, 'update', null, { reminder: r });
    return r;
  }));

  app.get('/api/reminders/:id/log', h(async (req) => (await db.query(`select r.id, to_char(r.reminded_on,'YYYY-MM-DD') reminded_on, r.channel, r.level, r.amount::float amount, r.note, to_char(r.next_on,'YYYY-MM-DD') next_on, u.name by
    from party_reminder r left join app_user u on u.id = r.created_by where r.company_id = $1 and r.ledger_id = $2 order by r.reminded_on desc, r.created_at desc`, [companyOf(req), req.params.id])).rows));
}
