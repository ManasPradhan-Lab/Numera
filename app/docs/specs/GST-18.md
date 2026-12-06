# GST-18 Vehicle update and validity extension

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- **Adding the vehicle (Part B) for the first time** starts the validity from that moment.
- **Changing the vehicle later** keeps the same validity. It needs:
  - a reason: break down, transhipment or others;
  - the place the goods are moving from;
  - optionally, a remark.
- The vehicle cannot be changed after the e-way bill has expired; it has to be extended first.
- **Extension** is allowed from 8 hours before expiry to 8 hours after. Earlier, Numera says how many hours remain until the window opens. Later, it says a new e-way bill is needed. An extension needs:
  - a reason: natural calamity, law and order, transhipment, accident, others;
  - the distance still to go, which cannot be more than the original distance;
  - the current place, with an optional PIN;
  - optionally, a remark.
- The new validity is counted from the moment of extension for the remaining distance (200 km a day, 20 for over-dimensional cargo), to midnight IST.
- **Each update and extension is kept as history** (time, vehicle or distance, place, reason, remark) and shown on EW01. The list shows each e-way bill as Active, Part B pending or Expired.

## Points for the CA panel
- Should Numera warn a set number of hours before expiry (on the home page or by message)?

## Not yet
- Live updates through a GST Suvidha Provider.
- Changing the transporter (assigning Part B to another transporter).
- Multi-vehicle movement when one consignment is split across vehicles.
