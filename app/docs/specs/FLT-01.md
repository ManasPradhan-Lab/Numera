# FLT-01 Vehicle register (Fleet › Vehicles: FVH1 Vehicles)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Fleetx, LocoNav, Fleetio, WheelsEye, Samsara, Odoo Fleet and Tally (see "Numera fleet management benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Register.** Registration number (spaces and dashes removed, checked against the state code + RTO + series + number pattern, BH series allowed; shown as "MH 12 AB 1234"); one number per company. Kind (truck, LCV, bus, car, two-wheeler, tractor, forklift, other), fuel (diesel, petrol, CNG, electric, hybrid), make, model, year, seats, tank size, expected km per litre, owned / leased / hired.
- **Links.** Each vehicle gets its own cost centre (category "Vehicles") so every posted cost can be reported by vehicle. Optional links to the fixed asset (depreciation flows into cost per km), the vehicle loan in Treasury, the branch and the van godown used by van sales.
- **Odometer.** Readings from the office, fuel fills, trips, inspections and job cards; a reading lower than the last is refused unless "meter changed" is ticked (kept with the reason). The vehicle's odometer only moves forward.
- **Driver.** Giving a vehicle to a driver closes the earlier assignment and moves the driver off any other vehicle.
- **Detail.** Readings, assignment history, dispatches (Logistics) and van days (Field Sales) of the vehicle.
- Sold vehicles stay for history and refuse new entries.

## Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).

## Not covered yet
- GPS tracking, live location and Vahan / Sarathi lookups need outside services and are not planned.
