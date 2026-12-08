# FLT-08 Cost per km and posting to the books (Fleet › Costs: FCS1 Cost per Km, FPB1 Post to Books)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Fleetx, LocoNav, Fleetio, WheelsEye, Samsara, Odoo Fleet and Tally (see "Numera fleet management benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Cost per km** for a period by vehicle and by head: fuel, service and repairs, tyres, insurance/tax/permits (spread over the days the paper covers), fines, tolls and trip expenses, depreciation (from the linked fixed asset's book depreciation). Trend over six months.
- **Post to books.** Fuel, papers, challans, trip expenses, job cards and driver transactions not yet in the books are listed. One voucher per paying account: cash or bank as a payment; a supplier or the driver's advance account as a journal. Each line goes to its expense ledger (made on first use under Indirect Expenses, cost centres on) with the vehicle's cost centre. An item's own paying ledger wins over the one chosen on the screen.
- **GST.** Credit on motor vehicles of 13 seats or less (and their repairs, insurance and fuel) is blocked under s.17(5) of the CGST Act; the GST is added to the cost. A job card with claimable GST is refused here: book it as a purchase bill (PI01) and mark it booked.

## Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).

## Not covered yet
- Posting freight income for hired-out trips (raise the sales invoice in Sales).
