# ECM-07 Payment reconciliation (eCommerce › Payments › ERC1 Payment Reconciliation)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Unicommerce, EasyEcom, Browntape, Zoho Inventory, Vinculum and Tally (see "Numera ecommerce sync benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Each order against its payout: settled, short paid, awaiting, overdue past the channel payout days, refunded.
- Commission and fixed fee checked against the rate card.
- Payout lines whose order is not in Numera.

## Data and API
- Tables: ecom_settlement_line.
- API: GET /api/ecom/recon.
- Tests: tests/ecom.test.ts (ecom07).

## Built to be sold on its own
All eCommerce code is in server/src/ecom/ with its own ecom_* tables (migration 1000). Only server/src/ecom/books.ts touches the books (invoices, credit notes, journals, stock journals, ledgers), always through Numera's own APIs as the signed-in user, so GST, approvals, lock dates and the audit trail apply.

## Not covered yet
- Live API calls to Amazon SP-API, Flipkart, Shopify and WooCommerce start once each channel's developer app is approved (needs Manas's seller accounts); test mode and report upload work now.
- Shipping labels, manifests, warehouse picking and catalogue (listing) creation are left to the channel or a shipping partner.
