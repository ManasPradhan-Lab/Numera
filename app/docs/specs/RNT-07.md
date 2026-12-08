# RNT-07 Rental dashboard and reports (Rental › Reports: RDB1, ROR1, RUT1)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

All three screens are read-only. They are worked out from the challans and return notes, the units board and the rent bills.

## RDB1 Rental Dashboard
- **Units on hire**: units out of the fleet (retired units are left out), as a % today and over the last 30 days.
- **Bookings**: on hire, and confirmed or on hold.
- **Rent to bill**: what a bill run up to today would make.
- **Billed this month**: by invoice date, before GST.
- **Deposits held**.
- **Lists to act on** (Enter opens the screen that deals with each):
  - late returns (goods out past the agreed end date, with days late);
  - due back in 7 days;
  - to send out in 7 days;
  - hired-in units to send back to their supplier by their return date (past dates are shown in red);
  - units in repair;
  - counted stock on hire against the quantity owned.
- **Rent billed by month**: the last 6 months.

## ROR1 On-Rent Register
- Material at each customer's site on a chosen date (today or earlier): quantity and unit numbers out, out since, days on site, agreed end, days late and replacement value.
- Goods returned on the date count as back.
- Grouped by customer and site. It can be filtered by customer, or to late hires only.
- Exports to Excel (CSV).

## RUT1 Utilisation and ROI
- For a period (up to two years, ending today at the latest):
  - **By item**: days on hire over capacity. For numbered units, capacity is each unit's days owned in the period, counted from purchase or from its first hire if that is earlier, until retired. For counted stock it is the quantity owned × days.
  - **Rent billed**: each bill's rent, hours, late, damage and minimum lines are spread evenly over the days of the bill; transport is left out. The screen also shows rent per day on hire.
  - **By unit**: the item's rent is shared over its units by their days on hire.
    - **Return on cost** = rent billed ÷ unit cost.
    - **Yearly return** scales that to 365 days.
    - Hired-in units show the hire paid (monthly hire cost × days ÷ 30) and the margin.
  - **Idle units**: available units not out for the chosen number of days or more.
- Exports to Excel (CSV).

## Tests
tests/rent.test.ts: rnt07.flow.
