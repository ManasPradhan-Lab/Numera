# LIC-08 Dashboard, fees report and module (Compliance › Licences and Renewals: LID1 Licence Dashboard, LIF1 Licence Fees)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Komrisk, TeamLease RegTech (RegTrack), Legasis, Zoho Creator licence apps and TallyPrime (see "Numera licence tracker benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Dashboard by status, 30/60/90-day expiries, needs attention, returns due, compliance score by site, by kind and authority, fees this year.
- Fees, late fees and penalties report by licence and site.
- Module 'licences' in the Compliance menu, sold alone, bundled or full ERP.
- App link and demo sign-in.

## Built to be sold on its own
All licence code is in server/src/lic/ with its own lic_* tables (migration 1300). It reaches the books, users and mail only through server/src/lic/common.ts, and adds its dates to the Compliance Calendar only when the module is on.

## Not covered yet
- Filing on government portals (Nivesh Mitra, FoSCoS, OCMMS, DGFT) is done on the portal; Numera keeps the acknowledgement.
- Usual validity and lead days are typical values and differ by state and unit category: each licence keeps its own dates.
