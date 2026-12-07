# VMS-05 Tenders (Vendors › Tenders and Auctions: VTN1 Tenders; supplier's portal login: Tenders tab)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Tender** (TND/0001...): title, scope, items with quantity and specification, terms, closing date and time for bids, opening time (not before closing), EMD amount, and how many people must open it (1, 2 or 3).
  - **Single envelope:** price only.
  - **Two-envelope:** technical criteria are answered first. Prices are opened only for bidders who are technically qualified. Needs at least one criterion.
- **Bidders**: suppliers invited by name, and on publishing, all suppliers approved for a chosen category (Approved Vendor List, VMS-02). Blocked suppliers are left out. A draft can be changed; once published it changes only through a corrigendum. Publishing needs the closing time at least an hour away.
- **EMD (bid security)**:
  - Micro and small enterprises (Udyam) are exempt, as in public procurement.
  - Others give the UTR or DD number with the bid.
  - Accounts marks the EMD received. Later it is refunded, forfeited (reason needed) or adjusted.
  - In a two-envelope tender a bidder cannot be qualified until its EMD is received. The winner's EMD cannot be marked refunded straight after the award: mark it adjusted, or refunded later.
- **Questions and corrigenda**:
  - Bidders ask questions until bids close. The answer goes to every bidder, without the asker's name.
  - A corrigendum goes to every bidder, and can move the closing time. The opening time moves by the same amount.
- **Sealed bid (supplier side)**:
  - The supplier answers the criteria, attaches a PDF, and gives a rate and delivery days for each line, plus freight, credit days, how long the price is valid, and the EMD reference.
  - It gets a receipt: SHA-256 of the bid and the time.
  - It can replace or withdraw its bid, or decline, until bids close. Nothing is accepted after the closing time.
- **Opening**:
  - Before the opening time, the buyer sees only who has bid and when.
  - From the opening time, each opener clicks Open. The envelope opens when the set number of different people have done so. Who opened and when is recorded.
  - Two-envelope: technical bids open first. Each bidder is marked qualified, or disqualified with a reason the bidder sees. Prices are opened only when every bidder has been evaluated.
- **Comparison**: the same as RFQs (SRC-02).
  - Landed cost = rates × quantity + freight + other charges.
  - "After credit" takes away 12% a year for the credit days offered.
  - Bids that quote every line are ranked L1, L2, ...
- **Award**:
  - Goes to a bidder whose price bid was opened. A reason is needed if it is not L1. The EMD must be received or exempt, and the price must still be valid.
  - Makes the purchase order (Numera's PO rules and approval apply), with the due date from the longest delivery days.
  - Lists the other bidders whose EMD should be refunded.
- **Supplier's view**: its own bid only, never others' prices; its result (awarded, not awarded, not qualified with the reason, cancelled).
- **Cancel**: any time before the award, with a reason the bidders see.
- Every step goes to the audit trail.

## Not covered yet
- Sealing is by the application: bids are kept in the database and never sent to the buyer's screens before opening. They are not encrypted with the openers' keys (DSC-based encryption as on the GeM/CPPP portals).
- Tenders open to the public (suppliers not yet registered) go through supplier registration (VMS-01) first.

## Tests
tests/vmstenders.test.ts: vms05.rules, vms05.tender, vms05.single.
