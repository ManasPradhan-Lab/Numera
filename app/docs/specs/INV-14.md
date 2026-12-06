# INV-14 Inventory-only mode

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Stock only, without accounts
- Company setting **Stock only, without accounts** (IVM1 or Company Settings). When on, every voucher and invoice is refused with a message; stock moves through **goods receipts, delivery challans, stock transfers, stock journals, physical counts and job work**. Stock reports, reorder, expiry, ageing and valuation work as usual.
- Use: a depot, a branch or a godown business that keeps its accounts elsewhere (head office books, or a CA's software). Switching back on allows vouchers again; nothing is lost.

## Godown access per user
- The owner can limit any other user to some godowns (IVM1). That user:
  - sees only those godowns in godown lists;
  - can move stock only in or out of them (any entry that would touch another godown is refused), except the system's own Work in Progress, Rejected Stock and job-worker godowns;
  - sees the stock summary of their godown (the first of theirs unless they pick another of theirs).
- The owner always sees every godown. No godowns ticked = all godowns.

## Points for the CA panel
- When a stock-only branch's goods are later billed by head office, should the branch's delivery challans be matched with head-office invoices (branch transfer under Section 25 if different GSTIN)?

## Not yet
- Menus hiding accounting screens in stock-only mode, and per-branch stock-only (today it is the whole company).
- Godown limits on every stock report (today: godown list and stock summary).
