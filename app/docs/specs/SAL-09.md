# SAL-09 UPI QR and payment links

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- The owner sets the company's UPI ID (and optionally the payee name) in Company Settings (CO01). The ID is checked for the name@bank form.
- A posted sales invoice shows a UPI QR with the amount still due on that bill (total less receipts set against it). Any UPI app can scan it; the note says "Invoice SI/…". When nothing is due, no QR is shown.
- The QR can be switched off in settings ("UPI QR on sales invoices").
- The same UPI payment link (upi://pay…) is what the QR holds; it is included as text when the invoice is shared.

## Points for the CA panel
- Receipts by UPI still need to be entered (or matched from the bank statement import, BS01). Should a later version match UPI credits to invoices by the note automatically?

## Not yet
Payment gateway links (Razorpay, Cashfree) with automatic receipt entry, QR on statements and reminders.
