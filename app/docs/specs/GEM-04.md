# GEM-04 Bid preparation: checklist, eligibility, price build-up (Tenders › Bidding: GTB1 Bids (Checklist, Price tabs))
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against TenderTiger, BidAssist, Tender247, TendersOnTime, Loopio, Odoo 19, Zoho CRM and Tally Prime (see "Numera government tenders benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Standard checklist filled from the library: the latest document of each kind valid on the due date is attached and ticked (GST, PAN, Udyam, CA turnover certificate, ITRs, experience, OEM authorisation, Make in India certificate, ISO) plus technical and price bid lines. Eligibility: average turnover and years of experience against what the tender asks (relaxed for startups when the tender says so), Make in India class, every required document valid on the due date. Price build-up: lines of qty x unit cost, freight, other costs, margin %, GST; break-even, quoted price and the margin it leaves.

## Rules
- An expired document is never attached automatically.
- GST rate must be a GST slab.
- Owner, accountant and sales roles change tenders; everyone signed in can view.

## Where it is
- Tables: gt_check, gt_doc (migration 1250_tenders.sql).
- API: PUT /api/tenders/:id/checklist, POST /api/tenders/:id/checklist/standard, PUT /api/tenders/:id/price.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem03).

## Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.
