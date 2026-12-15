# LNS-04 PMEGP margin money (Finance › Loans and Subsidies: LSC1 Subsidy and Incentive Claims)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against TallyPrime, Zoho Books, Busy, Vyapar and subsidy consultants' trackers (see "Numera loans and subsidies benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- PMEGP margin money received into a 3-year TDR held by the bank (PMEGP Margin Money TDR against deferred grants), lock-in counted from the loan's first disbursement, set off against the loan after the lock-in, refused before it; clawback if the unit closes
- The bank keeps margin money as a TDR for 3 years with no interest either way on that part of the loan.
- After the lock-in: loan Dr, PMEGP Margin Money TDR Cr; the deferred grant is released over the asset life like other capital grants.

## Built to be sold on its own
All code is in server/src/lns/ with its own lns_* tables (migration 1550). It reaches the books only through server/src/lns/common.ts (ledgers, journals, receipts and payments through the voucher route, Treasury borrowings and their outstanding, booking a loan through the Treasury route).

## Not covered yet
- Scheme rules differ by state and change often: Numera records the sanction and its conditions as given, it does not decide eligibility.
- No filing on state subsidy portals or the CGTMSE portal; reference numbers are typed in.
