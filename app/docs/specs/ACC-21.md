# ACC-21 e-Payments from the books (screens EP01 e-Payments, EPB1 Payment Batches, Banking > Bank)
_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Lists payment vouchers (posted, not held for approval) whose bank line is NEFT, RTGS or IMPS, not yet seen in the bank statement and not already in a batch.
- Checks each: party on the payment, beneficiary account number (6 to 20 letters or digits) and IFSC (4 letters, 0, 6 letters or digits) from the party's ledger bank details; RTGS only from ₹2 lakh; IMPS up to ₹5 lakh.
- A batch (EP/0001...) is for one bank account. Its bulk-upload file has: payment type, debit account, beneficiary name, account, IFSC, amount, value date, reference (voucher number), remarks. Comma (.csv) or pipe (.txt) separated.
- Batch life: file made → marked sent to the bank → each payment paid (UTR, 10 to 22 letters or digits; written on the voucher's instrument number if blank) or failed (reason). A batch is finished when no payment is left with the bank. A batch not yet sent can be cancelled.
- Follow Statement: payments reconciled in bank reconciliation become paid, with the UTR from the statement; a deposit of the same amount after the batch date whose text says return, reject, reversal or failure marks the payment failed. A failed payment can be put in a new batch.
- API: GET /api/epay/pending, GET/POST /api/epay/batches, GET /api/epay/batches/:id, GET /api/epay/batches/:id/file, POST /api/epay/batches/:id/sent, /cancel, POST /api/epay/items/:id/status, POST /api/epay/follow.

## Points for the CA panel
- A failed or returned payment stays in the books until the user cancels the voucher or sends it again; the app does not reverse it by itself. Is that the right default?
- Bank file layouts differ by bank; the generic layout fits most corporate net banking "bulk upload with mapping". Tell us the banks your clients use first.

## Not yet
- Direct sending through a bank's API (needs the bank's tie-up and usually a fee: will ask before taking up); maker-checker inside the batch (payment approvals already apply to the vouchers); beneficiary name check (penny drop).
