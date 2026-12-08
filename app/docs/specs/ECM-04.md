# ECM-04 Stock to channels (eCommerce › Channels › EST1 Stock to Channels)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Unicommerce, EasyEcom, Browntape, Zoho Inventory, Vinculum and Tally (see "Numera ecommerce sync benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Available to sell per SKU = stock on hand less units on orders not yet invoiced, less the channel buffer (% and units), in whole packs.
- Combos limited by their scarcest item.
- Push in test mode or a stock file in upload mode.
- Shows where the channel differs.

## Data and API
- Tables: ecom_listing.
- API: GET /api/ecom/stock, POST /api/ecom/stock/push.
- Tests: tests/ecom.test.ts (ecom04).

## Built to be sold on its own
All eCommerce code is in server/src/ecom/ with its own ecom_* tables (migration 1000). Only server/src/ecom/books.ts touches the books (invoices, credit notes, journals, stock journals, ledgers), always through Numera's own APIs as the signed-in user, so GST, approvals, lock dates and the audit trail apply.

## Not covered yet
- Live API calls to Amazon SP-API, Flipkart, Shopify and WooCommerce start once each channel's developer app is approved (needs Manas's seller accounts); test mode and report upload work now.
- Shipping labels, manifests, warehouse picking and catalogue (listing) creation are left to the channel or a shipping partner.
