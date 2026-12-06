# PLT-20 Split company data by year (screen SPL1, Accounting > Period)
_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Split at the last day of a financial year that is closed (Year-End Close, PC01). Books must start on or before it, with no drafts up to it. Owner only.
- Makes a new company named "<company> (from FY yyyy-yy)" (the name can be changed). It starts the day after the split date and holds:
  - every master and setting;
  - every entry dated after the split date;
  - as openings: each balance-sheet ledger at its closing balance; income and expense ledgers at nil, with the profit of the earlier years in Profit & Loss A/c;
  - pending bills of bill-wise parties, bill by bill with their due dates, in one opening bills journal on the start date. The total sits in "Opening Bills Carried" (Suspense), which opens at the same total and so ends at nil;
  - stock by item, godown and batch at its value on the split date, with serial numbers in stock.
- The old company is not changed and stays as the archive of the earlier years.
- Tested: after the split, balance-sheet ledgers, balance sheet, profit for the year, receivables and payables bill by bill, and stock quantity and value all agree with the old company on a later date. A later receipt against a carried bill settles it.
- API: GET /api/company/split?at, POST /api/company/split.

## Points for the CA panel
- Carried bills show the start date as their bill date (the due date is kept), so ageing by bill date restarts; ageing by due date is unchanged.
- Foreign currency ledgers open in rupees only.
- Should the old company be locked as read-only after a split? It is already locked up to the closed year; entries after the split date stay in it too.

## Not yet
- Foreign currency amounts on carried balances and bills; carrying the original bill date; removing the later years from the old company.
