# FLW-04 Bill to / Ship to: delivery addresses (LD01 / CU01, SI01, QT01, SO01, DC01)
_Written from the rules as built and tested, 15 Dec 2026 (flow research against Tally, Zoho, Busy and Odoo). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- A customer or supplier keeps any number of delivery addresses: short name, consignee name, address lines, city, PIN, state, consignee GSTIN (optional), phone at site; one can be the default. Checks: PIN of 6 digits not starting with 0, consignee GSTIN valid and of the same state as the address, names unique per party. Removing an address only puts it away; documents keep their own copy.
- Quotations, sales orders, delivery challans and sales invoices have a "Ship To" choice (default address preselected; "Same as billing address" for none). The chosen address is copied onto the document and printed as a "Ship to" box beside "Bill to" (Rule 46 address of delivery), and carried to the next document made from it.
- e-Invoice: ShipDtls (consignee name, address, PIN, state, GSTIN when given); BuyerDtls stays the billing party.
- e-Way bill: transaction type 2 "Bill To - Ship To"; "To" address, place, PIN and actual state are the delivery address; state of supply stays the place of supply.
- An address of another party is refused.
- Why: every competitor has Bill to / Ship to; GSTN has announced validation of the ship-to GSTIN on e-invoices and e-way bills (on hold as of Dec 2026).
- API: GET/POST /api/ledgers/:id/addresses, PUT/DELETE /api/party-addresses/:id; ship_to_id on POST /api/invoices and /api/orders.

## Points for the CA panel
- Place of supply is not changed automatically when the delivery address is in another state (bill-to-ship-to under section 10(1)(b)): the user chooses it. Should Numera suggest it?
