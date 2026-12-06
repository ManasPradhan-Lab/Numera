# PLT-05 Dashboard

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- The Home screen is now the business dashboard for the open company, for the current financial year up to today. Every figure opens the report it comes from.
- **Sales this month**: revenue from operations (sales ledgers, less credit notes) from the 1st to today, compared with last month up to the same day, so a part month is compared with a like part month.
- **Sales this year** and **Purchases**: the same, from the start of the financial year. Purchases are the purchase ledgers less debit notes.
- **Profit this year** and **Gross profit**: the same figures as the Profit and Loss report for the year to date (closing stock from the stock ledger).
- **Cash and bank**: closing balance of every cash and bank ledger today, also listed one by one.
- **Customers owe** and **We owe suppliers**: the Receivables and Payables Ageing totals by due date, with the overdue part, and an ageing bar for each (Not due, 0–30, 31–60, 61–90, 91–180, over 180 days).
- **Stock value**: the Stock Summary value today, number of items, and items below reorder level.
- **Money in and out**: receipts into and payments out of cash and bank in the year, leaving out transfers between them (contra).
- **Sales and purchases by month**: a bar chart for each month of the year so far, with a table view that also shows money in and out.
- **Top customers** (by sales before GST, net of credit notes, with their share) and **top items** (quantity and value sold before GST).
- Only posted vouchers count: drafts, cancelled and optional vouchers are left out. Receivables, payables, stock and profit are read with the user's own access, so a role that cannot open those reports sees a dash.

## Points for the CA panel
- Should "Sales" on the dashboard include other operating revenue (scrap sales, service charges), or only sales of goods and services?
- Is "last month to the same day" the right comparison, or would last year's same month be more useful?

## Not yet
- Choosing the period and the tiles shown, per user.
- Dashboards by branch, godown or salesperson.
- GST payable this month and cash forecast tiles.
