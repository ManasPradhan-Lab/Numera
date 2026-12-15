# Loans and subsidies (LNS-01..07)

Top menu **Finance › Loans and Subsidies** (module key `loansubsidy`, needs Treasury; launcher tile *Loans and Subsidies*). Sold alone, in bundles or in the full ERP.

| Code | Screen | What |
|---|---|---|
| LSD1 | Loans and Subsidies Dashboard | Eligible not applied, waiting, to come, received this year, grants to release, conditions, lock-ins, guarantees, applications |
| LSC1 | Subsidy and Incentive Claims | Claims from eligible to received; subvention from the loan; sanction, receipt, release, PMEGP set off, clawback |
| LSK1 | Subsidy Conditions | Certificates, returns and other conditions; repeating ones move on when done |
| LSG1 | Credit Guarantees | CGTMSE and other guarantees on Treasury loans; fee years and payment with GST |
| LSA1 | Loan Applications | Scheme limits, Mudra category, document checklist, status, booking into Treasury |

## Rules
- **Accounting**: sanction → Government Subsidy Receivable Dr; Cr other income / Deferred Government Grants / the asset / the expense (interest subvention to Interest on Borrowings). Receipt → bank Dr, receivable Cr. Release → deferred Dr, Government Grants and Incentives Cr, straight-line over the asset life.
- **PMEGP**: receipt → PMEGP Margin Money TDR Dr, deferred Cr; lock-in 3 years from the first disbursement; then loan Dr, TDR Cr.
- **Interest subvention**: daily outstanding of the linked loan × min(subvention rate, loan rate) ÷ 36,500, capped.
- **CGTMSE fee**: slabs 0.37% / 0.55% / 0.60% up to ₹10 lakh / ₹50 lakh / ₹1 crore; on the outstanding at each year's start; GST 18%.
- **Applications**: Mudra ≤ ₹20 lakh (Shishu ≤ 50,000, Kishore ≤ 5 lakh, Tarun ≤ 10 lakh, Tarun Plus ≤ 20 lakh), Stand-Up India ₹10 lakh to ₹1 crore, PMEGP ≤ ₹50 lakh.
- **Calendar**: conditions, lock-in ends, subvention claims, guarantee fees. **Alerts** (`/api/lns/alerts`, area Loans and Subsidies).

## Code
- `db/migrations/1550_loans_subsidies.sql` (range 1550-1599), `server/src/lns/` (core.ts rules, common.ts the only link to the books, claims.ts, loans.ts, dashboard.ts, index.ts), `web/src/screens/loansubsidy.tsx`.
- Tests: `tests/loansubsidy.test.ts` (lns01..07). Benchmark: `scripts/lns-benchmark.py` -> "Numera loans and subsidies benchmark.xlsx".
