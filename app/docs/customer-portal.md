# Customer portal (CPT-01..08)

Customers' people sign in at `#/customer` (app link `/app/customer/`), separate from the business's users. Staff work in Sales › Customer Portal (CPI1, CPU1, CPO1, CPQ1, CPD1, CPF1, CPB1, CPW1, CPL1, CPG1).

- Server: `server/src/cportal/` (core sign-ins and settings, account, pay + gateway adapter, quotes, docs, disputes, hub). Customer calls are under `/api/cp/` (auth.ts lets them through; core.ts checks the portal session); staff calls are under `/api/cportal/` (module gate).
- Books: only through `cportal/books.ts` (receipts, TDS journal, invoice PDF, orders), so a standalone edition can swap in a connector.
- Gateway: `cportal/gateway.ts`, one shape (createOrder, verify, parse). `test` is built in (signed with a key from SESSION_SECRET); `razorpay` uses the Orders API and the X-Razorpay-Signature webhook at `/api/cp/gateway/<hook key>`. Cashfree or PayU fit the same shape.
- Subscriptions and rentals reuse their private-link portal through the session's own `portal_link` (session = true), passed on by `/api/cp/via/<subs|rent>/...`.
- Disputes hold a bill out of reminders (`routes/reminders.ts`).
- Data: migration `1150_customer_portal.sql` (cp_* tables; it sorts before 115_* on a fresh database, so it refers only to early tables).
- Tests: `tests/cportal.test.ts` (cpt01..cpt08). Benchmark: `scripts/cp-benchmark.py` → "Numera customer portal benchmark.xlsx".
- Demo sign-in: customer@numera.ai (default demo password), linked to the demo company's first customer.
