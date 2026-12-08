// The one place where the WhatsApp module reads other modules' tables: customers and their balance, invoices, receipts,
// payslips, approvals, staff, items and sales orders. A standalone WhatsApp edition replaces this file; every other
// wa/* file works on wa_* tables and Marketing's shared contact, template and provider tables only.
import type { Db } from './common.ts';
import { r2 } from './common.ts';
import { pendingBills } from '../routes/vouchers.ts';

/** Last 10 digits of a stored phone, for matching "98765 43210", "+91-98765-43210" and "919876543210" alike. */
const tail = `right(regexp_replace(coalesce(%s, ''), '\\D', '', 'g'), 10)`;
const t10 = (col: string) => tail.replace('%s', col);

/** Who is this mobile in our books: a customer (or supplier) ledger, an employee, a staff user. */
export async function whoIs(db: Db, c: string, phone: string) {
  const p = phone.slice(-10);
  const ledger = (await db.query(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code in ('sd','sc') and l.is_active
    and (${t10(`l.contact->>'mobile'`)} = $2 or ${t10(`l.contact->>'phone'`)} = $2) order by (g.code = 'sd') desc, l.name limit 1`, [c, p])).rows[0] ?? null;
  const employee = (await db.query(`select id, name from employee where company_id = $1 and ${t10('phone')} = $2 and dol is null limit 1`, [c, p])).rows[0] ?? null;
  const user = (await db.query(`select u.id, u.name from app_user u join user_company uc on uc.user_id = u.id and uc.company_id = $1 where ${t10('u.phone')} = $2 limit 1`, [c, p])).rows[0] ?? null;
  return { ledger, employee, user };
}
/** A customer's mobile from the ledger (contact.mobile, else contact.phone). */
export async function ledgerPhone(db: Db, c: string, ledgerId: string) {
  return (await db.query(`select name, coalesce(nullif(contact->>'mobile',''), contact->>'phone') phone from ledger where id = $1 and company_id = $2`, [ledgerId, c])).rows[0] ?? null;
}
export async function balanceOf(db: Db, ledgerId: string) {
  return r2((await db.query(`select (l.opening_balance + coalesce((select sum(dr - cr) from book_line where ledger_id = l.id), 0))::float v from ledger l where l.id = $1`, [ledgerId])).rows[0]?.v ?? 0);
}
/** Recent sales invoices of a customer, with what is still due on each. */
export async function invoicesOf(db: Db, c: string, ledgerId: string, n = 5) {
  const rows = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, coalesce((v.doc #>> '{totals,total}')::float, (select sum(vl.dr) from voucher_line vl where vl.voucher_id = v.id and vl.ledger_id = v.party_ledger_id)::float, 0) total
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and v.party_ledger_id = $2 and vt.base_type = 'sales' and v.status = 'posted' and not v.is_optional order by v.date desc, v.created_at desc limit $3`, [c, ledgerId, n])).rows;
  const pend = new Map((await pendingBills(db, ledgerId)).map(b => [b.bill_name, b.pending]));
  return rows.map((r: any) => ({ ...r, due: r2(Math.max(0, pend.get(r.number) ?? 0)) }));
}
/** One sales invoice or receipt, for a message about it. */
export async function voucherFacts(db: Db, c: string, id: string) {
  const v = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, vt.base_type kind, v.party_ledger_id ledger_id, l.name party, coalesce(nullif(l.contact->>'mobile',''), l.contact->>'phone') phone,
      coalesce((v.doc #>> '{totals,total}')::float, (select sum(vl.dr + vl.cr) from voucher_line vl where vl.voucher_id = v.id and vl.ledger_id = v.party_ledger_id)::float, 0) total, v.status
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id left join ledger l on l.id = v.party_ledger_id where v.id = $1 and v.company_id = $2`, [id, c])).rows[0];
  if (!v) return null;
  if (v.kind === 'receipt' && !v.ledger_id) {   // a receipt names the customer on its credit line
    const p = (await db.query(`select l.id, l.name, coalesce(nullif(l.contact->>'mobile',''), l.contact->>'phone') phone, vl.cr::float amt from voucher_line vl join ledger l on l.id = vl.ledger_id join account_group g on g.id = l.group_id
      where vl.voucher_id = $1 and vl.cr > 0 and g.code in ('sd','sc') order by vl.cr desc limit 1`, [id])).rows[0];
    if (p) Object.assign(v, { ledger_id: p.id, party: p.name, phone: p.phone, total: p.amt });
  }
  if (v.kind === 'receipt') v.total = (await db.query(`select coalesce(sum(cr),0)::float t from voucher_line where voucher_id = $1 and ledger_id = $2`, [id, v.ledger_id])).rows[0].t;
  return v;
}
/** Statement text: last 8 entries and the balance. */
export async function statementText(db: Db, ledgerId: string) {
  const rows = (await db.query(`select to_char(date,'DD-MM-YYYY') d, number, base_type, dr::float dr, cr::float cr from book_line where ledger_id = $1 order by date desc, number desc limit 8`, [ledgerId])).rows.reverse();
  const bal = await balanceOf(db, ledgerId); const f = (n: number) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return { lines: rows.map((r: any) => `${r.d} ${r.base_type} ${r.number ?? ''}: ${r.dr ? f(r.dr) + ' Dr' : f(r.cr) + ' Cr'}`), balance: bal, text: f(Math.abs(bal)) + (bal >= 0 ? ' due from you' : ' advance with us') };
}
export async function openOrdersOf(db: Db, c: string, ledgerId: string) {
  return (await db.query(`select d.number, to_char(d.date,'DD-MM-YYYY') date, coalesce((d.doc #>> '{totals,total}')::float, 0) total, d.approval
    from trade_doc d where d.company_id = $1 and d.party_ledger_id = $2 and d.kind = 'sales_order' and d.status = 'open' order by d.date desc limit 5`, [c, ledgerId])).rows;
}
export async function payslipFacts(db: Db, c: string, id: string) {
  return (await db.query(`select s.id, s.net::float net, p.month, p.status, e.id employee_id, e.name, e.phone from payslip s join payroll_run p on p.id = s.run_id join employee e on e.id = s.employee_id where s.id = $1 and s.company_id = $2`, [id, c])).rows[0] ?? null;
}
/** An approval request and who can decide it (by role or named user), with their mobiles. */
export async function approvalFacts(db: Db, c: string, id: string) {
  const q = (await db.query(`select q.*, q.amount::float amount from approval_request q where q.id = $1 and q.company_id = $2`, [id, c])).rows[0]; if (!q) return null;
  const rule = (await db.query(`select approver_role, approver_user_id from approval_rule where id = $1`, [q.rule_id])).rows[0] ?? {};
  const people = (await db.query(`select distinct u.id, u.name, u.phone from app_user u join user_company uc on uc.user_id = u.id and uc.company_id = $1 left join role r on r.id = uc.role_id
    where u.phone is not null and u.id is distinct from $2 and (u.id = $3 or ($3::uuid is null and r.code = coalesce($4, 'owner')))`, [c, q.requested_by, rule.approver_user_id ?? null, rule.approver_role ?? null])).rows;
  return { ...q, people };
}
export async function catalogueItems(db: Db, c: string) {
  return (await db.query(`select w.item_id, w.code, i.name, coalesce(w.price, i.sale_rate, 0)::float rate, i.uqc, w.active from wa_catalog w join item i on i.id = w.item_id where w.company_id = $1 order by w.code`, [c])).rows;
}
export async function itemsForCatalogue(db: Db, c: string, q: string) {
  return (await db.query(`select id, code, name, sale_rate::float sale_rate from item where company_id = $1 and is_active and ($2 = '' or name ilike '%' || $2 || '%' or code ilike $2 || '%') order by name limit 30`, [c, q])).rows;
}
export async function customers(db: Db, c: string, q: string) {
  return (await db.query(`select l.id, l.name, coalesce(nullif(l.contact->>'mobile',''), l.contact->>'phone') phone from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code = 'sd' and l.is_active
    and ($2 = '' or l.name ilike '%' || $2 || '%') order by l.name limit 30`, [c, q])).rows;
}
export async function addLead(db: Db, c: string, name: string, phone: string, need: string) {
  const old = (await db.query(`select id from lead where company_id = $1 and ${t10('phone')} = $2 and stage not in ('won','lost') limit 1`, [c, phone.slice(-10)])).rows[0];
  if (old) return old.id as string;
  return (await db.query(`insert into lead (company_id, name, phone, source, need) values ($1,$2,$3,'whatsapp',$4) returning id`, [c, name.slice(0, 200), '+' + phone, need.slice(0, 500) || null])).rows[0].id as string;
}
export async function bankLedgers(db: Db, c: string) {
  return (await db.query(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code in ('bank','bod','cash') and l.is_active order by g.code = 'cash', l.name`, [c])).rows;
}
