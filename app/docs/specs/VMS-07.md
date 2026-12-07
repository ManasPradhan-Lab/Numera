# VMS-07 Payment runs (Vendors › Payables: VPR1 Payment Runs; supplier's portal login: Payments tab, "Payments Scheduled")
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Proposal**: every bill-wise supplier ledger (Sundry Creditors, or a party marked supplier) and its pending bills, as in bill-wise outstanding.
  - **Due date used**: the bill's own due date (or the bill date if none). For micro and small enterprises it is never later than 45 days from the bill date (MSMED Act s.15; also what s.43B(h) of the Income-tax Act looks at).
  - **Bills taken**: those due on or before "Bills due by".
  - **Order**: MSME bills first, then overdue bills, then bills falling due. Within each, the earliest due date comes first.
  - **Left out, with the reason**: bills on payment hold (VMS-04: three-way match exceptions or held by hand) and bills of blocked suppliers (VMS-02).
  - **Advances**: a supplier's unadjusted advances (references of type "advance") are set off against its bills, oldest first. Only the rest is paid in cash.
  - **Cash limit** (optional): bills are taken in the order above while the money lasts. The rest are left out as "over the cash limit". MSME bills come first.
- **Run** (PR/0001...): the proposal is saved for approval with the payment date, bank and mode (NEFT, RTGS, IMPS). Bills can be left out or put back while it is waiting. Held or blocked bills cannot be put back.
- **Approval (maker-checker)**: an owner or accountant other than the person who made the run approves it. Then:
  - one payment voucher is made per supplier. It settles each bill ("against" reference) and sets off the advance references, and the bank line carries the payment mode. The amounts are re-read at approval, so a bill paid in the meantime is not paid twice. If advances cover the bills fully, a journal is made instead.
  - Numera's payment approval rules (PLT-03) still apply: payments waiting there are listed and left out of the bank file.
  - one e-payment batch (ACC-21) is made with all the payments, ready as the bank's bulk-upload file. Beneficiary account and IFSC are checked there.
  - suppliers that could not be paid are listed with the reason (for example: blocked or held since the proposal).
- **Supplier's view**: in its portal login, under Payments, "Payments Scheduled" shows each bill in an approved run: the amount, advance set off, date, and status (with the bank, paid with UTR, returned).
- Every run and approval goes to the audit trail. The run exports to Excel (CSV).

## Not covered yet
- TDS is deducted when the bill is booked (as Numera does now), not in the run.
- On-account payments (with no reference) are not set off: give them an "advance" reference to have them adjusted.

## Tests
tests/vmspayruns.test.ts: vms07.rules, vms07.run.
