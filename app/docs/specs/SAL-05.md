# SAL-05 Recurring invoices

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- RI01 Recurring Invoices holds a sales invoice template (customer, items or services, quantities, rates, narration) with a schedule: monthly, quarterly, half-yearly or yearly, on a day from 1 to 28, from a start date and optionally until an end date.
- The template is checked like an invoice when saved (customer, items, GST rates), so a broken schedule is caught at once.
- Each due invoice is a normal sales invoice dated on its schedule day: GST, place of supply, due date, numbering, stock and books are worked out as for any invoice. The narration says which schedule and period it is for.
- Due invoices are raised every hour by the server, as the person who set the schedule up, and can be raised at once with "Raise Due Now". Each period is raised once only; missed periods (server off) are caught up, at most 24 at a time.
- If an invoice cannot be raised (for example stock is short, books locked, customer closed), the reason is logged against the schedule and the same period is tried again on the next run.
- A schedule can be paused, resumed or ended. It ends by itself after its end date.

## Points for the CA panel
- Should invoices for past periods (catch-up) be dated on the schedule day or on the day they are actually raised? Rule 46 of the CGST Rules needs the date of issue; for services the invoice is due within 30 days of supply.
- Should a recurring invoice wait for approval (draft) instead of posting directly?

## Not yet
Rate changes on a date (escalation), emailing the invoice to the customer when raised, recurring purchase bills and journals.
