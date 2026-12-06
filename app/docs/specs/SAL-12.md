# SAL-12 Salesman, beat and commission

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- New screen **Salesmen and Beats (SM01)** under Sales, Masters, with four tabs: Salesmen, Beats, Day Plan and Commission.
- Sales invoices have a **Salesman** field. "From customer or beat" is the default; a salesman or "None" can be chosen instead.

## Rules
- A **salesman** has a commission rate (0 to 50%), paid on either:
  - **sales less returns**: taxable value of invoices dated in the period, less sales returns in the period against their invoices; or
  - **money collected**: amounts set against the salesman's invoices in the period, excluding returns, counted before GST in proportion to each invoice.
- A **beat** is a route: a salesman, the weekdays it is visited, and its customers. A customer is on one beat at a time.
- A customer's salesman is the one set on the customer; if none is set, it is the salesman of the customer's beat. The invoice stores the salesman at the time of billing, so later changes to beats do not move old sales.
- **Day Plan** lists the beats visited on the chosen date, with each customer's balance owed, city, phone and last bill date.
- **Posting commission** makes a journal on the last day of the period:
  - Dr "Sales Commission" under Indirect Expenses.
  - Cr "<salesman> (Commission)" under Sundry Creditors.
  - Ledgers that do not exist yet are made.
  - The same salesman cannot be posted twice for overlapping periods, unless the earlier journal is cancelled.

## Points for the CA panel
- Should commission to agents show TDS (section 393, old 194H, 2% above ₹20,000 a year)? It is not deducted yet. Pay it through a payment voucher, where TDS can be applied.
- Is commission on collections before GST the right base, or do you want it on the amount received with GST?
- Should slabs or targets (e.g. 1% up to ₹5 lakh, 2% above) be added?

## Not yet
- Slab or target-based commission, and commission by item or item group.
- A mobile beat app for salesmen (order taking on the visit): planned with the mobile app.
- TDS on commission at posting.
