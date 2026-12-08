# FLT-02 Drivers (Fleet › Vehicles: FDV1 Drivers)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Fleetx, LocoNav, Fleetio, WheelsEye, Samsara, Odoo Fleet and Tally (see "Numera fleet management benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Name, phone, licence number, class (LMV, HMV, ...) and expiry, hazardous-goods endorsement, badge number, medical expiry, joining date, employee record and login (either can link the phone Drive tab).
- Each driver gets an advance ledger "Driver Advance - Name" under Loans and Advances the first time money moves.
- **Score** out of 100: less 5 per challan, 15 per accident, 3 per flagged fuel fill in the last 12 months.
- **Balance**: advances, recoveries and cash paid out add; expenses he paid and cash returned take away. Shown on the list and in his account.

## Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).

## Not covered yet
- Licence verification on Sarathi.
