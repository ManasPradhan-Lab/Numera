// TRY-01..04 Treasury: bank borrowings and limits (repayment schedules, EMIs, interest on cash credit, covenants),
// drawing power statements for the bank, letters of credit and bank guarantees with margin money, and deposits and investments.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from './common.ts';
import { stockValuation } from './stock.ts';
import { outstanding } from './outstanding.ts';

const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const addMonths = (d: string, n: number) => { const [y, m, dd] = d.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(dd, last)).padStart(2, '0')}`; };
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const monthEnd = (m: string) => { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10); };

export const KINDS: Record<string, [string, string]> = {   // kind -> [label, account group for a new ledger]
  term_loan: ['Term loan', 'sec'], cash_credit: ['Cash credit', 'bod'], overdraft: ['Overdraft', 'bod'], wcdl: ['Working capital demand loan', 'sec'], vehicle_loan: ['Vehicle loan', 'sec'], other: ['Other borrowing', 'uns'] };
const RUNNING = ['cash_credit', 'overdraft'];
const METRICS: Record<string, string> = { current_ratio: 'Current ratio', debt_equity: 'Debt-equity ratio', interest_cover: 'Interest coverage', quick_ratio: 'Quick ratio' };

type Row = { n: number; date: string; opening: number; interest: number; principal: number; emi: number; closing: number };
/** Repayment schedule of a term loan: moratorium months pay interest only, then EMI, equal principal or one bullet payment. */
export function schedule(b: { sanction: number; rate: number; start_date: string; tenure_months: number | null; moratorium_months: number; repayment: string }): Row[] {
  if (!b.tenure_months || b.repayment === 'on_demand') return [];
  const r = Number(b.rate) / 1200, P = Number(b.sanction), mor = b.moratorium_months || 0, n = Math.max(1, b.tenure_months - mor);
  const emi = r ? P * r * (1 + r) ** n / ((1 + r) ** n - 1) : P / n;
  const out: Row[] = []; let bal = P;
  for (let i = 1; i <= b.tenure_months; i++) {
    const interest = r2(bal * r); let principal = 0;
    if (i > mor) { const k = i - mor;
      principal = b.repayment === 'emi' ? (k === n ? bal : r2(emi - interest)) : b.repayment === 'equal_principal' ? (k === n ? bal : r2(P / n)) : (k === n ? bal : 0); }
    principal = r2(Math.min(principal, bal)); const closing = r2(bal - principal);
    out.push({ n: i, date: addMonths(b.start_date, i), opening: r2(bal), interest, principal, emi: r2(interest + principal), closing }); bal = closing;
  }
  return out;
}
/** Interest on a cash credit or overdraft for a month: daily debit balance x rate / 365. */
export function dailyInterest(opening: number, moves: { date: string; amount: number }[], from: string, to: string, rate: number) {
  let bal = opening, sum = 0; const by = new Map<string, number>(); for (const m of moves) by.set(m.date, (by.get(m.date) ?? 0) + m.amount);
  for (let d = from; d <= to; d = addDays(d, 1)) { bal += by.get(d) ?? 0; if (bal > 0) sum += bal; }
  return r2(sum * rate / 36500);
}
/** Value of a deposit on a date: simple, or compounded monthly / quarterly / half-yearly / yearly (payout deposits earn simple interest). */
export function depositValue(p: number, rate: number, from: string, to: string, compounding: string, payout: string) {
  const t = Math.max(0, days(from, to)) / 365; if (!rate) return p;
  if (compounding === 'simple' || payout !== 'cumulative') return r2(p * (1 + rate / 100 * t));
  const m = { monthly: 12, quarterly: 4, half_yearly: 2, yearly: 1 }[compounding] ?? 4;
  return r2(p * (1 + rate / 100 / m) ** (m * t));
}

export function registerTreasury(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: any, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j; };
  const ledgerFor = async (c: string, code: string, name: string, group: string) => (await db.query(`select id from ledger where company_id = $1 and system_code = $2`, [c, code])).rows[0]?.id
    ?? (await db.query(`select id from ledger where company_id = $1 and lower(name) = lower($2)`, [c, name])).rows[0]?.id
    ?? (await db.query(`insert into ledger (company_id, group_id, system_code, name) select $1, id, $2, $3 from account_group where company_id = $1 and code = $4 returning id`, [c, code, name, group])).rows[0].id;
  const newLedger = async (c: string, name: string, group: string) => (await db.query(`insert into ledger (company_id, group_id, name) select $1, id, $2 from account_group where company_id = $1 and code = $3 returning id`, [c, name, group])
    .catch(e => { if (e.code === '23505') throw new Bad(`A ledger named "${name}" already exists: choose it instead`, 409); throw e; })).rows[0].id;
  const groupOf = async (c: string, id: string) => (await db.query(`select g.code, l.name from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0];
  const bankOf = async (c: string, id: any) => { const g = id && await groupOf(c, id); if (!g || !['bank', 'cash', 'bod'].includes(g.code)) throw new Bad('Choose the bank account'); return id as string; };
  /** Ledger balance on a date: debit positive. */
  const balance = async (c: string, ledger: string, on: string) => +(await db.query(`select (l.opening_balance + coalesce((select sum(dr - cr) from book_line b where b.ledger_id = l.id and b.date <= $3), 0))::float b from ledger l where l.id = $1 and l.company_id = $2`, [ledger, c, on])).rows[0]?.b || 0;

  // ---------- TRY-01 borrowings ----------
  const loanOut = async (c: string, r: any, on = todayIst()) => {
    const out = r2(-(await balance(c, r.ledger_id, on)));
    const sch = r.kind === 'term_loan' || r.kind === 'vehicle_loan' || r.kind === 'wcdl' || r.kind === 'other' ? schedule(r) : [];
    const next0 = sch.find(x => x.date >= on && x.emi > 0) ?? null; const next = next0 ? (await dueOn(c, r, next0.date)) ?? next0 : null; const due = sch.filter(x => x.date <= on).slice(-1)[0];
    const fyStart = on.slice(5) >= '04-01' ? on.slice(0, 4) + '-04-01' : (+on.slice(0, 4) - 1) + '-04-01';
    const interest = +(await db.query(`select coalesce(sum(b.dr - b.cr),0)::float x from book_line b where b.company_id = $2 and b.ledger_id = $3 and b.date between $4 and $5
        and (exists (select 1 from voucher_line vl where vl.voucher_id = b.voucher_id and vl.ledger_id = $1)
          or b.voucher_id::text in (select value from jsonb_each_text(coalesce((select interest_runs from borrowing where ledger_id = $1 and company_id = $2 limit 1), '{}'::jsonb))))`,
      [r.ledger_id, c, await ledgerFor(c, 'int_borrow', 'Interest on Borrowings', 'ie'), fyStart, on])).rows[0].x;
    return { ...r, sanction: +r.sanction, rate: +r.rate, margin_stock: +r.margin_stock, margin_debtors: +r.margin_debtors, label: KINDS[r.kind][0], outstanding: out,
      available: RUNNING.includes(r.kind) ? r2(Math.max(0, +r.sanction - out)) : null, used_pct: +r.sanction ? Math.round(out / +r.sanction * 100) : 0,
      next_due: next ? { date: next.date, emi: next.emi, principal: next.principal, interest: next.interest } : null,
      as_per_schedule: due ? due.closing : sch.length ? +r.sanction : null, interest_fy: r2(interest),
      renewal_days: r.renewal_due ? days(on, r.renewal_due) : null };
  };
  const loans = async (c: string) => (await db.query(`select b.*, to_char(b.sanctioned_on,'YYYY-MM-DD') sanctioned_on, to_char(b.start_date,'YYYY-MM-DD') start_date, to_char(b.renewal_due,'YYYY-MM-DD') renewal_due, l.name ledger
    from borrowing b join ledger l on l.id = b.ledger_id where b.company_id = $1 order by b.status, b.kind, b.lender`, [c])).rows;
  const loanOf = async (c: string, id: string) => { const r = (await loans(c)).find((x: any) => x.id === id); if (!r) throw new Bad('No such borrowing', 404); return r; };
  const cleanLoan = async (c: string, b: any) => {
    if (!KINDS[b.kind]) throw new Bad('Choose the kind of borrowing'); const lender = str(b.lender, 80); if (!lender) throw new Bad('Give the lender (bank or institution)');
    const sanction = Number(b.sanction); if (!(sanction > 0)) throw new Bad('Give the sanctioned amount or limit');
    const rate = Number(b.rate); if (!(rate >= 0 && rate <= 40)) throw new Bad('Interest rate is 0 to 40% a year');
    if (!isDate(b.sanctioned_on)) throw new Bad('Give the sanction date'); const start = isDate(b.start_date) ? b.start_date : b.sanctioned_on;
    const running = RUNNING.includes(b.kind); const tenure = running ? null : Math.round(Number(b.tenure_months) || 0);
    if (!running && !(tenure! >= 1 && tenure! <= 480)) throw new Bad('Give the tenure in months');
    const mor = Math.round(Number(b.moratorium_months) || 0); if (!running && !(mor >= 0 && mor < tenure!)) throw new Bad('The moratorium must be shorter than the tenure');
    const repayment = running ? 'on_demand' : ['emi', 'equal_principal', 'bullet'].includes(b.repayment) ? b.repayment : 'emi';
    const pct = (v: any, d: number) => { const x = v === undefined || v === '' ? d : Number(v); if (!(x >= 0 && x <= 100)) throw new Bad('Margins are 0 to 100%'); return x; };
    const covenants = (Array.isArray(b.covenants) ? b.covenants : []).filter((k: any) => k && k.metric).map((k: any) => {
      if (!METRICS[k.metric]) throw new Bad('Unknown covenant'); const v = Number(k.value); if (!(v > 0)) throw new Bad('Give each covenant a value'); return { metric: k.metric, kind: k.kind === 'max' ? 'max' : 'min', value: v }; });
    let ledger = b.ledger_id || null;
    if (ledger) { const g = await groupOf(c, ledger); if (!g || !['sec', 'uns', 'loan', 'bod', 'bank'].includes(g.code)) throw new Bad('The account must be a loan or bank OD ledger'); }
    return { kind: b.kind, lender, account_no: str(b.account_no, 40) || null, ledger_id: ledger, sanction, sanctioned_on: b.sanctioned_on, rate, rate_type: b.rate_type === 'fixed' ? 'fixed' : 'floating', start_date: start,
      tenure_months: tenure, moratorium_months: running ? 0 : mor, repayment, margin_stock: pct(b.margin_stock, 25), margin_debtors: pct(b.margin_debtors, 40),
      debtor_days: Math.min(365, Math.max(1, Math.round(Number(b.debtor_days) || 90))), renewal_due: isDate(b.renewal_due) ? b.renewal_due : null, security: str(b.security, 500) || null, covenants, notes: str(b.notes, 1000) || null,
      status: b.status === 'closed' ? 'closed' : 'active' };
  };
  app.get('/api/treasury/loans', h(async (req) => { const c = companyOf(req); const on = isDate(req.query?.on) ? req.query.on : todayIst(); return Promise.all((await loans(c)).map((r: any) => loanOut(c, r, on))); }));
  app.get('/api/treasury/loans/:id', h(async (req) => { const c = companyOf(req); const r = await loanOf(c, req.params.id); return { ...(await loanOut(c, r)), schedule: schedule(r) }; }));
  app.post('/api/treasury/loans', h(async (req) => { mustEdit(req); const c = companyOf(req); const x = await cleanLoan(c, req.body || {});
    if (!x.ledger_id) x.ledger_id = await newLedger(c, `${x.lender} ${KINDS[x.kind][0]}${x.account_no ? ' ' + x.account_no.slice(-4) : ''}`, KINDS[x.kind][1]);
    const r = (await db.query(`insert into borrowing (company_id, kind, lender, account_no, ledger_id, sanction, sanctioned_on, rate, rate_type, start_date, tenure_months, moratorium_months, repayment, margin_stock, margin_debtors, debtor_days, renewal_due, security, covenants, notes, status)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21) returning id`, [c, x.kind, x.lender, x.account_no, x.ledger_id, x.sanction, x.sanctioned_on, x.rate, x.rate_type, x.start_date, x.tenure_months, x.moratorium_months, x.repayment,
      x.margin_stock, x.margin_debtors, x.debtor_days, x.renewal_due, x.security, JSON.stringify(x.covenants), x.notes, x.status]).catch(e => { if (e.code === '23505') throw new Bad('That account already has an active borrowing', 409); throw e; })).rows[0];
    await audit(db, req, 'borrowing', r.id, 'insert', null, { lender: x.lender, kind: x.kind, sanction: x.sanction }); return { id: r.id, ledger_id: x.ledger_id }; }));
  app.put('/api/treasury/loans/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const old = await loanOf(c, req.params.id); const x = await cleanLoan(c, { ...req.body, ledger_id: old.ledger_id });
    await db.query(`update borrowing set kind=$2, lender=$3, account_no=$4, sanction=$5, sanctioned_on=$6, rate=$7, rate_type=$8, start_date=$9, tenure_months=$10, moratorium_months=$11, repayment=$12, margin_stock=$13, margin_debtors=$14, debtor_days=$15,
      renewal_due=$16, security=$17, covenants=$18, notes=$19, status=$20 where id = $1`, [old.id, x.kind, x.lender, x.account_no, x.sanction, x.sanctioned_on, x.rate, x.rate_type, x.start_date, x.tenure_months, x.moratorium_months, x.repayment,
      x.margin_stock, x.margin_debtors, x.debtor_days, x.renewal_due, x.security, JSON.stringify(x.covenants), x.notes, x.status]);
    await audit(db, req, 'borrowing', old.id, 'update', { sanction: +old.sanction, rate: +old.rate, status: old.status }, { sanction: x.sanction, rate: x.rate, status: x.status }); return { ok: true }; }));
  // Disbursement: the loan amount received in the bank.
  app.post('/api/treasury/loans/:id/disburse', h(async (req) => { mustEdit(req); const c = companyOf(req); const r = await loanOf(c, req.params.id); const b: any = req.body || {};
    const bank = await bankOf(c, b.bank_ledger_id); const amount = r2(Number(b.amount) || 0); if (!(amount > 0)) throw new Bad('Give the amount received');
    const date = isDate(b.date) ? b.date : todayIst(); if (r2(-(await balance(c, r.ledger_id, date))) + amount > +r.sanction + 0.5) throw new Bad('That is more than the sanctioned amount');
    const v = await call(req, 'POST', '/api/vouchers', { type: 'receipt', date, narration: `${KINDS[r.kind][0]} disbursed by ${r.lender}`, lines: [{ ledger_id: bank, dr: amount }, { ledger_id: r.ledger_id, cr: amount }] });
    await audit(db, req, 'borrowing', r.id, 'update', null, { disbursed: amount, voucher: v.number }); return { voucher_id: v.id, number: v.number }; }));
  // EMI or instalment paid: principal to the loan, interest to Interest on Borrowings.
  app.post('/api/treasury/loans/:id/repay', h(async (req) => { mustEdit(req); const c = companyOf(req); const r = await loanOf(c, req.params.id); const b: any = req.body || {};
    const bank = await bankOf(c, b.bank_ledger_id); const date = isDate(b.date) ? b.date : todayIst();
    const row = await dueOn(c, r, date);
    const principal = r2(b.principal != null && b.principal !== '' ? Number(b.principal) : row?.principal ?? 0), interest = r2(b.interest != null && b.interest !== '' ? Number(b.interest) : row?.interest ?? 0);
    if (!(principal >= 0 && interest >= 0) || principal + interest <= 0) throw new Bad('Give the principal and interest paid');
    if (principal > r2(-(await balance(c, r.ledger_id, date))) + 0.5) throw new Bad('The principal is more than the loan outstanding');
    const lines = [principal ? { ledger_id: r.ledger_id, dr: principal } : null, interest ? { ledger_id: await ledgerFor(c, 'int_borrow', 'Interest on Borrowings', 'ie'), dr: interest } : null, { ledger_id: bank, cr: r2(principal + interest) }].filter(Boolean);
    const v = await call(req, 'POST', '/api/vouchers', { type: 'payment', date, narration: `${KINDS[r.kind][0]} instalment to ${r.lender}: principal ₹${principal.toLocaleString('en-IN')}, interest ₹${interest.toLocaleString('en-IN')}`, lines });
    // Kept with the borrowing, so an interest-only instalment (no line on the loan) still counts as its interest (BUG-41).
    await db.query(`update borrowing set interest_runs = coalesce(interest_runs, '{}'::jsonb) || jsonb_build_object($2::text, $3::text) where id = $1`, [r.id, 'pay:' + v.id, v.id]);
    await audit(db, req, 'borrowing', r.id, 'update', null, { repaid: principal, interest, voucher: v.number }); return { voucher_id: v.id, number: v.number, principal, interest }; }));
  /** The instalment due in a month, on what is actually owed: a loan drawn only in part pays interest and EMI on the part drawn (BUG-42). */
  async function dueOn(c: string, r: any, date: string) {
    const row = schedule(r).find(x => x.date.slice(0, 7) === date.slice(0, 7)); if (!row) return null;
    const owed = r2(-(await balance(c, r.ledger_id, addDays(date, -1)))); if (!(owed > 0) || Math.abs(owed - row.opening) < 1) return row;
    const rate = +r.rate / 1200, interest = r2(owed * rate), k = Math.max(1, (r.tenure_months || 0) - row.n + 1), mor = row.n <= (r.moratorium_months || 0);
    const emi = rate ? owed * rate * (1 + rate) ** k / ((1 + rate) ** k - 1) : owed / k;
    const principal = mor ? 0 : k === 1 ? owed : r.repayment === 'emi' ? r2(emi - interest) : r.repayment === 'equal_principal' ? r2(owed / k) : 0;
    return { ...row, opening: owed, interest, principal, emi: r2(interest + principal), closing: r2(owed - principal) };
  }
  // Interest on a cash credit / overdraft for a month, on the daily debit balance.
  app.get('/api/treasury/loans/:id/interest', h(async (req) => { const c = companyOf(req); const r = await loanOf(c, req.params.id); return ccInterest(c, r, String(req.query?.month || '')); }));
  const ccInterest = async (c: string, r: any, month: string) => {
    if (!RUNNING.includes(r.kind)) throw new Bad('Interest by daily balance is for cash credit and overdraft accounts'); if (!/^\d{4}-\d{2}$/.test(month)) throw new Bad('Give the month as YYYY-MM');
    const from = month + '-01', to = monthEnd(month); const open = -(await balance(c, r.ledger_id, addDays(from, -1)));
    const moves = (await db.query(`select to_char(date,'YYYY-MM-DD') date, sum(cr - dr)::float amount from book_line where ledger_id = $1 and date between $2 and $3 and not exists (select 1 from borrowing x where x.id = $4 and x.interest_runs ->> $5 = voucher_id::text) group by date`, [r.ledger_id, from, to, r.id, month])).rows;
    // A journal that was cancelled does not count as booked, so the month can be booked again (BUG-40).
    const run = r.interest_runs?.[month] ?? null;
    const booked = run && (await db.query(`select 1 from voucher where id = $1 and status <> 'cancelled'`, [run])).rowCount ? run : null;
    return { month, from, to, opening: r2(open), rate: +r.rate, interest: dailyInterest(open, moves, from, to, +r.rate), booked };
  };
  app.post('/api/treasury/loans/:id/interest', h(async (req) => { mustEdit(req); const c = companyOf(req); const r = await loanOf(c, req.params.id); const month = String(req.body?.month || '');
    const x = await ccInterest(c, r, month); if (x.booked) throw new Bad(`Interest for ${month} is already booked`, 409); if (!(x.interest > 0)) throw new Bad('No interest: the account was not in debit that month');
    const v = await call(req, 'POST', '/api/vouchers', { type: 'journal', date: x.to, narration: `Interest on ${r.lender} ${KINDS[r.kind][0].toLowerCase()} for ${month} at ${+r.rate}% on daily balances`,
      lines: [{ ledger_id: await ledgerFor(c, 'int_borrow', 'Interest on Borrowings', 'ie'), dr: x.interest }, { ledger_id: r.ledger_id, cr: x.interest }] });
    await db.query(`update borrowing set interest_runs = interest_runs || jsonb_build_object($2::text, $3::text) where id = $1`, [r.id, month, v.id]);
    await audit(db, req, 'borrowing', r.id, 'update', null, { interest: x.interest, month, voucher: v.number }); return { ...x, voucher_id: v.id, number: v.number }; }));
  // Covenants: the ratios the bank's sanction asks for, checked against the books.
  app.get('/api/treasury/covenants', h(async (req) => { const c = companyOf(req); const to = isDate(req.query?.to) ? req.query.to : todayIst();
    const list = (await loans(c)).filter((r: any) => r.status === 'active' && r.covenants.length); if (!list.length) return { to, rows: [] };
    const rat = (await call(req, 'GET', `/api/reports/ratios?to=${to}`)).ratios; const val = (m: string) => rat.find((x: any) => x.name === METRICS[m])?.value ?? null;
    return { to, rows: list.flatMap((r: any) => r.covenants.map((k: any) => { const v = val(k.metric);
      return { borrowing_id: r.id, lender: r.lender, metric: k.metric, name: METRICS[k.metric], kind: k.kind, value: k.value, actual: v, ok: v == null ? null : k.kind === 'min' ? v >= k.value : v <= k.value }; })) }; }));

  // ---------- TRY-02 drawing power ----------
  const drawingPower = async (c: string, r: any, on: string) => {
    if (!RUNNING.includes(r.kind) && r.kind !== 'wcdl') throw new Bad('Drawing power is for cash credit, overdraft and working capital limits');
    const stock = r2((await stockValuation(db, c, on)).reduce((a, x) => a + (x.value || 0), 0));
    // UX-41: creditors are trade payables for goods only (suppliers whose vouchers brought stock in); expense and capital creditors are left out.
    const goods = new Set((await db.query(`select distinct vl.ledger_id from stock_move m join voucher v on v.id = m.voucher_id join voucher_line vl on vl.voucher_id = v.id
      where m.company_id = $1 and m.qty > 0 and v.status = 'posted' and v.date <= $2`, [c, on])).rows.map((x: any) => x.ledger_id));
    const pay = await outstanding(db, c, { side: 'payable', to: on });
    const goodsPay = (pay.parties as any[]).filter(p => goods.has(p.id)); const creditors = r2(Math.max(0, goodsPay.reduce((a, p) => a + p.balance, 0)));
    const otherCreditors = r2(Math.max(0, (pay.parties as any[]).filter(p => !goods.has(p.id)).reduce((a, p) => a + p.balance, 0)));
    const rec = await outstanding(db, c, { side: 'receivable', to: on, basis: 'bill' });
    let total = 0, eligible = 0; const ages: Record<string, number> = { upto: 0, over: 0 };
    for (const p of rec.parties as any[]) for (const it of p.items) { if (it.amount <= 0) continue; total += it.amount; const age = days(it.date, on); if (age <= r.debtor_days) { eligible += it.amount; ages.upto += it.amount; } else ages.over += it.amount; }
    // UX-41: advances received from customers (credit balances) come off eligible debtors.
    const advances = r2((rec.parties as any[]).reduce((a, p) => a + Math.max(0, -p.balance), 0)); eligible = Math.max(0, eligible - advances);
    const paidStock = r2(Math.max(0, stock - creditors)); const dpStock = r2(paidStock * (1 - +r.margin_stock / 100)), dpDebtors = r2(eligible * (1 - +r.margin_debtors / 100));
    const dp = r2(dpStock + dpDebtors); const limit = +r.sanction; const out = r2(-(await balance(c, r.ledger_id, on))); const allowed = r2(Math.min(dp, limit));
    return { borrowing_id: r.id, lender: r.lender, as_on: on, stock, creditors, other_creditors: otherCreditors, customer_advances: advances, paid_stock: paidStock, margin_stock: +r.margin_stock, dp_stock: dpStock,
      debtors_total: r2(total), debtor_days: r.debtor_days, debtors_eligible: r2(eligible), debtors_older: r2(ages.over), margin_debtors: +r.margin_debtors, dp_debtors: dpDebtors,
      drawing_power: dp, limit, allowed, outstanding: out, headroom: r2(allowed - out), excess: r2(Math.max(0, out - allowed)) };
  };
  app.get('/api/treasury/dp', h(async (req) => { const c = companyOf(req); const r = await loanOf(c, String(req.query?.borrowing_id || '')); return drawingPower(c, r, isDate(req.query?.on) ? req.query.on : todayIst()); }));
  app.get('/api/treasury/dp-statements', h(async (req) => (await db.query(`select s.id, s.borrowing_id, b.lender, to_char(s.as_on,'YYYY-MM-DD') as_on, s.drawing_power::float drawing_power, s.figures, s.status, to_char(s.submitted_on,'YYYY-MM-DD') submitted_on
    from dp_statement s join borrowing b on b.id = s.borrowing_id where s.company_id = $1 order by s.as_on desc limit 120`, [companyOf(req)])).rows));
  app.post('/api/treasury/dp-statements', h(async (req) => { mustEdit(req); const c = companyOf(req); const r = await loanOf(c, String(req.body?.borrowing_id || '')); const on = isDate(req.body?.as_on) ? req.body.as_on : todayIst();
    const x = await drawingPower(c, r, on); const old = (await db.query(`select id, status from dp_statement where borrowing_id = $1 and as_on = $2`, [r.id, on])).rows[0];
    if (old?.status === 'submitted') throw new Bad('The statement for that date is already submitted to the bank', 409);
    const id = old ? (await db.query(`update dp_statement set figures = $2, drawing_power = $3 where id = $1 returning id`, [old.id, JSON.stringify(x), x.drawing_power])).rows[0].id
      : (await db.query(`insert into dp_statement (company_id, borrowing_id, as_on, figures, drawing_power, created_by) values ($1,$2,$3,$4,$5,$6) returning id`, [c, r.id, on, JSON.stringify(x), x.drawing_power, req.user.id])).rows[0].id;
    await audit(db, req, 'dp_statement', id, old ? 'update' : 'insert', null, { as_on: on, drawing_power: x.drawing_power }); return { id, ...x }; }));
  app.post('/api/treasury/dp-statements/:id/submit', h(async (req) => { mustEdit(req); const c = companyOf(req); const date = isDate(req.body?.date) ? req.body.date : todayIst();
    const r = await db.query(`update dp_statement set status = 'submitted', submitted_on = $3 where id = $1 and company_id = $2 and status = 'draft'`, [req.params.id, c, date]).catch(() => ({ rowCount: 0 }));
    if (!r.rowCount) throw new Bad('No draft statement like that', 404); await audit(db, req, 'dp_statement', req.params.id, 'update', { status: 'draft' }, { status: 'submitted', on: date }); return { ok: true }; }));

  // ---------- TRY-03 letters of credit and bank guarantees ----------
  const instOut = (r: any, on = todayIst()) => ({ ...r, amount: +r.amount, margin_pct: +r.margin_pct, commission: +r.commission, margin: r2(+r.amount * +r.margin_pct / 100), days_left: days(on, r.claim_until || r.expiry) });
  const instruments = async (c: string) => (await db.query(`select i.*, to_char(i.issued_on,'YYYY-MM-DD') issued_on, to_char(i.expiry,'YYYY-MM-DD') expiry, to_char(i.claim_until,'YYYY-MM-DD') claim_until, to_char(i.closed_on,'YYYY-MM-DD') closed_on,
      bl.name bank, pl.name party, mv.number margin_voucher, rv.number release_voucher from lc_bg i join ledger bl on bl.id = i.bank_ledger_id left join ledger pl on pl.id = i.party_ledger_id
      left join voucher mv on mv.id = i.margin_voucher_id left join voucher rv on rv.id = i.release_voucher_id where i.company_id = $1 order by i.status = 'open' desc, i.expiry`, [c])).rows.map(r => instOut(r));
  app.get('/api/treasury/instruments', h(async (req) => instruments(companyOf(req))));
  app.post('/api/treasury/instruments', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const kind = b.kind === 'bg' ? 'bg' : b.kind === 'lc' ? 'lc' : null; if (!kind) throw new Bad('Choose LC or bank guarantee'); const bank = await bankOf(c, b.bank_ledger_id);
    const number = str(b.number, 40); if (!number) throw new Bad('Give the LC or guarantee number'); const beneficiary = str(b.beneficiary, 120); if (!beneficiary) throw new Bad('Give the beneficiary');
    const amount = r2(Number(b.amount) || 0); if (!(amount > 0)) throw new Bad('Give the amount'); if (!isDate(b.issued_on) || !isDate(b.expiry) || b.expiry < b.issued_on) throw new Bad('Give the issue and expiry dates');
    const claim = isDate(b.claim_until) ? b.claim_until : null; if (claim && claim < b.expiry) throw new Bad('The claim period ends on or after expiry');
    const mp = Number(b.margin_pct) || 0; if (!(mp >= 0 && mp <= 100)) throw new Bad('Margin is 0 to 100%'); const comm = r2(Number(b.commission) || 0); if (comm < 0) throw new Bad('Commission cannot be negative');
    const party = b.party_ledger_id || null; if (party && !(await groupOf(c, party))) throw new Bad('No such party');
    const currency = /^[A-Z]{3}$/.test(String(b.currency || 'INR')) ? String(b.currency || 'INR') : 'INR';
    const cl = await db.connect(); let id = '';
    try { await cl.query('begin');
      id = (await cl.query(`insert into lc_bg (company_id, kind, bank_ledger_id, number, party_ledger_id, beneficiary, purpose, amount, currency, issued_on, expiry, claim_until, margin_pct, commission)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`, [c, kind, bank, number, party, beneficiary, str(b.purpose, 200) || null, amount, currency, b.issued_on, b.expiry, claim, mp, comm])
        .catch(e => { if (e.code === '23505') throw new Bad(`${kind.toUpperCase()} ${number} is already entered`, 409); throw e; })).rows[0].id;
      await cl.query('commit'); } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    const margin = r2(amount * mp / 100); let mv: any = null;
    if (margin > 0 || comm > 0) {
      const lines = [margin ? { ledger_id: await ledgerFor(c, 'margin_money', 'Margin Money with Banks', 'dep'), dr: margin } : null, comm ? { ledger_id: await ledgerFor(c, 'bank_charges', 'Bank Charges', 'ie'), dr: comm } : null, { ledger_id: bank, cr: r2(margin + comm) }].filter(Boolean);
      mv = await call(req, 'POST', '/api/vouchers', { type: 'payment', date: b.issued_on, narration: `${kind === 'lc' ? 'Letter of credit' : 'Bank guarantee'} ${number} for ${beneficiary}: margin ${mp}% and commission`, lines }).catch(async e => { await db.query('delete from lc_bg where id = $1', [id]); throw e; });
      await db.query('update lc_bg set margin_voucher_id = $2 where id = $1', [id, mv.id]); }
    await audit(db, req, 'lc_bg', id, 'insert', null, { kind, number, amount, expiry: b.expiry }); return { id, margin_voucher: mv?.number ?? null }; }));
  app.post('/api/treasury/instruments/:id/close', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const i = (await instruments(c)).find((x: any) => x.id === req.params.id); if (!i) throw new Bad('No such LC or guarantee', 404); if (i.status !== 'open') throw new Bad('It is already closed', 409);
    const status = ['utilised', 'invoked', 'expired', 'closed'].includes(b.status) ? b.status : null; if (!status) throw new Bad('Choose how it ended'); const date = isDate(b.date) ? b.date : todayIst();
    if (date < i.issued_on) throw new Bad('The date is before it was issued');
    let rv: any = null; const marginL = i.margin > 0 ? await ledgerFor(c, 'margin_money', 'Margin Money with Banks', 'dep') : null;
    if (status === 'invoked') { const amt = r2(Number(b.amount) || i.amount); if (!(amt > 0 && amt <= i.amount)) throw new Bad('Give the amount paid by the bank on invocation');
      const fromMargin = r2(Math.min(i.margin, amt)); const lines = [{ ledger_id: await ledgerFor(c, 'bg_invoked', 'Guarantees Invoked', 'ie'), dr: amt }, fromMargin ? { ledger_id: marginL, cr: fromMargin } : null, amt - fromMargin > 0 ? { ledger_id: i.bank_ledger_id, cr: r2(amt - fromMargin) } : null,
        i.margin - fromMargin > 0 ? { ledger_id: i.bank_ledger_id, dr: r2(i.margin - fromMargin) } : null, i.margin - fromMargin > 0 ? { ledger_id: marginL, cr: r2(i.margin - fromMargin) } : null].filter(Boolean);
      rv = await call(req, 'POST', '/api/vouchers', { type: 'journal', date, narration: `${i.kind === 'lc' ? 'LC' : 'Guarantee'} ${i.number} invoked by ${i.beneficiary}`, lines }); }
    else if (i.margin > 0) rv = await call(req, 'POST', '/api/vouchers', { type: 'receipt', date, narration: `Margin released on ${i.kind === 'lc' ? 'LC' : 'guarantee'} ${i.number} (${status})`, lines: [{ ledger_id: i.bank_ledger_id, dr: i.margin }, { ledger_id: marginL, cr: i.margin }] });
    await db.query(`update lc_bg set status = $2, closed_on = $3, release_voucher_id = $4 where id = $1`, [i.id, status, date, rv?.id ?? null]);
    await audit(db, req, 'lc_bg', i.id, 'update', { status: 'open' }, { status, voucher: rv?.number }); return { ok: true, voucher: rv?.number ?? null }; }));

  // ---------- TRY-04 deposits and investments ----------
  const IKIND: Record<string, [string, string]> = { fd: ['Fixed deposit', 'dep'], mutual_fund: ['Mutual fund', 'inv'], bond: ['Bond', 'inv'], shares: ['Shares', 'inv'], other: ['Investment', 'inv'] };
  const invs = async (c: string) => (await db.query(`select i.*, to_char(i.start_date,'YYYY-MM-DD') start_date, to_char(i.maturity_date,'YYYY-MM-DD') maturity_date, to_char(i.accrued_to,'YYYY-MM-DD') accrued_to, to_char(i.nav_on,'YYYY-MM-DD') nav_on,
      to_char(i.closed_on,'YYYY-MM-DD') closed_on, l.name ledger, (select coalesce(sum(amount),0)::float from investment_accrual a where a.investment_id = i.id) accrued from investment i join ledger l on l.id = i.ledger_id where i.company_id = $1 order by i.status, i.maturity_date nulls last`, [c])).rows;
  const invOut = (r: any, on = todayIst()) => { const amount = +r.amount, rate = r.rate == null ? null : +r.rate;
    const end = r.maturity_date && r.maturity_date < on ? r.maturity_date : on;
    const value = r.kind === 'fd' || r.kind === 'bond' ? depositValue(amount, rate || 0, r.start_date, end, r.compounding, r.payout) : r.units && r.nav ? r2(+r.units * +r.nav) : amount;
    const atMaturity = r.maturity_date && (r.kind === 'fd' || r.kind === 'bond') ? depositValue(amount, rate || 0, r.start_date, r.maturity_date, r.compounding, r.payout) : null;
    return { ...r, amount, rate, units: r.units == null ? null : +r.units, nav: r.nav == null ? null : +r.nav, label: IKIND[r.kind][0], value, gain: r2(value - amount), at_maturity: atMaturity,
      days_to_maturity: r.maturity_date ? days(on, r.maturity_date) : null }; };
  app.get('/api/treasury/investments', h(async (req) => (await invs(companyOf(req))).map(r => invOut(r))));
  app.post('/api/treasury/investments', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    if (!IKIND[b.kind]) throw new Bad('Choose the kind of investment'); const name = str(b.name, 80); if (!name) throw new Bad('Give the bank, fund or company name');
    const amount = r2(Number(b.amount) || 0); if (!(amount > 0)) throw new Bad('Give the amount invested'); if (!isDate(b.start_date)) throw new Bad('Give the date invested');
    const mat = isDate(b.maturity_date) ? b.maturity_date : null; if (b.kind === 'fd' && !mat) throw new Bad('Give the maturity date'); if (mat && mat < b.start_date) throw new Bad('Maturity is before the start');
    const rate = b.rate === '' || b.rate == null ? null : Number(b.rate); if (rate != null && !(rate >= 0 && rate <= 40)) throw new Bad('Rate is 0 to 40%'); if (b.kind === 'fd' && rate == null) throw new Bad('Give the interest rate');
    const comp = ['simple', 'monthly', 'quarterly', 'half_yearly', 'yearly'].includes(b.compounding) ? b.compounding : 'quarterly', payout = ['cumulative', 'monthly', 'quarterly', 'yearly'].includes(b.payout) ? b.payout : 'cumulative';
    const units = Number(b.units) > 0 ? Number(b.units) : null; const ref = str(b.ref_no, 40) || null;
    // Already in the books: use the ledger it is in. A new empty ledger would book the whole amount as income at maturity (BUG-43).
    let ledger: string;
    if (!b.bank_ledger_id) { const g = b.ledger_id && await groupOf(c, b.ledger_id); if (!g || !['dep', 'inv', 'ca', 'la'].includes(g.code)) throw new Bad('Choose the bank it is paid from, or the ledger it is already in');
      if ((await db.query(`select 1 from investment where ledger_id = $1 and status = 'open'`, [b.ledger_id])).rowCount) throw new Bad('That ledger already belongs to an open investment', 409);
      ledger = b.ledger_id; }
    else {   // a second lot of the same fund gets its own ledger, "(2)" and so on, rather than a refusal it cannot get round
      const base = `${IKIND[b.kind][0]} ${name}${ref ? ' ' + ref.slice(-6) : ''}`; let n = 1;
      while (n < 50 && (await db.query(`select 1 from ledger where company_id = $1 and lower(name) = lower($2)`, [c, n === 1 ? base : `${base} (${n})`])).rowCount) n++;
      ledger = await newLedger(c, n === 1 ? base : `${base} (${n})`, IKIND[b.kind][1]); }
    const id = (await db.query(`insert into investment (company_id, kind, name, ref_no, ledger_id, amount, start_date, maturity_date, rate, compounding, payout, units, nav, nav_on, lien)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning id`, [c, b.kind, name, ref, ledger, amount, b.start_date, mat, rate, comp, payout, units, units ? r2(amount / units * 10000) / 10000 : null, units ? b.start_date : null, str(b.lien, 200) || null])).rows[0].id;
    let v: any = null; if (b.bank_ledger_id) { const bank = await bankOf(c, b.bank_ledger_id);
      v = await call(req, 'POST', '/api/vouchers', { type: 'payment', date: b.start_date, narration: `${IKIND[b.kind][0]} ${name}${ref ? ' (' + ref + ')' : ''}`, lines: [{ ledger_id: ledger, dr: amount }, { ledger_id: bank, cr: amount }] }); }
    await audit(db, req, 'investment', id, 'insert', null, { kind: b.kind, name, amount }); return { id, ledger_id: ledger, voucher: v?.number ?? null }; }));
  app.put('/api/treasury/investments/:id/nav', h(async (req) => { mustEdit(req); const c = companyOf(req); const nav = Number(req.body?.nav); if (!(nav > 0)) throw new Bad('Give the NAV or price');
    const on = isDate(req.body?.on) ? req.body.on : todayIst(); const r = await db.query(`update investment set nav = $3, nav_on = $4 where id = $1 and company_id = $2 and units is not null and status = 'open'`, [req.params.id, c, nav, on]).catch(() => ({ rowCount: 0 }));
    if (!r.rowCount) throw new Bad('Only open unit-based investments have a NAV', 404); return { ok: true }; }));
  // Interest accrued on a deposit up to a date (year-end or month-end): Dr Interest Accrued, Cr Interest on Deposits.
  app.post('/api/treasury/investments/:id/accrue', h(async (req) => { mustEdit(req); const c = companyOf(req); const i = (await invs(c)).find((x: any) => x.id === req.params.id); if (!i) throw new Bad('No such investment', 404);
    if (i.status !== 'open' || !['fd', 'bond'].includes(i.kind) || i.rate == null) throw new Bad('Interest is accrued on open deposits and bonds only', 409);
    let to = isDate(req.body?.to) ? req.body.to : todayIst(); if (i.maturity_date && to > i.maturity_date) to = i.maturity_date; const from = i.accrued_to || i.start_date; if (to <= from) throw new Bad('Already accrued up to that date', 409);
    const amt = r2(depositValue(+i.amount, +i.rate, i.start_date, to, i.compounding, i.payout) - depositValue(+i.amount, +i.rate, i.start_date, from, i.compounding, i.payout)); if (!(amt > 0)) throw new Bad('No interest to accrue');
    const v = await call(req, 'POST', '/api/vouchers', { type: 'journal', date: to, narration: `Interest accrued on ${i.ledger} from ${from} to ${to}`, lines: [{ ledger_id: await ledgerFor(c, 'int_accrued', 'Interest Accrued on Deposits', 'ca'), dr: amt }, { ledger_id: await ledgerFor(c, 'int_deposits', 'Interest on Deposits', 'ii'), cr: amt }] });
    await db.query('insert into investment_accrual (investment_id, from_date, to_date, amount, voucher_id) values ($1,$2,$3,$4,$5)', [i.id, from, to, amt, v.id]); await db.query('update investment set accrued_to = $2 where id = $1', [i.id, to]);
    await audit(db, req, 'investment', i.id, 'update', null, { accrued: amt, to, voucher: v.number }); return { amount: amt, from, to, number: v.number }; }));
  // Maturity or sale: money received, TDS deducted by the bank, principal and accrued interest cleared, the rest is income (or loss).
  app.post('/api/treasury/investments/:id/close', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const i = (await invs(c)).find((x: any) => x.id === req.params.id); if (!i) throw new Bad('No such investment', 404);
    if (i.status !== 'open') throw new Bad('Already closed', 409); const bank = await bankOf(c, b.bank_ledger_id); const date = isDate(b.date) ? b.date : todayIst(); if (date < i.start_date) throw new Bad('The date is before the start');
    const received = r2(Number(b.received) || 0), tds = r2(Number(b.tds) || 0); if (!(received > 0) || tds < 0) throw new Bad('Give the amount received (and TDS, if any)');
    const book = r2(await balance(c, i.ledger_id, date)), accrued = r2(+i.accrued); const income = r2(received + tds - book - accrued);
    const isInt = ['fd', 'bond'].includes(i.kind); const incL = isInt ? await ledgerFor(c, 'int_deposits', 'Interest on Deposits', 'ii') : income >= 0 ? await ledgerFor(c, 'inv_gain', 'Profit on Sale of Investments', 'ii') : await ledgerFor(c, 'inv_loss', 'Loss on Sale of Investments', 'ie');
    const lines: any[] = [{ ledger_id: bank, dr: received }]; if (tds) lines.push({ ledger_id: await ledgerFor(c, 'tds_receivable', 'TDS Receivable', 'ca'), dr: tds });
    if (book) lines.push({ ledger_id: i.ledger_id, cr: book }); if (accrued) lines.push({ ledger_id: await ledgerFor(c, 'int_accrued', 'Interest Accrued on Deposits', 'ca'), cr: accrued });
    if (income > 0) lines.push({ ledger_id: incL, cr: income }); else if (income < 0) lines.push({ ledger_id: incL, dr: -income });
    const v = await call(req, 'POST', '/api/vouchers', { type: 'receipt', date, narration: `${i.ledger} ${i.maturity_date && date >= i.maturity_date ? 'matured' : 'closed'}: received ₹${received.toLocaleString('en-IN')}${tds ? `, TDS ₹${tds.toLocaleString('en-IN')}` : ''}`, lines });
    await db.query(`update investment set status = $2, closed_on = $3, close_voucher_id = $4 where id = $1`, [i.id, i.maturity_date && date >= i.maturity_date ? 'matured' : 'closed', date, v.id]);
    await audit(db, req, 'investment', i.id, 'update', { status: 'open' }, { status: 'closed', received, income, voucher: v.number }); return { income, number: v.number }; }));

  // ---------- treasury summary ----------
  app.get('/api/treasury/summary', h(async (req) => { const c = companyOf(req); const on = todayIst(); const soon = addDays(on, 30);
    const ls = await Promise.all((await loans(c)).filter((r: any) => r.status === 'active').map((r: any) => loanOut(c, r, on)));
    const ins = (await instruments(c)).filter((x: any) => x.status === 'open'); const iv = (await invs(c)).filter((x: any) => x.status === 'open').map(r => invOut(r, on));
    const due: any[] = [];
    for (const l of ls) { if (l.next_due && l.next_due.date <= soon) due.push({ kind: 'emi', date: l.next_due.date, text: `EMI to ${l.lender}`, amount: l.next_due.emi });
      if (l.renewal_due && l.renewal_due <= addDays(on, 60)) due.push({ kind: 'renewal', date: l.renewal_due, text: `${l.label} renewal with ${l.lender}`, amount: l.sanction }); }
    for (const x of ins) if ((x.claim_until || x.expiry) <= soon) due.push({ kind: x.kind, date: x.claim_until || x.expiry, text: `${x.kind === 'lc' ? 'LC' : 'Guarantee'} ${x.number} (${x.beneficiary}) expires`, amount: x.amount });
    for (const x of iv) if (x.maturity_date && x.maturity_date <= soon) due.push({ kind: 'maturity', date: x.maturity_date, text: `${x.ledger} matures`, amount: x.at_maturity ?? x.value });
    return { on, borrowed: r2(ls.reduce((a, l) => a + l.outstanding, 0)), limits: r2(ls.filter(l => RUNNING.includes(l.kind)).reduce((a, l) => a + l.sanction, 0)),
      available: r2(ls.reduce((a, l) => a + (l.available ?? 0), 0)), lc_open: r2(ins.filter((x: any) => x.kind === 'lc').reduce((a: number, x: any) => a + x.amount, 0)),
      bg_open: r2(ins.filter((x: any) => x.kind === 'bg').reduce((a: number, x: any) => a + x.amount, 0)), margin: r2(ins.reduce((a: number, x: any) => a + x.margin, 0)),
      invested: r2(iv.reduce((a, x) => a + x.amount, 0)), value: r2(iv.reduce((a, x) => a + x.value, 0)), due: due.sort((a, b) => a.date.localeCompare(b.date)) }; }));
}
