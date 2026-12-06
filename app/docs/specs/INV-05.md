# INV-05 Serial numbers

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- Switched on per item ("Serial numbers" on IT01), with an optional warranty in months. Serial numbers are kept in capitals; spaces and commas or new lines separate them.
- Goods coming in (opening stock, purchase bill, goods receipt, sales return) need one serial per unit: 3 units need 3 serials. Quantities must be whole units. A serial already in stock is refused, so the same unit cannot be bought twice.
- Goods going out (sale, delivery challan, purchase return, transfer) need serials that are in stock in that godown. On the sales screen the serials in stock are shown as ticks; scanning a serial ticks it.
- A sales return can only bring back serials that were on the original invoice; a purchase return can only send back serials that came in on that bill.
- A cancelled bill no longer counts: its serials come back or leave stock with it.
- SN01 Serial Numbers: type part of a serial to see the item, every movement (date, document, party, godown), whether it is in stock or sold to whom, and the warranty end date.
- Warranty runs from the sale date for the item's warranty months, ending the day before (sold 10 May 2026, 24 months: warranty to 9 May 2028).

## Points for the CA panel
- Should a warranty claim (replacement unit, repair) be recorded here, or only in a later service module?
- IMEI: should mobile phone dealers be able to record two IMEIs per unit?

## Not yet
Serial on the invoice print, warranty claims, a serial-wise stock list per godown.
