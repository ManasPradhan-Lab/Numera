# PRN-06 Voucher print (VP01)
_Written from the rules as built and tested, 15 Dec 2026 (print formats check). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Print button on an opened voucher (Receipt, Payment, Journal, Contra) and menu Accounting > Vouchers > Voucher Print.
- Our letterhead (default print template's colour, logo, signatory and signature), voucher title, number, date, reference.
- Receipt: Received with thanks from (name, address, GSTIN) and Received in (bank or cash, cheque/UPI number and date, 'subject to realisation' for cheques). Payment: Paid to and Paid from.
- Every line with its bill references, totals, amount in figures and words, narration.
- Signature boxes: Prepared by (the user who entered it), Checked by, Approved by (Receiver's signature on a payment), For <company> Authorised Signatory.
- API: GET /api/vouchers/:id/print.
