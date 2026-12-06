# ACC-15 Bill-wise details and pending bills

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Rules
- Party ledgers can be bill-wise. Each line on such a party carries references: New bill, Against bill, Advance, On account.
- A bill-wise party line with no details gets a default reference (new bill for sales and purchases, on account for receipts and payments).
- Against: the bill must be pending, on the opposite side, and the amount cannot exceed what is pending.
- Pending bills list per party (used by the voucher form and ageing).
