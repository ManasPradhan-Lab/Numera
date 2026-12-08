# LBR-07 Gratuity register and liability (Compliance › LBG1 Gratuity)
_Written from the rules as built and tested, 8 Dec 2026. Follows the Code on Wages, Code on Social Security, Industrial Relations Code and OSH Code (in force 21 Nov 2025; central rules 8 May 2026). Benchmarked against greytHR, Keka, Zoho Payroll, ZingHR, Simpliance, Komrisk, TeamLease RegTech and Tally (see "Numera labour compliance benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing. States can set their own figures; check them against your state's rules._

## What it does
- For everyone in service: years (more than 6 months counts as a year), last wages, gratuity today (15/26 × wages × years, up to ₹20 lakh), eligible after 5 years or 1 year on a fixed term, nominee. Total liability. Exits with gratuity in full and final, with the 30-day pay-by date and late flag.

## Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.
