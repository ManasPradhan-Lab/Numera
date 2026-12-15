# LNS-03 Interest subvention from the loan (Finance › Loans and Subsidies: LSC1 Subsidy and Incentive Claims)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against TallyPrime, Zoho Books, Busy, Vyapar and subsidy consultants' trackers (see "Numera loans and subsidies benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Interest subvention worked out from the linked Treasury loan's daily outstanding for the claim period at the subvention rate (never above the loan's own rate), capped at the scheme limit, with the loan interest for comparison
- Subvention = sum of each day's outstanding × rate ÷ 36,500; rate = the lower of the subvention rate and the loan rate.
- A claim period of up to 5 years at a time; a claim to make shows in the calendar 30 days after the period ends.

## Built to be sold on its own
All code is in server/src/lns/ with its own lns_* tables (migration 1550). It reaches the books only through server/src/lns/common.ts (ledgers, journals, receipts and payments through the voucher route, Treasury borrowings and their outstanding, booking a loan through the Treasury route).

## Not covered yet
- Scheme rules differ by state and change often: Numera records the sanction and its conditions as given, it does not decide eligibility.
- No filing on state subsidy portals or the CGTMSE portal; reference numbers are typed in.
