# BFU-08 Bank feeds dashboard and module (Accounting › Bank Feeds and UPI: BFD1 Bank Feeds Dashboard)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against TallyPrime Connected Banking, Zoho Books, RazorpayX, Busy and myBillBook (see "Numera bank feeds and UPI benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Cash across banks from feeds and in the books, lines to post, share done without typing in 30 days (matched, rules, UPI, settlements), UPI this month, settlements to post, large debits, statements with gaps; module "bankfeeds" (Accounting › Bank Feeds and UPI, needs Banking) for sale alone, bundled or in full ERP
- Switched off from the Console, its menus, routes and alerts go away; statement lines stay in Banking.

## Built to be sold on its own
All bank feed code is in server/src/bfu/ with its own bfu_* tables (migration 1450). It reaches the books only through server/src/bfu/common.ts; statement lines stay in Banking's store so Bank Reconciliation works on them.
