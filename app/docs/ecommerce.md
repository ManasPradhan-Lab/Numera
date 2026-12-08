# eCommerce sync (ECM-01..10)

Menu **eCommerce** (module key `ecommerce`, app link `/app/ecommerce/`, demo sign-in `ecommerce@numera.ai`).
Sold alone, in bundles or inside the full ERP. Benchmark: "Numera ecommerce sync benchmark.xlsx" (project files `numera/ecommerce/`).

| Code | Screen | What |
|---|---|---|
| EDB1 | eCommerce Dashboard | Orders, GMV, fees, payouts, returns by channel; profit by SKU; work waiting |
| ECH1 | Channels and Sync | Channels, connection mode, ledgers, buffer, rate card, operator GSTIN/TAN; Sync, Check; sync log |
| ESK1 | Listings and SKU Mapping | Channel SKU -> item / pack / combo; auto-map; paste listing report |
| EST1 | Stock to Channels | Available to sell = on hand - open orders - buffer, in packs; send or download |
| EOR1 | Channel Orders | Orders, upload order report, invoice one or all, cancel, record a return |
| ERT1 | Returns and RTO | Receive with condition -> credit note, write-off of damaged, claim |
| ESE1 | Settlements | Upload payout report, journal preview, post to books |
| ERC1 | Payment Reconciliation | Settled / short / awaiting / overdue, fee above rate card, lines without an order |
| ETC1 | TCS and TDS Reconciliation | TCS s.52 and TDS s.393(1) due vs kept vs portal/26AS; claim TCS; GSTR-1 Table 14 |

## Connection modes
- **Test mode**: `engine.syncTest` makes repeatable orders per channel and day from the mapped SKUs, moves statuses on, makes a return
  now and then, a payout for orders a week old, and pushes stock. Nothing leaves Numera.
- **Report upload**: order, payout and portal/26AS CSVs (`core.ts` `ordersFromCsv`, `settlementsFromCsv`, `creditsFromCsv`; column names
  of Amazon, Flipkart, Meesho, Shopify, WooCommerce or the plain template).
- **Live API**: keys are stored (never sent back to the browser). Calls are switched off until each channel's developer app is approved
  and Manas gives the seller accounts; `/sync` answers with that message.

## Books (only `server/src/ecom/books.ts`)
- Order -> sales invoice (`/api/invoices`) to the channel's receivable (Sundry Debtors, made per channel, treatment consumer), place
  of supply = ship-to state, rate worked back from the GST-inclusive price.
- Return received -> credit note (`/api/returns`); damaged/wrong/missing -> consumption stock journal; claim amount = taxable value.
- Payout -> one journal: Dr bank (payout), Dr Marketplace Commission and Fees / Shipping and Fulfilment Fees (net of GST), Dr Input
  CGST+SGST (operator in our state) or IGST, Dr GST TCS Receivable, Dr TDS Receivable; Cr channel receivable (sales less refunds),
  Cr Marketplace Reimbursements; any gap to Marketplace Settlement Differences.
- TCS accepted on the portal -> journal Dr Electronic Cash Ledger, Cr GST TCS Receivable.

## Tax rules (`core.ts`)
- TCS (CGST s.52) 0.5% of net taxable value from 10-07-2024 (1% before); per operator GSTIN and month; a month with more returns than
  sales has none.
- TDS (Income-tax Act 2025 s.393(1), earlier 194-O) 0.1% from 01-10-2024 (1% before, 5% without PAN) on value without GST.

## Module switch
`shared/modules.ts` entry `ecommerce` (groups eCommerce/*, api `/api/ecom`). The hourly auto-sync skips companies where it is off;
alerts read `/api/ecom/alerts` through `app.inject` and skip a 403.

Migration: `db/migrations/1000_ecommerce.sql` (range 1000-1049). Tests: `tests/ecom.test.ts` (ecom01..09).
