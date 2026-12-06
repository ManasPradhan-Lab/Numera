# PUR-01 Purchase orders with approval

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- PO01, numbered PO/26-27/0001. Rates and GST worked out as on the bill.
- Setting "Purchase orders needing approval above" (Purchase section, 0 = off). An order above it waits as "Awaiting approval"; only the owner can approve, and goods cannot be received against it until then. Approver and time are kept in the audit trail.
- Pending quantity per line: ordered less received on GRNs less billed directly from the order. Short close with a reason; cancel only if nothing was made from it.

## Not yet
Purchase requisitions, multi-level approval by amount, comparing supplier quotes.
