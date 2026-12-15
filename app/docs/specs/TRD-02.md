# TRD-02 Factoring units from open invoices (Finance › TReDS: TRS1 Invoices on TReDS)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against RXIL, M1xchange and Invoicemart platform features, TallyPrime, Zoho Books, KredX and Vayana (see "Numera TReDS benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Factoring units made from a customer's open bill-wise invoices (whole or part), checked against open amounts, other live units, the party's limit and longest days; numbered FU/0001; draft, uploaded with the platform's unit id, accepted, rejected with a reason, expired or cancelled; drafts can be deleted
- Only open bills of the customer that are not already in a draft, uploaded or accepted unit can be chosen; part of a bill can go in.
- The due date is the latest due date of the bills unless given, and cannot be more than the party's longest days after the invoice.
- Moves allowed: draft to uploaded (the platform's unit id is needed) or cancelled; uploaded to accepted, rejected (reason needed) or cancelled; accepted to financed, expired or cancelled; financed to settled.
- Rejecting, expiring or cancelling lapses open bids.

## Built to be sold on its own
All TReDS code is in server/src/trd/ with its own trd_* tables (migration 1500). It reaches the books only through server/src/trd/common.ts (party ledgers and open bills, bank ledgers, journals and payments through the voucher route, last year's sales, the Treasury cash credit rate).

## Not covered yet
- The platforms' own APIs need an agreement with each platform; units, acceptances and bids are typed in (or pasted) from the platform until then.
- GST on platform charges is kept in its own ledger for the CA to confirm input credit.
