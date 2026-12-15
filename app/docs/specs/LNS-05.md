# LNS-05 Credit guarantees and fees (Finance › Loans and Subsidies: LSG1 Credit Guarantees)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against TallyPrime, Zoho Books, Busy, Vyapar and subsidy consultants' trackers (see "Numera loans and subsidies benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Credit guarantees on Treasury loans (CGTMSE, CGFMU, CGSSI, CGSSD, ECLGS, other NCGTC) with cover and amount; the CGTMSE annual fee rate filled from its slabs up to ₹1 crore; fee years due from the start date; fee on the outstanding at the year's start (the guaranteed amount in year one) with GST, paid from the loan or a bank account
- CGTMSE slabs used (guarantees from 1 April 2025): up to ₹10 lakh 0.37%, to ₹50 lakh 0.55%, to ₹1 crore 0.60%; above that the bank's rate is typed.
- Every unpaid year is listed; fees post to Credit Guarantee Fee and GST on Guarantee Fee (ITC to check).
- An unpaid fee ends the guarantee, so a fee due in 15 days raises an alert.

## Built to be sold on its own
All code is in server/src/lns/ with its own lns_* tables (migration 1550). It reaches the books only through server/src/lns/common.ts (ledgers, journals, receipts and payments through the voucher route, Treasury borrowings and their outstanding, booking a loan through the Treasury route).

## Not covered yet
- Scheme rules differ by state and change often: Numera records the sanction and its conditions as given, it does not decide eligibility.
- No filing on state subsidy portals or the CGTMSE portal; reference numbers are typed in.
