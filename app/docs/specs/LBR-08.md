# LBR-08 Maternity benefit (Compliance › LBM1 Maternity Benefit)
_Written from the rules as built and tested, 8 Dec 2026. Follows the Code on Wages, Code on Social Security, Industrial Relations Code and OSH Code (in force 21 Nov 2025; central rules 8 May 2026). Benchmarked against greytHR, Keka, Zoho Payroll, ZingHR, Simpliance, Komrisk, TeamLease RegTech and Tally (see "Numera labour compliance benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing. States can set their own figures; check them against your state's rules._

## What it does
- Cases for delivery (26 weeks, 12 from the third child, up to 8 weeks before), adoption of a child under 3 months and commissioning mother (12 weeks), miscarriage (6 weeks), tubectomy (2 weeks). Days worked in the 12 months before (80 needed) and the average daily wage of the last three months come from payroll; benefit for the leave days; medical bonus for delivery and miscarriage. Mark paid, close or cancel.

## Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.
