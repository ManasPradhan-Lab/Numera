# SUB-09 Customer self-service and sign-up pages (Sales › Subscriptions: SSR1 Self-service Requests, SSG1 Sign-up Pages; customer pages CPT1, SSP1)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel._

- **On the customer portal** (the private link from Sales › Customer Portal, PRT1) the customer also sees their subscriptions: plans and quantities, amount a period before GST, next bill date, term, recent usage, and their requests.
- The customer can ask to **change plan or quantity** (from the next period or at renewal, only plans billed on the same cycle), **pause**, **resume** or **cancel** (at the end of the period or term, with a reason). One request at a time per subscription; a pending request can be withdrawn.
- The team sees requests in SSR1 and **applies** them through the same rules as SUB1 (part-period bills and credit notes only if the team chooses "now"), or **replies no** with a reason the customer sees. Agreed prices of plans kept are carried over.
- Setting: **apply safe requests on their own** (anything that does not touch a billed period). If it cannot be applied, it stays waiting with the reason.
- Setting: **show subscriptions on the customer portal** (off hides them). The public routes answer only when the Subscriptions module is on for the company.
- **Sign-up pages** (SSG1): a public link `/#/subscribe/<key>` offering chosen plans (not add-ons) with GST rate, free trial and setup fee. The customer gives business name, GSTIN (checked, including the check character) or state, e-mail, mobile, PIN and address, and accepts the terms if any.
- Each sign-up waits for the team to **make the subscription** (finds the customer by GSTIN or name, else creates the ledger under Sundry Debtors with the contact details) or is made **straight away** when the page says so. The plan's free trial applies. A hidden bot trap and a limit of 30 sign-ups an hour per page.
- Not in this version: online card or UPI payment at sign-up (no payment gateway), customer log-in with password (the private link is used).
