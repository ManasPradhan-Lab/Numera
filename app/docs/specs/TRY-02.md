# TRY-02 Drawing power and stock statement (screen DP01 Drawing Power, Finance > Treasury)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- For a cash credit, overdraft or working capital limit, on any date:
  - stock at cost (Stock Summary valuation on that date), less creditors for goods (total payables), = paid stock; less the stock margin;
  - book debts by bill date: those up to the age the bank allows (default 90 days) are eligible; less the debtors margin;
  - drawing power = the two added; allowed = the lower of drawing power and the limit;
  - outstanding in the CC account; "can still draw" or "drawn above drawing power".
- Margins and debtor age limit come from the borrowing (defaults 25% stock, 40% debtors, 90 days).
- A statement is saved for a date (draft, can be saved again) and marked submitted to the bank; a submitted one cannot change. Export to Excel.

## Points for the CA panel
- Creditors are all trade payables, not only those for stock-in-trade; banks may want only goods creditors.
- Stock is at cost; banks may ask for lower of cost or market and to leave out obsolete or slow stock (use Stock Ageing SA02).
- Debtors over the age limit are left out in full; related-party debtors are not yet left out.
