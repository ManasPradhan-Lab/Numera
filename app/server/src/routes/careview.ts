// CAR1 CA Review Checklist. A simple to-do list for the CAs who review Numera: each check says what to do, where (screen code)
// and what the result should be. The CA marks it Done or Needs Change with a comment; the team marks it Fixed for a recheck.
// Built-in checks are added to a company the first time the list is opened; CAs and the owner can add their own.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, str } from './common.ts';

const SEE = ['owner', 'accountant', 'ca_reviewer', 'viewer'];
const REVIEWERS = ['owner', 'ca_reviewer'];        // mark Done / Needs Change, add checks
const FIXERS = ['owner', 'accountant'];            // mark Fixed (ready to recheck)
export const STATUSES = ['open', 'done', 'change', 'fixed'] as const;

type Check = { key: string; area: string; screen: string; title: string; steps: string; expected: string; feature_id?: string };
const c = (key: string, area: string, screen: string, title: string, steps: string, expected: string): Check => ({ key, area, screen, title, steps, expected });

/** Built-in checks, in the order a CA would work. Keep keys stable: they tie a company's marks to the check. */
export const CHECKS: Check[] = [
  // Accounting
  c('acc-groups', 'Accounting', 'GR01', 'Chart of accounts and groups', 'Open Account Groups. Check primary groups, nature (asset, liability, income, expense) and that groups map to Schedule III heads.', 'Groups follow Schedule III; no ledger sits in a wrong-nature group.'),
  c('acc-opening', 'Accounting', 'TB01', 'Opening balances', 'Open the Trial Balance on the first day of the year. Compare opening balances with last year\'s audited balance sheet.', 'Opening debit equals opening credit; difference in opening balance is nil.'),
  c('acc-journal', 'Accounting', 'JV01', 'Journal voucher posting', 'Pass a journal (e.g. Dr Rent 25,000 / Cr Landlord 25,000). Then open the Ledger report for both ledgers.', 'Voucher saves only when debits equal credits; both ledgers show the entry with the right date and narration.'),
  c('acc-payrec', 'Accounting', 'PV01', 'Payment, receipt and contra vouchers', 'Pass one payment, one receipt against a bill, and one cash deposit (contra). Check bank and party ledgers.', 'Bank and cash move correctly; bill-wise receipt reduces the invoice outstanding; contra does not touch income or expense.'),
  c('acc-notes', 'Accounting', 'CN01', 'Credit and debit notes', 'Raise a credit note against a sales invoice with GST. Check the party ledger, sales return and output GST.', 'Party balance, sales and output GST all reduce by the note amount; note links to the original invoice.'),
  c('acc-daybook', 'Accounting', 'DB01', 'Day Book completeness', 'Open the Day Book for a busy day. Compare with the vouchers you entered.', 'Every voucher appears once, in number order, with correct totals.'),
  c('acc-bankreco', 'Accounting', 'BR01', 'Bank reconciliation', 'Import or enter a bank statement, match entries, and view the reconciliation statement.', 'Balance as per books plus/minus unreconciled items equals balance as per bank.'),
  c('acc-lock', 'Accounting', 'PC02', 'Period lock and edit log', 'Lock a past month, then try to change a voucher in it. Open the Edit Log for a changed voucher.', 'Locked vouchers cannot be changed; every edit shows who, when, old and new values (Rule 3(1) audit trail).'),
  c('acc-depr', 'Accounting', 'FAS1', 'Fixed assets and depreciation', 'Add an asset, run depreciation, open the Fixed Asset Schedule and Income-tax Depreciation.', 'Companies Act depreciation (SLM/WDV by useful life) and income-tax block WDV are both correct; 180-day half-rate rule applied.'),
  c('acc-yearend', 'Accounting', 'PC01', 'Year-end close and carry forward', 'Run year-end close on a test company. Check the next year\'s opening Trial Balance.', 'Profit moves to reserves / capital; balance sheet ledgers carry forward; income and expense start at nil.'),
  // GST
  c('gst-b2b', 'GST', 'SI01', 'Sales invoice, same state (B2B)', 'Make an invoice to a registered party in the same state at 18%. Check the print and the ledgers.', 'CGST 9% + SGST 9% on taxable value; party GSTIN, place of supply, HSN and tax summary on the print.'),
  c('gst-inter', 'GST', 'SI01', 'Sales invoice, other state', 'Make an invoice to a party in another state.', 'IGST 18% only; place of supply is the buyer\'s state.'),
  c('gst-b2c', 'GST', 'SI01', 'B2C small and large invoices', 'Make a B2C invoice below and one above the B2CL limit to another state.', 'They go to B2CS and B2CL tables in GSTR-1 respectively.'),
  c('gst-rcm', 'GST', 'PI01', 'Reverse charge purchase', 'Book a purchase covered by reverse charge (e.g. GTA, legal services).', 'Tax shown as RCM liability, payable in cash; ITC claimable after payment; appears in GSTR-3B 3.1(d) and 4A(3).'),
  c('gst-blocked', 'GST', 'PI01', 'Blocked credit (Section 17(5))', 'Book a purchase of a blocked item (e.g. food, motor car).', 'GST goes to cost, not to input tax credit.'),
  c('gst-gstr1', 'GST', 'G101', 'GSTR-1 tables', 'Open GSTR-1 for the month. Tie B2B, B2CL, B2CS, CDNR, HSN summary and document summary to the sales register.', 'Totals match the books; HSN summary at the required digits; JSON downloads in the portal format.'),
  c('gst-gstr3b', 'GST', 'G3B1', 'GSTR-3B and set-off', 'Open GSTR-3B. Check 3.1, 4 (ITC) and the set-off of IGST, CGST, SGST under Rule 88A.', 'Liability and ITC tie to the books; set-off order is correct; cash payable is right.'),
  c('gst-2b', 'GST', 'G2B1', 'GSTR-2B matching', 'Import a GSTR-2B file and match with purchase bills.', 'Matched, missing in 2B, and missing in books are shown correctly; mismatches show the difference.'),
  c('gst-itc', 'GST', 'ITC1', 'ITC register and 180-day reversal', 'Open the ITC register. Look for unpaid bills older than 180 days.', 'Rule 37 reversal is flagged with amount and interest; re-claim after payment is shown.'),
  c('gst-einv', 'GST', 'EI01', 'e-Invoice (practice mode)', 'Generate an e-invoice for a B2B invoice; then cancel within 24 hours.', 'IRP JSON fields are complete (schema 1.1); IRN and QR appear on the print; cancel rules respected.'),
  c('gst-eway', 'GST', 'EW01', 'e-Way bill (practice mode)', 'Make an e-way bill for an invoice above the limit; update vehicle; check validity.', 'Validity by distance ends at midnight; Part B update and extension work.'),
  c('gst-gstr9', 'GST', 'G901', 'GSTR-9 annual return', 'Open GSTR-9 for the year. Compare tables 4 to 9 with the monthly returns.', 'Annual figures equal the sum of monthly GSTR-1 / 3B and the books.'),
  // TDS
  c('tds-deduct', 'TDS', 'PI01', 'TDS on a purchase bill', 'Book a contractor or professional bill with a TDS nature selected.', 'TDS on the taxable value (before GST), at the right rate and threshold (Income-tax Act 2025 section 393); party credited net.'),
  c('tds-nopan', 'TDS', 'TD01', 'No-PAN and lower deduction', 'Book a bill for a party without PAN, and one with a lower deduction certificate.', 'Higher rate for no PAN; certificate rate applied up to its limit only.'),
  c('tds-challan', 'TDS', 'TD01', 'TDS deposit, interest and quarterly statement', 'Record a TDS deposit after the due date; open the Quarterly Statement.', 'Interest per month or part is right; Form 140 rows and challan details are complete.'),
  // Inventory
  c('inv-stock', 'Inventory', 'ST01', 'Stock valuation', 'Open the Stock Summary at year end. Check quantities and valuation method.', 'Closing stock at cost or market value, whichever lower; value ties to the balance sheet.'),
  c('inv-moves', 'Inventory', 'MV01', 'Stock movement and godowns', 'Transfer stock between godowns; issue to production; check the movement report.', 'Quantities move correctly; no negative stock unless allowed; values carry over at cost.'),
  // Payroll
  c('pay-run', 'Payroll', 'PY01', 'Payroll run and statutory deductions', 'Run payroll for one month. Check PF, ESI, PT, TDS on salary and the journal it posts.', 'Deductions follow current ceilings and rates; salary payable and statutory liabilities post to the right ledgers.'),
  // Reports
  c('rep-tb', 'Reports', 'TB01', 'Trial Balance ties', 'Open the Trial Balance for the year to date.', 'Debit total equals credit total; drill-down from any line reaches the vouchers.'),
  c('rep-pl', 'Reports', 'PL01', 'Profit and Loss (Schedule III)', 'Open the Profit and Loss. Check heads, notes and previous-year column.', 'Format follows Schedule III Part II; net profit equals the Trial Balance result.'),
  c('rep-bs', 'Reports', 'BS02', 'Balance Sheet (Schedule III)', 'Open the Balance Sheet. Check current / non-current split, closing stock and GST balances.', 'Format follows Schedule III Part I; assets equal liabilities; figures tie to the Trial Balance.'),
  c('rep-cf', 'Reports', 'CF01', 'Cash Flow (AS 3 / Ind AS 7)', 'Open the Cash Flow. Check operating, investing and financing sections.', 'Indirect method; closing cash equals cash and bank balances in the Balance Sheet.'),
  c('rep-ageing', 'Reports', 'AR01', 'Receivables and payables ageing, MSME 45 days', 'Open Receivables and Payables ageing. Check bills to MSME suppliers older than 45 days.', 'Ageing buckets tie to party balances; MSME dues over 45 days are flagged (Section 43B(h)).'),
  c('rep-ratios', 'Reports', 'RA01', 'Ratio analysis', 'Open Ratio Analysis and recompute two ratios by hand.', 'Ratios match the Schedule III ratio definitions and the figures in the statements.'),
];

const LIST = `select i.id, i.key, i.area, i.screen, i.feature_id, i.title, i.steps, i.expected, i.status, i.comment, i.reviewer,
    to_char(i.reviewed_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI') reviewed_at, i.history, i.built_in, i.sort
  from ca_review_item i where i.company_id = $1 order by i.sort, i.created_at`;

/** Adds the built-in checks a company does not have yet (new checks reach companies that already started). */
export async function seedChecks(db: pg.Pool | pg.PoolClient, company: string) {
  const rows = CHECKS.map((k, n) => ({ ...k, feature_id: k.feature_id ?? null, sort: (n + 1) * 10 }));
  await db.query(`insert into ca_review_item (company_id, key, area, screen, feature_id, title, steps, expected, sort, built_in)
      select $1, x.key, x.area, x.screen, x.feature_id, x.title, x.steps, x.expected, x.sort, true
      from jsonb_to_recordset($2::jsonb) x(key text, area text, screen text, feature_id text, title text, steps text, expected text, sort int)
      on conflict (company_id, key) do nothing`, [company, JSON.stringify(rows)]);
}

export function registerCaReview(app: FastifyInstance, db: pg.Pool) {
  const see = (req: any) => { if (!SEE.includes(req.user?.role)) throw new Bad('Your role cannot see the review checklist', 403); };

  app.get('/api/ca-review', h(async (req) => {
    see(req); const co = companyOf(req); await seedChecks(db, co);
    const rows = (await db.query(LIST, [co])).rows;
    const count = (s: string) => rows.filter(r => r.status === s).length;
    return { rows, totals: { all: rows.length, open: count('open'), done: count('done'), change: count('change'), fixed: count('fixed') },
      can: { review: REVIEWERS.includes(req.user.role), fix: FIXERS.includes(req.user.role), add: REVIEWERS.includes(req.user.role) } };
  }));

  app.post('/api/ca-review', h(async (req) => {
    if (!REVIEWERS.includes(req.user?.role)) throw new Bad('Only a CA reviewer or the owner can add checks', 403);
    const co = companyOf(req); const b = req.body ?? {};
    const title = str(b.title, 200); if (!title) throw new Bad('Give the check a title');
    const sort = (await db.query(`select coalesce(max(sort), 0) + 10 s from ca_review_item where company_id = $1`, [co])).rows[0].s;
    const row = (await db.query(`insert into ca_review_item (company_id, area, screen, title, steps, expected, sort) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [co, str(b.area, 40) || 'Other', str(b.screen, 10).toUpperCase() || null, title, str(b.steps, 2000), str(b.expected, 2000), sort])).rows[0];
    return { id: row.id };
  }));

  app.post('/api/ca-review/:id/mark', h(async (req) => {
    const co = companyOf(req); const b = req.body ?? {}; const status = String(b.status ?? ''); const comment = str(b.comment, 4000);
    if (!(STATUSES as readonly string[]).includes(status)) throw new Bad('Status must be open, done, change or fixed');
    const role = req.user?.role;
    if (status === 'fixed' ? !FIXERS.includes(role) : !REVIEWERS.includes(role))
      throw new Bad(status === 'fixed' ? 'Only the owner or an accountant can mark a check fixed' : 'Only a CA reviewer or the owner can mark checks', 403);
    if (status === 'change' && !comment) throw new Bad('Write what needs to change');
    const cur = (await db.query(`select status from ca_review_item where id = $1 and company_id = $2`, [req.params.id, co])).rows[0];
    if (!cur) throw new Bad('Check not found', 404);
    if (status === 'fixed' && cur.status !== 'change') throw new Bad('Only a check marked Needs Change can be marked fixed');
    const entry = { at: new Date().toISOString(), by: req.user.name, role, status, comment: comment || null };
    const review = status === 'done' || status === 'change';
    await db.query(`update ca_review_item set status = $3, comment = coalesce($4, comment), history = history || $5::jsonb, updated_at = now(),
        reviewed_by = case when $6 then $7::uuid else reviewed_by end, reviewer = case when $6 then $8 else reviewer end, reviewed_at = case when $6 then now() else reviewed_at end
      where id = $1 and company_id = $2`, [req.params.id, co, status, comment || null, JSON.stringify([entry]), review, req.user.id, req.user.name]);
    return (await db.query(LIST.replace('where i.company_id = $1', 'where i.company_id = $1 and i.id = $2'), [co, req.params.id])).rows[0];
  }));

  app.delete('/api/ca-review/:id', h(async (req) => {
    if (!REVIEWERS.includes(req.user?.role)) throw new Bad('Only a CA reviewer or the owner can remove checks', 403);
    const r = await db.query(`delete from ca_review_item where id = $1 and company_id = $2 and not built_in`, [req.params.id, companyOf(req)]);
    if (!r.rowCount) throw new Bad('Built-in checks cannot be removed', 409);
    return { ok: true };
  }));

  /** Sign-offs in the shape of progress/reviews.json: checks marked Done that name a feature. */
  app.get('/api/ca-review/export', h(async (req) => {
    see(req);
    const rows = (await db.query(`select feature_id, key, title, reviewer, to_char(reviewed_at at time zone 'Asia/Kolkata','YYYY-MM-DD') date, comment
      from ca_review_item where company_id = $1 and status = 'done' order by sort`, [companyOf(req)])).rows;
    return { reviews: rows };
  }));
}
