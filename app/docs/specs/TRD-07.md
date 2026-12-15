# TRD-07 TReDS dashboard and invoices worth discounting (Finance › TReDS: TRD1 TReDS Dashboard)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against RXIL, M1xchange and Invoicemart platform features, TallyPrime, Zoho Books, KredX and Vayana (see "Numera TReDS benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Money awaiting acceptance and open for bids, discounted this year, cost, effective rate and saving against the cash credit; dues to platforms and supplier units waiting; open invoices of customers on TReDS with 15 days or more to run, with estimated cost and the cash credit comparison
- Suggestions: invoices of customers registered on an active platform, not already in a unit, 15 days or more to due, largest amount × days first.
- Estimated at the company's average TReDS rate this year (9% until a unit is financed) plus platform charges and GST.

## Built to be sold on its own
All TReDS code is in server/src/trd/ with its own trd_* tables (migration 1500). It reaches the books only through server/src/trd/common.ts (party ledgers and open bills, bank ledgers, journals and payments through the voucher route, last year's sales, the Treasury cash credit rate).

## Not covered yet
- The platforms' own APIs need an agreement with each platform; units, acceptances and bids are typed in (or pasted) from the platform until then.
- GST on platform charges is kept in its own ledger for the CA to confirm input credit.
