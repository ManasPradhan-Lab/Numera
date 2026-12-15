# TRD-04 Financing posted without recourse (Finance › TReDS: TRS1 Invoices on TReDS)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against RXIL, M1xchange and Invoicemart platform features, TallyPrime, Zoho Books, KredX and Vayana (see "Numera TReDS benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Accepting a bid posts one journal: designated bank Dr net, Discount on TReDS Dr, TReDS Platform Charges Dr, GST on charges Dr, customer Cr against each invoice in the unit; other bids lapse; the buyer's payment to the financier on the due date marks the unit settled with nothing more to post
- TReDS is without recourse to the MSME seller, so the customer's invoices are closed when the financier pays; there is no contingent liability.
- Discount is a finance cost; GST on platform charges goes to a separate ledger to check for input credit.
- Only an accepted unit can be financed, not after its due date.

## Built to be sold on its own
All TReDS code is in server/src/trd/ with its own trd_* tables (migration 1500). It reaches the books only through server/src/trd/common.ts (party ledgers and open bills, bank ledgers, journals and payments through the voucher route, last year's sales, the Treasury cash credit rate).

## Not covered yet
- The platforms' own APIs need an agreement with each platform; units, acceptances and bids are typed in (or pasted) from the platform until then.
- GST on platform charges is kept in its own ledger for the CA to confirm input credit.
