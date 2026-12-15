# TRD-06 Dues, calendar and alerts (Finance › TReDS: Compliance Calendar, Alerts)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against RXIL, M1xchange and Invoicemart platform features, TallyPrime, Zoho Books, KredX and Vayana (see "Numera TReDS benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Buyer dues to the platforms, MSME units to accept by day 45 and registration renewals in the Compliance Calendar; alerts for dues overdue or within 3 days, MSME units past 45 days, units waiting for acceptance, and a company over the buyer-mandate turnover not registered as a buyer
- Calendar items: Pay TReDS (due date, done when paid), Accept supplier unit (invoice + 45 days), Renew registration.
- Buyer mandate: last financial year's sales above the limit (₹250 crore by default, can be changed) and no active buyer registration.

## Built to be sold on its own
All TReDS code is in server/src/trd/ with its own trd_* tables (migration 1500). It reaches the books only through server/src/trd/common.ts (party ledgers and open bills, bank ledgers, journals and payments through the voucher route, last year's sales, the Treasury cash credit rate).

## Not covered yet
- The platforms' own APIs need an agreement with each platform; units, acceptances and bids are typed in (or pasted) from the platform until then.
- GST on platform charges is kept in its own ledger for the CA to confirm input credit.
