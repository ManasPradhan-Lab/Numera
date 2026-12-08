# Equipment rental (Rental menu, module key `rental`)

Self-contained so it can be sold alone, in a bundle ("Equipment rental business" preset) or inside the full ERP.

- Code: `server/src/rent/`. `books.ts` is the **only** file that touches the books (customers and suppliers = ledgers, depots = godowns, rent invoices = sales invoices of a "Hire of ..." service item, deposits = receipt/payment/journal vouchers). A standalone edition swaps this file for its own customer list and a connector to the customer's accounts.
- Tables: `rent_*` (migration 700). API: `/api/rent/*` (gated by the module switch). Public pages will use `/api/rent-pub/*` and must call `moduleOn(db, company, 'rental')`; so must scheduler jobs.
- Pure rules in `rent/calc.ts` (cheapest mix of rates, day-wise running hire, bill windows, free stock by day).
- Screens: `web/src/screens/rental.tsx`.
- Plan: RNT-01 items and rates, 02 bookings and availability, 03 deliveries, 04 returns and inspection, 05 deposits, 06 rent billing, 07 dashboard and reports, 08 customer self-service and phone. Benchmark: "Numera rental benchmark.xlsx".
