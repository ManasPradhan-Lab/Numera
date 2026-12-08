# ECM-05 Returns and RTO (eCommerce › Orders › ERT1 Returns and RTO)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Unicommerce, EasyEcom, Browntape, Zoho Inventory, Vinculum and Tally (see "Numera ecommerce sync benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Customer returns and RTO against an order.
- On receipt a credit note against the invoice (GST reversed, stock back), damaged, wrong or missing units written off and a claim raised to the channel.
- RTO of an order never invoiced needs no entry.
- Claim status and reference.

## Data and API
- Tables: ecom_return.
- API: GET /api/ecom/returns, POST /api/ecom/returns, POST /api/ecom/returns/:id/cancel, POST /api/ecom/returns/:id/receive, PUT /api/ecom/returns/:id/claim.
- Tests: tests/ecom.test.ts (ecom05).

## Built to be sold on its own
All eCommerce code is in server/src/ecom/ with its own ecom_* tables (migration 1000). Only server/src/ecom/books.ts touches the books (invoices, credit notes, journals, stock journals, ledgers), always through Numera's own APIs as the signed-in user, so GST, approvals, lock dates and the audit trail apply.

## Not covered yet
- Live API calls to Amazon SP-API, Flipkart, Shopify and WooCommerce start once each channel's developer app is approved (needs Manas's seller accounts); test mode and report upload work now.
- Shipping labels, manifests, warehouse picking and catalogue (listing) creation are left to the channel or a shipping partner.
