# CRM-04 Customer 360 (screen ACC1 Customer 360)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel._

## What it does
- The list shows every customer (a ledger under Sundry Debtors, or marked customer or both) with:
  - the salesman;
  - sales this financial year (invoices before GST, less credit notes, posted only);
  - the last invoice date and the days since;
  - the balance (opening balance plus posted entries);
  - open tasks.
- Health comes from the days since the last invoice: active (60 days or fewer), slowing (61 to 120), dormant (over 120), or no invoice yet. The list can be filtered by health and searched by name or GSTIN.
- One page per customer shows:
  - sales by month for the last 12 months, and top items;
  - what they owe, and how much is overdue (from the bill's due date, else the credit days);
  - open quotations and sales orders, and their leads;
  - the people to talk to (designation, phone, e-mail, birthday; one main contact);
  - open tasks;
  - one history that merges account notes with the activities of their leads.
- Birthdays of contacts in the next 14 days are available for greetings.

## Not covered yet
- Customer segments (RFM), and a credit-risk score.
