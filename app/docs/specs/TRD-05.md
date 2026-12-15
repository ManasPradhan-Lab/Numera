# TRD-05 Supplier units: accept and pay (Finance › TReDS: TRB1 Supplier Units to Pay)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against RXIL, M1xchange and Invoicemart platform features, TallyPrime, Zoho Books, KredX and Vayana (see "Numera TReDS benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Units our suppliers raised on us (FB/0001) from their open bills; acceptance tracked against the MSME 45-day limit; when financed, the supplier's bills move to TReDS Dues Payable by journal; on the due date a payment from the designated bank clears the dues with any platform charges and GST, late days shown
- A micro or small supplier must be paid within 45 days of acceptance of goods (MSMED Act section 15; income-tax 43B(h)); days left or days past are shown until we accept.
- Financed: journal supplier Dr against each bill, TReDS Dues Payable Cr.
- Paid: payment TReDS Dues Payable Dr (and charges, GST) from the designated bank; a missed TReDS due is reported as a default, so it is flagged.

## Built to be sold on its own
All TReDS code is in server/src/trd/ with its own trd_* tables (migration 1500). It reaches the books only through server/src/trd/common.ts (party ledgers and open bills, bank ledgers, journals and payments through the voucher route, last year's sales, the Treasury cash credit rate).

## Not covered yet
- The platforms' own APIs need an agreement with each platform; units, acceptances and bids are typed in (or pasted) from the platform until then.
- GST on platform charges is kept in its own ledger for the CA to confirm input credit.
