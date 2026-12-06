# MFG-06 Material planning (MRP)

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- New report **Material Planning (MRP1)** under Inventory, Manufacturing, as on today.
- **Make**: for each product on open sales orders, quantity still to deliver − stock − quantity still to make on open production orders = **to make**. This uses the product's default (or first active) bill of materials. Products with no bill of materials are shown as **to buy**.
- **Buy**: materials needed for open production orders (their pending quantity) and for the quantities to make, exploded through the bill of materials with wastage. Then needed − stock − pending on open purchase orders = **to buy**, with its value at stock rates.
- Buttons take the user to Production Orders and Purchase Order to act on the plan.

## Not yet
- Multi-level BOMs: sub-assemblies are planned one level at a time.
- Lead times and dates (when to order).
- Reorder levels and safety stock (they are on Reorder report INV).
- Making production or purchase orders in one click.
