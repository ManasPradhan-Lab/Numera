# GEM-08 Performance security (PBG, ePBG) (Tenders › Bank Security: GTP1 Performance Security)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against TenderTiger, BidAssist, Tender247, TendersOnTime, Loopio, Odoo 19, Zoho CRM and Tally Prime (see "Numera government tenders benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Performance bank guarantee, GeM ePBG or cash security deposit for each order (amount defaults to the order's % of value), validity and claim period; made in Treasury as a bank guarantee when Treasury is on; released after the warranty or invoked by the buyer (Treasury books the invocation).

## Rules
- One live performance security per order. A guarantee needs its number and expiry.
- Owner, accountant and sales roles change tenders; everyone signed in can view.

## Where it is
- Tables: gt_security (migration 1250_tenders.sql).
- API: GET /api/tenders/security, POST /api/tenders/security, POST /api/tenders/security/:id/close.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem07).

## Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.
