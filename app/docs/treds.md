# TReDS invoice discounting (TRD-01..07)

Top menu **Finance › TReDS** (module key `treds`; launcher tile *TReDS*). Sold alone, in bundles or in the full ERP.

| Code | Screen | What |
|---|---|---|
| TRD1 | TReDS Dashboard | Awaiting acceptance, open for bids, discounted this year, cost, effective rate, saving against cash credit, dues to platforms, supplier units waiting, invoices worth discounting |
| TRP1 | TReDS Platforms and Parties | Registrations on RXIL, M1xchange, Invoicemart, C2treds, DTX; customers and suppliers on each with limits; ledgers |
| TRS1 | Invoices on TReDS | Factoring units from open invoices, status, bids ranked by cost, financing journal, settled |
| TRB1 | Supplier Units to Pay | Supplier units, MSME 45 days, accepted, financed (to TReDS dues), paid on the due date |

## Rules
- **Unit**: open bill-wise invoices of one party on one platform, not in another live unit; due date not past the party's longest days; live units within the party's limit.
- **Moves**: draft → uploaded (platform id) → accepted → financed → settled; uploaded → rejected; accepted → expired; draft / uploaded / accepted → cancelled.
- **Bid cost**: amount × rate × days ÷ 365 + fee; best = lowest cost of open, valid bids. Net = amount − cost − platform charges − GST.
- **Selling (without recourse)**: bank Dr net, Discount on TReDS Dr, TReDS Platform Charges Dr, GST on TReDS Charges Dr, customer Cr against the invoices.
- **Buying**: financed → supplier Dr against bills, TReDS Dues Payable Cr; due date → payment TReDS Dues Payable Dr from the designated bank.
- **MSME**: micro and small suppliers' units must be accepted within 45 days of the invoice (MSMED Act s.15, 43B(h)).
- **Buyer mandate**: last year's sales above ₹250 crore (setting) with no active buyer registration raises an alert.
- **Calendar**: TReDS dues, MSME acceptance by day 45, registration renewals. **Alerts** (`/api/trd/alerts`, area TReDS).

## Code
- `db/migrations/1500_treds.sql` (range 1500-1549), `server/src/trd/` (core.ts rules, common.ts the only link to the books, units.ts, dashboard.ts, index.ts), `web/src/screens/treds.tsx`.
- Tests: `tests/treds.test.ts` (trd01..07). Benchmark: `scripts/trd-benchmark.py` -> "Numera TReDS benchmark.xlsx".
