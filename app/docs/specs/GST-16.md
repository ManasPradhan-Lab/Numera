# GST-16 e-invoice cancellation

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- An IRN is cancelled from EI01 within 24 hours of its acknowledgement time. After 24 hours Numera refuses and says to issue a credit note instead.
- The reason is one of the IRP codes: 1 Duplicate, 2 Data entry mistake, 3 Order cancelled, 4 Others. A remark (up to 100 characters) is required.
- While an IRN is active, the invoice cannot be changed or cancelled in the books. Once the IRN is cancelled, the invoice can be cancelled with a reason.
- The IRP does not accept the same invoice number again after its IRN is cancelled, so Numera refuses a new IRN on that number and asks for a new invoice.
- The cancellation, reason and remark are kept on the e-invoice record and in the audit log. EI01 shows the invoice as "IRN cancelled" or "Invoice cancelled".
- Practice mode: the IRN is computed the way the IRP does, but nothing is sent to the IRP.

## Points for the CA panel
- Should Numera warn when the invoice is also reported in a filed GSTR-1 (the IRP auto-populates GSTR-1, so a cancelled IRN removes it)?

## Not yet
- Live cancellation through a GST Suvidha Provider (paid, waiting for approval).
