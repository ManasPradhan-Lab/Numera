# ECM-10 Auto-sync, sync log and alerts (eCommerce › Channels › ECH1 Channels and Sync (sync log), Alerts)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Unicommerce, EasyEcom, Browntape, Zoho Inventory, Vinculum and Tally (see "Numera ecommerce sync benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Hourly auto-sync of test-mode channels (skipped where eCommerce is switched off), optional invoicing on each sync, sync log with errors, alerts for unmapped SKUs, orders not invoiced, payouts not in books, late returns and sync errors.
- Module switch.

## Data and API
- Tables: ecom_sync_log.
- API: GET /api/ecom/log, GET /api/ecom/alerts.
- Tests: tests/ecom.test.ts (ecom09).

## Built to be sold on its own
All eCommerce code is in server/src/ecom/ with its own ecom_* tables (migration 1000). Only server/src/ecom/books.ts touches the books (invoices, credit notes, journals, stock journals, ledgers), always through Numera's own APIs as the signed-in user, so GST, approvals, lock dates and the audit trail apply.

## Not covered yet
- Live API calls to Amazon SP-API, Flipkart, Shopify and WooCommerce start once each channel's developer app is approved (needs Manas's seller accounts); test mode and report upload work now.
- Shipping labels, manifests, warehouse picking and catalogue (listing) creation are left to the channel or a shipping partner.
