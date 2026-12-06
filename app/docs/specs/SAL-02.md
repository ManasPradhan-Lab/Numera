# SAL-02 Delivery challans

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- DC01, numbered DC/26-27/0001. Made from a sales order (lines pulled with pending quantity) or on its own.
- Stock goes out on the challan date from the chosen godown. Nothing is posted to the books until the challan is invoiced; the challan is printed as "not a tax invoice".
- Invoicing the challan (SI01 pulls its pending lines) posts sales and GST but does not move stock a second time.
- A challan cannot deliver more than is pending on the order line; a challan or order of another customer cannot be pulled.
- Cancelling a challan (only if not yet invoiced) gives the stock back.
- Goods on challans not yet invoiced count towards the customer's credit limit.

## Points for the CA panel
- Between challan and invoice, stock is reduced but no sale is booked (same as Tally). A "challans pending invoicing" list is on each challan screen; month-end cut-off should invoice or accrue these.

## Not yet
Job-work and returnable challans (GST rule 55 types), e-way bill from challan.
