// Loans and subsidies rules (LNS-01..07) that need no database: kinds of incentive and how each is accounted, claim status moves,
// interest subvention from the daily loan outstanding, deferred capital grant released over the asset's life, PMEGP lock-in,
// credit guarantee fee slabs, Mudra / Stand-Up India / PMEGP limits, document checklists, repeating conditions.
export const r2 = (n: number) => Math.round(n * 100) / 100;
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
export const addDays = (s: string, n: number) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const addMonths = (s: string, n: number) => { const [y, m, d] = s.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`; };
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);

/** Kinds of incentive: label, usual accounting and a hint. income = other income when sanctioned; deferred = capital grant shown as
 *  deferred income and released over the asset's life (Ind AS 20 / AS 12); asset_cost = taken off the asset's cost; reduce_expense =
 *  credited to the expense it pays for (interest, power, duty); pmegp = margin money held by the bank as a 3-year TDR, then set off
 *  against the loan. */
export const KINDS: Record<string, { name: string; treatment: string; hint: string }> = {
  capital_subsidy: { name: 'Capital investment subsidy', treatment: 'deferred', hint: 'State industrial policy or central scheme on plant and machinery or building' },
  interest_subvention: { name: 'Interest subvention', treatment: 'reduce_expense', hint: 'A share of the interest on a term loan or working capital paid back' },
  sgst_reimbursement: { name: 'SGST / net SGST reimbursement', treatment: 'income', hint: 'State refunds the SGST paid in cash, usually claimed every quarter or year' },
  power_subsidy: { name: 'Power tariff subsidy / electricity duty waiver', treatment: 'reduce_expense', hint: 'Per-unit rebate or duty exemption' },
  stamp_duty: { name: 'Stamp duty / registration refund', treatment: 'asset_cost', hint: 'Refund of stamp duty on land or a lease for the unit' },
  pmegp_margin: { name: 'PMEGP margin money', treatment: 'pmegp', hint: 'Held by the bank as a TDR for 3 years, then adjusted to the loan' },
  pli: { name: 'Production linked incentive (PLI)', treatment: 'income', hint: 'Incentive on incremental sales; claim yearly with a CA certificate' },
  export_ies: { name: 'Interest equalisation on export credit', treatment: 'reduce_expense', hint: 'Usually given by the bank at disbursement; record the benefit' },
  training: { name: 'Skill or training reimbursement', treatment: 'reduce_expense', hint: 'Employment or training cost reimbursed' },
  other: { name: 'Other grant or incentive', treatment: 'income', hint: '' },
};
export const TREATMENTS: Record<string, string> = { income: 'Other income on sanction', deferred: 'Deferred income, released over the asset life', asset_cost: 'Reduce the asset cost',
  reduce_expense: 'Reduce the expense it pays for', pmegp: 'PMEGP: TDR for 3 years, then set off against the loan' };

export type ClaimStatus = 'eligible' | 'applied' | 'query' | 'sanctioned' | 'received' | 'rejected' | 'lapsed' | 'clawed_back';
export const STATUS_NAMES: Record<ClaimStatus, string> = { eligible: 'Eligible, Not Applied', applied: 'Applied', query: 'Query Raised', sanctioned: 'Sanctioned', received: 'Received', rejected: 'Rejected', lapsed: 'Lapsed', clawed_back: 'Clawed Back' };
const NEXT: Record<ClaimStatus, ClaimStatus[]> = { eligible: ['applied', 'lapsed'], applied: ['query', 'sanctioned', 'rejected'], query: ['applied', 'sanctioned', 'rejected', 'lapsed'],
  sanctioned: ['received', 'clawed_back'], received: ['clawed_back'], rejected: [], lapsed: [], clawed_back: [] };
export const canMove = (from: ClaimStatus, to: ClaimStatus) => NEXT[from]?.includes(to) ?? false;

/** Interest subvention for a period: the loan's daily outstanding × the subvention rate (never above the loan's own rate) / 365,
 *  capped by the scheme limit. `moves` are increases of the outstanding by date (disbursements +, repayments −). */
export function subvention(opening: number, moves: { date: string; amount: number }[], from: string, to: string, rate: number, loanRate: number | null, cap: number | null) {
  const by = new Map<string, number>(); for (const m of moves) by.set(m.date, (by.get(m.date) ?? 0) + m.amount);
  let bal = opening, sum = 0, n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) { bal += by.get(d) ?? 0; if (bal > 0) sum += bal; n++; }
  const used = loanRate != null ? Math.min(rate, loanRate) : rate; const amount = r2(sum * used / 36500);
  return { days: n, average: n ? r2(sum / n) : 0, rate: used, amount: cap != null ? Math.min(amount, cap) : amount, capped: cap != null && amount > cap };
}

/** A deferred capital grant released straight-line over the asset's life: what should be in income by `on` less what is already. */
export function releaseDue(amount: number, lifeYears: number, from: string, on: string, released: number) {
  if (!(amount > 0) || !(lifeYears > 0) || on < from) return 0;
  const years = Math.min(lifeYears, daysBetween(from, on) / 365); return r2(Math.max(0, Math.min(amount, amount / lifeYears * years) - released));
}

/** PMEGP: margin money stays as a TDR for 3 years from the first disbursement of the loan, then is set off against it. */
export const pmegpLockIn = (firstDisbursement: string) => addMonths(firstDisbursement, 36);

/** Annual guarantee fee % of CGTMSE by the guaranteed amount (circular of March 2025, guarantees from 1 April 2025);
 *  above ₹1 crore give the rate the bank charges. Other schemes: the lender's rate. */
export function cgtmseFeePct(amount: number): number | null {
  if (amount <= 1000000) return 0.37; if (amount <= 5000000) return 0.55; if (amount <= 10000000) return 0.6; return null;
}
export const guaranteeFee = (base: number, pct: number, gstPct = 18) => { const fee = r2(base * pct / 100); return { fee, gst: r2(fee * gstPct / 100), total: r2(fee * (1 + gstPct / 100)) }; };

/** Mudra categories (Tarun Plus from the 2024 Budget) and other scheme limits for a loan application. */
export function mudraCategory(amount: number): string | null {
  return amount <= 50000 ? 'Shishu' : amount <= 500000 ? 'Kishore' : amount <= 1000000 ? 'Tarun' : amount <= 2000000 ? 'Tarun Plus' : null;
}
export function schemeProblem(scheme: string | null, amount: number): string | null {
  if (scheme === 'mudra' && amount > 2000000) return 'Mudra loans go up to ₹20 lakh (Tarun Plus, for those who repaid a Tarun loan)';
  if (scheme === 'standup' && (amount < 1000000 || amount > 10000000)) return 'Stand-Up India loans are ₹10 lakh to ₹1 crore';
  if (scheme === 'pmegp' && amount > 5000000) return 'PMEGP projects go up to ₹50 lakh (manufacturing) or ₹20 lakh (service)';
  if (scheme === 'pmsvanidhi' && amount > 50000) return 'PM SVANidhi loans are small working-capital loans for street vendors';
  return null;
}
export const SCHEMES: Record<string, string> = { none: 'No scheme', mudra: 'PM Mudra Yojana', standup: 'Stand-Up India', pmegp: 'PMEGP', cgtmse: 'Collateral-free under CGTMSE', pmsvanidhi: 'PM SVANidhi', state: 'State scheme' };
const BASE_DOCS = ['KYC of the firm and partners / directors', 'Udyam registration', 'GST registration and last 12 months returns', 'Bank statements, last 12 months', 'ITR and audited financials, last 2-3 years', 'Projected balance sheet and P&L', 'CMA data'];
export function docsFor(scheme: string | null, product: string): string[] {
  const d = [...BASE_DOCS];
  if (product === 'term_loan' || scheme === 'pmegp') d.push('Project report', 'Quotations for machinery');
  if (product === 'cash_credit' || product === 'overdraft') d.push('Stock and debtors statement');
  if (scheme === 'pmegp') d.push('EDP training certificate', 'Caste / special category certificate, if any');
  if (scheme === 'standup') d.push('SC / ST or woman entrepreneur proof', 'Greenfield unit declaration');
  if (scheme === 'mudra') d.push('Business address proof');
  return d;
}

/** The next date a repeating condition falls due after it was done. */
export function nextDue(dueOn: string, everyMonths: number | null, doneOn: string | null): string | null {
  if (!doneOn) return dueOn; if (!everyMonths) return null; let d = dueOn; while (d <= doneOn) d = addMonths(d, everyMonths); return d;
}
