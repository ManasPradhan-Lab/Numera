# BFU-07 Balance checks and alerts (Accounting › Bank Feeds and UPI: BFD1 Bank Feeds Dashboard)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against TallyPrime Connected Banking, Zoho Books, RazorpayX, Busy and myBillBook (see "Numera bank feeds and UPI benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Bank balance from the feed against the books on the same date per bank; statements whose running balance jumps (lines missing); feeds not updated for 3 days; balance below the set minimum; debits at or above the set limit; AA consents expiring in 15 days; lines not in the books; all in the main alerts under Banking
- Difference = bank balance less book balance on the feed's last date; it should be nil once every line is posted.

## Built to be sold on its own
All bank feed code is in server/src/bfu/ with its own bfu_* tables (migration 1450). It reaches the books only through server/src/bfu/common.ts; statement lines stay in Banking's store so Bank Reconciliation works on them.
