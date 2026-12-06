# MFG-04 Job work in and out (ITC-04)

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Job work out (JW01): our goods sent to job workers (Section 143 CGST Act)
- **Delivery challan** (JWO/yy-yy/nnnn) to a job worker: items, quantity, type (inputs or capital goods), nature of job work. Goods move by stock transfer to a godown kept for that job worker ("At job worker: name"). They stay our stock at cost; no tax is charged.
- **Receipt back** (JWR/…) against a challan, with the job worker's challan number and date:
  - goods **made** from what was sent: a stock journal uses the sent goods (and waste) at the job worker and brings in the goods made, valued at the cost of what was used plus job charges entered;
  - goods coming back **as sent**: a transfer back to the store; waste or process loss is consumed at the job worker.
- Each challan line shows the balance still with the job worker and the due date: **1 year for inputs, 3 years for capital goods** (Section 143(1)(a),(b)). After that the line is flagged **overdue: deemed supply** on the day sent.
- Cancelling a receipt cancels its stock entries; a challan can be cancelled only after its receipts are cancelled.

## Job work in (JW02): principals' goods with us
- Goods received from a principal (JWI/…) with their challan number and nature of job work. Not our stock: free-text description, unit, quantity, optional value.
- Returns (JWD/…) record what went back and waste; the register shows what is still held.
- Job charges are billed as a normal sales invoice of the service.

## Form GST ITC-04 (IT04)
- Frequency from the previous year's aggregate turnover (setting gst.aato_prev): **annual** (due 25 April) up to ₹5 crore, **half-yearly** above it (due 25 October and 25 April). Rule 45(3).
- **Table 4**: goods sent in the period: job worker GSTIN (or state if unregistered), challan number and date, description, unit, quantity, taxable value (stock cost), inputs or capital goods.
- **Table 5A**: goods received back in the period: original challan, job worker's challan number and date, nature of job work, quantity, losses and wastes.
- Lists challans where the job worker's GSTIN is missing, and goods overdue (to be treated as supply).
- Export: two CSV files in the order of the offline tool's columns.

## Points for the CA panel
- Taxable value on the challan is taken as stock cost (weighted average / FIFO per item). Is that acceptable under Rule 55, or should it be the transaction value of similar goods?
- Tax rates are not yet shown in Table 4 (the item's GST rate would be used). Needed for filing?
- Waste is valued at cost and goes into the cost of the goods made. Should saleable scrap at the job worker be handled as a by-product?

## Not yet
- Table 5B (sent from one job worker to another) and 5C (supplied directly from the job worker's premises).
- Printing the Rule 55 delivery challan and e-way bill for job work movements.
- ITC-04 JSON for the portal; the deemed-supply invoice raised from the overdue list.
