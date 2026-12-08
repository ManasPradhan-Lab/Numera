# LBR-04 Statutory registers from HR and payroll (Compliance › LBR1 Registers)
_Written from the rules as built and tested, 8 Dec 2026. Follows the Code on Wages, Code on Social Security, Industrial Relations Code and OSH Code (in force 21 Nov 2025; central rules 8 May 2026). Benchmarked against greytHR, Keka, Zoho Payroll, ZingHR, Simpliance, Komrisk, TeamLease RegTech and Tally (see "Numera labour compliance benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing. States can set their own figures; check them against your state's rules._

## What it does
- Employees (Code on Wages Form I / OSH Form XIII); wages (Form IV / XV) with every earning head, days paid, loss of pay, overtime, gross, deductions, net and paid date; attendance register cum muster roll (Form IX / XIV) day by day; overtime with hours this quarter against the cap; advances, fines and deductions; leave with wages (one day per 20 days worked once 180 days are worked in the calendar year); bonus; gratuity; maternity; accidents; contract workers.
- Each register can be limited to one establishment, printed, or saved for Excel.

## Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.
