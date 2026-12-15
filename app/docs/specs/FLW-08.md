# FLW-08 Statement of Account (SOA1), printed, as PDF, by email or WhatsApp
_Written from the rules as built and tested, 15 Dec 2026 (flow research against Tally, Zoho, Busy and Odoo). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Reports › Outstanding › Statement of Account (SOA1): choose a customer or supplier and a period.
- Shows the opening balance, every invoice, receipt, payment, credit and debit note with its number and the party's reference (order or bill number), the running balance, totals and the closing balance with "due from you", "due from us" or "in your favour".
- Below it, the bills still open with their dates, due dates and days overdue, and a line asking the party to report differences within 15 days.
- Print (company letterhead, page numbers), Download PDF, and Email or WhatsApp (Alt+M): the email goes through the company's mail server (ML01) with the statement PDF attached and is logged in the sent log (ML02); WhatsApp opens a message with the balances and is logged too.
- Ledgers that are not customers or suppliers are refused. Figures are those of the Ledger report (LR01).
- Why: Zoho Books sends statements by email; Tally prints them; Numera had neither.

## Points for the CA panel
- Should the statement also carry the closing balance confirmation format used at year end (balance confirmation for audit)?
