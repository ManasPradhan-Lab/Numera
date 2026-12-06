// PLT-20 Split company data by year. From a closed financial year, a new company is made that starts the next day:
// all masters and settings, every entry after the split date, and as openings on the start date: each ledger's closing
// balance (income and expense ledgers go into Profit & Loss A/c), each party's pending bills (as an opening bills
// journal, so bill-wise settlement and due dates carry on), and stock by item, godown and batch at its value (serial
// numbers in stock carried). The old company is not changed: it stays as the archive of the earlier years.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, audit, h, str } from './common.ts';
import { makeBackup, readBackup, restoreAsCopy } from '../lib/backup.ts';
import { stockValuation } from './stock.ts';
import { sysLedger } from './gst.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const LIVE = `v.status = 'posted' and not v.is_optional`;

/** What the split would carry, and whether it may run. */
export async function splitPlan(db: Db, c: string, at: string) {
  const fy = (await db.query(`select label, status, to_char(starts_on,'YYYY-MM-DD') s from fiscal_year where company_id = $1 and ends_on = $2`, [c, at])).rows[0];
  const co = (await db.query(`select name, to_char(books_from,'YYYY-MM-DD') books_from from company where id = $1`, [c])).rows[0];
  const n = async (sql: string, p: unknown[]) => (await db.query(sql, p)).rows[0].n as number;
  const before = await n(`select count(*)::int n from voucher where company_id = $1 and date <= $2`, [c, at]);
  const after = await n(`select count(*)::int n from voucher where company_id = $1 and date > $2`, [c, at]);
  const drafts = await n(`select count(*)::int n from voucher where company_id = $1 and status = 'draft' and date <= $2`, [c, at]);
  const fx = await n(`select count(*)::int n from ledger where company_id = $1 and currency is not null and currency <> 'INR'`, [c]);
  const checks = [
    { ok: !!fy, label: 'The date is the last day of a financial year', detail: fy ? fy.label : 'Choose a year end, such as 31-03' },
    { ok: fy?.status === 'closed', label: 'That year is closed (Year-end, YE01)', detail: fy?.status === 'closed' ? 'Closed' : 'Close the year first: closing stock is carried and the books are locked' },
    { ok: !!co && co.books_from <= at, label: 'Books start on or before it', detail: co ? `Books from ${co.books_from}` : '' },
    { ok: before > 0, label: 'There are entries to leave behind', detail: `${before} entries up to the date, ${after} after it` },
    { ok: !drafts, label: 'No drafts up to the date', detail: drafts ? `${drafts} draft(s)` : 'None' },
  ];
  return { at, starts: addDays(at, 1), name: co ? `${co.name} (from ${fy?.label ? 'FY ' + nextLabel(fy.label) : addDays(at, 1)})` : '', before, after, foreign_currency_ledgers: fx, checks, ready: checks.every(x => x.ok) };
}
const nextLabel = (l: string) => { const m = l.match(/(\d{4})-(\d{2})/); return m ? `${+m[1] + 1}-${String((+m[2] + 1) % 100).padStart(2, '0')}` : l; };

/** Turns company N (a fresh full copy) into the books from at + 1. */
export async function trimToYear(cl: pg.PoolClient, N: string, at: string, userId: string) {
  const start = addDays(at, 1);
  // 1. Closing figures at the split date, read before anything is removed.
  const tb = (await cl.query(`select t.ledger_id, t.nature, t.closing::float closing, l.system_code, l.is_bill_wise from trial_balance($1, $2, $2) t join ledger l on l.id = t.ledger_id`, [N, at])).rows;
  const bills = (await cl.query(`select vl.ledger_id, b.bill_name, to_char(min(b.due_date),'YYYY-MM-DD') due, sum((case when vl.dr > 0 then 1 else -1 end) * b.amount)::float pending
      from bill_ref b join voucher_line vl on vl.id = b.voucher_line_id join voucher v on v.id = vl.voucher_id join voucher_type vt on vt.id = v.voucher_type_id
      where v.company_id = $1 and ${LIVE} and vt.affects_books and v.date <= $2 and b.ref_type <> 'on_account' and (v.reverse_on is null or v.reverse_on > $2)
      group by vl.ledger_id, b.bill_name having abs(sum((case when vl.dr > 0 then 1 else -1 end) * b.amount)) > 0.004`, [N, at])).rows;
  const godowns = (await cl.query('select id from godown where company_id = $1', [N])).rows.map((r: any) => r.id as string);
  const rate = new Map<string, number>();
  for (const g of godowns) for (const s of await stockValuation(cl, N, at, g)) if (s.qty > 0) rate.set(s.item_id + '|' + g, s.value / s.qty);
  const stock = (await cl.query(`select m.item_id, m.godown_id, m.batch_id, sum(m.qty)::float q from stock_move m
      where m.company_id = $1 and m.date <= $2 and (m.voucher_id is null or exists (select 1 from voucher v where v.id = m.voucher_id and ${LIVE}))
      group by 1, 2, 3 having abs(sum(m.qty)) > 0.0005`, [N, at])).rows;
  const serials = (await cl.query(`select sm.serial_id, (array_agg(m.item_id::text || '|' || m.godown_id::text || '|' || coalesce(m.batch_id::text, '') order by m.date desc, m.created_at desc))[1] k
      from serial_move sm join stock_move m on m.id = sm.stock_move_id where m.company_id = $1 and m.date <= $2 group by sm.serial_id having sum(sign(m.qty)) > 0`, [N, at])).rows;

  // 2. Remove everything dated up to the split date.
  await cl.query(`delete from company_setting where company_id = $1 and key = 'acc.lock_date'`, [N]);
  const old = `select id from voucher where company_id = $1 and date <= $2`;
  await cl.query(`delete from landed_cost_line where landed_cost_id in (select id from landed_cost where company_id = $1 and (date <= $2 or source_voucher_id in (${old}))) or voucher_id in (${old})`, [N, at]);
  await cl.query(`delete from landed_cost where company_id = $1 and (date <= $2 or source_voucher_id in (${old}))`, [N, at]);
  await cl.query(`delete from bank_statement_line where company_id = $1 and txn_date <= $2`, [N, at]);
  await cl.query(`delete from voucher where company_id = $1 and date <= $2`, [N, at]);
  await cl.query(`delete from stock_move where company_id = $1 and date <= $2`, [N, at]);
  await cl.query(`delete from stock_doc where company_id = $1 and date <= $2`, [N, at]);
  await cl.query(`delete from fiscal_year where company_id = $1 and ends_on <= $2`, [N, at]);
  await cl.query(`update company set books_from = $2 where id = $1`, [N, start]);
  const cs = (await cl.query(`select value from company_setting where company_id = $1 and key = 'acc.closing_stock'`, [N])).rows[0];
  if (cs?.value && typeof cs.value === 'object') {
    const keep = Object.fromEntries(Object.entries(cs.value).filter(([d]) => d > at));
    await cl.query(`update company_setting set value = $2 where company_id = $1 and key = 'acc.closing_stock'`, [N, JSON.stringify(keep)]);
  }

  // 3. Ledger openings: balance-sheet ledgers at their closing; income and expense into Profit & Loss A/c.
  const pl = await sysLedger(cl, N, 'pl', 'Profit & Loss A/c');
  let toPl = 0;
  for (const r of tb) {
    if (r.system_code === 'pl') continue;
    if (r.nature === 'I' || r.nature === 'E') { toPl += r.closing; await cl.query('update ledger set opening_balance = 0, opening_fx = 0 where id = $1', [r.ledger_id]); }
    else await cl.query('update ledger set opening_balance = $2, opening_fx = 0 where id = $1', [r.ledger_id, r2(r.closing)]);
  }
  const plRow = tb.find((r: any) => r.system_code === 'pl');
  await cl.query('update ledger set opening_balance = $2 where id = $1', [pl, r2((plRow?.closing ?? 0) + toPl)]);

  // 4. Pending bills: an opening bills journal on the start date (bill by bill), with the bills taken out of each party's opening
  //    and the total parked in "Opening Bills Carried" (which opens at the same total, so it ends at nil).
  let carried = 0, jv: string | null = null;
  const bw = bills.filter((b: any) => tb.find((t: any) => t.ledger_id === b.ledger_id)?.is_bill_wise);
  if (bw.length) {
    const clr = await sysLedger(cl, N, 'opening_bills', 'Opening Bills Carried', 'susp');
    const vt = (await cl.query(`select vt.id, (select id from number_series s where s.voucher_type_id = vt.id and s.is_default limit 1) sid from voucher_type vt where company_id = $1 and base_type = 'journal' order by code limit 1`, [N])).rows[0];
    const no = (await cl.query('select next_voucher_number($1, $2) n', [vt.sid, start])).rows[0].n;
    jv = (await cl.query(`insert into voucher (company_id, voucher_type_id, number, series_id, date, narration, source, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
      [N, vt.id, no, vt.sid, start, `Pending bills on ${at.split('-').reverse().join('-')} carried from the earlier years`, JSON.stringify({ kind: 'split_opening', at }), userId])).rows[0].id;
    let ln = 0; const byLedger = new Map<string, number>();
    for (const b of bw) {
      const a = r2(b.pending); ln++;
      const l = (await cl.query(`insert into voucher_line (voucher_id, line_no, ledger_id, dr, cr, narration) values ($1,$2,$3,$4,$5,$6) returning id`, [jv, ln, b.ledger_id, a > 0 ? a : 0, a < 0 ? -a : 0, `Bill ${b.bill_name}`])).rows[0].id;
      await cl.query(`insert into bill_ref (voucher_line_id, bill_name, ref_type, due_date, amount) values ($1,$2,'new',$3,$4)`, [l, b.bill_name, b.due ?? start, Math.abs(a)]);
      byLedger.set(b.ledger_id, r2((byLedger.get(b.ledger_id) ?? 0) + a)); carried = r2(carried + a);
    }
    if (carried) await cl.query(`insert into voucher_line (voucher_id, line_no, ledger_id, dr, cr, narration) values ($1,$2,$3,$4,$5,'Total of the bills carried')`, [jv, ln + 1, clr, carried < 0 ? -carried : 0, carried > 0 ? carried : 0]);
    for (const [l, a] of byLedger) await cl.query('update ledger set opening_balance = opening_balance - $2 where id = $1', [l, a]);
    await cl.query('update ledger set opening_balance = $2 where id = $1', [clr, carried]);
  }

  // 5. Stock: opening moves on the start date by item, godown and batch, at the value on the split date.
  const moveOf = new Map<string, string>(); let items = 0, value = 0;
  for (const s of stock) {
    const q = r3(s.q); const v = r2(q * (rate.get(s.item_id + '|' + s.godown_id) ?? 0));
    const m = (await cl.query(`insert into stock_move (company_id, item_id, godown_id, batch_id, date, qty, value, kind) values ($1,$2,$3,$4,$5,$6,$7,'opening') returning id`, [N, s.item_id, s.godown_id, s.batch_id, start, q, v])).rows[0].id;
    moveOf.set(`${s.item_id}|${s.godown_id}|${s.batch_id ?? ''}`, m); items++; value = r2(value + v);
  }
  for (const s of serials) { const m = moveOf.get(s.k); if (m) await cl.query('insert into serial_move (stock_move_id, serial_id) values ($1,$2)', [m, s.serial_id]); }
  return { starts: start, bills: bw.length, bills_total: carried, stock_lines: items, stock_value: value, opening_journal: jv };
}

export function registerSplit(app: FastifyInstance, db: pg.Pool) {
  const owner = (req: any) => { if (req.user?.role !== 'owner') throw new Bad('Only the owner can split the company', 403); };
  app.get('/api/company/split', h(async (req) => {
    const c = companyOf(req); const at = (req.query as any)?.at;
    const years = (await db.query(`select label, status, to_char(ends_on,'YYYY-MM-DD') ends_on from fiscal_year where company_id = $1 order by ends_on`, [c])).rows;
    return { years, plan: isDate(at) ? await splitPlan(db, c, at) : null };
  }));
  app.post('/api/company/split', h(async (req) => {
    owner(req); const c = companyOf(req); const b: any = req.body || {};
    if (!isDate(b.at)) throw new Bad('Choose the year end to split at');
    const plan = await splitPlan(db, c, b.at); const bad = plan.checks.filter(x => !x.ok);
    if (bad.length) throw new Bad('Cannot split yet: ' + bad.map(x => x.label.toLowerCase()).join('; '), 409);
    const name = str(b.name, 120) || plan.name;
    if ((await db.query('select 1 from company where tenant_id = $1 and lower(name) = lower($2)', [req.user.tenant_id, name])).rowCount) throw new Bad(`A company called ${name} is already there; give another name`, 409);
    const doc = readBackup((await makeBackup(db, c)).buf);
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const r = await restoreAsCopy(cl, doc, req.user.tenant_id, name, req.user.id);
      await cl.query(`insert into user_company (user_id, company_id, role_id) select $1, $2, id from role where tenant_id is null and code = 'owner' on conflict do nothing`, [req.user.id, r.companyId]);
      const out = await trimToYear(cl, r.companyId, b.at, req.user.id);
      await cl.query('commit');
      await audit(db, req, 'company', r.companyId, 'insert', null, { split_from: c, at: b.at, ...out });
      return { company_id: r.companyId, name, ...out };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
  }));
}
