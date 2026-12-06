# PUR-02 Goods receipt note (GRN)

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- GR02, numbered GRN/26-27/0001, with the supplier's challan number. Made from an approved purchase order (cannot receive more than pending) or on its own.
- Stock comes in on the GRN date at the order rate. When the supplier's bill is entered against the GRN (PI01 pulls its lines), stock is revalued to the bill rate and does not come in twice. If that bill is cancelled, the GRN goes back to the order rate.
- Cancelling a GRN (only if not yet billed) takes the stock out again.

## Points for the CA panel
- Goods received but not billed are in stock with no liability booked (same as Tally). A "GRNs pending bill" list shows them; at year end, book a provision for these or enter the bills.

## Not yet
Quality check and rejection on GRN, landed cost (PUR-04).
