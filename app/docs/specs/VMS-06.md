# VMS-06 Reverse e-auctions (Vendors › Tenders and Auctions: VEA1 Reverse Auctions; supplier's portal login: Auctions tab)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Auction** (AUC/0001...): items and quantities (the lot), ceiling (the highest lot total accepted), minimum decrement (% or ₹), start and end time (at least 10 minutes apart), auto-extension minutes and the most extensions, and whether bidders may see the lowest price.
- **After a tender**: an auction can follow a tender whose bids are opened. It takes the tender's lines and its qualified bidders (all bidders who bid, for a single-envelope tender). Awarding the auction also closes the tender as awarded.
- **Bidders**: at least two invited suppliers. Blocked suppliers are refused. Bidders can be added until it starts. Publishing needs a start time in the future.
- **Bidding** (supplier side, live):
  - The supplier enters a rate for each line. The lot total is rates × quantities.
  - The first bid must be at or below the ceiling. Each later bid must be at or below the bidder's own last bid less the minimum decrement.
  - The supplier sees a countdown, its rank (L1, L2...) out of the bidders who bid, its own bids, and the most it may bid next. If the buyer allows it, it also sees the lowest bid, never who made it.
  - The screen refreshes every 3 seconds. Bids are taken only between start and end.
- **Ranking**: each bidder's latest bid counts. Lowest total first. An equal total ranks behind the bid made earlier.
- **Auto-extension**: a bid in the last N minutes moves the end to N minutes after that bid, up to the most extensions set. This stops last-second sniping.
- **History**: every bid is kept with its time and who placed it. Bids cannot be changed or deleted, even in the database (trigger).
- **Buyer's board (VEA1)**: ranking with names, saving against the ceiling, bid history, and who has not bid. It refreshes every 3 seconds while live.
- **Award** after the end:
  - L1 by default; another bidder needs a reason.
  - Makes the purchase order at the winner's last rates.
  - Shows the saving against the ceiling.
- **Cancel**: before the award, with a reason the bidders see. Every step goes to the audit trail.

## Tests
tests/vmsauctions.test.ts: vms06.rules, vms06.auction, vms06.tender.
