# MFG-07 Quality checks

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Inspection plan (QCP1)** per stock item: when it is inspected (on receipt from suppliers, after production, or both), the sample size (% of the lot, at least 1; blank = whole lot) and the parameters. A parameter is either a measured value with a lower and/or upper limit and a unit, or a pass / fail check.
- **Waiting for inspection (QC01)**: every purchase bill or goods receipt line (on receipt) and every production entry's main output (after production) of a planned item, not yet inspected, with the supplier and quantity. By-products and scrap at a set rate are not inspected.
- **Inspection**: results for each parameter are judged against the limits (verdict pass / fail). The inspector enters the quantity rejected; it moves by stock transfer from the receiving godown to the **Rejected Stock** godown (made the first time; never a default godown), ready for a purchase return, rework or scrap. Outcome: accepted, part rejected, or rejected.
- A failed result with nothing rejected needs a reason: it is recorded as **accepted on deviation**.
- Cancelling an inspection cancels its rejection transfer and puts the lot back in the queue.
- **Rejection Analysis (QCR1)**: by supplier and by item for the period: lots, quantity received, rejected, rejection %, failed lots and lots accepted on deviation; lots waiting and lots waiting over 7 days.

## Accounting
- Inspection moves no value: rejected stock stays in closing stock at cost, in its own godown. The purchase return (debit note) or write-off is a separate, normal entry.

## Points for the CA panel
- Rejected goods remain in stock at cost until returned or written off. Should a provision for loss be suggested when rejected stock is not returned within a set time?
- Input tax credit on goods rejected and returned is reversed by the debit note (Section 34). Nothing is reversed at inspection. Is that the right point?

## Not yet
- Holding uninspected stock from sale or issue (quarantine).
- Inspection certificates (print) and photos.
- Link from supplier rejection rate into the supplier score (AI-08).
