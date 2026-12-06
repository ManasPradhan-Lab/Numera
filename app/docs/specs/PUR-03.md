# PUR-03 Purchase invoices and bills

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Rules
- Supplier bill number is required; the same bill number of the same supplier cannot be entered twice in a financial year.
- Input CGST + SGST when the supplier is in our state, IGST otherwise.
- Posting: Purchase Dr taxable, Input CGST/SGST/IGST Dr, supplier Cr total (a new bill under the supplier's bill number), Round Off. Stock comes in at the taxable value (cost).

## Screen
PI01 Purchase Bill.

## Not yet
TDS on the bill, reverse charge, ITC eligibility flags, landed cost (PUR-04).
