# LNS-01 Subsidy and incentive claims (Finance › Loans and Subsidies: LSC1 Subsidy and Incentive Claims)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against TallyPrime, Zoho Books, Busy, Vyapar and subsidy consultants' trackers (see "Numera loans and subsidies benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Register of government subsidies and incentives (capital investment subsidy, interest subvention, SGST reimbursement, power tariff and electricity duty, stamp duty refund, PMEGP margin money, PLI, export interest equalisation, training) by scheme and authority, from eligible to applied, query, sanctioned, received, rejected, lapsed or clawed back, with the scheme limit and days waiting
- Moves: eligible to applied (amount claimed needed) or lapsed; applied to query, sanctioned or rejected; query back to applied, or sanctioned, rejected, lapsed; sanctioned to received or clawed back.
- The sanctioned amount cannot be above the scheme limit; rejecting or lapsing needs a reason.
- Once anything is posted only the paperwork (authority, reference, lock-in, life, note) can change.

## Built to be sold on its own
All code is in server/src/lns/ with its own lns_* tables (migration 1550). It reaches the books only through server/src/lns/common.ts (ledgers, journals, receipts and payments through the voucher route, Treasury borrowings and their outstanding, booking a loan through the Treasury route).

## Not covered yet
- Scheme rules differ by state and change often: Numera records the sanction and its conditions as given, it does not decide eligibility.
- No filing on state subsidy portals or the CGTMSE portal; reference numbers are typed in.
