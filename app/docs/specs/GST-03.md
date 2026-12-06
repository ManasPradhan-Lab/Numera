# GST-03 IMS actions

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- IM01 lists every bill, credit note and debit note that suppliers reported for the month, taken from the GSTR-2B (or IMS download) JSON uploaded on G2B1.
- Each document is matched to your purchase bills by supplier GSTIN and bill number (G2B1 rules), and Numera suggests an action:
  - Matches your bill: Accept.
  - Value, tax, date or reverse-charge flag differs: Pending, with the difference shown.
  - Not in your books: Pending, with the note "reject if you did not receive it, keep pending if the bill is still to come".
- For each document you choose Accept, Reject or Pending, or leave it with no action. The portal treats no action as accepted when it generates GSTR-2B.
- A reason is required to reject. Actions are kept per GSTIN and document, carry over to later months, can be cleared, and are recorded in the audit log.
- Credit totals: accepted (including no action), pending, and rejected. Credit notes reduce the total.
- GQ01 GST Checks lists bills still in your books that you rejected in IMS ("Fix before filing"): either cancel the bill or change the action.
- Exports to Excel (CSV) for keying the same actions on the portal.

## Points for the CA panel
- Should Numera suggest Reject automatically for documents not in the books after a set number of days, or always leave it to the user?
- Credit notes from suppliers: should a rejected credit note be flagged (it means credit is kept that the supplier has reduced)?

## Not yet
- Sending actions to the portal and fetching IMS records directly. This needs a GST Suvidha Provider (paid, waiting for approval). Today the actions are keyed on the portal.
- Pending carried to a later month, with reminders before the GSTR-3B due date.
