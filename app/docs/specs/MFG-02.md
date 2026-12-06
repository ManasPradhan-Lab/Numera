# MFG-02 Production entry and orders

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- PRD1 Production Orders: a plan to make a quantity of a product from a recipe, with an optional due date. Numbered PRD/YY-YY/0001.
- On saving, it shows the materials needed (with wastage), stock in hand and any shortage, and the estimated cost per unit.
- Production is entered on SJ01 Stock Journal ("Record Production" opens it filled from the order's pending quantity). A production entry issues the materials (valued at their stock rate on that date), brings in the product, and brings in by-products and scrap at their set rates. The product takes the cost of materials plus any extra cost (labour, power) less by-products and scrap. No accounting entry is posted: stock value moves between items, and the extra cost was already booked as an expense.
- A production entry against an order must produce the order's item, cannot be dated before the order, and is refused once the order is closed or cancelled. By-products and scrap cannot be valued above the cost consumed.
- The order shows made, pending, the actual cost per unit so far, materials planned, issued and still to issue, and its entries. State: Open, Part done, Completed, Closed, Cancelled.
- An order with production entries can only be closed (with a reason). One with none can be cancelled. Cancelling a production entry (on SJ01) gives back the pending quantity.

## Points for the CA panel
- Work in progress: materials issued for an order not yet finished are not shown separately; they leave stock only when the production entry is saved. Do you need a WIP figure on the balance sheet for month-end?
- Should Numera post a journal for the extra cost absorbed into stock (to a "Cost of production transferred" ledger) so the P&L shows it, rather than relying only on closing stock?

## Not yet
Issuing materials to the floor before production (WIP), job work out and in (ITC-04), machine and labour routing, production planning from sales orders.
