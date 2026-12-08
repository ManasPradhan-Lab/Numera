# GEM-07 GeM orders, LOAs and work orders (Tenders › Orders and Payments: GTO1 GeM Orders and Contracts)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against TenderTiger, BidAssist, Tender247, TendersOnTime, Loopio, Odoo 19, Zoho CRM and Tally Prime (see "Numera government tenders benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Orders won (GeM contract, letter of award, work order, purchase order, rate contract) with buyer, customer ledger, items, consignees with their own delivery dates, performance security % and LD terms. Recording an order from a tender marks the tender won. "Make Sales Order" creates the sales order in Sales from the order lines (every line linked to a stock item). Consignee invoices are picked from the buyer's sales invoices or typed in; late delivery and LD are worked out per invoice.

## Rules
- Contract numbers are unique per company. An order with unpaid invoices cannot be closed.
- Owner, accountant and sales roles change tenders; everyone signed in can view.

## Where it is
- Tables: gt_order, gt_order_line, gt_consignee (migration 1250_tenders.sql).
- API: GET /api/tenders/orders, GET /api/tenders/orders/:id, POST /api/tenders/orders, POST /api/tenders/orders/:id/consignees, POST /api/tenders/orders/:id/status, POST /api/tenders/orders/:id/sales-order, GET /api/tenders/orders/:id/invoices.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem07).

## Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.
