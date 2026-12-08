# GEM-09 CRAC and government payments (Tenders › Orders and Payments: GTC1 CRAC and Payments)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against TenderTiger, BidAssist, Tender247, TendersOnTime, Loopio, Odoo 19, Zoho CRM and Tally Prime (see "Numera government tenders benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Every consignee invoice moves to delivered, CRAC (consignee receipt and acceptance certificate, due 10 days after delivery; auto-CRAC can be ticked), payment due (10 days after CRAC) and paid. Payment received with GST TDS (2% of taxable value under s.51 when the contract is over 2.5 lakh, suggested), income-tax TDS, LD (suggested from the delay) and other deductions; the receipt voucher settles the invoice bill-wise (bank, GST TDS Receivable, TDS Receivable, Liquidated Damages, Deductions by Government Buyers Dr; buyer Cr). Undo cancels the receipt. Totals and an ageing by buyer for each stage; micro and small units see MSMED Act interest (compound monthly at 3 x RBI bank rate after 45 days of acceptance).

## Rules
- No payment before CRAC. Received plus deductions cannot be more than the invoice.
- Owner, accountant and sales roles change tenders; everyone signed in can view.

## Where it is
- Tables: gt_delivery (migration 1250_tenders.sql).
- API: GET /api/tenders/payments, POST /api/tenders/deliveries, PUT /api/tenders/deliveries/:id, POST /api/tenders/deliveries/:id/payment, DELETE /api/tenders/deliveries/:id/payment.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem07).

## Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.
