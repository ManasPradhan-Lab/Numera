# ACC-07 Receivables and payables ageing

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Rules
- Outstanding by party and bill, as on a date, by bill date or due date, in buckets: not due, 0-30, 31-60, 61-90, 91-180, over 180 days.
- Bill-wise parties: on-account amounts are applied to the oldest bills first. Other parties: first-in first-out.
- MSME (MSMED Act s.15 and Income-tax s.43B(h)): for micro and small suppliers the limit is the agreed credit days, at most 45 (15 if none agreed); amounts beyond it are flagged.

## Screens
AR01 Receivables, AP01 Payables.

## Payment reminders (RM01)
- Lists customers with bills past their due date: overdue amount, oldest bill in days, last reminder and next follow-up.
- Reminder letter in three levels (friendly, second, final), listing each overdue bill with its date, due date, amount and days overdue. A foreign-currency customer is reminded in its own currency.
- The level rises with each reminder sent after the oldest overdue bill fell due.
- Copy the text, open it in the user's email or WhatsApp, or print it; then log how it was sent and the next follow-up date.

## Not yet
Sending email or WhatsApp from Numera itself (needs an email/WhatsApp provider; will ask before any paid service). Interest on overdue amounts is ACC-09 (phase 2).
