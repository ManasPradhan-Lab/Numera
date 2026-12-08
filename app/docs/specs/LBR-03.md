# LBR-03 State minimum wages and the pay check (Compliance › LBW1 Minimum Wages)
_Written from the rules as built and tested, 8 Dec 2026. Follows the Code on Wages, Code on Social Security, Industrial Relations Code and OSH Code (in force 21 Nov 2025; central rules 8 May 2026). Benchmarked against greytHR, Keka, Zoho Payroll, ZingHR, Simpliance, Komrisk, TeamLease RegTech and Tally (see "Numera labour compliance benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing. States can set their own figures; check them against your state's rules._

## What it does
- Rates by state, zone and skill (basic + VDA a month) with the date each revision applies from, typed or pasted from Excel (all rows checked before any is saved). Numera does not ship rates: enter them from the state notification.
- Pay check for any month: each employee's full-month earnings on the posted payslip against the rate of their establishment's state and zone and their skill on the last day of the month: OK, below (with the shortfall), no rate, or no payslip.

## Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.
