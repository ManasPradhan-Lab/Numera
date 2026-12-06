# DSK-01 Visitor register and gate kiosk (screens VR01 Visitor Register, GK01 Gate Kiosk, Inventory > Gate)
_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- One register for the gate: visitors, vehicles, goods coming in and goods going out (with the bill or challan number).
- Each entry gets a pass number by day (G261206-001...), the time in and the time out.
- Visitor details: name, mobile (10-digit Indian or + international), company, purpose, person to meet (a user of the company, or a name or department), number of people, identity document shown, vehicle number, what is carried.
- Privacy: only the last 4 characters of an identity document are kept, never the full number (in line with Aadhaar rules on storing numbers).
- Repeat visitors: typing the mobile number fills in the last visit's details.
- Expected visitors can be noted for a date; at arrival the gate marks them arrived (pass printed), or the visit is cancelled.
- Check out by pass number (gate kiosk) or from the register. Closed entries cannot be changed.
- A visitor still inside after the set hours (setting dsk.overstay_hours, default 8) shows in the register in red and in the alerts bell.
- People and vehicles inside now; export of the day's register.
- API: GET/POST /api/visitors, GET /api/visitors/:id, PUT /api/visitors/:id, POST /api/visitors/:id/in, POST /api/visitors/out, POST /api/visitors/:id/cancel, GET /api/visitors/find, /hosts, /overstay.

## Points for the CA panel
- Not an accounting feature. Goods-in entries carry the supplier's bill or challan number so the goods receipt can be checked against the gate.

## Not yet
- Visitor photo from the kiosk camera, SMS or WhatsApp to the host on arrival (paid service, will ask), link from a goods-in gate entry straight to a goods receipt.
