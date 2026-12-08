# LBR-10 Labour code checks and dashboard (Compliance › LBK1 Labour Code Checks, LBD1 Labour Dashboard)
_Written from the rules as built and tested, 8 Dec 2026. Follows the Code on Wages, Code on Social Security, Industrial Relations Code and OSH Code (in force 21 Nov 2025; central rules 8 May 2026). Benchmarked against greytHR, Keka, Zoho Payroll, ZingHR, Simpliance, Komrisk, TeamLease RegTech and Tally (see "Numera labour compliance benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing. States can set their own figures; check them against your state's rules._

## What it does
- Checks: pay below minimum wage; no rate for an employee; basic + DA below 50% of pay (amount added back to wages); wages not paid by the 7th (last 6 months); full and final not paid within 2 working days; overtime above the quarterly cap; weeks over 48 hours; women on night shifts without consent; appointment letters missing; labour details missing; duties that apply but are not in place; registrations missing or expired; contractor issues; bonus not paid by the due date; gratuity not paid within 30 days; replies to notices overdue.
- Score out of 100 weighted by level (high 3, medium 2, low 1). Dashboard: score, open issues, overdue and due soon, people, contract workers, establishments, maternity cases, accidents, notices, duties that apply.

## Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.
