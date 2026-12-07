# DMS-03 Scheme claims and settlement (screen SCL1 Scheme Claims)
_Written from the rules as built and tested, 7 Dec 2026. Built from standard practice; to be matched to the earlier Fundflo notes once Manas shares them. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- A target scheme has a code, period, basis (value billed, or quantity of chosen items), who it is for (distributors, dealers, retailers) and slabs. The slab reached pays on the whole achievement: value x % or quantity x rate a unit. Slabs above 25% are refused.
- Achievement is our billing to the dealer in the period (GST-exclusive, less returns, posted entries only). Progress and the gap to the next slab show on SCL1 and on the dealer's link.
- A claim can be made only after the scheme ends, once per dealer and scheme, from the link or in the office (DC/0001). Approve (up to what the slab gives; more needs a note) or reject with a reason.
- Settle posts a journal (financial credit note, no GST adjustment): Dr Dealer Scheme Discounts (indirect expense) / Cr the dealer's ledger, so it reduces what the dealer owes.

## Not covered yet
- GST credit note with tax reversal (only when the discount is agreed before supply and linked to invoices, section 15(3)); TDS on incentives paid as commission.
