# FLW-12 "Deliver to" our branch on purchase orders
_Written from the rules as built and tested, 15 Dec 2026 (flow research against Tally, Zoho, Busy and Odoo). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- When the company has more than one branch, quotations, orders, challans, GRNs, invoices and bills have a branch field: "Deliver To (our branch)" on the purchase side and "Our Branch" on the sales side.
- The branch's GST registration is the one that buys or sells, so a Maharashtra supplier delivering to the Karnataka branch is charged IGST. The branch address, GSTIN and state are kept on the document.
- The purchase order prints "Deliver to <company>, <branch>" with that address and GSTIN, so the supplier ships to the right place and bills the right GSTIN.
- "Receive Goods" and "Enter Supplier Bill" from the order, and Copy as New, carry the branch along. A branch of another company is refused.
- Why: Zoho and Odoo carry a delivery address on purchase orders; with several GSTINs a wrong "deliver to" means the wrong GSTIN on the supplier's invoice and ITC trouble.
