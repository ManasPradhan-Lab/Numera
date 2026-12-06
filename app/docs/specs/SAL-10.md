# SAL-10 WhatsApp and email sharing

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- On a posted sales invoice, "WhatsApp" opens WhatsApp (app or web) with a message to the customer's phone from their ledger: invoice number, date, total, amount due and due date, and the UPI ID when set. Indian 10-digit numbers get 91 added.
- "Email" opens the device's email app addressed to the customer's email from their ledger, with the same message and a subject naming the invoice.
- Nothing is sent by Numera itself and no paid service is used; the person checks and sends the message. The invoice PDF is attached by printing to PDF.

## Not yet
Sending from Numera with the PDF attached (needs an email service and the WhatsApp Business API, both paid; to be decided), sharing statements and payment reminders the same way, a log of what was sent.
