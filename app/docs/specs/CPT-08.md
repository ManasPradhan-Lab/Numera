# CPT-08 Seller side and module (Sales › Customer Portal)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- **CPI1 Portal Inbox**: customers signed up and active in 30 days, payments in 30 days, and what waits: quotation answers, reorder requests, open disputes, Form 16A to book, differing balances, payments whose receipt did not post, new uploads. Enter opens the screen.
- **CPL1 Portal Activity**: last 500 actions with customer, person, what and reference.
- **CPG1 Portal Settings**: portal open, pay online, quotations, sales orders, disputes, Form 16A on or off; welcome note; gateway (test or Razorpay key id, key secret and webhook secret kept sealed, never shown again); the bank or gateway account money lands in; charges ledger; test charges %; smallest payment; the webhook URL to give the gateway.
- Module **Customer Portal** (customerportal, needs Sales) in the Console: when off, the menu group goes, /api/cportal answers 403 and the customer pages answer 404. In the Trading, Services and Rental sets.
- The private link page of SAL-13 (CPT1, made in PRT1 "Customer Links") stays as it was.
