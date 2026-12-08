# ECM-01 Channels and connectors (eCommerce › Channels › ECH1 Channels and Sync)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Unicommerce, EasyEcom, Browntape, Zoho Inventory, Vinculum and Tally (see "Numera ecommerce sync benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Amazon, Flipkart, Meesho, Shopify, WooCommerce or any other channel, each in test mode (built-in sample adapter), report upload or live API (keys kept on the server, never sent back).
- Operator GSTIN and TAN.
- Receivable ledger made per channel.
- Bank, godown, stock buffer, rate card, payout days.
- Connection check.

## Data and API
- Tables: ecom_channel, ecom_sync_log.
- API: GET /api/ecom/lists, GET /api/ecom/channels, POST /api/ecom/channels, PUT /api/ecom/channels/:id, POST /api/ecom/channels/:id/check.
- Tests: tests/ecom.test.ts (ecom02).

## Built to be sold on its own
All eCommerce code is in server/src/ecom/ with its own ecom_* tables (migration 1000). Only server/src/ecom/books.ts touches the books (invoices, credit notes, journals, stock journals, ledgers), always through Numera's own APIs as the signed-in user, so GST, approvals, lock dates and the audit trail apply.

## Not covered yet
- Live API calls to Amazon SP-API, Flipkart, Shopify and WooCommerce start once each channel's developer app is approved (needs Manas's seller accounts); test mode and report upload work now.
- Shipping labels, manifests, warehouse picking and catalogue (listing) creation are left to the channel or a shipping partner.
