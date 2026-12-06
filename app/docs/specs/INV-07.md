# INV-07 Reorder levels and replenishment

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- Each stock item can have a reorder level, a reorder quantity and a usual supplier (IT01).
- RO01 lists items at or below the reorder level, company-wide, with stock in hand and what is still pending on open purchase orders (ordered less received or billed).
- Suggested order quantity: the shortfall below the reorder level after what is on order, but at least the reorder quantity; nothing if open orders already cover it. The quantity can be changed.
- Grouped by usual supplier; "Make Purchase Order" opens PO01 with the supplier and lines filled in, at the item's purchase rate.

## Not yet
Reorder by godown, minimum and maximum levels, lead time and sales-velocity based suggestions (AI feature).
