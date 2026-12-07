# VMS-10 Payables dashboard (Vendors › Payables: VPD1 Payables Dashboard)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it shows (as on a chosen date, default today)
- **We owe**: total owed to suppliers (credit balances of Sundry Creditors), how many suppliers, and advances paid to suppliers shown apart.
- **Overdue** and **ageing by due date**: Not due, 0–30, 31–60, 61–90, 91–180, over 180 days, the same figures as the Payables Ageing report (AP01).
- **Cash needed**: overdue now, then the bills falling due in each of the next four weeks. A button opens Payment Runs (VMS-07).
- **DPO** (days payable outstanding) = what we owe ÷ net purchases of the last 365 days × 365. Net purchases = supplier credits on purchase bills less debit notes. Not shown when there are no purchases.
- **Purchases and payments by month**: last 6 months, from the suppliers' own ledger lines.
- **Top 10 suppliers by spend** (12 months), with share of spend, what we owe each and overdue.
- **Spend by category**: by the categories a supplier is approved in (VMS-02). A supplier in more than one category is split equally; others show as "No category".
- **MSME bills (45-day rule)**: micro and small suppliers' bills past their agreed or 45-day date, and those due in 7 days (same rules as MSME Payments, MSM1; traders are outside the rule).
- **Payment holds**: number and amount of bills on hold (VMS-04).
- **Received, not yet billed (GRNI)**: for each PO line, quantity received on GRNs less quantity billed (bills made from the PO or from its GRNs), valued at the PO rate after discount, before GST. For a month-end provision.
- **Billed before receipt**: the reverse, billed more than received.
- **Waiting for you**: supplier applications, supplier invoices to book, held bills, payment runs to approve, early-payment requests, corrective actions to check and overdue ones, each with a link.
- Everything exports to Excel (CSV).

## Not in this version
- Drill-down from a figure to its bills (open AP01 or MSM1 for that); targets for DPO.
