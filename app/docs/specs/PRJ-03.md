# PRJ-03 Milestone, hourly and retainer billing

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

**Bill Now** on a project shows what is due up to today, then raises a normal sales invoice. The invoice carries the project's cost centre, and the normal invoice checks and GST apply. What is due depends on the billing method:

- **By the hour:** billable hours not yet billed, one line per task (hours × rate).
- **By milestone:** milestones marked done and not yet billed.
- **Monthly retainer:** each month from the start date (to the end date, if set) not yet billed.

Billed hours, milestones and months are marked against the invoice. If the invoice is cancelled, they can be billed again. A billed milestone cannot change amount or go back from Done.

## Not yet
- Advance billing with adjustment against later bills.
- Billing several projects of one customer on one invoice.
- Billing different rates per person.
