# INV-13 Rejections and tracking numbers

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- RIN1 Rejection In: goods a customer sends back from a delivery challan before the challan is invoiced. Numbered RIN/YY-YY/0001.
- ROU1 Rejection Out: goods sent back to a supplier from a goods receipt note (GRN) before the bill is entered. Numbered ROUT/YY-YY/0001.
- Every line must be picked from a line of an open challan or GRN of the same party, for the same item, and not more than is still pending on that line. A reason is required.
- Rejection in brings the goods back into stock (into the challan's godown unless another is chosen) at the item's cost. Rejection out takes them out of stock at the GRN rate, so the value received comes back out; it cannot take stock below nil.
- The challan or GRN's pending quantity goes down by the rejected quantity, so the invoice or bill can only take what was kept. When everything is invoiced or rejected the challan or GRN shows Completed.
- No accounting entry is posted: nothing was invoiced or billed for these goods. Once an invoice or bill exists, a sales or purchase return (credit or debit note) is used instead.
- A challan or GRN with a live rejection cannot be cancelled. Cancelling a rejection reverses its stock and gives the pending quantity back. Batch and serial items follow the same rules as on challans and GRNs.
- Tracking: the challan and GRN view (OV01) lists every invoice, bill and rejection made from it; each line shows its source document.
- Weighted average cost treats goods sent back to a supplier as a reduction of goods received (quantity and value). FIFO takes them off the receipts just before them.

## Points for the CA panel
- Goods sent back on a rejection out move under a delivery challan (Rule 55 of the CGST Rules). Should Numera print the rejection out as a delivery challan with that heading, and should it raise an e-way bill above ₹50,000?
- Should a rejection out after the bill is entered be allowed, posting a debit note automatically, instead of asking for a purchase return?

## Not yet
Quality inspection before acceptance (accept / reject at GRN time), a rejected-goods godown set by default, e-way bill for goods returned.
