# BFU-06 Feed lines and posting (Accounting › Bank Feeds and UPI: BFL1 Feed Lines)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against TallyPrime Connected Banking, Zoho Books, RazorpayX, Busy and myBillBook (see "Numera bank feeds and UPI benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Every fed line with mode, UTR, UPI ID and name, and how it reached the books (matched, rule, UPI fit, settlement, by hand); possible invoices for UPI credits; post to a ledger and a bill in one step (receipt, payment or contra) and tie it to the line; run rules and UPI fitting again for a bank or all; export
- Posting uses the Banking route (receipt for money in, payment for money out, contra to cash or another bank) so every voucher rule applies.

## Built to be sold on its own
All bank feed code is in server/src/bfu/ with its own bfu_* tables (migration 1450). It reaches the books only through server/src/bfu/common.ts; statement lines stay in Banking's store so Bank Reconciliation works on them.
