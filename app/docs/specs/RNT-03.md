# RNT-03 Deliveries to site (Rental › Operations: RDL1 Deliveries to Site)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **To Send** lists confirmed and running bookings with what is still to go, and marks those whose start date has come.
- **Delivery challan** (RDC/0001…), owner, accountant or sales. It can be made only:
  - for a confirmed or running booking;
  - dated within the hire (to send earlier, change the booking's start date; to send after the end, extend the hire first).
- Each challan records the vehicle, driver, e-way bill number (12 digits), transport charge, who received the goods and a note.
- **Numbered units** are picked one by one from the free units of that item. A unit in repair, retired, already on hire, or a hired-in unit past its return date is refused. The hour meter is noted when the unit goes out, and the unit shows as on hire on the Units Board.
- **Counted stock** goes by quantity, in one go or in parts. The total out can never be more than booked.
- The first challan makes the booking **On Hire**. Rent runs from the day each lot goes out (RNT-06).
- **Print**: the challan shows our GSTIN, the hirer, the site, items with SAC, unit and serial numbers, quantities and the value of the goods (replacement value). It states that the goods remain ours and are sent on hire till the end date.

## GST and e-way bill
- Goods sent for hire are not sold. A delivery challan is used (CGST Rules, rule 55, for movement other than by way of supply), and no tax invoice is raised for the goods. Rent is invoiced as a service (RNT-06).
- An e-way bill is needed when the value of the goods moved is over ₹50,000. The challan warns when the value is over that and no e-way bill number is given.

## Tests
tests/rent.test.ts: rnt03.flow.
