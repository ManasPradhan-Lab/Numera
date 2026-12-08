# Subscriptions and recurring billing (Sales › Subscriptions)

Manas, 8 Dec 2026: each new module must sell on its own, in bundles or inside the full ERP, and be benchmarked against good products.
Benchmark: `Numera subscriptions benchmark.xlsx` (52 features vs Zoho Billing, Chargebee, Odoo Subscriptions, Razorpay Subscriptions, Stripe Billing, Tally Prime).

## How the code is kept separable
- Server code: `server/src/subs/` only. `index.ts` registers it with one call.
- Own tables: `sub_*` (migrations 800-849).
- **Only `server/src/subs/books.ts` talks to the books** (customers, service items, sales invoices, credit notes, open bills). A standalone edition swaps this file for a light customer/item master and a connector to the customer's own accounting.
- `server/src/subs/calc.ts` holds the pricing and period arithmetic (pure, unit tested).
- Screens: `web/src/screens/subs.tsx`; they call only `/api/subs/*`.

## Plan
| ID | Feature | Status |
|---|---|---|
| SUB-01 | Plans, add-ons, coupons | built |
| SUB-02 | Subscriptions and contracts (trial, pause, cancel, renewal) | built |
| SUB-03 | Recurring billing runs (preview, hourly) | built |
| SUB-04 | Plan changes with proration and credit notes | built |
| SUB-05 | Usage and meter billing | built |
| SUB-06 | Renewal worklist, reminders, renewal quotes | built |
| SUB-07 | UPI Autopay / e-NACH mandate register, dunning | built |
| SUB-08 | Revenue recognition (deferred revenue, Ind AS 115) | built |
| SUB-09 | Customer self-service and sign-up page | built |
| SUB-10 | MRR, ARR, churn and retention analytics | built |
