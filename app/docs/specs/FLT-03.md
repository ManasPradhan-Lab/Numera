# FLT-03 Renewals, challans and accidents (Fleet › Renewals: FRN1 Vehicle Papers, FCH1 Challans and Accidents)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Fleetx, LocoNav, Fleetio, WheelsEye, Samsara, Odoo Fleet and Tally (see "Numera fleet management benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Papers.** RC, insurance, PUC, fitness, national and state permits, road tax, FASTag and other, with number, issuer, valid from/to, cost, paying ledger and a PDF or photo (3 MB). Renewing a paper (Renew on the due list) enters the new one and keeps the old one in history.
- **Due list.** Papers and driver licences/medicals ending within 7, 15, 30, 60 or 90 days, and those expired. Reminder steps at 30, 15 and 7 days, then daily once expired; they appear in the app's Alerts.
- **Challans.** Date, vehicle, driver (taken from the assignment on that day), offence, place, amount, status (unpaid, paid, contested, waived). Paid with "recover from driver" puts a recovery on the driver's account.
- **Accidents.** FA/ numbers, place, damage, third-party injury, FIR, insurance claim number, claimed, approved and received amounts, repair cost and status.

## Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).

## Not covered yet
- Pulling challans from e-Challan / Parivahan needs an outside service.
