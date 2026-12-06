# ACC-19 Cost categories and job costing

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- **Cost Centres (CC01)** now has two tabs: Cost Centres and Jobs, and Categories. Centres can be edited and moved under another centre.
- New **Cost Centre Report (CR01)** under Reports, Financial, and **Job Costing (JB01)** under Accounting, Planning.
- Sales invoices and purchase bills have a **Cost Centre / Job** field: it takes all their income or expense lines (goods, services, charges, and tax that becomes cost).
- On a voucher line, give one centre per category separated by commas (for example "Civil, Mehta Tower"); each takes the whole line. A split saved earlier is kept as it was.

## Rules
- **Categories** say what may be allocated: income and expense lines (on by default), and asset and liability lines such as work in progress or advances (off by default).
- A line can be split over centres of several categories. **Within each category** the split must add up to the line amount. The same centre cannot be given twice on a line.
- A centre can be a **job**, with a customer, start date, contract value (before GST) and cost budget.
- **Closing a job** fixes a closing date. Nothing can be booked to the job after that date until it is reopened. A job cannot be closed from a date earlier than an entry already booked to it.
- A cost centre used in entries, or with centres under it, cannot be deleted. A category with centres cannot be deleted. A centre cannot be put under itself.

## Reports
- **Cost Centre Report**: for the period chosen, income, expense and net for every centre of a category. A centre's figures include the centres under it. The report also shows how much of the income and expenses in the books is not allocated in that category. Click a centre to see its ledgers and entries.
- **Job Costing**: figures run from the job's first entry to date and are not limited to one year.
  - Cost = expenses plus asset lines (work in progress) booked to the job.
  - It also shows budget used %, billed against the contract value, amount still to bill, profit and margin.
  - Flags: over budget, 90% or more of the budget used, billed more than the contract value, and a closed job with part of its value not billed.

## Points for the CA panel
- Should a closed job's work in progress be moved to cost of sales automatically when it is closed?
- Is "cost = expense + WIP booked" right for contract accounting (Ind AS 115 / AS 7 percentage-of-completion)? Revenue recognition by stage is not done yet.
- Should allocation be compulsory for some ledgers (Tally's "cost centres are applicable")? It is optional for now.

## Not yet
- Percentage splits on voucher lines in the screen (the API takes any split).
- Cost centres on individual invoice lines (the whole invoice goes to one centre).
- Percentage-of-completion revenue and WIP transfer on closing.
