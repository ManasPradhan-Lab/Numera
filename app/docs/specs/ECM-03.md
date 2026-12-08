# ECM-03 Channel orders to GST invoices (eCommerce › Orders › EOR1 Channel Orders)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Unicommerce, EasyEcom, Browntape, Zoho Inventory, Vinculum and Tally (see "Numera ecommerce sync benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Orders pulled in test mode or read from Amazon, Flipkart, Meesho, Shopify and WooCommerce order reports.
- Statuses move forward only.
- GST split from prices that include it.
- One B2C sales invoice per shipped order to the channel receivable, place of supply from the ship-to state.
- Combos split by sale rate.
- Bulk posting.
- Cancelled and RTO orders are not sales.

## Data and API
- Tables: ecom_order, ecom_order_line.
- API: GET /api/ecom/orders, GET /api/ecom/orders/:id, POST /api/ecom/orders/import, PUT /api/ecom/orders/:id/status, POST /api/ecom/orders/:id/post, POST /api/ecom/orders/post.
- Tests: tests/ecom.test.ts (ecom03).

## Built to be sold on its own
All eCommerce code is in server/src/ecom/ with its own ecom_* tables (migration 1000). Only server/src/ecom/books.ts touches the books (invoices, credit notes, journals, stock journals, ledgers), always through Numera's own APIs as the signed-in user, so GST, approvals, lock dates and the audit trail apply.

## Not covered yet
- Live API calls to Amazon SP-API, Flipkart, Shopify and WooCommerce start once each channel's developer app is approved (needs Manas's seller accounts); test mode and report upload work now.
- Shipping labels, manifests, warehouse picking and catalogue (listing) creation are left to the channel or a shipping partner.
