# VMS-04 Three-way match and payment hold (Vendors › Invoices: VMT1 Three-Way Match, VPH1 Payment Holds)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Every posted **purchase bill** is matched line by line:
  - **PO line:** the line the bill was pulled from. If it was pulled from a GRN, the PO line of that GRN line is used.
  - **Received:** what the GRNs of that PO line received (cancelled GRNs left out).
  - **Billed up to here:** all purchase bills on that PO line up to and including this one, by bill date then entry time. So the later bill is the one that shows the excess.
- **Exceptions**:

  | Issue | When |
  |---|---|
  | Rate above PO | The net rate billed (after discount) is above the PO's net rate by more than the rate tolerance %, and the excess on the line is more than the ₹ amount to ignore |
  | More than ordered | Billed up to here is more than the PO quantity plus the quantity tolerance % |
  | More than received | GRN needed is on, and billed up to here is more than received plus the quantity tolerance %. A line billed straight from the PO, with no GRN, shows here. |

  A lower rate or a shorter quantity is not an exception. A bill with no PO line at all shows as **No PO** and is not held.
- **Settings** (owner or accountant), per company:
  - quantity tolerance % (default 0);
  - rate tolerance % (default 0);
  - ₹ amount to ignore (default 1);
  - GRN needed before billing (default on; turn it off where the bill itself is the receipt);
  - hold payment of exceptions (default on).

  Saving the settings matches every bill again.
- **When it runs**:
  - when VMT1 opens, for bills of the chosen dates that are new or changed since their last match;
  - when a payment is made against a bill.

  Exceptions are matched again each time, so a change in settings or a correction clears them.
- **Payment hold**:
  - An exception puts the bill on hold, with the issues as the reason.
  - A payment voucher with a line settling a held bill ("against" reference) is refused, with the reason.
  - When a later match clears the exception, the hold is released by itself, with the note "Matched now".
  - Anyone in purchase or accounts can also **hold a bill by hand**, with a reason.
- **Release**:
  - Only the owner or an accountant releases a hold, and must give a note, for example "debit note raised" or "rate agreed by mail".
  - The person who put a hold by hand cannot release it.
  - A released match hold stays released while the bill is unchanged. If the bill is edited, it is matched afresh and held again if it still fails.
- Every hold and release goes to the audit trail. Both lists export to Excel (CSV).

## Not covered yet
- Payments "on account" (with no bill reference) to the supplier are not stopped. VMS-07 payment runs will leave held bills out of the proposal.
- GRN quantity in a different unit from the bill is compared as entered.

## Tests
tests/vmsmatch.test.ts: vms04.rules, vms04.hold, vms04.manual.
