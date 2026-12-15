# LNS-07 Conditions, calendar, alerts, dashboard (Finance › Loans and Subsidies: LSD1 Dashboard, LSK1 Subsidy Conditions)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against TallyPrime, Zoho Books, Busy, Vyapar and subsidy consultants' trackers (see "Numera loans and subsidies benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Conditions on sanctions (one-off or repeating every quarter, half year or year) moved to their next date when done; conditions, lock-in ends, subvention claims and guarantee fees in the Compliance Calendar; alerts for overdue conditions, fees due, PMEGP ready to set off, queries, claims waiting over 90 days, grants to release and eligible claims not applied; dashboard of claims, money to come, received this year, lock-ins, guarantees and applications
- A missed utilisation or CA certificate can hold back or claw back a subsidy, so overdue conditions are warnings.
- The module needs Treasury, where the loans live.

## Built to be sold on its own
All code is in server/src/lns/ with its own lns_* tables (migration 1550). It reaches the books only through server/src/lns/common.ts (ledgers, journals, receipts and payments through the voucher route, Treasury borrowings and their outstanding, booking a loan through the Treasury route).

## Not covered yet
- Scheme rules differ by state and change often: Numera records the sanction and its conditions as given, it does not decide eligibility.
- No filing on state subsidy portals or the CGTMSE portal; reference numbers are typed in.
