# LBR-06 Bonus (Compliance › LBB1 Bonus)
_Written from the rules as built and tested, 8 Dec 2026. Follows the Code on Wages, Code on Social Security, Industrial Relations Code and OSH Code (in force 21 Nov 2025; central rules 8 May 2026). Benchmarked against greytHR, Keka, Zoho Payroll, ZingHR, Simpliance, Komrisk, TeamLease RegTech and Tally (see "Numera labour compliance benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing. States can set their own figures; check them against your state's rules._

## What it does
- Worked out for a financial year from posted payroll: months with full wages (basic + DA with the 50% rule) up to ₹21,000 count; wages counted up to ₹7,000 or the minimum wage, whichever is higher, for the share of the month paid; eligible after 30 days. 8.33% to 20%. Saved once a year; approve, mark paid (due 30 November, 8 months after the year end) or cancel.

## Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.
