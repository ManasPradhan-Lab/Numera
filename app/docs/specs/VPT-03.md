# VPT-03 Bills, payments and balance confirmation (screen BCF1; supplier Bills, Payments, Statement tabs)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- The supplier sends an invoice (number, date, total, PDF or photo up to 5 MB); it appears in VUP1 Bills from Vendors to be booked. The same number cannot be sent twice unless rejected.
- Bills booked to the supplier (purchase invoices and journals crediting the supplier, last 400 days) show the amount, TDS deducted on that bill, paid, pending, due date and status (due, part paid, overdue, paid).
- Due date: the bill's own due date; else for a micro or small enterprise (MSMED Act s.15) the agreed credit days but never more than 45 days, or 15 days with no agreement; else the credit days.
- Payments show the amount, bank UTR and mode when paid through e-payments, and a remittance advice: the bills settled with the amount and each bill's TDS, plus any amount on account.
- Statement for any period from the supplier's side: billed, paid/adjusted and running balance (what we owe them).
- The buyer asks for a balance confirmation as on a date (all suppliers on the portal or chosen ones). The supplier confirms, or gives their figure and what makes the difference; BCF1 shows our figure, theirs and the difference.

## Not covered yet
- Form 16A download on the portal; interest on late payment to MSMEs (s.16) shown to the supplier.
