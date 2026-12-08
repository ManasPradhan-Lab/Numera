# GEM-05 EMD and bid security (Tenders › Bank Security: GTE1 EMD and Bid Security)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against TenderTiger, BidAssist, Tender247, TendersOnTime, Loopio, Odoo 19, Zoho CRM and Tally Prime (see "Numera government tenders benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
EMD given online/NEFT, by DD, FDR or bank guarantee, exempt (Udyam micro/small or DPIIT startup, where the tender allows: GFR 2017 rule 170) or a bid security declaration. Money paid is booked by payment voucher (EMD and Security Deposits Dr, bank Cr). Close as refunded (receipt voucher back to the bank), forfeited (journal to EMD and Security Forfeited) or adjusted into the performance security of the order won. A bank guarantee is made in Treasury (LCs and Guarantees, LG01) with margin and commission when Treasury is on, and closed there. Register shows money blocked, EMDs to get back (bid lost, cancelled or no-go) and guarantees expiring in 30 days.

## Rules
- One live EMD per tender. Exemption is refused when the profile is not MSE/startup or the tender gives none.
- Vouchers are posted with the user's own rights: a sales user records the EMD, the books entry needs an accountant or owner.
- Owner, accountant and sales roles change tenders; everyone signed in can view.

## Where it is
- Tables: gt_security (migration 1250_tenders.sql).
- API: GET /api/tenders/security, POST /api/tenders/security, POST /api/tenders/security/:id/close.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem05).

## Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.
