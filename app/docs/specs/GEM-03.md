# GEM-03 Bid register: stages, dates, corrigenda, tasks, go/no-go (Tenders › Bidding: GTB1 Bids)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against TenderTiger, BidAssist, Tender247, TendersOnTime, Loopio, Odoo 19, Zoho CRM and Tally Prime (see "Numera government tenders benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Each tender moves new, evaluating, preparing, submitted, technical opened, financial opened, reverse auction, then won or lost (or no-go, cancelled); only allowed moves are offered. Pre-bid meeting, query date, due and opening times (IST); a corrigendum records what changed and moves the due date, keeping the old one. Tasks with assignee and due date. Go/no-go: weighted marks out of 5 on six standard criteria (fit, eligibility, price, buyer pays on time, location, competition), 60% and over suggests go.

## Rules
- Submitting needs: every required checklist line ready, our quoted price, and the EMD recorded (paid, exempt or declaration) when the tender asks for one.
- A tender with an EMD entry, or one already bid, cannot be deleted.
- Owner, accountant and sales roles change tenders; everyone signed in can view.

## Where it is
- Tables: gt_tender, gt_corrigendum, gt_task (migration 1250_tenders.sql).
- API: GET /api/tenders/:id, POST /api/tenders/:id/stage, POST /api/tenders/:id/corrigenda, POST /api/tenders/:id/tasks, PUT /api/tenders/tasks/:task, PUT /api/tenders/:id/go.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem03).

## Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.
