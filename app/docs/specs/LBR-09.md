# LBR-09 Accidents, inspections and labour returns (Compliance › LBA1 Accidents and Inspections, LBF1 Labour Returns and Dues)
_Written from the rules as built and tested, 8 Dec 2026. Follows the Code on Wages, Code on Social Security, Industrial Relations Code and OSH Code (in force 21 Nov 2025; central rules 8 May 2026). Benchmarked against greytHR, Keka, Zoho Payroll, ZingHR, Simpliance, Komrisk, TeamLease RegTech and Tally (see "Numera labour compliance benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing. States can set their own figures; check them against your state's rules._

## What it does
- Accident and dangerous occurrence register (who, when, where, what, days lost, reported to the authority). Inspections, notices, show cause notices, claims and prosecutions with reply due, reply date, penalty and status.
- Dues: wages by the 7th, PF and ESI by the 15th (only for months whose payroll deducted them), each contractor's wages by the 7th, OSH annual return (Form XVII) by the end of February, bonus by 30 November, S&E, factory licence and contractor licence renewals, replies to notices. Items known from the books mark themselves done; others are marked with the date and acknowledgement.

## Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.
