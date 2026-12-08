# FLT-07 Tyres (Fleet › Service and Tyres: FTY1 Tyres)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Fleetx, LocoNav, Fleetio, WheelsEye, Samsara, Odoo Fleet and Tally (see "Numera fleet management benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Tyre register by serial with make, size, cost and date bought; status in stock, fitted, retreaded or scrapped.
- Moves: fit to a position on a vehicle (one tyre per position), rotate, remove, retread (cost), scrap. Odometer at each move gives km run per fitting and in total; cost per km of the tyre.
- History of each tyre.

## Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).
