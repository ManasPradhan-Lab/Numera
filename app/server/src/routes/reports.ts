// Books and statements: day book, ledger account, trial balance, Profit & Loss and Balance Sheet (Schedule III, Division I).
// Every figure comes from posted, regular vouchers (book_line) plus ledger opening balances: the same source as trial_balance().
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { stockValuation } from './stock.ts';
import { Bad, companyOf, h, str, todayIst } from './common.ts';
import { registerConsolidation } from './consolidation.ts';

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Schedule III heads, in order. A group's schedule3 code picks its head; unknown codes fall to "other". */
export const BS_HEADS = [
  { side: 'L', sec: "Shareholders' funds", key: 'equity', label: 'Share capital', codes: ['equity'] },
  { side: 'L', sec: "Shareholders' funds", key: 'reserves', label: 'Reserves and surplus', codes: ['equity.reserves'] },
  { side: 'L', sec: 'Non-current liabilities', key: 'ltb', label: 'Long-term borrowings', codes: ['ncl.borrowings', 'ncl'] },
  { side: 'L', sec: 'Current liabilities', key: 'stb', label: 'Short-term borrowings', codes: ['cl.borrowings'] },
  { side: 'L', sec: 'Current liabilities', key: 'tp', label: 'Trade payables', codes: ['cl.payables'] },
  { side: 'L', sec: 'Current liabilities', key: 'ocl', label: 'Other current liabilities', codes: ['cl', 'cl.other'] },
  { side: 'L', sec: 'Current liabilities', key: 'stp', label: 'Short-term provisions', codes: ['cl.provisions'] },
  { side: 'A', sec: 'Non-current assets', key: 'ppe', label: 'Property, plant and equipment', codes: ['nca.ppe'] },
  { side: 'A', sec: 'Non-current assets', key: 'cwip', label: 'Capital work-in-progress', codes: ['nca.cwip'] },
  { side: 'A', sec: 'Non-current assets', key: 'nci', label: 'Non-current investments', codes: ['nca.investments'] },
  { side: 'A', sec: 'Non-current assets', key: 'onca', label: 'Other non-current assets', codes: ['nca.other', 'nca'] },
  { side: 'A', sec: 'Current assets', key: 'invt', label: 'Inventories', codes: ['ca.inventories'] },
  { side: 'A', sec: 'Current assets', key: 'tr', label: 'Trade receivables', codes: ['ca.receivables'] },
  { side: 'A', sec: 'Current assets', key: 'cash', label: 'Cash and cash equivalents', codes: ['ca.cash'] },
  { side: 'A', sec: 'Current assets', key: 'stla', label: 'Short-term loans and advances', codes: ['ca.loans'] },
  { side: 'A', sec: 'Current assets', key: 'oca', label: 'Other current assets', codes: ['ca', 'ca.other'] },
] as const;
const PL_HEADS = [
  { key: 'rev', label: 'Revenue from operations', codes: ['pl.revenue'], inc: true },
  { key: 'oi', label: 'Other income', codes: ['pl.other_income'], inc: true },
  { key: 'pur', label: 'Purchases of stock-in-trade', codes: ['pl.purchases'], inc: false },
  { key: 'dir', label: 'Direct expenses', codes: ['pl.direct'], inc: false },
  { key: 'oe', label: 'Other expenses', codes: ['pl.other_exp'], inc: false },
] as const;

type TB = { ledger_id: string; ledger: string; group_id: string | null; group_name: string; nature: string; schedule3: string | null; system_code: string | null; opening: number; debit: number; credit: number; closing: number };

export function registerReports(app: FastifyInstance, db: pg.Pool) {
  const fyOf = async (c: string, d: string) => (await db.query(`select to_char(starts_on,'YYYY-MM-DD') starts_on, to_char(ends_on,'YYYY-MM-DD') ends_on, label
    from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, d])).rows[0]
    ?? (await db.query(`select to_char(starts_on,'YYYY-MM-DD') starts_on, to_char(ends_on,'YYYY-MM-DD') ends_on, label from fiscal_year where company_id = $1 order by starts_on desc limit 1`, [c])).rows[0];
  /** from/to from the query, defaulting to the current financial year up to today. */
  const period = async (c: string, q: any) => {
    const today = todayIst();
    const to = isDate(q?.to) ? q.to : today; const fy = await fyOf(c, to);
    const from = isDate(q?.from) ? q.from : fy.starts_on;
    if (from > to) throw new Bad('The From date is after the To date');
    return { from, to, fy };
  };
  // ACC-23 what-if: optional (held) vouchers are left out of the books; with `held` they are added on top, to see the books as if posted.
  const heldMoves = async (c: string, from: string, to: string) => new Map((await db.query(`
    select vl.ledger_id, sum(case when v.date < $2 then vl.dr - vl.cr else 0 end)::float pre, sum(case when v.date >= $2 then vl.dr else 0 end)::float d, sum(case when v.date >= $2 then vl.cr else 0 end)::float c
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_line vl on vl.voucher_id = v.id
    where v.company_id = $1 and v.status = 'posted' and v.is_optional and vt.affects_books and v.date <= $3 and (v.reverse_on is null or v.reverse_on > $3)
    group by vl.ledger_id`, [c, from, to])).rows.map(x => [x.ledger_id, x]));
  const tb = async (c: string, from: string, to: string, held = false): Promise<TB[]> => {
    const rows = await tbBooks(c, from, to); if (!held) return rows;
    const m = await heldMoves(c, from, to);
    for (const r of rows) { const x: any = m.get(r.ledger_id); if (!x) continue; r.opening = r2(r.opening + x.pre); r.debit = r2(r.debit + x.d); r.credit = r2(r.credit + x.c); r.closing = r2(r.opening + r.debit - r.credit); }
    return rows;
  };
  /** The held (optional) entries a what-if view adds, for the list under the report. */
  const heldList = async (c: string, from: string, to: string) => (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, vt.name type, vt.base_type, p.name party, v.narration,
      (select sum(dr)::float from voucher_line where voucher_id = v.id) amount
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id left join ledger p on p.id = v.party_ledger_id
    where v.company_id = $1 and v.status = 'posted' and v.is_optional and vt.affects_books and v.date between $2 and $3 order by v.date, v.number`, [c, from, to])).rows;
  const tbBooks = async (c: string, from: string, to: string): Promise<TB[]> => (await db.query(`
    select t.ledger_id, t.ledger, l.group_id, coalesce(t.group_name, 'Primary') group_name, coalesce(t.nature, 'L') nature, g.schedule3, l.system_code,
      t.opening::float, t.debit::float, t.credit::float, t.closing::float
    from trial_balance($1, $2, $3) t join ledger l on l.id = t.ledger_id left join account_group g on g.id = l.group_id`, [c, from, to])).rows;

  /** Closing stock: the value entered for the latest date on or before `to` (setting acc.closing_stock), else the stock ledgers' book balance. */
  const closingStock = async (c: string, to: string, book: number, held = false) => {
    const v = (await db.query(`select value from company_setting where company_id = $1 and key = 'acc.closing_stock'`, [c])).rows[0]?.value;
    // With items in use, closing stock comes from the stock ledger; a value entered for that very date (say after a physical count) still wins.
    if ((await db.query('select 1 from stock_move where company_id = $1 and date <= $2 limit 1', [c, to])).rowCount) {
      if (v && typeof v === 'object' && v[to] != null) return { value: r2(Number(v[to]) || 0), asOn: to, entered: true, source: 'entered' };
      const sv = await stockValuation(db, c, to, null, held);
      return { value: r2(sv.reduce((a, r) => a + r.value, 0)), asOn: to, entered: false, source: 'stock' };
    }
    if (v && typeof v === 'object') {
      const k = Object.keys(v).filter(d => isDate(d) && d <= to).sort().pop();
      if (k) return { value: r2(Number(v[k]) || 0), asOn: k, entered: true, source: 'entered' };
    }
    return { value: r2(book), asOn: null, entered: false, source: 'book' };
  };

  /** Profit & Loss for a period, Schedule III style. Income positive. */
  async function profitAndLoss(c: string, from: string, to: string, held = false) {
    const rows = await tb(c, from, to, held);
    const heads = PL_HEADS.map(hd => {
      const ls = rows.filter(r => r.schedule3 && (hd.codes as readonly string[]).includes(r.schedule3)).map(r => ({ id: r.ledger_id, name: r.ledger, group: r.group_name, amount: r2(hd.inc ? r.credit - r.debit : r.debit - r.credit) })).filter(x => x.amount);
      return { key: hd.key, label: hd.label, income: hd.inc, amount: r2(ls.reduce((a, x) => a + x.amount, 0)), ledgers: ls.sort((a, b) => b.amount - a.amount) };
    });
    const stockRows = rows.filter(r => r.schedule3 === 'ca.inventories');
    const openStock = r2(stockRows.reduce((a, r) => a + r.opening, 0));
    const bookClose = r2(stockRows.reduce((a, r) => a + r.closing, 0));
    const cs = await closingStock(c, to, bookClose, held);
    const change = r2(bookClose - cs.value);   // opening stock (+ any stock ledger entries) less closing stock
    const income = r2(heads.filter(x => x.income).reduce((a, x) => a + x.amount, 0));
    const expense = r2(heads.filter(x => !x.income).reduce((a, x) => a + x.amount, 0) + change);
    const other = rows.filter(r => (r.nature === 'I' || r.nature === 'E') && !PL_HEADS.some(hd => r.schedule3 && (hd.codes as readonly string[]).includes(r.schedule3)) && r2(r.debit - r.credit));
    const otherAmt = r2(other.reduce((a, r) => a + (r.credit - r.debit), 0));
    const grossProfit = r2(heads[0].amount - heads[2].amount - heads[3].amount - change);
    return { from, to, heads, stock: { opening: openStock, bookClosing: bookClose, closing: cs.value, closingAsOn: cs.asOn, closingEntered: cs.entered, closingSource: cs.source, change },
      income: r2(income + otherAmt), expense, grossProfit, profit: r2(income + otherAmt - expense), unmapped: other.map(r => ({ id: r.ledger_id, name: r.ledger, amount: r2(r.credit - r.debit) })) };
  }

  // ---------- Day book ----------
  app.get('/api/reports/daybook', h(async (req) => {
    const c = companyOf(req); const { from, to } = await period(c, { from: req.query?.from ?? req.query?.to ?? todayIst(), to: req.query?.to });
    const type = str(req.query?.type, 20);
    const vs = (await db.query(`
      select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, vt.name type, vt.base_type, v.status, v.is_optional, v.narration, p.name party,
        coalesce((select json_agg(json_build_object('ledger', l.name, 'ledger_id', l.id, 'dr', vl.dr::float, 'cr', vl.cr::float) order by vl.line_no)
          from voucher_line vl join ledger l on l.id = vl.ledger_id where vl.voucher_id = v.id), '[]') lines
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id left join ledger p on p.id = v.party_ledger_id
      where v.company_id = $1 and v.date between $2 and $3 and v.status <> 'draft' and ($4 = '' or vt.base_type = $4)
      order by v.date, v.created_at`, [c, from, to, type])).rows;
    const live = vs.filter(v => v.status === 'posted' && !v.is_optional);
    const sum = (k: 'dr' | 'cr') => r2(live.reduce((a, v) => a + v.lines.reduce((b: number, l: any) => b + l[k], 0), 0));
    return { from, to, vouchers: vs, totals: { count: live.length, debit: sum('dr'), credit: sum('cr') } };
  }));

  // ---------- Ledger account ----------
  app.get('/api/reports/ledger/:id', h(async (req) => {
    const c = companyOf(req); const { from, to } = await period(c, req.query);
    const L = (await db.query(`select l.id, l.name, g.name group_name, l.opening_balance::float ob, nullif(l.currency,'INR') currency, l.opening_fx::float obfx from ledger l left join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2`, [req.params.id, c])).rows[0];
    if (!L) throw new Bad('No such ledger', 404);
    const opening = (await db.query(`select $3::numeric + coalesce(sum(dr - cr), 0) o from book_line where company_id = $1 and ledger_id = $2 and date < $4 and (reverse_on is null or reverse_on > $5)`,
      [c, L.id, L.ob, from, to])).rows[0].o;
    const rows = (await db.query(`
      select v.id voucher_id, to_char(v.date,'YYYY-MM-DD') date, v.number, vt.name type, vt.base_type, bl.dr::float dr, bl.cr::float cr, v.narration,
        (select string_agg(distinct l2.name, ', ') from voucher_line x join ledger l2 on l2.id = x.ledger_id
          where x.voucher_id = v.id and x.ledger_id <> $2 and (case when bl.dr > 0 then x.cr > 0 else x.dr > 0 end)) particulars,
        (select sum(case when x.dr > 0 then x.fx_amount else -x.fx_amount end)::float from voucher_line x where x.voucher_id = v.id and x.ledger_id = $2 and x.fx_amount is not null) fx,
        (select max(x.fx_rate)::float from voucher_line x where x.voucher_id = v.id and x.ledger_id = $2) fx_rate
      from book_line bl join voucher v on v.id = bl.voucher_id join voucher_type vt on vt.id = v.voucher_type_id
      where bl.company_id = $1 and bl.ledger_id = $2 and bl.date between $3 and $4 and (bl.reverse_on is null or bl.reverse_on > $4)
      order by bl.date, v.created_at`, [c, L.id, from, to])).rows;
    let bal = +opening;
    for (const r of rows) { bal = r2(bal + r.dr - r.cr); r.balance = bal; }
    const debit = r2(rows.reduce((a, r) => a + r.dr, 0)), credit = r2(rows.reduce((a, r) => a + r.cr, 0));
    let fx: any = null;
    if (L.currency) {
      const ofx = +(await db.query(`select $3::numeric + coalesce(sum(case when vl.dr > 0 then vl.fx_amount else -vl.fx_amount end), 0) o from voucher_line vl join voucher v on v.id = vl.voucher_id
          join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and vl.ledger_id = $2 and v.status = 'posted' and not v.is_optional and vt.affects_books
          and v.date < $4 and (v.reverse_on is null or v.reverse_on > $5)`, [c, L.id, L.obfx, from, to])).rows[0].o;
      let b = ofx; for (const r of rows) { b = r2(b + (r.fx || 0)); r.fx_balance = b; }
      fx = { currency: L.currency, opening: r2(ofx), closing: r2(b) };
    }
    return { from, to, ledger: { id: L.id, name: L.name, group: L.group_name, currency: L.currency }, fx, opening: r2(+opening), entries: rows, debit, credit, closing: r2(+opening + debit - credit) };
  }));

  // ---------- Trial balance ----------
  app.get('/api/reports/trial-balance', h(async (req) => {
    const c = companyOf(req); const { from, to } = await period(c, req.query);
    const held = req.query?.held === '1'; const rows = (await tb(c, from, to, held)).filter(r => r.opening || r.debit || r.credit || r.closing);
    const groups = (await db.query(`select id, name, parent_id, nature, sort from account_group where company_id = $1 order by sort, name`, [c])).rows;
    const t = (f: (r: TB) => number) => r2(rows.reduce((a, r) => a + f(r), 0));
    return { from, to, held, heldEntries: await heldList(c, from, to), ledgers: rows, groups,
      totals: { openingDr: t(r => Math.max(r.opening, 0)), openingCr: t(r => Math.max(-r.opening, 0)), debit: t(r => r.debit), credit: t(r => r.credit),
        closingDr: t(r => Math.max(r.closing, 0)), closingCr: t(r => Math.max(-r.closing, 0)), openingDifference: t(r => r.opening) } };
  }));

  // ---------- Profit & Loss ----------
  // Previous-period figures (Schedule III comparatives): only when the books cover that period.
  const yearBack = (d: string) => { const [y, m, dd] = d.split('-').map(Number); const t = new Date(Date.UTC(y - 1, m - 1, dd)); if (t.getUTCMonth() !== m - 1) t.setUTCDate(0); return t.toISOString().slice(0, 10); };
  const covered = async (c: string, d: string) => !!(await db.query('select 1 from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on', [c, d])).rowCount;
  const pack = (x: any) => ({ heads: Object.fromEntries(x.heads.map((h: any) => [h.key, h.amount])),
    ledgers: Object.fromEntries(x.heads.flatMap((h: any) => h.ledgers.map((l: any) => [h.key + '|' + l.name, l.amount]))) });
  app.get('/api/reports/profit-loss', h(async (req) => {
    const c = companyOf(req); const { from, to } = await period(c, req.query);
    const held = req.query?.held === '1'; const cur: any = await profitAndLoss(c, from, to, held);
    cur.held = held; cur.heldEntries = await heldList(c, from, to);
    if (cur.heldEntries.length) cur.whatIf = { booksProfit: held ? (await profitAndLoss(c, from, to)).profit : cur.profit, withHeldProfit: held ? cur.profit : (await profitAndLoss(c, from, to, true)).profit };
    const pf = yearBack(from), pt = yearBack(to);
    if (await covered(c, pf)) { const pr: any = await profitAndLoss(c, pf, pt); cur.previous = { from: pf, to: pt, ...pack(pr), stockChange: pr.stock.change, expense: pr.expense, profit: pr.profit, grossProfit: pr.grossProfit }; }
    return cur;
  }));

  // ---------- Balance Sheet ----------
  app.get('/api/reports/balance-sheet', h(async (req) => {
    const c = companyOf(req); const held = req.query?.held === '1'; const cur: any = await balanceSheet(c, isDate(req.query?.to) ? req.query.to : todayIst(), held);
    cur.held = held; cur.heldEntries = await heldList(c, cur.fy.starts_on, cur.asOn);
    const pfy = (await db.query(`select to_char(ends_on,'YYYY-MM-DD') e from fiscal_year where company_id = $1 and ends_on < $2::date order by ends_on desc limit 1`, [c, cur.fy.starts_on])).rows[0];
    if (pfy) { const pr: any = await balanceSheet(c, pfy.e); cur.previous = { asOn: pfy.e, ...pack(pr), liabilities: pr.liabilities, assets: pr.assets }; }
    return cur;
  }));

  async function balanceSheet(c: string, asOn: string, held = false) {
    const fy = await fyOf(c, asOn);
    const rows = await tb(c, fy.starts_on, asOn, held);
    const pl = await profitAndLoss(c, fy.starts_on, asOn, held);
    const co = (await db.query('select constitution from company where id = $1', [c])).rows[0];
    // Profit of earlier years: income and expense balances brought into this year, plus the Profit & Loss A/c ledger.
    const prior = r2(-rows.filter(r => r.nature === 'I' || r.nature === 'E' || r.system_code === 'pl').reduce((a, r) => a + (r.system_code === 'pl' ? r.closing : r.opening), 0));
    const heads = BS_HEADS.map(hd => {
      const L = hd.side === 'L';
      let ls = rows.filter(r => r.system_code !== 'pl' && (r.nature === 'A' || r.nature === 'L') && (hd.codes as readonly string[]).includes(r.schedule3 || (r.nature === 'A' ? 'ca' : 'cl')))
        .map(r => ({ id: r.ledger_id, name: r.ledger, group: r.group_name, amount: r2(L ? -r.closing : r.closing) })).filter(x => x.amount);
      if (hd.key === 'invt') ls = pl.stock.closing ? [{ id: '', name: pl.stock.closingEntered ? `Closing stock (value entered for ${pl.stock.closingAsOn})` : pl.stock.closingSource === 'stock' ? 'Closing stock (from the stock ledger)' : 'Closing stock (book value)', group: 'Stock-in-Hand', amount: pl.stock.closing }] : [];
      if (hd.key === 'reserves') {
        if (prior) ls.push({ id: '', name: 'Surplus: profit of earlier years', group: 'Profit & Loss A/c', amount: prior });
        if (pl.profit) ls.push({ id: '', name: `Surplus: profit for the period ${fy.starts_on} to ${asOn}`, group: 'Profit & Loss A/c', amount: pl.profit });
      }
      const label = hd.key === 'equity' && !['pvt_ltd', 'public_ltd', 'opc'].includes(co?.constitution) ? "Capital account" : hd.label;
      return { side: hd.side, section: hd.sec, key: hd.key, label, amount: r2(ls.reduce((a, x) => a + x.amount, 0)), ledgers: ls.sort((a, b) => b.amount - a.amount) };
    });
    const liabilities = r2(heads.filter(x => x.side === 'L').reduce((a, x) => a + x.amount, 0));
    const assets = r2(heads.filter(x => x.side === 'A').reduce((a, x) => a + x.amount, 0));
    const openingDifference = r2(+(await db.query('select coalesce(sum(opening_balance), 0) d from ledger where company_id = $1', [c])).rows[0].d);
    const difference = r2(assets - liabilities);
    return { asOn, fy, heads, liabilities, assets, difference, openingDifference, profit: pl.profit, stock: pl.stock, pl };
  }

  // ---------- Cash flow statement (AS 3, indirect method) ----------
  app.get('/api/reports/cash-flow', h(async (req) => {
    const c = companyOf(req); const { from, to } = await period(c, req.query);
    const rows = await tb(c, from, to); const pl = await profitAndLoss(c, from, to);
    const mv = (r: TB) => r2(r.closing - r.opening);   // movement in the period, debit positive
    const sumIf = (f: (r: TB) => boolean, v: (r: TB) => number) => r2(rows.filter(f).reduce((a, r) => a + v(r), 0));
    const sc = (r: TB) => r.schedule3 || (r.nature === 'A' ? 'ca' : 'cl');
    const isAL = (r: TB) => (r.nature === 'A' || r.nature === 'L') && r.system_code !== 'pl';
    const dep = sumIf(r => r.nature === 'E' && /depreciation|amorti[sz]ation/i.test(r.ledger), r => r.debit - r.credit);
    const fin = sumIf(r => r.nature === 'E' && /interest|finance (cost|charge)/i.test(r.ledger), r => r.debit - r.credit);
    const inc = sumIf(r => r.nature === 'I' && /interest|dividend/i.test(r.ledger), r => r.credit - r.debit);
    const line = (label: string, amount: number, ledgers?: { name: string; amount: number }[]) => ({ label, amount: r2(amount), ledgers: (ledgers || []).filter(l => l.amount) });
    const group = (codes: string[]) => rows.filter(r => isAL(r) && codes.includes(sc(r)) && mv(r)).map(r => ({ name: r.ledger, amount: r2(-mv(r)) }));
    const sum = (ls: { amount: number }[]) => r2(ls.reduce((a, x) => a + x.amount, 0));
    const grp = (label: string, codes: string[]) => { const ls = group(codes); return line(label, sum(ls), ls); };
    const stockOpen = sumIf(r => r.schedule3 === 'ca.inventories', r => r.opening);
    const plLedger = sumIf(r => r.system_code === 'pl', r => -mv(r));
    const wc = [
      grp('(Increase) / decrease in trade receivables', ['ca.receivables']),
      line('(Increase) / decrease in inventories', -(pl.stock.closing - stockOpen)),
      grp('(Increase) / decrease in other current assets, loans and advances', ['ca.loans', 'ca.other', 'ca']),
      grp('Increase / (decrease) in trade payables', ['cl.payables']),
      grp('Increase / (decrease) in other current liabilities and provisions', ['cl', 'cl.other', 'cl.provisions']),
    ];
    const opAdj = [line('Depreciation and amortisation', dep), line('Finance costs', fin), line('Interest and dividend income', -inc), ...(plLedger ? [line('Stock carried forward and other non-cash transfers', plLedger)] : [])];
    const operating = r2(pl.profit + sum(opAdj) + sum(wc));
    const ppe = group(['nca.ppe']);
    const investing = [line('Purchase of property, plant and equipment (net of sales)', sum(ppe) - dep, ppe), grp('Investments bought (net of sales)', ['nca.investments']),
      grp('Other non-current assets', ['nca.other', 'nca']), line('Interest and dividend received', inc)];
    const financing = [grp('Capital introduced / (withdrawn)', ['equity', 'equity.reserves']), grp('Long-term borrowings taken / (repaid)', ['ncl.borrowings', 'ncl']),
      grp('Short-term borrowings taken / (repaid)', ['cl.borrowings']), line('Finance costs paid', -fin)];
    const inv = r2(investing.reduce((a, l) => a + l.amount, 0)), finT = r2(financing.reduce((a, l) => a + l.amount, 0));
    const cashOpen = sumIf(r => r.schedule3 === 'ca.cash', r => r.opening), cashClose = sumIf(r => r.schedule3 === 'ca.cash', r => r.closing);
    const net = r2(operating + inv + finT);
    return { from, to, profit: pl.profit, operating: { adjustments: opAdj, workingCapital: wc, total: operating }, investing: { lines: investing, total: inv }, financing: { lines: financing, total: finT },
      net, cashOpen, cashClose, difference: r2(cashOpen + net - cashClose) };
  }));

  // ---------- Funds flow statement (sources and uses of funds; schedule of changes in working capital) ----------
  app.get('/api/reports/funds-flow', h(async (req) => {
    const c = companyOf(req); const { from, to } = await period(c, req.query);
    const rows = await tb(c, from, to); const pl = await profitAndLoss(c, from, to);
    const sc = (r: TB) => r.schedule3 || (r.nature === 'A' ? 'ca' : 'cl');
    const isAL = (r: TB) => (r.nature === 'A' || r.nature === 'L') && r.system_code !== 'pl';
    const sumIf = (f: (r: TB) => boolean, v: (r: TB) => number) => r2(rows.filter(f).reduce((a, r) => a + v(r), 0));
    const dep = sumIf(r => r.nature === 'E' && /depreciation|amorti[sz]ation/i.test(r.ledger), r => r.debit - r.credit);
    const plLedger = sumIf(r => r.system_code === 'pl', r => -(r.closing - r.opening));
    // Working capital: current assets less current liabilities (bank overdraft and other short-term borrowings included).
    const CA: [string, string[]][] = [['Cash and bank balances', ['ca.cash']], ['Trade receivables', ['ca.receivables']], ['Inventories', ['ca.inventories']], ['Loans, advances and other current assets', ['ca.loans', 'ca.other', 'ca']]];
    const CL: [string, string[]][] = [['Trade payables', ['cl.payables']], ['Short-term borrowings (incl. bank overdraft)', ['cl.borrowings']], ['Other current liabilities and provisions', ['cl', 'cl.other', 'cl.provisions']]];
    const stockOpen = sumIf(r => r.schedule3 === 'ca.inventories', r => r.opening);
    const item = (label: string, codes: string[], sign: 1 | -1) => {
      if (codes.includes('ca.inventories')) return { label, opening: stockOpen, closing: r2(pl.stock.closing) };
      return { label, opening: sumIf(r => isAL(r) && codes.includes(sc(r)), r => sign * r.opening), closing: sumIf(r => isAL(r) && codes.includes(sc(r)), r => sign * r.closing) };
    };
    const ca = CA.map(([l, k]) => item(l, k, 1)), cl = CL.map(([l, k]) => item(l, k, -1));
    const tot = (xs: { opening: number; closing: number }[], k: 'opening' | 'closing') => r2(xs.reduce((a, x) => a + x[k], 0));
    const wcOpen = r2(tot(ca, 'opening') - tot(cl, 'opening')), wcClose = r2(tot(ca, 'closing') - tot(cl, 'closing'));
    // Long-term items: each movement is a source or a use of funds.
    const mv = (codes: string[], sign: 1 | -1) => rows.filter(r => isAL(r) && codes.includes(sc(r)) && r.closing !== r.opening).map(r => ({ name: r.ledger, amount: r2(sign * (r.closing - r.opening)) }));
    const sum = (ls: { amount: number }[]) => r2(ls.reduce((a, x) => a + x.amount, 0));
    const ffo = r2(pl.profit + dep + plLedger);
    const eq = mv(['equity', 'equity.reserves'], -1), ltb = mv(['ncl.borrowings', 'ncl'], -1);
    const ppe = mv(['nca.ppe'], 1), invs = mv(['nca.investments'], 1), onca = mv(['nca.other', 'nca'], 1);
    const ppeNet = r2(sum(ppe) + dep);   // additions before depreciation, net of sales
    const flows = [
      { label: ffo >= 0 ? 'Funds from operations' : 'Funds lost in operations', amount: ffo, ledgers: [{ name: 'Profit for the period', amount: pl.profit }, { name: 'Add: depreciation and amortisation', amount: dep }, ...(plLedger ? [{ name: 'Add: stock carried forward and other non-fund transfers', amount: plLedger }] : [])].filter(x => x.amount) },
      { label: sum(eq) >= 0 ? 'Capital introduced' : 'Capital withdrawn / drawings', amount: sum(eq), ledgers: eq },
      { label: sum(ltb) >= 0 ? 'Long-term borrowings raised' : 'Long-term borrowings repaid', amount: sum(ltb), ledgers: ltb },
      { label: ppeNet >= 0 ? 'Fixed assets bought' : 'Fixed assets sold', amount: -ppeNet, ledgers: ppe.map(x => ({ ...x, amount: -x.amount })) },
      { label: sum(invs) >= 0 ? 'Investments bought' : 'Investments sold', amount: -sum(invs), ledgers: invs.map(x => ({ ...x, amount: -x.amount })) },
      { label: 'Other non-current assets', amount: -sum(onca), ledgers: onca.map(x => ({ ...x, amount: -x.amount })) },
    ].filter(f => f.amount);
    const sources = flows.filter(f => f.amount > 0), uses = flows.filter(f => f.amount < 0).map(f => ({ ...f, amount: -f.amount, ledgers: f.ledgers.map(x => ({ ...x, amount: -x.amount })) }));
    const net = r2(sum(sources) - sum(uses));
    return { from, to, workingCapital: { currentAssets: ca, currentLiabilities: cl, opening: wcOpen, closing: wcClose, change: r2(wcClose - wcOpen) },
      sources, uses, totalSources: sum(sources), totalUses: sum(uses), net, difference: r2(net - (wcClose - wcOpen)) };
  }));

  // ---------- Ratios ----------
  app.get('/api/reports/ratios', h(async (req) => {
    const c = companyOf(req); const { from, to } = await period(c, req.query);
    const bs = await balanceSheet(c, to); const pl = await profitAndLoss(c, from, to);
    const H = (k: string) => bs.heads.find(x => x.key === k)!.amount; const P = (k: string) => pl.heads.find(x => x.key === k)!.amount;
    const ca = ['invt', 'tr', 'cash', 'stla', 'oca'].reduce((a, k) => a + H(k), 0), cl = ['stb', 'tp', 'ocl', 'stp'].reduce((a, k) => a + H(k), 0);
    const equity = H('equity') + H('reserves'), debt = H('ltb') + H('stb');
    const days = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1);
    const rev = P('rev'), cogs = P('pur') + pl.stock.change;
    const fin = (await tb(c, from, to)).filter(r => r.nature === 'E' && /interest|finance (cost|charge)/i.test(r.ledger)).reduce((a, r) => a + r.debit - r.credit, 0);
    const q = (n: number, d: number) => d ? Math.round(n / d * 100) / 100 : null;
    const pc = (n: number, d: number) => d ? Math.round(n / d * 10000) / 100 : null;
    return { from, to, days, ratios: [
      { group: 'Liquidity', name: 'Current ratio', value: q(ca, cl), unit: 'times', formula: 'Current assets ÷ current liabilities', parts: [ca, cl], hint: 'Above 1.33 is usually comfortable for bankers' },
      { group: 'Liquidity', name: 'Quick ratio', value: q(ca - H('invt'), cl), unit: 'times', formula: '(Current assets − inventories) ÷ current liabilities', parts: [ca - H('invt'), cl] },
      { group: 'Solvency', name: 'Debt-equity ratio', value: q(debt, equity), unit: 'times', formula: 'Borrowings ÷ (capital + reserves)', parts: [debt, equity] },
      { group: 'Solvency', name: 'Interest coverage', value: q(pl.profit + fin, fin), unit: 'times', formula: '(Profit before tax + finance costs) ÷ finance costs', parts: [pl.profit + fin, fin] },
      { group: 'Profitability', name: 'Gross profit margin', value: pc(pl.grossProfit, rev), unit: '%', formula: 'Gross profit ÷ revenue from operations', parts: [pl.grossProfit, rev] },
      { group: 'Profitability', name: 'Net profit margin', value: pc(pl.profit, rev), unit: '%', formula: 'Profit before tax ÷ revenue from operations', parts: [pl.profit, rev] },
      { group: 'Profitability', name: 'Return on capital employed', value: pc(pl.profit + fin, equity + debt), unit: '%', formula: '(Profit before tax + finance costs) ÷ (capital + reserves + borrowings), for the period', parts: [pl.profit + fin, equity + debt] },
      { group: 'Working capital', name: 'Debtor days', value: rev ? Math.round(H('tr') / rev * days) : null, unit: 'days', formula: `Trade receivables ÷ revenue × ${days} days`, parts: [H('tr'), rev] },
      { group: 'Working capital', name: 'Creditor days', value: P('pur') ? Math.round(H('tp') / P('pur') * days) : null, unit: 'days', formula: `Trade payables ÷ purchases × ${days} days`, parts: [H('tp'), P('pur')] },
      { group: 'Working capital', name: 'Inventory days', value: cogs > 0 ? Math.round(H('invt') / cogs * days) : null, unit: 'days', formula: `Inventories ÷ cost of goods sold × ${days} days`, parts: [H('invt'), cogs] },
    ] };
  }));
  registerConsolidation(app, db, { balanceSheet, profitAndLoss });
}
