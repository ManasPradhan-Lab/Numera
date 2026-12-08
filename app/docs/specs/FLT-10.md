# FLT-10 Fleet dashboard and alerts (Fleet › Overview: FDB1 Fleet Dashboard)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Fleetx, LocoNav, Fleetio, WheelsEye, Samsara, Odoo Fleet and Tally (see "Numera fleet management benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Tiles (each opens its screen): vehicles in use, in workshop, papers expired, to renew in 30 days, service overdue and due soon, open job cards, unsafe reports, fuel fills to check, unpaid challans, insurance claims pending, open trips (and over 3 days), idle 7+ days, drivers' net balance, costs not yet in the books.
- This month by head with cost per km and utilisation; highest cost per km vehicles; six-month trend.
- Alerts (papers, licences, service, unsafe defects, long trips) appear in the app's Alerts under "Fleet".
- **Module switch.** Fleet can be switched off per company in the Console: its menu, routes and the Drive tab go away.

## Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).
