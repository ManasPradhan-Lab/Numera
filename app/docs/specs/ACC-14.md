# ACC-14 Schedule III financial statements

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Balance sheet (BS02) and P&L (PL01)
- Heads come from each group's Schedule III code (see ACC-01).
- Comparatives: the balance sheet shows the previous year-end beside the date chosen; the P&L shows the same period one year earlier. Shown only when the books cover that period. Ledgers with a balance only last year still appear, with nil this year.
- Closing stock is entered by date (setting acc.closing_stock) until inventory valuation is built in Stage 2.
- P&L profit equals the profit in the balance sheet; the balance sheet must balance (both tested, also after year-end close).

## Not yet
Notes to accounts; Ind AS format; GST output and input shown net or gross by choice.
