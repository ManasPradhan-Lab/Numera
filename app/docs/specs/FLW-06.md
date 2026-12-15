# FLW-06 Settle oldest bills first (RV01 Receipt, PV01 Payment)
_Written from the rules as built and tested, 15 Dec 2026 (flow research against Tally, Zoho, Busy and Odoo). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- On a bill-wise party line of a receipt or payment, the bill type "Oldest bills first" takes one amount and, when saved, splits it over the party's pending bills from the oldest bill date: a credit (money received from a customer) settles receivable bills, a debit (money paid to a supplier) settles payable bills. Each bill gets an "Against" reference for the part it takes; whatever is left over is kept "On account".
- The line shows beforehand which bills will be settled and what stays on account.
- Only for a single rupee amount on the line (not for foreign-currency lines or lines already split by hand).
- API: a bill `{ ref_type: 'fifo', amount }` on POST/PUT /api/vouchers is expanded by the server (`oldestFirst` in routes/vouchers.ts).
- Why: one cheque or NEFT often pays several invoices; Zoho applies a payment across invoices and Tally offers bill-wise auto allocation. Before this, the user needed one voucher line per bill.

## Points for the CA panel
- Oldest is by bill date, not due date. Should disputed bills be skipped?
