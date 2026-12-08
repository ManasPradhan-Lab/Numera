# GEM-02 Tender finder, paste import and watch-lists (Tenders › Bidding: GTF1 Tender Finder)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against TenderTiger, BidAssist, Tender247, TendersOnTime, Loopio, Odoo 19, Zoho CRM and Tally Prime (see "Numera government tenders benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Tenders from GeM, CPPP (eprocure), state e-procurement, PSU, defence and railway portals are typed in or pasted from the portal search results or Excel (columns read by header name: Bid No, Title, Department, Value, EMD, Due Date, Opening Date, Link, Portal). A row already entered (same portal and bid number) is skipped; bad rows are listed by row number. Each tender is scored 0-100 against active watch-lists (keywords 60, state 15, portal 10, value band 15; no keyword hit = 0) and the lists it matches (50+) are shown; "Score again" re-ranks open tenders after a watch-list changes. New matches show on the dashboard and in Alerts.

## Rules
- No live feed from GeM or CPPP: those portals give no open API, and licensed data feeds cost money (not planned now).
- Owner, accountant and sales roles change tenders; everyone signed in can view.

## Where it is
- Tables: gt_tender, gt_watch (migration 1250_tenders.sql).
- API: GET /api/tenders, POST /api/tenders, PUT /api/tenders/:id, DELETE /api/tenders/:id, POST /api/tenders/import, POST /api/tenders/rescore, GET /api/tenders/watch, POST /api/tenders/watch, PUT /api/tenders/watch/:id, DELETE /api/tenders/watch/:id.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem02).

## Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.
