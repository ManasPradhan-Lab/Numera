# SAL-08 Credit limit check

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- Credit limit is set on the customer ledger (LD01). Exposure = balance in the books + goods on challans not yet invoiced.
- Checked when saving a delivery challan or a sales invoice. Setting "When a customer is over the credit limit": block (default; the owner can tick "Allow over limit"), warn (saved with a warning), off.
- Invoicing a challan does not count those goods twice.

## Not yet
Credit days check (overdue bills block new sales), limit by branch or salesman.
