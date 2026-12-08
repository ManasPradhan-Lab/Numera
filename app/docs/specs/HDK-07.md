# HDK-07 Support plans and billing of ticket time (Helpdesk › Billing: HPL1 Support Plans, HTB1 Time Billing; Time box on HDT1)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Time on tickets
- Agents log hours on a ticket: date (today by default, never in the future), hours (0.05 to 24), what was done, billable or not.
- The time goes into the same timesheet table as project time (no project, the ticket set). One person cannot log more than 24 hours on a day across projects and tickets.
- Project timesheet screens cannot change or remove ticket time. Billed time cannot be removed unless its invoice is cancelled. Only the owner or accountant can remove someone else's time.

## Support plans
- A plan names a customer, an allowance of hours or tickets, a period (each month, quarter or year, or the whole term), from and to dates, an optional SLA, and a rate above the allowance (per hour or per ticket).
- A customer cannot have two active plans in overlapping dates.
- New tickets from the customer inside the plan's dates join the plan and take its SLA; a note says so. Open tickets of the customer join a new plan when it is made.
- Use: an hours plan counts billable hours logged on its tickets in each period; a tickets plan counts tickets raised in each period (merged ones left out). Periods run from the plan's start date, the last cut at its end date.
- Once a plan has bills, its customer, kind and period cannot change; end it and start a new one.

## Billing (HTB1)
- Up to a date: for each plan, use above the allowance in each period, less what was billed before, at the plan's rate; for customers without a plan, unbilled billable ticket hours at the helpdesk hourly rate (time with no rate is shown at nil).
- Make Invoice raises one sales invoice per customer through the normal invoices screen rules (GST from the chosen service item). Plan bills are recorded per period, and ticket time is marked billed. Cancelling the invoice frees them to bill again.
- Billing settings: hourly rate and the service item on bills (owner or accountant).

## Tests
`tests/helpdesk-plans.test.ts` (hdk07.calc, hdk07.flow).
