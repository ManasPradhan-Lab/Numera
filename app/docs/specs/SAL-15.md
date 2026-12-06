# SAL-15 Collections dashboard

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- CD01 Collections shows, on any date: total receivable from customers (Sundry Debtors), the overdue part and its share, days sales outstanding (receivable ÷ average daily credit sales of the last 90 days), money collected this month, in the last 30 days and the change on the 30 days before.
- Ageing by due date: not due (including bills due today), 0-30, 31-60, 61-90, 91-180 and over 180 days overdue. A bill due today is not overdue; this also changed the Receivables and Payables Ageing reports (AR01, AP01) so all three agree.
- Customers list: balance, overdue, oldest overdue days, last follow-up from Payment Reminders (RM01) with its next date, open promise, and what to do: "Follow up" when overdue and no follow-up is set for a later date, "Promise due" when a promised date is today.
- Promises to pay: amount and pay-by date noted against a customer. Kept, part kept or broken is worked out from receipts actually entered between the promise and its date (receipts, contras and journals crediting the customer), never typed. The dashboard shows what is promised for the next 7 days, open promises, promises broken in the last 30 days and the share kept.

## Points for the CA panel
- DSO uses credit sales posted to customers in the last 90 days, GST included, against the receivable including GST. Is that the basis you use?

## Not yet
Collections by salesman, expected cash-in by week (from due dates and promises), customer risk scores.
