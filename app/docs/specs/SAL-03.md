# SAL-03 GST invoice, bill of supply, export invoice

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Rules
- Place of supply: the customer's state by default, can be changed. Same state as our GSTIN: CGST + SGST (half each); other state: IGST.
- Each line: quantity x rate less discount % = taxable value; GST rate is the item's rate in force on the invoice date (rate history, see INV-01). Cess if the item has it.
- Total is rounded to the nearest rupee; the difference goes to Round Off.
- Composition dealer: bill of supply, no tax. Export / SEZ customer: export invoice, with IGST or under LUT without tax.
- Posting: customer Dr total (a new bill with due date = date + credit days), Sales Cr taxable, Output CGST/SGST/IGST/Cess Cr, Round Off. Stock goes out of the chosen godown.
- Numbers come from the sales series (per branch/GSTIN, restart each year, 16-character GST limit).
- The accounting entry of an invoice cannot be edited from the voucher screen; cancelling the invoice reverses books and stock.
- Print: our GSTIN and state, buyer GSTIN/state, place of supply, HSN/SAC per line, tax per line, HSN-wise summary, amount in words, declaration and signatory.

## Screens
SI01 Sales Invoice, IP01 Invoice Print.

## Changing a saved invoice or bill
- "Change" on the printed invoice opens it on SI01/PI01. The number stays; books, bill, items and stock are redone together, and the audit trail keeps the old and new totals.
- Refused when: the invoice is cancelled; it has a sales or purchase return (use a credit or debit note); more has been received or paid against it than the new total; the party is changed after part settlement; the date is in a locked period.

## Stock check
- An invoice, challan, purchase return, transfer or cancellation that would take an item below nil in a godown on any later date is refused (setting "Allow negative stock", off by default).

## Not yet
e-invoice IRN and QR (Stage 3); e-way bill; foreign-currency invoices.
