# DMS-08 Dealer account and payments (screen DPN1 Dealer Payments; account part of the dealer's link)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel._

## What it does
- The dealer's link now shows the following:
  - open bills, with due dates (from the bill or the credit days) and days late;
  - the statement for the last 90 days: opening balance, each entry, running balance and closing balance, from posted entries only;
  - their payment notes;
  - their return requests.
- "Tell us you have paid": the dealer gives the amount, the mode (NEFT, RTGS, IMPS, UPI, cheque or cash) and the UTR or cheque number, which is required except for cash. The same UTR cannot be reported twice for a dealer. The office or field staff can also note a payment.
- Book Receipt: the office checks the money in the bank, chooses the bank (or cash) ledger and the date, and books it. Numera makes a receipt voucher that is set against the dealer's oldest open bills first. Anything left over goes on account.
- Reject needs a reason, for example "not in the bank statement". The dealer sees the status.

## Not covered yet
- Matching payment notes automatically to imported bank statement lines; payment gateway links on the dealer page.
