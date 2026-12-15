# FLW-01 Next document in one click (OV01 Order / Challan View)
_Written from the rules as built and tested, 15 Dec 2026 (flow research against Tally, Zoho, Busy and Odoo). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- On an open quotation, sales order, delivery challan, purchase order or goods receipt, buttons open the next document: Quotation → Make Sales Order; Sales Order → Make Delivery Challan or Make Invoice; Delivery Challan → Make Invoice; Purchase Order → Receive Goods (GRN) or Enter Supplier Bill; Goods Receipt → Enter Supplier Bill.
- The next screen opens with the party and the ship-to address filled in and every pending line of that document pulled in (quantity still pending, rate and discount as ordered, linked to the source line), exactly as if "Add all of …" had been pressed. The user checks and saves.
- Not offered on a document awaiting approval, cancelled, short-closed or fully done.
- Why: Tally, Zoho and Odoo all convert a document into the next in one step; before this the user had to open the next screen, retype the party and press Add.

## Points for the CA panel
- Nothing is posted until the next document is saved, so the usual checks (credit limit, stock, approval) still apply.
