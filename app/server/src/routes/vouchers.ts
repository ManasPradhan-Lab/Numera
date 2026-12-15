// Vouchers: contra, payment, receipt, journal, sales, purchase, credit/debit note, reversing journal, memo.
// Rules checked here give clear messages; the database also refuses unbalanced posted vouchers and locked dates.
import { paymentStops } from '../vms/compliance.ts';
import { paymentHolds } from '../vms/match.ts';
import { approvalRule, requestApproval } from './approvals.ts';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { landedUsing } from './landed.ts';
import { Bad, companyOf, mustEdit, audit, str, num, h } from './common.ts';
import { irnGuard } from './einvoice.ts';
import { ewbGuard } from './ewaybill.ts';
import { revalueReceipt } from './orders.ts';
import { checkNegative } from './stock.ts';

type Bill = { ref_type: string; bill_name: string; due_date?: string | null; amount: number; fx_amount?: number | null };
type Fx = { currency: string; amount: number; rate: number };
type Line = { ledger_id: string; dr: number; cr: number; narration?: string; fx?: Fx | null; bills?: Bill[]; cost?: { cost_centre_id: string; amount: number }[];
  bank?: { mode: string; instrument_no?: string; instrument_date?: string | null; favouring?: string } | null };
type LedgerInfo = { id: string; name: string; is_bill_wise: boolean; is_active: boolean; codes: string[]; currency: string | null; nature: string };
const r2 = (n: number) => Math.round(n * 100) / 100;

const CASH_BANK = ['cash', 'bank', 'bod'];
const PARTY = ['sd', 'sc'];
const REF_TYPES = ['new', 'against', 'advance', 'on_account'];
const MODES = ['cheque', 'neft', 'rtgs', 'imps', 'upi', 'card', 'dd', 'other'];
const isDate = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const is = (l: LedgerInfo, codes: string[]) => l.codes.some(c => codes.includes(c));

/** For each ledger: the codes of its group and all parent groups (so sub-groups of Bank Accounts count as bank). */
async function ledgerInfo(db: pg.Pool | pg.PoolClient, company: string, ids: string[]) {
  const r = await db.query(`
    with recursive chain(ledger_id, gid, code, parent_id) as (
      select l.id, g.id, g.code, g.parent_id from ledger l join account_group g on g.id = l.group_id
      where l.company_id = $1 and l.id = any($2::uuid[])
      union all
      select c.ledger_id, p.id, p.code, p.parent_id from chain c join account_group p on p.id = c.parent_id)
    select l.id, l.name, l.is_bill_wise, l.is_active, nullif(l.currency, 'INR') currency, (select nature from account_group where id = l.group_id) nature, coalesce(array_agg(c.code) filter (where c.code is not null), '{}') codes
    from ledger l left join chain c on c.ledger_id = l.id
    where l.company_id = $1 and l.id = any($2::uuid[]) group by l.id`, [company, ids]);
  return new Map<string, LedgerInfo>(r.rows.map((x: LedgerInfo) => [x.id, x]));
}

/** Clean the posted body into lines, and check every rule. Returns the lines ready to save. */
export async function checkVoucher(db: pg.Pool | pg.PoolClient, company: string, base: string, body: any, posting: boolean) {
  const raw: any[] = Array.isArray(body?.lines) ? body.lines : [];
  const lines: Line[] = raw.filter(l => l && l.ledger_id && (num(l.dr) || num(l.cr))).map(l => ({
    ledger_id: String(l.ledger_id), dr: num(l.dr), cr: num(l.cr), narration: str(l.narration, 300) || undefined,
    bills: Array.isArray(l.bills) ? l.bills.filter((b: any) => b && num(b.amount)).map((b: any) => ({
      ref_type: str(b.ref_type, 20) || 'new', bill_name: str(b.bill_name, 60), due_date: isDate(b.due_date) ? b.due_date : null, amount: num(b.amount) })) : [],
    cost: Array.isArray(l.cost) ? l.cost.filter((c: any) => c && c.cost_centre_id && num(c.amount)).map((c: any) => ({ cost_centre_id: String(c.cost_centre_id), amount: num(c.amount) })) : [],
    fx: l.fx && l.fx.currency ? { currency: str(l.fx.currency, 3).toUpperCase(), amount: num(l.fx.amount), rate: Number(l.fx.rate) || 0 } : null,
    bank: l.bank && l.bank.mode ? { mode: str(l.bank.mode, 10), instrument_no: str(l.bank.instrument_no, 40), instrument_date: isDate(l.bank.instrument_date) ? l.bank.instrument_date : null, favouring: str(l.bank.favouring, 100) } : null,
  }));
  const where = (i: number) => `Line ${i + 1}`;
  lines.forEach((l, i) => {
    if (l.dr < 0 || l.cr < 0) throw new Bad(`${where(i)}: amounts cannot be negative`);
    if (l.dr && l.cr) throw new Bad(`${where(i)}: a line is either debit or credit, not both`);
  });
  if (posting && lines.length < 2) throw new Bad('A voucher needs at least two lines (one debit and one credit)');
  const info = await ledgerInfo(db, company, [...new Set(lines.map(l => l.ledger_id))]);
  // VMS-02: a blocked supplier is not paid.
  if (posting && base === 'payment') { const stop = await paymentStops(db, company, [...new Set(lines.filter(l => l.dr > 0).map(l => l.ledger_id))]); if (stop) throw new Bad(stop);
    // VMS-04: a bill on payment hold (three-way match exception or put by hand) is not paid.
    const held = await paymentHolds(db, company, lines.filter(l => l.dr > 0)); if (held) throw new Bad(held); }
  const ccIds = [...new Set(lines.flatMap(l => l.cost!.map(c => c.cost_centre_id)))];
  const ccInfo = new Map<string, any>(ccIds.length ? (await db.query(`select cc.id, cc.name, cc.is_job, cc.job_status, to_char(cc.closed_on, 'YYYY-MM-DD') closed_on, coalesce(cat.name, 'Primary Cost Category') category,
    coalesce(cat.for_revenue, true) for_revenue, coalesce(cat.for_other, true) for_other from cost_centre cc left join cost_category cat on cat.id = cc.category_id
    where cc.company_id = $1 and cc.id::text = any($2)`, [company, ccIds])).rows.map((x: any) => [x.id, x]) : []);
  lines.forEach((l, i) => {
    const L = info.get(l.ledger_id);
    if (!L) throw new Bad(`${where(i)}: choose a ledger`);
    if (!L.is_active) throw new Bad(`${where(i)}: ${L.name} is inactive`);
    // Foreign currency: the rupee amount is always foreign amount × rate; bills on such a line are given in the foreign currency.
    if (l.fx && !L.currency) throw new Bad(`${where(i)}: ${L.name} is kept in rupees; foreign currency goes on a ledger set to that currency`);
    if (L.currency) {
      if (!l.fx) throw new Bad(`${where(i)}: ${L.name} is kept in ${L.currency}; give the ${L.currency} amount and the rate`);
      if (l.fx.currency !== L.currency) throw new Bad(`${where(i)}: ${L.name} is kept in ${L.currency}, not ${l.fx.currency}`);
      if (!(l.fx.amount > 0)) throw new Bad(`${where(i)}: give the ${L.currency} amount`);
      if (!(l.fx.rate > 0) || l.fx.rate > 100000) throw new Bad(`${where(i)}: give the exchange rate (rupees for 1 ${L.currency})`);
      const inr = r2(l.fx.amount * l.fx.rate);
      if (l.dr) l.dr = inr; else l.cr = inr;
      if (l.bills!.length) {
        const fs = r2(l.bills!.reduce((a, b) => a + b.amount, 0));
        if (fs !== l.fx.amount) throw new Bad(`${where(i)}: bill-wise amounts (${L.currency} ${fs}) must add up to the line (${L.currency} ${l.fx.amount})`);
        let left = inr;
        l.bills!.forEach((b, k) => { b.fx_amount = b.amount; b.amount = k === l.bills!.length - 1 ? r2(left) : r2(b.amount * l.fx!.rate); left -= b.amount; });
      }
    }
    const amt = l.dr || l.cr;
    for (const b of l.bills!) {
      if (b.ref_type === 'fifo') { if (l.bills!.length > 1 || l.fx) throw new Bad(`${where(i)}: "oldest bills first" is for one rupee amount on the line`); continue; }   // FLW-06, expanded when saved
      if (!REF_TYPES.includes(b.ref_type)) throw new Bad(`${where(i)}: bill type must be new, against, advance or on account`);
      if (b.amount < 0) throw new Bad(`${where(i)}: bill amounts cannot be negative`);
      if (!b.bill_name && b.ref_type === 'against') throw new Bad(`${where(i)}: give the bill number it settles`);
    }
    if (l.bills!.length) {
      const s = Math.round(l.bills!.reduce((a, b) => a + b.amount, 0) * 100) / 100;
      if (s !== amt) throw new Bad(`${where(i)}: bill-wise amounts (${s}) must add up to the line amount (${amt})`);
    }
    if (l.cost!.length) {
      // ACC-19: within each cost category the split must add up to the line; a line can be split in several categories.
      const byCat = new Map<string, number>();
      for (const cc of l.cost!) { const C = ccInfo.get(cc.cost_centre_id); if (!C) throw new Bad(`${where(i)}: choose a cost centre of this company`);
        byCat.set(C.category, r2((byCat.get(C.category) || 0) + cc.amount)); }
      for (const [cat, s] of byCat) if (s !== amt) throw new Bad(`${where(i)}: cost centre amounts${byCat.size > 1 ? ` in ${cat}` : ''} (${s}) must add up to the line amount (${amt})`);
      if (new Set(l.cost!.map(c => c.cost_centre_id)).size !== l.cost!.length) throw new Bad(`${where(i)}: a cost centre is given twice`);
      for (const cc of l.cost!) { const C = ccInfo.get(cc.cost_centre_id)!;
        if (C.is_job && C.job_status === 'closed' && (!C.closed_on || !isDate(body?.date) || body.date > C.closed_on)) throw new Bad(`${where(i)}: job ${C.name} is closed${C.closed_on ? ' from ' + C.closed_on : ''}; reopen it to book more to it`);
        const rev = 'IE'.includes(L.nature); if (rev ? !C.for_revenue : !C.for_other) throw new Bad(`${where(i)}: ${L.name} cannot be allocated to ${C.category} (${rev ? 'income and expense' : 'asset and liability'} lines are not allowed in that category)`); }
    }
    if (l.bank) {
      if (!is(L, CASH_BANK) || L.codes.includes('cash')) throw new Bad(`${where(i)}: cheque or transfer details go on a bank ledger line`);
      if (!MODES.includes(l.bank.mode)) throw new Bad(`${where(i)}: unknown payment mode`);
    }
  });
  const dr = Math.round(lines.reduce((a, l) => a + l.dr, 0) * 100) / 100;
  const cr = Math.round(lines.reduce((a, l) => a + l.cr, 0) * 100) / 100;
  if (posting && dr !== cr) throw new Bad(`Debit (${dr}) and credit (${cr}) must be equal; difference ${Math.round((dr - cr) * 100) / 100}`);
  if (posting && dr === 0) throw new Bad('The voucher has no amount');

  const L = (l: Line) => info.get(l.ledger_id)!;
  if (posting) {
    if (base === 'contra' && lines.some(l => !is(L(l), CASH_BANK))) throw new Bad('Contra is only for cash and bank ledgers (deposits, withdrawals, transfers)');
    if (base === 'payment' && !lines.some(l => l.cr && is(L(l), CASH_BANK))) throw new Bad('A payment must credit a cash or bank ledger');
    if (base === 'receipt' && !lines.some(l => l.dr && is(L(l), CASH_BANK))) throw new Bad('A receipt must debit a cash or bank ledger');
    if (base === 'sales' && !lines.some(l => l.cr && is(L(l), ['sales']))) throw new Bad('A sales voucher must credit a ledger under Sales Accounts');
    if (base === 'purchase' && !lines.some(l => l.dr && is(L(l), ['pur', 'fa']))) throw new Bad('A purchase voucher must debit a ledger under Purchase Accounts or Fixed Assets');
    if (base === 'creditnote' && !lines.some(l => l.cr && is(L(l), PARTY))) throw new Bad('A credit note must credit a party (customer or supplier)');
    if (base === 'debitnote' && !lines.some(l => l.dr && is(L(l), PARTY))) throw new Bad('A debit note must debit a party (customer or supplier)');
    if (base === 'journal' && lines.every(l => is(L(l), CASH_BANK))) throw new Bad('Cash and bank transfers go in a contra voucher, not a journal');
  }
  const party = lines.find(l => is(L(l), PARTY));
  return { lines, info, dr, party: party?.ledger_id ?? null };
}

/** FLW-06 Split an amount over the pending bills it can settle, oldest first (a credit settles receivables, a debit payables); the rest on account. */
export async function oldestFirst(db: pg.Pool | pg.PoolClient, ledgerId: string, side: 'dr' | 'cr', amount: number, exceptVoucher: string | null = null): Promise<Bill[]> {
  const out: Bill[] = []; let left = Math.round(amount * 100) / 100;
  for (const p of await pendingBills(db, ledgerId, exceptVoucher)) {
    if (left <= 0) break;
    if (!((side === 'cr' && p.pending > 0) || (side === 'dr' && p.pending < 0))) continue;
    const take = Math.round(Math.min(left, Math.abs(p.pending)) * 100) / 100;
    out.push({ ref_type: 'against', bill_name: p.bill_name, amount: take }); left = Math.round((left - take) * 100) / 100;
  }
  if (left > 0) out.push({ ref_type: 'on_account', bill_name: '', amount: left });
  return out;
}

/** Pending bills of a party ledger: new bills less amounts settled against them. Positive = receivable side (Dr). */
export async function pendingBills(db: pg.Pool | pg.PoolClient, ledgerId: string, exceptVoucher: string | null = null) {
  return (await db.query(`
    select b.bill_name, min(b.due_date) due_date, min(v.date) bill_date,
      sum((case when vl.dr > 0 then 1 else -1 end) * b.amount)::float pending,
      case when bool_or(b.fx_amount is not null and b.ref_type = 'new') then sum((case when vl.dr > 0 then 1 else -1 end) * coalesce(b.fx_amount, 0))::float end pending_fx
    from bill_ref b join voucher_line vl on vl.id = b.voucher_line_id join voucher v on v.id = vl.voucher_id
    where vl.ledger_id = $1 and v.status = 'posted' and not v.is_optional and b.ref_type <> 'on_account' and ($2::uuid is null or v.id <> $2)
    group by b.bill_name having case when bool_or(b.fx_amount is not null and b.ref_type = 'new')
        then abs(sum((case when vl.dr > 0 then 1 else -1 end) * coalesce(b.fx_amount, 0))) > 0.004
        else abs(sum((case when vl.dr > 0 then 1 else -1 end) * b.amount)) > 0.004 end
    order by min(v.date), b.bill_name`, [ledgerId, exceptVoucher])).rows as { bill_name: string; due_date: string; bill_date: string; pending: number; pending_fx: number | null }[];
}

/** Save a voucher (new or existing) with all rules; numbering, bills, cost centres, bank details. */
export async function saveVoucher(client: pg.PoolClient, req: any, c: string, t: any, body: any, existing: any | null) {
  const status = body?.status === 'draft' ? 'draft' : 'posted';
  if ((await client.query(`select value from company_setting where company_id = $1 and key = 'inv.inventory_only'`, [c])).rows[0]?.value === true)
    throw new Bad('This company keeps stock only, without accounts: use goods receipts, delivery challans and stock entries (or switch it off in Company Settings)', 409);
  if (!isDate(body?.date)) throw new Bad('Enter the voucher date');
  const fy = (await client.query('select status from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on', [c, body.date])).rows[0];
  if (!fy) throw new Bad('The date is outside every financial year of this company');
  if (fy.status === 'closed') throw new Bad('That financial year is closed');
  const reverse_on = isDate(body?.reverse_on) ? body.reverse_on : null;
  if (t.base_type === 'revjournal' && !reverse_on) throw new Bad('A reversing journal needs the date it reverses on');
  if (reverse_on && reverse_on <= body.date) throw new Bad('The reversing date must be after the voucher date');
  const { lines, info, party } = await checkVoucher(client, c, t.base_type, body, status === 'posted');

  // Bill-wise: party ledgers marked bill-wise get a default reference; "against" must not exceed what is pending.
  for (const l of lines) {
    const L = info.get(l.ledger_id)!;
    if (L.is_bill_wise && !l.bills!.length) l.bills = [{ ref_type: ['receipt', 'payment'].includes(t.base_type) ? 'on_account' : 'new', bill_name: '', amount: l.dr || l.cr, fx_amount: l.fx?.amount ?? null }];
    // FLW-06 "Oldest bills first": one amount settles the party's pending bills from the oldest; anything left stays on account.
    if (l.bills!.length === 1 && l.bills![0].ref_type === 'fifo') l.bills = await oldestFirst(client, l.ledger_id, l.dr ? 'dr' : 'cr', l.dr || l.cr, existing?.id ?? null);
    for (const b of l.bills!.filter(b => b.ref_type === 'against')) {
      const p = (await pendingBills(client, l.ledger_id, existing?.id ?? null)).find(x => x.bill_name === b.bill_name);
      if (!p) throw new Bad(`${L.name}: no pending bill ${b.bill_name}`);
      const sideOk = (p.pending > 0 && l.cr > 0) || (p.pending < 0 && l.dr > 0);
      if (!sideOk) throw new Bad(`${L.name}: bill ${b.bill_name} is settled from the other side`);
      if (p.pending_fx != null && b.fx_amount != null) {
        if (b.fx_amount - Math.abs(p.pending_fx) > 0.004) throw new Bad(`${L.name}: only ${L.currency} ${Math.abs(p.pending_fx)} is pending on bill ${b.bill_name}`);
      } else if (b.amount - Math.abs(p.pending) > 0.004) throw new Bad(`${L.name}: only ${Math.abs(p.pending)} is pending on bill ${b.bill_name}`);
    }
  }

  // Branch and GSTIN: the voucher's branch decides its GST registration and, if it has one, its own number series.
  let branch: any = null;
  if (body?.branch_id) {
    branch = (await client.query('select id, gst_registration_id from branch where id = $1 and company_id = $2', [body.branch_id, c])).rows[0];
    if (!branch) throw new Bad('Choose a branch of this company');
  } else if (existing?.branch_id) branch = { id: existing.branch_id, gst_registration_id: existing.gst_registration_id };
  const series = (existing?.number ? existing.series_id : null) ?? (await client.query(`select id from number_series where voucher_type_id = $1
      order by (branch_id is not distinct from $2) and $2 is not null desc, (gst_registration_id is not distinct from $3) and $3 is not null desc, is_default desc limit 1`,
    [t.id, branch?.id ?? null, branch?.gst_registration_id ?? null])).rows[0]?.id ?? t.series_id;
  let number = existing?.number ?? null;
  if (!number && status === 'posted' && series) number = (await client.query('select next_voucher_number($1, $2) n', [series, body.date])).rows[0].n;
  const vals = [c, t.id, number, series, body.date, party, str(body.ref_no, 40) || null, isDate(body.ref_date) ? body.ref_date : null,
    str(body.narration, 1000) || null, status, !!body.is_optional || t.base_type === 'memo', !!body.is_postdated, reverse_on, branch?.id ?? null, branch?.gst_registration_id ?? null, req.user.id];
  let v: any;
  if (existing) {
    v = (await client.query(`update voucher set voucher_type_id=$2, number=$3, series_id=$4, date=$5, party_ledger_id=$6, ref_no=$7, ref_date=$8,
      narration=$9, status=$10, is_optional=$11, is_postdated=$12, reverse_on=$13, branch_id=$14, gst_registration_id=$15, updated_at=now() where id=$16 and company_id=$1 returning *`, [...vals.slice(0, 15), existing.id])).rows[0];
    await client.query('delete from voucher_line where voucher_id = $1', [v.id]);
  } else {
    v = (await client.query(`insert into voucher (company_id, voucher_type_id, number, series_id, date, party_ledger_id, ref_no, ref_date, narration, status,
      is_optional, is_postdated, reverse_on, branch_id, gst_registration_id, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning *`, vals)).rows[0];
  }
  let n = 0;
  for (const l of lines) {
    const vl = (await client.query('insert into voucher_line (voucher_id, line_no, ledger_id, dr, cr, narration, fx_currency, fx_amount, fx_rate) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id',
      [v.id, ++n, l.ledger_id, l.dr, l.cr, l.narration ?? null, l.fx?.currency ?? null, l.fx?.amount ?? null, l.fx?.rate ?? null])).rows[0].id;
    for (const b of l.bills!) await client.query('insert into bill_ref (voucher_line_id, ref_type, bill_name, due_date, amount, fx_amount) values ($1,$2,$3,$4,$5,$6)',
      [vl, b.ref_type, b.bill_name || number || 'Draft', b.due_date ?? null, b.amount, b.fx_amount ?? null]);
    for (const cc of l.cost!) await client.query('insert into cost_allocation (voucher_line_id, cost_centre_id, amount) select $1, id, $3 from cost_centre where id = $2 and company_id = $4',
      [vl, cc.cost_centre_id, cc.amount, c]);
    if (l.bank) await client.query('insert into bank_instrument (voucher_line_id, mode, instrument_no, instrument_date, favouring) values ($1,$2,$3,$4,$5)',
      [vl, l.bank.mode, l.bank.instrument_no || null, l.bank.instrument_date, l.bank.favouring || null]);
  }
  return v;
}

/** A voucher type of the company, by id, code or base type. */
export async function voucherType(db: pg.Pool | pg.PoolClient, c: string, key: unknown) {
  const t = (await db.query(`select vt.*, (select id from number_series s where s.voucher_type_id = vt.id and s.is_default limit 1) series_id
    from voucher_type vt where vt.company_id = $1 and (vt.id::text = $2 or vt.code = $2 or vt.base_type = $2) and vt.is_active
    order by (vt.id::text = $2) desc, (vt.code = $2) desc limit 1`, [c, String(key ?? '')])).rows[0];
  if (!t) throw new Bad('Choose a voucher type');
  return t;
}

export function registerVouchers(app: FastifyInstance, db: pg.Pool) {
  const typeOf = (c: string, key: unknown) => voucherType(db, c, key);


  const tx = async <T>(fn: (cl: pg.PoolClient) => Promise<T>) => {
    const cl = await db.connect();
    try { await cl.query('begin'); const r = await fn(cl); await cl.query('commit'); return r; }
    catch (e) { await cl.query('rollback').catch(() => {}); throw e; }
    finally { cl.release(); }
  };

  async function full(c: string, id: string) {
    const v = (await db.query(`select v.*, to_char(v.date,'YYYY-MM-DD') date, to_char(v.reverse_on,'YYYY-MM-DD') reverse_on, to_char(v.ref_date,'YYYY-MM-DD') ref_date,
        vt.code type_code, vt.base_type, vt.name type_name from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.id = $1 and v.company_id = $2`, [id, c])).rows[0];
    if (!v) throw new Bad('No such voucher', 404);
    v.lines = (await db.query(`select vl.id, vl.line_no, vl.ledger_id, l.name ledger, vl.dr::float dr, vl.cr::float cr, vl.narration,
        case when vl.fx_currency is not null then json_build_object('currency', vl.fx_currency, 'amount', vl.fx_amount::float, 'rate', vl.fx_rate::float) end fx,
        coalesce((select json_agg(json_build_object('ref_type', b.ref_type, 'bill_name', b.bill_name, 'due_date', b.due_date, 'amount', coalesce(b.fx_amount, b.amount)::float, 'inr', b.amount::float)) from bill_ref b where b.voucher_line_id = vl.id), '[]') bills,
        coalesce((select json_agg(json_build_object('cost_centre_id', a.cost_centre_id, 'cost_centre', cc.name, 'amount', a.amount::float)) from cost_allocation a join cost_centre cc on cc.id = a.cost_centre_id where a.voucher_line_id = vl.id), '[]') cost,
        (select row_to_json(bi) from (select mode, instrument_no, instrument_date, favouring, bank_date from bank_instrument where voucher_line_id = vl.id) bi) bank
      from voucher_line vl join ledger l on l.id = vl.ledger_id where vl.voucher_id = $1 order by vl.line_no`, [id])).rows;
    return v;
  }
  const own = async (c: string, id: string) => {
    const v = (await db.query('select v.*, vt.base_type from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.id = $1 and v.company_id = $2', [id, c])).rows[0];
    if (!v) throw new Bad('No such voucher', 404); return v;
  };

  app.get('/api/voucher-types', h(async (req) => (await db.query(`
    select vt.id, vt.code, vt.base_type, vt.name, vt.shortcut, vt.affects_books, s.prefix, s.pad,
      coalesce((select n.next_no from number_counter n where n.series_id = s.id and n.fiscal_year_id = f.id), case when s.reset_yearly and f.id is not null then 1 else s.next_no end) next_no,
      -- the number the next voucher will get this year (BUG-06: the series counter, not voucher_type)
      replace(s.prefix, '{FY}', coalesce(to_char(f.starts_on,'YY') || '-' || to_char(f.ends_on,'YY'), '')) ||
        lpad(coalesce((select n.next_no from number_counter n where n.series_id = s.id and n.fiscal_year_id = f.id), case when s.reset_yearly and f.id is not null then 1 else s.next_no end)::text, s.pad, '0') ||
        replace(s.suffix, '{FY}', coalesce(to_char(f.starts_on,'YY') || '-' || to_char(f.ends_on,'YY'), '')) preview
    from voucher_type vt join voucher_type_template t on t.code = vt.base_type
    left join number_series s on s.voucher_type_id = vt.id and s.is_default
    left join fiscal_year f on f.company_id = vt.company_id and current_date between f.starts_on and f.ends_on
    where vt.company_id = $1 and vt.is_active order by t.sort, vt.name`, [companyOf(req)])).rows));

  app.get('/api/vouchers', h(async (req) => {
    const c = companyOf(req); const q = req.query || {};
    return (await db.query(`
      select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, vt.name type, vt.base_type, v.status, v.is_optional, v.is_postdated,
        to_char(v.reverse_on,'YYYY-MM-DD') reverse_on, v.narration, v.ref_no, p.name party,
        (select sum(dr)::float from voucher_line where voucher_id = v.id) amount,
        (select string_agg(l.name, ', ' order by vl.line_no) from voucher_line vl join ledger l on l.id = vl.ledger_id where vl.voucher_id = v.id) ledgers
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id left join ledger p on p.id = v.party_ledger_id
      where v.company_id = $1 and ($2::date is null or v.date >= $2) and ($3::date is null or v.date <= $3)
        and ($4 = '' or vt.base_type = $4 or vt.code = $4) and ($5 = '' or v.status = $5)
        and ($6 = '' or coalesce(v.number,'') ilike '%'||$6||'%' or coalesce(v.narration,'') ilike '%'||$6||'%' or coalesce(p.name,'') ilike '%'||$6||'%')
      order by ${q.recent ? 'v.updated_at desc' : 'v.date desc, v.created_at desc'} limit 500`,   // UX-18: recent=1 lists by entry time, so a back-dated voucher just saved shows first
      [c, isDate(q.from) ? q.from : null, isDate(q.to) ? q.to : null, str(q.type, 20), str(q.status, 12), str(q.q, 60)])).rows;
  }));

  app.get('/api/vouchers/:id', h(async (req) => full(companyOf(req), req.params.id)));

  app.post('/api/vouchers', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const t = await typeOf(c, req.body?.type);
    // PLT-03: a payment may need approval: kept as optional (outside the books) until approved.
    const amount = Math.round((Array.isArray(req.body?.lines) ? req.body.lines : []).reduce((a: number, l: any) => a + (Number(l?.dr) || 0), 0) * 100) / 100;
    const hold = t.base_type === 'payment' && req.body?.status !== 'draft' && !req.body?.is_optional ? await approvalRule(db, c, 'payment', amount) : null;
    const v = await tx(async cl => { const v = await saveVoucher(cl, req, c, t, hold ? { ...req.body, is_optional: true } : req.body, null);
      if (hold) await requestApproval(cl, req, c, { doc_type: 'payment', doc_table: 'voucher', doc_id: v.id, number: v.number, amount, rule: hold, reason: `Payment of ₹${amount}` });
      return v; });
    await audit(db, req, 'voucher', v.id, 'insert', null, { number: v.number, date: req.body.date, type: t.base_type, status: v.status });
    return { ...(await full(c, v.id)), ...(hold ? { approval: 'pending' } : {}) };
  }));

  app.put('/api/vouchers/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const old = await own(c, req.params.id);
    if (old.status === 'cancelled') throw new Bad('A cancelled voucher cannot be changed', 409);
    { const lc = await landedUsing(db, old.id); if (lc) throw new Bad(`${old.number} is used in landed cost ${lc}; cancel that entry first`, 409); }
    if ((await db.query('select 1 from voucher_item where voucher_id = $1 limit 1', [old.id])).rowCount) throw new Bad('This entry was made from an invoice or bill with items; change it there', 409);
    const before = await full(c, old.id);
    const t = await typeOf(c, req.body?.type ?? old.voucher_type_id);
    if (old.number && t.id !== old.voucher_type_id) throw new Bad('The type of a numbered voucher cannot be changed; cancel it and enter a new one', 409);
    const held = !!(await db.query(`select 1 from approval_request where doc_id = $1 and status = 'pending'`, [old.id])).rowCount;
    const v = await tx(cl => saveVoucher(cl, req, c, t, held ? { ...req.body, is_optional: true } : req.body, old));
    const after = await full(c, v.id);
    await audit(db, req, 'voucher', v.id, 'update', before, after);
    return after;
  }));

  app.post('/api/vouchers/:id/post', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const old = await own(c, req.params.id);
    if (old.status !== 'draft') throw new Bad('Only a draft can be posted', 409);
    const cur = await full(c, old.id);
    const t = await typeOf(c, old.voucher_type_id);
    const lines = cur.lines.map((l: any) => ({ ...l, bills: l.bills.map((b: any) => ({ ...b, bill_name: b.bill_name === 'Draft' ? '' : b.bill_name })) }));
    const amount = Math.round(lines.reduce((a: number, l: any) => a + (Number(l.dr) || 0), 0) * 100) / 100;
    const hold = t.base_type === 'payment' && !cur.is_optional ? await approvalRule(db, c, 'payment', amount) : null;
    await tx(async cl => { const v = await saveVoucher(cl, req, c, t, { ...cur, status: 'posted', lines, ...(hold ? { is_optional: true } : {}) }, old);
      if (hold) await requestApproval(cl, req, c, { doc_type: 'payment', doc_table: 'voucher', doc_id: v.id, number: v.number, amount, rule: hold, reason: `Payment of ₹${amount}` }); });
    await audit(db, req, 'voucher', old.id, 'post', { status: 'draft' }, { status: 'posted' });
    return full(c, old.id);
  }));

  app.post('/api/vouchers/:id/regular', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const old = await own(c, req.params.id);
    if (!old.is_optional || old.base_type === 'memo') throw new Bad('Only an optional voucher can be made regular', 409);
    await db.query('update voucher set is_optional = false, updated_at = now() where id = $1', [old.id]);
    await audit(db, req, 'voucher', old.id, 'regular', { is_optional: true }, { is_optional: false });
    return full(c, old.id);
  }));

  app.post('/api/vouchers/:id/cancel', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const old = await own(c, req.params.id);
    if (old.status === 'cancelled') throw new Bad('Already cancelled', 409);
    await irnGuard(db, old.id, old.number); await ewbGuard(db, 'voucher_id', old.id, old.number);
    const reason = str(req.body?.reason, 300); if (!reason) throw new Bad('Give a reason for cancelling');
    const ret = (await db.query(`select number from voucher where company_id = $1 and doc->'against'->>'id' = $2 and status = 'posted' limit 1`, [c, String(old.id)])).rows[0];
    if (ret) throw new Bad(`${old.number} has a return (${ret.number}); cancel the return first`, 409);
    const lc = await landedUsing(db, old.id); if (lc) throw new Bad(`${old.number} is used in landed cost ${lc}; cancel that entry first`, 409);
    const sbill = (await db.query(`select sb_no, port_code from shipping_bill where voucher_id = $1`, [old.id])).rows[0];
    if (sbill) throw new Bad(`${old.number} has shipping bill ${sbill.sb_no} (${sbill.port_code}); remove the shipping bill in Shipping Bills first`, 409);
    // UX-42: goods picked or sent out of the warehouse against this bill
    const pk = (await db.query(`select number, status from pick_list where voucher_id = $1 and status in ('picked','packed','dispatched') limit 1`, [old.id]).catch(() => ({ rows: [] }))).rows[0];
    if (pk) throw new Bad(pk.status === 'dispatched' ? `The goods on ${old.number} left with pick list ${pk.number}; make a sales return (credit note) when they come back instead of cancelling` : `Goods for ${old.number} are already picked on ${pk.number}; cancel the pick list in Warehouse first (it puts them back in their bins)`, 409);
    const fa = (await db.query(`select a.code, a.name, exists (select 1 from capex_capitalisation k where k.voucher_id = a.voucher_id) capex from asset a where a.voucher_id = $1 and a.status = 'active' order by a.code`, [old.id]).catch(() => ({ rows: [] }))).rows;
    if (fa.length) throw new Bad(`${old.number} put ${fa.map((a: any) => `${a.code} ${a.name}`).join(', ')} on the fixed asset register; ${fa[0].capex ? 'undo the capitalisation in Capex Projects' : 'remove the asset in Fixed Assets'} first`, 409);
    // a closed capex project's CWIP is settled: taking a bill out of it would leave the closed project with a negative balance
    const cp = (await db.query(`select p.number, p.name, p.status from capex_project p join voucher_line vl on vl.ledger_id = p.ledger_id where vl.voucher_id = $1 and p.status in ('closed','cancelled') limit 1`, [old.id]).catch(() => ({ rows: [] }))).rows[0];
    if (cp) throw new Bad(`${old.number} is booked to capex project ${cp.number} ${cp.name}, which is ${cp.status}; correct it by a journal instead of cancelling`, 409);
    await tx(async cl => {
      await cl.query(`update voucher set status = 'cancelled', narration = trim(coalesce(narration,'') || ' [Cancelled: ' || $2 || ']'), updated_at = now() where id = $1`, [old.id, reason]);
      await audit(cl, req, 'voucher', old.id, 'cancel', { status: old.status }, { status: 'cancelled', reason });
      // A cancelled bill made from a GRN: the received goods go back to the order rate.
      for (const g of (await cl.query(`select distinct vi.from_doc_id id from voucher_item vi join trade_doc d on d.id = vi.from_doc_id where vi.voucher_id = $1 and d.kind = 'goods_receipt'`, [old.id])).rows) await revalueReceipt(cl, g.id);
      // Cancelling a purchase or a sales return takes goods out again: stock may not go below nil.
      const ins = (await cl.query(`select distinct item_id, godown_id, to_char(min(date) over (),'YYYY-MM-DD') d from stock_move where voucher_id = $1 and qty > 0`, [old.id])).rows;
      if (ins.length) await checkNegative(cl, c, ins, ins[0].d);
    });
    return full(c, old.id);
  }));

  app.delete('/api/vouchers/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const old = await own(c, req.params.id);
    if (old.status !== 'draft') throw new Bad('Posted vouchers are cancelled, not deleted, so the number sequence has no gaps', 409);
    await db.query('delete from voucher where id = $1', [old.id]);
    await audit(db, req, 'voucher', old.id, 'delete', { status: 'draft' }, null);
    return { ok: true };
  }));

  app.get('/api/ledgers/:id/pending-bills', h(async (req) => {
    const c = companyOf(req);
    const l = (await db.query('select id from ledger where id = $1 and company_id = $2', [req.params.id, c])).rows[0];
    if (!l) throw new Bad('No such ledger', 404);
    return pendingBills(db, l.id, str(req.query?.except, 40) || null);
  }));
}
