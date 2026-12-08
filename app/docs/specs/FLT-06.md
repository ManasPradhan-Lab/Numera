# FLT-06 Service plans, job cards and defects (Fleet › Service and Tyres: FSV1 Service Plans and Due, FJC1 Job Cards and Defects)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Fleetx, LocoNav, Fleetio, WheelsEye, Samsara, Odoo Fleet and Tally (see "Numera fleet management benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Plans.** Each task every N km and/or N days, whichever comes first. Standard sets for heavy (engine oil 20,000 km/180 days, greasing 5,000 km/30 days, ...) and light vehicles.
- **Due list.** Overdue, due soon (within 10% of the km interval, at least 500 km, or within 15 days), and the next due km or date.
- **Job cards.** FJ/ numbers; service, repair, breakdown, accident or tyre work; complaint, work done, labour, outside work, parts (issued from stock through a stock journal, or bought), GST and whether credit can be claimed. Closing a job card sets the plans it covers as done at that odometer and date, and takes the vehicle out of the shop.
- **Defects** from drivers, inspections or the office, with photo and severity; "unsafe" puts the vehicle in the shop at once. A defect can be linked to a job card or dismissed with a reason.
- **Daily inspection** checklist of 10 items; anything not OK becomes a defect.

## Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).
