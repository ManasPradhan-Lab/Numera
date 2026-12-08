// RNT-05 Security deposits. A deposit is money owed back to the hirer, not income: it is received into the bank against
// "Rental Security Deposits" (Current Liabilities), set off against rent and charges the hirer owes (a journal: deposits
// Dr, customer Cr against its rent invoices), and the balance refunded from the bank. The amount held per booking never
// goes below zero.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { rentBooks } from './books.ts';
import { isDate, r2 } from './calc.ts';

const isUuid = (v: any) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
export async function depositOf(db: pg.Pool | pg.PoolClient, booking: string) {
  const r = (await db.query(`select coalesce(sum(amount) filter (where kind = 'received'), 0)::float received, coalesce(sum(amount) filter (where kind = 'adjusted'), 0)::float adjusted,
      coalesce(sum(amount) filter (where kind = 'refunded'), 0)::float refunded from rent_deposit where booking_id = $1`, [booking])).rows[0];
  return { ...r, held: r2(r.received - r.adjusted - r.refunded) } as { received: number; adjusted: number; refunded: number; held: number };
}

/** Invoices of this booking still open in the books, oldest first. */
export async function bookingOpenBills(db: pg.Pool, B: ReturnType<typeof rentBooks>, booking: { id: string; ledger_id: string }) {
  const mine = new Set((await db.query(`select v.number from rent_bill b join voucher v on v.id = b.voucher_id where b.booking_id = $1`, [booking.id])).rows.map((r: any) => r.number));
  return (await B.openBills(booking.ledger_id)).filter(b => mine.has(b.bill_name));
}

export function registerRentDeposits(app: FastifyInstance, db: pg.Pool) {
  const B = rentBooks(app, db);
  const bookingOf = async (c: string, id: string) => { const b = isUuid(id) && (await db.query(`select b.*, l.name customer from rent_booking b join ledger l on l.id = b.ledger_id where b.id = $1 and b.company_id = $2`, [id, c])).rows[0]; if (!b) throw new Bad('No such booking', 404); return b; };

  app.get('/api/rent/deposits', h(async (req) => { const c = companyOf(req);
    const rows = (await db.query(`select b.id, b.number, b.status, l.name customer, b.site, b.deposit_due::float due,
        coalesce(sum(d.amount) filter (where d.kind = 'received'), 0)::float received, coalesce(sum(d.amount) filter (where d.kind = 'adjusted'), 0)::float adjusted, coalesce(sum(d.amount) filter (where d.kind = 'refunded'), 0)::float refunded
      from rent_booking b join ledger l on l.id = b.ledger_id left join rent_deposit d on d.booking_id = b.id
      where b.company_id = $1 and b.status <> 'cancelled' and (b.deposit_due > 0 or d.id is not null) group by b.id, l.name order by b.created_at desc limit 500`, [c])).rows;
    for (const r of rows) { r.held = r2(r.received - r.adjusted - r.refunded); r.short = r2(Math.max(0, r.due - r.received)); }
    const entries = (await db.query(`select d.id, d.booking_id, b.number booking, d.kind, to_char(d.date,'YYYY-MM-DD') date, d.amount::float amount, v.number voucher, d.note
      from rent_deposit d join rent_booking b on b.id = d.booking_id left join voucher v on v.id = d.voucher_id where d.company_id = $1 order by d.date desc, d.created_at desc limit 500`, [c])).rows;
    return { bookings: rows, entries, summary: { held: r2(rows.reduce((a, r) => a + r.held, 0)), short: r2(rows.filter(r => ['confirmed', 'active'].includes(r.status)).reduce((a, r) => a + r.short, 0)),
      to_refund: r2(rows.filter(r => ['returned', 'closed'].includes(r.status)).reduce((a, r) => a + r.held, 0)) } }; }));
  app.get('/api/rent/bookings/:id/deposit', h(async (req) => { const c = companyOf(req); const b = await bookingOf(c, (req.params as any).id);
    return { ...(await depositOf(db, b.id)), due: +b.deposit_due, open_bills: await bookingOpenBills(db, B, b), banks: await B.banks(c) }; }));
  app.post('/api/rent/bookings/:id/deposit', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const b = await bookingOf(c, (req.params as any).id); const x: any = req.body || {};
    if (b.status === 'cancelled') throw new Bad('This booking is cancelled', 409);
    const kind = ['received', 'adjusted', 'refunded'].includes(x.kind) ? x.kind : null; if (!kind) throw new Bad('Choose: received, set off or refunded');
    const date = x.date ?? todayIst(); if (!isDate(date)) throw new Bad('Give the date'); const amount = r2(Number(x.amount)); if (!(amount > 0)) throw new Bad('Give the amount');
    const now = await depositOf(db, b.id); if (kind !== 'received' && amount > now.held + 0.004) throw new Bad(`Only ₹${now.held} of deposit is held on ${b.number}`);
    if (kind !== 'adjusted' && !(await B.isBank(c, String(x.bank_ledger_id || '')))) throw new Bad('Choose the bank or cash account');
    const dep = await B.depositLedger(req, c); const note = str(x.note, 300) || null; let v: { id: string; number: string };
    if (kind === 'received') v = await B.voucher(req, { type: 'receipt', date, narration: `Security deposit for rental ${b.number} from ${b.customer}`, lines: [{ ledger_id: x.bank_ledger_id, dr: amount, bank: { mode: x.mode || 'neft', instrument_date: date } }, { ledger_id: dep, cr: amount }] });
    else if (kind === 'refunded') v = await B.voucher(req, { type: 'payment', date, narration: `Security deposit refunded for rental ${b.number} to ${b.customer}`, lines: [{ ledger_id: dep, dr: amount }, { ledger_id: x.bank_ledger_id, cr: amount, bank: { mode: x.mode || 'neft', instrument_date: date } }] });
    else { // set off against this booking's open invoices, oldest first; what is left goes on account
      let left = amount; const bills: any[] = [];
      for (const ob of await bookingOpenBills(db, B, b)) { if (left <= 0) break; const a = r2(Math.min(left, ob.pending)); bills.push({ ref_type: 'against', bill_name: ob.bill_name, amount: a }); left = r2(left - a); }
      if (!bills.length) throw new Bad(`${b.number} has no unpaid rent invoice to set the deposit off against`);
      if (left > 0) bills.push({ ref_type: 'on_account', bill_name: '', amount: left });
      v = await B.voucher(req, { type: 'journal', date, narration: `Security deposit set off against rent of ${b.number}`, lines: [{ ledger_id: dep, dr: amount }, { ledger_id: b.ledger_id, cr: amount, bills }] }); }
    const r = (await db.query(`insert into rent_deposit (company_id, booking_id, kind, date, amount, voucher_id, note) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, b.id, kind, date, amount, v.id, note])).rows[0];
    await audit(db, req, 'rent_deposit', r.id, 'insert', null, { booking: b.number, kind, date, amount, voucher: v.number });
    await closeIfDone(db, b.id); return { ...(await depositOf(db, b.id)), voucher: v.number }; }));
}

/** A returned booking is closed once its rent is billed to the last return and no deposit is held. */
export async function closeIfDone(db: pg.Pool, booking: string) {
  const b = (await db.query(`select status, (select max(to_on) from rent_bill where booking_id = $1 and is_final) final from rent_booking where id = $1`, [booking])).rows[0];
  if (b?.status === 'returned' && b.final && (await depositOf(db, booking)).held <= 0.004) await db.query(`update rent_booking set status = 'closed' where id = $1`, [booking]);
}
