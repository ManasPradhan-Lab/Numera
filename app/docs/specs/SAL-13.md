# SAL-13 Customer portal (screens PRT1 Customer Portal, PRT2 Payments Reported, Sales > Masters; the customer's page)
_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- The business makes a private link for a customer (works 7 to 365 days; a new link withdraws the old; links can be withdrawn). Only a SHA-256 hash of the link is stored, so the link is shown once.
- The customer opens the link without signing in and sees: balance due; bills due bill by bill with due dates and overdue marks; invoices, credit and debit notes of the last 400 days with what is still due on each; a statement from the start of the year with opening and running balance; an invoice's lines, HSN/SAC, tax and total, printable.
- Pay by UPI: each bill, each invoice and the whole balance carry a UPI link to the business's UPI ID (Company Settings), so payment goes straight to the business's bank. No payment gateway, no fee.
- "I have paid": the customer reports amount, date, mode and UTR or cheque number (at most 10 a day per link). The report waits in Payments Reported and in the alerts bell. After checking the bank, the business posts the receipt (against the bill the customer chose, else on account) or marks it not received; the customer's page shows the status.
- A customer sees only their own entries; an invoice of another party is refused.
- API (no sign-in): GET /api/portal/v/:token, GET /api/portal/v/:token/invoice/:id, POST /api/portal/v/:token/paid. Business: GET/POST /api/portal/links, POST /api/portal/links/:id/revoke, GET /api/portal/notices, POST /api/portal/notices/:id/post, /reject.

## Points for the CA panel
- The statement shows the year from 1 April; earlier years only as the opening balance.

## Not yet
- Card and net-banking payments through a payment gateway (paid: will ask before adding); sending the link by WhatsApp or e-mail from the app; customer sign-in for several companies; download of the GST invoice PDF.
