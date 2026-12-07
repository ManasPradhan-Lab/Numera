# CPX-01 Capex projects (screen CPX1 Capex Projects, Finance > Capex)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- A project (CPX/0001) has a name, purpose, approved budget, optional budget by head (heads must add up to the budget), start and target dates, and the board approval reference.
- Each project gets its own ledger "CWIP: <project>" in a Capital Work-in-Progress group under Fixed Assets. The balance sheet shows it as its own Schedule III line, Capital work-in-progress, under non-current assets.
- Spend = every posted entry booked to that ledger (contractor bills, machine purchases, payments, journals). Each spend line can be tagged to a head; budget, spent and left are shown by head and in total, with over-budget and past-target-date flags.
- Capitalise when ready for use: assets by class, cost, put-to-use date and location. One journal moves the cost from CWIP to the asset class ledgers, and the assets are added to the fixed asset register on that journal, so depreciation runs from the put-to-use date. Partial capitalisation is allowed; more than the CWIP balance is refused. When CWIP reaches nil the project shows Capitalised.
- Close with a note once nothing is left in CWIP (a project with no spend closes as Cancelled).

## Not covered yet
- Borrowing cost capitalisation (Ind AS 23 / AS 16) and pre-operative expense allocation by formula; purchase order commitments against the budget.
