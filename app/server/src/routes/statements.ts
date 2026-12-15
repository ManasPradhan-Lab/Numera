// FLW-08 Statement of account (SOA1): a customer's or supplier's account for a period, as it goes to them: opening balance,
// every invoice, receipt, payment, credit and debit note with its reference, running balance, closing balance, and the bills
// still open with how many days they are overdue. Printed, downloaded as PDF, emailed (mail.ts) or shared on WhatsApp.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, todayIst } from './common.ts';
import { pendingBills } from './vouchers.ts';
import { simplePdf } from '../lib/simplepdf.ts';
import { setting } from './settings.ts';
import QRCode from 'qrcode';

const inr = (n: number) => (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ymd = (d: any) => d instanceof Date ? d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : String(d || '').slice(0, 10);
const dmy = (d: string) => (d || '').slice(0, 10).split('-').reverse().join('-');
const drcr = (n: number) => !n ? '0.00' : `${inr(Math.abs(n))} ${n > 0 ? 'Dr' : 'Cr'}`;
const WHAT: Record<string, string> = { sales: 'Invoice', purchase: 'Bill', receipt: 'Receipt', payment: 'Payment', creditnote: 'Credit note', debitnote: 'Debit note', journal: 'Journal', contra: 'Contra', revjournal: 'Journal' };

/** The statement, built from the ledger report (same figures as LR01) plus the open bills. */
export async function buildStatement(app: FastifyInstance, db: pg.Pool, headers: Record<string, string>, c: string, ledger: string, q: { from?: string; to?: string }) {
  const L = (await db.query(`select l.id, l.name, l.gstin, l.contact, l.is_bill_wise, l.credit_days, g.code, p.code pcode from ledger l join account_group g on g.id = l.group_id
    left join account_group p on p.id = g.parent_id where l.id::text = $1 and l.company_id = $2`, [ledger, c])).rows[0];
  if (!L) throw new Bad('No such party', 404);
  const side = [L.code, L.pcode].includes('sd') ? 'customer' : [L.code, L.pcode].includes('sc') ? 'supplier' : null;
  if (!side) throw new Bad(`${L.name} is not a customer or supplier`);
  const qs = new URLSearchParams(Object.entries({ from: q.from || '', to: q.to || '' }).filter(([, v]) => /^\d{4}-\d{2}-\d{2}$/.test(v))).toString();
  const r = await app.inject({ method: 'GET', url: `/api/reports/ledger/${L.id}${qs ? '?' + qs : ''}`, headers });
  const rep = JSON.parse(r.body || '{}'); if (r.statusCode !== 200) throw new Bad(rep.error || 'Ledger not found', r.statusCode);
  const refs = rep.entries.length ? new Map((await db.query(`select id, ref_no from voucher where id = any($1::uuid[])`, [rep.entries.map((e: any) => e.voucher_id)])).rows.map((x: any) => [x.id, x.ref_no])) : new Map();
  const co = (await db.query(`select c.name, c.legal_name, c.address, c.phone, c.email, c.pan,
      (select g.gstin from gst_registration g where g.company_id = c.id and (g.valid_to is null or g.valid_to >= $2) order by g.valid_from desc limit 1) gstin
    from company c where c.id = $1`, [c, rep.to])).rows[0];
  const today = todayIst();
  const open = L.is_bill_wise ? (await pendingBills(db, L.id)).map(b => {
    const due = b.due_date ? ymd(b.due_date) : null; const date = ymd(b.bill_date);
    return { bill: b.bill_name, date, due, amount: Math.abs(b.pending), side: b.pending > 0 ? 'Dr' : 'Cr', overdue: due && due < today ? Math.round((Date.parse(today) - Date.parse(due)) / 864e5) : 0 };
  }) : [];
  const ct = L.contact || {};
  // FLW-13 Pay by UPI: a customer who owes us gets the company UPI ID and a QR for the closing balance (as on invoices, SAL-09).
  let upi: { id: string; name: string; amount: number; link: string } | null = null;
  const upiId = String(await setting(db, c, 'sales.upi_id') || ''), upiOn = (await setting(db, c, 'print.upi_qr')) !== false;
  if (side === 'customer' && upiId && upiOn && rep.closing > 0.004) {
    const name = String(await setting(db, c, 'sales.upi_name') || '') || co.name; const amount = Math.round(rep.closing * 100) / 100;
    upi = { id: upiId, name, amount, link: `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(name)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent('Statement ' + L.name).slice(0, 80)}` };
  }
  return {
    from: rep.from, to: rep.to, side, today,
    company: { name: co.name, legal_name: co.legal_name, address: co.address || {}, phone: co.phone, email: co.email, gstin: co.gstin },
    party: { id: L.id, name: L.name, gstin: L.gstin, address: ct.address || null, city: ct.city || null, pin: ct.pin || null, email: ct.email || '', phone: ct.phone || '' },
    opening: rep.opening, debit: rep.debit, credit: rep.credit, closing: rep.closing,
    rows: rep.entries.map((e: any) => ({ date: e.date, what: WHAT[e.base_type] || e.type, number: e.number, ref: refs.get(e.voucher_id) || null, narration: e.narration, dr: e.dr, cr: e.cr, balance: e.balance })),
    upi, open, overdue: Math.round(open.filter(b => b.overdue > 0).reduce((a, b) => a + (b.side === 'Dr' ? b.amount : -b.amount), 0) * 100) / 100,
  };
}
type Stmt = Awaited<ReturnType<typeof buildStatement>>;

/** The words of the email or WhatsApp message that goes with a statement. */
export function statementText(s: Stmt) {
  const owe = s.side === 'customer' ? s.closing > 0 : s.closing < 0;
  return [`Dear ${s.party.name},`, '', `Please find your statement of account with ${s.company.name} from ${dmy(s.from)} to ${dmy(s.to)}.`, '',
    `Opening balance: Rs. ${drcr(s.opening)}`, `Closing balance: Rs. ${drcr(s.closing)}${s.closing ? (owe ? (s.side === 'customer' ? ' (due from you)' : ' (due from us)') : ' (in your favour)') : ''}`,
    ...(s.overdue && s.side === 'customer' ? [`Of this, Rs. ${inr(Math.abs(s.overdue))} is past its due date.`] : []),
    ...(s.upi ? ['', `Pay by UPI to ${s.upi.id} (${s.upi.name}): ${s.upi.link}`] : []), '',
    'If anything does not match your books, please tell us so that we can reconcile.', '', 'Regards,', s.company.name].join('\n');
}

export async function statementPdf(s: Stmt) {
  const a = s.company.address || {};
  const qr = s.upi ? { png: await QRCode.toBuffer(s.upi.link, { type: 'png', margin: 1, errorCorrectionLevel: 'M', width: 220 }), lines: [`Scan to pay Rs. ${inr(s.upi.amount)}`, `UPI ${s.upi.id}`, s.upi.name] } : undefined;
  return simplePdf({ qr,
    title: 'Statement of Account', from: [s.company.name, ...[a.line1, a.line2, [a.city, a.pin].filter(Boolean).join(' - ')].filter(Boolean), ...(s.company.gstin ? ['GSTIN ' + s.company.gstin] : [])],
    meta: [`Period ${dmy(s.from)} to ${dmy(s.to)}`, `Made on ${dmy(s.today)}`],
    to: { label: s.side === 'customer' ? 'Customer' : 'Supplier', lines: [s.party.name, ...[s.party.address, [s.party.city, s.party.pin].filter(Boolean).join(' - ')].filter(Boolean), ...(s.party.gstin ? ['GSTIN ' + s.party.gstin] : [])] },
    cols: [{ h: 'Date', w: 58 }, { h: 'Particulars', w: 150 }, { h: 'Ref.', w: 75 }, { h: 'Debit Rs.', w: 72, right: true }, { h: 'Credit Rs.', w: 72, right: true }, { h: 'Balance Rs.', w: 88, right: true }],
    rows: [[dmy(s.from), 'Opening balance', '', '', '', drcr(s.opening)],
      ...s.rows.map((r: any) => [dmy(r.date), `${r.what} ${r.number || ''}`, r.ref || '', r.dr ? inr(r.dr) : '', r.cr ? inr(r.cr) : '', drcr(r.balance)]),
      ['', 'Total', '', inr(s.debit), inr(s.credit), ''], [dmy(s.to), 'Closing balance', '', '', '', drcr(s.closing)]],
    bold: [0, s.rows.length + 1, s.rows.length + 2],
    after: s.open.length ? ['Open bills:', ...s.open.map(b => `${b.bill} dated ${dmy(b.date)}${b.due ? ', due ' + dmy(b.due) : ''}: Rs. ${inr(b.amount)} ${b.side}${b.overdue ? ` (${b.overdue} days overdue)` : ''}`),
      '', 'Please tell us within 15 days if anything does not match your books.'] : ['Please tell us within 15 days if anything does not match your books.'],
    sign: `For ${s.company.name}`,
  });
}

/** FLW-09 The receipt that goes to the customer after their money is saved: the VP01 voucher as a PDF, and the words. */
export function receiptText(v: any) {
  const bills = v.lines.flatMap((l: any) => l.bills).filter((b: any) => b.ref_type === 'against').map((b: any) => b.bill);
  const ins = v.instrument;
  return [`Dear ${v.party?.name || 'Sir/Madam'},`, '', `We have received Rs. ${inr(v.amount)} (${v.words}) on ${dmy(v.date)}${ins?.mode ? ' by ' + ins.mode.toUpperCase() + (ins.instrument_no ? ' No. ' + ins.instrument_no : '') : ''}, receipt No. ${v.number}.`,
    ...(bills.length ? [`It is set against: ${bills.join(', ')}.`] : []), ...(ins?.mode === 'cheque' ? ['This receipt is subject to realisation of the cheque.'] : []), '', 'Thank you.', '', 'Regards,', v.us.trade || v.us.name].join('\n');
}

export function receiptPdf(v: any) {
  const a = v.us.address || {}; const ins = v.instrument;
  const rows = v.lines.filter((l: any) => l.cr > 0).flatMap((l: any) => {
    const bills = l.bills.filter((b: any) => b.ref_type !== 'on_account');
    return bills.length ? bills.map((b: any) => [l.ledger, `${b.ref_type === 'advance' ? 'Advance' : b.ref_type === 'new' ? 'New ref.' : 'Against'} ${b.bill}`, inr(b.amount)])
      : [[l.ledger, l.narration || (l.bills.length ? 'On account' : ''), inr(l.cr)]];
  });
  return simplePdf({
    title: v.title, from: [v.us.trade || v.us.name, ...(typeof a === 'string' ? [a] : [a.line1 || a.address, a.line2, [a.city, a.pin].filter(Boolean).join(' - ')].filter(Boolean)), ...(v.us.gstin ? ['GSTIN ' + v.us.gstin] : [])],
    meta: [`No. ${v.number}`, `Date ${dmy(v.date)}`, ...(v.status === 'cancelled' ? ['CANCELLED'] : [])],
    to: { label: 'Received with thanks from', lines: [v.party?.name || '', ...(v.party?.address ? [v.party.address] : []), ...(v.party?.gstin ? ['GSTIN ' + v.party.gstin] : [])] },
    cols: [{ h: 'Account', w: 190 }, { h: 'Against', w: 200 }, { h: 'Amount Rs.', w: 125, right: true }],
    rows: [...rows, ['Total', '', inr(v.amount)]], bold: [rows.length],
    after: [`Amount received: Rs. ${inr(v.amount)}`, `In words: ${v.words}`, `Received in: ${v.via.join(', ')}${ins?.mode ? ' by ' + ins.mode.toUpperCase() + (ins.instrument_no ? ' No. ' + ins.instrument_no : '') + (ins.instrument_date ? ' dated ' + dmy(ins.instrument_date) : '') : ''}`,
      ...(v.narration ? ['Narration: ' + v.narration] : []), ...(ins?.mode === 'cheque' ? ['Subject to realisation of the cheque.'] : [])],
    sign: `For ${v.us.trade || v.us.name}`,
  });
}

export function registerStatements(app: FastifyInstance, db: pg.Pool) {
  const fwd = (req: any) => ({ cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' });
  app.get('/api/statements/:ledger', h(async (req) => buildStatement(app, db, fwd(req), companyOf(req), req.params.ledger, req.query || {})));
  app.get('/api/statements/:ledger/pdf', h(async (req, reply) => {
    const s = await buildStatement(app, db, fwd(req), companyOf(req), req.params.ledger, req.query || {});
    reply.header('content-type', 'application/pdf').header('content-disposition', `attachment; filename="Statement ${s.party.name.replace(/[\\/:*?"<>|]/g, '-')} ${s.from} to ${s.to}.pdf"`);
    return statementPdf(s);
  }));
}
