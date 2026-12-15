# FLW-02 Copy as New (IP01 Invoice Print, OV01 Order / Challan View)
_Written from the rules as built and tested, 15 Dec 2026 (flow research against Tally, Zoho, Busy and Odoo). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- "Copy as New" on a sales invoice, purchase bill, quotation, order, challan or goods receipt opens a new document of the same kind with the same party, ship-to address, items, quantities, rates and discounts. Date, number and references are new; nothing links back to the copied document.
- Foreign-currency invoices copy the rate in the invoice currency.
- Why: repeat orders and monthly bills to the same customer (Zoho "Clone", Tally "Duplicate voucher").

## Points for the CA panel
- A copy is a fresh document: GST, stock and credit checks run again when it is saved.
