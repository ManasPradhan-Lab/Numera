# FLW-13 UPI QR on the statement of account
_Written from the rules as built and tested, 15 Dec 2026 (flow research against Tally, Zoho, Busy and Odoo). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- When the company has a UPI ID (Settings, sales.upi_id) and UPI QR printing is on, a statement for a customer who owes money shows "Scan to pay ₹<closing balance>" with a QR, on screen, on the PDF and in the email text (as a UPI pay link).
- Suppliers and customers with nothing owed get no QR. The QR names the statement in the payment note.
- Why: invoices already carry a UPI QR (SAL-09); the statement is where the customer sees the full amount owed.
