# LOG-01 Transporters and freight (screens TRN1 Transporters and Freight Rates, FRT1 Freight Bills, Inventory > Logistics)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Transporter: name (unique), transporter id (15-character GSTIN or e-way bill enrolment number, checked for shape), account in the books (supplier ledger), contact, phone, in use.
- Freight rate: transporter, from and to place, vehicle type (blank = any vehicle), per trip or per kg with a minimum charge, valid from / to.
- Rate used for a trip: the transporter's rate to the last drop's place valid on the trip date; a rate for the exact vehicle type comes before one for any vehicle, then the latest; per kg = max(minimum, rate x load weight).
- Item weights: kg per stock unit, used for load weights.
- Freight bill check: transporter, bill number (once per transporter), date, amount before GST, trips covered (only trips of that transporter that have left and are on no other bill). Shows freight as per rates, difference, shortage claims on those trips and the amount payable after claims. Approve if within 1% (or ₹1) of the rates, or with a note; dispute needs a note. The booked purchase bill is found by the transporter's ledger and bill number.
