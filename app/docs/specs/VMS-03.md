# VMS-03 Supplier invoice integration (Vendors › Invoices: VIN2 Supplier Invoices; supplier's portal login: Raise Invoice tab)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **PO flip (supplier side).** On its portal login the supplier sees every open, approved purchase order with the quantity still left to bill on each line. It picks an order, enters the quantity it is billing on each line and its own invoice number and date. Rates, discounts, HSN and GST rates come from the PO, so the invoice matches our books. It can attach the invoice PDF or photo (up to 5 MB).
- **E-invoice (supplier side).** The supplier can also send the e-invoice it generated on the IRP: the JSON file, or the text of the signed QR code. Number, date, IRN, items and totals are read from it. It can be sent with a PO (the lines are then billed against the PO) or on its own.
- **Import (buyer side).** E-invoices that come by e-mail are pasted or chosen as a file in VIN2. The supplier is found by the seller GSTIN, or chosen by hand. **Read** shows what was read before importing.
- **Left to bill** on a PO line is the ordered quantity, less what bills already took from it (directly or through its GRNs), less what other supplier invoices still waiting hold. A supplier cannot bill more than that.
- **Numbering.** Each one gets our reference SIV/0001, SIV/0002, ...

## Checks (shown on each invoice)
| Check | Passes when |
|---|---|
| Buyer | The buyer GSTIN on the e-invoice is one of our GST registrations |
| Seller | The seller GSTIN is the GSTIN of the supplier's ledger |
| IRN | 64 hex characters and equal to SHA-256 of seller GSTIN + financial year + document type + document number |
| Total | Item totals add up to the invoice total (₹1 tolerance) |
| Tax split | Same state: CGST = SGST and no IGST. Other state: only IGST |
| PO | The invoice total equals the PO lines billed, with GST (₹1 tolerance) |
| Duplicate | The same invoice number (ignoring case, spaces, symbols and leading zeros) is not already with this supplier, waiting or booked, or entered as a purchase bill ref; the same IRN is not already in |
| Date | Not in the future |

A duplicate is refused outright. A rejected invoice does not count, so a corrected one with the same number can come again.

## Booking
- **Book Purchase Bill** makes a purchase bill dated today (or the date chosen), with the supplier's invoice number and date as the bill ref, and the SIV number and IRN in the narration.
- When it is billed against a PO, each line takes the quantity from the open GRNs of that PO line first, oldest first, then the rest from the PO itself. This way stock received on the GRN is not counted twice.
- Lines with no PO (an imported e-invoice) need our item chosen for each line.
- If any check (other than duplicate) failed, the button reads **Book Anyway**: a person decides.
- **Reject** needs a reason, which the supplier sees on its portal.
- The owner, accountant or purchase user can import, book and reject. Every action goes to the audit trail.

## Practice mode
The IRN is checked against its formula, not looked up on the IRP. A live IRP/GSP lookup of the IRN and signed QR comes when a GSP is connected.

## Tests
tests/vmsinvoices.test.ts: vms03.rules, vms03.flip, vms03.einvoice.
