# SAL-01 Quotations and sales orders

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Quotation (QT01)
- Numbered QT/26-27/0001 per financial year. Has a "valid until" date (not before the quotation date).
- Rates, discount and GST worked out exactly as on the invoice (place of supply decides CGST+SGST or IGST). Nothing is posted to the books and no stock moves.

## Sales order (SO01)
- Numbered SO/26-27/0001. Can be made from a quotation: the quotation's rate, discount and unit are carried over, and the quotation shows Completed once fully ordered.
- Pending quantity is kept line by line: ordered less delivered on challans less invoiced directly from the order.
- States: Open, Part done, Completed, Short closed (owner or user closes the rest with a reason), Cancelled (only if nothing has been made from it).
- Customer's credit limit is shown; it is checked on challans and invoices, not on the order.

## Not yet
Quotation revisions, advance against order, order-wise profitability.
