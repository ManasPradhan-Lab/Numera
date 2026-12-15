# BFU-05 Payment gateway settlements (Accounting › Bank Feeds and UPI: BFG1 Gateway Settlements)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against TallyPrime Connected Banking, Zoho Books, RazorpayX, Busy and myBillBook (see "Numera bank feeds and UPI benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Settlement reports of Razorpay, PhonePe, Paytm, Cashfree, PayU, Pine Labs, CCAvenue, BharatPe, Juspay read row by row (payments, refunds, MDR fee, GST on fee, net); totals checked; receipts into the gateway clearing account for invoices named in a payment; payout journal: bank for the net, Payment Gateway Charges, GST on Gateway Charges (ITC to check), clearing for gross less refunds; tied to the bank credit by UTR or amount and date; MDR % by gateway
- Net = payments less refunds less charges less GST on charges; a settlement with nothing net is refused; the same settlement id of a gateway comes in once.
- Clearing ledger: Payment Gateway Clearing (the same one the customer portal pays into), or the one chosen in settings.
- GST on charges goes to its own ledger to be checked against the gateway's invoice before claiming ITC.

## Built to be sold on its own
All bank feed code is in server/src/bfu/ with its own bfu_* tables (migration 1450). It reaches the books only through server/src/bfu/common.ts; statement lines stay in Banking's store so Bank Reconciliation works on them.

## Not covered yet
- Pulling settlements straight from a gateway API needs the merchant's keys; the file is used meanwhile.
