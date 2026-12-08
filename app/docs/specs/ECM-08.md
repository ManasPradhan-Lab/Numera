# ECM-08 TCS (s.52) and TDS (s.393(1)) reconciliation (eCommerce › Tax › ETC1 TCS and TDS Reconciliation)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Unicommerce, EasyEcom, Browntape, Zoho Inventory, Vinculum and Tally (see "Numera ecommerce sync benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- By operator and month: net taxable sales less returns, GST TCS due at 0.5% (1% before 10-07-2024), TDS at 0.1% on value without GST, what each operator kept in payouts, what the GST portal (TCS credit received / GSTR-8) and Form 26AS show.
- Accept and claim TCS to the electronic cash ledger.
- GSTR-1 Table 14 by operator GSTIN.

## Data and API
- Tables: ecom_tax_credit.
- API: GET /api/ecom/tax, POST /api/ecom/tax/credits, POST /api/ecom/tax/credits/import, PUT /api/ecom/tax/credits/:id, POST /api/ecom/tax/credits/:id/claim.
- Tests: tests/ecom.test.ts (ecom08).

## Built to be sold on its own
All eCommerce code is in server/src/ecom/ with its own ecom_* tables (migration 1000). Only server/src/ecom/books.ts touches the books (invoices, credit notes, journals, stock journals, ledgers), always through Numera's own APIs as the signed-in user, so GST, approvals, lock dates and the audit trail apply.

## Not covered yet
- Live API calls to Amazon SP-API, Flipkart, Shopify and WooCommerce start once each channel's developer app is approved (needs Manas's seller accounts); test mode and report upload work now.
- Shipping labels, manifests, warehouse picking and catalogue (listing) creation are left to the channel or a shipping partner.
