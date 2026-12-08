// SAL-13 Customer portal. The business makes a private link for a customer; the customer opens it without signing in and
// sees what is due bill by bill, their statement and their invoices, pays by UPI (the business's UPI ID, no payment
// gateway), and reports a payment made. Reported payments wait for the business to check them and post the receipt.
// Only a SHA-256 hash of the link token is stored; links expire and can be revoked.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import { Bad, companyOf, mustEdit, audit, h, str, num, todayIst } from './common.ts';
import { setting } from './settings.ts';
import { pendingBills } from './vouchers.ts';

const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const today = () => todayIst();
const hash = (t: string) => createHash('sha256').update(t).digest('hex');
import { VENDOR_OPEN } from './vendors.ts';
import { RFQ_OPEN } from './sourcing.ts';
import { VP_OPEN } from './vendorportal.ts';
import { DEALER_OPEN } from './dealers.ts';
import { DMS_MORE_OPEN } from './dealerplus.ts';
import { VMS_ONBOARD_OPEN } from '../vms/onboarding.ts';
import { CRM_OPEN } from './crmplus.ts';
import { RISK_OPEN } from '../vms/compliance.ts';
import { VMS_INV_OPEN } from '../vms/invoices.ts';
import { TENDER_OPEN } from '../vms/tenders.ts';
import { AUCTION_OPEN } from '../vms/auctions.ts';
import { PAYRUN_OPEN } from '../vms/payruns.ts';
import { EPD_OPEN } from '../vms/earlypay.ts';
import { PERF_OPEN } from '../vms/performance.ts';
import { HD_PORTAL_OPEN } from '../helpdesk/portal.ts';
import { SUBS_PORTAL_OPEN } from '../subs/portal.ts';
import { RENT_OPEN } from '../rent/portal.ts';
export const PORTAL_OPEN = ['/api/portal/v/:token', '/api/portal/v/:token/invoice/:id', '/api/portal/v/:token/paid', ...VENDOR_OPEN, ...RFQ_OPEN, ...DEALER_OPEN, ...VP_OPEN, ...DMS_MORE_OPEN, ...CRM_OPEN, ...VMS_ONBOARD_OPEN, ...RISK_OPEN, ...VMS_INV_OPEN, ...TENDER_OPEN, ...AUCTION_OPEN, ...PAYRUN_OPEN, ...EPD_OPEN, ...PERF_OPEN, ...HD_PORTAL_OPEN, ...SUBS_PORTAL_OPEN, ...RENT_OPEN];

export function registerPortal(app: FastifyInstance, db: pg.Pool) {
  const inject = async (req: any, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(body.error || 'Could not save', x.statusCode); return body;
  };
  /** The link behind a token, if it is live. Counts the visit. */
  const linkOf = async (token: string, count = false) => {
    if (!/^[A-Za-z0-9_-]{30,60}$/.test(token || '')) throw new Bad('This link is not valid', 404);
    const l = (await db.query(`select p.*, to_char(p.expires_on,'YYYY-MM-DD') expires, l.name party, l.is_bill_wise, l.opening_balance::float ob, c.name company, c.state_code
      from portal_link p join ledger l on l.id = p.ledger_id join company c on c.id = p.company_id where p.token_hash = $1`, [hash(token)])).rows[0];
    if (!l || l.revoked_at) throw new Bad('This link is not valid or has been withdrawn. Ask for a new one.', 404);
    if (l.expires < today()) throw new Bad('This link has expired. Ask for a new one.', 410);
    if (count) await db.query('update portal_link set views = views + 1, last_seen_at = now() where id = $1', [l.id]);
    return l;
  };
  const upiFor = async (c: string, amount: number, note: string) => {
    const id = String(await setting(db, c, 'sales.upi_id') || ''); if (!id || amount <= 0) return null;
    const name = String(await setting(db, c, 'sales.upi_name') || '') || (await db.query('select name from company where id = $1', [c])).rows[0].name;
    return { id, name, amount, link: `upi://pay?pa=${encodeURIComponent(id)}&pn=${encodeURIComponent(name)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}` };
  };

  // ---- what the customer sees -------------------------------------------------------------------------------------
  app.get('/api/portal/v/:token', h(async (req) => {
    const L = await linkOf(req.params.token, true); const c = L.company_id; const q: any = req.query || {};
    const fy = (await db.query(`select to_char(starts_on,'YYYY-MM-DD') s from fiscal_year where company_id = $1 and starts_on <= $2 order by starts_on desc limit 1`, [c, today()])).rows[0]?.s
      ?? (await db.query(`select to_char(books_from,'YYYY-MM-DD') d from company where id = $1`, [c])).rows[0].d;
    const from = isDate(q.from) ? q.from : fy, to = isDate(q.to) ? q.to : today();
    const ob = (await db.query(`select ($2::numeric + coalesce(sum(dr - cr), 0))::float v from book_line where ledger_id = $1 and date < $3`, [L.ledger_id, L.ob, from])).rows[0].v;
    let bal = ob;
    const lines = (await db.query(`select bl.voucher_id, bl.number, bl.base_type, to_char(bl.date,'YYYY-MM-DD') date, bl.dr::float dr, bl.cr::float cr from book_line bl
      where bl.ledger_id = $1 and bl.date between $2 and $3 order by bl.date, bl.number`, [L.ledger_id, from, to])).rows.map((r: any) => ({ ...r, balance: (bal = r2(bal + r.dr - r.cr)) }));
    const due = L.is_bill_wise ? (await pendingBills(db, L.ledger_id)).filter(b => b.pending > 0.004) : [];
    const total = r2((await db.query(`select ($2::numeric + coalesce(sum(dr - cr), 0))::float v from book_line where ledger_id = $1`, [L.ledger_id, L.ob])).rows[0].v);
    const invoices = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date,
        coalesce((v.doc #>> '{totals,total}')::float, (select sum(vl.dr + vl.cr) from voucher_line vl where vl.voucher_id = v.id and vl.ledger_id = v.party_ledger_id)::float) total,
        coalesce((select array_agg(b.bill_name) from bill_ref b join voucher_line vl on vl.id = b.voucher_line_id where vl.voucher_id = v.id and vl.ledger_id = v.party_ledger_id and b.ref_type = 'new'), array[v.number]) bill_names from voucher v join voucher_type vt on vt.id = v.voucher_type_id
      where v.company_id = $1 and v.party_ledger_id = $2 and vt.base_type in ('sales','creditnote','debitnote') and v.status = 'posted' and not v.is_optional and v.date >= $3::date - 400 order by v.date desc limit 100`, [c, L.ledger_id, today()])).rows;
    const pend = new Map(due.map(b => [b.bill_name, b]));
    for (const i of invoices) { const bs = (i.bill_names as string[]).map(n => pend.get(n)).filter(Boolean) as any[]; i.due = r2(bs.reduce((a, b) => a + b.pending, 0)); i.due_date = bs[0]?.due_date ?? null; delete i.bill_names; }
    const bills = [];
    for (const b of due) bills.push({ bill: b.bill_name, date: b.bill_date, due_date: b.due_date, amount: r2(b.pending), overdue: !!b.due_date && b.due_date < today(), upi: await upiFor(c, r2(b.pending), 'Bill ' + b.bill_name) });
    const reported = (await db.query(`select bill_name, amount::float amount, to_char(paid_on,'YYYY-MM-DD') paid_on, status from portal_notice where ledger_id = $1 and created_at > now() - interval '60 days' order by created_at desc`, [L.ledger_id])).rows;
    return { company: L.company, customer: L.party, expires: L.expires, balance: total, opening: r2(ob), from, to, statement: lines, bills, invoices,
      pay_all: total > 0 ? await upiFor(c, total, 'Account ' + L.party) : null, reported };
  }));
  app.get('/api/portal/v/:token/invoice/:id', h(async (req) => {
    const L = await linkOf(req.params.token);
    const v = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, v.doc, vt.base_type kind from voucher v join voucher_type vt on vt.id = v.voucher_type_id
      where v.id = $1 and v.company_id = $2 and v.party_ledger_id = $3 and v.status = 'posted' and vt.base_type in ('sales','creditnote','debitnote')`, [req.params.id, L.company_id, L.ledger_id])).rows[0];
    if (!v) throw new Bad('Invoice not found', 404);
    const lines = (await db.query(`select i.name item, vi.hsn, vi.qty::float qty, vi.uqc, vi.rate::float rate, vi.taxable::float taxable, vi.gst_rate::float gst_rate, (vi.cgst + vi.sgst + vi.igst + vi.cess)::float tax
      from voucher_item vi join item i on i.id = vi.item_id where vi.voucher_id = $1 order by vi.line_no`, [v.id])).rows;
    const due = L.is_bill_wise ? (await pendingBills(db, L.ledger_id)).find(b => b.bill_name === v.number) : null;
    return { number: v.number, date: v.date, kind: v.kind, supplier: v.doc?.supplier ?? { name: L.company }, buyer: v.doc?.buyer ?? { name: L.party }, lines, totals: v.doc?.totals ?? {},
      due: due ? r2(due.pending) : 0, upi: due && due.pending > 0 ? await upiFor(L.company_id, r2(due.pending), 'Invoice ' + v.number) : null };
  }));
  app.post('/api/portal/v/:token/paid', h(async (req) => {
    const L = await linkOf(req.params.token); const b: any = req.body || {};
    const amount = num(b.amount); if (!(amount > 0)) throw new Bad('Enter the amount paid');
    if (!isDate(b.paid_on) || b.paid_on > today()) throw new Bad('Enter the date you paid (not a future date)');
    const mode = ['upi', 'neft', 'rtgs', 'imps', 'cheque', 'cash', 'other'].includes(b.mode) ? b.mode : 'upi';
    const utr = str(b.utr, 30).toUpperCase().replace(/\s/g, ''); if (mode !== 'cash' && !/^[A-Z0-9]{6,22}$/.test(utr)) throw new Bad('Enter the transaction reference (UTR or cheque number)');
    const n = (await db.query(`select count(*)::int n from portal_notice where link_id = $1 and created_at > now() - interval '1 day'`, [L.id])).rows[0].n;
    if (n >= 10) throw new Bad('Too many payments reported today; please call us', 429);
    const bill = str(b.bill, 60) || null;
    const r = (await db.query(`insert into portal_notice (company_id, link_id, ledger_id, bill_name, amount, paid_on, mode, utr, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [L.company_id, L.id, L.ledger_id, bill, amount, b.paid_on, mode, utr || null, str(b.note, 200) || null])).rows[0];
    return { id: r.id, message: 'Thank you. We will check and confirm the payment.' };
  }));

  // ---- the business side ---------------------------------------------------------------------------------------------
  app.get('/api/portal/links', h(async (req) => {
    const c = companyOf(req); const lg = (req.query as any)?.ledger || null;
    return (await db.query(`select p.id, p.ledger_id, l.name party, to_char(p.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') made_on, to_char(p.expires_on,'YYYY-MM-DD') expires_on,
        p.revoked_at is not null revoked, p.expires_on < current_date expired, p.views, to_char(p.last_seen_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') last_seen, u.name made_by
      from portal_link p join ledger l on l.id = p.ledger_id left join app_user u on u.id = p.created_by where p.company_id = $1 and not p.session and ($2::uuid is null or p.ledger_id = $2) order by p.created_at desc limit 300`, [c, lg])).rows;
  }));
  app.post('/api/portal/links', h(async (req) => {
    const c = companyOf(req); const b: any = req.body || {};
    const l = (await db.query(`select l.id, l.name, g.code grp from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code in ('sd','sc')`, [b.ledger_id, c])).rows[0];
    if (!l) throw new Bad('Choose a customer or supplier');
    mustEdit(req, l.grp === 'sc' ? 'pur' : 'sales');   // BUG-23: a supplier's link is purchase work (VE01)
    const days = Math.round(Number(b.days ?? 90)); if (!(days >= 1 && days <= 366)) throw new Bad('A link can last 1 to 366 days');
    if (b.replace !== false) await db.query(`update portal_link set revoked_at = now() where company_id = $1 and ledger_id = $2 and revoked_at is null and not session`, [c, l.id]);
    const token = randomBytes(30).toString('base64url');
    const r = (await db.query(`insert into portal_link (company_id, ledger_id, token_hash, created_by, expires_on) values ($1,$2,$3,$4,current_date + $5::int) returning id, to_char(expires_on,'YYYY-MM-DD') expires_on`,
      [c, l.id, hash(token), req.user.id, days])).rows[0];
    await audit(db, req, 'portal_link', r.id, 'insert', null, { ledger: l.name, days });
    return { id: r.id, token, path: `/#/portal/${token}`, expires_on: r.expires_on, party: l.name };
  }));
  app.post('/api/portal/links/:id/revoke', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req);
    const r = await db.query(`update portal_link set revoked_at = now() where id = $1 and company_id = $2 and revoked_at is null and not session`, [req.params.id, c]); if (!r.rowCount) throw new Bad('Link not found or already withdrawn', 404);
    await audit(db, req, 'portal_link', req.params.id, 'cancel', null, null); return { ok: true };
  }));
  app.get('/api/portal/notices', h(async (req) => {
    const c = companyOf(req); const st = ['new', 'posted', 'rejected'].includes((req.query as any)?.status) ? (req.query as any).status : null;
    return (await db.query(`select n.id, n.ledger_id, l.name party, n.bill_name, n.amount::float amount, to_char(n.paid_on,'YYYY-MM-DD') paid_on, n.mode, n.utr, n.note, n.status, v.number voucher,
        to_char(n.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') reported_at
      from portal_notice n join ledger l on l.id = n.ledger_id left join voucher v on v.id = n.voucher_id where n.company_id = $1 and ($2::text is null or n.status = $2) order by n.created_at desc limit 300`, [c, st])).rows;
  }));
  // Checked against the bank: post the receipt (against the bill when the customer is bill-wise) or reject the report.
  app.post('/api/portal/notices/:id/post', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const n = (await db.query(`select n.*, to_char(n.paid_on,'YYYY-MM-DD') paid, l.is_bill_wise from portal_notice n join ledger l on l.id = n.ledger_id where n.id = $1 and n.company_id = $2`, [req.params.id, c])).rows[0];
    if (!n) throw new Bad('Not found', 404); if (n.status !== 'new') throw new Bad('Already dealt with', 409);
    const bank = (await db.query(`select l.id, g.code from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code in ('bank','bod','cash')`, [b.bank_ledger_id, c])).rows[0];
    if (!bank) throw new Bad('Choose the bank or cash account the money came into');
    const amount = Number(n.amount); const date = isDate(b.date) ? b.date : n.paid;
    let bills: any[] | undefined;
    if (n.is_bill_wise) {
      const p = n.bill_name ? (await pendingBills(db, n.ledger_id)).find(x => x.bill_name === n.bill_name) : null;
      bills = p && p.pending >= amount - 0.004 ? [{ ref_type: 'against', bill_name: n.bill_name, amount }] : [{ ref_type: 'on_account', bill_name: 'On account', amount }];
    }
    const mode = n.mode === 'cash' ? null : n.mode === 'upi' || n.mode === 'other' ? (n.mode === 'upi' ? 'upi' : 'other') : n.mode;
    const v = await inject(req, 'POST', '/api/vouchers', { type: 'receipt', date, narration: `Reported by the customer on the portal${n.utr ? ', ref ' + n.utr : ''}`,
      lines: [{ ledger_id: bank.id, dr: amount, ...(bank.code !== 'cash' && mode ? { bank: { mode, instrument_no: n.utr, instrument_date: n.paid } } : {}) }, { ledger_id: n.ledger_id, cr: amount, ...(bills ? { bills } : {}) }] });
    await db.query(`update portal_notice set status = 'posted', voucher_id = $2, checked_by = $3 where id = $1`, [n.id, v.id, req.user.id]);
    await audit(db, req, 'portal_notice', n.id, 'post', { status: 'new' }, { voucher: v.number }); return { voucher_id: v.id, number: v.number };
  }));
  app.post('/api/portal/notices/:id/reject', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const why = str((req.body as any)?.reason, 200); if (!why) throw new Bad('Say why (for example, not received in the bank)');
    const r = await db.query(`update portal_notice set status = 'rejected', note = coalesce(note || ' | ', '') || $3, checked_by = $4 where id = $1 and company_id = $2 and status = 'new'`, [req.params.id, c, 'Rejected: ' + why, req.user.id]);
    if (!r.rowCount) throw new Bad('Not found or already dealt with', 409);
    await audit(db, req, 'portal_notice', req.params.id, 'cancel', null, { reason: why }); return { ok: true };
  }));
}
