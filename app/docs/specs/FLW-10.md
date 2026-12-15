# FLW-10 Statements to all customers (month-end, by hand or automatic)
_Written from the rules as built and tested, 15 Dec 2026 (flow research against Tally, Zoho, Busy and Odoo). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- On Statement of Account (SOA1), "Send to All Customers" lists every customer (Sundry Debtors and their sub-groups) with a balance on the last day of the period, with the email address and when a statement was last sent.
- Each customer can be unticked. "Send N Statements" emails each one its own statement PDF for the period through the company mail server. Customers with no email are listed as skipped. Every send is logged in ML02.
- Email Settings (ML01) has "Email a statement of account on the 1st of every month". The first run on or after the 1st, at the reminder hour, sends every customer with a balance and an email a statement from 1 April of the year to the end of the last month. It runs once a month.
- Why: Zoho Books sends statements to many customers at once; month-end follow-up was one customer at a time in Numera.

## Points for the CA panel
- Customers with a credit balance (advances) also get a statement. Should they?
