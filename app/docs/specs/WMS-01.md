# WMS-01 Put-away and pick lists (screens PUT1 Put-away, PCK1 Pick Lists, Inventory > Warehouse)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Bins inside a godown: code (one at a time, or aisles x racks x levels giving A-01-1 ...), zone, kind (rack, floor, bulk, cold, quarantine), capacity in units (blank = no limit), in use. A bin holding stock cannot be taken out of use or given a capacity below what it holds.
- Bin quantities are a sub-ledger of the godown's stock (the books keep stock by godown). Per item: in godown, in bins, billed but not yet picked, picked for orders not yet billed, to put away (stock not in a bin) and binned beyond stock (went out without a pick list).
- Put away: item, bin, quantity; not more than is waiting; not beyond a bin's room. Move between bins of the same godown. Take off a bin: only what is binned beyond stock.
- Pick list PL/0001 onwards for an open approved sales order or a posted sales invoice (not one billed from an order), one live pick list per document. Bins suggested oldest put-away first; short where bins do not hold enough.
- Confirm pick: as suggested or the bins actually used; a bin cannot give more than it holds; picking more than needed is refused; a short pick needs a note. Cancel needs a reason and puts picked goods back in their bins.
