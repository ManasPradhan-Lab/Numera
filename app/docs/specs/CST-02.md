# CST-02 Plant and product profitability (screen PPF1 Plant and Product Profit, Finance > Costing and MIS)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- For a period, by product, customer, plant (branch on the invoice, else Head office) or channel (the customer's account group).
- Revenue = taxable value of posted sales invoices less credit notes (memo/optional entries left out).
- Cost of goods = base quantity x the item's cost on the sale date (its valuation method; purchase rate where there is no stock history). Services carry nil cost.
- Gross = revenue - cost of goods. Direct expenses (group Direct Expenses and its sub-groups) and indirect expenses (Indirect Expenses) booked in the period are spread by share of revenue, rounding left on the largest row; or not spread (gross only).
- Net and net % for each row; totals.

## Points for the CA panel
- Spreading by revenue is the only basis for now; activity-based bases (machine hours, kg, orders) are not available.
- Stock and purchase accounts are not used here: cost of goods is from stock values, so it can differ from the P&L if purchases and stock are booked differently.
