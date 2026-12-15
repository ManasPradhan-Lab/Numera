# LNS-06 Loan applications (Finance › Loans and Subsidies: LSA1 Loan Applications)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against TallyPrime, Zoho Books, Busy, Vyapar and subsidy consultants' trackers (see "Numera loans and subsidies benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Loan applications to banks and NBFCs with product and scheme (Mudra with its Shishu, Kishore, Tarun, Tarun Plus category, Stand-Up India, PMEGP, CGTMSE, PM SVANidhi, state), scheme limits checked, a document checklist, submitted, query, sanctioned with rate and tenure, rejected or withdrawn with a reason, and a sanctioned loan booked into Treasury
- Limits: Mudra up to ₹20 lakh; Stand-Up India ₹10 lakh to ₹1 crore; PMEGP up to ₹50 lakh.
- Submitting with documents still open needs a deliberate 'documents to follow'.
- Booking makes the Treasury borrowing with its own ledger and repayment schedule.

## Built to be sold on its own
All code is in server/src/lns/ with its own lns_* tables (migration 1550). It reaches the books only through server/src/lns/common.ts (ledgers, journals, receipts and payments through the voucher route, Treasury borrowings and their outstanding, booking a loan through the Treasury route).

## Not covered yet
- Scheme rules differ by state and change often: Numera records the sanction and its conditions as given, it does not decide eligibility.
- No filing on state subsidy portals or the CGTMSE portal; reference numbers are typed in.
