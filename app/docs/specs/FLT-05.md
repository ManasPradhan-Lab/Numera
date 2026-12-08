# FLT-05 Trip sheets, tolls and driver advances (Fleet › Trips and Fuel: FTR1 Trip Sheets, FTL1 Tolls and Advances)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Fleetx, LocoNav, Fleetio, WheelsEye, Samsara, Odoo Fleet and Tally (see "Numera fleet management benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Trip.** FT/ numbers. Start from a dispatch (Logistics), a van day (Field Sales) or freely; own use or hired out (with freight). Start odometer, from, to, purpose, advance (cash or bank chosen).
- **Expenses** by head: toll, parking, loading/unloading, driver allowance (bhatta), police/RTO, road repair, food and stay, other; paid by the driver, the company or FASTag.
- **FASTag.** Statement import by transaction id (each once); a toll is placed on the trip the vehicle was on at that time.
- **Close** with end odometer: km run, cost per km of the trip; what the driver spent goes on his account against the advance.
- **Driver account.** Advances, expenses, cash returned, recoveries and payouts with a running balance.

## Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).
