# Fleet management (FLT-01..10)

Menu: **Fleet** (between Inventory and Production). Module key `fleet` in `shared/modules.ts`, so the Console can switch it per company.

| Group | Screens |
|---|---|
| Overview | FDB1 Fleet Dashboard |
| Vehicles | FVH1 Vehicles, FDV1 Drivers |
| Renewals | FRN1 Vehicle Papers, FCH1 Challans and Accidents |
| Trips and Fuel | FTR1 Trip Sheets, FTL1 Tolls and Advances, FFU1 Fuel Log, FMI1 Mileage Checks |
| Service and Tyres | FSV1 Service Plans and Due, FJC1 Job Cards and Defects, FTY1 Tyres |
| Costs | FCS1 Cost per Km, FPB1 Post to Books |
| Phone app | MDV1 Drive (drivers) |

## Code layout
- `db/migrations/650_fleet.sql`: all `fleet_*` tables (next free fleet migration: 651).
- `server/src/fleet/core.ts`: pure rules (registration numbers, paper status, mileage, fuel checks, service due, s.17(5), tyre km, cost spreading).
- `server/src/fleet/books.ts`: the only file that touches the books (ledgers, vouchers, cost centres, stock issue, lists, dispatches, van days, depreciation, module switch). A standalone edition replaces this file.
- `vehicles.ts`, `renewals.ts`, `fuel.ts`, `trips.ts`, `service.ts`, `costs.ts`, `driver.ts`; `index.ts` registers them.
- Screens: `web/src/screens/fleet.tsx`; phone Drive tab in `web/src/screens/mobile.tsx`.
- Tests: `tests/fleet.test.ts` (fleet01..fleet10).

## Ties to the rest of Numera
- Logistics dispatches and Field Sales van days start trips.
- Fixed assets give depreciation; Treasury loans link to the vehicle.
- Job card parts are issued from stock by a stock journal.
- Costs post to the books with one cost centre per vehicle.
- The app's Alerts show fleet alerts; drivers use the phone app's Drive tab (`/api/fleet-driver/*` is open to the Employee role).
