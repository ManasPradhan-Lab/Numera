# TRD-03 Financier bids and the best one (Finance › TReDS: TRS1 Invoices on TReDS)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against RXIL, M1xchange and Invoicemart platform features, TallyPrime, Zoho Books, KredX and Vayana (see "Numera TReDS benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Bids on accepted units with financier, rate, fee and validity; each bid's discount (actual days / 365) and cost; the cheapest live bid with net money after platform charges and GST, effective rate a year, and the saving or extra cost against drawing the cash credit for the same days
- Discount = amount × rate × days to due ÷ 365; cost = discount + financier fee.
- Bids past their validity or withdrawn are left out; the lowest cost wins (lower rate on a tie).
- Net = amount − cost − platform charges − GST on charges; effective rate = cost ÷ net × 365 ÷ days.
- Against cash credit: interest at the Treasury cash credit / overdraft rate for the same amount and days, less the TReDS cost.

## Built to be sold on its own
All TReDS code is in server/src/trd/ with its own trd_* tables (migration 1500). It reaches the books only through server/src/trd/common.ts (party ledgers and open bills, bank ledgers, journals and payments through the voucher route, last year's sales, the Treasury cash credit rate).

## Not covered yet
- The platforms' own APIs need an agreement with each platform; units, acceptances and bids are typed in (or pasted) from the platform until then.
- GST on platform charges is kept in its own ledger for the CA to confirm input credit.
