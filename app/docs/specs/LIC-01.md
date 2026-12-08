# LIC-01 Licence register and ready Indian licence kinds (Compliance › Licences and Renewals: LIR1 Licence Register, LIT1 Licence Settings)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Komrisk, TeamLease RegTech (RegTrack), Legasis, Zoho Creator licence apps and TallyPrime (see "Numera licence tracker benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- 35 ready kinds (factory licence, CTE/CTO, hazardous and bio-medical waste, plastic EPR, EC, CGWA, FSSAI registration/state/central, fire NOC, occupancy, stability, trade, signboard, shops and establishment, CLRA, IEC, RCMC, BIS and CRS, drug retail/wholesale/manufacturing, legal metrology, boiler, PESO, lift, electrical, trade mark, ISO, Udyam) with authority, law, usual validity, lead days, documents and returns.
- Own kinds.
- Licences by site with number, authority, validity (blank = usual months), owner and back-up, capacity, conditions, portal.
- Applied-for licences.
- Import from Excel all-or-nothing.

## Built to be sold on its own
All licence code is in server/src/lic/ with its own lic_* tables (migration 1300). It reaches the books, users and mail only through server/src/lic/common.ts, and adds its dates to the Compliance Calendar only when the module is on.

## Not covered yet
- Filing on government portals (Nivesh Mitra, FoSCoS, OCMMS, DGFT) is done on the portal; Numera keeps the acknowledgement.
- Usual validity and lead days are typical values and differ by state and unit category: each licence keeps its own dates.
