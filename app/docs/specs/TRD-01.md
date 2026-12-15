# TRD-01 Platforms and parties (Finance › TReDS: TRP1 TReDS Platforms and Parties)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against RXIL, M1xchange and Invoicemart platform features, TallyPrime, Zoho Books, KredX and Vayana (see "Numera TReDS benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- TReDS registrations on RXIL, M1xchange, Invoicemart, C2treds and DTX as seller, buyer or both, with registration number, designated bank, charges per unit (% with a minimum), annual fee and renewal; customers and suppliers on each platform with their code, limit and longest credit days
- A registration per platform: seller (MSME), buyer or both; a customer can only be added on a platform where the company sells, a supplier where it buys.
- Charges per unit as a % of the amount with a minimum, plus GST (18% unless changed); annual fee and renewal date go to the Compliance Calendar.
- Each party: code on the platform, limit (live units cannot go over it) and longest credit days (a unit's due date cannot be later).
- Ledgers for discount, charges, GST on charges and TReDS dues can be chosen; left blank Numera makes its own.

## Built to be sold on its own
All TReDS code is in server/src/trd/ with its own trd_* tables (migration 1500). It reaches the books only through server/src/trd/common.ts (party ledgers and open bills, bank ledgers, journals and payments through the voucher route, last year's sales, the Treasury cash credit rate).

## Not covered yet
- The platforms' own APIs need an agreement with each platform; units, acceptances and bids are typed in (or pasted) from the platform until then.
- GST on platform charges is kept in its own ledger for the CA to confirm input credit.
