# GST-19 30-day IRP reporting alert

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- From 1 April 2025, taxpayers with aggregate turnover of ₹10 crore or more cannot report an invoice or credit note to the IRP more than 30 days after its date.
- Setting "e-invoice within 30 days" on CO01 (off by default) turns the rule on for the company.
- When on, EI01 counts the days since each pending document's date:
  - 25 to 30 days: "Soon".
  - Over 30: "Over 30".
- A banner and a "30-day alert" tab list them.
- Generating an IRN for a document more than 30 days old is refused, with the advice to issue a new invoice.

## Points for the CA panel
- Should the setting turn on automatically from the turnover in the books (last year's aggregate turnover)?
- Should "soon" start earlier than 25 days, or be configurable?

## Not yet
- Reminders by email or WhatsApp before the limit.
- Turnover-based switch-on and the ₹5 crore e-invoicing threshold warning.
