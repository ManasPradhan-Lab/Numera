# RNT-04 Returns and inspection (Rental › Operations: RRN1 Returns and Inspection)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **On Hire** lists bookings with goods out, the due date and the days late.
- **Return note** (RRN/0001…):
  - Dated today or earlier, never before the goods first went out.
  - In part or in full. It can never take back more than is out.
  - **Numbered units**: each unit ticked back with its hour meter. The meter cannot be lower than when the unit went out. The hours used are kept for billing extra hours (RNT-06).
  - **Condition**: OK, needs cleaning, damaged or missing. A damaged item needs a note of what is wrong. A counted line can be split, for example 150 OK and 10 missing.
  - **Charges**: missing goods are charged at the replacement value × quantity unless another charge is typed. Damage is charged as typed.
  - **Units**: a damaged unit goes to repair, with the note. A missing unit is retired as "Lost on hire ‹booking›". Others become available again.
  - When everything is back the booking becomes **Returned**. The days late are shown (return date after the agreed end).
- **Swap a unit**: a unit that breaks on site comes back (meter, condition, reason) and a free unit of the same item goes out the same day, as a return note and a challan marked swap. The swap day is charged once.
- Return notes print with condition, notes and charges. Lists export to Excel (CSV).

## Tests
tests/rent.test.ts: rnt04.flow.
