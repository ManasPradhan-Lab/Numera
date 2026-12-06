# INV-04 Batch and expiry

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- Switched on per item ("Batches and expiry" on IT01). Stock of such an item is held per batch and godown.
- Goods coming in (opening stock, purchase bill, GRN, excess on a count) need a batch number; manufacturing and expiry dates are optional. A batch number keeps its dates: the same number with another expiry is refused.
- Goods going out (sale, challan, purchase return, transfer, shortage on a count) take the batch chosen, or else the earliest-expiring batches first (FEFO), split across batches if needed. An expired batch is not sold or sent on a challan; choosing one is refused.
- A batch item cannot go below nil in a batch, even when negative stock is allowed for other items.
- A sales return goes back into the batches the sale took (earliest expiry first); a purchase return goes out of the batch that came in on the bill. Transfers keep the batch.
- The invoice print shows the batch and expiry of each line. EX02 Expiry lists batches with stock that have expired or expire within N days, at cost.
- Valuation stays item-wise (weighted average, FIFO…); batches track quantity and dates.

## Points for the CA panel
- Expired stock is still valued at cost in closing stock. Should Numera suggest writing it down to net realisable value (AS 2 / Ind AS 2) at year end?

## Not yet
Batch-wise rates and MRP, batch on the count sheet, recall list by batch (which customers got batch X).
