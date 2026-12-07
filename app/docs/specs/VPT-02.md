# VPT-02 Order acceptance and dispatch notices (screens VPO1, ASN1; supplier Orders tab)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Approved purchase orders of the last year are shown with each line's ordered, received and in-transit quantity.
- The supplier accepts an open order with the date they promise to deliver by (today or later), or declines it with a reason. The answer can be changed until goods are on the way.
- A dispatch notice (ASN/0001) gives the dispatch date (today or the last 30 days), expected arrival, invoice number, vehicle, transporter, LR and e-way bill (12 digits), and the quantity per line. It cannot exceed what is still to come: ordered - received - on notices still in transit. A notice not yet received can be cancelled.
- On ASN1 the buyer receives a notice with the quantities actually received (and godown): a goods receipt is made against the purchase order, quantities capped at what is still pending on the order.

## Not covered yet
- Partial receipt leaving the rest of a notice open (the remainder can be sent on a new notice); barcode labels for packages.
