# MFG-03 Work in progress

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Each company gets one **Work in Progress** godown (made the first time it is needed). It never becomes the default godown for purchases, sales, opening stock or stock journals.
- On a production order (PRD1), **Issue to WIP** moves the materials still to issue (BOM quantity for the pending output, with wastage, less what is already in WIP) from the store to the WIP godown. It is a stock transfer tagged with the order.
- **Make from WIP** records production: a stock journal against the order that uses from WIP the BOM quantity for the quantity made (capped at what is in WIP), or **everything left in WIP** when the order is completed. Scrap and by-products come in at their set rate as in MFG-02. Labour and overheads can be added.
- **Return to Store** moves unused material back (all, or chosen lines; never more than is in WIP for that order).
- **WIP register (WIP1)**: per order, the materials in WIP on a date, valued at the stock rate, with the age of the order. Orders closed or cancelled with material still in WIP are flagged "return to store"; orders open over 30 days are flagged. The total ties to the stock value of the WIP godown; any difference is shown as stock moved there by a plain transfer.

## Accounting
- Issues and returns are transfers between godowns, so the value stays in closing stock and the balance sheet does not move. Inventory in the WIP godown is part of "Stock-in-trade / Raw materials" until production uses it.
- Production values the goods made at the cost of the material used plus labour and overheads, less scrap at its set rate (same as MFG-01/02).

## Points for the CA panel
- Schedule III asks for inventories to be shown as raw materials, work-in-progress, finished goods and stock-in-trade. Here WIP is materials issued at their stock cost; labour and overheads are added only when the goods are made. Is that enough for the balance sheet note, or should conversion cost already spent be held in WIP too?
- Over-issued material is all used on completion (treated as normal loss in the finished cost). Should excess usage instead be shown as abnormal loss?

## Not yet
- Splitting closing stock into raw materials / WIP / finished goods on the balance sheet note.
- Labour and overhead absorbed into WIP before completion; stage-wise (routing) WIP.
- Batch choice on issue (FIFO batches are taken).
