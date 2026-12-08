# LBR-02 Employee labour details (Compliance › LBP1 Employee Labour Details)
_Written from the rules as built and tested, 8 Dec 2026. Follows the Code on Wages, Code on Social Security, Industrial Relations Code and OSH Code (in force 21 Nov 2025; central rules 8 May 2026). Benchmarked against greytHR, Keka, Zoho Payroll, ZingHR, Simpliance, Komrisk, TeamLease RegTech and Tally (see "Numera labour compliance benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing. States can set their own figures; check them against your state's rules._

## What it does
- What the registers need beyond HR: establishment, category (worker, clerical employee, supervisor, manager), skill (unskilled to highly skilled, for minimum wages), father's or spouse's name, address, appointment letter date (or taken from appointment / offer letters in HR Letters), written night-shift consent for women (refused for men), surviving children (maternity weeks) and gratuity nominee.

## Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.
