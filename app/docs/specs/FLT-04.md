# FLT-04 Fuel log and mileage checks (Fleet › Trips and Fuel: FFU1 Fuel Log, FMI1 Mileage Checks)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Fleetx, LocoNav, Fleetio, WheelsEye, Samsara, Odoo Fleet and Tally (see "Numera fleet management benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Fill.** Date, vehicle, driver, odometer, litres (kg for CNG), rate or amount (one is worked out from the other; they must agree within 1%), full tank or not, station, bill number, bill photo, paid by cash, bank, fuel card, pump credit, FASTag or the driver.
- **Mileage** by the full-tank method: from one full fill to the next, km run ÷ litres put in since. Shown against the vehicle's expected figure.
- **Checks** marked on the fill: litres more than 5% over the tank size, rate outside the usual pump band for the fuel (diesel ₹70-120, petrol ₹80-130, CNG ₹60-110), odometer lower than or the same as the last fill, mileage more than 15% below expected, a second fill on the same day.
- **Import.** A pump or fuel-card statement (CSV) is matched to fills by vehicle, date and litres; unmatched lines are added as fills from the import.

## Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).

## Not covered yet
- Fuel sensors and telematics.
