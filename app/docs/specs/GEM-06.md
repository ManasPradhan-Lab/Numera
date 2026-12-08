# GEM-06 Results, reverse auction and competitors (Tenders › Bidding: GTK1 Results and Competitors; GTB1 Results tab)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against TenderTiger, BidAssist, Tender247, TendersOnTime, Loopio, Odoo 19, Zoho CRM and Tally Prime (see "Numera government tenders benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Bid opening results: every bidder with price, technically qualified or not, MSE; ranks worked out (qualified only, equal prices share a rank), our rank and L1 saved. MSE purchase preference (within L1 + 15% when L1 is not an MSE: may match L1 and get up to 25%) and Make in India preference (Class-I within L1 + 20%) shown. Reverse auction rounds: our price only comes down. Won or lost with a reason (price, technical, eligibility, late, cancelled by buyer). Competitor register built from results: bids met, times L1, average price against ours.

## Rules
- Results are entered only after submission.
- Owner, accountant and sales roles change tenders; everyone signed in can view.

## Where it is
- Tables: gt_bidder, gt_competitor, gt_ra_round (migration 1250_tenders.sql).
- API: PUT /api/tenders/:id/results, POST /api/tenders/:id/ra, POST /api/tenders/:id/outcome, GET /api/tenders/competitors, POST /api/tenders/competitors, PUT /api/tenders/competitors/:id.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem05).

## Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.
