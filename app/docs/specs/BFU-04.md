# BFU-04 UPI IDs, collections, link and QR (Accounting › Bank Feeds and UPI: BFU1 UPI Collections, BFV1 UPI IDs and QR)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against TallyPrime Connected Banking, Zoho Books, RazorpayX, Busy and myBillBook (see "Numera bank feeds and UPI benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Company UPI IDs by bank and parties' UPI IDs (typed or learned when a UPI line is posted); UPI link and QR for any amount, invoice and note (NPCI upi://pay); UPI and IMPS credits fitted to open invoices by invoice number in the note, known payer UPI ID, amount and payer name; one sure fit is posted as a receipt against the invoice on import; known payer with no invoice of that amount goes on account; collections by day
- Fit points: invoice number in the narration 60, known UPI ID of the party with the same amount 40, same amount as pending 30, payer name words up to 20. A fit is sure at 70 or more when no other is within 10.
- Two equally good fits are left for a person; the list shows why each could be.
- A party's UPI ID is learned the first time a line from it is posted to that party (setting: learn UPI IDs).

## Built to be sold on its own
All bank feed code is in server/src/bfu/ with its own bfu_* tables (migration 1450). It reaches the books only through server/src/bfu/common.ts; statement lines stay in Banking's store so Bank Reconciliation works on them.

## Not covered yet
- UPI AutoPay mandates and UPI collect requests need a PSP account.
