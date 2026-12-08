# FLT-09 Driver phone tab (phone app #/m: MDV1 Drive)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Fleetx, LocoNav, Fleetio, WheelsEye, Samsara, Odoo Fleet and Tally (see "Numera fleet management benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Shown to any login linked to a driver (directly or through the employee record), whatever its role, when Fleet is switched on.
- Own vehicle, odometer, today's check, advance balance; papers of the vehicle and his licence with days left.
- Daily check (10 items, problems become defects), start trip, add trip expense, end trip, fuel fill with bill photo, report a problem with photo.
- Entries made without signal wait on the phone and are sent later, once.
- The driver can only act on the vehicle given to him.

## Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).
