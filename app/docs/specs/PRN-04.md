# PRN-04 Invoice PDF matches the printed invoice
_Written from the rules as built and tested, 15 Dec 2026 (print formats check). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Same title as the print: Tax Invoice, Bill of Supply (with the composition declaration), Credit Note, Debit Note, Export Invoice (supply under LUT without payment of IGST / with payment of IGST).
- Original for Recipient marking, our state, the buyer's address, state name and code, place of supply with name, reverse charge Yes/No, order reference.
- Lines show GST rate and tax amount (Rule 46) and the amount; other charges listed; HSN summary beside the totals; TCS and foreign currency value.
- e-Invoice: IRN, Ack No. and date and the signed QR code drawn as a QR; practice IRNs say so. UPI QR code for the amount due.
- Credit/debit note: Against <invoice> dated ..., reason. Amount in words; certified line.
