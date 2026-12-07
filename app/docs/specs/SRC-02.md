# SRC-02 Quote comparison and award (screen QCS1 Quote Comparison, Purchase > Sourcing)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Side by side for each supplier: rate per line (lowest in bold), basic value = rate x qty, landed = basic + freight + other charges, effective = landed x (1 - credit days x 12% / 365), so longer credit counts in the supplier's favour.
- Ranked L1, L2... on effective cost among suppliers who quoted every line.
- Award to one supplier: a purchase order is made at their quoted rates (delivery date from the longest delivery days; freight and credit noted in the narration), through the normal order rules (approval limits, blocked vendors). Awarding anyone but L1 needs a reason, kept with the RFQ and in the edit log.
- Optional: fix the quoted rates as a rate contract until a date.
- An open RFQ can be cancelled.

## Points for the CA panel
- GST is not compared (rates are before GST, credit assumed available). Freight is not added to the order lines.
