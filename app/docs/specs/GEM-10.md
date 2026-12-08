# GEM-10 Bid document library, dashboard, reports and alerts (Tenders › Setup: GTL1 Bid Document Library; Overview: GTD1 Tenders Dashboard, GTR1 Tender Reports)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against TenderTiger, BidAssist, Tender247, TendersOnTime, Loopio, Odoo 19, Zoho CRM and Tally Prime (see "Numera government tenders benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Library of bid papers with number, issue and expiry dates and the file (up to 5 MB). Dashboard: open bids, due in 7 days, submitted value, win rate, EMD blocked and to get back, CRAC and payments overdue, new matches, documents to renew. Reports: win rate and value by buyer, category, value band and portal; loss reasons; month by month. Alerts (in the common Alerts list): bids due within 3 days, CRAC overdue, payments overdue after CRAC, EMDs to get back, documents expiring within 15 days, new matching tenders. Switching the Tenders module off hides menus, answers 403 on its API and drops its alerts.

## Rules
- Every list exports to Excel (CSV).
- Owner, accountant and sales roles change tenders; everyone signed in can view.

## Where it is
- Tables: gt_doc (migration 1250_tenders.sql).
- API: GET /api/tenders/docs, POST /api/tenders/docs, PUT /api/tenders/docs/:id, DELETE /api/tenders/docs/:id, GET /api/tenders/docs/:id/file, GET /api/tenders/dashboard, GET /api/tenders/reports, GET /api/tenders/alerts.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem10).

## Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.
