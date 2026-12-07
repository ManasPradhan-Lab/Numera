# SVC-01 AMC and service contracts (screen AMC1 AMC Contracts, Sales > Service)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Contract AMC/0001 onwards: customer, kind (comprehensive, non-comprehensive, labour only), equipment covered (item, serial, location; empty = all the customer's equipment), period, value before GST, billing (upfront, quarterly, monthly), service item used on the bills, preventive visits a year, response time in hours.
- Billing: instalments split evenly (last takes the paise), billed in advance at the start of each period. Bill Due Periods makes one sales invoice (GST from the service item) for every unbilled period started by the date; a period is not billed twice; a cancelled invoice frees the period again.
- Visit plan: visits spread evenly over the period (middle of each slice); done = preventive visit tickets resolved or closed; behind plan when fewer done than planned to date.
- State: in force, ending soon (30 days), expired, starts later, renewed, cancelled. Renew makes a new contract from the day after the end (12 months by default, new value); the old one is marked renewed and still covers calls until its end. Cancel needs a reason.
