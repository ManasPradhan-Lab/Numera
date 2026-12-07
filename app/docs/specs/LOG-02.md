# LOG-02 Dispatch planning (screen DSP1 Dispatch Planning, Inventory > Logistics)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Not yet sent: posted sales invoices with goods and delivery challans of the last 30 days that are on no live trip, with place (customer's city, else state), weight (quantity x factor x item kg), value and whether an e-way bill is made; totals by place.
- Plan a trip DL/0001 onwards: date, transporter, vehicle type, capacity, vehicle number, driver, documents in drop order. Refused if a document is on another trip, chosen twice, or the load is over the capacity. Freight expected from the rates. Warnings: consignment over the e-way bill limit (setting gst.eway_limit) without an e-way bill, items without weight, no freight rate.
- A planned trip can be changed. Vehicle Left needs the transporter, a valid vehicle number (like MH12AB1234) and the LR number, and refuses while e-way bills are missing unless overridden.
- Cancel needs a reason; not once any delivery is confirmed or the trip is on a freight bill.
