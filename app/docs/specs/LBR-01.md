# LBR-01 Establishments, settings and applicability (Compliance › LBE1 Establishments and Settings)
_Written from the rules as built and tested, 8 Dec 2026. Follows the Code on Wages, Code on Social Security, Industrial Relations Code and OSH Code (in force 21 Nov 2025; central rules 8 May 2026). Benchmarked against greytHR, Keka, Zoho Payroll, ZingHR, Simpliance, Komrisk, TeamLease RegTech and Tally (see "Numera labour compliance benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing. States can set their own figures; check them against your state's rules._

## What it does
- **Establishments.** Each place of work (factory, shop, office, warehouse, site) with its state and minimum wage zone, Shops and Establishments registration and validity, OSH Code registration, factory licence and validity, LIN, and whether it is an industrial establishment. Made from branches in one click; people of a branch (and those with no branch, to the head office) are placed in it.
- **Applicability.** From headcount today, counting contract workers: Code on Wages (all), bonus (20+), PF (20+), ESI (10+), gratuity and maternity (10+), creche (50+), grievance committee (20+ workers), works committee (100+) and standing orders (300+) for industrial establishments, OSH registration (10+ or a factory), canteen (100+), safety committee (500+ in a factory), principal employer duties (any contract labour), contractor licence (a contractor with 50+), women on night shifts, OSH annual return.
- **Settings.** Bonus % (8.33 to 20), overtime cap a quarter (default 125, as states differ), maternity medical bonus (₹3,500), creche allowance (₹500 a month a child), and whether the creche, canteen and committees are in place.

## Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.
