# LIC-06 Conditions and licence returns (Compliance › Licences and Renewals: LIO1 Conditions and Returns)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Komrisk, TeamLease RegTech (RegTrack), Legasis, Zoho Creator licence apps and TallyPrime (see "Numera licence tracker benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Returns and conditions per licence (once, monthly, quarterly, half-yearly, yearly) with due rules.
- Ready returns added with the licence (Form V, Form 4, D-1, factory annual and half-yearly, IEC update, EC compliance).
- Mark done with date and reference, undo.
- Shown in CAL1.

## Built to be sold on its own
All licence code is in server/src/lic/ with its own lic_* tables (migration 1300). It reaches the books, users and mail only through server/src/lic/common.ts, and adds its dates to the Compliance Calendar only when the module is on.

## Not covered yet
- Filing on government portals (Nivesh Mitra, FoSCoS, OCMMS, DGFT) is done on the portal; Numera keeps the acknowledgement.
- Usual validity and lead days are typical values and differ by state and unit category: each licence keeps its own dates.
