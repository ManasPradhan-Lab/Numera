// TDS-03: paying the month's TDS or TCS to the government (challan with BSR code and serial), interest for late
// payment, the quarterly statement data (Form 140 for TDS on residents, Form 143 for TCS) and each party's certificate summary.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, num } from './common.ts';
import { saveVoucher, voucherType } from './vouchers.ts';
import { sysLedger } from './gst.ts';
import { setting } from './settings.ts';
import { natureOf } from './tds.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
const D = (s: string) => new Date(s + 'T00:00:00Z');
const iso = (d: Date) => d.toISOString().slice(0, 10);
const isDate = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const kindOf = (k: any): 'tds' | 'tcs' => k === 'tcs' ? 'tcs' : 'tds';
/** Pay by the 7th of the next month; tax of March by 30 April. */
export const depositDue = (month: string) => { const [y, m] = month.split('-').map(Number); return m === 3 ? `${y}-04-30` : iso(new Date(Date.UTC(y, m, 7))); };
/** Months or part of a month from one date to another, counted by calendar month as TRACES does. */
export const monthsOrPart = (from: string, to: string) => { const a = D(from), b = D(to); return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth() + 1; };
/** Interest for paying late: 1.5% a month or part, from the date of deduction or collection (1% for TCS) to the date of payment. */
export function lateInterest(kind: 'tds' | 'tcs', rows: { date: string; tax: number }[], month: string, paidOn: string) {
  if (paidOn <= depositDue(month)) return 0;
  const rate = kind === 'tcs' ? 1 : 1.5;
  return Math.round(rows.reduce((s, r) => s + r.tax * rate / 100 * monthsOrPart(r.date, paidOn), 0));
}
export const quarterOf = (q: string, kind: 'tds' | 'tcs' = 'tds') => {
  if (!/^\d{4}-(04|07|10|01)$/.test(q || '')) throw new Bad('Choose the quarter');
  const [y, m] = q.split('-').map(Number); const months = [0, 1, 2].map(i => { const d = new Date(Date.UTC(y, m - 1 + i, 1)); return iso(d).slice(0, 7); });
  const to = iso(new Date(Date.UTC(y, m + 2, 0)));
  // TDS statements by the last day of the month after the quarter (31 May for Q4); TCS by the 15th.
  const dd = kind === 'tcs' ? '15' : '31';
  const due = m === 4 ? `${y}-07-${dd}` : m === 7 ? `${y}-10-${dd}` : m === 10 ? `${y + 1}-01-${kind === 'tcs' ? '15' : '31'}` : `${y}-05-${dd}`;
  return { from: `${q}-01`, to, months, due, label: `Q${m === 4 ? 1 : m === 7 ? 2 : m === 10 ? 3 : 4} ${m === 1 ? `${y - 1}-${String(y).slice(2)}` : `${y}-${String(y + 1).slice(2)}`}` };
};

async function openEntries(db: Db, c: string, kind: string, month?: string) {
  return (await db.query(`select e.id, to_char(e.date,'YYYY-MM-DD') date, to_char(e.date,'YYYY-MM') as month, e.tax::float tax, l.name party, v.number
    from tds_entry e join voucher v on v.id = e.voucher_id and v.status = 'posted' join ledger l on l.id = e.party_ledger_id
    where e.company_id = $1 and e.kind = $2 and e.tax > 0 and not exists (select 1 from tds_challan ch join voucher cv on cv.id = ch.voucher_id and cv.status = 'posted' where ch.id = e.challan_id) and ($3::text is null or to_char(e.date,'YYYY-MM') = $3) order by e.date`, [c, kind, month ?? null])).rows;
}

/** Months with tax not yet paid, with due dates and interest if paid today. */
export async function deposits(db: Db, c: string, q: any) {
  const kind = kindOf(q.kind); const on = isDate(q.on) ? q.on : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const open = await openEntries(db, c, kind); const months = [...new Set(open.map((r: any) => r.month))].sort();
  const pending = months.map(m => { const rows = open.filter((r: any) => r.month === m); const due = depositDue(m);
    return { month: m, entries: rows.length, tax: r2(rows.reduce((s: number, r: any) => s + r.tax, 0)), due, overdue: on > due, interest_today: lateInterest(kind, rows, m, on) }; });
  const challans = (await db.query(`select ch.id, ch.month, to_char(ch.paid_on,'YYYY-MM-DD') paid_on, ch.bsr_code, ch.challan_no, ch.tax::float tax, ch.interest::float interest, ch.fee::float fee, v.number voucher, v.id voucher_id,
      (select count(*)::int from tds_entry e where e.challan_id = ch.id) entries
    from tds_challan ch left join voucher v on v.id = ch.voucher_id where ch.company_id = $1 and ch.kind = $2 and (v.id is null or v.status = 'posted') order by ch.paid_on desc`, [c, kind])).rows;
  return { kind, on, pending, challans };
}

/** Quarterly statement: challans of the quarter with the deductee (or collectee) rows paid by each. */
export async function statement(db: Db, c: string, q: any) {
  const kind = kindOf(q.kind); const Q = quarterOf(q.quarter, kind);
  const co = (await db.query(`select c.name, c.legal_name, c.pan, c.address, c.phone, c.email, c.state_code from company c where c.id = $1`, [c])).rows[0];
  const tan = String(await setting(db, c, 'tds.tan') || '').replace(/"/g, '');
  const rows = (await db.query(`select e.id, to_char(e.date,'YYYY-MM-DD') date, e.nature, e.pay_code, e.amount_paid::float amount_paid, e.base::float base, e.rate::float rate, e.tax::float tax, e.reason,
      e.pan, l.name party, (select ch.id from tds_challan ch join voucher cv on cv.id = ch.voucher_id and cv.status = 'posted' where ch.id = e.challan_id) challan_id, v.number, t.cert_no
    from tds_entry e join voucher v on v.id = e.voucher_id and v.status = 'posted' join ledger l on l.id = e.party_ledger_id left join tds_cert t on t.id = e.cert_id
    where e.company_id = $1 and e.kind = $2 and e.date between $3 and $4 and (e.tax > 0 or e.reason = 'lower_cert') order by e.date, v.number`, [c, kind, Q.from, Q.to])).rows
    .map((r: any) => ({ ...r, pan: r.pan || 'PANNOTAVBL', section: natureOf(r.nature)?.sec, flag: r.reason === 'lower_cert' ? 'A' : r.reason === 'no_pan' ? 'C' : '' }));
  const ids = [...new Set(rows.map((r: any) => r.challan_id).filter(Boolean))];
  const challans = ids.length ? (await db.query(`select id, month, to_char(paid_on,'YYYY-MM-DD') paid_on, bsr_code, challan_no, tax::float tax, interest::float interest, fee::float fee from tds_challan where id = any($1) order by paid_on`, [ids])).rows : [];
  const problems: string[] = [];
  if (!/^[A-Z]{4}\d{5}[A-Z]$/.test(tan)) problems.push('Enter the company’s TAN in Settings (TDS)');
  const unpaid = rows.filter((r: any) => !r.challan_id && r.tax > 0); if (unpaid.length) problems.push(`${unpaid.length} ${kind.toUpperCase()} entr${unpaid.length > 1 ? 'ies are' : 'y is'} not yet paid to the government`);
  const noPan = rows.filter((r: any) => r.pan === 'PANNOTAVBL').length; if (noPan) problems.push(`${noPan} entr${noPan > 1 ? 'ies have' : 'y has'} no PAN (taken at the higher rate; reported as PANNOTAVBL)`);
  const late = challans.filter((ch: any) => ch.paid_on > depositDue(ch.month) && !ch.interest); if (late.length) problems.push(`${late.length} challan${late.length > 1 ? 's were' : ' was'} paid late without interest`);
  const tot = (k: string, list: any[]) => r2(list.reduce((s, r) => s + Number(r[k] || 0), 0));
  const short = challans.filter((ch: any) => Math.abs(tot('tax', rows.filter((r: any) => r.challan_id === ch.id)) - ch.tax) > 0.5);
  if (short.length) problems.push(`${short.length} challan${short.length > 1 ? 's do' : ' does'} not match the entries now on the bills (a bill paid for was changed or cancelled): the difference stays as excess paid`);
  return { kind, form: kind === 'tds' ? '140' : '143', quarter: Q.label, from: Q.from, to: Q.to, due: Q.due, deductor: { tan, name: co.legal_name || co.name, pan: co.pan, address: co.address, phone: co.phone, email: co.email, state: co.state_code },
    challans: challans.map((ch: any) => ({ ...ch, rows: rows.filter((r: any) => r.challan_id === ch.id).length, booked: tot('tax', rows.filter((r: any) => r.challan_id === ch.id)) })),
    rows, totals: { paid: tot('amount_paid', rows), tax: tot('tax', rows), deposited: tot('tax', challans) }, problems, ready: !problems.length };
}

/** Each party's tax for the quarter with the challans that paid it: the data on Form 131 (TDS) or 133 (TCS). */
export async function certificates(db: Db, c: string, q: any) {
  const s = await statement(db, c, q); const by = new Map<string, any>();
  const chById = new Map(s.challans.map((ch: any) => [ch.id, ch]));
  for (const r of s.rows) { const k = r.party + '|' + r.pan; const p = by.get(k) || { party: r.party, pan: r.pan, paid: 0, tax: 0, rows: [] as any[] };
    p.paid = r2(p.paid + r.amount_paid); p.tax = r2(p.tax + r.tax); p.rows.push({ ...r, challan: r.challan_id ? chById.get(r.challan_id) : null }); by.set(k, p); }
  return { form: s.kind === 'tds' ? '131' : '133', quarter: s.quarter, deductor: s.deductor, parties: [...by.values()].sort((a, b) => a.party.localeCompare(b.party)) };
}

export function registerTdsReturn(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/tds/deposits', h(async (req) => deposits(db, companyOf(req), req.query)));
  app.get('/api/tds/statement', h(async (req) => statement(db, companyOf(req), req.query)));
  app.get('/api/tds/certificates', h(async (req) => certificates(db, companyOf(req), req.query)));
  /** Pay one month's TDS or TCS: a payment voucher from the bank, linked to the month's entries. */
  app.post('/api/tds/challans', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {}; const kind = kindOf(b.kind);
    if (!/^\d{4}-\d{2}$/.test(b.month || '')) throw new Bad('Choose the month the tax was deducted');
    if (!isDate(b.paid_on)) throw new Bad('Enter the date paid');
    const bsr = String(b.bsr_code || '').trim(), no = String(b.challan_no || '').trim();
    if (!/^\d{7}$/.test(bsr)) throw new Bad('The BSR code has 7 digits (on the challan receipt)');
    if (!/^\d{5}$/.test(no)) throw new Bad('The challan serial number has 5 digits');
    const bank = (await db.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code in ('bank','cash','bod')`, [b.bank_ledger_id, c])).rows[0];
    if (!bank) throw new Bad('Choose the bank account the tax is paid from');
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const rows = await openEntries(cl, c, kind, b.month); if (!rows.length) throw new Bad(`No ${kind.toUpperCase()} of ${b.month} is waiting to be paid`);
      if (b.paid_on < rows[rows.length - 1].date) throw new Bad('The payment date is before some of the month’s entries');
      const tax = r2(rows.reduce((s: number, r: any) => s + r.tax, 0));
      const due = lateInterest(kind, rows, b.month, b.paid_on);
      const interest = b.interest === undefined || b.interest === '' ? due : num(b.interest), fee = num(b.fee || 0);
      if (interest < 0 || fee < 0) throw new Bad('Interest and fee cannot be negative');
      if (interest < due) throw new Bad(`Paid after the due date (${depositDue(b.month).split('-').reverse().join('-')}): interest of at least ₹${due} is payable`);
      const lines: any[] = [{ ledger_id: await sysLedger(cl, c, kind === 'tds' ? 'tds_pay' : 'tcs_pay', kind === 'tds' ? 'TDS Payable' : 'TCS Payable'), dr: tax }];
      if (interest || fee) lines.push({ ledger_id: await sysLedger(cl, c, 'tds_interest', 'Interest and Fee on TDS/TCS', 'ie'), dr: r2(interest + fee) });
      lines.push({ ledger_id: bank.id, cr: r2(tax + interest + fee) });
      const v = await saveVoucher(cl, req, c, await voucherType(cl, c, 'payment'), { date: b.paid_on, status: 'posted', ref_no: `${bsr}/${no}`, lines,
        narration: `${kind.toUpperCase()} of ${b.month} paid: BSR ${bsr}, challan ${no}${interest ? `, interest ${interest}` : ''}${fee ? `, fee ${fee}` : ''}` }, null);
      const ch = (await cl.query(`insert into tds_challan (company_id, kind, month, paid_on, bsr_code, challan_no, tax, interest, fee, voucher_id, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
        [c, kind, b.month, b.paid_on, bsr, no, tax, interest, fee, v.id, req.user.id])).rows[0];
      await cl.query(`update tds_entry set challan_id = $1 where id = any($2)`, [ch.id, rows.map((r: any) => r.id)]);
      await audit(cl, req, 'tds_challan', ch.id, 'insert', null, { kind, month: b.month, bsr, no, tax, interest, fee, entries: rows.length });
      await cl.query('commit');
      return { id: ch.id, voucher: v.number, tax, interest, fee, entries: rows.length };
    } catch (e: any) { await cl.query('rollback').catch(() => {}); if (e?.code === '23505') throw new Bad('That challan (BSR code, date and serial) is already entered', 409); throw e; } finally { cl.release(); }
  }));
}
