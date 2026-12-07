# SRC-01 Requests for quotation (screen RFQ1 Requests for Quotation, Purchase > Sourcing)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- RFQ: number RFQ/0001 onwards, date, quotes wanted by (not before the date), title, items with quantity and specification, terms for suppliers, and the suppliers asked (suppliers or parties marked supplier; a blocked vendor is refused).
- Each supplier gets a private link (#/rfq/<token>, no sign-in). The page shows the items, terms and closing date; the supplier enters a rate and delivery days for each line (blank = cannot supply), freight, other charges, credit days, validity and remarks, or declines. The quote can be changed until the closing date; after it, or once the RFQ is awarded or cancelled, quotes are refused.
- Staff can enter a quote received by mail or phone (marked "entered by us"), add another supplier, or make a new link (the old one stops working). Link views are counted.
- Only the hash of each link is stored.
