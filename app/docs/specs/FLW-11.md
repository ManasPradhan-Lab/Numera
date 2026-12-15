# FLW-11 Every receipt emailed automatically
_Written from the rules as built and tested, 15 Dec 2026 (flow research against Tally, Zoho, Busy and Odoo). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Email Settings (ML01) has "Email each new receipt to the customer with the receipt PDF as soon as it is saved".
- Only receipts saved after it is turned on are sent, so old receipts are never sent in a batch. Re-saving the settings keeps that start time.
- Each receipt is sent once, to the party on its credit side that has an email address. Failed sends are tried again on the usual times and can be sent again from the sent log (ML02) with the PDF.
- Why: Zoho's payment thank-you mail; customers ask for a receipt to close their own books.
