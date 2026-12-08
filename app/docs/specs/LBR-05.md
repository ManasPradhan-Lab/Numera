# LBR-05 Contract labour (principal employer duties) (Compliance › LBC1 Contract Labour)
_Written from the rules as built and tested, 8 Dec 2026. Follows the Code on Wages, Code on Social Security, Industrial Relations Code and OSH Code (in force 21 Nov 2025; central rules 8 May 2026). Benchmarked against greytHR, Keka, Zoho Payroll, ZingHR, Simpliance, Komrisk, TeamLease RegTech and Tally (see "Numera labour compliance benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing. States can set their own figures; check them against your state's rules._

## What it does
- Contractors with PAN, nature of work, establishment, maximum workers, licence number and validity, PF and ESIC codes, contract dates. Contract workers register (father / spouse, gender, skill, UAN, ESIC, wage a month, dates).
- Each month: workers, man-days, wages due (suggested from the register), wages paid and date, PF and ESI challan numbers, amount paid by us. Flags: licence needed at 50 workers and missing, licence expired or ending within 90 days (renew 90 to 30 days before), more workers than the licence, wages unpaid after the 7th (the principal employer must pay and recover), wages paid late, PF or ESI challan not seen after the 15th.

## Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.
