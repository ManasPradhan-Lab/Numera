# GEM-01 Tender profile and settings (Tenders › Setup: GTS1 Tender Profile and Settings)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against TenderTiger, BidAssist, Tender247, TendersOnTime, Loopio, Odoo 19, Zoho CRM and Tally Prime (see "Numera government tenders benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Udyam number and size (micro, small, medium), owner category (general, SC/ST, women), DPIIT startup number and validity, Make in India class (Class-I 50%+ local content, Class-II 20-50%, non-local) and local content %, GeM seller ID, years of past supply, turnover by financial year (average of the last three is used for eligibility). Days and rates: CRAC due days after delivery (10), payment due days after CRAC (10), LD % per week (0.5) and cap (10%), RBI bank rate for MSMED Act interest, default margin for price build-up.

## Rules
- Udyam numbers are checked as UDYAM-XX-00-0000000. Only micro and small units with a Udyam number count as MSE for EMD exemption and purchase preference (PPP-MSE Order 2012).
- A startup counts while its recognition date has not passed.
- Owner, accountant and sales roles change tenders; everyone signed in can view.

## Where it is
- Tables: gt_settings (migration 1250_tenders.sql).
- API: GET /api/tenders/settings, PUT /api/tenders/settings, GET /api/tenders/lists.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem02).

## Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.
