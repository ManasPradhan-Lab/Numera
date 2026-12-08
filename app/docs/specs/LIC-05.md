# LIC-05 Fees and late fees to the books, prepaid spread (Compliance › Licences and Renewals: LRN1 Renewals, LIF1 Licence Fees)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Komrisk, TeamLease RegTech (RegTrack), Legasis, Zoho Creator licence apps and TallyPrime (see "Numera licence tracker benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Fee and late fee posted once as a payment voucher from cash or bank (Licence and Registration Fees, Penalties and Compounding Fees).
- Fee locked once posted (unless the voucher is cancelled).
- Multi-year fee to Prepaid Licence Fees and moved to expense by journal up to a date by days of validity.

## Built to be sold on its own
All licence code is in server/src/lic/ with its own lic_* tables (migration 1300). It reaches the books, users and mail only through server/src/lic/common.ts, and adds its dates to the Compliance Calendar only when the module is on.

## Not covered yet
- Filing on government portals (Nivesh Mitra, FoSCoS, OCMMS, DGFT) is done on the portal; Numera keeps the acknowledgement.
- Usual validity and lead days are typical values and differ by state and unit category: each licence keeps its own dates.
