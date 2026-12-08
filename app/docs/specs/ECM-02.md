# ECM-02 Listings and SKU mapping (eCommerce › Channels › ESK1 Listings and SKU Mapping)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Unicommerce, EasyEcom, Browntape, Zoho Inventory, Vinculum and Tally (see "Numera ecommerce sync benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Channel SKU to item: single item, pack of n, or combo of several items.
- SKUs added from orders or the listing report.
- Auto-map by item code or name.
- GST filled in on waiting orders once a SKU is mapped.

## Data and API
- Tables: ecom_listing.
- API: GET /api/ecom/listings, POST /api/ecom/listings, PUT /api/ecom/listings/:id, DELETE /api/ecom/listings/:id, POST /api/ecom/listings/automap, POST /api/ecom/listings/import.
- Tests: tests/ecom.test.ts (ecom02).

## Built to be sold on its own
All eCommerce code is in server/src/ecom/ with its own ecom_* tables (migration 1000). Only server/src/ecom/books.ts touches the books (invoices, credit notes, journals, stock journals, ledgers), always through Numera's own APIs as the signed-in user, so GST, approvals, lock dates and the audit trail apply.

## Not covered yet
- Live API calls to Amazon SP-API, Flipkart, Shopify and WooCommerce start once each channel's developer app is approved (needs Manas's seller accounts); test mode and report upload work now.
- Shipping labels, manifests, warehouse picking and catalogue (listing) creation are left to the channel or a shipping partner.
