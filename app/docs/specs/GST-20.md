# GST-20 e-invoice practice mode

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- **What gets an e-invoice.** e-Invoicing is switched on per GSTIN on GS01. When it is on, EI01 lists every tax invoice, export invoice and credit note to a registered buyer, SEZ unit, deemed-export buyer or overseas buyer in the period, with its status:
  - Pending
  - Generated
  - IRN cancelled
  - Invoice cancelled
  - Not required (GSTIN not on e-invoicing)

  B2C invoices and bills of supply are not e-invoiced.
- **The IRP request (schema 1.1)** is built from the saved invoice:
  - Supply type: B2B, SEZWP or SEZWOP, EXPWP or EXPWOP, or DEXP. The type follows the buyer's GST type and LUT. Reverse charge is flagged.
  - Document type, number and date. Credit notes are typed CRN and carry the original invoice.
  - Seller and buyer: GSTIN, legal name, address, place, PIN and state. Exports go to URP with state and place of supply 96 and PIN 999999.
  - Items: HSN, quantity, unit, price, discount, taxable value, rate and tax. Charges such as freight are added as service lines.
  - Totals, including round-off.
- **Checks before issue**, as the IRP does them:
  - Company GSTIN and its check character.
  - Company address, city and PIN, from CP01 Company Profile (new).
  - Buyer GSTIN, address, city and PIN, from the ledger on LD01 (address fields new).
  - Document number of 16 characters or fewer, using letters, digits, / and -, and not starting with 0, / or -.
  - HSN on every line, and line totals that add up to the invoice value.
- **Practice mode** issues the IRN the way the IRP computes it: SHA-256 of seller GSTIN, financial year, document type and number. It also gives a 15-digit acknowledgement number and time, and a QR code with the IRP's fields. The QR is unsigned and marked PRACTICE. The invoice print shows the IRN, the acknowledgement and the QR under a "PRACTICE: not a valid e-invoice" label. The request JSON can be downloaded.
- **While an IRN is active**, the invoice cannot be changed or cancelled in the books.
- **Cancelling an IRN** is allowed only within 24 hours of the acknowledgement, with the IRP reason code (duplicate, data entry mistake, order cancelled, others) and a remark. After that, a credit note is the way. A cancelled IRN's document number cannot be used again, so the invoice is cancelled and a new one issued.
- **Live mode** is refused with a clear message until a GST Suvidha Provider is connected.

## Points for the CA panel
- Should Numera stop printing or sharing a B2B invoice for an e-invoicing GSTIN until its IRN is generated?
- Is it right to send freight and similar charges as separate service lines under the main goods' HSN, or should they be spread into the goods' value?

## Not yet
- Live IRN generation and cancellation through a GST Suvidha Provider (GST-14, GST-16). This is paid and waits for approval.
- Bulk generation (GST-15), and e-way bill Part A and B from the IRN (GST-17).
- Fetching the e-invoice details back into GSTR-1 (the portal auto-fills them).
